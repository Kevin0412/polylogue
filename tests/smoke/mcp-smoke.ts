import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { assert, json, safeEnvironment, startBuiltServer } from './support.ts';

const temp = await mkdtemp(join(tmpdir(), 'polylogue-mcp-smoke-'));
const dbPath = join(temp, 'shared.db');
const secretsPath = join(temp, 'no-secrets.json');
const client = new Client({ name: 'polylogue-smoke', version: '0.1.0' });
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [resolve('apps/mcp/dist/main.js')],
  cwd: process.cwd(),
  env: safeEnvironment({ POLYLOGUE_DB: dbPath, POLYLOGUE_SECRETS: secretsPath }),
  stderr: 'pipe',
});

async function callJson(name: string, args: Record<string, unknown>): Promise<any> {
  const result = await client.callTool({ name, arguments: args }) as { content: Array<{ type: string; text: string }>; isError?: boolean };
  assert(!result.isError, `${name} returned an MCP error`);
  return JSON.parse(result.content[0]!.text);
}

let server: Awaited<ReturnType<typeof startBuiltServer>> | null = null;
try {
  await client.connect(transport);
  const tools = await client.listTools();
  assert(tools.tools.some((tool) => tool.name === 'consult_experts'), 'high-level MCP tool is registered');
  const result = await callJson('consult_experts', {
    title: 'MCP stdio smoke', prompt: 'Return one smoke observation', expertSet: 'fake_demo', verbatim: true,
  });
  assert(result.responses.length === 3, 'MCP received three raw fake responses');
  assert(result.responses.every((response: any) => response.latest?.content), 'each MCP branch has a raw reply');
  await client.close();

  server = await startBuiltServer(dbPath, secretsPath);
  const detail = await json<any>(await fetch(`${server.baseUrl}/api/consultations/${result.consultationId}`));
  assert(detail.consultation.title === 'MCP stdio smoke', 'HTTP sees the consultation created over MCP');
  assert(detail.branches.length === 3, 'HTTP and MCP share the same SQLite data');
  process.stdout.write(`mcp smoke ok: stdio tools + shared HTTP database (${result.consultationId})\n`);
} finally {
  await client.close().catch(() => undefined);
  if (server) await server.stop();
  await rm(temp, { recursive: true, force: true });
}
