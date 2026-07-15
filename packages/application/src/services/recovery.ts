import type { Clock } from '@polylogue/shared';
import type { Repositories } from '../ports/repositories.ts';

/**
 * Crash recovery (plan §18). On startup, any invocation still marked in-flight
 * (queued/running/streaming) from a previous process is marked `interrupted`. We
 * must NOT auto-resend it — it may already have produced output or incurred a
 * charge. The user decides whether to retry.
 */
export function recoverInterrupted(repos: Repositories, clock: Clock): number {
  const inFlight = repos.invocations.findInFlight();
  for (const invocation of inFlight) {
    repos.invocations.save({
      ...invocation,
      status: 'interrupted',
      errorClass: 'uncertain',
      completedAt: clock.now(),
      rawError: invocation.rawError ?? 'interrupted by server restart',
    });
  }
  return inFlight.length;
}
