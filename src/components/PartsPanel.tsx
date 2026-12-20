import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { PART_GROUPS, PARTS } from '../lib/parts';
import type { Item, Kind, Point } from '../lib/types';
import { PartShape } from './PartShape';

/** Proportions for the little pictures; chosen to read well, not to be to scale. */
const ICONS: Partial<Record<Kind, [number, number]>> = {
  stud: [5, 34],
  king: [5, 34],
  jack: [5, 27],
  cripple: [5, 15],
  blocking: [26, 5],
  beam: [34, 9],
  header: [34, 12],
  sill: [26, 5],
  'top-plate': [38, 5],
  'bottom-plate': [38, 5],
  window: [26, 32],
  door: [18, 36],
  drywall: [38, 22],
  plywood: [38, 22],
  shelf: [38, 4],
  bracket: [4, 22],
  cabinet: [30, 28],
  outlet: [15, 24],
  box: [26, 26],
};

function PartIcon({ kind }: { kind: Kind }) {
  const [w, h] = ICONS[kind] ?? [24, 24];
  const item: Item = { id: kind, kind, x: 20 - w / 2, y: 20 - h / 2, w, h };
  return (
    <svg width={40} height={40} viewBox="0 0 40 40" aria-hidden="true">
      <PartShape item={item} wallHeight={40} />
    </svg>
  );
}

interface Props {
  onTap: (kind: Kind) => void;
  /** Called as a part is dragged out. `at` is in page coordinates, null when over. */
  onDrag: (kind: Kind, at: Point | null) => void;
  onDrop: (kind: Kind, at: Point) => void;
}

const THRESHOLD = 6;
/** Holds the part above the fingertip so you can see where it will land. */
const FINGER_LIFT = 44;

export function PartsPanel({ onTap, onDrag, onDrop }: Props) {
  const [group, setGroup] = useState(0);
  const handlers = useRef({ onDrag, onDrop });
  const stop = useRef<(() => void) | null>(null);
  const dragged = useRef(false);
  useEffect(() => {
    handlers.current = { onDrag, onDrop };
  });
  useEffect(() => () => stop.current?.(), []);

  function start(e: ReactPointerEvent, kind: Kind) {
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
        {PART_GROUPS.map((g, i) => (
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
        {PART_GROUPS.map((g, i) => (
          <section key={g.name} data-active={i === group || undefined}>
            <h3>{g.name}</h3>
            <ul>
              {g.kinds.map((kind) => (
                <li key={kind}>
                  <button
                    type="button"
                    className="part"
                    title="Drag onto the wall, or tap to add"
                    onPointerDown={(e) => start(e, kind)}
                    onClick={(e) => {
                      // Swallow the click that ends a drag, but never a key press.
                      if (dragged.current && e.detail > 0) dragged.current = false;
                      else onTap(kind);
                    }}
                  >
                    <PartIcon kind={kind} />
                    <span>{PARTS[kind].name}</span>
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
