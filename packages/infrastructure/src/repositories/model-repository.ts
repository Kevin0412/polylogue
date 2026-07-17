import type { ModelFamily, ModelProfile, Capability, CostTier, ModelOrigin } from '@polylogue/domain';
import type { ModelFamilyRepository, ModelProfileRepository } from '@polylogue/application';
import type { Db } from '../db/connection.ts';
import { fromBool, orNull, parseJson, stringifyJson, toBool } from '../db/mappers.ts';

interface FamilyRow {
  id: string;
  key: string;
  label: string;
  origin: string;
  sort_order: number;
}

function toFamily(row: FamilyRow): ModelFamily {
  return {
    id: row.id,
    key: row.key,
    label: row.label,
    origin: row.origin as ModelOrigin,
    sortOrder: row.sort_order,
  };
}

export class SqliteModelFamilyRepository implements ModelFamilyRepository {
  constructor(private readonly db: Db) {}

  list(): ModelFamily[] {
    return this.db
      .prepare('SELECT * FROM model_families ORDER BY sort_order, label')
      .all()
      .map((r) => toFamily(r as FamilyRow));
  }

  get(id: string): ModelFamily | null {
    const row = this.db.prepare('SELECT * FROM model_families WHERE id = ?').get(id);
    return row ? toFamily(row as FamilyRow) : null;
  }

  getByKey(key: string): ModelFamily | null {
    const row = this.db.prepare('SELECT * FROM model_families WHERE key = ?').get(key);
    return row ? toFamily(row as FamilyRow) : null;
  }

  save(family: ModelFamily): void {
    this.db
      .prepare(
        `INSERT INTO model_families (id, key, label, origin, sort_order)
         VALUES (@id, @key, @label, @origin, @sortOrder)
         ON CONFLICT(id) DO UPDATE SET
           key = excluded.key, label = excluded.label,
           origin = excluded.origin, sort_order = excluded.sort_order`,
      )
      .run(family);
  }

  delete(id: string): void {
    this.db.prepare('DELETE FROM model_families WHERE id = ?').run(id);
  }
}

interface ModelRow {
  id: string;
  label: string;
  family_id: string;
  provider_model_id: string;
  capabilities: string;
  context_limit: number;
  output_limit: number;
  vision: number;
  streaming: number;
  reasoning: number;
  cost_tier: string;
  input_price: number | null;
  output_price: number | null;
  reasoning_effort: string | null;
  extra_params: string | null;
  enabled: number;
  created_at: string;
  updated_at: string;
}

function toModel(row: ModelRow): ModelProfile {
  return {
    id: row.id,
    label: row.label,
    familyId: row.family_id,
    providerModelId: row.provider_model_id,
    capabilities: parseJson<Capability[]>(row.capabilities, []),
    contextLimit: row.context_limit,
    outputLimit: row.output_limit,
    vision: toBool(row.vision),
    streaming: toBool(row.streaming),
    reasoning: toBool(row.reasoning),
    costTier: row.cost_tier as CostTier,
    inputPricePerMToken: orNull(row.input_price ?? undefined),
    outputPricePerMToken: orNull(row.output_price ?? undefined),
    reasoningEffort: (row.reasoning_effort as ModelProfile['reasoningEffort']) ?? null,
    extraParams: parseJson<Record<string, unknown>>(row.extra_params ?? '{}', {}),
    enabled: toBool(row.enabled),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class SqliteModelProfileRepository implements ModelProfileRepository {
  constructor(private readonly db: Db) {}

  list(): ModelProfile[] {
    return this.db
      .prepare('SELECT * FROM model_profiles ORDER BY label')
      .all()
      .map((r) => toModel(r as ModelRow));
  }

  get(id: string): ModelProfile | null {
    const row = this.db.prepare('SELECT * FROM model_profiles WHERE id = ?').get(id);
    return row ? toModel(row as ModelRow) : null;
  }

  save(model: ModelProfile): void {
    this.db
      .prepare(
        `INSERT INTO model_profiles (
           id, label, family_id, provider_model_id, capabilities, context_limit,
           output_limit, vision, streaming, reasoning, cost_tier, input_price,
           output_price, reasoning_effort, extra_params, enabled, created_at, updated_at
         ) VALUES (
           @id, @label, @familyId, @providerModelId, @capabilities, @contextLimit,
           @outputLimit, @vision, @streaming, @reasoning, @costTier, @inputPrice,
           @outputPrice, @reasoningEffort, @extraParams, @enabled, @createdAt, @updatedAt
         )
         ON CONFLICT(id) DO UPDATE SET
           label = excluded.label, family_id = excluded.family_id,
           provider_model_id = excluded.provider_model_id, capabilities = excluded.capabilities,
           context_limit = excluded.context_limit, output_limit = excluded.output_limit,
           vision = excluded.vision, streaming = excluded.streaming,
           reasoning = excluded.reasoning, cost_tier = excluded.cost_tier,
           input_price = excluded.input_price, output_price = excluded.output_price,
           reasoning_effort = excluded.reasoning_effort, extra_params = excluded.extra_params,
           enabled = excluded.enabled, updated_at = excluded.updated_at`,
      )
      .run({
        id: model.id,
        label: model.label,
        familyId: model.familyId,
        providerModelId: model.providerModelId,
        capabilities: stringifyJson(model.capabilities),
        contextLimit: model.contextLimit,
        outputLimit: model.outputLimit,
        vision: fromBool(model.vision),
        streaming: fromBool(model.streaming),
        reasoning: fromBool(model.reasoning),
        costTier: model.costTier,
        inputPrice: model.inputPricePerMToken,
        outputPrice: model.outputPricePerMToken,
        reasoningEffort: model.reasoningEffort,
        extraParams: stringifyJson(model.extraParams ?? {}),
        enabled: fromBool(model.enabled),
        createdAt: model.createdAt,
        updatedAt: model.updatedAt,
      });
  }

  delete(id: string): void {
    this.db.prepare('DELETE FROM model_profiles WHERE id = ?').run(id);
  }
}
