import { NotFoundError } from '@polylogue/shared';
import type {
  AnalysisArtifact,
  Branch,
  Checkpoint,
  Consultation,
  ConsultationExpert,
  ConsultationMemory,
  Dispatch,
  ExpertProfile,
  Invocation,
  Message,
  Round,
  UsageRecord,
} from '@polylogue/domain';
import type { Repositories } from '../ports/repositories.ts';

export interface DispatchView {
  dispatch: Dispatch;
  invocations: Invocation[];
  assistantMessage: Message | null;
}

export interface RoundView {
  round: Round;
  humanMessage: Message | null;
  coordinatorMessage: Message | null;
  dispatches: DispatchView[];
}

export interface BranchView {
  branch: Branch;
  expert: ExpertProfile | null;
  messages: Message[];
}

export interface ExpertMembershipView {
  membership: ConsultationExpert;
  expert: ExpertProfile | null;
  branchId: string | null;
}

export interface ConsultationDetail {
  consultation: Consultation;
  experts: ExpertMembershipView[];
  rounds: RoundView[];
  branches: BranchView[];
  artifacts: AnalysisArtifact[];
  checkpoints: Checkpoint[];
  memory: ConsultationMemory | null;
  usage: UsageRecord[];
  pendingManual: Dispatch[];
}

/** Assembles the full read model for a consultation (what the UI and MCP render). */
export class ConsultationReadService {
  constructor(private readonly repos: Repositories) {}

  getDetail(id: string): ConsultationDetail {
    const consultation = this.repos.consultations.get(id);
    if (!consultation) throw new NotFoundError('Consultation', id);

    const branches = this.repos.branches.listByConsultation(id);
    const branchByExpert = new Map(branches.map((b) => [b.expertId, b]));
    const dispatches = this.repos.dispatches.listByConsultation(id);
    const dispatchesByRound = groupBy(dispatches, (d) => d.roundId);
    const messages = this.repos.messages.listByConsultation(id);
    const messageById = new Map(messages.map((m) => [m.id, m]));

    return {
      consultation,
      experts: this.repos.consultations.listExperts(id).map((membership) => ({
        membership,
        expert: this.repos.experts.get(membership.expertId),
        branchId: branchByExpert.get(membership.expertId)?.id ?? null,
      })),
      rounds: this.repos.rounds.listByConsultation(id).map((round) =>
        this.buildRoundView(round, dispatchesByRound.get(round.id) ?? [], messageById, messages),
      ),
      branches: branches.map((branch) => ({
        branch,
        expert: this.repos.experts.get(branch.expertId),
        messages: messages.filter((m) => m.branchId === branch.id),
      })),
      artifacts: this.repos.analysis.listByConsultation(id),
      checkpoints: this.repos.checkpoints.listByConsultation(id),
      memory: this.repos.memories.latest(id),
      usage: this.repos.usage.listByConsultation(id),
      pendingManual: this.repos.dispatches.listPendingManual(id),
    };
  }

  private buildRoundView(
    round: Round,
    roundDispatches: Dispatch[],
    messageById: Map<string, Message>,
    allMessages: Message[],
  ): RoundView {
    return {
      round,
      humanMessage: round.humanMessageId ? messageById.get(round.humanMessageId) ?? null : null,
      coordinatorMessage: round.coordinatorMessageId ? messageById.get(round.coordinatorMessageId) ?? null : null,
      dispatches: roundDispatches.map((dispatch) => ({
        dispatch,
        invocations: this.repos.invocations.listByDispatch(dispatch.id),
        assistantMessage:
          allMessages
            .filter((m) => m.roundId === round.id && m.branchId === dispatch.branchId && m.role === 'assistant')
            .at(-1) ?? null,
      })),
    };
  }
}

function groupBy<T, K>(items: T[], key: (item: T) => K): Map<K, T[]> {
  const map = new Map<K, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = map.get(k);
    if (list) list.push(item);
    else map.set(k, [item]);
  }
  return map;
}
