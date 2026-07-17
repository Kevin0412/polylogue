import { NotFoundError, toErrorMessage } from '@polylogue/shared';
import type {
  Branch,
  ChannelInstance,
  Consultation,
  Dispatch,
  ErrorClass,
  ExpertProfile,
  ExpertRoute,
  Invocation,
  ModelProfile,
} from '@polylogue/domain';
import { allowsAutoFallback, statusForErrorClass } from '@polylogue/domain';
import type { AdapterRequest } from '../ports/adapter.ts';
import { AdapterInvocationError } from '../ports/adapter.ts';
import type { AppDeps } from './deps.ts';
import type { SettingsService } from './settings-service.ts';
import type { PromptTemplateService } from '../prompts/prompt-service.ts';
import { ContextBuilder, estimateContextTokens, type BuiltContext } from './context-builder.ts';
import { checkPreconditions, planRoutes } from './routing.ts';
import { estimateCost } from './cost.ts';
import { InvocationWriter } from './invocation-writer.ts';
import { buildRequestAudit, lastUserContent, safeStringify } from './invocation-audit.ts';

export interface RunDispatchOptions {
  coordinatorNote?: string | null;
  stream?: boolean;
  signal?: AbortSignal;
  /** Channels to skip (used by the "try next channel" fallback action). */
  skipChannelIds?: string[];
  /** Agent-level budget override; consultation-specific budgets take precedence. */
  roundBudgetUsd?: number | null;
}

interface AttemptOutcome {
  invocation: Invocation;
  stop: boolean;
}

interface AttemptContext {
  dispatch: Dispatch;
  consultation: Consultation;
  branch: Branch;
  expert: ExpertProfile;
  route: ExpertRoute;
  channel: ChannelInstance;
  model: ModelProfile;
  context: BuiltContext;
  actualPrompt: string;
  attempt: number;
}

/**
 * Executes a single dispatch through its expert's route chain. Never throws for an
 * expected failure — it records a terminal invocation and returns it, so one
 * expert's failure cannot break a broadcast. Auto-fallback fires only for safe,
 * definite errors; uncertain errors stop and wait for the user's decision (§4.2).
 */
export class InvocationEngine {
  private readonly contextBuilder: ContextBuilder;
  private readonly writer: InvocationWriter;

  constructor(
    private readonly deps: AppDeps,
    private readonly prompts: PromptTemplateService,
    private readonly settings: SettingsService,
  ) {
    this.contextBuilder = new ContextBuilder(deps.repos.messages, deps.repos.attachments, deps.repos.analysis);
    this.writer = new InvocationWriter(deps);
  }

