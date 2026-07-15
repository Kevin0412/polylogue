import type { Clock, Logger } from '@polylogue/shared';
import type { AdapterRegistry, SecretResolver } from '../ports/adapter.ts';
import type { Repositories } from '../ports/repositories.ts';
import type { EventBus } from '../ports/events.ts';

/** The infrastructure dependencies every application service is built from. */
export interface AppDeps {
  repos: Repositories;
  adapters: AdapterRegistry;
  secrets: SecretResolver;
  clock: Clock;
  logger: Logger;
  events: EventBus;
}
