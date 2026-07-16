import { Router } from 'express';
import { z } from 'zod';
import type { Services } from '@polylogue/application';
import { asyncHandler } from './errors.ts';

const coordinatorPatch = z
  .object({
    coordinatorExpertId: z.string().nullable(),
    coordinatorModelId: z.string().nullable(),
    coordinatorChannelId: z.string().nullable(),
    firstRoundCallsAll: z.boolean(),
    minExperts: z.number().int().min(0),
    maxExperts: z.number().int().min(1),
    concurrencyLimit: z.number().int().min(1),
    perRoundBudgetUsd: z.number().nullable(),
    allowPremiumAuto: z.boolean(),
    allowDirectAnswer: z.boolean(),
    allowSpecializedRewrite: z.boolean(),
    requireVerbatimUserText: z.boolean(),
    showPlanBeforeExecute: z.boolean(),
    autoExecutePlan: z.boolean(),
    familyDiversity: z.boolean(),
  })
  .partial();

const analysisPatch = z
  .object({
    branchDigestModelId: z.string().nullable(),
    crossAnalysisModelId: z.string().nullable(),
    checkpointModelId: z.string().nullable(),
    handoffModelId: z.string().nullable(),
    reuseCoordinator: z.boolean(),
    perArtifactContextBudget: z.number().int().min(0),
    allowFullRawAccess: z.boolean(),
    idleCheckpointEnabled: z.boolean(),
    defaultArtifacts: z.array(z.string()),
  })
  .partial();

const generalPatch = z
  .object({
    dataDir: z.string(),
    maxConcurrency: z.number().int().min(1),
    defaultTimeoutMs: z.number().int().min(1000),
    autoSave: z.boolean(),
    idleCheckpointMs: z.number().int().min(0),
    defaultExpertSetId: z.string().nullable(),
    costCurrency: z.string(),
    allowAutoPremium: z.boolean(),
    manualFallbackEnabled: z.boolean(),
    contextRecentMessages: z.number().int().min(2),
    contextHistoryTokenBudget: z.number().int().min(256),
    contextIncludeBranchDigest: z.boolean(),
  })
  .partial();

/** Mounted at /api/config. Aggregate config read, settings writes, import/export. */
export function createSettingsRouter(services: Services): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json({
      settings: services.settings.getAll(),
      families: services.models.listFamilies(),
      models: services.models.listModels(),
      channels: services.channels.listWithStatus(),
      experts: services.experts.list(),
      expertSets: services.experts.listSets(),
      prompts: services.prompts.list(),
      adapters: ['fake', 'manual', 'claude_cli', 'codex_cli', 'openai_compatible', 'anthropic', 'gemini'],
    });
  });

  router.put('/coordinator', (req, res) => {
    res.json(services.settings.updateCoordinator(coordinatorPatch.parse(req.body)));
  });
  router.put('/analysis', (req, res) => {
    res.json(services.settings.updateAnalysis(analysisPatch.parse(req.body) as never));
  });
  router.put('/general', (req, res) => {
    res.json(services.settings.updateGeneral(generalPatch.parse(req.body)));
  });

  router.get('/export', (_req, res) => {
    res.json(services.configIo.export());
  });
  router.post(
    '/import',
    asyncHandler(async (req, res) => {
      services.configIo.import(req.body);
      res.json({ ok: true });
    }),
  );

  return router;
}
