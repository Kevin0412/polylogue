import type { Db } from './connection.ts';

interface Migration {
  id: string;
  up: string;
}

/**
 * Migrations are applied in order and tracked in `_migrations`. Everything uses
 * `IF NOT EXISTS`, so running the migrator repeatedly is safe (plan §18). Enum-like
 * columns are TEXT; booleans are INTEGER 0/1; structured fields are JSON TEXT.
 * Cross-subsystem references (model_id/channel_id/expert_id on invocations, etc.)
 * are soft TEXT so config entities keep an independent lifecycle from history.
 */
const MIGRATIONS: Migration[] = [
  {
    id: '0001_init',
    up: `
    CREATE TABLE IF NOT EXISTS model_families (
      id TEXT PRIMARY KEY,
      key TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL,
      origin TEXT NOT NULL DEFAULT 'other',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS model_profiles (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      family_id TEXT NOT NULL,
      provider_model_id TEXT NOT NULL,
      capabilities TEXT NOT NULL DEFAULT '[]',
      context_limit INTEGER NOT NULL DEFAULT 0,
      output_limit INTEGER NOT NULL DEFAULT 0,
      vision INTEGER NOT NULL DEFAULT 0,
      streaming INTEGER NOT NULL DEFAULT 0,
      reasoning INTEGER NOT NULL DEFAULT 0,
      cost_tier TEXT NOT NULL DEFAULT 'standard',
      input_price REAL,
      output_price REAL,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_model_profiles_family ON model_profiles(family_id);

    CREATE TABLE IF NOT EXISTS channel_instances (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      adapter_type TEXT NOT NULL,
      base_url TEXT,
      secret_ref TEXT,
      cli_binary TEXT,
      cli_args TEXT NOT NULL DEFAULT '[]',
      enabled INTEGER NOT NULL DEFAULT 1,
      priority INTEGER NOT NULL DEFAULT 0,
      capabilities TEXT NOT NULL DEFAULT '{}',
      vendor_metadata TEXT NOT NULL DEFAULT '{}',
      readiness TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS expert_profiles (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      family_id TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      initials TEXT,
      enabled INTEGER NOT NULL DEFAULT 1,
      tags TEXT NOT NULL DEFAULT '[]',
      system_prompt TEXT,
      system_prompt_enabled INTEGER NOT NULL DEFAULT 0,
      default_participation INTEGER NOT NULL DEFAULT 1,
      premium INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS expert_routes (
      id TEXT PRIMARY KEY,
      expert_id TEXT NOT NULL REFERENCES expert_profiles(id) ON DELETE CASCADE,
      channel_id TEXT NOT NULL,
      model_id TEXT NOT NULL,
      priority INTEGER NOT NULL DEFAULT 0,
      cost_tier TEXT NOT NULL DEFAULT 'standard',
      allow_auto_fallback INTEGER NOT NULL DEFAULT 1,
      enabled INTEGER NOT NULL DEFAULT 1
    );
    CREATE INDEX IF NOT EXISTS idx_expert_routes_expert ON expert_routes(expert_id);

    CREATE TABLE IF NOT EXISTS expert_sets (
      id TEXT PRIMARY KEY,
      key TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      expert_ids TEXT NOT NULL DEFAULT '[]',
      builtin INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS consultations (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      interaction_mode TEXT NOT NULL,
      origin_prompt TEXT NOT NULL DEFAULT '',
      shared_material TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      premium_enabled INTEGER NOT NULL DEFAULT 0,
      per_round_budget_usd REAL,
      per_consultation_budget_usd REAL,
      coordinator_overrides TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      archived_at TEXT
    );

    CREATE TABLE IF NOT EXISTS consultation_experts (
      consultation_id TEXT NOT NULL REFERENCES consultations(id) ON DELETE CASCADE,
      expert_id TEXT NOT NULL,
      pinned INTEGER NOT NULL DEFAULT 0,
      added_at TEXT NOT NULL,
      PRIMARY KEY (consultation_id, expert_id)
    );

    CREATE TABLE IF NOT EXISTS rounds (
      id TEXT PRIMARY KEY,
      consultation_id TEXT NOT NULL REFERENCES consultations(id) ON DELETE CASCADE,
      idx INTEGER NOT NULL,
      mode TEXT NOT NULL,
      human_message_id TEXT,
      dispatch_plan_id TEXT,
      coordinator_message_id TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_rounds_consultation ON rounds(consultation_id, idx);

    CREATE TABLE IF NOT EXISTS branches (
      id TEXT PRIMARY KEY,
      consultation_id TEXT NOT NULL REFERENCES consultations(id) ON DELETE CASCADE,
      expert_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE (consultation_id, expert_id)
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      consultation_id TEXT NOT NULL REFERENCES consultations(id) ON DELETE CASCADE,
      branch_id TEXT,
      round_id TEXT,
      role TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      author_expert_id TEXT,
      metadata TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_messages_branch ON messages(branch_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_messages_consultation ON messages(consultation_id, created_at);

    CREATE TABLE IF NOT EXISTS dispatches (
      id TEXT PRIMARY KEY,
      consultation_id TEXT NOT NULL REFERENCES consultations(id) ON DELETE CASCADE,
      round_id TEXT NOT NULL,
      branch_id TEXT NOT NULL,
      expert_id TEXT NOT NULL,
      original_user_message TEXT NOT NULL DEFAULT '',
      final_expert_prompt TEXT NOT NULL DEFAULT '',
      strategy TEXT NOT NULL,
      generated_by TEXT NOT NULL,
      prompt_template_version_id TEXT,
      purpose TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_dispatches_round ON dispatches(round_id);
    CREATE INDEX IF NOT EXISTS idx_dispatches_consultation ON dispatches(consultation_id);

    CREATE TABLE IF NOT EXISTS invocations (
      id TEXT PRIMARY KEY,
      dispatch_id TEXT NOT NULL REFERENCES dispatches(id) ON DELETE CASCADE,
      consultation_id TEXT NOT NULL,
      expert_id TEXT NOT NULL,
      model_id TEXT,
      channel_id TEXT,
      attempt INTEGER NOT NULL DEFAULT 1,
      actual_prompt TEXT NOT NULL DEFAULT '',
      request_metadata TEXT NOT NULL DEFAULT '{}',
      provider_session_id TEXT,
      status TEXT NOT NULL,
      raw_response TEXT,
      parsed_response TEXT,
      partial_output TEXT,
      usage TEXT,
      estimated_cost REAL,
      cost_type TEXT NOT NULL DEFAULT 'unknown',
      raw_error TEXT,
      error_class TEXT NOT NULL DEFAULT 'none',
      started_at TEXT,
      completed_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_invocations_dispatch ON invocations(dispatch_id);
    CREATE INDEX IF NOT EXISTS idx_invocations_status ON invocations(status);

    CREATE TABLE IF NOT EXISTS invocation_chunks (
      id TEXT PRIMARY KEY,
      invocation_id TEXT NOT NULL REFERENCES invocations(id) ON DELETE CASCADE,
      seq INTEGER NOT NULL,
      delta TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_chunks_invocation ON invocation_chunks(invocation_id, seq);

    CREATE TABLE IF NOT EXISTS channel_session_states (
      id TEXT PRIMARY KEY,
      consultation_id TEXT NOT NULL REFERENCES consultations(id) ON DELETE CASCADE,
      branch_id TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      provider_session_id TEXT,
      updated_at TEXT NOT NULL,
      UNIQUE (branch_id, channel_id)
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      consultation_id TEXT NOT NULL REFERENCES consultations(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      name TEXT NOT NULL,
      mime_type TEXT,
      content TEXT,
      byte_size INTEGER,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS prompt_templates (
      id TEXT PRIMARY KEY,
      key TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      active_version_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS prompt_template_versions (
      id TEXT PRIMARY KEY,
      template_id TEXT NOT NULL REFERENCES prompt_templates(id) ON DELETE CASCADE,
      version INTEGER NOT NULL,
      content TEXT NOT NULL,
      notes TEXT,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      UNIQUE (template_id, version)
    );

    CREATE TABLE IF NOT EXISTS consultation_memories (
      id TEXT PRIMARY KEY,
      consultation_id TEXT NOT NULL REFERENCES consultations(id) ON DELETE CASCADE,
      version INTEGER NOT NULL,
      data TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      UNIQUE (consultation_id, version)
    );

    CREATE TABLE IF NOT EXISTS analysis_artifacts (
      id TEXT PRIMARY KEY,
      consultation_id TEXT NOT NULL REFERENCES consultations(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      round_id TEXT,
      branch_id TEXT,
      title TEXT,
      structured_result TEXT,
      raw_result TEXT NOT NULL DEFAULT '',
      generator_model_id TEXT,
      generator_channel_id TEXT,
      prompt_template_version_id TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_artifacts_consultation ON analysis_artifacts(consultation_id, created_at);

    CREATE TABLE IF NOT EXISTS artifact_sources (
      id TEXT PRIMARY KEY,
      artifact_id TEXT NOT NULL REFERENCES analysis_artifacts(id) ON DELETE CASCADE,
      source_type TEXT NOT NULL,
      source_id TEXT NOT NULL,
      branch_position INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_artifact_sources_artifact ON artifact_sources(artifact_id);

    CREATE TABLE IF NOT EXISTS checkpoints (
      id TEXT PRIMARY KEY,
      consultation_id TEXT NOT NULL REFERENCES consultations(id) ON DELETE CASCADE,
      idx INTEGER NOT NULL,
      data TEXT NOT NULL DEFAULT '{}',
      branch_positions TEXT NOT NULL DEFAULT '{}',
      candidate INTEGER NOT NULL DEFAULT 0,
      accepted INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_checkpoints_consultation ON checkpoints(consultation_id, idx);

    CREATE TABLE IF NOT EXISTS usage_records (
      id TEXT PRIMARY KEY,
      consultation_id TEXT,
      invocation_id TEXT,
      expert_id TEXT,
      model_id TEXT,
      channel_id TEXT,
      cost_type TEXT NOT NULL DEFAULT 'unknown',
      input_tokens INTEGER,
      output_tokens INTEGER,
      total_tokens INTEGER,
      estimated_cost REAL,
      currency TEXT NOT NULL DEFAULT 'USD',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_usage_consultation ON usage_records(consultation_id);

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    `,
  },
];

export function runMigrations(db: Db): string[] {
  db.exec(`CREATE TABLE IF NOT EXISTS _migrations (
    id TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL
  );`);
  const applied = new Set<string>(
    db.prepare('SELECT id FROM _migrations').all().map((r) => (r as { id: string }).id),
  );
  const ran: string[] = [];
  const insert = db.prepare('INSERT INTO _migrations (id, applied_at) VALUES (?, ?)');
  for (const migration of MIGRATIONS) {
    if (applied.has(migration.id)) continue;
    const tx = db.transaction(() => {
      db.exec(migration.up);
      insert.run(migration.id, new Date().toISOString());
    });
    tx();
    ran.push(migration.id);
  }
  return ran;
}
