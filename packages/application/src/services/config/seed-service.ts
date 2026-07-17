import { existsSync, readFileSync } from 'node:fs';
import type { ChannelInstance, ExpertProfile, ExpertSet, ModelProfile } from '@polylogue/domain';
import { type ChannelCapabilities, emptyChannelCapabilities, unknownReadiness } from '@polylogue/domain';
import type { AppDeps } from '../deps.ts';
import type { PromptTemplateService } from '../../prompts/prompt-service.ts';
import type { SettingsService } from '../settings-service.ts';
import { CHANNELS, EXPERTS, FAMILIES, MODELS, SETS } from './seed-data.ts';
import type { ChannelSpec, ExpertSpec, FamilySpec, ModelSpec } from './seed-types.ts';
import { caps } from './seed-types.ts';
import { matchesV1Routes } from './seed-upgrade.ts';

const SEED_FLAG = 'seededVersion';
const SEED_VERSION = 11;

/**
 * Seeds a usable default configuration. A fresh database gets the full catalog;
 * a database seeded by an older version gets an additive upgrade — new rows are
 * inserted, existing rows are left alone (so user edits survive), and the only
 * rewrite is replacing route chains that still exactly match the old placeholder
 * seeds. Prompt templates and settings are seeded idempotently regardless.
 */
export class SeedService {
  constructor(
    private readonly deps: AppDeps,
    private readonly prompts: PromptTemplateService,
    private readonly settings: SettingsService,
  ) {}

  seedIfNeeded(customConfigPath?: string | null): boolean {
    this.prompts.seedDefaults();
    this.settings.getAll(); // materialize defaults lazily
    const version = Number(this.deps.repos.settings.getRaw(SEED_FLAG) ?? 0);
    if (version >= SEED_VERSION) {
      // Even when no upgrade is needed, custom config is re-applied every start
      // (idempotent — existing entries are left alone).
      if (customConfigPath) this.loadCustomConfig(customConfigPath);
      return false;
    }
    if (version === 0) this.seedFresh();
    else this.upgradeAdditively();
    this.deps.repos.settings.setRaw(SEED_FLAG, SEED_VERSION);
    if (customConfigPath) this.loadCustomConfig(customConfigPath);
    return true;
  }

  private seedFresh(): void {
    const now = this.deps.clock.now();
    this.deps.repos.transaction(() => {
      for (const f of FAMILIES) this.deps.repos.families.save(f);
      for (const m of MODELS) this.deps.repos.models.save(this.toModel(m, now));
      for (const c of CHANNELS) this.deps.repos.channels.save(this.toChannel(c, now));
      for (const e of EXPERTS) this.deps.repos.experts.save(this.toExpert(e, now));
      for (const s of SETS) this.deps.repos.expertSets.save(this.toSet(s, now));
    });
    this.settings.updateCoordinator({ coordinatorModelId: 'mdl_deepseek_pro', coordinatorChannelId: 'chn_deepseek' });
    this.settings.updateGeneral({ defaultExpertSetId: 'set_fake_demo' });
  }

