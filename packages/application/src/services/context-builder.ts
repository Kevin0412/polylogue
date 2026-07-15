import type { Attachment, Consultation, ExpertProfile, Message } from '@polylogue/domain';
import type { AdapterImageInput, AdapterMessage } from '../ports/adapter.ts';
import type { MessageRepository, AttachmentRepository } from '../ports/repositories.ts';
import { renderTemplate } from '../prompts/prompt-service.ts';

export interface BuiltContext {
  messages: AdapterMessage[];
  requiresImages: boolean;
}

export interface BuildContextParams {
  consultation: Consultation;
  expert: ExpertProfile;
  branchId: string;
  /** A shared coordinator note applied to the current (last) user turn only. */
  noteForLastUserTurn?: string | null;
  wrapperContent: string;
}

/**
 * Assembles the adapter message array for one expert branch. The shared material
 * is re-embedded into the FIRST user turn on every build, so stateless APIs that
 * replay full history still see the material. Logical messages stay clean.
 */
export class ContextBuilder {
  constructor(
    private readonly messages: MessageRepository,
    private readonly attachments: AttachmentRepository,
  ) {}

  build(params: BuildContextParams): BuiltContext {
    const { consultation, expert, branchId, noteForLastUserTurn, wrapperContent } = params;
    const history = this.messages
      .listByBranch(branchId)
      .filter((m) => m.role === 'user' || m.role === 'assistant');

    const firstUserIndex = history.findIndex((m) => m.role === 'user');
    const lastUserIndex = history.map((m) => m.role).lastIndexOf('user');
    const imageAttachments = this.attachments
      .listByConsultation(consultation.id)
      .filter((a) => a.kind === 'image');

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
        sharedMaterial: consultation.sharedMaterial,
        note: noteForLastUserTurn ?? null,
        wrapperContent,
        imageAttachments,
      }));
    });

    return { messages: out, requiresImages: imageAttachments.length > 0 };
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
    },
  ): AdapterMessage {
    const isFirstUser = index === ctx.firstUserIndex;
    const isLastUser = index === ctx.lastUserIndex;
    const material = isFirstUser ? ctx.sharedMaterial : '';
    const note = isLastUser ? ctx.note : '';
    const hasFrame = (material && material.trim()) || (note && note.trim());
    const content = hasFrame
      ? renderTemplate(ctx.wrapperContent, {
          sharedMaterial: material,
          coordinatorNote: note ?? '',
          userMessage: message.content,
          branchDigest: '',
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
