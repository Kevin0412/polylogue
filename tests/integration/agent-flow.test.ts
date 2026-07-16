import { describe, it, expect } from 'vitest';
import {
  makeRuntime,
  seedChannel,
  seedExpert,
  seedFakeExpert,
  seedFamily,
  seedManualChannel,
  seedModel,
  type TestRuntime,
} from '../support/runtime.ts';

const PLAN_MARKER = 'Decide how to handle THIS user turn';
const SYNTH_MARKER = 'user-facing answer using ONLY';
const REPAIR_MARKER = 'Repair ONLY the format';

const SYNTH_JSON = JSON.stringify({ answer: 'Combined answer', citations: [], preservedDisagreements: [], minorityViews: [] });

function setupCoordinator(rt: TestRuntime, planJson: string, synthJson = SYNTH_JSON, repairJson?: string): void {
  const family = seedFamily(rt, 'coord');
  const model = seedModel(rt, family.id, { label: 'Coordinator', providerModelId: 'coord-model' });
  const byMarker: Record<string, string> = { [PLAN_MARKER]: planJson, [SYNTH_MARKER]: synthJson };
  if (repairJson) byMarker[REPAIR_MARKER] = repairJson;
  const channel = seedChannel(rt, { label: 'coord-channel', fake: { byMarker } });
  rt.services.settings.updateCoordinator({ coordinatorModelId: model.id, coordinatorChannelId: channel.id, autoExecutePlan: true });
}

