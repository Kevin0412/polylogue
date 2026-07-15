import { Router } from 'express';
import type { Emitter } from '@polylogue/shared';
import type { DomainEvent } from '@polylogue/application';

/**
 * Server-Sent Events stream of domain progress events. An optional
 * `?consultationId=` narrows the stream to one consultation.
 */
export function createEventsRouter(events: Emitter<DomainEvent>): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const filter = typeof req.query.consultationId === 'string' ? req.query.consultationId : null;
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write(': connected\n\n');

    const subscription = events.subscribe((event) => {
      if (filter && 'consultationId' in event && event.consultationId !== filter) return;
      res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
    });
    const ping = setInterval(() => res.write(': ping\n\n'), 15000);

    req.on('close', () => {
      clearInterval(ping);
      subscription.unsubscribe();
    });
  });

  return router;
}
