/**
 * Minimal typed pub/sub. The application layer publishes progress events
 * (invocation state changes, round updates); the HTTP layer turns them into SSE.
 * This keeps the application free of any transport dependency.
 */
export type Listener<E> = (event: E) => void;

export interface Subscription {
  unsubscribe(): void;
}

export class Emitter<E> {
  private listeners = new Set<Listener<E>>();

  subscribe(listener: Listener<E>): Subscription {
    this.listeners.add(listener);
    return {
      unsubscribe: () => {
        this.listeners.delete(listener);
      },
    };
  }

  emit(event: E): void {
    for (const listener of [...this.listeners]) {
      try {
        listener(event);
      } catch {
        // A misbehaving subscriber must never break event delivery to others.
      }
    }
  }

  get size(): number {
    return this.listeners.size;
  }
}
