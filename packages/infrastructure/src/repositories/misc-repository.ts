import type { Attachment, CostType, UsageRecord } from '@polylogue/domain';
import type {
  AttachmentRepository,
  SettingsRepository,
  UsageRepository,
} from '@polylogue/application';
import type { Db } from '../db/connection.ts';
import { parseJson, stringifyJson } from '../db/mappers.ts';

interface AttachmentRow {
  id: string;
  consultation_id: string;
  kind: string;
  name: string;
  mime_type: string | null;
  content: string | null;
  byte_size: number | null;
  created_at: string;
}

function toAttachment(row: AttachmentRow): Attachment {
  return {
    id: row.id,
    consultationId: row.consultation_id,
    kind: row.kind as Attachment['kind'],
    name: row.name,
    mimeType: row.mime_type,
    content: row.content,
    byteSize: row.byte_size,
    createdAt: row.created_at,
  };
}

export class SqliteAttachmentRepository implements AttachmentRepository {
  constructor(private readonly db: Db) {}

  listByConsultation(consultationId: string): Attachment[] {
    return this.db
      .prepare('SELECT * FROM attachments WHERE consultation_id = ? ORDER BY created_at')
      .all(consultationId)
      .map((r) => toAttachment(r as AttachmentRow));
  }

  get(id: string): Attachment | null {
    const row = this.db.prepare('SELECT * FROM attachments WHERE id = ?').get(id);
    return row ? toAttachment(row as AttachmentRow) : null;
  }

  save(attachment: Attachment): void {
    this.db
      .prepare(
        `INSERT INTO attachments (id, consultation_id, kind, name, mime_type, content, byte_size, created_at)
         VALUES (@id, @consultationId, @kind, @name, @mimeType, @content, @byteSize, @createdAt)
         ON CONFLICT(id) DO UPDATE SET name = excluded.name, content = excluded.content`,
      )
      .run(attachment);
  }

  delete(id: string): void {
    this.db.prepare('DELETE FROM attachments WHERE id = ?').run(id);
  }
}

interface UsageRow {
  id: string;
  consultation_id: string | null;
  invocation_id: string | null;
  expert_id: string | null;
  model_id: string | null;
  channel_id: string | null;
  cost_type: string;
  input_tokens: number | null;
  output_tokens: number | null;
  total_tokens: number | null;
  estimated_cost: number | null;
  currency: string;
  created_at: string;
}

function toUsage(row: UsageRow): UsageRecord {
  return {
    id: row.id,
    consultationId: row.consultation_id,
    invocationId: row.invocation_id,
    expertId: row.expert_id,
    modelId: row.model_id,
    channelId: row.channel_id,
    costType: row.cost_type as CostType,
    inputTokens: row.input_tokens,
    outputTokens: row.output_tokens,
    totalTokens: row.total_tokens,
    estimatedCost: row.estimated_cost,
    currency: row.currency,
    createdAt: row.created_at,
  };
}

export class SqliteUsageRepository implements UsageRepository {
  constructor(private readonly db: Db) {}

  save(record: UsageRecord): void {
    this.db
      .prepare(
        `INSERT INTO usage_records (
           id, consultation_id, invocation_id, expert_id, model_id, channel_id,
           cost_type, input_tokens, output_tokens, total_tokens, estimated_cost, currency, created_at
         ) VALUES (
           @id, @consultationId, @invocationId, @expertId, @modelId, @channelId,
           @costType, @inputTokens, @outputTokens, @totalTokens, @estimatedCost, @currency, @createdAt
         )`,
      )
      .run(record);
  }

  listByConsultation(consultationId: string): UsageRecord[] {
    return this.db
      .prepare('SELECT * FROM usage_records WHERE consultation_id = ? ORDER BY created_at')
      .all(consultationId)
      .map((r) => toUsage(r as UsageRow));
  }

  listRecent(limit: number): UsageRecord[] {
    return this.db
      .prepare('SELECT * FROM usage_records ORDER BY created_at DESC LIMIT ?')
      .all(limit)
      .map((r) => toUsage(r as UsageRow));
  }
}

export class SqliteSettingsRepository implements SettingsRepository {
  constructor(private readonly db: Db) {}

  getRaw(key: string): unknown {
    const row = this.db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as
      | { value: string }
      | undefined;
    return row ? parseJson<unknown>(row.value, null) : undefined;
  }

  setRaw(key: string, value: unknown): void {
    this.db
      .prepare(
        `INSERT INTO app_settings (key, value, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      )
      .run(key, stringifyJson(value), new Date().toISOString());
  }

  all(): Record<string, unknown> {
    const rows = this.db.prepare('SELECT key, value FROM app_settings').all() as Array<{
      key: string;
      value: string;
    }>;
    const out: Record<string, unknown> = {};
    for (const row of rows) out[row.key] = parseJson<unknown>(row.value, null);
    return out;
  }
}
