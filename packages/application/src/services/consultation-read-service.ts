import { NotFoundError } from '@polylogue/shared';
import type {
  AnalysisArtifact,
  Attachment,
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
  planMessage: Message | null;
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
  attachments: Attachment[];
}

export interface PendingManualTask {
  dispatchId: string;
  expertId: string;
  expertLabel: string;
  prompt: string;
}

export interface ExpertResponseView {
  expertId: string;
  expertLabel: string;
  branchId: string;
  responseCount: number;
  latest: { messageId: string; content: string } | null;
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
      attachments: this.repos.attachments.listByConsultation(id),
    };
  }

  getPendingManualTasks(consultationId: string): PendingManualTask[] {
    this.requireConsultation(consultationId);
    return this.repos.dispatches.listPendingManual(consultationId).map((dispatch) => {
      const waiting = this.repos.invocations.listByDispatch(dispatch.id).find((invocation) => invocation.status === 'waiting_manual');
      const expert = this.repos.experts.get(dispatch.expertId);
      return {
        dispatchId: dispatch.id,
        expertId: dispatch.expertId,
        expertLabel: expert?.label ?? dispatch.expertId,
        prompt: waiting?.actualPrompt ?? dispatch.finalExpertPrompt,
      };
    });
  }

  getExpertResponses(consultationId: string): ExpertResponseView[] {
    this.requireConsultation(consultationId);
    return this.repos.branches.listByConsultation(consultationId).map((branch) => {
      const messages = this.repos.messages.listByBranch(branch.id).filter((message) => message.role === 'assistant');
      const expert = this.repos.experts.get(branch.expertId);
      const latest = messages.at(-1);
      return {
        expertId: branch.expertId,
        expertLabel: expert?.label ?? branch.expertId,
        branchId: branch.id,
        responseCount: messages.length,
        latest: latest ? { messageId: latest.id, content: latest.content } : null,
      };
    });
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
      planMessage: round.dispatchPlanId ? messageById.get(round.dispatchPlanId) ?? null : null,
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

  private requireConsultation(id: string): void {
    if (!this.repos.consultations.get(id)) throw new NotFoundError('Consultation', id);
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
