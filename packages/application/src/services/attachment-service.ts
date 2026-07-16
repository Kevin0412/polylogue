import { newId, NotFoundError, ValidationError } from '@polylogue/shared';
import type { Attachment } from '@polylogue/domain';
import type { AppDeps } from './deps.ts';

const MAX_ENCODED_CONTENT_LENGTH = 36_000_000;

export interface AttachmentInput {
  kind: Attachment['kind'];
  name: string;
  mimeType?: string | null;
  content?: string | null;
  byteSize?: number | null;
}

/** Stores consultation material once; dispatch context refers back to this record. */
export class AttachmentService {
  constructor(private readonly deps: AppDeps) {}

  list(consultationId: string): Attachment[] {
    this.requireConsultation(consultationId);
    return this.deps.repos.attachments.listByConsultation(consultationId);
  }

  create(consultationId: string, input: AttachmentInput): Attachment {
    this.requireConsultation(consultationId);
    const name = input.name.trim();
    if (!name) throw new ValidationError('Attachment name is required');
    if ((input.content?.length ?? 0) > MAX_ENCODED_CONTENT_LENGTH) {
      throw new ValidationError('Attachment is too large (25 MiB decoded maximum)');
    }
    const attachment: Attachment = {
      id: newId('att'),
      consultationId,
      kind: input.kind,
      name,
      mimeType: input.mimeType ?? null,
      content: input.content ?? null,
      byteSize: input.byteSize ?? null,
      createdAt: this.deps.clock.now(),
    };
    this.deps.repos.attachments.save(attachment);
    this.deps.events.emit({ type: 'consultation.updated', consultationId });
    return attachment;
  }

  delete(consultationId: string, attachmentId: string): void {
    const attachment = this.deps.repos.attachments.get(attachmentId);
    if (!attachment || attachment.consultationId !== consultationId) {
      throw new NotFoundError('Attachment', attachmentId);
    }
    this.deps.repos.attachments.delete(attachmentId);
    this.deps.events.emit({ type: 'consultation.updated', consultationId });
  }

  private requireConsultation(id: string): void {
    if (!this.deps.repos.consultations.get(id)) throw new NotFoundError('Consultation', id);
  }
}
