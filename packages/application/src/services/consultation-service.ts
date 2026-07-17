import { newId, NotFoundError } from '@polylogue/shared';
import type { Branch, Consultation, InteractionMode } from '@polylogue/domain';
import type { AppDeps } from './deps.ts';
import type { ChannelRuntimeConfig } from '../ports/adapter.ts';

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

  /** Use the first expert's model to generate a short title. Does not create any visible message. */
  async generateTitle(consultationId: string): Promise<{ title: string }> {
    const consultation = this.get(consultationId);
    const topic = (consultation.originPrompt || consultation.title || '').trim();
    if (!topic) return { title: consultation.title };

    // Pick the first expert with a working route.
    const experts = this.deps.repos.consultations.listExperts(consultationId);
    let modelId: string | null = null;
    let channelId: string | null = null;
    for (const entry of experts) {
      const profile = this.deps.repos.experts.get(entry.expertId);
      if (!profile?.enabled) continue;
      for (const route of profile.routes) {
        const channel = this.deps.repos.channels.get(route.channelId);
        if (channel?.enabled && this.deps.secrets.has(channel.secretRef)) {
          modelId = route.modelId;
          channelId = channel.id;
          break;
        }
      }
      if (channelId) break;
    }
    if (!channelId || !modelId) return { title: consultation.title };

    const channel = this.deps.repos.channels.get(channelId);
    if (!channel?.baseUrl || channel.adapterType !== 'openai_compatible') return { title: consultation.title };
    const secret = this.deps.secrets.resolve(channel.secretRef);
    if (!secret) return { title: consultation.title };
    const model = this.deps.repos.models.get(modelId);
    if (!model) return { title: consultation.title };

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      const res = await fetch(`${channel.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` },
        body: JSON.stringify({
          model: model.providerModelId,
          messages: [
            { role: 'system', content: '用 10 个以内的汉字概括用户问题的主题。只输出概括本身，不要标点，不要解释，不要换行。' },
            { role: 'user', content: topic.slice(0, 500) },
          ],
          max_tokens: 20,
          temperature: 0,
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) return { title: consultation.title };
      const data = await res.json() as { choices?: Array<{ message?: { content?: string } }> };
      const generated = data?.choices?.[0]?.message?.content?.trim();
      if (generated) {
        const short = generated.slice(0, 32);
        return this.update(consultationId, { title: short });
      }
    } catch {
      // Best effort.
    }
    return { title: consultation.title };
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
