/**
 * A tiny concurrency limiter. The plan requires that a consultation with a dozen
 * experts respects a configurable concurrency limit rather than firing every
 * invocation at once. Kept dependency-free and deterministic.
 */
export function createLimiter(maxConcurrent: number): <T>(task: () => Promise<T>) => Promise<T> {
  const limit = Math.max(1, Math.floor(maxConcurrent));
  let active = 0;
  const queue: Array<() => void> = [];

  const next = (): void => {
    if (active >= limit) return;
    const run = queue.shift();
    if (run) {
      active += 1;
      run();
    }
  };

  return function schedule<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const start = (): void => {
        task()
          .then(resolve, reject)
          .finally(() => {
            active -= 1;
            next();
          });
      };
      queue.push(start);
      next();
    });
  };
}

/** Run tasks with a bounded concurrency, preserving input order in the result. */
export async function mapWithConcurrency<I, O>(
  items: readonly I[],
  maxConcurrent: number,
  fn: (item: I, index: number) => Promise<O>,
): Promise<O[]> {
  const schedule = createLimiter(maxConcurrent);
  return Promise.all(items.map((item, index) => schedule(() => fn(item, index))));
}
