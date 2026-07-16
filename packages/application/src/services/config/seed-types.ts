import type { AdapterType, Capability, ChannelCapabilities, CostTier, ModelOrigin } from '@polylogue/domain';
import { emptyChannelCapabilities } from '@polylogue/domain';

/** Shared spec shapes for the declarative seed catalog. */

export interface FamilySpec {
  id: string;
  key: string;
  label: string;
  origin: ModelOrigin;
  sortOrder: number;
}

export interface ChannelSpec {
  id: string;
  label: string;
  adapterType: AdapterType;
  baseUrl: string | null;
  secretRef: string | null;
  cliBinary: string | null;
  enabled: boolean;
  priority: number;
  capabilities: ChannelCapabilities;
  vendorMetadata?: Record<string, unknown>;
}

export interface ModelSpec {
  id: string;
  label: string;
  familyId: string;
  providerModelId: string;
  capabilities: Capability[];
  contextLimit: number;
  outputLimit: number;
  costTier: CostTier;
  inputPricePerMToken?: number | null;
  outputPricePerMToken?: number | null;
  enabled?: boolean;
}

export interface RouteSpec {
  channelId: string;
  modelId: string;
  costTier?: CostTier;
  allowAutoFallback?: boolean;
}

export interface ExpertSpec {
  id: string;
  label: string;
  familyId: string;
  description: string;
  tags: string[];
  premium?: boolean;
  routes: RouteSpec[];
}

export interface SetSpec {
  id: string;
  key: string;
  label: string;
  description: string;
  expertIds: string[];
}

export function caps(partial: Partial<ChannelCapabilities>): ChannelCapabilities {
  return { ...emptyChannelCapabilities(), ...partial };
}

/** Baseline capabilities of an OpenAI-compatible HTTP API channel. */
export function httpCaps(extra: Partial<ChannelCapabilities> = {}): ChannelCapabilities {
  return caps({ text: true, streaming: true, usage: true, systemRole: true, toolCalling: true, ...extra });
}

/** Baseline text-model capabilities. */
export const TEXT: readonly Capability[] = ['text', 'streaming', 'usage', 'system_role'];

/** A manual web-import fallback route (free — a human pastes the reply). */
export const manualRoute = (modelId: string): RouteSpec => ({ channelId: 'chn_manual', modelId, costTier: 'free' });
