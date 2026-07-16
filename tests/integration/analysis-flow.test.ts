import { describe, it, expect } from 'vitest';
import { makeRuntime, seedChannel, seedFakeExpert, seedFamily, seedModel, type TestRuntime } from '../support/runtime.ts';
import { truncateToTokenBudget } from '../../packages/application/src/services/analysis/analysis-context.ts';

const MARKERS = {
  digest: 'Summarize this single expert',
  comparison: 'Compare the expert replies',
  checkpoint: 'Produce a stage checkpoint',
  handoff: 'Produce a compact handoff',
};

const DIGEST = JSON.stringify({ initialJudgment: 'init', development: 'dev', finalPositions: ['fp'], uniqueObservations: ['uo'], messageRefs: [] });
const COMPARISON = JSON.stringify({ consensus: ['c1'], disagreements: ['d1'], uniqueInsights: ['u1'], redundancies: ['r1'], promptInducedDivergence: ['prompt-caused'] });
const CHECKPOINT = JSON.stringify({ consensus: 'cons', disagreements: 'dis', uniqueInsights: ['ui'], possibleOverreach: ['over'], evidenceLedger: [{ claim: 'x', confidence: 'low' }], openQuestions: ['oq'], suggestedNextDirections: ['nd'], handoffContext: 'hc' });
const HANDOFF = JSON.stringify({ originalGoal: 'g', confirmedConclusions: ['cc'], recommendedNextSteps: ['ns'] });

function setupAnalysisCoordinator(rt: TestRuntime): void {
  const family = seedFamily(rt, 'coord');
  const model = seedModel(rt, family.id, { providerModelId: 'coord' });
  const channel = seedChannel(rt, {
    label: 'coord',
    fake: { byMarker: { [MARKERS.digest]: DIGEST, [MARKERS.comparison]: COMPARISON, [MARKERS.checkpoint]: CHECKPOINT, [MARKERS.handoff]: HANDOFF } },
  });
  rt.services.settings.updateCoordinator({ coordinatorModelId: model.id, coordinatorChannelId: channel.id });
}

async function seedConsultationWithReplies(rt: TestRuntime): Promise<string> {
  const a = seedFakeExpert(rt);
  const b = seedFakeExpert(rt);
  const consultation = rt.services.consultations.create({ title: 'Analysis', interactionMode: 'manual', originPrompt: 'analyse the text', sharedMaterial: 'material', expertIds: [a.id, b.id] });
  await rt.services.manualRounds.broadcast(consultation.id, { dispatches: [{ expertId: a.id, prompt: 'go' }, { expertId: b.id, prompt: 'go' }] });
  return consultation.id;
}

describe('analysis pipeline', () => {
  it('keeps traceable head and tail excerpts within an analysis context budget', () => {
    const source = `HEAD-${'x'.repeat(1000)}-TAIL`;
    const excerpt = truncateToTokenBudget(source, 80);
    expect(excerpt).toContain('HEAD-');
    expect(excerpt).toContain('-TAIL');
    expect(excerpt).toContain('omitted for analysis context budget');
    expect(excerpt.length).toBeLessThan(source.length);
  });

  it('generates branch digests that cite branch message ids', async () => {
    const rt = makeRuntime();
    setupAnalysisCoordinator(rt);
    const id = await seedConsultationWithReplies(rt);

    const digests = await rt.services.analysis.generateBranchDigests(id);
    expect(digests).toHaveLength(2);
    for (const digest of digests) {
      const sources = rt.repos.analysis.listSources(digest.id);
      const branch = rt.repos.branches.getByExpert(id, rt.repos.experts.list().find((e) => (digest.title ?? '').includes(e.label))!.id)!;
      const assistantId = rt.repos.messages.listByBranch(branch.id).find((m) => m.role === 'assistant')!.id;
      expect(sources.some((s) => s.sourceType === 'message' && s.sourceId === assistantId)).toBe(true);
    }
  });

  it('produces a comparison and derived artifacts, separating prompt-induced divergence', async () => {
    const rt = makeRuntime();
    setupAnalysisCoordinator(rt);
    const id = await seedConsultationWithReplies(rt);

    const artifacts = await rt.services.analysis.generateComparison(id);
    const types = artifacts.map((a) => a.type);
    expect(types).toContain('round_comparison');
    expect(types).toContain('consensus_map');
    expect(types).toContain('disagreement_map');
    const disagreement = artifacts.find((a) => a.type === 'disagreement_map')!;
    expect(JSON.stringify(disagreement.structuredResult)).toContain('prompt-caused');
    expect(artifacts[0]!.generatorChannelId).toBeTruthy();
    expect(rt.services.read.getDetail(id).usage.some((record) => record.invocationId === null)).toBe(true);
  });

  it('checkpoint locks branch positions and does NOT close the consultation', async () => {
    const rt = makeRuntime();
    setupAnalysisCoordinator(rt);
    const id = await seedConsultationWithReplies(rt);
    await rt.services.analysis.generateBranchDigests(id);
    await rt.services.analysis.generateComparison(id);

    const { checkpoint, artifacts } = await rt.services.analysis.createCheckpoint(id);
    expect(Object.keys(checkpoint.branchPositions)).toHaveLength(2);
    expect(artifacts.map((a) => a.type)).toEqual(expect.arrayContaining(['checkpoint', 'evidence_ledger', 'overreach_review', 'final_synthesis']));

    // Consultation stays active and a second stage can be checkpointed.
    expect(rt.repos.consultations.get(id)!.status).toBe('active');
    const second = await rt.services.analysis.createCheckpoint(id);
    expect(second.checkpoint.index).toBe(1);
  });

  it('regenerates a handoff from saved data', async () => {
    const rt = makeRuntime();
    setupAnalysisCoordinator(rt);
    const id = await seedConsultationWithReplies(rt);

    const handoff = await rt.services.analysis.generateHandoff(id);
    expect(handoff.type).toBe('handoff_context');
    expect(JSON.stringify(handoff.structuredResult)).toContain('cc');
  });
});