  async runDispatch(dispatchId: string, options: RunDispatchOptions = {}): Promise<Invocation | null> {
    const { repos } = this.deps;
    const dispatch = repos.dispatches.get(dispatchId);
    if (!dispatch) throw new NotFoundError('Dispatch', dispatchId);
    const expert = repos.experts.get(dispatch.expertId);
    const branch = repos.branches.get(dispatch.branchId);
    const consultation = repos.consultations.get(dispatch.consultationId);
    if (!expert || !branch || !consultation) {
      this.writer.updateDispatch(dispatch, 'failed');
      return null;
    }

    const general = this.settings.getGeneral();
    const premiumAllowed = consultation.premiumEnabled || general.allowAutoPremium;
    const skip = new Set(options.skipChannelIds ?? []);
    const routes = planRoutes(expert, { premiumAllowed }).filter((r) => !skip.has(r.channelId));

    const wrapper = this.prompts.getActiveVersion('expert_prompt_wrapper').version;
    const wrapperContent = wrapper.content;
    const context = this.contextBuilder.build({
      consultation,
      expert,
      branchId: branch.id,
      noteForLastUserTurn: options.coordinatorNote ?? null,
      wrapperContent,
      policy: {
        recentMessages: general.contextRecentMessages,
        historyTokenBudget: general.contextHistoryTokenBudget,
        includeBranchDigest: general.contextIncludeBranchDigest,
      },
    });
    const actualPrompt = lastUserContent(context.messages);
    const estimatedInputTokens = estimateContextTokens(context);

    let last: Invocation | null = null;
    let attempt = 0;
    for (const route of routes) {
      attempt += 1;
      const channel = repos.channels.get(route.channelId);
      const model = repos.models.get(route.modelId);
      const requestAudit = buildRequestAudit(context, estimatedInputTokens, model, wrapper.id);
      if (model && model.contextLimit > 0 && estimatedInputTokens + model.outputLimit > model.contextLimit) {
        const message = `estimated context ${estimatedInputTokens} input + ${model.outputLimit} output exceeds model limit ${model.contextLimit}`;
        last = this.writer.recordFailure(dispatch, channel, model, attempt, actualPrompt, 'config_error', message, requestAudit);
        continue;
      }
      if (route.costTier === 'premium' && this.budgetReached(consultation, dispatch.roundId, options.roundBudgetUsd)) {
        last = this.writer.recordFailure(dispatch, channel, model, attempt, actualPrompt, 'config_error', 'premium budget limit reached before dispatch', requestAudit);
        continue;
      }
      const hasAdapter = channel ? this.deps.adapters.has(channel.adapterType) : false;
      const pre = checkPreconditions({
        adapterType: channel?.adapterType ?? 'openai_compatible',
        channel,
        model,
        requiresImages: context.requiresImages,
        hasAdapter,
        secrets: this.deps.secrets,
      });
      if (!pre.ok) {
        last = this.writer.recordFailure(dispatch, channel, model, attempt, actualPrompt, pre.errorClass ?? 'config_error', pre.message ?? '', requestAudit);
        continue; // pre-send failure → always safe to advance
      }
      const outcome = await this.attemptRoute(
        { dispatch, consultation, branch, expert, route, channel: channel!, model: model!, context, actualPrompt, attempt },
        options,
        wrapper.id,
        requestAudit,
      );
      last = outcome.invocation;
      if (outcome.stop) return last;
    }

    const manual = this.tryManualFallback(
      dispatch,
      actualPrompt,
      attempt,
      buildRequestAudit(context, estimatedInputTokens, null, wrapper.id),
    );
    if (manual) return manual;
    this.writer.updateDispatch(dispatch, 'failed');
    return last;
  }

  private async attemptRoute(
    ctx: AttemptContext,
    options: RunDispatchOptions,
    promptTemplateVersionId: string,
    requestMetadata: Record<string, unknown>,
  ): Promise<AttemptOutcome> {
    const { repos, clock } = this.deps;
    const { dispatch, consultation, branch, expert, route, channel, model, context, actualPrompt, attempt } = ctx;
    const session = repos.channelSessions.get(branch.id, channel.id)?.providerSessionId ?? null;
    const general = this.settings.getGeneral();

    let invocation = this.writer.newInvocation(
      dispatch,
      channel,
      model,
      attempt,
      actualPrompt,
      session,
      promptTemplateVersionId,
      requestMetadata,
    );
    this.writer.save(invocation);

    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, general.defaultTimeoutMs);
    if (options.signal) options.signal.addEventListener('abort', () => controller.abort(), { once: true });

    let partial = '';
    let seq = 0;
    let streaming = false;
    // Stream by default whenever the channel can — the UI renders deltas live.
    const streamable = (options.stream ?? true) && channel.capabilities.streaming;
    const onChunk = (delta: string, kind: 'text' | 'reasoning' = 'text'): void => {
      seq += 1;
      if (kind === 'text') partial += delta; // partial output must never include chain-of-thought
      this.writer.appendChunk(consultation.id, invocation.id, seq, delta, kind);
      if (!streaming) {
        streaming = true;
        invocation = { ...invocation, status: 'streaming' };
        this.writer.save(invocation);
      }
    };

