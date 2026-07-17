import type { Emitter } from '@polylogue/shared';
import type { DispatchStatus, InvocationStatus, MessageRole } from '@polylogue/domain';

/**
 * Progress events published by the application layer. The HTTP layer turns these
 * into SSE; the application itself has no knowledge of the transport.
 */
export type DomainEvent =
  | {
      type: 'invocation.updated';
      consultationId: string;
      dispatchId: string;
      invocationId: string;
      expertId: string;
      status: InvocationStatus;
    }
  | {
      type: 'invocation.chunk';
      consultationId: string;
      invocationId: string;
      seq: number;
      delta: string;
      kind: 'text' | 'reasoning';
    }
  | { type: 'dispatch.updated'; consultationId: string; dispatchId: string; status: DispatchStatus }
  | { type: 'round.updated'; consultationId: string; roundId: string }
  | {
      type: 'message.created';
      consultationId: string;
      branchId: string | null;
      messageId: string;
      role: MessageRole;
    }
  | { type: 'consultation.updated'; consultationId: string }
  | { type: 'manual.pending'; consultationId: string; dispatchId: string; expertId: string };

export type EventBus = Emitter<DomainEvent>;
