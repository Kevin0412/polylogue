import type { Usage } from '@polylogue/domain';
import { emptyUsage } from '@polylogue/domain';
import type {
  AdapterMessage,
  AdapterRequest,
  AdapterResult,
  ChannelAdapter,
  ChannelRuntimeConfig,
  ReadinessReport,
} from '@polylogue/application';
import { AdapterInvocationError } from '@polylogue/application';
import { classifyFetchError, classifyHttpStatus } from './http/error-classifier.ts';
import { readBodyText, readSse } from './http/sse-parse.ts';

interface OpenAiContentPart {
  type: 'text' | 'image_url';
  text?: string;
  image_url?: { url: string };
}
interface OpenAiMessage {
  role: string;
  content: string | OpenAiContentPart[];
}

function toOpenAiMessages(messages: AdapterMessage[], supportsSystem: boolean): OpenAiMessage[] {
  return messages.map((m) => {
    if (m.role === 'system') {
      return supportsSystem ? { role: 'system', content: m.content } : { role: 'user', content: `(system) ${m.content}` };
    }
    if (m.role === 'user' && m.images && m.images.length > 0) {
      const parts: OpenAiContentPart[] = [{ type: 'text', text: m.content }];
      for (const img of m.images) parts.push({ type: 'image_url', image_url: { url: `data:${img.mimeType};base64,${img.data}` } });
      return { role: 'user', content: parts };
    }
    return { role: m.role, content: m.content };
  });
}

function extraHeaders(channel: ChannelRuntimeConfig): Record<string, string> {
  const raw = channel.vendorMetadata.headers;
  if (raw && typeof raw === 'object') {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (typeof v === 'string') out[k] = v;
    return out;
  }
  return {};
}

/** OpenAI-compatible Chat Completions adapter: OpenAI, DeepSeek, OpenRouter, MiMo, … */
export class OpenAICompatibleAdapter implements ChannelAdapter {
  readonly type = 'openai_compatible' as const;

  async invoke(request: AdapterRequest): Promise<AdapterResult> {
    const { channel, model } = request;
    if (!channel.secret) throw new AdapterInvocationError('missing API key', 'missing_api_key');
    const url = `${(channel.baseUrl ?? '').replace(/\/$/, '')}/chat/completions`;
    const stream = request.stream === true && channel.capabilities.streaming;

    const body: Record<string, unknown> = {
      model: model.providerModelId,
      messages: toOpenAiMessages(request.messages, channel.capabilities.systemRole),
      stream,
    };
    if (stream) body.stream_options = { include_usage: true };
    if (model.reasoningEffort) body.reasoning_effort = model.reasoningEffort;
    Object.assign(body, model.extraParams ?? {});

    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${channel.secret}`, ...extraHeaders(channel) },
        body: JSON.stringify(body),
        signal: request.signal,
      });
    } catch (err) {
      throw new AdapterInvocationError(`request failed: ${String(err)}`, classifyFetchError(err), { raw: err });
    }

    if (!res.ok) {
      const text = await readBodyText(res);
      throw new AdapterInvocationError(`HTTP ${res.status}: ${text.slice(0, 500)}`, classifyHttpStatus(res.status, text), { raw: text });
    }

    return stream ? this.readStream(res, request) : this.readJson(res);
  }

  private async readJson(res: Response): Promise<AdapterResult> {
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string | null; reasoning_content?: string | null } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
    };
    const message = json.choices?.[0]?.message;
    const text = message?.content ?? '';
    return {
      status: 'completed', text, reasoningText: message?.reasoning_content || null,
      raw: json, providerSessionId: null, usage: mapUsage(json.usage), costType: 'api', estimatedCost: null,
    };
  }

  private async readStream(res: Response, request: AdapterRequest): Promise<AdapterResult> {
    if (!res.body) throw new AdapterInvocationError('empty stream body', 'uncertain');
    let text = '';
    let reasoning = '';
    let usage: Usage | null = null;
    const raw: unknown[] = [];
    try {
      for await (const payload of readSse(res.body)) {
        if (payload === '[DONE]') break;
        const chunk = JSON.parse(payload) as {
          choices?: Array<{ delta?: { content?: string; reasoning_content?: string } }>;
          usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
        };
        raw.push(chunk);
        const delta = chunk.choices?.[0]?.delta;
        // DeepSeek / Qwen / GLM expose plaintext chain-of-thought as reasoning_content.
        if (typeof delta?.reasoning_content === 'string' && delta.reasoning_content.length > 0) {
          reasoning += delta.reasoning_content;
          request.onChunk?.(delta.reasoning_content, 'reasoning');
        }
        if (typeof delta?.content === 'string' && delta.content.length > 0) {
          text += delta.content;
          request.onChunk?.(delta.content, 'text');
        }
        if (chunk.usage) usage = mapUsage(chunk.usage);
      }
    } catch (err) {
      throw new AdapterInvocationError(`stream failed: ${String(err)}`, classifyFetchError(err), { partialOutput: text || null });
    }
    return { status: 'completed', text, reasoningText: reasoning || null, raw, providerSessionId: null, usage, costType: 'api', estimatedCost: null };
  }

  async checkReadiness(channel: ChannelRuntimeConfig): Promise<ReadinessReport> {
    if (!channel.secret) {
      return { status: 'unavailable', detail: 'no API key configured', lastError: null, detectedCapabilities: null };
    }
    if (!channel.baseUrl) {
      return { status: 'unavailable', detail: 'no base URL configured', lastError: null, detectedCapabilities: null };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(`${channel.baseUrl.replace(/\/$/, '')}/models`, {
        headers: { Authorization: `Bearer ${channel.secret}` },
        signal: controller.signal,
      });
      if (res.ok) return { status: 'ready', detail: 'models endpoint reachable', lastError: null, detectedCapabilities: { text: true } };
      if (res.status === 401 || res.status === 403) return { status: 'degraded', detail: 'authentication rejected', lastError: `HTTP ${res.status}`, detectedCapabilities: null };
      return { status: 'degraded', detail: `models endpoint returned ${res.status}`, lastError: `HTTP ${res.status}`, detectedCapabilities: null };
    } catch (err) {
      return { status: 'unavailable', detail: 'unreachable', lastError: String(err), detectedCapabilities: null };
    } finally {
      clearTimeout(timer);
    }
  }
}

function mapUsage(u?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number }): Usage | null {
  if (!u) return null;
  return {
    ...emptyUsage(),
    inputTokens: u.prompt_tokens ?? null,
    outputTokens: u.completion_tokens ?? null,
    totalTokens: u.total_tokens ?? (u.prompt_tokens ?? 0) + (u.completion_tokens ?? 0),
  };
}
