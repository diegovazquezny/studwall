import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import type { Point } from '../lib/types';

interface Props<K extends string> {
  groups: { name: string; kinds: K[] }[];
  nameOf: (kind: K) => string;
  icon: (kind: K) => ReactNode;
  /** Where parts go: "wall" or "room". */
  target: string;
  onTap: (kind: K) => void;
  /** Called as a part is dragged out. `at` is in page coordinates, null when over. */
  onDrag: (kind: K, at: Point | null) => void;
  onDrop: (kind: K, at: Point) => void;
}

const THRESHOLD = 6;
/** Holds the part above the fingertip so you can see where it will land. */
const FINGER_LIFT = 44;

/** The list on the left: drag something out of it, or tap to add it. */
export function PartsPanel<K extends string>(props: Props<K>) {
  const { groups, nameOf, icon, target, onTap, onDrag, onDrop } = props;
  const [group, setGroup] = useState(0);
  const handlers = useRef({ onDrag, onDrop });
  const stop = useRef<(() => void) | null>(null);
  const dragged = useRef(false);
  useEffect(() => {
    handlers.current = { onDrag, onDrop };
  });
  useEffect(() => () => stop.current?.(), []);

  function start(e: ReactPointerEvent, kind: K) {
    if (e.button !== 0) return;
    stop.current?.();
    dragged.current = false;
    const { pointerId, clientX, clientY } = e;
    const lift = e.pointerType === 'mouse' ? 0 : FINGER_LIFT;
    const point = (ev: PointerEvent) => ({ x: ev.clientX, y: ev.clientY - lift });

    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      if (!dragged.current) {
        if (Math.hypot(ev.clientX - clientX, ev.clientY - clientY) < THRESHOLD) return;
        dragged.current = true;
      }
      handlers.current.onDrag(kind, point(ev));
    };
    const finish = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', escape);
      stop.current = null;
    };
    const cancel = (ev?: PointerEvent) => {
      if (ev && ev.pointerId !== pointerId) return;
      finish();
      handlers.current.onDrag(kind, null);
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      finish();
      if (dragged.current) handlers.current.onDrop(kind, point(ev));
    };
    const escape = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') cancel();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', escape);
    stop.current = finish;
  }

  return (
    <div className="parts">
      <div className="part-filter" role="group" aria-label="Kind of part">
        {groups.map((g, i) => (
          <button
            key={g.name}
            type="button"
            aria-pressed={i === group}
            onClick={() => setGroup(i)}
          >
            {g.name}
          </button>
        ))}
      </div>
      <div className="part-groups">
        {groups.map((g, i) => (
          <section key={g.name} data-active={i === group || undefined}>
            <h3>{g.name}</h3>
            <ul>
              {g.kinds.map((kind) => (
                <li key={kind}>
                  <button
                    type="button"
                    className="part"
                    title={`Drag onto the ${target}, or tap to add`}
                    onPointerDown={(e) => start(e, kind)}
                    onClick={(e) => {
                      // Swallow the click that ends a drag, but never a key press.
                      if (dragged.current && e.detail > 0) dragged.current = false;
                      else onTap(kind);
                    }}
                  >
                    {icon(kind)}
                    <span>{nameOf(kind)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
