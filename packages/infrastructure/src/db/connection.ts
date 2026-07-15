import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import Database from 'better-sqlite3';

export type Db = Database.Database;

/**
 * Open (and if needed create) the SQLite database. WAL mode + NORMAL sync gives
 * good durability for a local-first app while keeping writes fast. Foreign keys
 * are enforced so parent/child cascades actually fire.
 */
export function openDatabase(filePath: string): Db {
  if (filePath !== ':memory:') {
    mkdirSync(dirname(filePath), { recursive: true });
  }
  const db = new Database(filePath);
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  return db;
}

/** An in-memory database for tests. */
export function openMemoryDatabase(): Db {
  return openDatabase(':memory:');
}
