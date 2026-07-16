import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { assert, json, startBuiltServer } from './support.ts';
import { renderTextInChromium } from './chromium.ts';
const smokeRoot = resolve('.tmp');
await mkdir(smokeRoot, { recursive: true });
const temp = await mkdtemp(join(smokeRoot, 'server-smoke-'));
const dbPath = join(temp, 'smoke.db');
const server = await startBuiltServer(dbPath, join(temp, 'no-secrets.json'));

try {
  const index = await fetch(server.baseUrl).then((response) => response.text());
  assert(index.includes('<div id="app"></div>'), 'production web index is served');

  const consultation = await json<{ id: string }>(await fetch(`${server.baseUrl}/api/consultations`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Browser smoke panel', interactionMode: 'manual', expertSet: 'fake_demo', sharedMaterial: 'Smoke material' }),
  }));
  await json(await fetch(`${server.baseUrl}/api/consultations/${consultation.id}/attachments`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ kind: 'text', name: 'smoke.txt', mimeType: 'text/plain', content: 'Attached smoke evidence', byteSize: 23 }),
  }));
  await json(await fetch(`${server.baseUrl}/api/consultations/${consultation.id}/broadcast`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ prompt: 'Give one concise smoke finding', strategy: 'verbatim_broadcast' }),
  }));
  const detail = await json<any>(await fetch(`${server.baseUrl}/api/consultations/${consultation.id}`));
  assert(detail.branches.length === 3, 'three independent fake expert branches persisted');
  assert(detail.branches.every((branch: any) => branch.messages.some((message: any) => message.role === 'assistant')), 'every fake expert replied');
  assert(detail.rounds[0].dispatches[0].invocations[0].actualPrompt.includes('Attached smoke evidence'), 'attachment reached actual invocation prompt');

  const manual = await json<{ id: string }>(await fetch(`${server.baseUrl}/api/consultations`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Manual smoke', interactionMode: 'manual', expertIds: ['exp_qwen'] }),
  }));
  const manualRound = await json<any>(await fetch(`${server.baseUrl}/api/consultations/${manual.id}/broadcast`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt: 'Manual smoke prompt' }),
  }));
  const manualDispatchId = manualRound.dispatches[0].id;
  await json(await fetch(`${server.baseUrl}/api/dispatches/${manualDispatchId}/manual-reply`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: 'Relayed manual smoke answer' }),
  }));
  const manualDetail = await json<any>(await fetch(`${server.baseUrl}/api/consultations/${manual.id}`));
  assert(manualDetail.pendingManual.length === 0, 'manual web task completed');
  assert(manualDetail.branches[0].messages.some((message: any) => message.content === 'Relayed manual smoke answer'), 'manual reply became a normal branch message');

  const planJson = JSON.stringify({ strategy: 'verbatim_broadcast', directAnswerAllowed: false, reason: 'smoke panel', dispatches: [{ expertId: 'exp_fake_a', prompt: 'rewritten' }] });
  const synthesisJson = JSON.stringify({ answer: 'Agent smoke synthesis', citations: [], preservedDisagreements: [], minorityViews: [] });
  await json(await fetch(`${server.baseUrl}/api/channels/chn_fake`, {
    method: 'PUT', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ vendorMetadata: { fake: { byMarker: { 'Decide how to handle THIS user turn': planJson, 'user-facing answer using ONLY': synthesisJson } } } }),
  }));
  await json(await fetch(`${server.baseUrl}/api/config/coordinator`, {
    method: 'PUT', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ coordinatorModelId: 'mdl_fake', coordinatorChannelId: 'chn_fake', autoExecutePlan: true }),
  }));
  const agent = await json<{ id: string }>(await fetch(`${server.baseUrl}/api/consultations`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Agent smoke', interactionMode: 'agent', expertSet: 'fake_demo' }),
  }));
  await json(await fetch(`${server.baseUrl}/api/consultations/${agent.id}/rounds/agent`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: 'Agent smoke question' }),
  }));
  const agentDetail = await json<any>(await fetch(`${server.baseUrl}/api/consultations/${agent.id}`));
  assert(agentDetail.rounds[0].dispatches.length === 3, 'agent policy dispatched the first round to the whole selected panel');
  assert(agentDetail.rounds[0].coordinatorMessage.content === 'Agent smoke synthesis', 'agent plan-dispatch-synthesis completed');

  await renderTextInChromium(`${server.baseUrl}/c/${consultation.id}`, temp, [
    'Browser smoke panel', 'Give one concise smoke finding', 'Fake Expert A',
  ]);

  process.stdout.write(`server smoke ok: fake + manual + agent + SQLite + production SPA + Chromium (${consultation.id})\n`);
} finally {
  await server.stop();
  await rm(temp, { recursive: true, force: true });
}
