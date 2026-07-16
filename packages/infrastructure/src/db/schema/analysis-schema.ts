/** Versioned prompts, agent memory, traceable analysis, checkpoints, and usage. */
export const ANALYSIS_SCHEMA_SQL = `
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
`;
