import { newId, NotFoundError, pickDefined, ValidationError } from '@polylogue/shared';
import type { CostTier, ExpertProfile, ExpertRoute, ExpertSet } from '@polylogue/domain';
import { AdapterInvocationError } from '../../ports/adapter.ts';
import type { AppDeps } from '../deps.ts';
import { toChannelConfig, toModelSpec } from '../runtime-config.ts';

export interface RouteInput {
  channelId: string;
  modelId: string;
  priority?: number;
  costTier?: CostTier;
  allowAutoFallback?: boolean;
  enabled?: boolean;
}

export interface ExpertInput {
  label: string;
  familyId: string;
  description?: string;
  initials?: string | null;
  tags?: string[];
  systemPrompt?: string | null;
  systemPromptEnabled?: boolean;
  routes?: RouteInput[];
  defaultParticipation?: boolean;
  premium?: boolean;
  enabled?: boolean;
}

export interface ExpertSetInput {
  key: string;
  label: string;
  description?: string;
  expertIds?: string[];
}

export interface ExpertTestResult {
  ok: boolean;
  channelId: string | null;
  modelId: string | null;
  text: string | null;
  error: string | null;
}

export class ExpertService {
  constructor(private readonly deps: AppDeps) {}

  list(): ExpertProfile[] {
    return this.deps.repos.experts.list();
  }

  get(id: string): ExpertProfile {
    const expert = this.deps.repos.experts.get(id);
    if (!expert) throw new NotFoundError('ExpertProfile', id);
    return expert;
  }

  create(input: ExpertInput): ExpertProfile {
    if (!this.deps.repos.families.get(input.familyId)) {
      throw new ValidationError(`Unknown familyId: ${input.familyId}`);
    }
    const now = this.deps.clock.now();
    const id = newId('exp');
    const expert: ExpertProfile = {
      id,
      label: input.label,
      familyId: input.familyId,
      description: input.description ?? '',
      initials: input.initials ?? null,
      enabled: input.enabled ?? true,
      tags: input.tags ?? [],
      systemPrompt: input.systemPrompt ?? null,
      systemPromptEnabled: input.systemPromptEnabled ?? false,
      routes: this.buildRoutes(id, input.routes ?? []),
      defaultParticipation: input.defaultParticipation ?? true,
      premium: input.premium ?? false,
      createdAt: now,
      updatedAt: now,
    };
    this.deps.repos.experts.save(expert);
    return expert;
  }

  update(id: string, patch: Partial<ExpertInput>): ExpertProfile {
    const existing = this.get(id);
    const { routes, ...rest } = patch;
    const updated: ExpertProfile = {
      ...existing,
      ...pickDefined(rest),
      routes: routes ? this.buildRoutes(id, routes) : existing.routes,
      updatedAt: this.deps.clock.now(),
    };
    this.deps.repos.experts.save(updated);
    return updated;
  }

  delete(id: string): void {
    this.deps.repos.experts.delete(id);
  }

  private buildRoutes(expertId: string, routes: RouteInput[]): ExpertRoute[] {
    return routes.map((r, index) => ({
      id: newId('rt'),
      expertId,
      channelId: r.channelId,
      modelId: r.modelId,
      priority: r.priority ?? index,
      costTier: r.costTier ?? 'standard',
      allowAutoFallback: r.allowAutoFallback ?? true,
      enabled: r.enabled ?? true,
    }));
  }

  // --- expert sets ---

  listSets(): ExpertSet[] {
    return this.deps.repos.expertSets.list();
  }

  createSet(input: ExpertSetInput): ExpertSet {
    if (this.deps.repos.expertSets.getByKey(input.key)) {
      throw new ValidationError(`Expert set key already exists: ${input.key}`);
    }
    const now = this.deps.clock.now();
    const set: ExpertSet = {
      id: newId('set'),
      key: input.key,
      label: input.label,
      description: input.description ?? '',
      expertIds: input.expertIds ?? [],
      builtin: false,
      createdAt: now,
      updatedAt: now,
    };
    this.deps.repos.expertSets.save(set);
    return set;
  }

  updateSet(id: string, patch: Partial<ExpertSetInput>): ExpertSet {
    const existing = this.deps.repos.expertSets.get(id);
    if (!existing) throw new NotFoundError('ExpertSet', id);
    const updated: ExpertSet = { ...existing, ...pickDefined(patch), updatedAt: this.deps.clock.now() };
    this.deps.repos.expertSets.save(updated);
    return updated;
  }

  deleteSet(id: string): void {
    const set = this.deps.repos.expertSets.get(id);
    if (set?.builtin) throw new ValidationError('Cannot delete a built-in expert set');
    this.deps.repos.expertSets.delete(id);
  }

  /** Resolve an expert set by id or key to the list of enabled expert ids it contains. */
  resolveSet(idOrKey: string): string[] {
    const set = this.deps.repos.expertSets.get(idOrKey) ?? this.deps.repos.expertSets.getByKey(idOrKey);
    if (!set) throw new NotFoundError('ExpertSet', idOrKey);
    return set.expertIds;
  }

  /** Make a real single call over the expert's top route to verify wiring. */
  async test(id: string, prompt = 'Reply with a short confirmation.'): Promise<ExpertTestResult> {
    const expert = this.get(id);
    const route = expert.routes.find((r) => r.enabled);
    if (!route) return { ok: false, channelId: null, modelId: null, text: null, error: 'no enabled route' };
    const channel = this.deps.repos.channels.get(route.channelId);
    const model = this.deps.repos.models.get(route.modelId);
    if (!channel || !model) return { ok: false, channelId: route.channelId, modelId: route.modelId, text: null, error: 'channel or model missing' };
    try {
      const result = await this.deps.adapters.get(channel.adapterType).invoke({
        messages: [{ role: 'user', content: prompt }],
        model: toModelSpec(model),
        channel: toChannelConfig(channel, this.deps.secrets.resolve(channel.secretRef), 30000),
      });
      return { ok: result.status === 'completed', channelId: channel.id, modelId: model.id, text: result.text || null, error: null };
    } catch (err) {
      const message = err instanceof AdapterInvocationError ? `${err.errorClass}: ${err.message}` : String(err);
      return { ok: false, channelId: channel.id, modelId: model.id, text: null, error: message };
    }
  }
}
