/** Configuration/catalog tables. Structured capability fields are JSON TEXT. */
export const CONFIG_SCHEMA_SQL = `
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
`;
