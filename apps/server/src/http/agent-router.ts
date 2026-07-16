import { Router } from 'express';
import { z } from 'zod';
import type { Services } from '@polylogue/application';
import { asyncHandler, param } from './errors.ts';

const agentRoundInput = z.object({ message: z.string().min(1) });

/** Mounted at /api/consultations. Agent (coordinator) mode round + re-synthesis. */
export function createAgentRouter(services: Services): Router {
  const router = Router();

  router.post(
    '/:id/rounds/agent',
    asyncHandler(async (req, res) => {
      const { message } = agentRoundInput.parse(req.body);
      const result = await services.coordinator.runAgentRound(param(req, 'id'), message);
      res.status(201).json(result);
    }),
  );

  router.post(
    '/:id/rounds/:roundId/resynthesize',
    asyncHandler(async (req, res) => {
      const message = await services.coordinator.resynthesize(param(req, 'roundId'));
      res.json(message);
    }),
  );

  router.post(
    '/:id/rounds/:roundId/execute',
    asyncHandler(async (req, res) => {
      const result = await services.coordinator.executePlannedRound(param(req, 'id'), param(req, 'roundId'));
      res.json(result);
    }),
  );

  return router;
}
