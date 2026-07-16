import { NotFoundError, ValidationError } from '@polylogue/shared';
import type { Usage } from '@polylogue/domain';
import type { AdapterMessage } from '../../ports/adapter.ts';
import type { AppDeps } from '../deps.ts';
import { toChannelConfig, toModelSpec } from '../runtime-config.ts';

export interface CompleteParams {
  modelId: string;
  channelId?: string | null;
  messages: AdapterMessage[];
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface CompleteResult {
  text: string;
  raw: unknown;
  usage: Usage | null;
}

/**
 * A minimal single-shot LLM client used by the coordinator and the analysis
 * pipeline. It resolves a model to a usable channel (an explicit one, else any
 * expert route pairing, else any enabled channel of a matching adapter), then
 * calls the adapter. It performs no routing/fallback — callers handle failures.
 */
export class LlmClient {
  constructor(private readonly deps: AppDeps) {}

  async complete(params: CompleteParams): Promise<CompleteResult> {
    const model = this.deps.repos.models.get(params.modelId);
    if (!model) throw new NotFoundError('ModelProfile', params.modelId);
    const channelId = params.channelId ?? this.resolveChannel(params.modelId);
    if (!channelId) throw new ValidationError(`No channel available for model ${params.modelId}`);
    const channel = this.deps.repos.channels.get(channelId);
    if (!channel) throw new NotFoundError('ChannelInstance', channelId);

    const timeoutMs = params.timeoutMs ?? 120000;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    if (params.signal) params.signal.addEventListener('abort', () => controller.abort(), { once: true });
    try {
      const result = await this.deps.adapters.get(channel.adapterType).invoke({
        messages: params.messages,
        model: toModelSpec(model),
        channel: toChannelConfig(channel, this.deps.secrets.resolve(channel.secretRef), timeoutMs),
        signal: controller.signal,
      });
      return { text: result.text, raw: result.raw, usage: result.usage };
    } finally {
      clearTimeout(timer);
    }
  }

  private resolveChannel(modelId: string): string | null {
    for (const expert of this.deps.repos.experts.list()) {
      const route = expert.routes.find((r) => r.modelId === modelId && r.enabled);
      if (route) {
        const channel = this.deps.repos.channels.get(route.channelId);
        if (channel?.enabled) return channel.id;
      }
    }
    const model = this.deps.repos.models.get(modelId);
    const enabled = this.deps.repos.channels.list().find((c) => c.enabled && c.adapterType !== 'manual' && c.adapterType !== 'fake');
    return enabled?.id ?? model?.id ?? null;
  }
}
