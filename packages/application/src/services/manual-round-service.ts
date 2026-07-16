import { newId, NotFoundError, mapWithConcurrency } from '@polylogue/shared';
import type {
  Dispatch,
  DispatchGeneratedBy,
  DispatchStrategy,
  Invocation,
  Message,
  Round,
} from '@polylogue/domain';
import type { AppDeps } from './deps.ts';
import type { ConsultationService } from './consultation-service.ts';
import type { InvocationEngine } from './invocation-engine.ts';
import type { SettingsService } from './settings-service.ts';

export interface ManualDispatchInput {
  expertId: string;
  prompt: string;
  purpose?: string | null;
}

export interface BroadcastParams {
  dispatches: ManualDispatchInput[];
  strategy?: DispatchStrategy;
  note?: string | null;
  stream?: boolean;
  generatedBy?: DispatchGeneratedBy;
}

export interface RoundResult {
  round: Round;
  dispatches: Dispatch[];
  invocations: Array<Invocation | null>;
}

/**
 * Manual mode: the human decides who to call and with what prompt. Every expert
 * keeps an independent branch. Verbatim/wrapped broadcasts share the exact user
 * text; specialized/single dispatches carry per-expert prompts.
 */
export class ManualRoundService {
  constructor(
    private readonly deps: AppDeps,
    private readonly consultations: ConsultationService,
    private readonly engine: InvocationEngine,
    private readonly settings: SettingsService,
  ) {}

  async broadcast(consultationId: string, params: BroadcastParams): Promise<RoundResult> {
    const { repos, clock } = this.deps;
    const consultation = this.consultations.get(consultationId);
    if (params.dispatches.length === 0) throw new NotFoundError('dispatch targets');

    const strategy: DispatchStrategy = params.strategy ?? (params.dispatches.length === 1 ? 'single' : 'verbatim_broadcast');
    const generatedBy = params.generatedBy ?? 'human';
    const prompts = params.dispatches.map((d) => d.prompt);
    const allSame = prompts.every((p) => p === prompts[0]);

    const round: Round = {
      id: newId('rnd'),
      consultationId,
      index: repos.rounds.nextIndex(consultationId),
      mode: 'manual',
      humanMessageId: null,
      dispatchPlanId: null,
      coordinatorMessageId: null,
      createdAt: clock.now(),
    };

    const dispatches: Dispatch[] = [];
    repos.transaction(() => {
      // A representative human message for the round header (verbatim/wrapped only).
      if (allSame) {
        const human = this.humanMessage(consultationId, round.id, prompts[0] ?? '');
        repos.messages.save(human);
        round.humanMessageId = human.id;
      }
      repos.rounds.save(round);

      for (const input of params.dispatches) {
        const branch = this.consultations.ensureBranch(consultationId, input.expertId);
        const userMessage = this.humanMessage(consultationId, round.id, input.prompt, branch.id);
        repos.messages.save(userMessage);
        const dispatch: Dispatch = {
          id: newId('dsp'),
          consultationId,
          roundId: round.id,
          branchId: branch.id,
          expertId: input.expertId,
          originalUserMessage: input.prompt,
          finalExpertPrompt: input.prompt,
          strategy,
          generatedBy,
          promptTemplateVersionId: null,
          purpose: input.purpose ?? null,
          status: 'pending',
          createdAt: clock.now(),
          updatedAt: clock.now(),
        };
        repos.dispatches.save(dispatch);
        dispatches.push(dispatch);
      }
    });
    this.deps.events.emit({ type: 'round.updated', consultationId, roundId: round.id });

    const note = strategy === 'wrapped_broadcast' ? params.note ?? null : null;
    // Serialize budgeted rounds so a completed premium call can stop the next
    // queued premium call before it starts.
    const concurrency = consultation.perRoundBudgetUsd == null ? this.settings.getGeneral().maxConcurrency : 1;
    const invocations = await mapWithConcurrency(dispatches, concurrency, (dispatch) =>
      this.engine.runDispatch(dispatch.id, { coordinatorNote: note, stream: params.stream }),
    );

    return { round, dispatches, invocations };
  }

  /** Follow up with a single expert in its own branch (multi-turn). */
  async askExpert(consultationId: string, expertId: string, prompt: string, stream = false): Promise<RoundResult> {
    return this.broadcast(consultationId, {
      dispatches: [{ expertId, prompt }],
      strategy: 'single',
      stream,
    });
  }

  private humanMessage(consultationId: string, roundId: string, content: string, branchId: string | null = null): Message {
    return {
      id: newId('msg'),
      consultationId,
      branchId,
      roundId,
      role: 'user',
      content,
      authorExpertId: null,
      metadata: {},
      createdAt: this.deps.clock.now(),
    };
  }
}
