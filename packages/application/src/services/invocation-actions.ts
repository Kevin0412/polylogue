import { NotFoundError, ValidationError } from '@polylogue/shared';
import type { Invocation } from '@polylogue/domain';
import { isTerminal } from '@polylogue/domain';
import type { AppDeps } from './deps.ts';
import type { SettingsService } from './settings-service.ts';
import type { InvocationEngine, RunDispatchOptions } from './invocation-engine.ts';
import { InvocationWriter } from './invocation-writer.ts';

/**
 * User-triggered actions on invocations/dispatches: retry, try-next-channel,
 * cancel, force-manual, and manual reply. Kept separate from the engine so the
 * engine reads as pure routing.
 */
export class InvocationActions {
  private readonly writer: InvocationWriter;

  constructor(
    private readonly deps: AppDeps,
    private readonly engine: InvocationEngine,
    private readonly settings: SettingsService,
  ) {
    this.writer = new InvocationWriter(deps);
  }

  /** Re-run a dispatch's whole route chain. */
  retry(invocationId: string, options: RunDispatchOptions = {}): Promise<Invocation | null> {
    const invocation = this.requireInvocation(invocationId);
    return this.engine.runDispatch(invocation.dispatchId, options);
  }

  /** Re-run a dispatch skipping the channel that just failed. */
  fallback(invocationId: string): Promise<Invocation | null> {
    const invocation = this.requireInvocation(invocationId);
    return this.engine.runDispatch(invocation.dispatchId, {
      skipChannelIds: invocation.channelId ? [invocation.channelId] : [],
    });
  }

  /** Cancel an invocation. Marks the dispatch skipped if nothing succeeded. */
  cancel(invocationId: string): Invocation {
    const invocation = this.requireInvocation(invocationId);
    if (isTerminal(invocation.status) && invocation.status !== 'waiting_manual') return invocation;
    const updated = { ...invocation, status: 'cancelled' as const, completedAt: this.deps.clock.now() };
    this.writer.save(updated);
    const dispatch = this.deps.repos.dispatches.get(invocation.dispatchId);
    if (dispatch) {
      const anyDone = this.deps.repos.invocations.listByDispatch(dispatch.id).some((i) => i.status === 'completed');
      if (!anyDone) this.writer.updateDispatch(dispatch, 'skipped');
    }
    return updated;
  }

  /** Convert a dispatch to manual web import so the UI shows a copyable prompt. */
  forceManual(dispatchId: string): Invocation {
    const dispatch = this.deps.repos.dispatches.get(dispatchId);
    if (!dispatch) throw new NotFoundError('Dispatch', dispatchId);
    const manualChannel = this.deps.repos.channels.list().find((c) => c.adapterType === 'manual' && c.enabled);
    if (!manualChannel) throw new ValidationError('No enabled manual channel configured');
    const attempt = this.deps.repos.invocations.listByDispatch(dispatchId).length + 1;
    const invocation: Invocation = {
      ...this.writer.blankInvocation(dispatch, attempt, dispatch.finalExpertPrompt),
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

  private requireInvocation(invocationId: string): Invocation {
    const invocation = this.deps.repos.invocations.get(invocationId);
    if (!invocation) throw new NotFoundError('Invocation', invocationId);
    return invocation;
  }
}
