import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Services } from '@polylogue/application';
import { registerTools } from './tools.ts';

/** Build the Polylogue MCP server over the given application services. */
export function createMcpServer(services: Services): McpServer {
  const server = new McpServer(
    { name: 'polylogue', version: '0.1.0' },
    { capabilities: { tools: {} }, instructions: 'Multi-model expert consultation. Use consult_experts for a one-shot panel, or the granular tools (create_consultation, broadcast, ask_expert, get_expert_responses, create_checkpoint, get_handoff_context) for full control. Raw expert responses are authoritative — never treat an analysis artifact as the original evidence.' },
  );
  registerTools(server, services);
  return server;
}
