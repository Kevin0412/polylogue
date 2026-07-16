export type ServerEvent = { type: string; consultationId?: string; [k: string]: unknown };

const EVENT_TYPES = [
  'invocation.updated',
  'invocation.chunk',
  'dispatch.updated',
  'round.updated',
  'message.created',
  'consultation.updated',
  'manual.pending',
];

/** Subscribe to the server's SSE stream, optionally scoped to one consultation. */
export function subscribeEvents(consultationId: string | null, onEvent: (event: ServerEvent) => void): () => void {
  const url = consultationId ? `/api/events?consultationId=${encodeURIComponent(consultationId)}` : '/api/events';
  const source = new EventSource(url);
  const handler = (e: MessageEvent): void => {
    try {
      onEvent(JSON.parse(e.data) as ServerEvent);
    } catch {
      /* ignore keep-alive comments */
    }
  };
  for (const type of EVENT_TYPES) source.addEventListener(type, handler as EventListener);
  source.onmessage = handler;
  return () => source.close();
}
