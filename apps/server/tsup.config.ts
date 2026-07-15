import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['apps/server/src/main.ts'],
  outDir: 'apps/server/dist',
  format: ['esm'],
  platform: 'node',
  target: 'node20',
  bundle: true,
  clean: true,
  // Bundle our workspace TS packages; keep node_modules deps external.
  noExternal: [/@polylogue\//],
  external: ['better-sqlite3', 'express', 'zod'],
});
