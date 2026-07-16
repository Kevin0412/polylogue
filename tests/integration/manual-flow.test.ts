import { describe, it, expect } from 'vitest';
import type { AdapterRequest, ChannelAdapter } from '@polylogue/application';
import {
  makeRuntime,
  seedChannel,
  seedExpert,
  seedFakeExpert,
  seedFamily,
  seedManualChannel,
  seedModel,
} from '../support/runtime.ts';

describe('manual mode — roster & branches', () => {
  it('supports a dozen experts, each with an independent branch', async () => {
    const rt = makeRuntime();
    const experts = Array.from({ length: 12 }, (_, i) => seedFakeExpert(rt, { label: `E${i}` }));
    const consultation = rt.services.consultations.create({
      title: 'Twelve experts',
      interactionMode: 'manual',
      sharedMaterial: 'Shared article body.',
      expertIds: experts.map((e) => e.id),
    });

    const result = await rt.services.manualRounds.broadcast(consultation.id, {
      dispatches: experts.map((e) => ({ expertId: e.id, prompt: 'What do you think?' })),
      strategy: 'verbatim_broadcast',
    });

    expect(result.dispatches).toHaveLength(12);
    expect(rt.repos.branches.listByConsultation(consultation.id)).toHaveLength(12);
    // Every dispatch recorded the exact same verbatim prompt.
    for (const d of result.dispatches) expect(d.finalExpertPrompt).toBe('What do you think?');
    // Each branch has exactly one user + one assistant message.
    for (const e of experts) {
      const branch = rt.repos.branches.getByExpert(consultation.id, e.id)!;
      const messages = rt.repos.messages.listByBranch(branch.id);
      expect(messages.map((m) => m.role)).toEqual(['user', 'assistant']);
    }
  });

  it('single-expert follow-up does not modify other branches', async () => {
    const rt = makeRuntime();
    const a = seedFakeExpert(rt, { label: 'A' });
    const b = seedFakeExpert(rt, { label: 'B' });
    const consultation = rt.services.consultations.create({
      title: 'Follow-up',
      interactionMode: 'manual',
      expertIds: [a.id, b.id],
    });
    await rt.services.manualRounds.broadcast(consultation.id, {
      dispatches: [
        { expertId: a.id, prompt: 'First question' },
        { expertId: b.id, prompt: 'First question' },
      ],
    });
    const bBranch = rt.repos.branches.getByExpert(consultation.id, b.id)!;
    const bBefore = rt.repos.messages.listByBranch(bBranch.id).length;

    await rt.services.manualRounds.askExpert(consultation.id, a.id, 'A only follow-up');

    const aBranch = rt.repos.branches.getByExpert(consultation.id, a.id)!;
    expect(rt.repos.messages.listByBranch(aBranch.id)).toHaveLength(4); // 2 turns
    expect(rt.repos.messages.listByBranch(bBranch.id)).toHaveLength(bBefore); // unchanged
  });

  it('specialized dispatch records a different prompt per expert', async () => {
    const rt = makeRuntime();
    const a = seedFakeExpert(rt);
    const b = seedFakeExpert(rt);
    const consultation = rt.services.consultations.create({ title: 'Specialized', interactionMode: 'manual', expertIds: [a.id, b.id] });
    const result = await rt.services.manualRounds.broadcast(consultation.id, {
      strategy: 'specialized',
      dispatches: [
        { expertId: a.id, prompt: 'Task for A' },
        { expertId: b.id, prompt: 'Task for B' },
      ],
    });
    const byExpert = new Map(result.dispatches.map((d) => [d.expertId, d.finalExpertPrompt]));
    expect(byExpert.get(a.id)).toBe('Task for A');
    expect(byExpert.get(b.id)).toBe('Task for B');
  });

  it('stores text attachments once and includes their stable references in the actual prompt', async () => {
    const rt = makeRuntime();
    const expert = seedFakeExpert(rt);
    const consultation = rt.services.consultations.create({ title: 'Attached', interactionMode: 'manual', expertIds: [expert.id] });
    const attachment = rt.services.attachments.create(consultation.id, {
      kind: 'text', name: 'notes.md', mimeType: 'text/markdown', content: 'A uniquely attached observation.', byteSize: 32,
    });

    const result = await rt.services.manualRounds.askExpert(consultation.id, expert.id, 'Review the material');
    const invocation = rt.repos.invocations.listByDispatch(result.dispatches[0]!.id)[0]!;

    expect(invocation.actualPrompt).toContain(`Attachment ${attachment.id}: notes.md`);
    expect(invocation.actualPrompt).toContain('A uniquely attached observation.');
    expect(invocation.requestMetadata.attachmentIds).toEqual([attachment.id]);
    expect(invocation.requestMetadata.sourceMessageIds).toHaveLength(1);
    expect(invocation.requestMetadata.estimatedInputTokens).toEqual(expect.any(Number));
    expect(rt.services.read.getDetail(consultation.id).attachments).toEqual([attachment]);
  });

  it('bounds replayed branch history and audits the digest used for a later turn', async () => {
    const rt = makeRuntime();
    rt.services.settings.updateGeneral({ contextRecentMessages: 2, contextHistoryTokenBudget: 1000 });
    const expert = seedFakeExpert(rt);
    const consultation = rt.services.consultations.create({ title: 'Bounded', interactionMode: 'manual', expertIds: [expert.id] });

    await rt.services.manualRounds.askExpert(consultation.id, expert.id, 'Opening goal');
    await rt.services.manualRounds.askExpert(consultation.id, expert.id, 'Middle turn');
    const branch = rt.repos.branches.getByExpert(consultation.id, expert.id)!;
    rt.repos.analysis.save({
      id: 'art_digest_for_context', consultationId: consultation.id, type: 'branch_digest', roundId: null,
      branchId: branch.id, title: 'Digest', structuredResult: {}, rawResult: 'Earlier branch position summarized.',
      generatorModelId: null, generatorChannelId: null, promptTemplateVersionId: null, createdAt: new Date().toISOString(),
    }, []);

    const result = await rt.services.manualRounds.askExpert(consultation.id, expert.id, 'Latest turn');
    const invocation = rt.repos.invocations.listByDispatch(result.dispatches[0]!.id)[0]!;

    expect(invocation.requestMetadata.sourceMessageIds).toHaveLength(3); // opening anchor + two recent messages
    expect(invocation.requestMetadata.branchDigestId).toBe('art_digest_for_context');
    expect(invocation.requestMetadata.messageCount).toBe(3);
  });
});