describe('agent mode — planning & dispatch', () => {
  it('verbatim broadcast sends the user message exactly (never the model rewrite)', async () => {
    const rt = makeRuntime();
    const a = seedFakeExpert(rt);
    const b = seedFakeExpert(rt);
    setupCoordinator(rt, JSON.stringify({ strategy: 'verbatim_broadcast', directAnswerAllowed: false, reason: 'compare models', dispatches: [{ expertId: a.id, prompt: 'REWRITTEN A' }, { expertId: b.id, prompt: 'REWRITTEN B' }] }));
    const consultation = rt.services.consultations.create({ title: 'Agent', interactionMode: 'agent', expertIds: [a.id, b.id] });

    const result = await rt.services.coordinator.runAgentRound(consultation.id, 'the real question');

    expect(result.plan?.strategy).toBe('verbatim_broadcast');
    expect(result.dispatches).toHaveLength(2);
    for (const d of result.dispatches) {
      expect(rt.repos.dispatches.get(d.id)!.finalExpertPrompt).toBe('the real question'); // verbatim override
    }
    const coordMsg = rt.repos.messages.get(result.coordinatorMessageId!);
    expect(coordMsg?.role).toBe('coordinator');
    expect(coordMsg?.content).toBe('Combined answer');
    expect(coordMsg?.metadata.templateVersionId).toBeTruthy();
    expect((coordMsg?.metadata.coordinatorCall as { modelId?: string }).modelId).toBeTruthy();
    expect(rt.repos.memories.latest(consultation.id)?.version).toBe(1);
  });

  it('specialized dispatch records each expert distinct prompt', async () => {
    const rt = makeRuntime();
    const a = seedFakeExpert(rt);
    const b = seedFakeExpert(rt);
    setupCoordinator(rt, JSON.stringify({ strategy: 'specialized', directAnswerAllowed: false, reason: 'divide work', dispatches: [{ expertId: a.id, prompt: 'Task A' }, { expertId: b.id, prompt: 'Task B' }] }));
    const consultation = rt.services.consultations.create({ title: 'Agent', interactionMode: 'agent', expertIds: [a.id, b.id] });

    const result = await rt.services.coordinator.runAgentRound(consultation.id, 'solve it');
    const byExpert = new Map(result.dispatches.map((d) => [d.expertId, rt.repos.dispatches.get(d.id)!.finalExpertPrompt]));
    expect(byExpert.get(a.id)).toBe('Task A');
    expect(byExpert.get(b.id)).toBe('Task B');
  });

  it('enforces first-round-all and verbatim policy over a narrower specialized proposal', async () => {
    const rt = makeRuntime();
    const experts = [seedFakeExpert(rt), seedFakeExpert(rt), seedFakeExpert(rt)];
    setupCoordinator(rt, JSON.stringify({
      strategy: 'specialized', directAnswerAllowed: false, reason: 'narrow proposal',
      dispatches: [{ expertId: experts[0]!.id, prompt: 'rewritten' }],
    }));
    rt.services.settings.updateCoordinator({ firstRoundCallsAll: true, allowSpecializedRewrite: false });
    const consultation = rt.services.consultations.create({ title: 'Policy', interactionMode: 'agent', expertIds: experts.map((expert) => expert.id) });

    const result = await rt.services.coordinator.runAgentRound(consultation.id, 'verbatim source');

    expect(result.plan?.strategy).toBe('verbatim_broadcast');
    expect(result.dispatches).toHaveLength(3);
    expect(result.dispatches.every((dispatch) => dispatch.finalExpertPrompt === 'verbatim source')).toBe(true);
  });

  it('does not blindly call experts when the plan fails schema validation', async () => {
    const rt = makeRuntime();
    const a = seedFakeExpert(rt);
    setupCoordinator(rt, 'this is not json at all', SYNTH_JSON, 'still not valid json');
    const consultation = rt.services.consultations.create({ title: 'Agent', interactionMode: 'agent', expertIds: [a.id] });

    const result = await rt.services.coordinator.runAgentRound(consultation.id, 'question');
    expect(result.plan).toBeNull();
    expect(result.planError).toBeTruthy();
    expect(result.dispatches).toHaveLength(0);
  });

  it('repairs a malformed-but-recoverable plan', async () => {
    const rt = makeRuntime();
    const a = seedFakeExpert(rt);
    const validPlan = JSON.stringify({ strategy: 'verbatim_broadcast', directAnswerAllowed: false, reason: 'x', dispatches: [{ expertId: a.id, prompt: 'q' }] });
    setupCoordinator(rt, 'oops not json', SYNTH_JSON, validPlan);
    const consultation = rt.services.consultations.create({ title: 'Agent', interactionMode: 'agent', expertIds: [a.id] });

    const result = await rt.services.coordinator.runAgentRound(consultation.id, 'question');
    expect(result.plan?.strategy).toBe('verbatim_broadcast');
    expect(result.dispatches).toHaveLength(1);
  });

  it('persists a plan for approval without dispatching, then executes it exactly once', async () => {
    const rt = makeRuntime();
    const expert = seedFakeExpert(rt);
    setupCoordinator(rt, JSON.stringify({ strategy: 'verbatim_broadcast', directAnswerAllowed: false, reason: 'review first', dispatches: [{ expertId: expert.id, prompt: 'rewritten' }] }));
    rt.services.settings.updateCoordinator({ showPlanBeforeExecute: true, autoExecutePlan: false });
    const consultation = rt.services.consultations.create({ title: 'Approval', interactionMode: 'agent', expertIds: [expert.id] });

    const planned = await rt.services.coordinator.runAgentRound(consultation.id, 'original words');
    expect(planned.awaitingApproval).toBe(true);
    expect(rt.repos.dispatches.listByRound(planned.round.id)).toHaveLength(0);

    const executed = await rt.services.coordinator.executePlannedRound(consultation.id, planned.round.id);
    expect(executed.awaitingApproval).toBe(false);
    expect(executed.dispatches).toHaveLength(1);
    expect(executed.dispatches[0]!.finalExpertPrompt).toBe('original words');
    await expect(rt.services.coordinator.executePlannedRound(consultation.id, planned.round.id)).rejects.toThrow('already been executed');
  });
});

describe('agent mode — manual pending continuation', () => {
  it('runs auto experts, then continues synthesis after a manual reply', async () => {
    const rt = makeRuntime();
    const family = seedFamily(rt);
    const model = seedModel(rt, family.id);
    const manual = seedManualChannel(rt);
    const expert = seedExpert(rt, family.id, [{ channelId: manual.id, modelId: model.id }]);
    setupCoordinator(rt, JSON.stringify({ strategy: 'verbatim_broadcast', directAnswerAllowed: false, reason: 'x', dispatches: [{ expertId: expert.id, prompt: 'q' }] }));
    const consultation = rt.services.consultations.create({ title: 'Agent', interactionMode: 'agent', expertIds: [expert.id] });

    const result = await rt.services.coordinator.runAgentRound(consultation.id, 'the question');
    expect(result.pendingManualExpertIds).toContain(expert.id);
    expect(result.coordinatorMessageId).toBeNull();

    const dispatchId = result.dispatches[0]!.id;
    rt.services.invocationActions.submitManualReply(dispatchId, 'the human answer');
    const message = await rt.services.coordinator.resynthesize(result.round.id);
    expect(rt.repos.messages.get(message.id)?.metadata.replyCount).toBe(1);
    expect(rt.repos.memories.latest(consultation.id)?.version).toBe(1);
  });
});
