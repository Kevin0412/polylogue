import type { Attachment, Consultation, ExpertProfile, Message } from '@polylogue/domain';
import type { AdapterImageInput, AdapterMessage } from '../ports/adapter.ts';
import type { AnalysisRepository, MessageRepository, AttachmentRepository } from '../ports/repositories.ts';
import { renderTemplate } from '../prompts/prompt-service.ts';

export interface BuiltContext {
  messages: AdapterMessage[];
  requiresImages: boolean;
  sourceMessageIds: string[];
  attachmentIds: string[];
  branchDigestId: string | null;
  sharedMaterialIncluded: boolean;
}

/** Cheap conservative estimate used before dispatch; providers remain authoritative. */
export function estimateContextTokens(context: BuiltContext): number {
  let characters = 0;
  for (const message of context.messages) {
    characters += message.content.length;
    for (const image of message.images ?? []) characters += Math.ceil(image.data.length / 6);
  }
  return Math.max(1, Math.ceil(characters / 4));
}

export interface BuildContextParams {
  consultation: Consultation;
  expert: ExpertProfile;
  branchId: string;
  /** A shared coordinator note applied to the current (last) user turn only. */
  noteForLastUserTurn?: string | null;
  wrapperContent: string;
  policy: ContextBuildPolicy;
}

export interface ContextBuildPolicy {
  recentMessages: number;
  historyTokenBudget: number;
  includeBranchDigest: boolean;
}

function selectHistory(history: Message[], policy: ContextBuildPolicy): Message[] {
  const limit = Math.max(2, policy.recentMessages);
  if (history.length <= limit) return history;

  const selected = history.slice(-limit);
  const opening = history.find((message) => message.role === 'user');
  if (opening && !selected.some((message) => message.id === opening.id)) selected.unshift(opening);

  const characterBudget = Math.max(1024, policy.historyTokenBudget * 4);
  while (selected.length > 1 && selected.reduce((sum, message) => sum + message.content.length, 0) > characterBudget) {
    selected.splice(selected.length > 2 ? 1 : 0, 1);
  }
  return selected;
}

/**
 * Assembles a bounded adapter message array for one expert branch. Shared material
 * is embedded into the first selected user turn, so stateless APIs still see it
 * without allowing branch history to grow forever. Logical messages stay clean.
 */
export class ContextBuilder {
  constructor(
    private readonly messages: MessageRepository,
    private readonly attachments: AttachmentRepository,
    private readonly analysis: AnalysisRepository,
  ) {}

  build(params: BuildContextParams): BuiltContext {
    const { consultation, expert, branchId, noteForLastUserTurn, wrapperContent, policy } = params;
    const fullHistory = this.messages
      .listByBranch(branchId)
      .filter((m) => m.role === 'user' || m.role === 'assistant');
    const history = selectHistory(fullHistory, policy);
    const digest = policy.includeBranchDigest
      ? this.analysis
          .listByConsultation(consultation.id)
          .find((artifact) => artifact.type === 'branch_digest' && artifact.branchId === branchId) ?? null
      : null;

    const firstUserIndex = history.findIndex((m) => m.role === 'user');
    const lastUserIndex = history.map((m) => m.role).lastIndexOf('user');
    const consultationAttachments = this.attachments.listByConsultation(consultation.id);
    const imageAttachments = consultationAttachments.filter((a) => a.kind === 'image' && a.content);
    const textAttachmentRecords = consultationAttachments
      .filter((a) => a.kind === 'text' && a.content);
    const textAttachments = textAttachmentRecords
      .map((a) => `[Attachment ${a.id}: ${a.name}]\n${a.content}`)
      .join('\n\n');
    const sharedMaterial = [consultation.sharedMaterial, textAttachments].filter((part) => part.trim()).join('\n\n');

    const out: AdapterMessage[] = [];
    if (expert.systemPromptEnabled && expert.systemPrompt) {
      out.push({ role: 'system', content: expert.systemPrompt });
    }

    history.forEach((message, index) => {
      if (message.role === 'assistant') {
        out.push({ role: 'assistant', content: message.content });
        return;
      }
      out.push(this.buildUserTurn(message, index, {
        firstUserIndex,
        lastUserIndex,
        sharedMaterial,
        note: noteForLastUserTurn ?? null,
        wrapperContent,
        imageAttachments,
        branchDigest: digest?.rawResult ?? '',
      }));
    });

    return {
      messages: out,
      requiresImages: imageAttachments.length > 0,
      sourceMessageIds: history.map((message) => message.id),
      attachmentIds: [...imageAttachments, ...textAttachmentRecords]
        .map((attachment) => attachment.id),
      branchDigestId: digest?.id ?? null,
      sharedMaterialIncluded: Boolean(sharedMaterial.trim()),
    };
  }

  private buildUserTurn(
    message: Message,
    index: number,
    ctx: {
      firstUserIndex: number;
      lastUserIndex: number;
      sharedMaterial: string;
      note: string | null;
      wrapperContent: string;
      imageAttachments: Attachment[];
      branchDigest: string;
    },
  ): AdapterMessage {
    const isFirstUser = index === ctx.firstUserIndex;
    const isLastUser = index === ctx.lastUserIndex;
    const material = isFirstUser ? ctx.sharedMaterial : '';
    const note = isLastUser ? ctx.note : '';
    const digest = isFirstUser ? ctx.branchDigest : '';
    const hasFrame = (material && material.trim()) || (note && note.trim()) || digest.trim();
    const content = hasFrame
      ? renderTemplate(ctx.wrapperContent, {
          sharedMaterial: material,
          coordinatorNote: note ?? '',
          userMessage: message.content,
          branchDigest: digest,
        })
      : message.content;

    const turn: AdapterMessage = { role: 'user', content };
    if (isFirstUser && ctx.imageAttachments.length > 0) {
      turn.images = ctx.imageAttachments
        .filter((a): a is Attachment & { content: string } => a.content != null)
        .map<AdapterImageInput>((a) => ({ mimeType: a.mimeType ?? 'image/png', data: a.content }));
    }
    return turn;
  }
}
