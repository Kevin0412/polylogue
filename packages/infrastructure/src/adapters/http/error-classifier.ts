import type { ErrorClass } from '@polylogue/domain';

/**
 * Map an HTTP error response to an ErrorClass. We are conservative: a definite
 * auth/quota/model error is safe to auto-fallback; ambiguous 5xx is treated as a
 * safe retry (no partial output was produced with an error status).
 */
export function classifyHttpStatus(status: number, bodyText: string): ErrorClass {
  const body = bodyText.toLowerCase();
  if (status === 401 || status === 403) return 'not_authenticated';
  if (status === 402) return 'quota_exhausted';
  if (status === 429) {
    return /quota|insufficient|billing|credit|balance/.test(body) ? 'quota_exhausted' : 'safe_retryable';
  }
  if (status === 404) {
    return /model/.test(body) ? 'model_unavailable' : 'config_error';
  }
  if (status === 400) {
    if (/model/.test(body) && /not found|does not exist|unavailable|unknown/.test(body)) return 'model_unavailable';
    return 'config_error';
  }
  if (status >= 500) return 'safe_retryable';
  return 'unknown';
}

/**
 * Map a thrown fetch/network error to an ErrorClass. Errors that mean "the
 * request never reached the server" are safe to auto-fallback; a reset mid-flight
 * is uncertain and must not silently switch channels (plan §4.2).
 */
export function classifyFetchError(err: unknown): ErrorClass {
  if (err instanceof Error && err.name === 'AbortError') return 'timeout';
  const code = extractCode(err);
  switch (code) {
    case 'ENOTFOUND':
    case 'ECONNREFUSED':
    case 'EAI_AGAIN':
    case 'ERR_INVALID_URL':
      return 'config_error';
    case 'ECONNRESET':
    case 'EPIPE':
      return 'connection_reset';
    case 'ETIMEDOUT':
    case 'UND_ERR_HEADERS_TIMEOUT':
    case 'UND_ERR_BODY_TIMEOUT':
      return 'timeout';
    default:
      return 'uncertain';
  }
}

function extractCode(err: unknown): string | null {
  if (err && typeof err === 'object') {
    const withCode = err as { code?: unknown; cause?: unknown };
    if (typeof withCode.code === 'string') return withCode.code;
    if (withCode.cause && typeof withCode.cause === 'object') {
      const cause = withCode.cause as { code?: unknown };
      if (typeof cause.code === 'string') return cause.code;
    }
  }
  return null;
}
