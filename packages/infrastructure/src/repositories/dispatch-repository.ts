import type { Dispatch, DispatchGeneratedBy, DispatchStatus, DispatchStrategy } from '@polylogue/domain';
import type { DispatchRepository } from '@polylogue/application';
import type { Db } from '../db/connection.ts';

interface DispatchRow {
  id: string;
  consultation_id: string;
  round_id: string;
  branch_id: string;
  expert_id: string;
  original_user_message: string;
  final_expert_prompt: string;
  strategy: string;
  generated_by: string;
  prompt_template_version_id: string | null;
  purpose: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

function toDispatch(row: DispatchRow): Dispatch {
  return {
    id: row.id,
    consultationId: row.consultation_id,
    roundId: row.round_id,
    branchId: row.branch_id,
    expertId: row.expert_id,
    originalUserMessage: row.original_user_message,
    finalExpertPrompt: row.final_expert_prompt,
    strategy: row.strategy as DispatchStrategy,
    generatedBy: row.generated_by as DispatchGeneratedBy,
    promptTemplateVersionId: row.prompt_template_version_id,
    purpose: row.purpose,
    status: row.status as DispatchStatus,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class SqliteDispatchRepository implements DispatchRepository {
  constructor(private readonly db: Db) {}

  get(id: string): Dispatch | null {
    const row = this.db.prepare('SELECT * FROM dispatches WHERE id = ?').get(id);
    return row ? toDispatch(row as DispatchRow) : null;
  }

  listByRound(roundId: string): Dispatch[] {
    return this.db
      .prepare('SELECT * FROM dispatches WHERE round_id = ? ORDER BY created_at, rowid')
      .all(roundId)
      .map((r) => toDispatch(r as DispatchRow));
  }

  listByConsultation(consultationId: string): Dispatch[] {
    return this.db
      .prepare('SELECT * FROM dispatches WHERE consultation_id = ? ORDER BY created_at, rowid')
      .all(consultationId)
      .map((r) => toDispatch(r as DispatchRow));
  }

  listPendingManual(consultationId: string): Dispatch[] {
    return this.db
      .prepare("SELECT * FROM dispatches WHERE consultation_id = ? AND status = 'manual_pending' ORDER BY created_at, rowid")
      .all(consultationId)
      .map((r) => toDispatch(r as DispatchRow));
  }

  save(dispatch: Dispatch): void {
    this.db
      .prepare(
        `INSERT INTO dispatches (
           id, consultation_id, round_id, branch_id, expert_id, original_user_message,
           final_expert_prompt, strategy, generated_by, prompt_template_version_id,
           purpose, status, created_at, updated_at
         ) VALUES (
           @id, @consultationId, @roundId, @branchId, @expertId, @originalUserMessage,
           @finalExpertPrompt, @strategy, @generatedBy, @promptTemplateVersionId,
           @purpose, @status, @createdAt, @updatedAt
         )
         ON CONFLICT(id) DO UPDATE SET
           final_expert_prompt = excluded.final_expert_prompt, status = excluded.status,
           purpose = excluded.purpose, prompt_template_version_id = excluded.prompt_template_version_id,
           updated_at = excluded.updated_at`,
      )
      .run(dispatch);
  }
}
