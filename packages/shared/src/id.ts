import { randomUUID } from 'node:crypto';

/**
 * Generate a prefixed, sortable-ish identifier. The prefix keeps IDs readable
 * in logs and the database (e.g. `cons_2f9c...`). We deliberately keep IDs as
 * plain strings rather than branded types to avoid friction at the many
 * serialization boundaries (HTTP, MCP, SQLite).
 */
export function newId(prefix: string): string {
  return `${prefix}_${randomUUID()}`;
}

/** A bare UUID, used where an external system (e.g. Claude CLI) requires one. */
export function newUuid(): string {
  return randomUUID();
}
