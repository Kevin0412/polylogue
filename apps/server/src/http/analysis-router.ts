import { Router } from 'express';
import { z } from 'zod';
import type { ArtifactType } from '@polylogue/domain';
import type { Services } from '@polylogue/application';
import { asyncHandler, param } from './errors.ts';

const artifactTypes = z.array(z.string()).optional();

/** Mounted at /api/consultations. Analysis artifacts, checkpoints, and handoff. */
export function createAnalysisRouter(services: Services): Router {
  const router = Router();

  router.get('/:id/artifacts', (req, res) => {
    res.json(services.deps.repos.analysis.listByConsultation(param(req, 'id')));
  });

  router.post(
    '/:id/artifacts',
    asyncHandler(async (req, res) => {
      const types = artifactTypes.parse(req.body?.types) as ArtifactType[] | undefined;
      res.status(201).json(await services.analysis.generate(param(req, 'id'), types));
    }),
  );

  router.get(
    '/:id/comparison',
    asyncHandler(async (req, res) => {
      const id = param(req, 'id');
      const existing = services.analysis.getComparison(id);
      if (existing) {
        res.json(existing);
        return;
      }
      const [comparison] = await services.analysis.generateComparison(id);
      res.status(201).json(comparison);
    }),
  );

  router.get('/:id/checkpoints', (req, res) => {
    res.json(services.deps.repos.checkpoints.listByConsultation(param(req, 'id')));
  });

  router.post(
    '/:id/checkpoints',
    asyncHandler(async (req, res) => {
      res.status(201).json(await services.analysis.createCheckpoint(param(req, 'id')));
    }),
  );

  router.get(
    '/:id/handoff',
    asyncHandler(async (req, res) => {
      const id = param(req, 'id');
      const existing = services.analysis.getHandoff(id);
      res.json(existing ?? (await services.analysis.generateHandoff(id)));
    }),
  );

  return router;
}
