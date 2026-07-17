import type { ChannelInstance, ModelProfile } from '@polylogue/domain';
import type { ChannelRuntimeConfig, ModelRuntimeSpec } from '../ports/adapter.ts';

export function toModelSpec(model: ModelProfile): ModelRuntimeSpec {
  return {
    modelId: model.id,
    providerModelId: model.providerModelId,
    contextLimit: model.contextLimit,
    outputLimit: model.outputLimit,
    capabilities: model.capabilities,
    costTier: model.costTier,
    inputPricePerMToken: model.inputPricePerMToken,
    outputPricePerMToken: model.outputPricePerMToken,
    reasoningEffort: model.reasoningEffort,
    extraParams: model.extraParams,
  };
}

export function toChannelConfig(
  channel: ChannelInstance,
  secret: string | null,
  defaultTimeoutMs: number,
): ChannelRuntimeConfig {
  return {
    channelId: channel.id,
    adapterType: channel.adapterType,
    baseUrl: channel.baseUrl,
    secret,
    cliBinary: channel.cliBinary,
    cliArgs: channel.cliArgs,
    capabilities: channel.capabilities,
    vendorMetadata: channel.vendorMetadata,
    defaultTimeoutMs,
  };
}