    try {
      const request: AdapterRequest = {
        messages: context.messages,
        model: this.writer.modelSpec(model),
        channel: this.writer.channelConfig(channel, general.defaultTimeoutMs),
        stream: streamable,
        timeoutMs: general.defaultTimeoutMs,
        providerSessionId: session,
        expertSeed: dispatch.expertId,
        onChunk: streamable ? onChunk : undefined,
        signal: controller.signal,
      };
      const result = await this.deps.adapters.get(channel.adapterType).invoke(request);
      clearTimeout(timer);

      if (result.status === 'manual_required') {
        invocation = { ...invocation, status: 'waiting_manual', costType: result.costType, completedAt: clock.now() };
        this.writer.save(invocation);
        this.writer.updateDispatch(dispatch, 'manual_pending');
        this.writer.emitManualPending(consultation.id, dispatch.id, expert.id);
        return { invocation, stop: true };
      }

      const estimated = result.estimatedCost ?? estimateCost(result.usage, model, result.costType);
      invocation = {
        ...invocation,
        status: 'completed',
        rawResponse: safeStringify(result.raw),
        parsedResponse: result.text,
        partialOutput: partial || null,
        usage: result.usage,
        estimatedCost: estimated,
        costType: result.costType,
        providerSessionId: result.providerSessionId ?? session,
        completedAt: clock.now(),
      };
      this.writer.save(invocation);
      if (result.providerSessionId) this.writer.saveChannelSession(consultation, branch, channel, result.providerSessionId);
      this.writer.appendAssistant(consultation, branch, dispatch, expert, result.text, result.reasoningText);
      this.writer.recordUsage(invocation, general.costCurrency);
      this.writer.updateDispatch(dispatch, 'completed');
      return { invocation, stop: true };
    } catch (err) {
      clearTimeout(timer);
      let errorClass: ErrorClass = err instanceof AdapterInvocationError ? err.errorClass : 'uncertain';
      const partialOut = err instanceof AdapterInvocationError ? err.partialOutput ?? (partial || null) : partial || null;
      if (timedOut) errorClass = 'timeout';
      invocation = {
        ...invocation,
        status: statusForErrorClass(errorClass),
        rawError: toErrorMessage(err),
        errorClass,
        partialOutput: partialOut,
        completedAt: clock.now(),
      };
      this.writer.save(invocation);
      if (allowsAutoFallback(errorClass) && route.allowAutoFallback) return { invocation, stop: false };
      this.writer.updateDispatch(dispatch, 'failed');
      return { invocation, stop: true };
    }
  }

  private tryManualFallback(
    dispatch: Dispatch,
    actualPrompt: string,
    attempt: number,
    requestMetadata: Record<string, unknown>,
  ): Invocation | null {
    if (!this.settings.getGeneral().manualFallbackEnabled) return null;
    const manualChannel = this.deps.repos.channels.list().find((c) => c.adapterType === 'manual' && c.enabled);
    if (!manualChannel) return null;
    const invocation: Invocation = {
      ...this.writer.blankInvocation(dispatch, attempt + 1, actualPrompt, requestMetadata),
      channelId: manualChannel.id,
      status: 'waiting_manual',
      costType: 'manual',
    };
    this.writer.save(invocation);
    this.writer.updateDispatch(dispatch, 'manual_pending');
    this.writer.emitManualPending(dispatch.consultationId, dispatch.id, dispatch.expertId);
    return invocation;
  }

  private budgetReached(consultation: Consultation, roundId: string, roundBudgetOverride?: number | null): boolean {
    const invocations = this.deps.repos.invocations
      .listByConsultation(consultation.id)
      .filter((invocation) => invocation.status === 'completed');
    const spent = (items: Invocation[]): number => items.reduce((sum, item) => sum + (item.estimatedCost ?? 0), 0);
    if (consultation.perConsultationBudgetUsd != null && spent(invocations) >= consultation.perConsultationBudgetUsd) return true;
    const roundBudget = consultation.perRoundBudgetUsd ?? roundBudgetOverride;
    if (roundBudget == null) return false;
    const roundDispatchIds = new Set(this.deps.repos.dispatches.listByRound(roundId).map((dispatch) => dispatch.id));
    return spent(invocations.filter((invocation) => roundDispatchIds.has(invocation.dispatchId))) >= roundBudget;
  }

}
