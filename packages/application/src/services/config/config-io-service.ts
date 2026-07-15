import type {
  ChannelInstance,
  ExpertProfile,
  ExpertSet,
  ModelFamily,
  ModelProfile,
} from '@polylogue/domain';
import type { AppSettings } from '@polylogue/domain';
import type { AppDeps } from '../deps.ts';
import type { SettingsService } from '../settings-service.ts';

export interface ConfigBundle {
  version: 1;
  exportedAt: string;
  families: ModelFamily[];
  models: ModelProfile[];
  channels: ChannelInstance[];
  experts: ExpertProfile[];
  expertSets: ExpertSet[];
  settings: AppSettings;
}

/**
 * Import/export of configuration. Channels carry only a `secretRef`, never a real
 * key, so an exported bundle is safe to share. Readiness state is reset on export.
 */
export class ConfigIoService {
  constructor(
    private readonly deps: AppDeps,
    private readonly settings: SettingsService,
  ) {}

  export(): ConfigBundle {
    const channels = this.deps.repos.channels.list().map((c) => ({
      ...c,
      readiness: { status: 'unknown' as const, checkedAt: null, detail: null, lastError: null, detectedCapabilities: null },
    }));
    return {
      version: 1,
      exportedAt: this.deps.clock.now(),
      families: this.deps.repos.families.list(),
      models: this.deps.repos.models.list(),
      channels,
      experts: this.deps.repos.experts.list(),
      expertSets: this.deps.repos.expertSets.list(),
      settings: this.settings.getAll(),
    };
  }

  import(bundle: ConfigBundle): void {
    const { repos } = this.deps;
    repos.transaction(() => {
      for (const family of bundle.families ?? []) repos.families.save(family);
      for (const model of bundle.models ?? []) repos.models.save(model);
      for (const channel of bundle.channels ?? []) repos.channels.save(channel);
      for (const expert of bundle.experts ?? []) repos.experts.save(expert);
      for (const set of bundle.expertSets ?? []) repos.expertSets.save(set);
    });
    if (bundle.settings) {
      this.settings.updateCoordinator(bundle.settings.coordinator);
      this.settings.updateAnalysis(bundle.settings.analysis);
      this.settings.updateGeneral(bundle.settings.general);
    }
  }
}
