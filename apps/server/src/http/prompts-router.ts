import { Router } from 'express';
import { z } from 'zod';
import type { Services } from '@polylogue/application';
import type { PromptTemplateKey } from '@polylogue/domain';
import { param } from './errors.ts';

const versionInput = z.object({ content: z.string().min(1), notes: z.string().nullable().optional() });
const activeInput = z.object({ versionId: z.string().min(1) });

/** Mounted at /api/prompts. Advanced prompt-template editing with versioning. */
export function createPromptsRouter(services: Services): Router {
  const router = Router();
  router.get('/', (_req, res) => res.json(services.prompts.list()));

  router.post('/:templateId/versions', (req, res) => {
    const input = versionInput.parse(req.body);
    res.status(201).json(services.prompts.createVersion(param(req, 'templateId'), input.content, input.notes ?? null));
  });

  router.put('/:templateId/active', (req, res) => {
    const input = activeInput.parse(req.body);
    services.prompts.setActiveVersion(param(req, 'templateId'), input.versionId);
    res.json({ ok: true });
  });

  router.post('/:key/restore', (req, res) => {
    res.status(201).json(services.prompts.restoreDefault(param(req, 'key') as PromptTemplateKey));
  });

  return router;
}
