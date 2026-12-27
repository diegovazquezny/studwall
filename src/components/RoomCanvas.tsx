import { useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { isRound, isWallOpening, WALL_THICKNESS } from '../lib/furniture';
import { overlapsX, overlapsY, type Guide, type SnapOptions } from '../lib/geometry';
import {
  axisOf,
  clearances,
  dragItems,
  extent,
  footprint,
  hitRoom,
  keepInRoom,
  normalAngle,
  resizeItem,
  resizeRoom,
  ROOM_LIMITS,
  roomBounds,
  type RoomHandle,
} from '../lib/room';
import type { Point, Rect, Room, RoomItem } from '../lib/types';
import { formatLength, roundTo, toTape } from '../lib/units';
import { useViewport } from '../lib/useViewport';
import { zoomAt, type Size, type View } from '../lib/view';
import { CHALK, Dimension, Label } from './Drawing';
import { FurnitureShape } from './FurnitureShape';
import { RoomDrawing, type RoomDrawingOptions } from './RoomDrawing';
import { TapeRulers } from './TapeRulers';

interface Props {
  room: Room;
  selection: string[];
  onSelect: (ids: string[]) => void;
  /** Receives the room after a finished drag. */
  onCommit: (room: Room) => void;
  view: View;
  onView: (view: View) => void;
  size: Size;
  onSize: (size: Size) => void;
  snap: SnapOptions;
  drawing: RoomDrawingOptions;
  /** Taps add to the selection and drags draw a selection box. */
  selectMany: boolean;
  /** Item being dragged in from the list. */
  ghost: RoomItem | null;
}

type WallHandle = 'width' | 'length';

/**
 * Items are held by id, never as copies: pressing on the canvas also finishes whatever
 * was being typed in the details panel, and that edit has to survive the drag.
 */
type Gesture =
  | { type: 'tap-or-pan'; start: Point; view: View; hits: RoomItem[]; moved: boolean }
  | { type: 'marquee'; start: Point; hits: RoomItem[]; moved: boolean }
  | {
      type: 'move';
      start: Point;
      ids: string[];
      hits: RoomItem[];
      wasSelected: boolean;
      moved: boolean;
    }
  | { type: 'resize'; start: Point; id: string; handle: RoomHandle; moved: boolean }
  | { type: 'turn'; start: Point; id: string; moved: boolean }
  | { type: 'walls'; start: Point; handle: WallHandle; moved: boolean }
  | { type: 'pinch'; distance: number; middle: Point; view: View };

interface Draft {
  room: Room;
  guides: Guide[];
}

const HANDLE_GAP = 14;
/** Handles stay this far from the middle, leaving small things a spot to be moved by. */
const HANDLE_REACH = 42;
const TURN_GAP = 34;
const HANDLE_CLEAR = 30;
/** Wall handles sit near corners, clear of most doors and of the view buttons. */
const CORNER_GAP = 26;
const TURN_STEP = 15;

const toWorld = (view: View, p: Point): Point => ({
  x: (p.x - view.x) / view.scale,
  y: (p.y - view.y) / view.scale,
});
const toPixels = (view: View, p: Point): Point => ({
  x: view.x + p.x * view.scale,
  y: view.y + p.y * view.scale,
});

/** Which way a side of an item faces, as a unit vector in the room. */
function facing(item: RoomItem, handle: RoomHandle): Point {
  const u = axisOf(item.angle);
  return {
    right: u,
    left: { x: -u.x, y: -u.y },
    front: { x: -u.y, y: u.x },
    back: { x: u.y, y: -u.x },
  }[handle];
}

const halfOf = (item: RoomItem, handle: RoomHandle) =>
  (handle === 'left' || handle === 'right' ? item.w : item.d) / 2;

export function RoomCanvas(props: Props) {
  const { room, selection, onSelect, onCommit, view, onView, size, onSize } = props;
  const { snap, drawing, selectMany, ghost } = props;

  const host = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<Gesture | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [marquee, setMarquee] = useState<Rect | null>(null);
  useViewport(host, view, onView, onSize);

  const local = (e: ReactPointerEvent): Point => {
    const box = host.current?.getBoundingClientRect();
    return { x: e.clientX - (box?.left ?? 0), y: e.clientY - (box?.top ?? 0) };
  };

  const current = draft?.room ?? room;
  const selected = current.items.filter((i) => selection.includes(i.id));
  const single = selected.length === 1 ? selected[0] : undefined;

  function cancelGesture() {
    gesture.current = null;
    setDraft(null);
    setMarquee(null);
  }

  function startHandle(target: Element, start: Point, at: Point): Gesture | null {
    const name = target.closest('[data-handle]')?.getAttribute('data-handle');
    if (!name) return null;
    if (name === 'width' || name === 'length')
      return { type: 'walls', start, handle: name, moved: false };
    // A press on the item itself moves it, even where a handle's touch area reaches in.
    if (!single || hitRoom([single], at, 0).length > 0) return null;
    if (name === 'turn') return { type: 'turn', start, id: single.id, moved: false };
    const handle = name as RoomHandle;
    return { type: 'resize', start, id: single.id, handle, moved: false };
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
    if (e.button === 1) {
      gesture.current = { type: 'tap-or-pan', start: p, view, hits: [], moved: true };
      return;
    }

    const at = toWorld(view, p);
    const held = startHandle(e.target as Element, p, at);
    if (held) {
      gesture.current = held;
      return;
    }

    const touch = e.pointerType !== 'mouse';
    const hits = hitRoom(room.items, at, (touch ? 14 : 5) / view.scale);
    if (selectMany || e.shiftKey) {
      gesture.current = { type: 'marquee', start: p, hits, moved: false };
      return;
    }
    const onSelected = hits.some((h) => selection.includes(h.id));
    const first = hits[0];
    // With a finger, only something already selected moves, so panning is safe anywhere.
    if (onSelected || (first && !touch)) {
      if (!onSelected && first) onSelect([first.id]);
      gesture.current = {
        type: 'move',
        start: p,
        ids: onSelected ? selection : first ? [first.id] : [],
        hits,
        wasSelected: onSelected,
        moved: false,
      };
      return;
    }
    gesture.current = { type: 'tap-or-pan', start: p, view, hits, moved: false };
  }

  const othersThan = (moving: RoomItem[]) =>
    room.items.filter((i) => !moving.some((m) => m.id === i.id));

  function preview(changed: RoomItem[], guides: Guide[]) {
    const byId = new Map(changed.map((i) => [i.id, i]));
    const items = room.items.map((i) => byId.get(i.id) ?? i);
    setDraft({ room: { ...room, items }, guides });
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
      const zoomed = zoomAt(
        g.view,
        g.middle,
        Math.hypot(a.x - b.x, a.y - b.y) / g.distance,
      );
      onView({
        ...zoomed,
        x: zoomed.x + (a.x + b.x) / 2 - g.middle.x,
        y: zoomed.y + (a.y + b.y) / 2 - g.middle.y,
      });
      return;
    }

    const dx = p.x - g.start.x;
    const dy = p.y - g.start.y;
    if (!g.moved) {
      if (Math.hypot(dx, dy) < (e.pointerType === 'mouse' ? 4 : 8)) return;
      g.moved = true;
    }
    const by = { x: dx / view.scale, y: dy / view.scale };
    const options = e.altKey ? { ...snap, tolerance: 0 } : snap;
    if (g.type === 'walls') {
      const to = g.handle === 'width' ? room.width + by.x : room.length + by.y;
      const inches = toTape(
        Math.max(ROOM_LIMITS.min, Math.min(ROOM_LIMITS.max, roundTo(to, snap.grid))),
      );
      setDraft({ room: resizeRoom(room, { [g.handle]: inches }), guides: [] });
      return;
    }
    if (g.type === 'turn') {
      // The handle hangs off the front, a quarter turn on from the item's own x axis.
      const item = room.items.find((i) => i.id === g.id);
      if (!item) return;
      const at = toWorld(view, p);
      const degrees = (Math.atan2(at.y - item.y, at.x - item.x) * 180) / Math.PI - 90;
      const angle = normalAngle(roundTo(degrees, e.altKey ? 1 : TURN_STEP));
      preview([keepInRoom({ ...item, angle }, room)], []);
      return;
    }
    if (g.type === 'resize') {
      const item = room.items.find((i) => i.id === g.id);
      if (!item) return;
      const out = facing(item, g.handle);
      const half = halfOf(item, g.handle);
      const to = { x: item.x + out.x * half + by.x, y: item.y + out.y * half + by.y };
      const { items, guides } = resizeItem(
        item,
        g.handle,
        to,
        othersThan([item]),
        room,
        options,
      );
      preview(items, guides);
      return;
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
    } else if (g.type === 'move') {
      const moving = room.items.filter((i) => g.ids.includes(i.id));
      if (moving.length === 0) return;
      const { items, guides } = dragItems(moving, by, othersThan(moving), room, options);
      preview(items, guides);
    }
  }

  function toggle(item: RoomItem) {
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
    if (g.type === 'resize' || g.type === 'turn' || g.type === 'walls') {
      if (draft) onCommit(draft.room);
      cancelGesture();
      return;
    }
    const first = g.hits[0];
    if (g.type === 'marquee') {
      if (marquee) {
        const a = toWorld(view, marquee);
        const b = toWorld(view, { x: marquee.x + marquee.w, y: marquee.y + marquee.h });
        const inside = room.items
          .filter((i) => {
            const box = footprint(i);
            return overlapsX(box, a.x, b.x) && overlapsY(box, a.y, b.y);
          })
          .map((i) => i.id);
        onSelect([...new Set([...selection, ...inside])]);
      } else if (first) toggle(first);
    } else if (g.type === 'move') {
      if (g.moved) {
        if (draft) onCommit(draft.room);
      } else if (g.wasSelected && g.hits.length > 1) {
        // Tapping something selected again reaches whatever is underneath it.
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
    const order = [...room.items].sort((a, b) => a.x - b.x || a.y - b.y);
    if (order.length === 0) return;
    const at = order.findIndex((i) => i.id === selection[0]);
    const next =
      e.key === ']'
        ? order[(at + 1) % order.length]
        : order[at <= 0 ? order.length - 1 : at - 1];
    if (next) onSelect([next.id]);
  }

  const focus = ghost ?? single;
  const highlight = ghost
    ? footprint(ghost)
    : selected.length > 0
      ? roomBounds(selected)
      : null;
  const width = room.width * view.scale;
  const length = room.length * view.scale;
  const wall = WALL_THICKNESS * view.scale;

  return (
    <div
      ref={host}
      className="canvas"
      role="application"
      aria-label={`${room.name} from above, ${formatLength(room.width)} wide by ${formatLength(room.length)} long. Press [ or ] to step through items, arrow keys to move the selected one, R to turn it.`}
      tabIndex={0}
      data-many={selectMany || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onKeyDown={onKeyDown}
    >
      <svg width={size.width} height={size.height}>
        <RoomDrawing room={current} view={view} {...drawing} />

        {ghost && (
          <g
            opacity={0.9}
            transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}
          >
            <FurnitureShape item={ghost} />
          </g>
        )}

        {(draft?.guides ?? []).map((g) => (
          <path
            key={`${g.axis}${g.at}`}
            d={
              g.axis === 'x'
                ? `M${view.x + g.at * view.scale} ${view.y - 8}v${length + 16}`
                : `M${view.x - 8} ${view.y + g.at * view.scale}h${width + 16}`
            }
            className="guide"
          />
        ))}

        {[...selected, ...(ghost ? [ghost] : [])].map((item) => {
          const c = toPixels(view, item);
          const w = item.w * view.scale + 4;
          const h = item.d * view.scale + 4;
          return (
            <rect
              key={item.id}
              x={-w / 2}
              y={-h / 2}
              width={w}
              height={h}
              transform={`translate(${c.x} ${c.y}) rotate(${item.angle})`}
              className="selected"
            />
          );
        })}

        {focus && <Measurements item={focus} room={current} view={view} />}
        {single && !ghost && <ItemHandles item={single} view={view} />}

        {selected.length === 0 && !ghost && (
          <>
            <Handle
              name="width"
              at={{
                x: view.x + current.width * view.scale + wall / 2,
                y: view.y + CORNER_GAP,
              }}
              sideways
            />
            <Handle
              name="length"
              at={{
                x: view.x + CORNER_GAP,
                y: view.y + current.length * view.scale + wall / 2,
              }}
            />
          </>
        )}

        {marquee && (
          <rect
            x={marquee.x}
            y={marquee.y}
            width={marquee.w}
            height={marquee.h}
            className="marquee"
          />
        )}
        <TapeRulers
          wall={extent(current)}
          view={view}
          size={size}
          highlight={highlight}
          fromTop
        />
      </svg>
    </div>
  );
}

function Handle(props: { name: string; at: Point; sideways?: boolean; angle?: number }) {
  const { name, at, sideways, angle = 0 } = props;
  return (
    <g
      data-handle={name}
      className={sideways ? 'handle handle-x' : 'handle handle-y'}
      transform={`translate(${at.x} ${at.y}) rotate(${angle})`}
    >
      <circle r={18} fill="transparent" />
      <rect
        x={sideways ? -5 : -11}
        y={sideways ? -11 : -5}
        width={sideways ? 10 : 22}
        height={sideways ? 22 : 10}
        rx={4}
      />
    </g>
  );
}

function ItemHandles({ item, view }: { item: RoomItem; view: View }) {
  const opening = isWallOpening(item);
  const spot = (handle: RoomHandle, extra = 0) => {
    const out = facing(item, handle);
    const c = toPixels(view, item);
    const edge = halfOf(item, handle) * view.scale + HANDLE_GAP;
    const reach = Math.max(edge, HANDLE_REACH) + extra;
    return { x: c.x + out.x * reach, y: c.y + out.y * reach };
  };
  const handles: RoomHandle[] = opening
    ? ['left', 'right']
    : ['left', 'right', 'back', 'front'];
  const from = spot('front');
  const turn = spot('front', TURN_GAP);
  return (
    <>
      {!opening && !isRound(item) && (
        <g data-handle="turn" className="handle handle-turn">
          <path d={`M${from.x} ${from.y}L${turn.x} ${turn.y}`} />
          <circle cx={turn.x} cy={turn.y} r={20} fill="transparent" stroke="none" />
          <circle cx={turn.x} cy={turn.y} r={8} className="knob" />
        </g>
      )}
      {handles.map((handle) => {
        // Drawn upright at right angles so the resize cursor matches the direction.
        const level = Math.abs(facing(item, handle).x) > Math.SQRT1_2;
        const own = handle === 'left' || handle === 'right';
        return (
          <Handle
            key={handle}
            name={handle}
            at={spot(handle)}
            sideways={level}
            angle={item.angle + (level === own ? 0 : 90)}
          />
        );
      })}
    </>
  );
}

/** Open space around an item, plus its own size. */
function Measurements({ item, room, view }: { item: RoomItem; room: Room; view: View }) {
  const c = toPixels(view, item);
  const own =
    isRound(item) || isWallOpening(item)
      ? formatLength(item.w)
      : `${formatLength(item.w)} × ${formatLength(item.d)}`;
  const turned = item.angle % 90 === 0 ? '' : `, ${item.angle}°`;
  return (
    <g className="position">
      {clearances(item, room).map((gap) => {
        const origin = gap.axis === 'x' ? view.x : view.y;
        const across = gap.axis === 'x' ? view.y : view.x;
        // Drawn beside the resize handle where the gap allows, so neither hides the other.
        const low = across + gap.low * view.scale;
        const high = across + gap.high * view.scale;
        const beside = (gap.axis === 'x' ? c.y : c.x) - HANDLE_CLEAR;
        const at = beside >= low && beside <= high ? beside : (low + high) / 2;
        return (
          <Dimension
            key={`${gap.axis}${gap.from}`}
            axis={gap.axis}
            from={origin + gap.from * view.scale}
            to={origin + gap.to * view.scale}
            at={at}
            inches={gap.to - gap.from}
            color={CHALK}
          />
        );
      })}
      <Label x={c.x} y={c.y + 16} color={CHALK} halo="#ffffff">
        {own + turned}
      </Label>
    </g>
  );
}
