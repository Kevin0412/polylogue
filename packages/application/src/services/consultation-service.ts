import { newId, NotFoundError } from '@polylogue/shared';
import type { Branch, Consultation, InteractionMode } from '@polylogue/domain';
import type { AppDeps } from './deps.ts';

export interface CreateConsultationInput {
  title: string;
  interactionMode: InteractionMode;
  originPrompt?: string;
  sharedMaterial?: string;
  expertIds?: string[];
  premiumEnabled?: boolean;
  perRoundBudgetUsd?: number | null;
  perConsultationBudgetUsd?: number | null;
}

/** Owns consultation lifecycle and the invariant that every selected expert has a branch. */
export class ConsultationService {
  constructor(private readonly deps: AppDeps) {}

  create(input: CreateConsultationInput): Consultation {
    const { repos, clock } = this.deps;
    const now = clock.now();
    const consultation: Consultation = {
      id: newId('cons'),
      title: input.title.trim() || 'Untitled consultation',
      interactionMode: input.interactionMode,
      originPrompt: input.originPrompt ?? '',
      sharedMaterial: input.sharedMaterial ?? '',
      status: 'active',
      premiumEnabled: input.premiumEnabled ?? false,
      perRoundBudgetUsd: input.perRoundBudgetUsd ?? null,
      perConsultationBudgetUsd: input.perConsultationBudgetUsd ?? null,
      coordinatorOverrides: null,
      createdAt: now,
      updatedAt: now,
      archivedAt: null,
    };
    const expertIds = [...new Set(input.expertIds ?? [])];
    repos.transaction(() => {
      repos.consultations.save(consultation);
      repos.consultations.setExperts(
        consultation.id,
        expertIds.map((expertId) => ({ consultationId: consultation.id, expertId, pinned: false, addedAt: now })),
      );
      for (const expertId of expertIds) this.ensureBranchInternal(consultation.id, expertId);
    });
    this.deps.events.emit({ type: 'consultation.updated', consultationId: consultation.id });
    return consultation;
  }

  get(id: string): Consultation {
    const consultation = this.deps.repos.consultations.get(id);
    if (!consultation) throw new NotFoundError('Consultation', id);
    return consultation;
  }

  list(includeArchived = false): Consultation[] {
    return this.deps.repos.consultations.list(includeArchived);
  }

  listExpertIds(consultationId: string): string[] {
    this.get(consultationId);
    return this.deps.repos.consultations.listExperts(consultationId).map((entry) => entry.expertId);
  }

  archive(id: string): Consultation {
    const consultation = this.get(id);
    const updated = { ...consultation, status: 'archived' as const, archivedAt: this.deps.clock.now(), updatedAt: this.deps.clock.now() };
    this.deps.repos.consultations.save(updated);
    return updated;
  }

  update(id: string, patch: { title?: string }): Consultation {
    const consultation = this.get(id);
    const updated = { ...consultation, ...patch, updatedAt: this.deps.clock.now() };
    this.deps.repos.consultations.save(updated);
    return updated;
  }

  addExperts(consultationId: string, expertIds: string[]): void {
    const { repos, clock } = this.deps;
    this.get(consultationId);
    repos.transaction(() => {
      for (const expertId of expertIds) {
        repos.consultations.addExpert({ consultationId, expertId, pinned: false, addedAt: clock.now() });
        this.ensureBranchInternal(consultationId, expertId);
      }
    });
    this.deps.events.emit({ type: 'consultation.updated', consultationId });
  }

  ensureBranch(consultationId: string, expertId: string): Branch {
    return this.deps.repos.transaction(() => this.ensureBranchInternal(consultationId, expertId));
  }

  private ensureBranchInternal(consultationId: string, expertId: string): Branch {
    const { repos, clock } = this.deps;
    const existing = repos.branches.getByExpert(consultationId, expertId);
    if (existing) return existing;
    const branch: Branch = { id: newId('br'), consultationId, expertId, createdAt: clock.now() };
    repos.branches.save(branch);
    return branch;
  }
}
