// Structural sharing: after an edit, everything that didn't change stays the *same object* it was before.
// An edit copies the whole project (so undo is safe); without this, moving one part made every part look
// changed, and every row, mesh and panel was worked out and drawn again (owner #87: "everything is slow").

/** `next`, with every unchanged piece replaced by the identical object from `prev`. */
export function share<T>(prev: T, next: T): T {
  if (Object.is(prev, next)) return prev;
  if (typeof prev !== 'object' || typeof next !== 'object' || prev === null || next === null) return next;
  if (Array.isArray(prev) !== Array.isArray(next)) return next;
  const a = prev as Record<string, unknown>, b = next as Record<string, unknown>;
  const keys = Object.keys(b);
  const before = Object.keys(a);
  // same keys in the same order (the order of nodes is how parts are listed)
  let same = keys.length === before.length;
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (same && before[i] !== k) same = false;
    if (k in a) {
      const s = share(a[k], b[k]);
      if (s !== b[k]) b[k] = s;
      if (!Object.is(s, a[k])) same = false;
    } else same = false;
  }
  return same ? prev : next;
}
