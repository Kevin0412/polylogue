import { resolve } from 'node:path';
import { createRuntime } from '@polylogue/infrastructure';
import type { LogLevel } from '@polylogue/shared';
import { createApp } from './app.ts';

const cwd = process.cwd();
const dbPath = process.env.POLYLOGUE_DB ?? resolve(cwd, 'data/polylogue.db');
const secretsFilePath = process.env.POLYLOGUE_SECRETS ?? resolve(cwd, 'config/secrets.local.json');
const customConfigPath = process.env.POLYLOGUE_CUSTOM_CONFIG ?? resolve(cwd, 'config/custom.json');
const webDir = process.env.POLYLOGUE_WEB_DIR ?? resolve(cwd, 'apps/web/dist');
const port = Number(process.env.PORT ?? 8787);
// The UI can accept pasted API keys, so default to loopback; set HOST=0.0.0.0 to expose on LAN.
const host = process.env.HOST ?? '127.0.0.1';
const logLevel = (process.env.LOG_LEVEL as LogLevel | undefined) ?? 'info';

const runtime = createRuntime({ dbPath, secretsFilePath, customConfigPath, logLevel });
await runtime.services.channels.refreshAll();
const app = createApp(runtime, { webDir });

const server = app.listen(port, host, () => {
  runtime.logger.info('polylogue server listening', { host, port, dbPath });
});

function shutdown(signal: string): void {
  runtime.logger.info('shutting down', { signal });
  server.close(() => {
    runtime.close();
    process.exit(0);
  });
  // Force-exit if connections linger (e.g. open SSE streams).
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
