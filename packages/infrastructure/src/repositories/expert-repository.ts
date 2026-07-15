import type { ExpertProfile, ExpertRoute, ExpertSet, CostTier } from '@polylogue/domain';
import type { ExpertRepository, ExpertSetRepository } from '@polylogue/application';
import type { Db } from '../db/connection.ts';
import { fromBool, parseJson, stringifyJson, toBool } from '../db/mappers.ts';

interface ExpertRow {
  id: string;
  label: string;
  family_id: string;
  description: string;
  initials: string | null;
  enabled: number;
  tags: string;
  system_prompt: string | null;
  system_prompt_enabled: number;
  default_participation: number;
  premium: number;
  created_at: string;
  updated_at: string;
}

interface RouteRow {
  id: string;
  expert_id: string;
  channel_id: string;
  model_id: string;
  priority: number;
  cost_tier: string;
  allow_auto_fallback: number;
  enabled: number;
}

function toRoute(row: RouteRow): ExpertRoute {
  return {
    id: row.id,
    expertId: row.expert_id,
    channelId: row.channel_id,
    modelId: row.model_id,
    priority: row.priority,
    costTier: row.cost_tier as CostTier,
    allowAutoFallback: toBool(row.allow_auto_fallback),
    enabled: toBool(row.enabled),
  };
}

export class SqliteExpertRepository implements ExpertRepository {
  constructor(private readonly db: Db) {}

  private routesFor(expertId: string): ExpertRoute[] {
    return this.db
      .prepare('SELECT * FROM expert_routes WHERE expert_id = ? ORDER BY priority')
      .all(expertId)
      .map((r) => toRoute(r as RouteRow));
  }

  private toExpert(row: ExpertRow): ExpertProfile {
    return {
      id: row.id,
      label: row.label,
      familyId: row.family_id,
      description: row.description,
      initials: row.initials,
      enabled: toBool(row.enabled),
      tags: parseJson<string[]>(row.tags, []),
      systemPrompt: row.system_prompt,
      systemPromptEnabled: toBool(row.system_prompt_enabled),
      routes: this.routesFor(row.id),
      defaultParticipation: toBool(row.default_participation),
      premium: toBool(row.premium),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  list(): ExpertProfile[] {
    return this.db
      .prepare('SELECT * FROM expert_profiles ORDER BY label')
      .all()
      .map((r) => this.toExpert(r as ExpertRow));
  }

  get(id: string): ExpertProfile | null {
    const row = this.db.prepare('SELECT * FROM expert_profiles WHERE id = ?').get(id);
    return row ? this.toExpert(row as ExpertRow) : null;
  }

  save(expert: ExpertProfile): void {
    const saveExpert = this.db.prepare(
      `INSERT INTO expert_profiles (
         id, label, family_id, description, initials, enabled, tags, system_prompt,
         system_prompt_enabled, default_participation, premium, created_at, updated_at
       ) VALUES (
         @id, @label, @familyId, @description, @initials, @enabled, @tags, @systemPrompt,
         @systemPromptEnabled, @defaultParticipation, @premium, @createdAt, @updatedAt
       )
       ON CONFLICT(id) DO UPDATE SET
         label = excluded.label, family_id = excluded.family_id,
         description = excluded.description, initials = excluded.initials,
         enabled = excluded.enabled, tags = excluded.tags,
         system_prompt = excluded.system_prompt,
         system_prompt_enabled = excluded.system_prompt_enabled,
         default_participation = excluded.default_participation,
         premium = excluded.premium, updated_at = excluded.updated_at`,
    );
    const clearRoutes = this.db.prepare('DELETE FROM expert_routes WHERE expert_id = ?');
    const insertRoute = this.db.prepare(
      `INSERT INTO expert_routes (id, expert_id, channel_id, model_id, priority, cost_tier, allow_auto_fallback, enabled)
       VALUES (@id, @expertId, @channelId, @modelId, @priority, @costTier, @allowAutoFallback, @enabled)`,
    );
    const tx = this.db.transaction(() => {
      saveExpert.run({
        id: expert.id,
        label: expert.label,
        familyId: expert.familyId,
        description: expert.description,
        initials: expert.initials,
        enabled: fromBool(expert.enabled),
        tags: stringifyJson(expert.tags),
        systemPrompt: expert.systemPrompt,
        systemPromptEnabled: fromBool(expert.systemPromptEnabled),
        defaultParticipation: fromBool(expert.defaultParticipation),
        premium: fromBool(expert.premium),
        createdAt: expert.createdAt,
        updatedAt: expert.updatedAt,
      });
      clearRoutes.run(expert.id);
      for (const route of expert.routes) {
        insertRoute.run({
          id: route.id,
          expertId: expert.id,
          channelId: route.channelId,
          modelId: route.modelId,
          priority: route.priority,
          costTier: route.costTier,
          allowAutoFallback: fromBool(route.allowAutoFallback),
          enabled: fromBool(route.enabled),
        });
      }
    });
    tx();
  }

  delete(id: string): void {
    this.db.prepare('DELETE FROM expert_profiles WHERE id = ?').run(id);
  }
}

interface SetRow {
  id: string;
  key: string;
  label: string;
  description: string;
  expert_ids: string;
  builtin: number;
  created_at: string;
  updated_at: string;
}

function toSet(row: SetRow): ExpertSet {
  return {
    id: row.id,
    key: row.key,
    label: row.label,
    description: row.description,
    expertIds: parseJson<string[]>(row.expert_ids, []),
    builtin: toBool(row.builtin),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class SqliteExpertSetRepository implements ExpertSetRepository {
  constructor(private readonly db: Db) {}

  list(): ExpertSet[] {
    return this.db.prepare('SELECT * FROM expert_sets ORDER BY label').all().map((r) => toSet(r as SetRow));
  }

  get(id: string): ExpertSet | null {
    const row = this.db.prepare('SELECT * FROM expert_sets WHERE id = ?').get(id);
    return row ? toSet(row as SetRow) : null;
  }

  getByKey(key: string): ExpertSet | null {
    const row = this.db.prepare('SELECT * FROM expert_sets WHERE key = ?').get(key);
    return row ? toSet(row as SetRow) : null;
  }

  save(set: ExpertSet): void {
    this.db
      .prepare(
        `INSERT INTO expert_sets (id, key, label, description, expert_ids, builtin, created_at, updated_at)
         VALUES (@id, @key, @label, @description, @expertIds, @builtin, @createdAt, @updatedAt)
         ON CONFLICT(id) DO UPDATE SET
           key = excluded.key, label = excluded.label, description = excluded.description,
           expert_ids = excluded.expert_ids, builtin = excluded.builtin, updated_at = excluded.updated_at`,
      )
      .run({
        id: set.id,
        key: set.key,
        label: set.label,
        description: set.description,
        expertIds: stringifyJson(set.expertIds),
        builtin: fromBool(set.builtin),
        createdAt: set.createdAt,
        updatedAt: set.updatedAt,
      });
  }

  delete(id: string): void {
    this.db.prepare('DELETE FROM expert_sets WHERE id = ?').run(id);
  }
}
