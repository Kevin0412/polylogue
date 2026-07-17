import { newId, NotFoundError, ValidationError, mapWithConcurrency } from '@polylogue/shared';
import type { z } from 'zod';
import type { AnalysisArtifact, ArtifactType, Branch, Checkpoint, Message } from '@polylogue/domain';
import {
  branchDigestSchema,
  checkpointSchema,
  crossExpertAnalysisSchema,
  handoffSchema,
} from '@polylogue/domain';
import type { AppDeps } from '../deps.ts';
import type { PromptTemplateService } from '../../prompts/prompt-service.ts';
import type { SettingsService } from '../settings-service.ts';
import { LlmClient } from '../agent/llm-client.ts';
import { toCallAudit, type CallAudit } from '../agent/llm-client.ts';
import { makeRepairFn, type CoordinatorModel } from '../agent/repair.ts';
import { parseStructured } from '../agent/structured.ts';
import { renderReplies, type ReplyView } from '../agent/coordinator-context.ts';
import { buildArtifact, renderBranchTranscript, truncateToTokenBudget, type NewArtifact } from './analysis-context.ts';

interface StructuredRun<T> {
  value: T | null;
  raw: string;
  templateVersionId: string;
  error: string | null;
  call: CallAudit | null;
}

/**
 * Two-stage analysis pipeline (plan §22F): parallel branch digests → cross-expert
 * comparison → checkpoint / handoff. Artifacts NEVER replace raw responses — every
 * artifact records source message/branch references for traceability.
 */
export class AnalysisService {
  constructor(
    private readonly deps: AppDeps,
    private readonly prompts: PromptTemplateService,
    private readonly settings: SettingsService,
    private readonly llm = new LlmClient(deps),
  ) {}

  listArtifacts(consultationId: string): AnalysisArtifact[] {
    this.requireConsultation(consultationId);
    return this.deps.repos.analysis.listByConsultation(consultationId);
  }

  listCheckpoints(consultationId: string): Checkpoint[] {
    this.requireConsultation(consultationId);
    return this.deps.repos.checkpoints.listByConsultation(consultationId);
  }

  async generateBranchDigests(consultationId: string): Promise<AnalysisArtifact[]> {
    this.requireConsultation(consultationId);
    this.deps.repos.analysis.deleteByType(consultationId, 'branch_digest');
    const coord = this.modelFor(this.settings.getAnalysis().branchDigestModelId);
    const branches = this.deps.repos.branches
      .listByConsultation(consultationId)
      .filter((b) => this.deps.repos.messages.listByBranch(b.id).some((m) => m.role === 'assistant'));
    return mapWithConcurrency(branches, this.settings.getGeneral().maxConcurrency, (b) => this.digestBranch(consultationId, b, coord));
  }

  private async digestBranch(consultationId: string, branch: Branch, coord: CoordinatorModel): Promise<AnalysisArtifact> {
    const expert = this.deps.repos.experts.get(branch.expertId);
    const messages = this.deps.repos.messages.listByBranch(branch.id);
    const run = await this.runStructured('branch_digest', branchDigestSchema, coord, {
      expertLabel: expert?.label ?? branch.expertId,
      expertId: branch.expertId,
      transcript: this.budgetContext(renderBranchTranscript(messages)),
    }, consultationId);
    // Fall back to citing every branch message when the model provided no refs.
    const providedRefs = run.value?.messageRefs ?? [];
    const messageRefs = providedRefs.length > 0 ? providedRefs : messages.map((m) => m.id);
    return this.persist({
      consultationId,
      type: 'branch_digest',
      branchId: branch.id,
      title: `Digest — ${expert?.label ?? branch.expertId}`,
      structuredResult: run.value,
      rawResult: run.raw,
      modelId: coord.modelId,
      channelId: run.call?.channelId ?? coord.channelId,
      templateVersionId: run.templateVersionId,
      sources: [{ sourceType: 'branch', sourceId: branch.id }, ...messageRefs.map((id) => ({ sourceType: 'message' as const, sourceId: id }))],
    });
  }

  async generateComparison(consultationId: string): Promise<AnalysisArtifact[]> {
    this.requireConsultation(consultationId);
    this.deps.repos.analysis.deleteByType(consultationId, 'cross_expert_analysis');
    const coord = this.modelFor(this.settings.getAnalysis().crossAnalysisModelId);
    const replies = this.latestReplies(consultationId);
    if (replies.length === 0) throw new ValidationError('No expert replies to compare yet');
    const run = await this.runStructured('cross_expert_analysis', crossExpertAnalysisSchema, coord, {
      userMessage: this.deps.repos.consultations.get(consultationId)?.originPrompt ?? '',
      expertReplies: this.budgetContext(renderReplies(replies)),
    }, consultationId);
    const sources = replies.map((r) => ({ sourceType: 'message' as const, sourceId: r.messageId }));
    const base = { consultationId, modelId: coord.modelId, channelId: run.call?.channelId ?? coord.channelId, templateVersionId: run.templateVersionId, rawResult: run.raw, sources };
    const comparison = this.persist({ ...base, type: 'round_comparison', title: 'Round comparison', structuredResult: run.value });
    const v = run.value;
    const derived: AnalysisArtifact[] = v
      ? [
          this.persist({ ...base, type: 'consensus_map', title: 'Consensus', structuredResult: { items: v.consensus } }),
          this.persist({ ...base, type: 'disagreement_map', title: 'Disagreements', structuredResult: { items: [...v.disagreements, ...v.promptInducedDivergence] } }),
          this.persist({ ...base, type: 'unique_insight_report', title: 'Unique insights', structuredResult: { items: v.uniqueInsights } }),
          this.persist({ ...base, type: 'redundancy_report', title: 'Redundancy', structuredResult: { items: v.redundancies } }),
        ]
      : [];
    return [comparison, ...derived];
  }

