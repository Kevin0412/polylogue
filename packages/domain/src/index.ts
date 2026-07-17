// Enums & unions
export type {
  InteractionMode,
  AdapterType,
  Capability,
  CostTier,
  CostType,
  MessageRole,
  DispatchGeneratedBy,
  DispatchStrategy,
  DispatchStatus,
  InvocationStatus,
  ErrorClass,
  ReadinessStatus,
  ModelOrigin,
  ReasoningEffort,
  ArtifactType,
  ArtifactSourceType,
} from './enums.ts';
export { ALL_CAPABILITIES } from './enums.ts';

// Fallback / status logic
export {
  allowsAutoFallback,
  isUncertain,
  statusForErrorClass,
  isTerminal,
  isInFlight,
} from './fallback.ts';

// Config entities
export type {
  ModelFamily,
  ModelProfile,
  ChannelCapabilities,
  ReadinessState,
  ChannelInstance,
  ExpertRoute,
  ExpertProfile,
  ExpertSet,
} from './config-entities.ts';
export { emptyChannelCapabilities, unknownReadiness } from './config-entities.ts';

// Consultation entities
export type {
  Consultation,
  ConsultationExpert,
  Round,
  Branch,
  Message,
  ChannelSessionState,
  Attachment,
} from './consultation-entities.ts';

// Invocation entities
export type {
  Usage,
  Dispatch,
  Invocation,
  InvocationChunk,
  UsageRecord,
} from './invocation-entities.ts';
export { emptyUsage } from './invocation-entities.ts';

// Analysis entities
export type {
  AnalysisArtifact,
  ArtifactSource,
  Checkpoint,
  ConsultationMemory,
} from './analysis-entities.ts';

// Prompt entities
export type { PromptTemplate, PromptTemplateVersion, PromptTemplateKey } from './prompt-entities.ts';
export { PROMPT_TEMPLATE_KEYS } from './prompt-entities.ts';

// Settings
export type {
  CoordinatorSettings,
  AnalysisSettings,
  GeneralSettings,
  AppSettings,
} from './settings.ts';
export {
  defaultCoordinatorSettings,
  defaultAnalysisSettings,
  defaultGeneralSettings,
  defaultAppSettings,
} from './settings.ts';

// Structured schemas & inferred types
export {
  dispatchStrategySchema,
  plannedDispatchSchema,
  dispatchPlanSchema,
  consultationMemorySchema,
  expertMemoryStateSchema,
  synthesisCitationSchema,
  synthesisResultSchema,
  branchDigestSchema,
  crossExpertAnalysisSchema,
  evidenceLedgerEntrySchema,
  evidenceLedgerSchema,
  checkpointSchema,
  handoffSchema,
  evidenceRefSchema,
} from './schemas.ts';
export type {
  DispatchPlan,
  PlannedDispatch,
  ConsultationMemoryData,
  SynthesisResult,
  BranchDigest,
  CrossExpertAnalysis,
  EvidenceLedger,
  CheckpointData,
  HandoffContext,
} from './schemas.ts';