describe('manual mode — routing & fallback', () => {
  it('falls back to the next route on a definite quota-exhausted error', async () => {
    const rt = makeRuntime();
    const family = seedFamily(rt);
    const model = seedModel(rt, family.id);
    const bad = seedChannel(rt, { label: 'quota', fake: { mode: 'error', errorClass: 'quota_exhausted' } });
    const good = seedChannel(rt, { label: 'good', fake: { mode: 'fixed', text: 'from fallback' } });
    const expert = seedExpert(rt, family.id, [
      { channelId: bad.id, modelId: model.id, priority: 0 },
      { channelId: good.id, modelId: model.id, priority: 1 },
    ]);
    const consultation = rt.services.consultations.create({ title: 'FB', interactionMode: 'manual', expertIds: [expert.id] });
    const result = await rt.services.manualRounds.broadcast(consultation.id, {
      dispatches: [{ expertId: expert.id, prompt: 'go' }],
    });

    const invocations = rt.repos.invocations.listByDispatch(result.dispatches[0]!.id);
    expect(invocations).toHaveLength(2);
    expect(invocations[0]!.status).toBe('failed_retryable');
    expect(invocations[0]!.errorClass).toBe('quota_exhausted');
    expect(invocations[1]!.status).toBe('completed');
    expect(invocations[1]!.channelId).toBe(good.id);
  });

  it('does NOT auto-switch channels on a timeout (uncertain error)', async () => {
    const rt = makeRuntime();
    rt.services.settings.updateGeneral({ defaultTimeoutMs: 40 });
    const family = seedFamily(rt);
    const model = seedModel(rt, family.id);
    const slow = seedChannel(rt, { label: 'slow', fake: { delayMs: 300 } });
    const good = seedChannel(rt, { label: 'good', fake: { mode: 'fixed', text: 'never reached' } });
    const expert = seedExpert(rt, family.id, [
      { channelId: slow.id, modelId: model.id, priority: 0 },
      { channelId: good.id, modelId: model.id, priority: 1 },
    ]);
    const consultation = rt.services.consultations.create({ title: 'TO', interactionMode: 'manual', expertIds: [expert.id] });
    const result = await rt.services.manualRounds.broadcast(consultation.id, {
      dispatches: [{ expertId: expert.id, prompt: 'go' }],
    });

    const invocations = rt.repos.invocations.listByDispatch(result.dispatches[0]!.id);
    expect(invocations).toHaveLength(1); // no fallback attempt
    expect(invocations[0]!.status).toBe('failed_uncertain');
    expect(invocations[0]!.errorClass).toBe('timeout');
  });

  it('does not auto-call a premium route when premium is disabled', async () => {
    const rt = makeRuntime();
    const family = seedFamily(rt);
    const model = seedModel(rt, family.id);
    const premium = seedChannel(rt, { label: 'premium', fake: { mode: 'fixed', text: 'premium answer' } });
    const standard = seedChannel(rt, { label: 'standard', fake: { mode: 'fixed', text: 'standard answer' } });
    const expert = seedExpert(rt, family.id, [
      { channelId: premium.id, modelId: model.id, priority: 0, costTier: 'premium' },
      { channelId: standard.id, modelId: model.id, priority: 1, costTier: 'standard' },
    ]);
    const consultation = rt.services.consultations.create({ title: 'Prem', interactionMode: 'manual', expertIds: [expert.id], premiumEnabled: false });
    const result = await rt.services.manualRounds.broadcast(consultation.id, {
      dispatches: [{ expertId: expert.id, prompt: 'go' }],
    });

    const invocations = rt.repos.invocations.listByDispatch(result.dispatches[0]!.id);
    expect(invocations.every((i) => i.channelId !== premium.id)).toBe(true);
    expect(invocations.at(-1)!.channelId).toBe(standard.id);
    expect(invocations.at(-1)!.parsedResponse).toBe('standard answer');
  });

  it('skips queued premium routes once the configured round budget is reached', async () => {
    const rt = makeRuntime();
    const family = seedFamily(rt);
    const model = seedModel(rt, family.id);
    const premium = seedChannel(rt, { label: 'premium', fake: { mode: 'fixed', text: 'must not run' } });
    const standard = seedChannel(rt, { label: 'standard', fake: { mode: 'fixed', text: 'budget fallback' } });
    const expert = seedExpert(rt, family.id, [
      { channelId: premium.id, modelId: model.id, priority: 0, costTier: 'premium' },
      { channelId: standard.id, modelId: model.id, priority: 1, costTier: 'standard' },
    ]);
    const consultation = rt.services.consultations.create({
      title: 'Budget', interactionMode: 'manual', expertIds: [expert.id], premiumEnabled: true, perRoundBudgetUsd: 0,
    });

    const result = await rt.services.manualRounds.askExpert(consultation.id, expert.id, 'go');
    const invocations = rt.repos.invocations.listByDispatch(result.dispatches[0]!.id);

    expect(invocations[0]).toMatchObject({ channelId: premium.id, status: 'failed_retryable', errorClass: 'config_error' });
    expect(invocations[0]!.rawError).toContain('budget');
    expect(invocations[1]).toMatchObject({ channelId: standard.id, status: 'completed', parsedResponse: 'budget fallback' });
  });

  it('one expert failing does not block the others', async () => {
    const rt = makeRuntime();
    const failing = seedFakeExpert(rt, { fake: { mode: 'error', errorClass: 'uncertain' } });
    const ok = seedFakeExpert(rt, { fake: { mode: 'fixed', text: 'fine' } });
    const consultation = rt.services.consultations.create({ title: 'Mix', interactionMode: 'manual', expertIds: [failing.id, ok.id] });
    const result = await rt.services.manualRounds.broadcast(consultation.id, {
      dispatches: [
        { expertId: failing.id, prompt: 'go' },
        { expertId: ok.id, prompt: 'go' },
      ],
    });
    const statuses = result.dispatches.map((d) => rt.repos.dispatches.get(d.id)!.status);
    expect(statuses).toContain('completed');
    expect(statuses).toContain('failed');
  });

  it('estimates context before sending and advances past a model that cannot fit it', async () => {
    const rt = makeRuntime();
    const family = seedFamily(rt);
    const tiny = seedModel(rt, family.id, { label: 'tiny', contextLimit: 12, outputLimit: 8 });
    const roomy = seedModel(rt, family.id, { label: 'roomy', contextLimit: 1000, outputLimit: 20 });
    const channel = seedChannel(rt, { fake: { mode: 'fixed', text: 'fits roomy model' } });
    const expert = seedExpert(rt, family.id, [
      { channelId: channel.id, modelId: tiny.id, priority: 0 },
      { channelId: channel.id, modelId: roomy.id, priority: 1 },
    ]);
    const consultation = rt.services.consultations.create({ title: 'Context', interactionMode: 'manual', expertIds: [expert.id] });

    const result = await rt.services.manualRounds.askExpert(consultation.id, expert.id, 'This prompt is intentionally longer than twelve context tokens.');
    const invocations = rt.repos.invocations.listByDispatch(result.dispatches[0]!.id);

    expect(invocations[0]!.rawError).toContain('exceeds model limit');
    expect(invocations[1]).toMatchObject({ modelId: roomy.id, status: 'completed', parsedResponse: 'fits roomy model' });
  });
});