  private upgradeAdditively(): void {
    const now = this.deps.clock.now();
    const repos = this.deps.repos;
    repos.transaction(() => {
      for (const f of FAMILIES) if (!repos.families.get(f.id)) repos.families.save(f);
      for (const m of MODELS) if (!repos.models.get(m.id)) repos.models.save(this.toModel(m, now));
      for (const c of CHANNELS) if (!repos.channels.get(c.id)) repos.channels.save(this.toChannel(c, now));

      // v3: the demo channel used to parrot the prompt (echo); switch untouched
      // installs to the readable canned demo reply.
      const fake = repos.channels.get('chn_fake');
      const fakeBehavior = fake?.vendorMetadata['fake'] as { mode?: string } | undefined;
      if (fake && fakeBehavior && fakeBehavior.mode === 'echo' && Object.keys(fakeBehavior).length === 1) {
        repos.channels.save({ ...fake, vendorMetadata: { ...fake.vendorMetadata, fake: { mode: 'demo' } }, updatedAt: now });
      }

      // v5-v6: enable images capability on channels and models that were seeded without.
      for (const chId of ['chn_deepseek', 'chn_siliconflow', 'chn_mimo']) {
        const ch = repos.channels.get(chId);
        if (ch && !ch.capabilities.images) {
          repos.channels.save({ ...ch, capabilities: { ...ch.capabilities, images: true }, updatedAt: now });
        }
      }
      // v8: correct a v6 upgrade bug — mdl_mimo_pro got images incorrectly.
      const pro = repos.models.get('mdl_mimo_pro');
      if (pro && pro.capabilities.includes('images')) {
        repos.models.save({ ...pro, capabilities: pro.capabilities.filter((c) => c !== 'images'), vision: false, updatedAt: now });
      }
      const imageModels = ['mdl_mimo',
        'mdl_sf_qwen36_27b', 'mdl_sf_qwen36_35b', 'mdl_sf_qwen35_397b', 'mdl_sf_qwen35_122b', 'mdl_sf_qwen35_35b', 'mdl_sf_qwen35_9b',
        'mdl_sf_kimi_k26'];
      for (const modelId of imageModels) {
        const m = repos.models.get(modelId);
        if (m && !m.capabilities.includes('images')) {
          repos.models.save({ ...m, capabilities: [...m.capabilities, 'images'], vision: true, updatedAt: now });
        }
      }

      // v9: exp_mimo used to route to mdl_mimo_pro (no images). Switch to mdl_mimo (has images).
      const mimo = repos.experts.get('exp_mimo');
      if (mimo) {
        repos.experts.save({ ...mimo, routes: this.toExpert(EXPERTS.find((e) => e.id === 'exp_mimo')!, now).routes, updatedAt: now });
      }

      const insertedExperts = new Set<string>();
      for (const e of EXPERTS) {
        const stored = repos.experts.get(e.id);
        if (!stored) {
          repos.experts.save(this.toExpert(e, now));
          insertedExperts.add(e.id);
        } else if (matchesV1Routes(stored)) {
          // Placeholder chain untouched since v1 — swap in the working v2 chain.
          repos.experts.save({ ...stored, routes: this.toExpert(e, now).routes, updatedAt: now });
        }
      }

      for (const s of SETS) {
        const stored = repos.expertSets.get(s.id);
        if (!stored) {
          repos.expertSets.save(this.toSet(s, now));
          continue;
        }
        // Only append experts newly created by this upgrade; never re-add ones
        // the user may have deliberately removed from a builtin set.
        if (!stored.builtin) continue;
        const additions = s.expertIds.filter((id) => insertedExperts.has(id) && !stored.expertIds.includes(id));
        if (additions.length > 0) {
          repos.expertSets.save({ ...stored, expertIds: [...stored.expertIds, ...additions], updatedAt: now });
        }
      }
    });
  }

  private toModel(m: (typeof MODELS)[number], now: string): ModelProfile {
    return {
      id: m.id,
      label: m.label,
      familyId: m.familyId,
      providerModelId: m.providerModelId,
      capabilities: m.capabilities,
      contextLimit: m.contextLimit,
      outputLimit: m.outputLimit,
      vision: m.capabilities.includes('images'),
      streaming: m.capabilities.includes('streaming'),
      reasoning: m.capabilities.includes('reasoning'),
      costTier: m.costTier,
      inputPricePerMToken: m.inputPricePerMToken ?? null,
      outputPricePerMToken: m.outputPricePerMToken ?? null,
      reasoningEffort: null,
      extraParams: {},
      enabled: m.enabled ?? true,
      createdAt: now,
      updatedAt: now,
    };
  }

  private toChannel(c: (typeof CHANNELS)[number], now: string): ChannelInstance {
    return {
      id: c.id,
      label: c.label,
      adapterType: c.adapterType,
      baseUrl: c.baseUrl,
      secretRef: c.secretRef,
      cliBinary: c.cliBinary,
      cliArgs: [],
      enabled: c.enabled,
      priority: c.priority,
      capabilities: { ...caps({}), ...c.capabilities },
      vendorMetadata: c.vendorMetadata ?? {},
      readiness: unknownReadiness(),
      createdAt: now,
      updatedAt: now,
    };
  }

