import type {
  AdapterType,
  ChannelInstance,
  ErrorClass,
  ExpertProfile,
  ExpertRoute,
  ModelProfile,
} from '@polylogue/domain';
import type { SecretResolver } from '../ports/adapter.ts';

/** Adapters that require a resolvable secret before a call can be attempted. */
const SECRET_REQUIRED: ReadonlySet<AdapterType> = new Set<AdapterType>([
  'anthropic',
  'gemini',
  'openai_compatible',
]);

export function adapterNeedsSecret(type: AdapterType): boolean {
  return SECRET_REQUIRED.has(type);
}

export interface PremiumPolicy {
  premiumAllowed: boolean;
}

/**
 * Order an expert's routes for execution: enabled routes only, sorted by priority.
 * Premium routes are dropped when premium is not allowed for this consultation, so
 * they are never auto-called (plan §15).
 */
export function planRoutes(expert: ExpertProfile, policy: PremiumPolicy): ExpertRoute[] {
  return expert.routes
    .filter((route) => route.enabled)
    .filter((route) => {
      const isPremium = route.costTier === 'premium' || expert.premium;
      return policy.premiumAllowed || !isPremium;
    })
    .sort((a, b) => a.priority - b.priority);
}

export interface PreconditionResult {
  ok: boolean;
  errorClass?: ErrorClass;
  message?: string;
}

/**
 * Pre-send checks. A failure here means no request was made, so it is always safe
 * to advance to the next route regardless of the error class.
 */
export function checkPreconditions(params: {
  adapterType: AdapterType;
  channel: ChannelInstance | null;
  model: ModelProfile | null;
  requiresImages: boolean;
  hasAdapter: boolean;
  secrets: SecretResolver;
}): PreconditionResult {
  const { adapterType, channel, model, requiresImages, hasAdapter, secrets } = params;
  if (!channel) return { ok: false, errorClass: 'config_error', message: 'channel not found' };
  if (!channel.enabled) return { ok: false, errorClass: 'config_error', message: 'channel disabled' };
  if (!model) return { ok: false, errorClass: 'config_error', message: 'model not found' };
  if (!model.enabled) return { ok: false, errorClass: 'config_error', message: 'model disabled' };
  if (!hasAdapter) return { ok: false, errorClass: 'config_error', message: `no adapter: ${adapterType}` };
  if (requiresImages && !(channel.capabilities.images && model.capabilities.includes('images'))) {
    return { ok: false, errorClass: 'capability_mismatch', message: 'images not supported by this route' };
  }
  if (adapterNeedsSecret(adapterType) && !secrets.has(channel.secretRef)) {
    return { ok: false, errorClass: 'missing_api_key', message: 'missing API key' };
  }
  return { ok: true };
}
