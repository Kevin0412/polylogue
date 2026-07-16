import { resolve } from 'node:path';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { NoopLogger } from '@polylogue/shared';
import { createRuntime } from '@polylogue/infrastructure';
import { createMcpServer } from './server.ts';

// MCP speaks JSON-RPC over stdout, so the runtime must not log to stdout.
const cwd = process.cwd();
const runtime = createRuntime({
  dbPath: process.env.POLYLOGUE_DB ?? resolve(cwd, 'data/polylogue.db'),
  secretsFilePath: process.env.POLYLOGUE_SECRETS ?? resolve(cwd, 'config/secrets.local.json'),
  logger: new NoopLogger(),
});
await runtime.services.channels.refreshAll();

const server = createMcpServer(runtime.services);
const transport = new StdioServerTransport();

await server.connect(transport);
process.stderr.write('polylogue MCP server ready on stdio\n');

const shutdown = (): void => {
  runtime.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
