import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { applyEdit } from '../lib/framing';
import {
  bounds,
  hitTest,
  overlapsX,
  overlapsY,
  resizeEdge,
  right,
  snapMove,
  top,
  type Guide,
  type Handle,
  type SnapOptions,
} from '../lib/geometry';
import { isVerticalFraming, PARTS } from '../lib/parts';
import type { Item, Point, Rect, Wall } from '../lib/types';
import { formatLength } from '../lib/units';
import { toScreen, toWall, zoomAt, type Size, type View } from '../lib/view';
import { CHALK, Dimension, Drawing, Label } from './Drawing';
import { PartShape } from './PartShape';
import { TapeRulers } from './TapeRulers';

interface Props {
  wall: Wall;
  /** Items on layers that are switched on. */
  visible: (item: Item) => boolean;
  selection: string[];
  onSelect: (ids: string[]) => void;
  /** Receives the wall after a finished drag. */
  onCommit: (wall: Wall) => void;
  view: View;
  onView: (view: View) => void;
  size: Size;
  onSize: (size: Size) => void;
  snap: SnapOptions;
  dimensions: boolean;
  /** Taps add to the selection and drags draw a selection box. */
  selectMany: boolean;
  /** Part being dragged in from the parts list. */
  ghost: Item | null;
}

type Gesture =
  | { type: 'tap-or-pan'; start: Point; view: View; hits: Item[]; moved: boolean }
  | { type: 'marquee'; start: Point; hits: Item[]; moved: boolean }
  | {
      type: 'move';
      start: Point;
      items: Item[];
      hits: Item[];
      wasSelected: boolean;
      moved: boolean;
    }
  | { type: 'resize'; item: Item; handle: Handle; grab: number }
  | { type: 'pinch'; distance: number; middle: Point; view: View };

interface Draft {
  wall: Wall;
  guides: Guide[];
}

const HANDLE_GAP = 14;

function handlesFor(item: Item): Handle[] {
  const { resize } = PARTS[item.kind];
  if (resize === 'x') return ['left', 'right'];
  if (resize === 'y') return ['bottom', 'top'];
  if (item.kind === 'door') return ['left', 'right', 'top'];
  return ['left', 'right', 'bottom', 'top'];
}

function handlePoint(r: Rect, handle: Handle): Point {
  switch (handle) {
    case 'left':
      return { x: r.x - HANDLE_GAP, y: r.y + r.h / 2 };
    case 'right':
      return { x: r.x + r.w + HANDLE_GAP, y: r.y + r.h / 2 };
    case 'top':
      return { x: r.x + r.w / 2, y: r.y - HANDLE_GAP };
    case 'bottom':
      return { x: r.x + r.w / 2, y: r.y + r.h + HANDLE_GAP };
  }
}

const edgeOf = (item: Item, handle: Handle) =>
  ({ left: item.x, right: right(item), bottom: item.y, top: top(item) })[handle];

