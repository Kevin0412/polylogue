import { existsSync } from 'node:fs';
import express, { type Express } from 'express';
import type { Runtime } from '@polylogue/infrastructure';
import { errorHandler, notFoundHandler } from './http/errors.ts';
import { createSettingsRouter } from './http/settings-router.ts';
import { createFamiliesRouter, createModelsRouter } from './http/catalog-router.ts';
import { createChannelsRouter } from './http/channels-router.ts';
import { createExpertsRouter, createExpertSetsRouter } from './http/experts-router.ts';
import { createPromptsRouter } from './http/prompts-router.ts';
import {
  createConsultationsRouter,
  createDispatchesRouter,
  createInvocationsRouter,
} from './http/consultations-router.ts';
import { createAgentRouter } from './http/agent-router.ts';
import { createAnalysisRouter } from './http/analysis-router.ts';
import { createEventsRouter } from './http/sse.ts';

export interface AppOptions {
  webDir?: string | null;
}

/** Build the Express app. HTTP routers only call application services (§17). */
export function createApp(runtime: Runtime, options: AppOptions = {}): Express {
  const { services, events } = runtime;
  const app = express();
  app.use(express.json({ limit: '64mb' }));

  app.get('/api/health', (_req, res) => res.json({ ok: true, ts: new Date().toISOString() }));

  app.use('/api/config', createSettingsRouter(services));
  app.use('/api/families', createFamiliesRouter(services));
  app.use('/api/models', createModelsRouter(services));
  app.use('/api/channels', createChannelsRouter(services));
  app.use('/api/experts', createExpertsRouter(services));
  app.use('/api/expert-sets', createExpertSetsRouter(services));
  app.use('/api/prompts', createPromptsRouter(services));
  app.use('/api/consultations', createConsultationsRouter(services));
  app.use('/api/consultations', createAgentRouter(services));
  app.use('/api/consultations', createAnalysisRouter(services));
  app.use('/api/dispatches', createDispatchesRouter(services));
  app.use('/api/invocations', createInvocationsRouter(services));
  app.use('/api/events', createEventsRouter(events));

  app.use('/api', notFoundHandler);

  // Static frontend (production build), with SPA fallback for client routing.
  const webDir = options.webDir ?? null;
  if (webDir && existsSync(webDir)) {
    // Hashed assets are immutable; index.html must revalidate so open tabs
    // (and the web build guard) can pick up new builds after a rebuild.
    app.use(
      express.static(webDir, {
        setHeaders: (res, path) => {
          res.setHeader('Cache-Control', path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
        },
      }),
    );
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api')) {
        res.setHeader('Cache-Control', 'no-cache');
        // root form: dotfile screening applies to the relative part only, so the
        // app still serves from installs living under dot-directories.
        res.sendFile('index.html', { root: webDir });
      } else {
        next();
      }
    });
  }

  app.use(errorHandler);
  return app;
}
