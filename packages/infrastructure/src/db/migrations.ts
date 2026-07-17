import type { Db } from './connection.ts';
import { CONFIG_SCHEMA_SQL } from './schema/config-schema.ts';
import { CONSULTATION_SCHEMA_SQL } from './schema/consultation-schema.ts';
import { ANALYSIS_SCHEMA_SQL } from './schema/analysis-schema.ts';

interface Migration {
  id: string;
  up: string;
}

/**
 * Migrations are applied in order and tracked in `_migrations`. Schema parts are
 * split by subsystem for reviewability, but remain one initial atomic migration.
 * Cross-subsystem provider/config references intentionally stay soft TEXT fields
 * so historical invocations survive config changes.
 */
const MIGRATIONS: Migration[] = [{
  id: '0001_init',
  up: [CONFIG_SCHEMA_SQL, CONSULTATION_SCHEMA_SQL, ANALYSIS_SCHEMA_SQL].join('\n'),
}, {
  id: '0002_model_reasoning',
  up: `ALTER TABLE model_profiles ADD COLUMN reasoning_effort TEXT;
ALTER TABLE model_profiles ADD COLUMN extra_params TEXT NOT NULL DEFAULT '{}';`,
}, {
  id: '0003_chunk_kind',
  up: `ALTER TABLE invocation_chunks ADD COLUMN kind TEXT NOT NULL DEFAULT 'text';`,
}];

export function runMigrations(db: Db): string[] {
  db.exec(`CREATE TABLE IF NOT EXISTS _migrations (
    id TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL
  );`);
  const applied = new Set<string>(
    db.prepare('SELECT id FROM _migrations').all().map((row) => (row as { id: string }).id),
  );
  const ran: string[] = [];
  const insert = db.prepare('INSERT INTO _migrations (id, applied_at) VALUES (?, ?)');
  for (const migration of MIGRATIONS) {
    if (applied.has(migration.id)) continue;
    db.transaction(() => {
      db.exec(migration.up);
      insert.run(migration.id, new Date().toISOString());
    })();
    ran.push(migration.id);
  }
  return ran;
}