export function Canvas(props: Props) {
  const { wall, visible, selection, onSelect, onCommit, view, onView, size, onSize } =
    props;
  const { snap, dimensions, selectMany, ghost } = props;

  const host = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<Gesture | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [marquee, setMarquee] = useState<Rect | null>(null);

  const latest = useRef({ view, onView, onSize });
  useLayoutEffect(() => {
    latest.current = { view, onView, onSize };
  });

  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const measure = () =>
      latest.current.onSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // React attaches wheel listeners as passive, which can't stop the page from zooming.
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const { view: v, onView: change } = latest.current;
      const box = el.getBoundingClientRect();
      const unit = e.deltaMode === 1 ? 16 : 1;
      const at = { x: e.clientX - box.left, y: e.clientY - box.top };
      const next =
        e.ctrlKey || e.metaKey
          ? zoomAt(v, at, Math.exp(-e.deltaY * unit * 0.01))
          : {
              ...v,
              x: v.x - (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * unit,
              y: v.y - (e.shiftKey && !e.deltaX ? 0 : e.deltaY) * unit,
            };
      latest.current.view = next;
      change(next);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const local = (e: ReactPointerEvent): Point => {
    const box = host.current?.getBoundingClientRect();
    return { x: e.clientX - (box?.left ?? 0), y: e.clientY - (box?.top ?? 0) };
  };

  const shown = (draft?.wall ?? wall).items.filter(visible);
  const selected = shown.filter((i) => selection.includes(i.id));
  const single = selected.length === 1 ? selected[0] : undefined;

  function cancelGesture() {
    gesture.current = null;
    setDraft(null);
    setMarquee(null);
  }

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.pointerType === 'mouse' && e.button === 2) return;
    const p = local(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus({ preventScroll: true });
    pointers.current.set(e.pointerId, p);

    const touches = [...pointers.current.values()];
    if (touches.length >= 2) {
      const [a, b] = touches as [Point, Point];
      cancelGesture();
      gesture.current = {
        type: 'pinch',
        distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
        middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        view,
      };
      return;
    }

    const at = toWall(view, wall, p);
    const handle = (e.target as Element).closest('[data-handle]');
    if (handle && single) {
      const side = handle.getAttribute('data-handle') as Handle;
      const along = side === 'left' || side === 'right' ? at.x : at.y;
      gesture.current = {
        type: 'resize',
        item: single,
        handle: side,
        grab: edgeOf(single, side) - along,
      };
      return;
    }

    const touch = e.pointerType !== 'mouse';
    const hits = hitTest(shown, at, (touch ? 14 : 5) / view.scale);
    const many = selectMany || e.shiftKey;
    if (e.button === 1) {
      gesture.current = { type: 'tap-or-pan', start: p, view, hits: [], moved: true };
      return;
    }
    if (many) {
      gesture.current = { type: 'marquee', start: p, hits, moved: false };
      return;
    }
    const held = hits.some((h) => selection.includes(h.id));
    const first = hits[0];
    // With a finger, only a part that's already selected moves. Otherwise panning
    // around a framed wall would keep dragging studs out of place.
    if (held || (first && !touch)) {
      const items = held ? selected : first ? [first] : [];
      if (!held && first) onSelect([first.id]);
      gesture.current = {
        type: 'move',
        start: p,
        items,
        hits,
        wasSelected: held,
        moved: false,
      };
      return;
    }
    gesture.current = { type: 'tap-or-pan', start: p, view, hits, moved: false };
  }

  /** Everything the dragged parts may line up with. */
  function othersThan(moving: Item[]) {
    const ids = new Set(moving.map((i) => i.id));
    return wall.items.filter(
      (i) => visible(i) && !ids.has(i.id) && !(i.openingId && ids.has(i.openingId)),
    );
  }

  function preview(changed: Item[], guides: Guide[]) {
    const byId = new Map(changed.map((i) => [i.id, i]));
    const next = wall.items.map((i) => byId.get(i.id) ?? i);
    setDraft({ wall: applyEdit(wall, next), guides });
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(e.pointerId)) return;
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    const g = gesture.current;
    if (!g) return;

    if (g.type === 'pinch') {
      const [a, b] = [...pointers.current.values()];
      if (!a || !b) return;
      const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const zoomed = zoomAt(
        g.view,
        g.middle,
        Math.hypot(a.x - b.x, a.y - b.y) / g.distance,
      );
      onView({
        ...zoomed,
        x: zoomed.x + middle.x - g.middle.x,
        y: zoomed.y + middle.y - g.middle.y,
      });
      return;
    }

    const options = e.altKey ? { ...snap, tolerance: 0 } : snap;
    if (g.type === 'resize') {
      const at = toWall(view, wall, p);
      const along = g.handle === 'left' || g.handle === 'right' ? at.x : at.y;
      const { item, guides } = resizeEdge(
        g.item,
        g.handle,
        along + g.grab,
        othersThan([g.item]),
        wall,
        options,
      );
      preview([item], guides);
      return;
    }

    const dx = p.x - g.start.x;
    const dy = p.y - g.start.y;
    if (!g.moved) {
      if (Math.hypot(dx, dy) < (e.pointerType === 'mouse' ? 4 : 8)) return;
      g.moved = true;
    }
    if (g.type === 'tap-or-pan') {
      onView({ ...g.view, x: g.view.x + dx, y: g.view.y + dy });
    } else if (g.type === 'marquee') {
      setMarquee({
        x: Math.min(p.x, g.start.x),
        y: Math.min(p.y, g.start.y),
        w: Math.abs(dx),
        h: Math.abs(dy),
      });
    } else if (g.items.length > 0) {
      const box = bounds(g.items);
      const doorsOnly = g.items.every((i) => i.kind === 'door');
      const target = {
        ...box,
        x: box.x + dx / view.scale,
        y: doorsOnly ? box.y : box.y - dy / view.scale,
      };
      const { box: snapped, guides } = snapMove(
        target,
        othersThan(g.items),
        wall,
        options,
        g.items.every(isVerticalFraming),
      );
      preview(
        g.items.map((i) => ({
          ...i,
          x: i.x + snapped.x - box.x,
          y: i.y + snapped.y - box.y,
        })),
        guides,
      );
    }
  }

  function toggle(item: Item) {
    onSelect(
      selection.includes(item.id)
        ? selection.filter((id) => id !== item.id)
        : [...selection, item.id],
    );
  }

  function onPointerUp(e: ReactPointerEvent<HTMLDivElement>) {
    if (!pointers.current.delete(e.pointerId)) return;
    const g = gesture.current;
    if (!g) return;
    if (g.type === 'pinch') {
      // The finger left behind shouldn't start dragging anything.
      if (pointers.current.size === 0) gesture.current = null;
      return;
    }
    const first = g.type === 'resize' ? undefined : g.hits[0];
    if (g.type === 'resize' || (g.type === 'move' && g.moved)) {
      if (draft) onCommit(draft.wall);
    } else if (g.type === 'marquee') {
      if (marquee) {
        const a = toWall(view, wall, { x: marquee.x, y: marquee.y });
        const b = toWall(view, wall, {
          x: marquee.x + marquee.w,
          y: marquee.y + marquee.h,
        });
        const inside = shown
          .filter((i) => overlapsX(i, a.x, b.x) && overlapsY(i, b.y, a.y))
          .map((i) => i.id);
        onSelect([...new Set([...selection, ...inside])]);
      } else if (first) toggle(first);
    } else if (g.type === 'move') {
      // Tapping a selected part again reaches whatever is underneath it.
      if (g.wasSelected && g.hits.length > 1) {
        const at = g.hits.findIndex((h) => selection.includes(h.id));
        const next = g.hits[(at + 1) % g.hits.length];
        if (next) onSelect([next.id]);
      } else if (first) onSelect([first.id]);
    } else if (!g.moved) {
      onSelect(first ? [first.id] : []);
    }
    cancelGesture();
  }

  function onPointerCancel(e: ReactPointerEvent<HTMLDivElement>) {
    pointers.current.delete(e.pointerId);
    cancelGesture();
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== '[' && e.key !== ']') return;
    const order = [...shown].sort((a, b) => a.x - b.x || a.y - b.y);
    if (order.length === 0) return;
    const at = order.findIndex((i) => i.id === selection[0]);
    const step = e.key === ']' ? 1 : -1;
    const next = order[(at + step + order.length) % order.length];
    if (next) onSelect([next.id]);
  }

  const current = draft?.wall ?? wall;
  const focus = ghost ?? single;
  const focusBox = ghost ?? (selected.length > 0 ? bounds(selected) : null);
  const guides = draft?.guides ?? [];
  const wallBox = toScreen(view, wall, { x: 0, y: 0, w: wall.width, h: wall.height });

  return (
    <div
      ref={host}
      className="canvas"
      role="application"
      aria-label={`${wall.name}, ${formatLength(wall.width)} wide by ${formatLength(wall.height)} high. Press [ or ] to step through parts, arrow keys to move the selected one.`}
      tabIndex={0}
      data-many={selectMany || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onKeyDown={onKeyDown}
    >
      <svg width={size.width} height={size.height}>
        <Drawing wall={current} items={shown} view={view} dimensions={dimensions} />

        {ghost && (
          <g
            opacity={0.9}
            transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}
          >
            <PartShape item={ghost} wallHeight={wall.height} />
          </g>
        )}

        {guides.map((g) =>
          g.axis === 'x' ? (
            <path
              key={`x${g.at}`}
              d={`M${view.x + g.at * view.scale} ${wallBox.y - 8}V${wallBox.y + wallBox.h + 8}`}
              className="guide"
            />
          ) : (
            <path
              key={`y${g.at}`}
              d={`M${wallBox.x - 8} ${view.y + (wall.height - g.at) * view.scale}H${wallBox.x + wallBox.w + 8}`}
              className="guide"
            />
          ),
        )}

        {[...selected, ...(ghost ? [ghost] : [])].map((item) => {
          const r = toScreen(view, wall, item);
          return (
            <rect
              key={item.id}
              x={r.x - 2}
              y={r.y - 2}
              width={r.w + 4}
              height={r.h + 4}
              className="selected"
            />
          );
        })}

        {focus && <Position item={focus} wall={wall} view={view} />}

        {single &&
          !ghost &&
          handlesFor(single).map((handle) => {
            const p = handlePoint(toScreen(view, wall, single), handle);
            const across = handle === 'left' || handle === 'right';
            return (
              <g
                key={handle}
                data-handle={handle}
                className={across ? 'handle handle-x' : 'handle handle-y'}
                transform={`translate(${p.x} ${p.y})`}
              >
                <circle r={20} fill="transparent" />
                <rect
                  x={across ? -5 : -11}
                  y={across ? -11 : -5}
                  width={across ? 10 : 22}
                  height={across ? 22 : 10}
                  rx={4}
                />
              </g>
            );
          })}

        {marquee && (
          <rect
            x={marquee.x}
            y={marquee.y}
            width={marquee.w}
            height={marquee.h}
            className="marquee"
          />
        )}
        <TapeRulers wall={wall} view={view} size={size} highlight={focusBox} />
      </svg>
    </div>
  );
}

