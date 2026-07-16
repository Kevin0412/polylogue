import { z } from 'zod';

/**
 * Runtime contracts for model-produced structured output. The DispatchPlan is
 * strict — an invalid plan must never be executed blindly (plan §9.3). Analysis
 * schemas are more lenient (defaulting arrays) since they are descriptive, not
 * control-flow, and are repaired on parse failure.
 */

export const dispatchStrategySchema = z.enum([
  'verbatim_broadcast',
  'wrapped_broadcast',
  'specialized',
  'no_call',
]);

export const plannedDispatchSchema = z.object({
  expertId: z.string().min(1),
  prompt: z.string(),
  purpose: z.string().default(''),
  expectsNovelPerspective: z.boolean().default(true),
});

export const dispatchPlanSchema = z.object({
  strategy: dispatchStrategySchema,
  directAnswerAllowed: z.boolean().default(false),
  reason: z.string().default(''),
  dispatches: z.array(plannedDispatchSchema).default([]),
  manualExpertsExpected: z.array(z.string()).default([]),
  estimatedValue: z.string().default(''),
  stopAfterThisRound: z.boolean().default(false),
});
export type DispatchPlan = z.infer<typeof dispatchPlanSchema>;
export type PlannedDispatch = z.infer<typeof plannedDispatchSchema>;

export const expertMemoryStateSchema = z.object({
  currentStance: z.string().default(''),
  notableContributions: z.array(z.string()).default([]),
  reliabilityConcerns: z.array(z.string()).default([]),
  lastUsefulRound: z.number().int().default(0),
});

export const consultationMemorySchema = z.object({
  userGoal: z.string().default(''),
  currentFocus: z.string().default(''),
  confirmedFindings: z.array(z.string()).default([]),
  disagreements: z.array(z.string()).default([]),
  openQuestions: z.array(z.string()).default([]),
  expertStates: z.record(z.string(), expertMemoryStateSchema).default({}),
  recentDecisions: z.array(z.string()).default([]),
  nextPossibleDirections: z.array(z.string()).default([]),
});
export type ConsultationMemoryData = z.infer<typeof consultationMemorySchema>;

export const synthesisCitationSchema = z.object({
  expertId: z.string(),
  claim: z.string(),
  messageIds: z.array(z.string()).default([]),
});

export const synthesisResultSchema = z.object({
  answer: z.string(),
  citations: z.array(synthesisCitationSchema).default([]),
  preservedDisagreements: z.array(z.string()).default([]),
  minorityViews: z.array(z.string()).default([]),
});
export type SynthesisResult = z.infer<typeof synthesisResultSchema>;

export const evidenceRefSchema = z.object({
  messageId: z.string().default(''),
  quote: z.string().default(''),
});

/**
 * Analysis models frequently return traceable objects ({expert, msgId, insight…})
 * where plain prose was asked for. That extra provenance is exactly what plan §10
 * wants — accept both shapes instead of discarding the structured result.
 */
export const looseItemSchema = z.union([z.string(), z.record(z.string(), z.unknown())]);
export type LooseItem = z.infer<typeof looseItemSchema>;
/** Coerce the scalar shapes models actually emit (bare string, boolean, null) into a list. */
const looseList = () =>
  z.preprocess((value) => {
    if (value == null) return [];
    if (Array.isArray(value)) return value;
    if (typeof value === 'string') return value.trim() ? [value] : [];
    if (typeof value === 'object') return [value];
    return [];
  }, z.array(looseItemSchema).default([]));

export const branchDigestSchema = z.object({
  initialJudgment: z.string().default(''),
  development: z.string().default(''),
  revisionsAfterChallenge: looseList(),
  finalPositions: looseList(),
  retractedOrWeakened: looseList(),
  uniqueObservations: looseList(),
  citedEvidence: z.array(evidenceRefSchema).default([]),
  uncertainties: looseList(),
  possibleIssues: looseList(),
  messageRefs: z.array(z.string()).default([]),
});
export type BranchDigest = z.infer<typeof branchDigestSchema>;

export const crossExpertAnalysisSchema = z.object({
  consensus: looseList(),
  disagreements: looseList(),
  uniqueInsights: looseList(),
  redundancies: looseList(),
  informationGain: looseList(),
  styleDifferences: looseList(),
  answeredTheQuestion: looseList(),
  genericAnswers: looseList(),
  promptInducedDivergence: looseList(),
});
export type CrossExpertAnalysis = z.infer<typeof crossExpertAnalysisSchema>;

export const evidenceLedgerEntrySchema = z.object({
  claim: z.string().default(''),
  supportingExperts: z.array(z.string()).default([]),
  opposingExperts: z.array(z.string()).default([]),
  material: z.array(z.string()).default([]),
  responseRefs: z.array(z.string()).default([]),
  confidence: z.string().default('unknown'),
  toVerify: z.array(z.string()).default([]),
});

export const evidenceLedgerSchema = z.object({
  claims: z.array(evidenceLedgerEntrySchema).default([]),
});
export type EvidenceLedger = z.infer<typeof evidenceLedgerSchema>;

export const checkpointSchema = z.object({
  consensus: z.string().default(''),
  disagreements: z.string().default(''),
  perExpertStance: z.record(z.string(), looseItemSchema).default({}),
  uniqueInsights: looseList(),
  redundantClusters: looseList(),
  possibleOverreach: looseList(),
  evidenceLedger: z.array(evidenceLedgerEntrySchema).default([]),
  openQuestions: looseList(),
  suggestedNextDirections: looseList(),
  branchPositions: z.record(z.string(), z.string()).default({}),
  handoffContext: z.string().default(''),
});
export type CheckpointData = z.infer<typeof checkpointSchema>;

export const handoffSchema = z.object({
  originalGoal: z.string().default(''),
  materialSummary: z.string().default(''),
  confirmedConclusions: looseList(),
  importantDisagreements: looseList(),
  uniqueInsights: looseList(),
  risks: looseList(),
  stagePosition: z.string().default(''),
  recommendedNextSteps: looseList(),
  keyMessageRefs: z.array(z.string()).default([]),
});
export type HandoffContext = z.infer<typeof handoffSchema>;
