// Ports
export * from './ports/adapter.ts';
export * from './ports/repositories.ts';
export * from './ports/events.ts';

// Prompts
export { DEFAULT_PROMPTS } from './prompts/defaults.ts';
export type { PromptTemplateDefault } from './prompts/defaults.ts';
export {
  PromptTemplateService,
  renderTemplate,
} from './prompts/prompt-service.ts';
export type { PromptVars, RenderedPrompt, TemplateWithVersions } from './prompts/prompt-service.ts';

// Services
export type { AppDeps } from './services/deps.ts';
export { SettingsService } from './services/settings-service.ts';
export { estimateCost } from './services/cost.ts';
export { adapterNeedsSecret, planRoutes, checkPreconditions } from './services/routing.ts';
export type { PremiumPolicy, PreconditionResult } from './services/routing.ts';
export { ContextBuilder, estimateContextTokens } from './services/context-builder.ts';
export type { BuiltContext, BuildContextParams } from './services/context-builder.ts';
export { InvocationEngine } from './services/invocation-engine.ts';
export type { RunDispatchOptions } from './services/invocation-engine.ts';
export { InvocationActions } from './services/invocation-actions.ts';
export { ConsultationService } from './services/consultation-service.ts';
export type { CreateConsultationInput } from './services/consultation-service.ts';
export { AttachmentService } from './services/attachment-service.ts';
export type { AttachmentInput } from './services/attachment-service.ts';
export { ManualRoundService } from './services/manual-round-service.ts';
export type { ManualDispatchInput, BroadcastParams, RoundResult } from './services/manual-round-service.ts';
export { toModelSpec, toChannelConfig } from './services/runtime-config.ts';
export { ConsultationReadService } from './services/consultation-read-service.ts';
export type {
  ConsultationDetail,
  RoundView,
  DispatchView,
  BranchView,
  ExpertMembershipView,
  PendingManualTask,
  ExpertResponseView,
} from './services/consultation-read-service.ts';

// Config services
export { ModelCatalogService } from './services/config/model-catalog-service.ts';
export type { FamilyInput, ModelInput } from './services/config/model-catalog-service.ts';
export { ChannelService, validateSecretReference } from './services/config/channel-service.ts';
export type { ChannelInput } from './services/config/channel-service.ts';
export { ExpertService } from './services/config/expert-service.ts';
export type { ExpertInput, RouteInput, ExpertSetInput, ExpertTestResult } from './services/config/expert-service.ts';
export { ConfigIoService } from './services/config/config-io-service.ts';
export type { ConfigBundle } from './services/config/config-io-service.ts';
export { SeedService } from './services/config/seed-service.ts';
export { recoverInterrupted } from './services/recovery.ts';

// Agent / coordinator mode
export { LlmClient } from './services/agent/llm-client.ts';
export type { CompleteParams, CompleteResult } from './services/agent/llm-client.ts';
export { CoordinatorService } from './services/agent/coordinator-service.ts';
export type { AgentRoundResult } from './services/agent/coordinator-service.ts';
export { AgentMemoryService } from './services/agent/memory-service.ts';
export { parseStructured, extractJson } from './services/agent/structured.ts';

// Analysis artifacts + checkpoints
export { AnalysisService } from './services/analysis/analysis-service.ts';

export { createServices } from './services/index.ts';
export type { Services } from './services/index.ts';