/** Distances from the part to the wall's ends and the floor, plus its own length. */
function Position({ item, wall, view }: { item: Item; wall: Wall; view: View }) {
  const r = toScreen(view, wall, item);
  const wallRight = view.x + wall.width * view.scale;
  const floor = view.y + wall.height * view.scale;
  const tall = r.h > 60;
  const y = tall ? r.y + r.h * 0.68 : r.y + r.h / 2;
  const x = r.w > 60 ? r.x + r.w * 0.3 : r.x + r.w / 2;
  const upright = PARTS[item.kind].resize === 'y';
  const own = formatLength(upright ? item.h : item.w);
  return (
    <g className="position">
      <Dimension axis="x" from={view.x} to={r.x} at={y} inches={item.x} color={CHALK} />
      <Dimension
        axis="x"
        from={r.x + r.w}
        to={wallRight}
        at={y}
        inches={wall.width - right(item)}
        color={CHALK}
      />
      {item.y * view.scale > 30 && (
        <Dimension
          axis="y"
          from={r.y + r.h}
          to={floor}
          at={x}
          inches={item.y}
          color={CHALK}
        />
      )}
      {PARTS[item.kind].lumber || item.kind === 'shelf' ? (
        upright ? (
          <Label
            x={r.x + r.w + 12}
            y={r.y + r.h * 0.35}
            color={CHALK}
            halo="#ffffff"
            rotate
          >
            {own}
          </Label>
        ) : (
          <Label x={r.x + r.w / 2} y={r.y - 12} color={CHALK} halo="#ffffff">
            {own}
          </Label>
        )
      ) : null}
    </g>
  );
}
