import { Emitter } from '@polylogue/shared';
import type { Clock, Logger } from '@polylogue/shared';
import { NoopLogger } from '@polylogue/shared';
import type {
  Capability,
  ChannelInstance,
  ExpertProfile,
  ExpertRoute,
  ModelFamily,
  ModelProfile,
} from '@polylogue/domain';
import { emptyChannelCapabilities, unknownReadiness } from '@polylogue/domain';
import type { DomainEvent } from '@polylogue/application';
import { createServices } from '@polylogue/application';
import type { Services } from '@polylogue/application';
import {
  createAdapterRegistry,
  createRepositories,
  DefaultAdapterRegistry,
  EnvSecretResolver,
  openMemoryDatabase,
  runMigrations,
  type Db,
} from '@polylogue/infrastructure';
import type { FakeBehavior } from '@polylogue/infrastructure';

/** A monotonic clock so persisted rows have strictly increasing timestamps. */
class SequentialClock implements Clock {
  private ms: number;
  constructor(start = '2026-01-01T00:00:00.000Z') {
    this.ms = new Date(start).getTime();
  }
  now(): string {
    const iso = new Date(this.ms).toISOString();
    this.ms += 1;
    return iso;
  }
  epochMs(): number {
    return this.ms;
  }
}

export interface TestRuntime {
  db: Db;
  repos: ReturnType<typeof createRepositories>;
  services: Services;
  adapters: DefaultAdapterRegistry;
  events: Emitter<DomainEvent>;
  secrets: EnvSecretResolver;
  clock: Clock;
  logger: Logger;
  capturedEvents: DomainEvent[];
}

export interface RuntimeOptions {
  secrets?: Record<string, string>;
}

export function makeRuntime(options: RuntimeOptions = {}): TestRuntime {
  const db = openMemoryDatabase();
  runMigrations(db);
  const repos = createRepositories(db);
  const adapters = createAdapterRegistry();
  const secrets = new EnvSecretResolver(options.secrets ?? {});
  const clock = new SequentialClock();
  const logger = new NoopLogger();
  const events = new Emitter<DomainEvent>();
  const capturedEvents: DomainEvent[] = [];
  events.subscribe((e) => capturedEvents.push(e));

  const services = createServices({ repos, adapters, secrets, clock, logger, events });
  services.prompts.seedDefaults();

  return { db, repos, services, adapters, events, secrets, clock, logger, capturedEvents };
}

// --- config builders (bypass the config services for terse test setup) ---

let counter = 0;
const uid = (p: string): string => `${p}-${(counter += 1)}`;

/** Drop keys whose value is `undefined` so they never clobber computed defaults. */
function definedOnly<T extends object>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>;
}

export function seedFamily(rt: TestRuntime, key = 'fake', origin: ModelFamily['origin'] = 'other'): ModelFamily {
  const family: ModelFamily = { id: uid('fam'), key: `${key}-${counter}`, label: key, origin, sortOrder: counter };
  rt.repos.families.save(family);
  return family;
}

export function seedModel(
  rt: TestRuntime,
  familyId: string,
  overrides: Partial<ModelProfile> = {},
): ModelProfile {
  const now = rt.clock.now();
  const capabilities: Capability[] = overrides.capabilities ?? ['text', 'streaming', 'usage'];
  const model: ModelProfile = {
    id: uid('mdl'),
    label: overrides.label ?? 'Fake Model',
    familyId,
    providerModelId: overrides.providerModelId ?? 'fake-model-1',
    capabilities,
    contextLimit: 128000,
    outputLimit: 8192,
    vision: capabilities.includes('images'),
    streaming: true,
    reasoning: false,
    costTier: overrides.costTier ?? 'standard',
    inputPricePerMToken: overrides.inputPricePerMToken ?? null,
    outputPricePerMToken: overrides.outputPricePerMToken ?? null,
    reasoningEffort: null,
    extraParams: {},
    enabled: overrides.enabled ?? true,
    createdAt: now,
    updatedAt: now,
    ...definedOnly(overrides),
  };
  rt.repos.models.save(model);
  return model;
}

export function seedChannel(
  rt: TestRuntime,
  overrides: Partial<ChannelInstance> & { fake?: FakeBehavior } = {},
): ChannelInstance {
  const now = rt.clock.now();
  const { fake, ...rest } = overrides;
  const channel: ChannelInstance = {
    id: uid('chn'),
    label: rest.label ?? 'Fake Channel',
    adapterType: rest.adapterType ?? 'fake',
    baseUrl: rest.baseUrl ?? null,
    secretRef: rest.secretRef ?? null,
    cliBinary: rest.cliBinary ?? null,
    cliArgs: rest.cliArgs ?? [],
    enabled: rest.enabled ?? true,
    priority: rest.priority ?? 0,
    capabilities: rest.capabilities ?? { ...emptyChannelCapabilities(), streaming: true, usage: true },
    vendorMetadata: fake ? { fake } : rest.vendorMetadata ?? {},
    readiness: unknownReadiness(),
    createdAt: now,
    updatedAt: now,
  };
  rt.repos.channels.save(channel);
  return channel;
}

export function seedManualChannel(rt: TestRuntime): ChannelInstance {
  return seedChannel(rt, { label: 'Manual Web Import', adapterType: 'manual', capabilities: { ...emptyChannelCapabilities(), images: true } });
}

export interface RouteSpec {
  channelId: string;
  modelId: string;
  priority?: number;
  allowAutoFallback?: boolean;
  costTier?: ExpertRoute['costTier'];
}

export function seedExpert(
  rt: TestRuntime,
  familyId: string,
  routes: RouteSpec[],
  overrides: Partial<ExpertProfile> = {},
): ExpertProfile {
  const now = rt.clock.now();
  const id = uid('exp');
  const base: ExpertProfile = {
    id,
    label: `Expert ${id}`,
    familyId,
    description: '',
    initials: null,
    enabled: true,
    tags: [],
    systemPrompt: null,
    systemPromptEnabled: false,
    routes: [],
    defaultParticipation: true,
    premium: false,
    createdAt: now,
    updatedAt: now,
  };
  const expert: ExpertProfile = {
    ...base,
    ...definedOnly(overrides),
    routes: routes.map((r, i) => ({
      id: uid('rt'),
      expertId: id,
      channelId: r.channelId,
      modelId: r.modelId,
      priority: r.priority ?? i,
      costTier: r.costTier ?? 'standard',
      allowAutoFallback: r.allowAutoFallback ?? true,
      enabled: true,
    })),
  };
  rt.repos.experts.save(expert);
  return expert;
}

/** Convenience: a family + fake model + fake channel + expert wired together. */
export function seedFakeExpert(rt: TestRuntime, opts: { label?: string; fake?: FakeBehavior } = {}): ExpertProfile {
  const family = seedFamily(rt);
  const model = seedModel(rt, family.id);
  const channel = seedChannel(rt, { fake: opts.fake });
  return seedExpert(rt, family.id, [{ channelId: channel.id, modelId: model.id }], { label: opts.label });
}
