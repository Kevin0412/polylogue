import type { Branch, Round, InteractionMode } from '@polylogue/domain';
import type { BranchRepository, RoundRepository } from '@polylogue/application';
import type { Db } from '../db/connection.ts';

interface RoundRow {
  id: string;
  consultation_id: string;
  idx: number;
  mode: string;
  human_message_id: string | null;
  dispatch_plan_id: string | null;
  coordinator_message_id: string | null;
  created_at: string;
}

function toRound(row: RoundRow): Round {
  return {
    id: row.id,
    consultationId: row.consultation_id,
    index: row.idx,
    mode: row.mode as InteractionMode,
    humanMessageId: row.human_message_id,
    dispatchPlanId: row.dispatch_plan_id,
    coordinatorMessageId: row.coordinator_message_id,
    createdAt: row.created_at,
  };
}

export class SqliteRoundRepository implements RoundRepository {
  constructor(private readonly db: Db) {}

  listByConsultation(consultationId: string): Round[] {
    return this.db
      .prepare('SELECT * FROM rounds WHERE consultation_id = ? ORDER BY idx')
      .all(consultationId)
      .map((r) => toRound(r as RoundRow));
  }

  get(id: string): Round | null {
    const row = this.db.prepare('SELECT * FROM rounds WHERE id = ?').get(id);
    return row ? toRound(row as RoundRow) : null;
  }

  nextIndex(consultationId: string): number {
    const row = this.db
      .prepare('SELECT COALESCE(MAX(idx), -1) + 1 AS next FROM rounds WHERE consultation_id = ?')
      .get(consultationId) as { next: number };
    return row.next;
  }

  save(round: Round): void {
    this.db
      .prepare(
        `INSERT INTO rounds (id, consultation_id, idx, mode, human_message_id, dispatch_plan_id, coordinator_message_id, created_at)
         VALUES (@id, @consultationId, @index, @mode, @humanMessageId, @dispatchPlanId, @coordinatorMessageId, @createdAt)
         ON CONFLICT(id) DO UPDATE SET
           human_message_id = excluded.human_message_id,
           dispatch_plan_id = excluded.dispatch_plan_id,
           coordinator_message_id = excluded.coordinator_message_id`,
      )
      .run(round);
  }
}

interface BranchRow {
  id: string;
  consultation_id: string;
  expert_id: string;
  created_at: string;
}

function toBranch(row: BranchRow): Branch {
  return {
    id: row.id,
    consultationId: row.consultation_id,
    expertId: row.expert_id,
    createdAt: row.created_at,
  };
}

export class SqliteBranchRepository implements BranchRepository {
  constructor(private readonly db: Db) {}

  listByConsultation(consultationId: string): Branch[] {
    return this.db
      .prepare('SELECT * FROM branches WHERE consultation_id = ? ORDER BY created_at, rowid')
      .all(consultationId)
      .map((r) => toBranch(r as BranchRow));
  }

  get(id: string): Branch | null {
    const row = this.db.prepare('SELECT * FROM branches WHERE id = ?').get(id);
    return row ? toBranch(row as BranchRow) : null;
  }

  getByExpert(consultationId: string, expertId: string): Branch | null {
    const row = this.db
      .prepare('SELECT * FROM branches WHERE consultation_id = ? AND expert_id = ?')
      .get(consultationId, expertId);
    return row ? toBranch(row as BranchRow) : null;
  }

  save(branch: Branch): void {
    this.db
      .prepare(
        `INSERT INTO branches (id, consultation_id, expert_id, created_at)
         VALUES (@id, @consultationId, @expertId, @createdAt)
         ON CONFLICT(id) DO NOTHING`,
      )
      .run(branch);
  }
}
