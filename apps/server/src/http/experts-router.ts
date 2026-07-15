import { Router } from 'express';
import { z } from 'zod';
import type { Services } from '@polylogue/application';
import { asyncHandler, param } from './errors.ts';

const costTier = z.enum(['free', 'low', 'standard', 'premium']);

const routeInput = z.object({
  channelId: z.string().min(1),
  modelId: z.string().min(1),
  priority: z.number().int().optional(),
  costTier: costTier.optional(),
  allowAutoFallback: z.boolean().optional(),
  enabled: z.boolean().optional(),
});

const expertInput = z.object({
  label: z.string().min(1),
  familyId: z.string().min(1),
  description: z.string().optional(),
  initials: z.string().nullable().optional(),
  tags: z.array(z.string()).optional(),
  systemPrompt: z.string().nullable().optional(),
  systemPromptEnabled: z.boolean().optional(),
  routes: z.array(routeInput).optional(),
  defaultParticipation: z.boolean().optional(),
  premium: z.boolean().optional(),
  enabled: z.boolean().optional(),
});

const setInput = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  description: z.string().optional(),
  expertIds: z.array(z.string()).optional(),
});

/** Mounted at /api/experts. */
export function createExpertsRouter(services: Services): Router {
  const router = Router();
  router.get('/', (_req, res) => res.json(services.experts.list()));
  router.post('/', (req, res) => res.status(201).json(services.experts.create(expertInput.parse(req.body))));
  router.put('/:id', (req, res) => res.json(services.experts.update(param(req, 'id'), expertInput.partial().parse(req.body))));
  router.delete('/:id', (req, res) => {
    services.experts.delete(param(req, 'id'));
    res.json({ ok: true });
  });
  router.post(
    '/:id/test',
    asyncHandler(async (req, res) => {
      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt : undefined;
      res.json(await services.experts.test(param(req, 'id'), prompt));
    }),
  );
  return router;
}

/** Mounted at /api/expert-sets. */
export function createExpertSetsRouter(services: Services): Router {
  const router = Router();
  router.get('/', (_req, res) => res.json(services.experts.listSets()));
  router.post('/', (req, res) => res.status(201).json(services.experts.createSet(setInput.parse(req.body))));
  router.put('/:id', (req, res) => res.json(services.experts.updateSet(param(req, 'id'), setInput.partial().parse(req.body))));
  router.delete('/:id', (req, res) => {
    services.experts.deleteSet(param(req, 'id'));
    res.json({ ok: true });
  });
  return router;
}
