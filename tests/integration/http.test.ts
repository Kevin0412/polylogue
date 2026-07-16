import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { createRuntime, type Runtime } from '@polylogue/infrastructure';
import { createApp } from '../../apps/server/src/app.ts';

let runtime: Runtime;
let app: Express;

beforeAll(() => {
  runtime = createRuntime({ dbPath: ':memory:', secretsFilePath: null, logLevel: 'error' });
  app = createApp(runtime, { webDir: null });
});

afterAll(() => runtime.close());

describe('HTTP: config surface', () => {
  it('seeds a usable default config', async () => {
    const res = await request(app).get('/api/config').expect(200);
    const expertIds = res.body.experts.map((e: { id: string }) => e.id);
    expect(expertIds).toContain('exp_fake_a');
    expect(res.body.families.length).toBeGreaterThanOrEqual(12);
    expect(res.body.prompts).toHaveLength(8);
    // Channels report secret presence without leaking secrets.
    const deepseek = res.body.channels.find((c: { id: string }) => c.id === 'chn_deepseek');
    expect(deepseek).toHaveProperty('secretPresent');
    expect(JSON.stringify(res.body)).not.toContain('sk-');
  });

  it('creates and lists a model', async () => {
    const created = await request(app)
      .post('/api/models')
      .send({ label: 'Custom', familyId: 'fam_fake', providerModelId: 'custom-1', capabilities: ['text'] })
      .expect(201);
    expect(created.body.id).toBeTruthy();
    const list = await request(app).get('/api/models').expect(200);
    expect(list.body.some((m: { id: string }) => m.id === created.body.id)).toBe(true);
  });

  it('exports only secret references and rejects plaintext credentials on import', async () => {
    const exported = await request(app).get('/api/config/export').expect(200);
    const bundle = exported.body;
    bundle.channels[0].secretRef = 'sk-plaintext-credential';

    const rejected = await request(app).post('/api/config/import').send(bundle).expect(400);
    expect(rejected.body.error.message).toContain('secretRef');
    expect(JSON.stringify(await request(app).get('/api/config/export').then((response) => response.body))).not.toContain('sk-plaintext-credential');
  });
});

describe('HTTP: manual consultation with fake experts', () => {
  it('runs a verbatim broadcast and returns a detail view', async () => {
    const created = await request(app)
      .post('/api/consultations')
      .send({ title: 'Smoke', interactionMode: 'manual', sharedMaterial: 'The text.', expertSet: 'fake_demo' })
      .expect(201);
    const id = created.body.id;

    const round = await request(app)
      .post(`/api/consultations/${id}/broadcast`)
      .send({ prompt: 'What stands out?' })
      .expect(201);
    expect(round.body.dispatches).toHaveLength(3);

    const detail = await request(app).get(`/api/consultations/${id}`).expect(200);
    expect(detail.body.branches).toHaveLength(3);
    const assistantCount = detail.body.branches.filter((b: { messages: { role: string }[] }) =>
      b.messages.some((m) => m.role === 'assistant'),
    ).length;
    expect(assistantCount).toBe(3);
  });

  it('uploads and restores a text attachment through the consultation read model', async () => {
    const created = await request(app)
      .post('/api/consultations')
      .send({ title: 'Attachment', interactionMode: 'manual', expertIds: ['exp_fake_a'] })
      .expect(201);
    const id = created.body.id;
    const attachment = await request(app)
      .post(`/api/consultations/${id}/attachments`)
      .send({ kind: 'text', name: 'brief.txt', mimeType: 'text/plain', content: 'Stable attached text', byteSize: 20 })
      .expect(201);

    await request(app).post(`/api/consultations/${id}/broadcast`).send({ prompt: 'Read it' }).expect(201);
    const detail = await request(app).get(`/api/consultations/${id}`).expect(200);

    expect(detail.body.attachments[0].id).toBe(attachment.body.id);
    expect(detail.body.rounds[0].dispatches[0].invocations[0].actualPrompt).toContain('Stable attached text');
  });
});

describe('HTTP: manual web import flow', () => {
  it('goes to manual_pending and accepts a human reply', async () => {
    const created = await request(app)
      .post('/api/consultations')
      .send({ title: 'Manual', interactionMode: 'manual', expertIds: ['exp_qwen'] })
      .expect(201);
    const id = created.body.id;

    const round = await request(app)
      .post(`/api/consultations/${id}/broadcast`)
      .send({ prompt: 'Analyse please' })
      .expect(201);
    const dispatchId = round.body.dispatches[0].id;

    let detail = await request(app).get(`/api/consultations/${id}`).expect(200);
    expect(detail.body.pendingManual).toHaveLength(1);

    await request(app).post(`/api/dispatches/${dispatchId}/manual-reply`).send({ text: 'Pasted answer' }).expect(200);

    detail = await request(app).get(`/api/consultations/${id}`).expect(200);
    expect(detail.body.pendingManual).toHaveLength(0);
    const branch = detail.body.branches[0];
    expect(branch.messages.some((m: { content: string }) => m.content === 'Pasted answer')).toBe(true);
  });
});
