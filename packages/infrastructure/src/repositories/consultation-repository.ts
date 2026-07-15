import type { Consultation, ConsultationExpert, InteractionMode } from '@polylogue/domain';
import type { ConsultationRepository } from '@polylogue/application';
import type { Db } from '../db/connection.ts';
import { fromBool, parseJson, stringifyJson, toBool } from '../db/mappers.ts';

interface ConsultationRow {
  id: string;
  title: string;
  interaction_mode: string;
  origin_prompt: string;
  shared_material: string;
  status: string;
  premium_enabled: number;
  per_round_budget_usd: number | null;
  per_consultation_budget_usd: number | null;
  coordinator_overrides: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

function toConsultation(row: ConsultationRow): Consultation {
  return {
    id: row.id,
    title: row.title,
    interactionMode: row.interaction_mode as InteractionMode,
    originPrompt: row.origin_prompt,
    sharedMaterial: row.shared_material,
    status: row.status as 'active' | 'archived',
    premiumEnabled: toBool(row.premium_enabled),
    perRoundBudgetUsd: row.per_round_budget_usd,
    perConsultationBudgetUsd: row.per_consultation_budget_usd,
    coordinatorOverrides: row.coordinator_overrides
      ? parseJson<Record<string, unknown>>(row.coordinator_overrides, {})
      : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    archivedAt: row.archived_at,
  };
}

interface ConsultationExpertRow {
  consultation_id: string;
  expert_id: string;
  pinned: number;
  added_at: string;
}

export class SqliteConsultationRepository implements ConsultationRepository {
  constructor(private readonly db: Db) {}

  list(includeArchived: boolean): Consultation[] {
    const sql = includeArchived
      ? 'SELECT * FROM consultations ORDER BY updated_at DESC'
      : "SELECT * FROM consultations WHERE status = 'active' ORDER BY updated_at DESC";
    return this.db.prepare(sql).all().map((r) => toConsultation(r as ConsultationRow));
  }

  get(id: string): Consultation | null {
    const row = this.db.prepare('SELECT * FROM consultations WHERE id = ?').get(id);
    return row ? toConsultation(row as ConsultationRow) : null;
  }

  save(consultation: Consultation): void {
    this.db
      .prepare(
        `INSERT INTO consultations (
           id, title, interaction_mode, origin_prompt, shared_material, status,
           premium_enabled, per_round_budget_usd, per_consultation_budget_usd,
           coordinator_overrides, created_at, updated_at, archived_at
         ) VALUES (
           @id, @title, @interactionMode, @originPrompt, @sharedMaterial, @status,
           @premiumEnabled, @perRoundBudgetUsd, @perConsultationBudgetUsd,
           @coordinatorOverrides, @createdAt, @updatedAt, @archivedAt
         )
         ON CONFLICT(id) DO UPDATE SET
           title = excluded.title, interaction_mode = excluded.interaction_mode,
           origin_prompt = excluded.origin_prompt, shared_material = excluded.shared_material,
           status = excluded.status, premium_enabled = excluded.premium_enabled,
           per_round_budget_usd = excluded.per_round_budget_usd,
           per_consultation_budget_usd = excluded.per_consultation_budget_usd,
           coordinator_overrides = excluded.coordinator_overrides,
           updated_at = excluded.updated_at, archived_at = excluded.archived_at`,
      )
      .run({
        id: consultation.id,
        title: consultation.title,
        interactionMode: consultation.interactionMode,
        originPrompt: consultation.originPrompt,
        sharedMaterial: consultation.sharedMaterial,
        status: consultation.status,
        premiumEnabled: fromBool(consultation.premiumEnabled),
        perRoundBudgetUsd: consultation.perRoundBudgetUsd,
        perConsultationBudgetUsd: consultation.perConsultationBudgetUsd,
        coordinatorOverrides: consultation.coordinatorOverrides
          ? stringifyJson(consultation.coordinatorOverrides)
          : null,
        createdAt: consultation.createdAt,
        updatedAt: consultation.updatedAt,
        archivedAt: consultation.archivedAt,
      });
  }

  delete(id: string): void {
    this.db.prepare('DELETE FROM consultations WHERE id = ?').run(id);
  }

  listExperts(consultationId: string): ConsultationExpert[] {
    return this.db
      .prepare('SELECT * FROM consultation_experts WHERE consultation_id = ? ORDER BY added_at')
      .all(consultationId)
      .map((r) => {
        const row = r as ConsultationExpertRow;
        return {
          consultationId: row.consultation_id,
          expertId: row.expert_id,
          pinned: toBool(row.pinned),
          addedAt: row.added_at,
        };
      });
  }

  setExperts(consultationId: string, experts: ConsultationExpert[]): void {
    const clear = this.db.prepare('DELETE FROM consultation_experts WHERE consultation_id = ?');
    const insert = this.db.prepare(
      `INSERT INTO consultation_experts (consultation_id, expert_id, pinned, added_at)
       VALUES (@consultationId, @expertId, @pinned, @addedAt)`,
    );
    const tx = this.db.transaction(() => {
      clear.run(consultationId);
      for (const e of experts) {
        insert.run({
          consultationId: e.consultationId,
          expertId: e.expertId,
          pinned: fromBool(e.pinned),
          addedAt: e.addedAt,
        });
      }
    });
    tx();
  }

  addExpert(entry: ConsultationExpert): void {
    this.db
      .prepare(
        `INSERT INTO consultation_experts (consultation_id, expert_id, pinned, added_at)
         VALUES (@consultationId, @expertId, @pinned, @addedAt)
         ON CONFLICT(consultation_id, expert_id) DO UPDATE SET pinned = excluded.pinned`,
      )
      .run({
        consultationId: entry.consultationId,
        expertId: entry.expertId,
        pinned: fromBool(entry.pinned),
        addedAt: entry.addedAt,
      });
  }
}
