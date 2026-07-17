/**
 * Live smoke test against real DeepSeek and MiMo endpoints. NOT part of the
 * automated suite (it makes real, billable calls). Run manually:
 *   npx tsx tests/smoke/live-adapters.ts
 */
import type { AdapterType } from '@polylogue/domain';
import type { AdapterRequest } from '@polylogue/application';
import { EnvFileSecretResolver, OpenAICompatibleAdapter } from '@polylogue/infrastructure';

const secrets = new EnvFileSecretResolver('config/secrets.local.json');
const openai = new OpenAICompatibleAdapter();

function buildRequest(baseUrl: string, secretRef: string, model: string, stream: boolean, onChunk?: (d: string) => void): AdapterRequest {
  return {
    messages: [{ role: 'user', content: 'Reply with exactly one word: PONG' }],
    model: { modelId: 'm', providerModelId: model, contextLimit: 65536, outputLimit: 64, capabilities: ['text'], costTier: 'low', inputPricePerMToken: null, outputPricePerMToken: null, reasoningEffort: null, extraParams: {} },
    channel: {
      channelId: 'c',
      adapterType: 'openai_compatible' as AdapterType,
      baseUrl,
      secret: secrets.resolve(secretRef),
      cliBinary: null,
      cliArgs: [],
      capabilities: { text: true, images: false, streaming: true, usage: true, reasoning: false, systemRole: true, toolCalling: false },
      vendorMetadata: {},
      defaultTimeoutMs: 30000,
    },
    stream,
    onChunk,
  };
}

async function test(name: string, baseUrl: string, secretRef: string, model: string): Promise<boolean> {
  if (!secrets.has(secretRef)) {
    console.log(`SKIP ${name}: no secret ${secretRef}`);
    return true;
  }
  try {
    const readiness = await openai.checkReadiness(buildRequest(baseUrl, secretRef, model, false).channel);
    const nonStream = await openai.invoke(buildRequest(baseUrl, secretRef, model, false));
    const chunks: string[] = [];
    const streamed = await openai.invoke(buildRequest(baseUrl, secretRef, model, true, (d) => chunks.push(d)));
    console.log(`OK ${name}`);
    console.log(`   readiness: ${readiness.status} (${readiness.detail})`);
    console.log(`   non-stream: ${JSON.stringify(nonStream.text).slice(0, 80)} usage=${JSON.stringify(nonStream.usage)}`);
    console.log(`   stream: ${chunks.length} chunks, text=${JSON.stringify(streamed.text).slice(0, 80)}`);
    return true;
  } catch (err) {
    console.log(`FAIL ${name}: ${err instanceof Error ? err.message : String(err)}`);
    return false;
  }
}

const results = await Promise.all([
  test('DeepSeek (flash)', 'https://api.deepseek.com', 'DEEPSEEK_API_KEY', 'deepseek-v4-flash'),
  test('MiMo (v2.5)', 'https://token-plan-cn.xiaomimimo.com/v1', 'MIMO_API_KEY', 'mimo-v2.5'),
]);

process.exit(results.every(Boolean) ? 0 : 1);
