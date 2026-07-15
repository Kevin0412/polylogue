/** Return a shallow copy of `patch` with all `undefined` values removed, so a
 * partial update never clobbers an existing field with `undefined`. */
export function pickDefined<T extends object>(patch: T): Partial<T> {
  return Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) as Partial<T>;
}
