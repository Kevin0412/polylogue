import { newId, NotFoundError, ValidationError, mapWithConcurrency } from '@polylogue/shared';
import type { Consultation, Dispatch, DispatchPlan, DispatchStrategy, Message, Round, SynthesisResult } from '@polylogue/domain';
import { dispatchPlanSchema } from '@polylogue/domain';
import type { AppDeps } from '../deps.ts';
import type { PromptTemplateService } from '../../prompts/prompt-service.ts';
import type { SettingsService } from '../settings-service.ts';
import type { ConsultationService } from '../consultation-service.ts';
import type { InvocationEngine } from '../invocation-engine.ts';
import { LlmClient, toCallAudit, type CallAudit } from './llm-client.ts';
import { CoordinatorSynthesizer } from './coordinator-synthesizer.ts';
import { AgentMemoryService } from './memory-service.ts';
import { makeRepairFn, type CoordinatorModel } from './repair.ts';
import { parseStructured } from './structured.ts';
import { renderConstraints, renderRoster, truncateMaterial } from './coordinator-context.ts';
import { applyPlanPolicy, normalizePlan, type NormalizedDispatch } from './plan-policy.ts';

const PLAN_HINT =
  '{"strategy":"verbatim_broadcast|wrapped_broadcast|specialized|no_call","directAnswerAllowed":bool,"reason":str,"dispatches":[{"expertId":str,"prompt":str,"purpose":str,"expectsNovelPerspective":bool}],"manualExpertsExpected":[],"estimatedValue":str,"stopAfterThisRound":bool}';

export interface AgentRoundResult {
  round: Round;
  plan: DispatchPlan | null;
  planError: string | null;
  dispatches: Dispatch[];
  synthesis: SynthesisResult | null;
  coordinatorMessageId: string | null;
  pendingManualExpertIds: string[];
  awaitingApproval: boolean;
}

export class CoordinatorService {
  private readonly synthesizer: CoordinatorSynthesizer;
  private readonly memory: AgentMemoryService;

  constructor(
    private readonly deps: AppDeps,
    private readonly prompts: PromptTemplateService,
    private readonly settings: SettingsService,
    private readonly consultations: ConsultationService,
    private readonly engine: InvocationEngine,
    private readonly llm = new LlmClient(deps),
  ) {
    this.synthesizer = new CoordinatorSynthesizer(deps, prompts, this.llm, settings);
    this.memory = new AgentMemoryService(deps);
  }

  async runAgentRound(consultationId: string, userMessage: string): Promise<AgentRoundResult> {
    const consultation = this.consultations.get(consultationId);
    const coord = this.coordinatorModel();
    const roster = this.roster(consultationId);

    const plan = await this.buildPlan(consultation.sharedMaterial, userMessage, consultationId, roster, coord);
    const round = this.createRound(consultationId, userMessage);
    const effectivePlan = plan.value ? applyPlanPolicy(plan.value, roster, userMessage, round.index, this.settings.getCoordinator()) : null;
    const planMessage = this.savePlanMessage(round, plan.raw, effectivePlan, plan.error, plan.templateVersionId, plan.call);
    const plannedRound = { ...round, dispatchPlanId: planMessage.id };
    this.deps.repos.rounds.save(plannedRound);

    if (!effectivePlan) {
      return { round: plannedRound, plan: null, planError: plan.error, dispatches: [], synthesis: null, coordinatorMessageId: null, pendingManualExpertIds: [], awaitingApproval: false };
    }

    const settings = this.settings.getCoordinator();
    if (settings.showPlanBeforeExecute && !settings.autoExecutePlan) {
      this.deps.events.emit({ type: 'round.updated', consultationId, roundId: plannedRound.id });
      return { round: plannedRound, plan: effectivePlan, planError: null, dispatches: [], synthesis: null, coordinatorMessageId: null, pendingManualExpertIds: [], awaitingApproval: true };
    }
    return this.executePlan(consultation, plannedRound, userMessage, effectivePlan, plan.templateVersionId);
  }

  /** Execute a persisted, schema-validated plan after the user approves it. */
  async executePlannedRound(consultationId: string, roundId: string): Promise<AgentRoundResult> {
    const consultation = this.consultations.get(consultationId);
    const round = this.reload(roundId);
    if (round.consultationId !== consultationId) throw new ValidationError('Round does not belong to this consultation');
    if (this.deps.repos.dispatches.listByRound(roundId).length > 0 || round.coordinatorMessageId) {
      throw new ValidationError('Dispatch plan has already been executed');
    }
    const planMessage = round.dispatchPlanId ? this.deps.repos.messages.get(round.dispatchPlanId) : null;
    const parsed = dispatchPlanSchema.safeParse(planMessage?.metadata.plan);
    if (!parsed.success) throw new ValidationError('Round has no valid persisted dispatch plan');
    const human = round.humanMessageId ? this.deps.repos.messages.get(round.humanMessageId) : null;
    const templateVersionId = typeof planMessage?.metadata.templateVersionId === 'string' ? planMessage.metadata.templateVersionId : '';
    return this.executePlan(consultation, round, human?.content ?? '', parsed.data, templateVersionId);
  }

