import type { Message, MessageRole } from '@polylogue/domain';
import type { MessageRepository } from '@polylogue/application';
import type { Db } from '../db/connection.ts';
import { parseJson, stringifyJson } from '../db/mappers.ts';

interface MessageRow {
  id: string;
  consultation_id: string;
  branch_id: string | null;
  round_id: string | null;
  role: string;
  content: string;
  author_expert_id: string | null;
  metadata: string;
  created_at: string;
}

function toMessage(row: MessageRow): Message {
  return {
    id: row.id,
    consultationId: row.consultation_id,
    branchId: row.branch_id,
    roundId: row.round_id,
    role: row.role as MessageRole,
    content: row.content,
    authorExpertId: row.author_expert_id,
    metadata: parseJson<Record<string, unknown>>(row.metadata, {}),
    createdAt: row.created_at,
  };
}

export class SqliteMessageRepository implements MessageRepository {
  constructor(private readonly db: Db) {}

  /** Sidebar orders by updated_at; every appended message counts as activity. */
  private touchConsultation(consultationId: string, at: string): void {
    this.db
      .prepare(
        `UPDATE consultations
         SET updated_at = CASE WHEN updated_at < @at THEN @at ELSE updated_at END
         WHERE id = @id`,
      )
      .run({ id: consultationId, at });
  }

  get(id: string): Message | null {
    const row = this.db.prepare('SELECT * FROM messages WHERE id = ?').get(id);
    return row ? toMessage(row as MessageRow) : null;
  }

  listByBranch(branchId: string): Message[] {
    return this.db
      .prepare('SELECT * FROM messages WHERE branch_id = ? ORDER BY created_at, rowid')
      .all(branchId)
      .map((r) => toMessage(r as MessageRow));
  }

  listByConsultation(consultationId: string): Message[] {
    return this.db
      .prepare('SELECT * FROM messages WHERE consultation_id = ? ORDER BY created_at, rowid')
      .all(consultationId)
      .map((r) => toMessage(r as MessageRow));
  }

  listByRound(roundId: string): Message[] {
    return this.db
      .prepare('SELECT * FROM messages WHERE round_id = ? ORDER BY created_at, rowid')
      .all(roundId)
      .map((r) => toMessage(r as MessageRow));
  }

  save(message: Message): void {
    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO messages (id, consultation_id, branch_id, round_id, role, content, author_expert_id, metadata, created_at)
           VALUES (@id, @consultationId, @branchId, @roundId, @role, @content, @authorExpertId, @metadata, @createdAt)
           ON CONFLICT(id) DO UPDATE SET content = excluded.content, metadata = excluded.metadata`,
        )
        .run({
          id: message.id,
          consultationId: message.consultationId,
          branchId: message.branchId,
          roundId: message.roundId,
          role: message.role,
          content: message.content,
          authorExpertId: message.authorExpertId,
          metadata: stringifyJson(message.metadata),
          createdAt: message.createdAt,
        });
      this.touchConsultation(message.consultationId, message.createdAt);
    });
    tx();
  }
}
