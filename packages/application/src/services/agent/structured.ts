import type { z } from 'zod';

export type ParseOutcome<T> = { ok: true; value: T } | { ok: false; error: string };

/** Extract the most likely JSON object from model text (strips fences/prose). */
export function extractJson(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1]! : text;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start >= 0 && end > start) return body.slice(start, end + 1);
  return body.trim();
}

function tryParse<S extends z.ZodTypeAny>(schema: S, raw: string): ParseOutcome<z.infer<S>> {
  try {
    const json = JSON.parse(extractJson(raw));
    const result = schema.safeParse(json);
    if (result.success) return { ok: true, value: result.data };
    return { ok: false, error: result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Parse structured model output, and if it fails, attempt exactly one repair pass
 * (format-only). Never blindly proceeds on failure — the caller decides (plan §9.3).
 */
export async function parseStructured<S extends z.ZodTypeAny>(
  schema: S,
  raw: string,
  schemaHint: string,
  repair: (raw: string, schemaHint: string) => Promise<string>,
): Promise<ParseOutcome<z.infer<S>>> {
  const first = tryParse(schema, raw);
  if (first.ok) return first;
  let repaired: string;
  try {
    repaired = await repair(raw, schemaHint);
  } catch (err) {
    return { ok: false, error: `repair failed: ${err instanceof Error ? err.message : String(err)}` };
  }
  return tryParse(schema, repaired);
}
