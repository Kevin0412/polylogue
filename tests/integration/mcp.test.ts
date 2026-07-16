import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { NoopLogger } from '@polylogue/shared';
import { createRuntime, type Runtime } from '@polylogue/infrastructure';
import { createMcpServer } from '../../apps/mcp/src/server.ts';

let runtime: Runtime;
let client: Client;

beforeAll(async () => {
  runtime = createRuntime({ dbPath: ':memory:', secretsFilePath: null, logger: new NoopLogger() });
  const server = createMcpServer(runtime.services);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  client = new Client({ name: 'test-client', version: '0.0.0' });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
});

afterAll(async () => {
  await client.close();
  runtime.close();
});

async function callJson(name: string, args: Record<string, unknown>): Promise<any> {
  const result = (await client.callTool({ name, arguments: args })) as { content: Array<{ type: string; text: string }>; isError?: boolean };
  expect(result.isError ?? false).toBe(false);
  return JSON.parse(result.content[0]!.text);
}

describe('MCP server', () => {
  it('exposes tools including the high-level consult_experts', async () => {
    const tools = await client.listTools();
    const names = tools.tools.map((t) => t.name);
    expect(names).toEqual(
      expect.arrayContaining(['list_experts', 'create_consultation', 'run_agent_round', 'get_pending_manual_tasks', 'submit_manual_reply', 'get_handoff_context', 'consult_experts']),
    );
  });

  it('lists the seeded experts', async () => {
    const experts = await callJson('list_experts', {});
    expect(experts.map((e: { id: string }) => e.id)).toContain('exp_fake_a');
  });

  it('consult_experts creates a consultation visible to the web-facing services (shared DB)', async () => {
    const result = await callJson('consult_experts', { prompt: 'What matters here?', expertSet: 'fake_demo', title: 'MCP consult' });
    expect(result.responses).toHaveLength(3);
    expect(result.responses.every((r: { latest: unknown }) => r.latest !== null)).toBe(true);

    // Same DB: the HTTP/web read model sees the MCP-created consultation.
    const detail = runtime.services.read.getDetail(result.consultationId);
    expect(detail.branches).toHaveLength(3);
    expect(detail.consultation.title).toBe('MCP consult');
  });

  it('continues an MCP consultation via a manual reply', async () => {
    const created = await callJson('create_consultation', { title: 'MCP manual', expertIds: ['exp_qwen'] });
    await callJson('broadcast', { consultationId: created.id, prompt: 'Please weigh in' });
    const pending = await callJson('get_pending_manual_tasks', { consultationId: created.id });
    expect(pending).toHaveLength(1);
    expect(pending[0].prompt).toContain('Please weigh in');

    await callJson('submit_manual_reply', { dispatchId: pending[0].dispatchId, text: 'relayed answer' });
    const responses = await callJson('get_expert_responses', { consultationId: created.id });
    expect(responses[0].latest.content).toBe('relayed answer');
  });
});
