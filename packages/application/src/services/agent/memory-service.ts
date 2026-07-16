import { newId } from '@polylogue/shared';
import type { ConsultationMemory, ConsultationMemoryData, SynthesisResult } from '@polylogue/domain';
import { consultationMemorySchema } from '@polylogue/domain';
import type { AppDeps } from '../deps.ts';

export interface MemoryUpdateInput {
  consultationId: string;
  userGoal: string;
  userMessage: string;
  roundIndex: number;
  repliedExpertIds: string[];
  synthesis: SynthesisResult | null;
}

/**
 * Maintains the structured coordinator memory deterministically (no extra LLM
 * call). Each round appends a versioned snapshot; memory is a dispatch aid and
 * never replaces the raw messages (plan §9.4).
 */
export class AgentMemoryService {
  constructor(private readonly deps: AppDeps) {}

  current(consultationId: string): ConsultationMemoryData {
    const latest = this.deps.repos.memories.latest(consultationId);
    return consultationMemorySchema.parse(latest?.data ?? {});
  }

  update(input: MemoryUpdateInput): ConsultationMemory {
    const base = this.current(input.consultationId);
    const expertStates = { ...base.expertStates };
    for (const expertId of input.repliedExpertIds) {
      const prev = expertStates[expertId] ?? { currentStance: '', notableContributions: [], reliabilityConcerns: [], lastUsefulRound: 0 };
      expertStates[expertId] = { ...prev, lastUsefulRound: input.roundIndex };
    }

    const data: ConsultationMemoryData = {
      userGoal: base.userGoal || input.userGoal,
      currentFocus: input.userMessage.slice(0, 400),
      confirmedFindings: base.confirmedFindings,
      disagreements: input.synthesis ? dedupe([...base.disagreements, ...input.synthesis.preservedDisagreements]) : base.disagreements,
      openQuestions: base.openQuestions,
      expertStates,
      recentDecisions: input.synthesis
        ? [...base.recentDecisions, input.synthesis.answer.slice(0, 200)].slice(-10)
        : base.recentDecisions,
      nextPossibleDirections: input.synthesis ? dedupe(input.synthesis.minorityViews).slice(0, 10) : base.nextPossibleDirections,
    };

    const memory: ConsultationMemory = {
      id: newId('mem'),
      consultationId: input.consultationId,
      version: this.deps.repos.memories.nextVersion(input.consultationId),
      data,
      createdAt: this.deps.clock.now(),
    };
    this.deps.repos.memories.save(memory);
    return memory;
  }
}

function dedupe(items: string[]): string[] {
  return [...new Set(items.filter((s) => s.trim().length > 0))];
}
