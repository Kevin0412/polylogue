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

interface GeminiPart {
  text?: string;
  inline_data?: { mime_type: string; data: string };
}
interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

function buildContents(messages: AdapterMessage[]): { system: string; contents: GeminiContent[] } {
  const systemParts: string[] = [];
  const contents: GeminiContent[] = [];
  for (const m of messages) {
    if (m.role === 'system') {
      systemParts.push(m.content);
      continue;
    }
    const parts: GeminiPart[] = [{ text: m.content }];
    if (m.images) for (const img of m.images) parts.push({ inline_data: { mime_type: img.mimeType, data: img.data } });
    contents.push({ role: m.role === 'assistant' ? 'model' : 'user', parts });
  }
  return { system: systemParts.join('\n\n'), contents };
}

/** Google Gemini (Generative Language API) adapter. */
export class GeminiAdapter implements ChannelAdapter {
  readonly type = 'gemini' as const;

  async invoke(request: AdapterRequest): Promise<AdapterResult> {
    const { channel, model } = request;
    if (!channel.secret) throw new AdapterInvocationError('missing API key', 'missing_api_key');
    const stream = request.stream === true && channel.capabilities.streaming;
    const base = (channel.baseUrl ?? '').replace(/\/$/, '');
    const method = stream ? 'streamGenerateContent?alt=sse' : 'generateContent';
    const url = `${base}/v1beta/models/${model.providerModelId}:${method}`;
    const { system, contents } = buildContents(request.messages);

    const body: Record<string, unknown> = { contents };
    if (system) body.systemInstruction = { parts: [{ text: system }] };

    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': channel.secret },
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
    const json = (await res.json()) as GeminiResponse;
    const text = extractText(json);
    return { status: 'completed', text, raw: json, providerSessionId: null, usage: mapUsage(json.usageMetadata), costType: 'api', estimatedCost: null };
  }

  private async readStream(res: Response, request: AdapterRequest): Promise<AdapterResult> {
    if (!res.body) throw new AdapterInvocationError('empty stream body', 'uncertain');
    let text = '';
    let usage: Usage | null = null;
    try {
      for await (const payload of readSse(res.body)) {
        const chunk = JSON.parse(payload) as GeminiResponse;
        const delta = extractText(chunk);
        if (delta) {
          text += delta;
          request.onChunk?.(delta);
        }
        if (chunk.usageMetadata) usage = mapUsage(chunk.usageMetadata);
      }
    } catch (err) {
      throw new AdapterInvocationError(`stream failed: ${String(err)}`, classifyFetchError(err), { partialOutput: text || null });
    }
    return { status: 'completed', text, raw: { streamed: true }, providerSessionId: null, usage, costType: 'api', estimatedCost: null };
  }

  async checkReadiness(channel: ChannelRuntimeConfig): Promise<ReadinessReport> {
    if (!channel.secret) return { status: 'unavailable', detail: 'no API key configured', lastError: null, detectedCapabilities: null };
    return { status: 'ready', detail: 'API key present (not verified without a call)', lastError: null, detectedCapabilities: { text: true, images: true } };
  }
}

interface GeminiResponse {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number };
}

function extractText(res: GeminiResponse): string {
  return (res.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('');
}

function mapUsage(u?: GeminiResponse['usageMetadata']): Usage | null {
  if (!u) return null;
  return { ...emptyUsage(), inputTokens: u.promptTokenCount ?? null, outputTokens: u.candidatesTokenCount ?? null, totalTokens: u.totalTokenCount ?? null };
}
