import type { ArtifactType } from './enums.ts';

/** Coordinator (dispatch model) configuration for agent mode. */
export interface CoordinatorSettings {
  coordinatorExpertId: string | null;
  coordinatorModelId: string | null;
  coordinatorChannelId: string | null;
  firstRoundCallsAll: boolean;
  minExperts: number;
  maxExperts: number;
  concurrencyLimit: number;
  perRoundBudgetUsd: number | null;
  allowPremiumAuto: boolean;
  allowDirectAnswer: boolean;
  allowSpecializedRewrite: boolean;
  requireVerbatimUserText: boolean;
  showPlanBeforeExecute: boolean;
  autoExecutePlan: boolean;
  familyDiversity: boolean;
}

/** Analysis & summarization configuration. */
export interface AnalysisSettings {
  branchDigestModelId: string | null;
  crossAnalysisModelId: string | null;
  checkpointModelId: string | null;
  handoffModelId: string | null;
  reuseCoordinator: boolean;
  perArtifactContextBudget: number;
  allowFullRawAccess: boolean;
  idleCheckpointEnabled: boolean;
  defaultArtifacts: ArtifactType[];
}

/** General app settings. */
export interface GeneralSettings {
  dataDir: string;
  maxConcurrency: number;
  defaultTimeoutMs: number;
  autoSave: boolean;
  idleCheckpointMs: number;
  defaultExpertSetId: string | null;
  costCurrency: string;
  allowAutoPremium: boolean;
  manualFallbackEnabled: boolean;
  contextRecentMessages: number;
  contextHistoryTokenBudget: number;
  contextIncludeBranchDigest: boolean;
}

/** The full settings bundle returned by GET /api/config. */
export interface AppSettings {
  coordinator: CoordinatorSettings;
  analysis: AnalysisSettings;
  general: GeneralSettings;
}

export function defaultCoordinatorSettings(): CoordinatorSettings {
  return {
    coordinatorExpertId: null,
    coordinatorModelId: null,
    coordinatorChannelId: null,
    firstRoundCallsAll: true,
    minExperts: 1,
    maxExperts: 6,
    concurrencyLimit: 4,
    perRoundBudgetUsd: null,
    allowPremiumAuto: false,
    allowDirectAnswer: true,
    allowSpecializedRewrite: true,
    requireVerbatimUserText: false,
    showPlanBeforeExecute: true,
    autoExecutePlan: false,
    familyDiversity: true,
  };
}

export function defaultAnalysisSettings(): AnalysisSettings {
  return {
    branchDigestModelId: null,
    crossAnalysisModelId: null,
    checkpointModelId: null,
    handoffModelId: null,
    reuseCoordinator: true,
    perArtifactContextBudget: 24000,
    allowFullRawAccess: true,
    idleCheckpointEnabled: false,
    defaultArtifacts: ['round_comparison', 'final_synthesis'],
  };
}

export function defaultGeneralSettings(): GeneralSettings {
  return {
    dataDir: './data',
    maxConcurrency: 4,
    defaultTimeoutMs: 120000,
    autoSave: true,
    idleCheckpointMs: 300000,
    defaultExpertSetId: null,
    costCurrency: 'USD',
    allowAutoPremium: false,
    manualFallbackEnabled: true,
    contextRecentMessages: 12,
    contextHistoryTokenBudget: 60000,
    contextIncludeBranchDigest: true,
  };
}

export function defaultAppSettings(): AppSettings {
  return {
    coordinator: defaultCoordinatorSettings(),
    analysis: defaultAnalysisSettings(),
    general: defaultGeneralSettings(),
  };
}
