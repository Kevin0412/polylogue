import { Router } from 'express';
import { z } from 'zod';
import type { Services } from '@polylogue/application';
import { asyncHandler, param } from './errors.ts';

const adapterType = z.enum(['fake', 'manual', 'claude_cli', 'codex_cli', 'openai_compatible', 'anthropic', 'gemini']);

const capabilities = z
  .object({
    text: z.boolean(),
    images: z.boolean(),
    streaming: z.boolean(),
    usage: z.boolean(),
    reasoning: z.boolean(),
    systemRole: z.boolean(),
    toolCalling: z.boolean(),
  })
  .partial();

const channelInput = z.object({
  label: z.string().min(1),
  adapterType,
  baseUrl: z.string().nullable().optional(),
  secretRef: z.string().nullable().optional(),
  cliBinary: z.string().nullable().optional(),
  cliArgs: z.array(z.string()).optional(),
  capabilities: capabilities.optional(),
  vendorMetadata: z.record(z.string(), z.unknown()).optional(),
  priority: z.number().int().optional(),
  enabled: z.boolean().optional(),
});

/** Mounted at /api/channels. */
export function createChannelsRouter(services: Services): Router {
  const router = Router();
  router.get('/', (_req, res) => res.json(services.channels.listWithStatus()));
  router.post('/', asyncHandler(async (req, res) => {
    const channel = services.channels.create(channelInput.parse(req.body));
    await services.channels.test(channel.id);
    res.status(201).json(services.channels.get(channel.id));
  }));
  router.put('/:id', asyncHandler(async (req, res) => {
    const channel = services.channels.update(param(req, 'id'), channelInput.partial().parse(req.body));
    await services.channels.test(channel.id);
    res.json(services.channels.get(channel.id));
  }));
  router.delete('/:id', (req, res) => {
    services.channels.delete(param(req, 'id'));
    res.json({ ok: true });
  });
  router.post(
    '/:id/test',
    asyncHandler(async (req, res) => {
      res.json(await services.channels.test(param(req, 'id')));
    }),
  );
  // Write-only key intake: the value is stored locally and never echoed back.
  router.put('/:id/secret', asyncHandler(async (req, res) => {
    const { value } = z.object({ value: z.string().min(1).max(4096) }).parse(req.body);
    res.json(await services.channels.setSecret(param(req, 'id'), value));
  }));
  router.delete('/:id/secret', asyncHandler(async (req, res) => {
    res.json(await services.channels.clearSecret(param(req, 'id')));
  }));
  return router;
}
