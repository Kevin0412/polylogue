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

export const branchDigestSchema = z.object({
  initialJudgment: z.string().default(''),
  development: z.string().default(''),
  revisionsAfterChallenge: z.array(z.string()).default([]),
  finalPositions: z.array(z.string()).default([]),
  retractedOrWeakened: z.array(z.string()).default([]),
  uniqueObservations: z.array(z.string()).default([]),
  citedEvidence: z.array(evidenceRefSchema).default([]),
  uncertainties: z.array(z.string()).default([]),
  possibleIssues: z.array(z.string()).default([]),
  messageRefs: z.array(z.string()).default([]),
});
export type BranchDigest = z.infer<typeof branchDigestSchema>;

export const crossExpertAnalysisSchema = z.object({
  consensus: z.array(z.string()).default([]),
  disagreements: z.array(z.string()).default([]),
  uniqueInsights: z.array(z.string()).default([]),
  redundancies: z.array(z.string()).default([]),
  informationGain: z.array(z.string()).default([]),
  styleDifferences: z.array(z.string()).default([]),
  answeredTheQuestion: z.array(z.string()).default([]),
  genericAnswers: z.array(z.string()).default([]),
  promptInducedDivergence: z.array(z.string()).default([]),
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
  perExpertStance: z.record(z.string(), z.string()).default({}),
  uniqueInsights: z.array(z.string()).default([]),
  redundantClusters: z.array(z.string()).default([]),
  possibleOverreach: z.array(z.string()).default([]),
  evidenceLedger: z.array(evidenceLedgerEntrySchema).default([]),
  openQuestions: z.array(z.string()).default([]),
  suggestedNextDirections: z.array(z.string()).default([]),
  branchPositions: z.record(z.string(), z.string()).default({}),
  handoffContext: z.string().default(''),
});
export type CheckpointData = z.infer<typeof checkpointSchema>;

export const handoffSchema = z.object({
  originalGoal: z.string().default(''),
  materialSummary: z.string().default(''),
  confirmedConclusions: z.array(z.string()).default([]),
  importantDisagreements: z.array(z.string()).default([]),
  uniqueInsights: z.array(z.string()).default([]),
  risks: z.array(z.string()).default([]),
  stagePosition: z.string().default(''),
  recommendedNextSteps: z.array(z.string()).default([]),
  keyMessageRefs: z.array(z.string()).default([]),
});
export type HandoffContext = z.infer<typeof handoffSchema>;
