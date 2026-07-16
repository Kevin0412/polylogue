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

const ANTHROPIC_VERSION = '2023-06-01';

interface AnthropicBlock {
  type: 'text' | 'image';
  text?: string;
  source?: { type: 'base64'; media_type: string; data: string };
}

function splitSystemAndMessages(messages: AdapterMessage[]): {
  system: string;
  turns: Array<{ role: 'user' | 'assistant'; content: string | AnthropicBlock[] }>;
} {
  const systemParts: string[] = [];
  const turns: Array<{ role: 'user' | 'assistant'; content: string | AnthropicBlock[] }> = [];
  for (const m of messages) {
    if (m.role === 'system') {
      systemParts.push(m.content);
      continue;
    }
    if (m.role === 'user' && m.images && m.images.length > 0) {
      const blocks: AnthropicBlock[] = [{ type: 'text', text: m.content }];
      for (const img of m.images) blocks.push({ type: 'image', source: { type: 'base64', media_type: img.mimeType, data: img.data } });
      turns.push({ role: 'user', content: blocks });
    } else {
      turns.push({ role: m.role, content: m.content });
    }
  }
  return { system: systemParts.join('\n\n'), turns };
}

/** Anthropic Messages API adapter (also serves Anthropic-compatible endpoints). */
export class AnthropicAdapter implements ChannelAdapter {
  readonly type = 'anthropic' as const;

  async invoke(request: AdapterRequest): Promise<AdapterResult> {
    const { channel, model } = request;
    if (!channel.secret) throw new AdapterInvocationError('missing API key', 'missing_api_key');
    const url = `${(channel.baseUrl ?? '').replace(/\/$/, '')}/v1/messages`;
    const stream = request.stream === true && channel.capabilities.streaming;
    const { system, turns } = splitSystemAndMessages(request.messages);

    const body: Record<string, unknown> = {
      model: model.providerModelId,
      max_tokens: model.outputLimit > 0 ? model.outputLimit : 4096,
      messages: turns,
      stream,
    };
    if (system) body.system = system;

    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': channel.secret, 'anthropic-version': ANTHROPIC_VERSION },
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
      content?: Array<{ type: string; text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const text = (json.content ?? []).filter((b) => b.type === 'text').map((b) => b.text ?? '').join('');
    return { status: 'completed', text, raw: json, providerSessionId: null, usage: mapUsage(json.usage), costType: 'api', estimatedCost: null };
  }

  private async readStream(res: Response, request: AdapterRequest): Promise<AdapterResult> {
    if (!res.body) throw new AdapterInvocationError('empty stream body', 'uncertain');
    let text = '';
    let input = 0;
    let output = 0;
    try {
      for await (const payload of readSse(res.body)) {
        const event = JSON.parse(payload) as {
          type?: string;
          delta?: { text?: string };
          message?: { usage?: { input_tokens?: number } };
          usage?: { output_tokens?: number };
        };
        if (event.type === 'content_block_delta' && typeof event.delta?.text === 'string') {
          text += event.delta.text;
          request.onChunk?.(event.delta.text);
        } else if (event.type === 'message_start') {
          input = event.message?.usage?.input_tokens ?? input;
        } else if (event.type === 'message_delta') {
          output = event.usage?.output_tokens ?? output;
        }
      }
    } catch (err) {
      throw new AdapterInvocationError(`stream failed: ${String(err)}`, classifyFetchError(err), { partialOutput: text || null });
    }
    return {
      status: 'completed',
      text,
      raw: { streamed: true },
      providerSessionId: null,
      usage: { ...emptyUsage(), inputTokens: input || null, outputTokens: output || null, totalTokens: input + output || null },
      costType: 'api',
      estimatedCost: null,
    };
  }

  async checkReadiness(channel: ChannelRuntimeConfig): Promise<ReadinessReport> {
    if (!channel.secret) return { status: 'unavailable', detail: 'no API key configured', lastError: null, detectedCapabilities: null };
    return { status: 'ready', detail: 'API key present (not verified without a paid call)', lastError: null, detectedCapabilities: { text: true, images: true } };
  }
}

function mapUsage(u?: { input_tokens?: number; output_tokens?: number }): Usage | null {
  if (!u) return null;
  return { ...emptyUsage(), inputTokens: u.input_tokens ?? null, outputTokens: u.output_tokens ?? null, totalTokens: (u.input_tokens ?? 0) + (u.output_tokens ?? 0) };
}
