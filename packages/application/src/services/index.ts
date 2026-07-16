import type { AppDeps } from './deps.ts';
import { SettingsService } from './settings-service.ts';
import { ConsultationService } from './consultation-service.ts';
import { ConsultationReadService } from './consultation-read-service.ts';
import { InvocationEngine } from './invocation-engine.ts';
import { InvocationActions } from './invocation-actions.ts';
import { ManualRoundService } from './manual-round-service.ts';
import { CoordinatorService } from './agent/coordinator-service.ts';
import { AnalysisService } from './analysis/analysis-service.ts';
import { PromptTemplateService } from '../prompts/prompt-service.ts';
import { ModelCatalogService } from './config/model-catalog-service.ts';
import { ChannelService } from './config/channel-service.ts';
import { ExpertService } from './config/expert-service.ts';
import { ConfigIoService } from './config/config-io-service.ts';
import { SeedService } from './config/seed-service.ts';
import { AttachmentService } from './attachment-service.ts';

/** The application service container. HTTP and MCP both build on exactly this. */
export interface Services {
  settings: SettingsService;
  prompts: PromptTemplateService;
  models: ModelCatalogService;
  channels: ChannelService;
  experts: ExpertService;
  configIo: ConfigIoService;
  seed: SeedService;
  consultations: ConsultationService;
  attachments: AttachmentService;
  read: ConsultationReadService;
  engine: InvocationEngine;
  invocationActions: InvocationActions;
  manualRounds: ManualRoundService;
  coordinator: CoordinatorService;
  analysis: AnalysisService;
}

export function createServices(deps: AppDeps): Services {
  const settings = new SettingsService(deps.repos.settings);
  const prompts = new PromptTemplateService(deps.repos.prompts, deps.clock);
  const models = new ModelCatalogService(deps);
  const channels = new ChannelService(deps);
  const experts = new ExpertService(deps);
  const configIo = new ConfigIoService(deps, settings);
  const seed = new SeedService(deps, prompts, settings);
  const consultations = new ConsultationService(deps);
  const attachments = new AttachmentService(deps);
  const read = new ConsultationReadService(deps.repos);
  const engine = new InvocationEngine(deps, prompts, settings);
  const invocationActions = new InvocationActions(deps, engine, settings);
  const manualRounds = new ManualRoundService(deps, consultations, engine, settings);
  const coordinator = new CoordinatorService(deps, prompts, settings, consultations, engine);
  const analysis = new AnalysisService(deps, prompts, settings);
  return {
    settings,
    prompts,
    models,
    channels,
    experts,
    configIo,
    seed,
    consultations,
    attachments,
    read,
    engine,
    invocationActions,
    manualRounds,
    coordinator,
    analysis,
  };
}
