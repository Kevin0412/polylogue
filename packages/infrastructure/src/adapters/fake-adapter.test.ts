import { describe, expect, it } from 'vitest';
import { emptyChannelCapabilities } from '@polylogue/domain';
import type { AdapterRequest } from '@polylogue/application';
import { FakeChannelAdapter, type FakeBehavior } from './fake-adapter.ts';

function makeRequest(behavior: FakeBehavior, prompt: string, expertSeed?: string): AdapterRequest {
  return {
    messages: [{ role: 'user', content: prompt }],
    model: {
      modelId: 'mdl_fake', providerModelId: 'fake-model-1', contextLimit: 128000, outputLimit: 8192,
      capabilities: ['text'], costTier: 'free', inputPricePerMToken: null, outputPricePerMToken: null,
      reasoningEffort: null, extraParams: {},
    },
    channel: {
      channelId: 'chn_fake', adapterType: 'fake', baseUrl: null, secret: null, cliBinary: null, cliArgs: [],
      capabilities: emptyChannelCapabilities(), vendorMetadata: { fake: behavior }, defaultTimeoutMs: 1000,
    },
    expertSeed,
  };
}

describe('FakeChannelAdapter demo mode', () => {
  const adapter = new FakeChannelAdapter();
  const wrapped = '## Shared material\n很长的材料原文……\n\n## User request\n判词与曲词如何预示人物命运？';

  it('answers instead of parroting the prompt, quoting only the question line', async () => {
    const result = await adapter.invoke(makeRequest({ mode: 'demo' }, wrapped, 'exp_a'));
    expect(result.status).toBe('completed');
    expect(result.text).toContain('判词与曲词如何预示人物命运？');
    expect(result.text).not.toContain('很长的材料原文');
    expect(result.text).toContain('演示专家的固定式回答');
    expect(result.usage?.totalTokens).toBeGreaterThan(0);
  });

  it('varies by expert seat and stays deterministic per seat', async () => {
    const texts = await Promise.all(
      ['exp_fake_a', 'exp_fake_b', 'exp_fake_c'].map(async (seed) =>
        (await adapter.invoke(makeRequest({ mode: 'demo' }, wrapped, seed))).text,
      ),
    );
    expect(new Set(texts).size).toBeGreaterThan(1);
    const again = (await adapter.invoke(makeRequest({ mode: 'demo' }, wrapped, 'exp_fake_a'))).text;
    expect(again).toBe(texts[0]);
  });

  it('default (echo) behavior is unchanged for tests that rely on it', async () => {
    const result = await adapter.invoke(makeRequest({}, 'echo me back'));
    expect(result.text).toBe('[fake-model-1] echo me back');
  });

  it('streams reasoning chunks before answer chunks, each tagged with its kind', async () => {
    const request = makeRequest({ mode: 'fixed', text: '答案正文四字加四', reasoning: '先想清楚前提', stream: true, chunkSize: 4 }, '问题');
    const seen: Array<[string, string]> = [];
    request.onChunk = (delta, kind) => seen.push([kind ?? 'text', delta]);
    const result = await adapter.invoke(request);
    expect(seen.map(([k]) => k)).toEqual(['reasoning', 'reasoning', 'text', 'text']);
    expect(result.reasoningText).toBe('先想清楚前提');
    expect(result.text).toBe('答案正文四字加四');
  });
});
