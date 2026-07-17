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

  /** Use the first expert's model to generate a short title from the actual dialogue. */
  async generateTitle(consultationId: string): Promise<{ title: string }> {
    const consultation = this.get(consultationId);
    // Collect the first user message and the first assistant response.
    const branches = this.deps.repos.branches.listByConsultation(consultationId);
    let userMsg = consultation.originPrompt ?? '';
    let firstReply = '';
    for (const b of branches) {
      const msgs = this.deps.repos.messages.listByBranch(b.id);
      if (!userMsg) {
        const user = msgs.find((m) => m.role === 'user');
        if (user?.content) userMsg = user.content;
      }
      const assistant = msgs.find((m) => m.role === 'assistant');
      if (assistant?.content) { firstReply = assistant.content; break; }
    }
    const topic = firstReply
      ? `用户问题：${userMsg.slice(0, 300)}\n\n模型回答：${firstReply.slice(0, 300)}`
      : userMsg.slice(0, 500);
    if (!topic.trim()) return { title: consultation.title };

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
      const url = `${channel.baseUrl.replace(/\/$/, '')}/chat/completions`;
      this.deps.logger.info('generateTitle calling', { url: url.replace(/\/\/.*@/, '//***@'), model: model.providerModelId.slice(0, 30), topicLen: topic.length });
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` },
        body: JSON.stringify({
          model: model.providerModelId,
          messages: [
            { role: 'system', content: 'Generate a title for the conversation and output in JSON format.\n\nEXAMPLE INPUT:\nUser: What is the difference between Python and Rust?\nAssistant: Python is a dynamic language while Rust is a systems language.\n\nEXAMPLE JSON OUTPUT:\n{"title":"Python vs Rust"}' },
            { role: 'user', content: topic.slice(0, 500) },
          ],
          max_tokens: 4096,
          temperature: 0,
          response_format: { type: 'json_object' },
          stream: false,
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        this.deps.logger.warn('generateTitle api error', { status: res.status, body: text.slice(0, 200) });
        return { title: consultation.title };
      }
      const data = await res.json() as { choices?: Array<{ message?: { content?: string; reasoning_content?: string } }> };
      const msg = data?.choices?.[0]?.message;
      const raw = (msg?.content || msg?.reasoning_content || '').trim();
      // JSON mode contract: parse {"title":"..."}. DeepSeek has a known bug where
      // content is sometimes empty with json_object — retry once without json_mode.
      let generated = '';
      try { const p = JSON.parse(raw) as { title?: string }; if (p.title) generated = p.title.trim(); } catch { /* raw text */ }
      if (!generated) generated = raw.replace(/[。，！？\n].*/, '').replace(/["'「」『』]/g, '').trim();
      this.deps.logger.info('generateTitle response', { status: res.status, generated, rawLen: raw.length });
      if (generated) {
        return this.update(consultationId, { title: generated.slice(0, 32) });
      }
      // Empty content bug — fall through to return current title.
    } catch (err) {
      this.deps.logger.warn('generateTitle failed', { error: String(err) });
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
