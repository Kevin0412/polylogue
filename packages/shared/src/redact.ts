/**
 * Secret hygiene. Real API keys must never reach logs or config exports. We mask
 * on two fronts: (1) known-sensitive object keys, (2) values that look like keys.
 */

const SENSITIVE_KEY_PATTERN = /(api[-_]?key|secret|token|authorization|password|bearer)/i;
const SECRET_VALUE_PATTERN = /\b(sk-[A-Za-z0-9]{8,}|tp-[A-Za-z0-9]{8,}|AIza[A-Za-z0-9_-]{10,})\b/g;

/** Mask a raw secret, keeping only a short prefix/suffix for identification. */
export function maskSecret(value: string | undefined | null): string {
  if (!value) return '';
  const trimmed = value.trim();
  if (trimmed.length <= 8) return '••••';
  return `${trimmed.slice(0, 4)}…${trimmed.slice(-3)}`;
}

/** Redact secret-looking substrings from an arbitrary string (e.g. a log line). */
export function redactString(text: string): string {
  return text.replace(SECRET_VALUE_PATTERN, (m) => maskSecret(m));
}

/** Deep-redact an object for logging/serialization. Never mutates the input. */
export function redactDeep<T>(value: T): T {
  return redactInner(value, 0) as T;
}

function redactInner(value: unknown, depth: number): unknown {
  if (depth > 8) return '[deep]';
  if (typeof value === 'string') return redactString(value);
  if (Array.isArray(value)) return value.map((v) => redactInner(v, depth + 1));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = typeof v === 'string' ? maskSecret(v) : '[redacted]';
      } else {
        out[k] = redactInner(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}