describe('manual mode — manual web import', () => {
  it('produces a copyable prompt and accepts a human reply', async () => {
    const rt = makeRuntime();
    const family = seedFamily(rt);
    const model = seedModel(rt, family.id);
    const manual = seedManualChannel(rt);
    const expert = seedExpert(rt, family.id, [{ channelId: manual.id, modelId: model.id }]);
    const consultation = rt.services.consultations.create({
      title: 'Manual',
      interactionMode: 'manual',
      sharedMaterial: 'material',
      expertIds: [expert.id],
    });
    const result = await rt.services.manualRounds.broadcast(consultation.id, {
      dispatches: [{ expertId: expert.id, prompt: 'Please analyse' }],
    });
    const dispatch = result.dispatches[0]!;
    expect(rt.repos.dispatches.get(dispatch.id)!.status).toBe('manual_pending');
    const pending = rt.repos.invocations.listByDispatch(dispatch.id)[0]!;
    expect(pending.status).toBe('waiting_manual');
    expect(pending.actualPrompt).toContain('Please analyse'); // the copyable prompt
    expect(pending.requestMetadata.expertPromptWrapperVersionId).toBeTruthy();

    const invocation = rt.services.invocationActions.submitManualReply(dispatch.id, 'Human-pasted answer');
    expect(invocation.status).toBe('completed');
    expect(invocation.costType).toBe('manual');
    const branch = rt.repos.branches.getByExpert(consultation.id, expert.id)!;
    const assistant = rt.repos.messages.listByBranch(branch.id).find((m) => m.role === 'assistant');
    expect(assistant?.content).toBe('Human-pasted answer');
    expect(rt.repos.dispatches.get(dispatch.id)!.status).toBe('completed');
  });
});