  private async executePlan(
    consultation: Consultation,
    round: Round,
    userMessage: string,
    plan: DispatchPlan,
    templateVersionId: string,
  ): Promise<AgentRoundResult> {
    const settings = this.settings.getCoordinator();
    const coord = this.coordinatorModel();
    const roster = this.roster(consultation.id);
    if (plan.strategy === 'no_call' && plan.directAnswerAllowed && settings.allowDirectAnswer) {
      const message = await this.directAnswer(round, userMessage, coord);
      this.memory.update({ consultationId: consultation.id, userGoal: consultation.originPrompt || userMessage, userMessage, roundIndex: round.index, repliedExpertIds: [], synthesis: null });
      return { round, plan, planError: null, dispatches: [], synthesis: null, coordinatorMessageId: message.id, pendingManualExpertIds: [], awaitingApproval: false };
    }

    const normalized = normalizePlan(plan, roster, userMessage);
    const dispatches = this.createDispatches(round, plan.strategy, normalized, templateVersionId);
    const note = plan.strategy === 'wrapped_broadcast' ? plan.reason : null;
    const roundBudgetUsd = consultation.perRoundBudgetUsd ?? settings.perRoundBudgetUsd;
    const concurrency = roundBudgetUsd == null ? settings.concurrencyLimit : 1;
    await mapWithConcurrency(dispatches, concurrency, (dispatch) =>
      this.engine.runDispatch(dispatch.id, { coordinatorNote: note, roundBudgetUsd }),
    );

    const pendingManualExpertIds = dispatches
      .map((d) => this.deps.repos.dispatches.get(d.id))
      .filter((d) => d?.status === 'manual_pending')
      .map((d) => d!.expertId);

    if (pendingManualExpertIds.length > 0) {
      this.deps.events.emit({ type: 'round.updated', consultationId: consultation.id, roundId: round.id });
      return { round, plan, planError: null, dispatches, synthesis: null, coordinatorMessageId: null, pendingManualExpertIds, awaitingApproval: false };
    }

    const outcome = await this.synthesizer.synthesizeRound(this.reload(round.id), userMessage, coord);
    const repliedExpertIds = this.synthesizer.collectReplies(this.reload(round.id)).map((reply) => reply.expertId);
    this.memory.update({ consultationId: consultation.id, userGoal: consultation.originPrompt || userMessage, userMessage, roundIndex: round.index, repliedExpertIds, synthesis: outcome.synthesis });
    this.deps.events.emit({ type: 'round.updated', consultationId: consultation.id, roundId: round.id });
    return { round, plan, planError: null, dispatches, synthesis: outcome.synthesis, coordinatorMessageId: outcome.message.id, pendingManualExpertIds, awaitingApproval: false };
  }

  /** Re-run synthesis after manual replies were submitted for a round. */
  async resynthesize(roundId: string): Promise<Message> {
    const round = this.reload(roundId);
    const pending = this.deps.repos.dispatches.listByRound(roundId).some((dispatch) => dispatch.status === 'manual_pending');
    if (pending) throw new ValidationError('Manual expert replies are still pending for this round');
    const human = round.humanMessageId ? this.deps.repos.messages.get(round.humanMessageId) : null;
    const outcome = await this.synthesizer.synthesizeRound(round, human?.content ?? '', this.coordinatorModel());
    const consultation = this.consultations.get(round.consultationId);
    const repliedExpertIds = this.synthesizer.collectReplies(this.reload(round.id)).map((reply) => reply.expertId);
    this.memory.update({
      consultationId: round.consultationId,
      userGoal: consultation.originPrompt || human?.content || '',
      userMessage: human?.content ?? '',
      roundIndex: round.index,
      repliedExpertIds,
      synthesis: outcome.synthesis,
    });
    return outcome.message;
  }

  private async buildPlan(
    material: string,
    userMessage: string,
    consultationId: string,
    roster: ReturnType<CoordinatorService['roster']>,
    coord: CoordinatorModel,
  ): Promise<{ value: DispatchPlan | null; error: string | null; raw: string; templateVersionId: string; call: CallAudit | null }> {
    const families = new Map(this.deps.repos.families.list().map((f) => [f.id, f]));
    const settings = this.settings.getCoordinator();
    const premiumAllowed = settings.allowPremiumAuto;
    const rendered = this.prompts.render('coordinator_plan', {
      userMessage,
      sharedMaterial: truncateMaterial(material, 8000),
      memory: JSON.stringify(this.memory.current(consultationId)),
      expertRoster: renderRoster(roster, families),
      constraints: renderConstraints(settings, premiumAllowed),
    });
    let raw = '';
    let call: CallAudit | null = null;
    try {
      const result = await this.llm.complete({ modelId: coord.modelId, channelId: coord.channelId, messages: [{ role: 'user', content: rendered.text }], consultationId });
      raw = result.text;
      call = toCallAudit(result);
    } catch (err) {
      return { value: null, error: `plan call failed: ${err instanceof Error ? err.message : String(err)}`, raw, templateVersionId: rendered.templateVersionId, call };
    }
    const parsed = await parseStructured(dispatchPlanSchema, raw, PLAN_HINT, makeRepairFn(this.llm, this.prompts, coord, consultationId));
    if (!parsed.ok) return { value: null, error: parsed.error, raw, templateVersionId: rendered.templateVersionId, call };
    return { value: parsed.value, error: null, raw, templateVersionId: rendered.templateVersionId, call };
  }

