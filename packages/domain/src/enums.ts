/** How a human drives a consultation. NOT the same as a call channel. */
export type InteractionMode = 'manual' | 'agent';

/** The kind of adapter a channel uses to actually reach a model. */
export type AdapterType =
  | 'fake'
  | 'manual'
  | 'claude_cli'
  | 'codex_cli'
  | 'openai_compatible'
  | 'anthropic'
  | 'gemini';

/** Capability flags carried by both models and channels. */
export type Capability =
  | 'text'
  | 'images'
  | 'streaming'
  | 'usage'
  | 'reasoning'
  | 'system_role'
  | 'tool_calling';

export const ALL_CAPABILITIES: readonly Capability[] = [
  'text',
  'images',
  'streaming',
  'usage',
  'reasoning',
  'system_role',
  'tool_calling',
];

export type CostTier = 'free' | 'low' | 'standard' | 'premium';

/** Requested thinking depth for reasoning-capable models; null = vendor default. */
export type ReasoningEffort = 'low' | 'medium' | 'high';

/** How a completed invocation is billed — shown as a badge, never faked to $0. */
export type CostType = 'subscription' | 'api' | 'free' | 'manual' | 'unknown';

export type MessageRole = 'user' | 'assistant' | 'coordinator' | 'system';

/** Who produced a dispatch's final prompt. */
export type DispatchGeneratedBy =
  | 'human'
  | 'internal_coordinator'
  | 'external_agent'
  | 'copied';

/** The dispatch strategy for a round. */
export type DispatchStrategy =
  | 'verbatim_broadcast'
  | 'wrapped_broadcast'
  | 'specialized'
  | 'single'
  | 'no_call';

export type DispatchStatus =
  | 'pending'
  | 'dispatched'
  | 'completed'
  | 'manual_pending'
  | 'skipped'
  | 'failed';

/** Invocation state machine (plan §4.2). */
export type InvocationStatus =
  | 'queued'
  | 'running'
  | 'streaming'
  | 'completed'
  | 'waiting_manual'
  | 'failed_retryable'
  | 'failed_uncertain'
  | 'cancelled'
  | 'interrupted';

/** Classification of a failed invocation — decides auto-fallback eligibility. */
export type ErrorClass =
  | 'none'
  | 'cli_missing'
  | 'missing_api_key'
  | 'not_authenticated'
  | 'quota_exhausted'
  | 'model_unavailable'
  | 'config_error'
  | 'safe_retryable'
  | 'capability_mismatch'
  | 'timeout'
  | 'connection_reset'
  | 'process_killed'
  | 'partial_output'
  | 'uncertain'
  | 'unknown';

export type ReadinessStatus = 'unknown' | 'ready' | 'degraded' | 'unavailable';

export type ModelOrigin = 'overseas' | 'domestic' | 'other';

/** Every analysis output is modelled as one of these artifact types. */
export type ArtifactType =
  | 'branch_digest'
  | 'round_comparison'
  | 'consensus_map'
  | 'disagreement_map'
  | 'unique_insight_report'
  | 'redundancy_report'
  | 'stance_evolution'
  | 'evidence_ledger'
  | 'overreach_review'
  | 'open_questions'
  | 'next_round_suggestions'
  | 'final_synthesis'
  | 'checkpoint'
  | 'handoff_context';

export type ArtifactSourceType =
  | 'branch'
  | 'message'
  | 'response'
  | 'round'
  | 'dispatch';
