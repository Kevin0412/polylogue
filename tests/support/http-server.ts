import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type {
  AdapterRequest,
  AdapterMessage,
  ChannelRuntimeConfig,
  ModelRuntimeSpec,
} from '@polylogue/application';
import type { AdapterType } from '@polylogue/domain';

/** Start a throwaway HTTP server, run `fn` with its base URL, then close it. */
export async function withServer(
  handler: (req: IncomingMessage, res: ServerResponse, body: string) => void,
  fn: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => handler(req, res, body));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

export function makeModelSpec(): ModelRuntimeSpec {
  return {
    modelId: 'm1',
    providerModelId: 'test-model',
    contextLimit: 100000,
    outputLimit: 1000,
    capabilities: ['text', 'streaming', 'usage'],
    costTier: 'standard',
    inputPricePerMToken: null,
    outputPricePerMToken: null,
    reasoningEffort: null,
    extraParams: {},
  };
}

export function makeChannelConfig(baseUrl: string, adapterType: AdapterType): ChannelRuntimeConfig {
  return {
    channelId: 'c1',
    adapterType,
    baseUrl,
    secret: 'sk-test-key',
    cliBinary: null,
    cliArgs: [],
    capabilities: { text: true, images: true, streaming: true, usage: true, reasoning: false, systemRole: true, toolCalling: false },
    vendorMetadata: {},
    defaultTimeoutMs: 5000,
  };
}

export function makeRequest(
  baseUrl: string,
  adapterType: AdapterType,
  overrides: Partial<AdapterRequest> = {},
): AdapterRequest {
  const messages: AdapterMessage[] = overrides.messages ?? [{ role: 'user', content: 'hello' }];
  return {
    messages,
    model: makeModelSpec(),
    channel: makeChannelConfig(baseUrl, adapterType),
    stream: false,
    ...overrides,
  };
}
