import { newId } from '@polylogue/shared';
import type { Message, Round, SynthesisResult } from '@polylogue/domain';
import { synthesisResultSchema } from '@polylogue/domain';
import type { AppDeps } from '../deps.ts';
import type { PromptTemplateService } from '../../prompts/prompt-service.ts';
import type { SettingsService } from '../settings-service.ts';
import type { LlmClient } from './llm-client.ts';
import { toCallAudit, type CallAudit } from './llm-client.ts';
import { makeRepairFn, type CoordinatorModel } from './repair.ts';
import { parseStructured } from './structured.ts';
import { renderReplies, type ReplyView } from './coordinator-context.ts';

const SYNTH_HINT =
  '{"answer": string, "citations": [{"expertId": string, "claim": string, "messageIds": string[]}], "preservedDisagreements": string[], "minorityViews": string[]}';

export interface SynthesisOutcome {
  synthesis: SynthesisResult | null;
  message: Message;
  replyCount: number;
}

/** Produces the user-facing coordinator answer from the real expert replies. */
export class CoordinatorSynthesizer {
  constructor(
    private readonly deps: AppDeps,
    private readonly prompts: PromptTemplateService,
    private readonly llm: LlmClient,
    private readonly settings: SettingsService,
  ) {}

  async synthesizeRound(round: Round, userMessage: string, coord: CoordinatorModel): Promise<SynthesisOutcome> {
    const replies = this.collectReplies(round);
    const rendered = this.prompts.render('coordinator_synthesis', { userMessage, expertReplies: renderReplies(replies) });

    let synthesis: SynthesisResult | null = null;
    let answer: string;
    let call: CallAudit | null = null;
    try {
      const result = await this.llm.complete({ modelId: coord.modelId, channelId: coord.channelId, messages: [{ role: 'user', content: rendered.text }], consultationId: round.consultationId });
      const text = result.text;
      call = toCallAudit(result);
      const parsed = await parseStructured(synthesisResultSchema, text, SYNTH_HINT, makeRepairFn(this.llm, this.prompts, coord, round.consultationId));
      if (parsed.ok) {
        synthesis = parsed.value;
        answer = parsed.value.answer;
      } else {
        answer = text.trim() || '(coordinator produced no answer)';
      }
    } catch (err) {
      answer = `Synthesis failed: ${err instanceof Error ? err.message : String(err)}`;
    }

    const message = this.saveCoordinatorMessage(round, answer, synthesis, replies.length, rendered.templateVersionId, call);
    return { synthesis, message, replyCount: replies.length };
  }

  collectReplies(round: Round): ReplyView[] {
    const messages = this.deps.repos.messages.listByRound(round.id);
    return this.deps.repos.dispatches
      .listByRound(round.id)
      .map((dispatch) => {
        const assistant = messages.filter((m) => m.branchId === dispatch.branchId && m.role === 'assistant').at(-1);
        if (!assistant) return null;
        const expert = this.deps.repos.experts.get(dispatch.expertId);
        return { expertId: dispatch.expertId, expertLabel: expert?.label ?? dispatch.expertId, messageId: assistant.id, text: assistant.content };
      })
      .filter((r): r is ReplyView => r !== null);
  }

  private saveCoordinatorMessage(round: Round, answer: string, synthesis: SynthesisResult | null, replyCount: number, templateVersionId: string, call: CallAudit | null): Message {
    const existing = round.coordinatorMessageId ? this.deps.repos.messages.get(round.coordinatorMessageId) : null;
    const message: Message = {
      id: existing?.id ?? newId('msg'),
      consultationId: round.consultationId,
      branchId: null,
      roundId: round.id,
      role: 'coordinator',
      content: answer,
      authorExpertId: null,
      metadata: {
        citations: synthesis?.citations ?? [],
        preservedDisagreements: synthesis?.preservedDisagreements ?? [],
        minorityViews: synthesis?.minorityViews ?? [],
        replyCount,
        templateVersionId,
        coordinatorCall: call,
      },
      createdAt: this.deps.clock.now(),
    };
    this.deps.repos.messages.save(message);
    if (!existing) {
      this.deps.repos.rounds.save({ ...round, coordinatorMessageId: message.id });
    }
    this.deps.events.emit({ type: 'message.created', consultationId: round.consultationId, branchId: null, messageId: message.id, role: 'coordinator' });
    return message;
  }
}
