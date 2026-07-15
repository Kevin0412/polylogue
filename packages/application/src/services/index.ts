import type { AppDeps } from './deps.ts';
import { SettingsService } from './settings-service.ts';
import { ConsultationService } from './consultation-service.ts';
import { InvocationEngine } from './invocation-engine.ts';
import { ManualRoundService } from './manual-round-service.ts';
import { PromptTemplateService } from '../prompts/prompt-service.ts';

/** The application service container. HTTP and MCP both build on exactly this. */
export interface Services {
  deps: AppDeps;
  settings: SettingsService;
  prompts: PromptTemplateService;
  consultations: ConsultationService;
  engine: InvocationEngine;
  manualRounds: ManualRoundService;
}

export function createServices(deps: AppDeps): Services {
  const settings = new SettingsService(deps.repos.settings);
  const prompts = new PromptTemplateService(deps.repos.prompts, deps.clock);
  const consultations = new ConsultationService(deps);
  const engine = new InvocationEngine(deps, prompts, settings);
  const manualRounds = new ManualRoundService(deps, consultations, engine, settings);
  return { deps, settings, prompts, consultations, engine, manualRounds };
}
