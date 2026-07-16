import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['apps/mcp/src/main.ts'],
  outDir: 'apps/mcp/dist',
  format: ['esm'],
  platform: 'node',
  target: 'node20',
  bundle: true,
  clean: true,
  noExternal: [/@polylogue\//],
  external: ['better-sqlite3', 'zod', '@modelcontextprotocol/sdk'],
});
