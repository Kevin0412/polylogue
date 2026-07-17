import type {
  AdapterType,
  Capability,
  CostTier,
  ModelOrigin,
  ReadinessStatus,
  ReasoningEffort,
} from './enums.ts';

/** A model/product family, used for GUI grouping and diversity constraints. */
export interface ModelFamily {
  id: string;
  key: string;
  label: string;
  origin: ModelOrigin;
  sortOrder: number;
}

/** A concrete, configurable model. The latest models are NOT hard-coded in code. */
export interface ModelProfile {
  id: string;
  label: string;
  familyId: string;
  providerModelId: string;
  capabilities: Capability[];
  contextLimit: number;
  outputLimit: number;
  vision: boolean;
  streaming: boolean;
  reasoning: boolean;
  costTier: CostTier;
  inputPricePerMToken: number | null;
  outputPricePerMToken: number | null;
  /** Thinking depth sent as `reasoning_effort` on OpenAI-compatible channels; null = vendor default. */
  reasoningEffort: ReasoningEffort | null;
  /** Extra JSON merged into the request body (vendor-specific knobs like enable_thinking / thinking_budget). */
  extraParams: Record<string, unknown>;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Per-channel capability flags. Not all OpenAI-compatible vendors are equal. */
export interface ChannelCapabilities {
  text: boolean;
  images: boolean;
  streaming: boolean;
  usage: boolean;
  reasoning: boolean;
  systemRole: boolean;
  toolCalling: boolean;
}

/** Live readiness of a channel, refreshed on startup and on config save. */
export interface ReadinessState {
  status: ReadinessStatus;
  checkedAt: string | null;
  detail: string | null;
  lastError: string | null;
  detectedCapabilities: Partial<ChannelCapabilities> | null;
}

/** A configured way to reach models. Holds a secret *reference*, never a key. */
export interface ChannelInstance {
  id: string;
  label: string;
  adapterType: AdapterType;
  baseUrl: string | null;
  /** Name of an env var or local-secrets entry — resolved at call time only. */
  secretRef: string | null;
  cliBinary: string | null;
  cliArgs: string[];
  enabled: boolean;
  priority: number;
  capabilities: ChannelCapabilities;
  vendorMetadata: Record<string, unknown>;
  readiness: ReadinessState;
  createdAt: string;
  updatedAt: string;
}

/** One link in an expert's route chain: a (channel, model) pair with a priority. */
export interface ExpertRoute {
  id: string;
  expertId: string;
  channelId: string;
  modelId: string;
  priority: number;
  costTier: CostTier;
  allowAutoFallback: boolean;
  enabled: boolean;
}

/** An expert seat — "this expert" in a consultation. Not a vendor or a channel. */
export interface ExpertProfile {
  id: string;
  label: string;
  familyId: string;
  description: string;
  initials: string | null;
  enabled: boolean;
  tags: string[];
  /** Optional role prompt. Off by default so users can compare raw models. */
  systemPrompt: string | null;
  systemPromptEnabled: boolean;
  routes: ExpertRoute[];
  defaultParticipation: boolean;
  premium: boolean;
  createdAt: string;
  updatedAt: string;
}

/** A named collection/preset of experts (e.g. "domestic", "literary review"). */
export interface ExpertSet {
  id: string;
  key: string;
  label: string;
  description: string;
  expertIds: string[];
  builtin: boolean;
  createdAt: string;
  updatedAt: string;
}

export function emptyChannelCapabilities(): ChannelCapabilities {
  return {
    text: true,
    images: false,
    streaming: false,
    usage: false,
    reasoning: false,
    systemRole: true,
    toolCalling: false,
  };
}

export function unknownReadiness(): ReadinessState {
  return {
    status: 'unknown',
    checkedAt: null,
    detail: null,
    lastError: null,
    detectedCapabilities: null,
  };
}
