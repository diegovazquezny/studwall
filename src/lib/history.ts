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