  private createDispatches(round: Round, strategy: DispatchStrategy, entries: NormalizedDispatch[], templateVersionId: string): Dispatch[] {
    const dispatches: Dispatch[] = [];
    this.deps.repos.transaction(() => {
      for (const entry of entries) {
        const branch = this.consultations.ensureBranch(round.consultationId, entry.expertId);
        this.deps.repos.messages.save({
          id: newId('msg'), consultationId: round.consultationId, branchId: branch.id, roundId: round.id,
          role: 'user', content: entry.prompt, authorExpertId: null, metadata: {}, createdAt: this.deps.clock.now(),
        });
        const dispatch: Dispatch = {
          id: newId('dsp'), consultationId: round.consultationId, roundId: round.id, branchId: branch.id, expertId: entry.expertId,
          originalUserMessage: entry.prompt, finalExpertPrompt: entry.prompt, strategy, generatedBy: 'internal_coordinator',
          promptTemplateVersionId: templateVersionId, purpose: entry.purpose || null, status: 'pending',
          createdAt: this.deps.clock.now(), updatedAt: this.deps.clock.now(),
        };
        this.deps.repos.dispatches.save(dispatch);
        dispatches.push(dispatch);
      }
    });
    return dispatches;
  }

  private async directAnswer(round: Round, userMessage: string, coord: CoordinatorModel): Promise<Message> {
    let answer: string;
    let call: CallAudit | null = null;
    try {
      const result = await this.llm.complete({ modelId: coord.modelId, channelId: coord.channelId, messages: [{ role: 'user', content: userMessage }], consultationId: round.consultationId });
      answer = result.text;
      call = toCallAudit(result);
    } catch (err) {
      answer = `Coordinator could not answer directly: ${err instanceof Error ? err.message : String(err)}`;
    }
    const message: Message = {
      id: newId('msg'), consultationId: round.consultationId, branchId: null, roundId: round.id, role: 'coordinator',
      content: answer, authorExpertId: null, metadata: { directAnswer: true, coordinatorCall: call }, createdAt: this.deps.clock.now(),
    };
    this.deps.repos.messages.save(message);
    this.deps.repos.rounds.save({ ...round, coordinatorMessageId: message.id });
    this.deps.events.emit({ type: 'message.created', consultationId: round.consultationId, branchId: null, messageId: message.id, role: 'coordinator' });
    return message;
  }

  private createRound(consultationId: string, userMessage: string): Round {
    const round: Round = {
      id: newId('rnd'), consultationId, index: this.deps.repos.rounds.nextIndex(consultationId), mode: 'agent',
      humanMessageId: null, dispatchPlanId: null, coordinatorMessageId: null, createdAt: this.deps.clock.now(),
    };
    const human: Message = {
      id: newId('msg'), consultationId, branchId: null, roundId: round.id, role: 'user', content: userMessage,
      authorExpertId: null, metadata: {}, createdAt: this.deps.clock.now(),
    };
    this.deps.repos.messages.save(human);
    round.humanMessageId = human.id;
    this.deps.repos.rounds.save(round);
    return round;
  }

  private savePlanMessage(round: Round, raw: string, plan: DispatchPlan | null, error: string | null, templateVersionId: string, call: CallAudit | null): Message {
    const message: Message = {
      id: newId('msg'), consultationId: round.consultationId, branchId: null, roundId: round.id, role: 'system',
      content: raw, authorExpertId: null, metadata: { kind: 'dispatch_plan', plan, planError: error, templateVersionId, coordinatorCall: call }, createdAt: this.deps.clock.now(),
    };
    this.deps.repos.messages.save(message);
    return message;
  }

  private roster(consultationId: string) {
    return this.deps.repos.consultations
      .listExperts(consultationId)
      .map((m) => this.deps.repos.experts.get(m.expertId))
      .filter((e): e is NonNullable<typeof e> => e != null && e.enabled);
  }

  private coordinatorModel(): CoordinatorModel {
    const settings = this.settings.getCoordinator();
    if (!settings.coordinatorModelId) throw new ValidationError('Coordinator model is not configured (set coordinator.coordinatorModelId)');
    return { modelId: settings.coordinatorModelId, channelId: settings.coordinatorChannelId };
  }

  private reload(roundId: string): Round {
    const round = this.deps.repos.rounds.get(roundId);
    if (!round) throw new NotFoundError('Round', roundId);
    return round;
  }
}
