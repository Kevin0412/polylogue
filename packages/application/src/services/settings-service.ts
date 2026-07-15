import type {
  AnalysisSettings,
  AppSettings,
  CoordinatorSettings,
  GeneralSettings,
} from '@polylogue/domain';
import {
  defaultAnalysisSettings,
  defaultCoordinatorSettings,
  defaultGeneralSettings,
} from '@polylogue/domain';
import type { SettingsRepository } from '../ports/repositories.ts';

const KEYS = {
  coordinator: 'coordinator',
  analysis: 'analysis',
  general: 'general',
} as const;

/** Reads and writes the three settings bundles, filling in defaults for missing keys. */
export class SettingsService {
  constructor(private readonly repo: SettingsRepository) {}

  getCoordinator(): CoordinatorSettings {
    return { ...defaultCoordinatorSettings(), ...(this.repo.getRaw(KEYS.coordinator) as object | undefined) };
  }

  getAnalysis(): AnalysisSettings {
    return { ...defaultAnalysisSettings(), ...(this.repo.getRaw(KEYS.analysis) as object | undefined) };
  }

  getGeneral(): GeneralSettings {
    return { ...defaultGeneralSettings(), ...(this.repo.getRaw(KEYS.general) as object | undefined) };
  }

  getAll(): AppSettings {
    return {
      coordinator: this.getCoordinator(),
      analysis: this.getAnalysis(),
      general: this.getGeneral(),
    };
  }

  updateCoordinator(patch: Partial<CoordinatorSettings>): CoordinatorSettings {
    const next = { ...this.getCoordinator(), ...patch };
    this.repo.setRaw(KEYS.coordinator, next);
    return next;
  }

  updateAnalysis(patch: Partial<AnalysisSettings>): AnalysisSettings {
    const next = { ...this.getAnalysis(), ...patch };
    this.repo.setRaw(KEYS.analysis, next);
    return next;
  }

  updateGeneral(patch: Partial<GeneralSettings>): GeneralSettings {
    const next = { ...this.getGeneral(), ...patch };
    this.repo.setRaw(KEYS.general, next);
    return next;
  }
}
