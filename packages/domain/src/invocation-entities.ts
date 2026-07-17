import type {
  CostType,
  DispatchGeneratedBy,
  DispatchStatus,
  DispatchStrategy,
  ErrorClass,
  InvocationStatus,
} from './enums.ts';

/** Token usage as reported by a provider (any field may be unknown). */
export interface Usage {
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  reasoningTokens: number | null;
}

/** A request prepared for one expert in one round. */
export interface Dispatch {
  id: string;
  consultationId: string;
  roundId: string;
  branchId: string;
  expertId: string;
  originalUserMessage: string;
  finalExpertPrompt: string;
  strategy: DispatchStrategy;
  generatedBy: DispatchGeneratedBy;
  promptTemplateVersionId: string | null;
  purpose: string | null;
  status: DispatchStatus;
  createdAt: string;
  updatedAt: string;
}

/**
 * One actual channel call made to satisfy a dispatch. A dispatch may have several
 * invocations (e.g. CLI quota exhausted → OpenRouter succeeded). Each is recorded
 * independently; the branch never carries a mutable `channelUsed` field.
 */
export interface Invocation {
  id: string;
  dispatchId: string;
  consultationId: string;
  expertId: string;
  modelId: string | null;
  channelId: string | null;
  attempt: number;
  actualPrompt: string;
  requestMetadata: Record<string, unknown>;
  providerSessionId: string | null;
  status: InvocationStatus;
  rawResponse: string | null;
  parsedResponse: string | null;
  partialOutput: string | null;
  usage: Usage | null;
  estimatedCost: number | null;
  costType: CostType;
  rawError: string | null;
  errorClass: ErrorClass;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

/** A streamed chunk of an invocation, persisted so partial output survives crashes. */
export interface InvocationChunk {
  id: string;
  invocationId: string;
  seq: number;
  delta: string;
  /** 'text' is answer output; 'reasoning' is plaintext chain-of-thought. */
  kind: 'text' | 'reasoning';
  createdAt: string;
}

/** A billing/usage ledger row, aggregated for the config usage view. */
export interface UsageRecord {
  id: string;
  consultationId: string | null;
  invocationId: string | null;
  expertId: string | null;
  modelId: string | null;
  channelId: string | null;
  costType: CostType;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  estimatedCost: number | null;
  currency: string;
  createdAt: string;
}

export function emptyUsage(): Usage {
  return { inputTokens: null, outputTokens: null, totalTokens: null, reasoningTokens: null };
}
