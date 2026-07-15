import type { ErrorClass, InvocationStatus } from './enums.ts';

/**
 * Error classes for which the system MAY silently try the next channel in a
 * route chain (plan §4.2). These are all cases where we can be confident no
 * partial response was produced and no charge was likely incurred.
 */
const AUTO_FALLBACK_CLASSES: ReadonlySet<ErrorClass> = new Set<ErrorClass>([
  'cli_missing',
  'missing_api_key',
  'not_authenticated',
  'quota_exhausted',
  'model_unavailable',
  'config_error',
  'safe_retryable',
]);

/**
 * Error classes that must NOT auto-fallback. These are uncertain: a request may
 * have been sent, output may exist, or a charge may have occurred. The user
 * decides what to do next.
 */
const UNCERTAIN_CLASSES: ReadonlySet<ErrorClass> = new Set<ErrorClass>([
  'timeout',
  'connection_reset',
  'process_killed',
  'partial_output',
  'uncertain',
  'unknown',
]);

export function allowsAutoFallback(errorClass: ErrorClass): boolean {
  return AUTO_FALLBACK_CLASSES.has(errorClass);
}

export function isUncertain(errorClass: ErrorClass): boolean {
  return UNCERTAIN_CLASSES.has(errorClass);
}

/** Map an error class to the terminal invocation status it produces. */
export function statusForErrorClass(errorClass: ErrorClass): InvocationStatus {
  if (errorClass === 'capability_mismatch') return 'failed_retryable';
  return allowsAutoFallback(errorClass) ? 'failed_retryable' : 'failed_uncertain';
}

const TERMINAL_STATUSES: ReadonlySet<InvocationStatus> = new Set<InvocationStatus>([
  'completed',
  'failed_retryable',
  'failed_uncertain',
  'cancelled',
  'interrupted',
]);

export function isTerminal(status: InvocationStatus): boolean {
  return TERMINAL_STATUSES.has(status);
}

/** Statuses that mean "in flight" and should become `interrupted` on crash recovery. */
export function isInFlight(status: InvocationStatus): boolean {
  return status === 'queued' || status === 'running' || status === 'streaming';
}