  async createCheckpoint(consultationId: string): Promise<{ checkpoint: Checkpoint; artifacts: AnalysisArtifact[] }> {
    this.requireConsultation(consultationId);
    const coord = this.modelFor(this.settings.getAnalysis().checkpointModelId);
    const digests = this.deps.repos.analysis.listByConsultation(consultationId).filter((a) => a.type === 'branch_digest');
    const digestText = digests.length > 0 ? digests.map((d) => `${d.title}: ${d.rawResult}`).join('\n\n') : '(no digests generated)';
    const comparison = this.deps.repos.analysis.listByConsultation(consultationId).find((a) => a.type === 'round_comparison');

    const run = await this.runStructured('checkpoint', checkpointSchema, coord, {
      userGoal: this.deps.repos.consultations.get(consultationId)?.originPrompt ?? '',
      branchDigests: this.budgetContext(digestText),
      crossAnalysis: this.budgetContext(comparison?.rawResult ?? '(no comparison)'),
    }, consultationId);

    const branchPositions = this.lockBranchPositions(consultationId);
    const checkpoint: Checkpoint = {
      id: newId('cp'),
      consultationId,
      index: this.deps.repos.checkpoints.nextIndex(consultationId),
      data: run.value ?? { raw: run.raw },
      branchPositions,
      candidate: false,
      accepted: true,
      createdAt: this.deps.clock.now(),
    };
    this.deps.repos.checkpoints.save(checkpoint);

    const base = { consultationId, modelId: coord.modelId, channelId: run.call?.channelId ?? coord.channelId, templateVersionId: run.templateVersionId, rawResult: run.raw, sources: this.branchSources(consultationId) };
    const artifacts = [this.persist({ ...base, type: 'checkpoint', title: `Checkpoint #${checkpoint.index + 1}`, structuredResult: run.value })];
    const v = run.value;
    if (v) {
      artifacts.push(
        this.persist({ ...base, type: 'evidence_ledger', title: 'Evidence ledger', structuredResult: { claims: v.evidenceLedger } }),
        this.persist({ ...base, type: 'overreach_review', title: 'Overreach review', structuredResult: { items: v.possibleOverreach } }),
        this.persist({ ...base, type: 'open_questions', title: 'Open questions', structuredResult: { items: v.openQuestions } }),
        this.persist({ ...base, type: 'next_round_suggestions', title: 'Next-round suggestions', structuredResult: { items: v.suggestedNextDirections } }),
        this.persist({ ...base, type: 'stance_evolution', title: 'Per-expert stance', structuredResult: v.perExpertStance }),
        this.persist({ ...base, type: 'final_synthesis', title: 'Stage synthesis', structuredResult: { consensus: v.consensus, disagreements: v.disagreements, uniqueInsights: v.uniqueInsights } }),
      );
    }
    return { checkpoint, artifacts };
  }

  async generateHandoff(consultationId: string): Promise<AnalysisArtifact> {
    this.requireConsultation(consultationId);
    this.deps.repos.analysis.deleteByType(consultationId, 'handoff_context');
    const coord = this.modelFor(this.settings.getAnalysis().handoffModelId);
    const findings = this.deps.repos.analysis
      .listByConsultation(consultationId)
      .filter((a) => ['branch_digest', 'round_comparison', 'checkpoint'].includes(a.type))
      .map((a) => `${a.title}: ${a.rawResult}`)
      .join('\n\n');
    const run = await this.runStructured('handoff', handoffSchema, coord, {
      userGoal: this.deps.repos.consultations.get(consultationId)?.originPrompt ?? '',
      sharedMaterial: this.budgetContext(this.deps.repos.consultations.get(consultationId)?.sharedMaterial ?? ''),
      findings: this.budgetContext(findings || '(no findings yet)'),
    }, consultationId);
    return this.persist({
      consultationId,
      type: 'handoff_context',
      title: 'Handoff context',
      structuredResult: run.value,
      rawResult: run.raw,
      modelId: coord.modelId,
      channelId: run.call?.channelId ?? coord.channelId,
      templateVersionId: run.templateVersionId,
      sources: this.branchSources(consultationId),
    });
  }

  getComparison(consultationId: string): AnalysisArtifact | null {
    return this.deps.repos.analysis.listByConsultation(consultationId).find((a) => a.type === 'round_comparison') ?? null;
  }

