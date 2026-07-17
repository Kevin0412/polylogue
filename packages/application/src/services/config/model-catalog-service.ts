import { newId, NotFoundError, pickDefined, ValidationError } from '@polylogue/shared';
import type { Capability, CostTier, ModelFamily, ModelOrigin, ModelProfile, ReasoningEffort } from '@polylogue/domain';
import type { AppDeps } from '../deps.ts';

export interface FamilyInput {
  key: string;
  label: string;
  origin?: ModelOrigin;
  sortOrder?: number;
}

export interface ModelInput {
  label: string;
  familyId: string;
  providerModelId: string;
  capabilities?: Capability[];
  contextLimit?: number;
  outputLimit?: number;
  vision?: boolean;
  streaming?: boolean;
  reasoning?: boolean;
  costTier?: CostTier;
  inputPricePerMToken?: number | null;
  outputPricePerMToken?: number | null;
  reasoningEffort?: ReasoningEffort | null;
  extraParams?: Record<string, unknown>;
  enabled?: boolean;
}

/** Families + models. The set of models is fully user-defined, never hard-coded. */
export class ModelCatalogService {
  constructor(private readonly deps: AppDeps) {}

  listFamilies(): ModelFamily[] {
    return this.deps.repos.families.list();
  }

  createFamily(input: FamilyInput): ModelFamily {
    if (this.deps.repos.families.getByKey(input.key)) {
      throw new ValidationError(`Family key already exists: ${input.key}`);
    }
    const family: ModelFamily = {
      id: newId('fam'),
      key: input.key,
      label: input.label,
      origin: input.origin ?? 'other',
      sortOrder: input.sortOrder ?? this.deps.repos.families.list().length,
    };
    this.deps.repos.families.save(family);
    return family;
  }

  updateFamily(id: string, patch: Partial<FamilyInput>): ModelFamily {
    const existing = this.deps.repos.families.get(id);
    if (!existing) throw new NotFoundError('ModelFamily', id);
    const updated: ModelFamily = { ...existing, ...pickDefined(patch) };
    this.deps.repos.families.save(updated);
    return updated;
  }

  deleteFamily(id: string): void {
    const inUse = this.deps.repos.models.list().some((m) => m.familyId === id);
    if (inUse) throw new ValidationError('Cannot delete a family that still has models');
    this.deps.repos.families.delete(id);
  }

  listModels(): ModelProfile[] {
    return this.deps.repos.models.list();
  }

  getModel(id: string): ModelProfile {
    const model = this.deps.repos.models.get(id);
    if (!model) throw new NotFoundError('ModelProfile', id);
    return model;
  }

  createModel(input: ModelInput): ModelProfile {
    if (!this.deps.repos.families.get(input.familyId)) {
      throw new ValidationError(`Unknown familyId: ${input.familyId}`);
    }
    const now = this.deps.clock.now();
    const capabilities = input.capabilities ?? ['text'];
    const model: ModelProfile = {
      id: newId('mdl'),
      label: input.label,
      familyId: input.familyId,
      providerModelId: input.providerModelId,
      capabilities,
      contextLimit: input.contextLimit ?? 0,
      outputLimit: input.outputLimit ?? 0,
      vision: input.vision ?? capabilities.includes('images'),
      streaming: input.streaming ?? capabilities.includes('streaming'),
      reasoning: input.reasoning ?? capabilities.includes('reasoning'),
      costTier: input.costTier ?? 'standard',
      inputPricePerMToken: input.inputPricePerMToken ?? null,
      outputPricePerMToken: input.outputPricePerMToken ?? null,
      reasoningEffort: input.reasoningEffort ?? null,
      extraParams: input.extraParams ?? {},
      enabled: input.enabled ?? true,
      createdAt: now,
      updatedAt: now,
    };
    this.deps.repos.models.save(model);
    return model;
  }

  updateModel(id: string, patch: Partial<ModelInput>): ModelProfile {
    const existing = this.getModel(id);
    const updated: ModelProfile = { ...existing, ...pickDefined(patch), updatedAt: this.deps.clock.now() };
    this.deps.repos.models.save(updated);
    return updated;
  }

  cloneModel(id: string): ModelProfile {
    const existing = this.getModel(id);
    const now = this.deps.clock.now();
    const clone: ModelProfile = { ...existing, id: newId('mdl'), label: `${existing.label} (copy)`, createdAt: now, updatedAt: now };
    this.deps.repos.models.save(clone);
    return clone;
  }

  deleteModel(id: string): void {
    this.deps.repos.models.delete(id);
  }
}
