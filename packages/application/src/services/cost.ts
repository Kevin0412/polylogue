import type { CostType, ModelProfile, Usage } from '@polylogue/domain';

/**
 * Estimate a call's cost from usage and per-million-token prices. Subscription and
 * manual channels have no per-token cash cost, so they return null (shown as quota
 * consumption, not fake $0).
 */
export function estimateCost(
  usage: Usage | null,
  model: ModelProfile | null,
  costType: CostType,
): number | null {
  if (costType === 'subscription' || costType === 'manual' || costType === 'free') return null;
  if (!usage || !model) return null;
  const input = model.inputPricePerMToken;
  const output = model.outputPricePerMToken;
  if (input == null && output == null) return null;
  const inCost = ((usage.inputTokens ?? 0) / 1_000_000) * (input ?? 0);
  const outCost = ((usage.outputTokens ?? 0) / 1_000_000) * (output ?? 0);
  return Number((inCost + outCost).toFixed(6));
}
