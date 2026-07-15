import { Router } from 'express';
import { z } from 'zod';
import type { Services } from '@polylogue/application';
import { param } from './errors.ts';

const capability = z.enum(['text', 'images', 'streaming', 'usage', 'reasoning', 'system_role', 'tool_calling']);
const costTier = z.enum(['free', 'low', 'standard', 'premium']);

const familyInput = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  origin: z.enum(['overseas', 'domestic', 'other']).optional(),
  sortOrder: z.number().int().optional(),
});

const modelInput = z.object({
  label: z.string().min(1),
  familyId: z.string().min(1),
  providerModelId: z.string(),
  capabilities: z.array(capability).optional(),
  contextLimit: z.number().int().optional(),
  outputLimit: z.number().int().optional(),
  vision: z.boolean().optional(),
  streaming: z.boolean().optional(),
  reasoning: z.boolean().optional(),
  costTier: costTier.optional(),
  inputPricePerMToken: z.number().nullable().optional(),
  outputPricePerMToken: z.number().nullable().optional(),
  enabled: z.boolean().optional(),
});

/** Mounted at /api/families. */
export function createFamiliesRouter(services: Services): Router {
  const router = Router();
  router.get('/', (_req, res) => res.json(services.models.listFamilies()));
  router.post('/', (req, res) => res.status(201).json(services.models.createFamily(familyInput.parse(req.body))));
  router.put('/:id', (req, res) => res.json(services.models.updateFamily(param(req, 'id'), familyInput.partial().parse(req.body))));
  router.delete('/:id', (req, res) => {
    services.models.deleteFamily(param(req, 'id'));
    res.json({ ok: true });
  });
  return router;
}

/** Mounted at /api/models. */
export function createModelsRouter(services: Services): Router {
  const router = Router();
  router.get('/', (_req, res) => res.json(services.models.listModels()));
  router.post('/', (req, res) => res.status(201).json(services.models.createModel(modelInput.parse(req.body))));
  router.put('/:id', (req, res) => res.json(services.models.updateModel(param(req, 'id'), modelInput.partial().parse(req.body))));
  router.post('/:id/clone', (req, res) => res.status(201).json(services.models.cloneModel(param(req, 'id'))));
  router.delete('/:id', (req, res) => {
    services.models.deleteModel(param(req, 'id'));
    res.json({ ok: true });
  });
  return router;
}
