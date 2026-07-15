import type { ChannelInstance, ExpertProfile, ExpertSet, ModelProfile } from '@polylogue/domain';
import { emptyChannelCapabilities, unknownReadiness } from '@polylogue/domain';
import type { AppDeps } from '../deps.ts';
import type { PromptTemplateService } from '../../prompts/prompt-service.ts';
import type { SettingsService } from '../settings-service.ts';
import { CHANNELS, EXPERTS, FAMILIES, MODELS, SETS } from './seed-data.ts';

const SEED_FLAG = 'seededVersion';
const SEED_VERSION = 1;

/**
 * Seeds a usable default configuration on first run only (gated by a settings
 * flag, so user edits are never overwritten on restart). Prompt templates and
 * settings are seeded idempotently regardless.
 */
export class SeedService {
  constructor(
    private readonly deps: AppDeps,
    private readonly prompts: PromptTemplateService,
    private readonly settings: SettingsService,
  ) {}

  seedIfNeeded(): boolean {
    this.prompts.seedDefaults();
    this.settings.getAll(); // materialize defaults lazily
    if (this.deps.repos.settings.getRaw(SEED_FLAG)) return false;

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
    this.deps.repos.settings.setRaw(SEED_FLAG, SEED_VERSION);
    return true;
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
      capabilities: { ...emptyChannelCapabilities(), ...c.capabilities },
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
