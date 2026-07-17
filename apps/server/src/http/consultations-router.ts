import { Router } from 'express';
import { z } from 'zod';
import { ValidationError } from '@polylogue/shared';
import type { Services } from '@polylogue/application';
import { asyncHandler, param } from './errors.ts';

const strategy = z.enum(['verbatim_broadcast', 'wrapped_broadcast', 'specialized', 'single', 'no_call']);

const createInput = z.object({
  title: z.string(),
  interactionMode: z.enum(['manual', 'agent']).default('manual'),
  originPrompt: z.string().optional(),
  sharedMaterial: z.string().optional(),
  expertIds: z.array(z.string()).optional(),
  expertSet: z.string().optional(),
  premiumEnabled: z.boolean().optional(),
  perRoundBudgetUsd: z.number().nullable().optional(),
  perConsultationBudgetUsd: z.number().nullable().optional(),
});

const manualRoundInput = z.object({
  dispatches: z.array(z.object({ expertId: z.string(), prompt: z.string(), purpose: z.string().nullable().optional() })).min(1),
  strategy: strategy.optional(),
  note: z.string().nullable().optional(),
  stream: z.boolean().optional(),
});

const broadcastInput = z.object({
  prompt: z.string(),
  expertIds: z.array(z.string()).optional(),
  expertSet: z.string().optional(),
  strategy: strategy.optional(),
  note: z.string().nullable().optional(),
  stream: z.boolean().optional(),
});

const askInput = z.object({ prompt: z.string(), stream: z.boolean().optional() });
const attachmentInput = z.object({
  kind: z.enum(['text', 'image', 'file']),
  name: z.string().min(1),
  mimeType: z.string().nullable().optional(),
  content: z.string().nullable().optional(),
  byteSize: z.number().int().nonnegative().nullable().optional(),
});

function resolveTargets(services: Services, consultationId: string, expertIds?: string[], expertSet?: string): string[] {
  if (expertIds && expertIds.length > 0) return expertIds;
  if (expertSet) return services.experts.resolveSet(expertSet);
  const members = services.consultations.listExpertIds(consultationId);
  if (members.length === 0) throw new ValidationError('No target experts (consultation has no experts, and none were specified)');
  return members;
}

/** Mounted at /api/consultations. */
export function createConsultationsRouter(services: Services): Router {
  const router = Router();

  router.get('/', (req, res) => {
    res.json(services.consultations.list(req.query.includeArchived === 'true'));
  });

  router.post('/', (req, res) => {
    const input = createInput.parse(req.body);
    const expertIds = input.expertIds ?? (input.expertSet ? services.experts.resolveSet(input.expertSet) : []);
    res.status(201).json(services.consultations.create({ ...input, expertIds }));
  });

  router.get('/:id', (req, res) => res.json(services.read.getDetail(param(req, 'id'))));

  router.get('/:id/attachments', (req, res) => res.json(services.attachments.list(param(req, 'id'))));
  router.post('/:id/attachments', (req, res) => {
    res.status(201).json(services.attachments.create(param(req, 'id'), attachmentInput.parse(req.body)));
  });
  router.delete('/:id/attachments/:attachmentId', (req, res) => {
    services.attachments.delete(param(req, 'id'), param(req, 'attachmentId'));
    res.json({ ok: true });
  });

  router.patch('/:id', (req, res) => {
    const patch = z.object({ title: z.string().optional() }).parse(req.body);
    res.json(services.consultations.update(param(req, 'id'), patch));
  });
  router.post('/:id/generate-title', asyncHandler(async (req, res) => {
    res.json(await services.consultations.generateTitle(param(req, 'id')));
  }));
  router.post('/:id/archive', (req, res) => res.json(services.consultations.archive(param(req, 'id'))));

  router.post('/:id/experts', (req, res) => {
    const { expertIds } = z.object({ expertIds: z.array(z.string()).min(1) }).parse(req.body);
    services.consultations.addExperts(param(req, 'id'), expertIds);
    res.json({ ok: true });
  });

  router.post(
    '/:id/rounds/manual',
    asyncHandler(async (req, res) => {
      const input = manualRoundInput.parse(req.body);
      const result = await services.manualRounds.broadcast(param(req, 'id'), input);
      res.status(201).json(result);
    }),
  );

  router.post(
    '/:id/broadcast',
    asyncHandler(async (req, res) => {
      const input = broadcastInput.parse(req.body);
      const targets = resolveTargets(services, param(req, 'id'), input.expertIds, input.expertSet);
      const result = await services.manualRounds.broadcast(param(req, 'id'), {
        dispatches: targets.map((expertId) => ({ expertId, prompt: input.prompt })),
        strategy: input.strategy ?? (targets.length === 1 ? 'single' : 'verbatim_broadcast'),
        note: input.note ?? null,
        stream: input.stream,
      });
      res.status(201).json(result);
    }),
  );

  router.post(
    '/:id/experts/:expertId/ask',
    asyncHandler(async (req, res) => {
      const input = askInput.parse(req.body);
      const result = await services.manualRounds.askExpert(param(req, 'id'), param(req, 'expertId'), input.prompt, input.stream);
      res.status(201).json(result);
    }),
  );

  return router;
}

/** Mounted at /api/dispatches. */
export function createDispatchesRouter(services: Services): Router {
  const router = Router();
  router.post('/:id/manual-reply', (req, res) => {
    const { text } = z.object({ text: z.string() }).parse(req.body);
    res.json(services.invocationActions.submitManualReply(param(req, 'id'), text));
  });
  router.post('/:id/to-manual', (req, res) => res.json(services.invocationActions.forceManual(param(req, 'id'))));
  return router;
}

/** Mounted at /api/invocations. */
export function createInvocationsRouter(services: Services): Router {
  const router = Router();
  router.post('/:id/retry', asyncHandler(async (req, res) => res.json(await services.invocationActions.retry(param(req, 'id')))));
  router.post('/:id/fallback', asyncHandler(async (req, res) => res.json(await services.invocationActions.fallback(param(req, 'id')))));
  router.post('/:id/cancel', (req, res) => res.json(services.invocationActions.cancel(param(req, 'id'))));
  return router;
}
