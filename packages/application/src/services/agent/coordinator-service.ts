import { newId, NotFoundError, ValidationError, mapWithConcurrency } from '@polylogue/shared';
import type { Dispatch, DispatchPlan, DispatchStrategy, Message, Round, SynthesisResult } from '@polylogue/domain';
import { dispatchPlanSchema } from '@polylogue/domain';
import type { AppDeps } from '../deps.ts';
import type { PromptTemplateService } from '../../prompts/prompt-service.ts';
import type { SettingsService } from '../settings-service.ts';
import type { ConsultationService } from '../consultation-service.ts';
import type { InvocationEngine } from '../invocation-engine.ts';
import { LlmClient } from './llm-client.ts';
import { CoordinatorSynthesizer } from './coordinator-synthesizer.ts';
import { AgentMemoryService } from './memory-service.ts';
import { makeRepairFn, type CoordinatorModel } from './repair.ts';
import { parseStructured } from './structured.ts';
import { renderConstraints, renderRoster, truncateMaterial } from './coordinator-context.ts';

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
}

interface NormalizedDispatch {
  expertId: string;
  prompt: string;
  purpose: string;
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
    const planMessage = this.savePlanMessage(round, plan.raw, plan.value, plan.error);
    this.deps.repos.rounds.save({ ...round, dispatchPlanId: planMessage.id });

    if (!plan.value) {
      return { round, plan: null, planError: plan.error, dispatches: [], synthesis: null, coordinatorMessageId: null, pendingManualExpertIds: [] };
    }

    const settings = this.settings.getCoordinator();
    if (plan.value.strategy === 'no_call' && plan.value.directAnswerAllowed && settings.allowDirectAnswer) {
      const message = await this.directAnswer(round, userMessage, coord);
      this.memory.update({ consultationId, userGoal: consultation.originPrompt || userMessage, userMessage, roundIndex: round.index, repliedExpertIds: [], synthesis: null });
      return { round, plan: plan.value, planError: null, dispatches: [], synthesis: null, coordinatorMessageId: message.id, pendingManualExpertIds: [] };
    }

    const normalized = this.normalize(plan.value, roster, userMessage);
    const dispatches = this.createDispatches(round, plan.value.strategy, normalized, plan.templateVersionId);
    const note = plan.value.strategy === 'wrapped_broadcast' ? plan.value.reason : null;
    await mapWithConcurrency(dispatches, settings.concurrencyLimit, (d) => this.engine.runDispatch(d.id, { coordinatorNote: note }));

    const outcome = await this.synthesizer.synthesizeRound(this.reload(round.id), userMessage, coord);
    const repliedExpertIds = this.synthesizer.collectReplies(this.reload(round.id)).map((r) => r.expertId);
    this.memory.update({ consultationId, userGoal: consultation.originPrompt || userMessage, userMessage, roundIndex: round.index, repliedExpertIds, synthesis: outcome.synthesis });

    const pendingManualExpertIds = dispatches
      .map((d) => this.deps.repos.dispatches.get(d.id))
      .filter((d) => d?.status === 'manual_pending')
      .map((d) => d!.expertId);

    this.deps.events.emit({ type: 'round.updated', consultationId, roundId: round.id });
    return { round, plan: plan.value, planError: null, dispatches, synthesis: outcome.synthesis, coordinatorMessageId: outcome.message.id, pendingManualExpertIds };
  }

  /** Re-run synthesis after manual replies were submitted for a round. */
  async resynthesize(roundId: string): Promise<Message> {
    const round = this.reload(roundId);
    const human = round.humanMessageId ? this.deps.repos.messages.get(round.humanMessageId) : null;
    const outcome = await this.synthesizer.synthesizeRound(round, human?.content ?? '', this.coordinatorModel());
    return outcome.message;
  }

  private async buildPlan(
    material: string,
    userMessage: string,
    consultationId: string,
    roster: ReturnType<CoordinatorService['roster']>,
    coord: CoordinatorModel,
  ): Promise<{ value: DispatchPlan | null; error: string | null; raw: string; templateVersionId: string }> {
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
    try {
      raw = (await this.llm.complete({ modelId: coord.modelId, channelId: coord.channelId, messages: [{ role: 'user', content: rendered.text }] })).text;
    } catch (err) {
      return { value: null, error: `plan call failed: ${err instanceof Error ? err.message : String(err)}`, raw, templateVersionId: rendered.templateVersionId };
    }
    const parsed = await parseStructured(dispatchPlanSchema, raw, PLAN_HINT, makeRepairFn(this.llm, this.prompts, coord));
    if (!parsed.ok) return { value: null, error: parsed.error, raw, templateVersionId: rendered.templateVersionId };
    return { value: parsed.value, error: null, raw, templateVersionId: rendered.templateVersionId };
  }

  private normalize(plan: DispatchPlan, roster: ReturnType<CoordinatorService['roster']>, userMessage: string): NormalizedDispatch[] {
    const settings = this.settings.getCoordinator();
    const validIds = new Set(roster.map((e) => e.id));
    let entries = plan.dispatches.filter((d) => validIds.has(d.expertId));
    if (entries.length === 0 && plan.strategy !== 'specialized') {
      entries = roster.slice(0, settings.maxExperts).map((e) => ({ expertId: e.id, prompt: userMessage, purpose: '', expectsNovelPerspective: true }));
    }
    entries = entries.slice(0, settings.maxExperts);
    // Verbatim/wrapped MUST send the user's exact words — never the model's rewrite.
    const verbatim = plan.strategy === 'verbatim_broadcast' || plan.strategy === 'wrapped_broadcast';
    return entries.map((d) => ({ expertId: d.expertId, prompt: verbatim ? userMessage : d.prompt, purpose: d.purpose }));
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
    try {
      answer = (await this.llm.complete({ modelId: coord.modelId, channelId: coord.channelId, messages: [{ role: 'user', content: userMessage }] })).text;
    } catch (err) {
      answer = `Coordinator could not answer directly: ${err instanceof Error ? err.message : String(err)}`;
    }
    const message: Message = {
      id: newId('msg'), consultationId: round.consultationId, branchId: null, roundId: round.id, role: 'coordinator',
      content: answer, authorExpertId: null, metadata: { directAnswer: true }, createdAt: this.deps.clock.now(),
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

  private savePlanMessage(round: Round, raw: string, plan: DispatchPlan | null, error: string | null): Message {
    const message: Message = {
      id: newId('msg'), consultationId: round.consultationId, branchId: null, roundId: round.id, role: 'system',
      content: raw, authorExpertId: null, metadata: { kind: 'dispatch_plan', plan, planError: error }, createdAt: this.deps.clock.now(),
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
