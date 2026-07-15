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
import type { AdapterMessage, AdapterRequest } from '../ports/adapter.ts';
import { AdapterInvocationError } from '../ports/adapter.ts';
import type { AppDeps } from './deps.ts';
import type { SettingsService } from './settings-service.ts';
import type { PromptTemplateService } from '../prompts/prompt-service.ts';
import { ContextBuilder, type BuiltContext } from './context-builder.ts';
import { checkPreconditions, planRoutes } from './routing.ts';
import { estimateCost } from './cost.ts';
import { InvocationWriter } from './invocation-writer.ts';

export interface RunDispatchOptions {
  coordinatorNote?: string | null;
  stream?: boolean;
  signal?: AbortSignal;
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

function lastUserContent(messages: AdapterMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i]?.role === 'user') return messages[i]!.content;
  }
  return '';
}

function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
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
    this.contextBuilder = new ContextBuilder(deps.repos.messages, deps.repos.attachments);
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
    const routes = planRoutes(expert, { premiumAllowed });

    const wrapperContent = this.prompts.getActiveVersion('expert_prompt_wrapper').version.content;
    const context = this.contextBuilder.build({
      consultation,
      expert,
      branchId: branch.id,
      noteForLastUserTurn: options.coordinatorNote ?? null,
      wrapperContent,
    });
    const actualPrompt = lastUserContent(context.messages);

    let last: Invocation | null = null;
    let attempt = 0;
    for (const route of routes) {
      attempt += 1;
      const channel = repos.channels.get(route.channelId);
      const model = repos.models.get(route.modelId);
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
        last = this.writer.recordFailure(dispatch, channel, model, attempt, actualPrompt, pre.errorClass ?? 'config_error', pre.message ?? '');
        continue; // pre-send failure → always safe to advance
      }
      const outcome = await this.attemptRoute(
        { dispatch, consultation, branch, expert, route, channel: channel!, model: model!, context, actualPrompt, attempt },
        options,
      );
      last = outcome.invocation;
      if (outcome.stop) return last;
    }

    const manual = this.tryManualFallback(dispatch, actualPrompt, attempt);
    if (manual) return manual;
    this.writer.updateDispatch(dispatch, 'failed');
    return last;
  }

  private async attemptRoute(ctx: AttemptContext, options: RunDispatchOptions): Promise<AttemptOutcome> {
    const { repos, clock } = this.deps;
    const { dispatch, consultation, branch, expert, route, channel, model, context, actualPrompt, attempt } = ctx;
    const session = repos.channelSessions.get(branch.id, channel.id)?.providerSessionId ?? null;
    const general = this.settings.getGeneral();

    let invocation = this.writer.newInvocation(dispatch, channel, model, attempt, actualPrompt, session);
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
    const streamable = (options.stream ?? false) && channel.capabilities.streaming;
    const onChunk = (delta: string): void => {
      seq += 1;
      partial += delta;
      this.writer.appendChunk(consultation.id, invocation.id, seq, delta);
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
      this.writer.appendAssistant(consultation, branch, dispatch, expert, result.text);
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

  private tryManualFallback(dispatch: Dispatch, actualPrompt: string, attempt: number): Invocation | null {
    if (!this.settings.getGeneral().manualFallbackEnabled) return null;
    const manualChannel = this.deps.repos.channels.list().find((c) => c.adapterType === 'manual' && c.enabled);
    if (!manualChannel) return null;
    const invocation: Invocation = {
      ...this.writer.blankInvocation(dispatch, attempt + 1, actualPrompt),
      channelId: manualChannel.id,
      status: 'waiting_manual',
      costType: 'manual',
    };
    this.writer.save(invocation);
    this.writer.updateDispatch(dispatch, 'manual_pending');
    this.writer.emitManualPending(dispatch.consultationId, dispatch.id, dispatch.expertId);
    return invocation;
  }

  /** Complete a pending manual dispatch with a human-entered reply. */
  submitManualReply(dispatchId: string, text: string): Invocation {
    const { repos, clock } = this.deps;
    const dispatch = repos.dispatches.get(dispatchId);
    if (!dispatch) throw new NotFoundError('Dispatch', dispatchId);
    const branch = repos.branches.get(dispatch.branchId);
    const consultation = repos.consultations.get(dispatch.consultationId);
    const expert = repos.experts.get(dispatch.expertId);
    if (!branch || !consultation || !expert) throw new NotFoundError('Dispatch context', dispatchId);

    const existing = repos.invocations.listByDispatch(dispatchId);
    const pending = existing.find((inv) => inv.status === 'waiting_manual');
    const base = pending ?? this.writer.blankInvocation(dispatch, existing.length + 1, dispatch.finalExpertPrompt);
    const invocation: Invocation = {
      ...base,
      status: 'completed',
      rawResponse: text,
      parsedResponse: text,
      costType: 'manual',
      startedAt: base.startedAt ?? clock.now(),
      completedAt: clock.now(),
    };
    this.writer.save(invocation);
    this.writer.appendAssistant(consultation, branch, dispatch, expert, text);
    this.writer.recordUsage(invocation, this.settings.getGeneral().costCurrency);
    this.writer.updateDispatch(dispatch, 'completed');
    return invocation;
  }
}