  private toExpert(e: (typeof EXPERTS)[number], now: string): ExpertProfile {
    return {
      id: e.id,
      label: e.label,
      familyId: e.familyId,
      description: e.description,
      initials: null,
      enabled: true,
      tags: e.tags,
      systemPrompt: null,
      systemPromptEnabled: false,
      routes: e.routes.map((r, index) => ({
        id: `${e.id}_rt${index}`,
        expertId: e.id,
        channelId: r.channelId,
        modelId: r.modelId,
        priority: index,
        costTier: r.costTier ?? 'standard',
        allowAutoFallback: r.allowAutoFallback ?? true,
        enabled: true,
      })),
      defaultParticipation: true,
      premium: e.premium ?? false,
      createdAt: now,
      updatedAt: now,
    };
  }

  /**
   * Load user-maintained custom channels, models, families, and experts from a
   * JSON file. Existing entries are never overwritten — this is insert-only.
   */
  private loadCustomConfig(path: string): void {
    if (!existsSync(path)) return;
    let data: { families?: FamilySpec[]; channels?: ChannelSpec[]; models?: ModelSpec[]; experts?: ExpertSpec[] };
    try {
      data = JSON.parse(readFileSync(path, 'utf8')) as typeof data;
    } catch {
      this.deps.logger.warn('failed to parse custom config', { path });
      return;
    }
    const now = this.deps.clock.now();
    const repos = this.deps.repos;
    repos.transaction(() => {
      for (const f of (data.families ?? [])) { if (!repos.families.get(f.id)) repos.families.save(f); }
      for (const raw of (data.channels ?? [])) {
        if (!repos.channels.get(raw.id)) {
          const c: ChannelSpec = {
            id: raw.id, label: raw.label, adapterType: raw.adapterType ?? 'openai_compatible',
            baseUrl: raw.baseUrl ?? null, secretRef: raw.secretRef ?? null,
            cliBinary: null, enabled: raw.enabled ?? true, priority: raw.priority ?? 50,
            // @ts-ignore — spread user JSON over defaults
            capabilities: { ...emptyChannelCapabilities(), text: true, streaming: true, usage: true, ...(raw.capabilities ?? {}) },
          };
          repos.channels.save(this.toChannel(c, now));
        }
      }
      for (const raw of (data.models ?? [])) {
        if (!repos.models.get(raw.id)) {
          const m: ModelSpec = {
            id: raw.id, label: raw.label, familyId: raw.familyId, providerModelId: raw.providerModelId,
            capabilities: raw.capabilities ?? ['text', 'streaming', 'usage', 'system_role'],
            contextLimit: raw.contextLimit ?? 131072, outputLimit: raw.outputLimit ?? 16384,
            costTier: raw.costTier ?? 'low',
            inputPricePerMToken: raw.inputPricePerMToken, outputPricePerMToken: raw.outputPricePerMToken,
          };
          repos.models.save(this.toModel(m, now));
        }
      }
      for (const raw of (data.experts ?? [])) {
        if (!repos.experts.get(raw.id)) {
          const e: ExpertSpec = {
            id: raw.id, label: raw.label, familyId: raw.familyId, description: raw.description ?? '',
            tags: raw.tags ?? [],
            routes: (raw.routes ?? []).map((r: { channelId: string; modelId: string }) => ({ channelId: r.channelId, modelId: r.modelId })),
          };
          repos.experts.save(this.toExpert(e, now));
        }
      }
    });
    this.deps.logger.info('custom config loaded', { path });
  }

  private toSet(s: (typeof SETS)[number], now: string): ExpertSet {
    return {
      id: s.id,
      key: s.key,
      label: s.label,
      description: s.description,
      expertIds: s.expertIds,
      builtin: true,
      createdAt: now,
      updatedAt: now,
    };
  }
}
