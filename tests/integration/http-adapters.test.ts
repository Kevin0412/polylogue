import { describe, it, expect } from 'vitest';
import type { ServerResponse } from 'node:http';
import { AdapterInvocationError } from '@polylogue/application';
import { OpenAICompatibleAdapter, AnthropicAdapter, GeminiAdapter } from '@polylogue/infrastructure';
import { withServer, makeRequest } from '../support/http-server.ts';

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

function sendSse(res: ServerResponse, chunks: string[]): void {
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  for (const c of chunks) res.write(`data: ${c}\n\n`);
  res.end();
}

describe('OpenAICompatibleAdapter contract', () => {
  const adapter = new OpenAICompatibleAdapter();

  it('returns text and usage on success', async () => {
    await withServer(
      (req, res) => {
        expect(req.url).toBe('/chat/completions');
        expect(req.headers.authorization).toBe('Bearer sk-test-key');
        sendJson(res, 200, { choices: [{ message: { content: 'hi there' } }], usage: { prompt_tokens: 5, completion_tokens: 7, total_tokens: 12 } });
      },
      async (baseUrl) => {
        const result = await adapter.invoke(makeRequest(baseUrl, 'openai_compatible'));
        expect(result.text).toBe('hi there');
        expect(result.usage?.totalTokens).toBe(12);
        expect(result.costType).toBe('api');
      },
    );
  });

  it('sends reasoning effort and vendor extra params in the request body', async () => {
    let captured: Record<string, unknown> = {};
    await withServer(
      (_req, res, body) => {
        captured = JSON.parse(body) as Record<string, unknown>;
        sendJson(res, 200, { choices: [{ message: { content: 'ok' } }] });
      },
      async (baseUrl) => {
        const request = makeRequest(baseUrl, 'openai_compatible');
        request.model = { ...request.model, reasoningEffort: 'high', extraParams: { enable_thinking: true, thinking_budget: 4096 } };
        const result = await adapter.invoke(request);
        expect(result.text).toBe('ok');
      },
    );
    expect(captured.reasoning_effort).toBe('high');
    expect(captured.enable_thinking).toBe(true);
    expect(captured.thinking_budget).toBe(4096);
  });

  it('streams reasoning_content as tagged CoT deltas ahead of the answer', async () => {
    await withServer(
      (_req, res) => {
        sendSse(res, [
          JSON.stringify({ choices: [{ delta: { reasoning_content: '让我想想…' } }] }),
          JSON.stringify({ choices: [{ delta: { content: '答案' } }] }),
          '[DONE]',
        ]);
      },
      async (baseUrl) => {
        const seen: Array<[string, string]> = [];
        const result = await adapter.invoke(makeRequest(baseUrl, 'openai_compatible', { stream: true, onChunk: (d, k) => seen.push([k ?? 'text', d]) }));
        expect(seen).toEqual([['reasoning', '让我想想…'], ['text', '答案']]);
        expect(result.reasoningText).toBe('让我想想…');
        expect(result.text).toBe('答案');
      },
    );
  });

  it('streams deltas via onChunk', async () => {
    await withServer(
      (_req, res) => {
        sendSse(res, [
          JSON.stringify({ choices: [{ delta: { content: 'Hel' } }] }),
          JSON.stringify({ choices: [{ delta: { content: 'lo' } }] }),
          JSON.stringify({ choices: [], usage: { prompt_tokens: 1, completion_tokens: 2, total_tokens: 3 } }),
          '[DONE]',
        ]);
      },
      async (baseUrl) => {
        const chunks: string[] = [];
        const result = await adapter.invoke(makeRequest(baseUrl, 'openai_compatible', { stream: true, onChunk: (d) => chunks.push(d) }));
        expect(chunks).toEqual(['Hel', 'lo']);
        expect(result.text).toBe('Hello');
        expect(result.usage?.totalTokens).toBe(3);
      },
    );
  });

  it('classifies 401 as not_authenticated', async () => {
    await withServer(
      (_req, res) => sendJson(res, 401, { error: 'invalid api key' }),
      async (baseUrl) => {
        await expect(adapter.invoke(makeRequest(baseUrl, 'openai_compatible'))).rejects.toMatchObject({ errorClass: 'not_authenticated' });
      },
    );
  });

  it('classifies 429 quota as quota_exhausted', async () => {
    await withServer(
      (_req, res) => sendJson(res, 429, { error: { message: 'You exceeded your current quota' } }),
      async (baseUrl) => {
        await expect(adapter.invoke(makeRequest(baseUrl, 'openai_compatible'))).rejects.toMatchObject({ errorClass: 'quota_exhausted' });
      },
    );
  });

  it('classifies a bare rate-limit 429 as safe_retryable', async () => {
    await withServer(
      (_req, res) => sendJson(res, 429, { error: 'rate limited, slow down' }),
      async (baseUrl) => {
        try {
          await adapter.invoke(makeRequest(baseUrl, 'openai_compatible'));
          expect.unreachable();
        } catch (err) {
          expect(err).toBeInstanceOf(AdapterInvocationError);
          expect((err as AdapterInvocationError).errorClass).toBe('safe_retryable');
        }
      },
    );
  });
});

describe('AnthropicAdapter contract', () => {
  const adapter = new AnthropicAdapter();

  it('sends system separately and parses content blocks', async () => {
    await withServer(
      (req, res) => {
        expect(req.url).toBe('/v1/messages');
        expect(req.headers['x-api-key']).toBe('sk-test-key');
        sendJson(res, 200, { content: [{ type: 'text', text: 'answer' }], usage: { input_tokens: 3, output_tokens: 4 } });
      },
      async (baseUrl) => {
        const result = await adapter.invoke(
          makeRequest(baseUrl, 'anthropic', { messages: [{ role: 'system', content: 'be terse' }, { role: 'user', content: 'q' }] }),
        );
        expect(result.text).toBe('answer');
        expect(result.usage?.inputTokens).toBe(3);
      },
    );
  });
});

describe('GeminiAdapter contract', () => {
  const adapter = new GeminiAdapter();

  it('parses candidates and usageMetadata', async () => {
    await withServer(
      (req, res) => {
        expect(req.url).toContain(':generateContent');
        expect(req.headers['x-goog-api-key']).toBe('sk-test-key');
        sendJson(res, 200, { candidates: [{ content: { parts: [{ text: 'gem' }] } }], usageMetadata: { promptTokenCount: 2, candidatesTokenCount: 3, totalTokenCount: 5 } });
      },
      async (baseUrl) => {
        const result = await adapter.invoke(makeRequest(baseUrl, 'gemini'));
        expect(result.text).toBe('gem');
        expect(result.usage?.totalTokens).toBe(5);
      },
    );
  });
});
