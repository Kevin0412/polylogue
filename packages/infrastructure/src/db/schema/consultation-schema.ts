/** Conversation, routing execution, stream recovery, and source-material tables. */
export const CONSULTATION_SCHEMA_SQL = `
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
`;
