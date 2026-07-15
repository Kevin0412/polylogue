import { newId } from '@polylogue/shared';
import type {
  Branch,
  ChannelInstance,
  Consultation,
  Dispatch,
  ErrorClass,
  ExpertProfile,
  Invocation,
  ModelProfile,
} from '@polylogue/domain';
import { statusForErrorClass } from '@polylogue/domain';
import type { ChannelRuntimeConfig, ModelRuntimeSpec } from '../ports/adapter.ts';
import type { AppDeps } from './deps.ts';

/**
 * All invocation/message/usage/dispatch persistence and progress-event emission
 * for the engine. Keeping it separate lets the engine read as pure routing logic.
 */
export class InvocationWriter {
  constructor(private readonly deps: AppDeps) {}

  blankInvocation(dispatch: Dispatch, attempt: number, actualPrompt: string): Invocation {
    return {
      id: newId('inv'),
      dispatchId: dispatch.id,
      consultationId: dispatch.consultationId,
      expertId: dispatch.expertId,
      modelId: null,
      channelId: null,
      attempt,
      actualPrompt,
      requestMetadata: {},
      providerSessionId: null,
      status: 'queued',
      rawResponse: null,
      parsedResponse: null,
      partialOutput: null,
      usage: null,
      estimatedCost: null,
      costType: 'unknown',
      rawError: null,
      errorClass: 'none',
      startedAt: null,
      completedAt: null,
      createdAt: this.deps.clock.now(),
    };
  }

  newInvocation(
    dispatch: Dispatch,
    channel: ChannelInstance,
    model: ModelProfile,
    attempt: number,
    actualPrompt: string,
    session: string | null,
  ): Invocation {
    return {
      ...this.blankInvocation(dispatch, attempt, actualPrompt),
      modelId: model.id,
      channelId: channel.id,
      requestMetadata: {
        adapterType: channel.adapterType,
        channelLabel: channel.label,
        providerModelId: model.providerModelId,
        hasSecret: this.deps.secrets.has(channel.secretRef),
      },
      providerSessionId: session,
      status: 'running',
      startedAt: this.deps.clock.now(),
    };
  }

  recordFailure(
    dispatch: Dispatch,
    channel: ChannelInstance | null,
    model: ModelProfile | null,
    attempt: number,
    actualPrompt: string,
    errorClass: ErrorClass,
    message: string,
  ): Invocation {
    const now = this.deps.clock.now();
    const invocation: Invocation = {
      ...this.blankInvocation(dispatch, attempt, actualPrompt),
      modelId: model?.id ?? null,
      channelId: channel?.id ?? null,
      status: statusForErrorClass(errorClass),
      rawError: message,
      errorClass,
      startedAt: now,
      completedAt: now,
    };
    this.save(invocation);
    return invocation;
  }

  save(invocation: Invocation): void {
    this.deps.repos.invocations.save(invocation);
    this.deps.events.emit({
      type: 'invocation.updated',
      consultationId: invocation.consultationId,
      dispatchId: invocation.dispatchId,
      invocationId: invocation.id,
      expertId: invocation.expertId,
      status: invocation.status,
    });
  }

  appendChunk(consultationId: string, invocationId: string, seq: number, delta: string): void {
    this.deps.repos.invocations.appendChunk({ id: newId('chk'), invocationId, seq, delta, createdAt: this.deps.clock.now() });
    this.deps.events.emit({ type: 'invocation.chunk', consultationId, invocationId, seq, delta });
  }

  saveChannelSession(consultation: Consultation, branch: Branch, channel: ChannelInstance, providerSessionId: string): void {
    this.deps.repos.channelSessions.save({
      id: newId('sess'),
      consultationId: consultation.id,
      branchId: branch.id,
      channelId: channel.id,
      providerSessionId,
      updatedAt: this.deps.clock.now(),
    });
  }

  appendAssistant(consultation: Consultation, branch: Branch, dispatch: Dispatch, expert: ExpertProfile, text: string): void {
    const message = {
      id: newId('msg'),
      consultationId: consultation.id,
      branchId: branch.id,
      roundId: dispatch.roundId,
      role: 'assistant' as const,
      content: text,
      authorExpertId: expert.id,
      metadata: { dispatchId: dispatch.id },
      createdAt: this.deps.clock.now(),
    };
    this.deps.repos.messages.save(message);
    this.deps.events.emit({
      type: 'message.created',
      consultationId: consultation.id,
      branchId: branch.id,
      messageId: message.id,
      role: 'assistant',
    });
  }

  recordUsage(invocation: Invocation, currency: string): void {
    this.deps.repos.usage.save({
      id: newId('use'),
      consultationId: invocation.consultationId,
      invocationId: invocation.id,
      expertId: invocation.expertId,
      modelId: invocation.modelId,
      channelId: invocation.channelId,
      costType: invocation.costType,
      inputTokens: invocation.usage?.inputTokens ?? null,
      outputTokens: invocation.usage?.outputTokens ?? null,
      totalTokens: invocation.usage?.totalTokens ?? null,
      estimatedCost: invocation.estimatedCost,
      currency,
      createdAt: this.deps.clock.now(),
    });
  }

  updateDispatch(dispatch: Dispatch, status: Dispatch['status']): void {
    const updated = { ...dispatch, status, updatedAt: this.deps.clock.now() };
    this.deps.repos.dispatches.save(updated);
    this.deps.events.emit({ type: 'dispatch.updated', consultationId: dispatch.consultationId, dispatchId: dispatch.id, status });
  }

  emitManualPending(consultationId: string, dispatchId: string, expertId: string): void {
    this.deps.events.emit({ type: 'manual.pending', consultationId, dispatchId, expertId });
  }

  modelSpec(model: ModelProfile): ModelRuntimeSpec {
    return {
      modelId: model.id,
      providerModelId: model.providerModelId,
      contextLimit: model.contextLimit,
      outputLimit: model.outputLimit,
      capabilities: model.capabilities,
      costTier: model.costTier,
      inputPricePerMToken: model.inputPricePerMToken,
      outputPricePerMToken: model.outputPricePerMToken,
    };
  }

  channelConfig(channel: ChannelInstance, defaultTimeoutMs: number): ChannelRuntimeConfig {
    return {
      channelId: channel.id,
      adapterType: channel.adapterType,
      baseUrl: channel.baseUrl,
      secret: this.deps.secrets.resolve(channel.secretRef),
      cliBinary: channel.cliBinary,
      cliArgs: channel.cliArgs,
      capabilities: channel.capabilities,
      vendorMetadata: channel.vendorMetadata,
      defaultTimeoutMs,
    };
  }
}
