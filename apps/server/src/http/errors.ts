import type { NextFunction, Request, Response } from 'express';
import { isAppError, toErrorMessage } from '@polylogue/shared';

/** Wrap an async handler so rejected promises reach the error middleware. */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    fn(req, res, next).catch(next);
  };
}

/** Translate application errors into HTTP responses. Never leaks secrets. */
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (isAppError(err)) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details ?? null } });
    return;
  }
  // ZodError-shaped
  if (err && typeof err === 'object' && 'issues' in err) {
    res.status(400).json({ error: { code: 'validation', message: 'Invalid request', details: (err as { issues: unknown }).issues } });
    return;
  }
  res.status(500).json({ error: { code: 'internal', message: toErrorMessage(err) } });
}

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({ error: { code: 'not_found', message: 'Route not found' } });
}

/** Read a route param as a string (Express 5 types params loosely). */
export function param(req: Request, key: string): string {
  const value = (req.params as Record<string, string | string[] | undefined>)[key];
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}