  getHandoff(consultationId: string): AnalysisArtifact | null {
    return this.deps.repos.analysis.listByConsultation(consultationId).find((a) => a.type === 'handoff_context') ?? null;
  }

  /** Generate the requested artifact types (defaults from analysis settings). */
  async generate(consultationId: string, types?: ArtifactType[]): Promise<AnalysisArtifact[]> {
    const requested = new Set(types && types.length > 0 ? types : this.settings.getAnalysis().defaultArtifacts);
    const created: AnalysisArtifact[] = [];
    if (requested.has('branch_digest')) created.push(...(await this.generateBranchDigests(consultationId)));
    if ([...requested].some((t) => COMPARISON_TYPES.has(t))) created.push(...(await this.generateComparison(consultationId)));
    if ([...requested].some((t) => CHECKPOINT_TYPES.has(t))) created.push(...(await this.createCheckpoint(consultationId)).artifacts);
    if (requested.has('handoff_context')) created.push(await this.generateHandoff(consultationId));
    return created.filter((a) => requested.has(a.type));
  }

  // --- helpers ---

  private async runStructured<S extends z.ZodTypeAny>(
    templateKey: 'branch_digest' | 'cross_expert_analysis' | 'checkpoint' | 'handoff',
    schema: S,
    coord: CoordinatorModel,
    vars: Record<string, string>,
    consultationId: string,
  ): Promise<StructuredRun<z.infer<S>>> {
    const rendered = this.prompts.render(templateKey, vars);
    let raw = '';
    let call: CallAudit | null = null;
    try {
      const result = await this.llm.complete({ modelId: coord.modelId, channelId: coord.channelId, messages: [{ role: 'user', content: rendered.text }], consultationId });
      raw = result.text;
      call = toCallAudit(result);
    } catch (err) {
      return { value: null, raw: `error: ${err instanceof Error ? err.message : String(err)}`, templateVersionId: rendered.templateVersionId, error: String(err), call };
    }
    const parsed = await parseStructured(schema, raw, `${templateKey} JSON`, makeRepairFn(this.llm, this.prompts, coord, consultationId));
    return { value: parsed.ok ? parsed.value : null, raw, templateVersionId: rendered.templateVersionId, error: parsed.ok ? null : parsed.error, call };
  }

  private persist(input: NewArtifact): AnalysisArtifact {
    const { artifact, sources } = buildArtifact(input, this.deps.clock.now());
    this.deps.repos.analysis.save(artifact, sources);
    return artifact;
  }

  private latestReplies(consultationId: string): ReplyView[] {
    return this.deps.repos.branches
      .listByConsultation(consultationId)
      .map((branch) => {
        const last = this.deps.repos.messages.listByBranch(branch.id).filter((m) => m.role === 'assistant').at(-1);
        if (!last) return null;
        const expert = this.deps.repos.experts.get(branch.expertId);
        return { expertId: branch.expertId, expertLabel: expert?.label ?? branch.expertId, messageId: last.id, text: last.content };
      })
      .filter((r): r is ReplyView => r !== null);
  }

  private lockBranchPositions(consultationId: string): Record<string, string> {
    const positions: Record<string, string> = {};
    for (const branch of this.deps.repos.branches.listByConsultation(consultationId)) {
      const last: Message | undefined = this.deps.repos.messages.listByBranch(branch.id).at(-1);
      if (last) positions[branch.expertId] = last.id;
    }
    return positions;
  }

  private branchSources(consultationId: string): NewArtifact['sources'] {
    return this.deps.repos.branches.listByConsultation(consultationId).map((b) => ({ sourceType: 'branch' as const, sourceId: b.id }));
  }

  private budgetContext(text: string): string {
    const settings = this.settings.getAnalysis();
    const budget = settings.allowFullRawAccess
      ? settings.perArtifactContextBudget
      : Math.min(settings.perArtifactContextBudget, 4000);
    return truncateToTokenBudget(text, budget);
  }

  private modelFor(configured: string | null): CoordinatorModel {
    const analysis = this.settings.getAnalysis();
    const coordinator = this.settings.getCoordinator();
    const modelId = configured ?? (analysis.reuseCoordinator ? coordinator.coordinatorModelId : null);
    if (!modelId) throw new ValidationError('No analysis model configured (set analysis models or enable reuseCoordinator)');
    return { modelId, channelId: configured ? null : coordinator.coordinatorChannelId };
  }

  private requireConsultation(consultationId: string): void {
    if (!this.deps.repos.consultations.get(consultationId)) throw new NotFoundError('Consultation', consultationId);
  }
}

const COMPARISON_TYPES = new Set<ArtifactType>(['round_comparison', 'consensus_map', 'disagreement_map', 'unique_insight_report', 'redundancy_report']);
const CHECKPOINT_TYPES = new Set<ArtifactType>(['checkpoint', 'evidence_ledger', 'overreach_review', 'open_questions', 'next_round_suggestions', 'stance_evolution', 'final_synthesis']);
