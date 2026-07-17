import { ConsoleLogger, Emitter, SystemClock } from '@polylogue/shared';
import type { Clock, Logger, LogLevel } from '@polylogue/shared';
import type { DomainEvent, Services } from '@polylogue/application';
import { createServices, recoverInterrupted } from '@polylogue/application';
import { openDatabase, type Db } from './db/connection.ts';
import { runMigrations } from './db/migrations.ts';
import { createRepositories } from './repositories/index.ts';
import { createAdapterRegistry, type DefaultAdapterRegistry } from './adapters/registry.ts';
import { EnvFileSecretResolver } from './adapters/secret-resolver.ts';

export interface RuntimeConfig {
  dbPath: string;
  secretsFilePath?: string | null;
  /** User-editable JSON with custom channels, models, families, and experts (insert-only). */
  customConfigPath?: string | null;
  logLevel?: LogLevel;
  seed?: boolean;
  /** Override the logger (e.g. MCP passes a stderr/noop logger to keep stdout clean). */
  logger?: Logger;
}

export interface Runtime {
  db: Db;
  services: Services;
  events: Emitter<DomainEvent>;
  adapters: DefaultAdapterRegistry;
  secrets: EnvFileSecretResolver;
  clock: Clock;
  logger: Logger;
  close(): void;
}

/**
 * The single composition root. Both the HTTP server and the MCP server call this
 * so they operate the same application services over the same SQLite database.
 */
export function createRuntime(config: RuntimeConfig): Runtime {
  const db = openDatabase(config.dbPath);
  runMigrations(db);

  const repos = createRepositories(db);
  const adapters = createAdapterRegistry();
  const secrets = new EnvFileSecretResolver(config.secretsFilePath ?? null);
  const clock = new SystemClock();
  const logger = config.logger ?? new ConsoleLogger(config.logLevel ?? 'info');
  const events = new Emitter<DomainEvent>();

  const services = createServices({ repos, adapters, secrets, clock, logger, events });

  if (config.seed !== false) services.seed.seedIfNeeded(config.customConfigPath ?? null);
  const recovered = recoverInterrupted(repos, clock);
  if (recovered > 0) logger.warn('recovered interrupted invocations', { count: recovered });

  return {
    db,
    services,
    events,
    adapters,
    secrets,
    clock,
    logger,
    close: () => db.close(),
  };
}
