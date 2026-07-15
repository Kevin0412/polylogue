/**
 * Time is injected everywhere so tests can be deterministic. `now()` returns an
 * ISO-8601 string because that is what we persist and send over the wire.
 */
export interface Clock {
  now(): string;
  epochMs(): number;
}

export class SystemClock implements Clock {
  now(): string {
    return new Date().toISOString();
  }
  epochMs(): number {
    return Date.now();
  }
}

/** Deterministic clock for tests. Advances only when told to. */
export class FixedClock implements Clock {
  private current: number;
  constructor(start: string | number = '2026-01-01T00:00:00.000Z') {
    this.current = typeof start === 'number' ? start : new Date(start).getTime();
  }
  now(): string {
    return new Date(this.current).toISOString();
  }
  epochMs(): number {
    return this.current;
  }
  advance(ms: number): void {
    this.current += ms;
  }
}
