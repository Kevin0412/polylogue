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
  mode?: 'echo' | 'fixed' | 'error' | 'manual' | 'demo';
  text?: string;
  /** Plaintext chain-of-thought emitted before the answer (streams as kind 'reasoning'). */
  reasoning?: string;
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

/** First non-empty line of the user's actual question, without the context wrapper. */
function extractQuestion(userText: string): string {
  const marker = userText.lastIndexOf('## User request');
  const body = marker >= 0 ? userText.slice(marker + '## User request'.length) : userText;
  const line = body.split('\n').map((item) => item.trim()).find((item) => item.length > 0) ?? '';
  return line.length > 60 ? `${line.slice(0, 60)}…` : line;
}

function hashCode(text: string): number {
  let hash = 0;
  for (const ch of text) hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  return hash;
}

/**
 * A readable, honest demo answer: structured like a real reply, varies per expert
 * seat, and says outright that it is canned — it never parrots the prompt back.
 */
function demoReply(seed: string, userText: string): string {
  const question = extractQuestion(userText);
  const stances = [
    ['先给结论', '**结论**：材料能支撑一个有限但明确的判断。', ['论点与证据的对应关系基本成立', '关键词的重复出现构成结构线索', '结尾的转折值得单独展开']],
    ['分层拆解', '**框架**：把问题拆成表层现象与深层动因两层来看。', ['表层：叙述节奏与意象选择', '深层：真正的立场藏在省略之处', '两层之间存在一处明显张力']],
    ['质疑前提', '**保留意见**：问题本身预设了一个未经验证的前提。', ['该前提需要材料之外的证据支撑', '现有材料至少允许一种相反读法', '建议下一轮聚焦分歧点定向追问']],
  ] as const;
  const [title, lead, points] = stances[hashCode(seed) % stances.length]!;
  return [
    `### ${title}`,
    '',
    question ? `就「${question}」而言：` : '就本轮问题而言：',
    '',
    lead,
    '',
    ...points.map((point, index) => `${index + 1}. ${point}`),
    '',
    '> 这是演示专家的固定式回答，仅用于体验界面；接入真实渠道后，这里是模型的真实回复。',
  ].join('\n');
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
    } else if (behavior.mode === 'demo') {
      text = demoReply(request.expertSeed ?? request.channel.channelId, userText);
    } else {
      text = `[${request.model.providerModelId}] ${userText}`.trim();
    }

    if (behavior.stream && request.onChunk) {
      const size = Math.max(1, behavior.chunkSize ?? 24);
      if (behavior.reasoning) {
        for (let i = 0; i < behavior.reasoning.length; i += size) {
          request.onChunk(behavior.reasoning.slice(i, i + size), 'reasoning');
        }
      }
      for (let i = 0; i < text.length; i += size) {
        request.onChunk(text.slice(i, i + size), 'text');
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
      reasoningText: behavior.reasoning || null,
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