describe('manual mode — concurrency limit', () => {
  it('never exceeds the configured max concurrency', async () => {
    const rt = makeRuntime();
    rt.services.settings.updateGeneral({ maxConcurrency: 2 });

    let active = 0;
    let peak = 0;
    const counting: ChannelAdapter = {
      type: 'fake',
      async invoke(_req: AdapterRequest) {
        active += 1;
        peak = Math.max(peak, active);
        await new Promise((r) => setTimeout(r, 15));
        active -= 1;
        return { status: 'completed', text: 'ok', raw: null, providerSessionId: null, usage: null, costType: 'free', estimatedCost: null };
      },
      async checkReadiness() {
        return { status: 'ready', detail: null, lastError: null, detectedCapabilities: null };
      },
    };
    rt.adapters.register(counting);

    const experts = Array.from({ length: 8 }, () => seedFakeExpert(rt));
    const consultation = rt.services.consultations.create({ title: 'Conc', interactionMode: 'manual', expertIds: experts.map((e) => e.id) });
    await rt.services.manualRounds.broadcast(consultation.id, {
      dispatches: experts.map((e) => ({ expertId: e.id, prompt: 'go' })),
    });

    expect(peak).toBeLessThanOrEqual(2);
    expect(peak).toBeGreaterThan(0);
  });
});
