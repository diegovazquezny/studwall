const LIMIT = 100;

export interface History<T> {
  past: T[];
  present: T;
  future: T[];
}

export const startHistory = <T>(present: T): History<T> => ({
  past: [],
  present,
  future: [],
});

export function push<T>(h: History<T>, present: T): History<T> {
  if (present === h.present) return h;
  return { past: [...h.past, h.present].slice(-LIMIT), present, future: [] };
}

/**
 * Applies a change as one step. With `merge`, redoes the last step instead: the change
 * starts over from the state before it, so a long drag is a single undo and nothing is
 * lost by dragging past a value and back.
 */
export function edit<T>(
  h: History<T>,
  change: (from: T) => T,
  merge = false,
): History<T> {
  const before = h.past.at(-1);
  if (merge && before !== undefined) return { ...h, present: change(before), future: [] };
  return push(h, change(h.present));
}

export function undo<T>(h: History<T>): History<T> {
  const present = h.past.at(-1);
  if (present === undefined) return h;
  return { past: h.past.slice(0, -1), present, future: [h.present, ...h.future] };
}

export function redo<T>(h: History<T>): History<T> {
  const [present, ...future] = h.future;
  if (present === undefined) return h;
  return { past: [...h.past, h.present], present, future };
}
