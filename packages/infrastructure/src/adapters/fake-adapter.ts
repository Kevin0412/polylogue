import type { CostType, ErrorClass, Usage } from '@polylogue/domain';
import { emptyUsage } from '@polylogue/domain';
import type {
  AdapterRequest,
  AdapterResult,
  ChannelAdapter,
  ChannelRuntimeConfig,
  ReadinessReport,
} from '@polylogue/application';
import { AdapterInvocationError } from '@polylogue/application';

/**
 * Behavior is read from `channel.vendorMetadata.fake`, so tests exercise the real
 * persistence + routing path while still controlling outcomes deterministically.
 */
export interface FakeBehavior {
  mode?: 'echo' | 'fixed' | 'error' | 'manual';
  text?: string;
  errorClass?: ErrorClass;
  errorMessage?: string;
  partialOutput?: string;
  usage?: Partial<Usage>;
  costType?: CostType;
  stream?: boolean;
  chunkSize?: number;
  /** Delay before responding; aborts if the request signal fires (used to test timeouts). */
  delayMs?: number;
  /** Return a canned response when the last user message contains a marker substring.
   *  Lets one fake channel act as a coordinator (plan vs synthesis vs repair). */
  byMarker?: Record<string, string>;
}

function abortableDelay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new AdapterInvocationError('aborted', 'uncertain'));
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new AdapterInvocationError('aborted', 'uncertain'));
      },
      { once: true },
    );
  });
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

function lastUserContent(request: AdapterRequest): string {
  for (let i = request.messages.length - 1; i >= 0; i -= 1) {
    const msg = request.messages[i];
    if (msg && msg.role === 'user') return msg.content;
  }
  return request.messages.at(-1)?.content ?? '';
}

/** A deterministic in-process adapter used for development and the bulk of tests. */
export class FakeChannelAdapter implements ChannelAdapter {
  readonly type = 'fake' as const;

  async invoke(request: AdapterRequest): Promise<AdapterResult> {
    const behavior = (request.channel.vendorMetadata.fake as FakeBehavior | undefined) ?? {};

    if (behavior.delayMs && behavior.delayMs > 0) {
      await abortableDelay(behavior.delayMs, request.signal);
    }

    if (behavior.mode === 'error') {
      throw new AdapterInvocationError(
        behavior.errorMessage ?? `fake error (${behavior.errorClass ?? 'unknown'})`,
        behavior.errorClass ?? 'unknown',
        { partialOutput: behavior.partialOutput ?? null },
      );
    }

    if (behavior.mode === 'manual') {
      return {
        status: 'manual_required',
        text: '',
        raw: { fake: 'manual' },
        providerSessionId: null,
        usage: null,
        costType: 'manual',
        estimatedCost: null,
      };
    }

    const userText = lastUserContent(request);
    let text: string;
    if (behavior.byMarker) {
      const match = Object.entries(behavior.byMarker).find(([marker]) => userText.includes(marker));
      text = match ? match[1] : `[${request.model.providerModelId}] ${userText}`.trim();
    } else if (behavior.mode === 'fixed' && behavior.text != null) {
      text = behavior.text;
    } else {
      text = `[${request.model.providerModelId}] ${userText}`.trim();
    }

    if (behavior.stream && request.onChunk) {
      const size = Math.max(1, behavior.chunkSize ?? 24);
      for (let i = 0; i < text.length; i += size) {
        request.onChunk(text.slice(i, i + size));
      }
    }

    const usage: Usage = {
      ...emptyUsage(),
      inputTokens: estimateTokens(userText),
      outputTokens: estimateTokens(text),
      totalTokens: estimateTokens(userText) + estimateTokens(text),
      ...behavior.usage,
    };

    return {
      status: 'completed',
      text,
      raw: { fake: true, model: request.model.providerModelId, echoed: userText },
      providerSessionId: request.providerSessionId ?? `fake-sess-${request.channel.channelId}`,
      usage,
      costType: behavior.costType ?? 'free',
      estimatedCost: null,
    };
  }

  async checkReadiness(channel: ChannelRuntimeConfig): Promise<ReadinessReport> {
    const behavior = (channel.vendorMetadata.fake as FakeBehavior | undefined) ?? {};
    return {
      status: behavior.mode === 'error' ? 'degraded' : 'ready',
      detail: 'fake adapter',
      lastError: null,
      detectedCapabilities: { text: true, streaming: true, usage: true },
    };
  }
}
