import type {
  AdapterType,
  Capability,
  ChannelCapabilities,
  CostTier,
  CostType,
  ErrorClass,
  ReadinessState,
  Usage,
} from '@polylogue/domain';

export interface AdapterImageInput {
  mimeType: string;
  /** base64-encoded image data. */
  data: string;
}

export interface AdapterMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
  images?: AdapterImageInput[];
}

/** Resolved channel config handed to an adapter. `secret` is the real key — it must never be logged. */
export interface ChannelRuntimeConfig {
  channelId: string;
  adapterType: AdapterType;
  baseUrl: string | null;
  secret: string | null;
  cliBinary: string | null;
  cliArgs: string[];
  capabilities: ChannelCapabilities;
  vendorMetadata: Record<string, unknown>;
  defaultTimeoutMs: number;
}

export interface ModelRuntimeSpec {
  modelId: string;
  providerModelId: string;
  contextLimit: number;
  outputLimit: number;
  capabilities: Capability[];
  costTier: CostTier;
  inputPricePerMToken: number | null;
  outputPricePerMToken: number | null;
  /** Thinking depth for reasoning-capable models; adapters map it to their vendor's knob. */
  reasoningEffort: 'low' | 'medium' | 'high' | null;
  /** Vendor-specific request-body extras, merged last (openai_compatible only). */
  extraParams: Record<string, unknown>;
}

export interface AdapterRequest {
  messages: AdapterMessage[];
  model: ModelRuntimeSpec;
  channel: ChannelRuntimeConfig;
  systemPrompt?: string | null;
  stream?: boolean;
  timeoutMs?: number;
  /** Provider session id to resume, if the channel supports it. */
  providerSessionId?: string | null;
  /** Stable per-seat seed (the expert id); lets deterministic adapters vary output per expert. */
  expertSeed?: string;
  /** Streaming callback. `kind` separates visible chain-of-thought ('reasoning') from the answer ('text'). */
  onChunk?: (delta: string, kind?: 'text' | 'reasoning') => void;
  signal?: AbortSignal;
}

export interface AdapterResult {
  status: 'completed' | 'manual_required';
  text: string;
  /** Plaintext chain-of-thought when the vendor exposes it (e.g. reasoning_content); never required. */
  reasoningText?: string | null;
  raw: unknown;
  providerSessionId: string | null;
  usage: Usage | null;
  costType: CostType;
  estimatedCost: number | null;
}

export interface ReadinessReport {
  status: ReadinessState['status'];
  detail: string | null;
  lastError: string | null;
  detectedCapabilities: Partial<ChannelCapabilities> | null;
}

/**
 * The unified channel adapter contract (plan §5). Adapters translate a neutral
 * request into a provider call. They never touch HTTP requests or frontend state,
 * and never contain business orchestration.
 */
export interface ChannelAdapter {
  readonly type: AdapterType;
  invoke(request: AdapterRequest): Promise<AdapterResult>;
  checkReadiness(channel: ChannelRuntimeConfig, model?: ModelRuntimeSpec): Promise<ReadinessReport>;
}

/** Thrown by adapters on failure. Carries the classification and any partial output. */
export class AdapterInvocationError extends Error {
  readonly errorClass: ErrorClass;
  readonly raw: unknown;
  readonly partialOutput: string | null;

  constructor(
    message: string,
    errorClass: ErrorClass,
    options: { raw?: unknown; partialOutput?: string | null } = {},
  ) {
    super(message);
    this.name = 'AdapterInvocationError';
    this.errorClass = errorClass;
    this.raw = options.raw ?? null;
    this.partialOutput = options.partialOutput ?? null;
  }
}

/** Resolves a channel's `adapterType` to a concrete adapter instance. */
export interface AdapterRegistry {
  get(type: AdapterType): ChannelAdapter;
  has(type: AdapterType): boolean;
}

/** Resolves a `secretRef` (env var name or local-secrets key) to the actual secret. */
export interface SecretResolver {
  resolve(secretRef: string | null): string | null;
  /** Whether a secret is present without revealing it (for readiness). */
  has(secretRef: string | null): boolean;
  /** Write-only intake for keys pasted in the UI: persist into the local secrets store (never env). */
  write?(name: string, value: string): void;
  remove?(name: string): void;
}
