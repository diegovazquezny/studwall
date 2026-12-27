import { armOf, FURNITURE, isRound, isWallOpening, WALL_THICKNESS } from './furniture';
import {
  bounds,
  EPS,
  isOutside,
  keepInside,
  nearest,
  overlapsX,
  overlapsY,
  right,
  snapSpan,
  top,
  type Guide,
  type SnapOptions,
  type Targets,
} from './geometry';
import { uid } from './parts';
import { isObject, number, text } from './read';
import {
  ROOM_KINDS,
  type Extent,
  type Point,
  type Rect,
  type Room,
  type RoomItem,
  type RoomKind,
} from './types';
import { roundTo, toTape } from './units';

export const ROOM_LIMITS = { min: 24, max: 1200 } as const;
const MIN_SIZE = 1;
const MIN_OPENING = 6;
/**
 * How near a wall something must be, in inches, to turn and sit against it. Less for a TV
 * or shelf, so it can still stand on a cabinet that's against the wall.
 */
const REACH = { back: 10, mounted: 5 };

export function createRoom(name: string, width: number, length: number): Room {
  return { id: uid(), name, width, length, items: [] };
}

export const extent = (room: Room): Extent => ({
  width: room.width,
  height: room.length,
});

/* ---------- Shapes and turning ---------- */

/** Direction of an item's own x axis in the room. Exact at right angles. */
export function axisOf(angle: number): Point {
  const r = (angle * Math.PI) / 180;
  const exact = (v: number) => Math.round(v * 1e9) / 1e9 + 0;
  return { x: exact(Math.cos(r)), y: exact(Math.sin(r)) };
}

export function toRoom(item: RoomItem, p: Point): Point {
  const u = axisOf(item.angle);
  return { x: item.x + p.x * u.x - p.y * u.y, y: item.y + p.x * u.y + p.y * u.x };
}

export function toItem(item: RoomItem, p: Point): Point {
  const u = axisOf(item.angle);
  const dx = p.x - item.x;
  const dy = p.y - item.y;
  return { x: dx * u.x + dy * u.y, y: dy * u.x - dx * u.y };
}

/** Corner points of an item around its own center, before turning. */
function corners(item: RoomItem): Point[] {
  const x = item.w / 2;
  const y = item.d / 2;
  if (item.kind === 'triangle') {
    return [
      { x: 0, y: -y },
      { x, y },
      { x: -x, y },
    ];
  }
  const arm = armOf(item);
  if (arm !== null) {
    const m = item.flip ? -1 : 1;
    return [
      { x: -x * m, y: -y },
      { x: x * m, y: -y },
      { x: x * m, y },
      { x: (x - arm) * m, y },
      { x: -x * m, y: arm - y },
    ];
  }
  return [
    { x: -x, y: -y },
    { x, y: -y },
    { x, y },
    { x: -x, y },
  ];
}

/** The upright box that just holds an item, however it's turned. */
export function footprint(item: RoomItem): Rect {
  if (isRound(item) || item.kind === 'oval') {
    const u = axisOf(item.angle);
    const w = Math.hypot(item.w * u.x, item.d * u.y);
    const h = Math.hypot(item.w * u.y, item.d * u.x);
    return { x: item.x - w / 2, y: item.y - h / 2, w, h };
  }
  return bounds(corners(item).map((p) => ({ ...toRoom(item, p), w: 0, h: 0 })));
}

export const roomBounds = (items: RoomItem[]) => bounds(items.map(footprint));

function covers(item: RoomItem, p: Point): boolean {
  const q = toItem(item, p);
  const { w, d } = item;
  if (Math.abs(q.x) > w / 2 || Math.abs(q.y) > d / 2) return false;
  if (isRound(item) || item.kind === 'oval') return Math.hypot(q.x / w, q.y / d) <= 0.5;
  if (item.kind === 'triangle') return Math.abs(q.x) / w <= (q.y + d / 2) / d / 2;
  const arm = armOf(item);
  if (arm === null) return true;
  return q.y <= arm - d / 2 || (item.flip ? -q.x : q.x) >= w / 2 - arm;
}

/** Items under a point, topmost first, or else the nearest one within `slop` inches. */
export function hitRoom(items: RoomItem[], p: Point, slop: number): RoomItem[] {
  const exact = items.filter((i) => covers(i, p)).reverse();
  if (exact.length > 0) return exact;
  let best: RoomItem | null = null;
  let distance = slop;
  for (const item of items) {
    // The empty corner of an L isn't "near" it: whatever stands there comes first.
    const q = toItem(item, p);
    const dx = Math.abs(q.x) - item.w / 2;
    const dy = Math.abs(q.y) - item.d / 2;
    if (dx <= 0 && dy <= 0) continue;
    const away = Math.hypot(Math.max(0, dx), Math.max(0, dy));
    if (away <= distance) {
      best = item;
      distance = away;
    }
  }
  return best ? [best] : [];
}

/* ---------- Walls ---------- */

/** The four walls clockwise from the top. An item backed onto one is turned side × 90°. */
export type Side = 0 | 1 | 2 | 3;
const SIDES: Side[] = [0, 1, 2, 3];

export const sideOf = (item: RoomItem) =>
  (((Math.round(item.angle / 90) % 4) + 4) % 4) as Side;
export const isLevel = (side: Side) => side === 0 || side === 2;
export const sideLength = (room: Room, side: Side) =>
  isLevel(side) ? room.width : room.length;

/** Distance along the wall an item is on, from the left or top corner to its center. */
export const alongWall = (item: RoomItem) => (isLevel(sideOf(item)) ? item.x : item.y);

function wallDistance(room: Room, side: Side, p: Point): number {
  const past = (v: number, max: number) => Math.max(-v, 0, v - max);
  const offEnd = isLevel(side) ? past(p.x, room.width) : past(p.y, room.length);
  const off = [p.y, room.width - p.x, room.length - p.y, p.x][side] as number;
  return Math.hypot(off, offEnd);
}

export function nearestSide(room: Room, p: Point): Side {
  return SIDES.reduce((a, b) =>
    wallDistance(room, b, p) < wallDistance(room, a, p) ? b : a,
  );
}

/** Backs an item onto a wall, or sets it into the wall if it's an opening. */
export function putOnWall(
  item: RoomItem,
  room: Room,
  side: Side,
  along: number,
): RoomItem {
  const length = sideLength(room, side);
  const { w } = item;
  const at = w >= length ? length / 2 : Math.max(w / 2, Math.min(length - w / 2, along));
  const off = isWallOpening(item) ? -WALL_THICKNESS / 2 : item.d / 2;
  const spot = [
    { x: at, y: off },
    { x: room.width - off, y: at },
    { x: at, y: room.length - off },
    { x: off, y: at },
  ][side] as Point;
  return { ...item, ...spot, angle: side * 90 };
}

/** False when something is too big for the room, or for the wall it's set in. */
export function fits(item: RoomItem, room: Room): boolean {
  return isWallOpening(item)
    ? item.w <= sideLength(room, sideOf(item)) + EPS
    : !isOutside(footprint(item), extent(room));
}

/** Moves an item the least distance needed to be in the room, or back in its wall. */
export function keepInRoom(item: RoomItem, room: Room): RoomItem {
  if (isWallOpening(item)) return putOnWall(item, room, sideOf(item), alongWall(item));
  const from = footprint(item);
  const to = keepInside(from, extent(room));
  return { ...item, x: item.x + to.x - from.x, y: item.y + to.y - from.y };
}

export function resizeRoom(room: Room, size: { width?: number; length?: number }): Room {
  const next = { ...room, ...size };
  return { ...next, items: next.items.map((i) => keepInRoom(i, next)) };
}

/* ---------- Moving and snapping ---------- */

const middle = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

function targets(others: RoomItem[], room: Room, axis: 'x' | 'y'): Targets {
  const boxes = others.map(footprint);
  const max = axis === 'x' ? room.width : room.length;
  return {
    edges: [
      0,
      max,
      ...boxes.flatMap((b) => (axis === 'x' ? [b.x, right(b)] : [b.y, top(b)])),
    ],
    centers: [max / 2, ...boxes.map((b) => middle(b)[axis])],
  };
}

export interface Moved {
  items: RoomItem[];
  guides: Guide[];
}

function snapAlong(
  item: RoomItem,
  side: Side,
  p: Point,
  others: RoomItem[],
  room: Room,
  options: SnapOptions,
): Moved {
  const axis = isLevel(side) ? 'x' : 'y';
  const { start, guide } = snapSpan(
    p[axis] - item.w / 2,
    item.w,
    targets(others, room, axis),
    options,
  );
  return {
    items: [putOnWall(item, room, side, toTape(start) + item.w / 2)],
    guides: guide === null ? [] : [{ axis, at: guide }],
  };
}

/** Puts one item at a point: into a wall, against a wall, or lined up on the floor. */
function settle(
  item: RoomItem,
  p: Point,
  others: RoomItem[],
  room: Room,
  options: SnapOptions,
  hugsWalls: boolean,
): Moved {
  const side = nearestSide(room, p);
  const reach = FURNITURE[item.kind].wall === 'mounted' ? REACH.mounted : REACH.back;
  const near = wallDistance(room, side, p) <= item.d / 2 + reach;
  if (isWallOpening(item) || (hugsWalls && near)) {
    return snapAlong(item, side, p, others, room, options);
  }
  return shift([{ ...item, ...p }], { x: 0, y: 0 }, others, room, options);
}

function shift(
  items: RoomItem[],
  by: Point,
  others: RoomItem[],
  room: Room,
  options: SnapOptions,
): Moved {
  const loose = items.filter((i) => !isWallOpening(i));
  if (loose.length === 0) return shiftOpenings(items, by, others, room, options);
  const guides: Guide[] = [];
  const box = roomBounds(loose);
  const sx = snapSpan(box.x + by.x, box.w, targets(others, room, 'x'), options);
  const sy = snapSpan(box.y + by.y, box.h, targets(others, room, 'y'), options);
  const to = keepInside(
    { ...box, x: toTape(sx.start), y: toTape(sy.start) },
    extent(room),
  );
  const delta = { x: to.x - box.x, y: to.y - box.y };
  if (sx.guide !== null) guides.push({ axis: 'x', at: sx.guide });
  if (sy.guide !== null) guides.push({ axis: 'y', at: sy.guide });
  return { items: slideAll(items, delta, room), guides };
}

const sameAxis = (item: RoomItem, axis: 'x' | 'y') =>
  isLevel(sideOf(item)) === (axis === 'x');

/** The stretch of wall that openings on one axis take up between them. */
function wallSpan(openings: RoomItem[], axis: 'x' | 'y') {
  const on = openings.filter((i) => sameAxis(i, axis));
  if (on.length === 0) return null;
  const start = Math.min(...on.map((i) => alongWall(i) - i.w / 2));
  return { start, size: Math.max(...on.map((i) => alongWall(i) + i.w / 2)) - start };
}

/** Cuts a move short so openings reach a corner together, keeping their spacing. */
function limitOpenings(openings: RoomItem[], by: Point, room: Room): Point {
  const limit = (axis: 'x' | 'y') => {
    const span = wallSpan(openings, axis);
    const length = axis === 'x' ? room.width : room.length;
    if (!span || span.size > length) return 0;
    return Math.max(-span.start, Math.min(length - span.size - span.start, by[axis])) + 0;
  };
  return { x: limit('x'), y: limit('y') };
}

/** Moves furniture freely, and openings along the walls they're in. */
function slideAll(items: RoomItem[], by: Point, room: Room): RoomItem[] {
  const along = limitOpenings(items.filter(isWallOpening), by, room);
  return items.map((i) => {
    if (!isWallOpening(i)) return { ...i, x: i.x + by.x, y: i.y + by.y };
    const side = sideOf(i);
    return putOnWall(i, room, side, alongWall(i) + (isLevel(side) ? along.x : along.y));
  });
}

/** Drags a group made only of doors and windows, which snaps along the walls. */
function shiftOpenings(
  items: RoomItem[],
  by: Point,
  others: RoomItem[],
  room: Room,
  options: SnapOptions,
): Moved {
  const guides: Guide[] = [];
  const snapped = (axis: 'x' | 'y') => {
    const span = wallSpan(items, axis);
    if (!span) return 0;
    const lines = targets(others, room, axis);
    const { start, guide } = snapSpan(span.start + by[axis], span.size, lines, options);
    if (guide !== null) guides.push({ axis, at: guide });
    return toTape(start) - span.start;
  };
  const delta = { x: snapped('x'), y: snapped('y') };
  return { items: slideAll(items, delta, room), guides };
}

/** How far furniture can go in a direction before it reaches the walls. */
function limitLoose(loose: RoomItem[], by: Point, room: Room): Point {
  if (loose.length === 0) return by;
  const box = roomBounds(loose);
  const to = keepInside({ ...box, x: box.x + by.x, y: box.y + by.y }, extent(room));
  return { x: to.x - box.x, y: to.y - box.y };
}

/** Drags items by a distance. A lone door or TV can hop from wall to wall. */
export function dragItems(
  items: RoomItem[],
  by: Point,
  others: RoomItem[],
  room: Room,
  options: SnapOptions,
): Moved {
  const [first] = items;
  if (first && items.length === 1 && FURNITURE[first.kind].wall !== undefined) {
    const mounted = FURNITURE[first.kind].wall === 'mounted' && first.angle % 90 === 0;
    const p = { x: first.x + by.x, y: first.y + by.y };
    return settle(first, p, others, room, options, mounted);
  }
  return shift(items, by, others, room, options);
}

/** Moves items an exact distance, stopping the whole group at the walls. */
export function nudgeItems(room: Room, ids: string[], by: Point): Room {
  const moving = room.items.filter((i) => ids.includes(i.id));
  const loose = moving.filter((i) => !isWallOpening(i));
  const moved = slideAll(moving, limitLoose(loose, by, room), room);
  const same = moved.every((m, n) => m.x === moving[n]?.x && m.y === moving[n]?.y);
  if (same) return room;
  const byId = new Map(moved.map((i) => [i.id, i]));
  return { ...room, items: room.items.map((i) => byId.get(i.id) ?? i) };
}

/** Turns items together around their shared middle. Openings stay in their walls. */
export function turnItems(room: Room, ids: string[], degrees: number): Room {
  const loose = room.items.filter((i) => ids.includes(i.id) && !isWallOpening(i));
  if (loose.length === 0) return room;
  const [only] = loose;
  const c = loose.length === 1 && only ? only : middle(roomBounds(loose));
  const u = axisOf(degrees);
  const turned = loose.map((i) => {
    const dx = i.x - c.x;
    const dy = i.y - c.y;
    return {
      ...i,
      x: c.x + dx * u.x - dy * u.y,
      y: c.y + dx * u.y + dy * u.x,
      angle: normalAngle(i.angle + degrees),
    };
  });
  const box = roomBounds(turned);
  const to = keepInside(box, extent(room));
  const byId = new Map(
    turned.map((i) => [i.id, { ...i, x: i.x + to.x - box.x, y: i.y + to.y - box.y }]),
  );
  return { ...room, items: room.items.map((i) => byId.get(i.id) ?? i) };
}

export const normalAngle = (degrees: number) => ((degrees % 360) + 360) % 360;

/* ---------- Sizing ---------- */

export type RoomHandle = 'left' | 'right' | 'back' | 'front';

/** Drags one side of an item to a point, keeping the opposite side where it is. */
export function resizeItem(
  item: RoomItem,
  handle: RoomHandle,
  to: Point,
  others: RoomItem[],
  room: Room,
  options: SnapOptions,
): Moved {
  const wide = handle === 'left' || handle === 'right';
  const u = axisOf(item.angle);
  const sign = handle === 'right' || handle === 'front' ? 1 : -1;
  // Unit vector pointing out of the side being dragged.
  const out = wide ? { x: u.x * sign, y: u.y * sign } : { x: -u.y * sign, y: u.x * sign };
  const half = (wide ? item.w : item.d) / 2;
  const fixed = { x: item.x - out.x * half, y: item.y - out.y * half };
  let size = (to.x - fixed.x) * out.x + (to.y - fixed.y) * out.y;
  const guides: Guide[] = [];

  if (item.angle % 90 === 0) {
    const axis = out.x !== 0 ? 'x' : 'y';
    const direction = out[axis];
    const max = axis === 'x' ? room.width : room.length;
    const edge = fixed[axis] + size * direction;
    const caught =
      options.tolerance > 0
        ? nearest(edge, targets(others, room, axis).edges, options.tolerance)
        : null;
    const at = Math.max(0, Math.min(max, caught ?? roundTo(edge, options.grid)));
    size = (at - fixed[axis]) * direction;
    if (caught !== null) guides.push({ axis, at: caught });
  } else {
    size = roundTo(size, options.grid);
  }
  size = Math.max(isWallOpening(item) ? MIN_OPENING : MIN_SIZE, toTape(size));

  const next = {
    ...item,
    x: fixed.x + (out.x * size) / 2,
    y: fixed.y + (out.y * size) / 2,
    ...(isRound(item) ? { w: size, d: size } : wide ? { w: size } : { d: size }),
  };
  return { items: [keepInRoom(next, room)], guides };
}

/** Sets an exact size. The back stays put, so furniture against a wall stays there. */
export function sizeItem(
  item: RoomItem,
  size: { w?: number; d?: number },
  room: Room,
): RoomItem {
  const w = size.w ?? item.w;
  const d = isRound(item) ? w : (size.d ?? item.d);
  const center = toRoom(item, { x: 0, y: isRound(item) ? 0 : (d - item.d) / 2 });
  return keepInRoom({ ...item, ...center, w, d }, room);
}

/* ---------- Adding ---------- */

export function newItem(kind: RoomKind): RoomItem {
  const { w, d } = FURNITURE[kind];
  return { id: uid(), kind, x: 0, y: 0, w, d, angle: 0 };
}

/** Where something dragged in from the list would land. */
export function placeItem(
  kind: RoomKind,
  p: Point,
  room: Room,
  options: SnapOptions,
): RoomItem {
  const item = newItem(kind);
  const hugs = FURNITURE[kind].wall !== undefined;
  const { items } = settle(item, p, room.items, room, options, hugs);
  return keepInRoom(items[0] ?? item, room);
}

const LEVELS = { under: 0, floor: 1, over: 2 };
const levelOf = (item: RoomItem) => LEVELS[FURNITURE[item.kind].level ?? 'floor'];

/** Adds an item above its own kind of thing: rugs at the bottom, lamps on top. */
export function addItem(room: Room, item: RoomItem): Room {
  const at = room.items.findLastIndex((i) => levelOf(i) <= levelOf(item)) + 1;
  return { ...room, items: room.items.toSpliced(at, 0, item) };
}

const overlap = (a: Rect, b: Rect) =>
  overlapsX(a, b.x, right(b)) && overlapsY(a, b.y, top(b));

/** A clear spot for something added by tapping, as near to `around` as there is one. */
export function findSpot(
  kind: RoomKind,
  around: Point,
  room: Room,
  options: SnapOptions,
): RoomItem {
  const item = newItem(kind);
  const { wall } = FURNITURE[kind];
  if (wall === 'opening' || wall === 'mounted') {
    // A shelf shouldn't land across a doorway, nor a window behind a TV.
    const rivals = room.items.filter((i) =>
      ['opening', 'mounted'].includes(FURNITURE[i.kind].wall ?? ''),
    );
    const clash = (a: RoomItem, b: RoomItem) =>
      sideOf(a) === sideOf(b) && Math.abs(alongWall(a) - alongWall(b)) < (a.w + b.w) / 2;
    for (const side of SIDES) {
      const length = sideLength(room, side);
      if (length < item.w) continue;
      for (let d = 0; d <= length / 2; d += 6) {
        for (const along of [length / 2 + d, length / 2 - d]) {
          const spot = putOnWall(item, room, side, along);
          if (!rivals.some((r) => clash(r, spot))) return spot;
        }
      }
    }
    return putOnWall(item, room, 0, room.width / 2);
  }

  const level = levelOf(item);
  const rivals = room.items.filter((i) => !isWallOpening(i) && levelOf(i) === level);
  const at = (p: Point) => {
    const { items } = shift([{ ...item, ...p }], { x: 0, y: 0 }, [], room, {
      ...options,
      tolerance: 0,
    });
    return keepInRoom(items[0] ?? item, room);
  };
  const first = at(around);
  const reach = Math.max(room.width, room.length);
  for (let r = 0; r <= reach; r += 6) {
    for (let turn = 0; turn < 360; turn += 45) {
      const u = axisOf(turn);
      const spot = at({ x: around.x + u.x * r, y: around.y + u.y * r });
      if (!rivals.some((o) => overlap(footprint(o), footprint(spot)))) return spot;
      if (r === 0) break;
    }
  }
  return first;
}

/**
 * Copies items a little to one side, keeping their arrangement. Goes down and right, or
 * whichever other way has more room when a wall is in the way.
 */
export function duplicateInRoom(
  room: Room,
  ids: string[],
): { room: Room; ids: string[] } {
  const sources = room.items.filter((i) => ids.includes(i.id));
  const loose = sources.filter((i) => !isWallOpening(i));
  const openings = sources.filter(isWallOpening);
  const farthest = (moves: Point[]) =>
    moves.reduce((a, b) =>
      Math.abs(b.x) + Math.abs(b.y) > Math.abs(a.x) + Math.abs(a.y) + EPS ? b : a,
    );

  const by = farthest(
    [
      { x: 6, y: 6 },
      { x: -6, y: -6 },
      { x: 6, y: -6 },
      { x: -6, y: 6 },
    ].map((p) => limitLoose(loose, p, room)),
  );
  // Openings step past their whole group, so copies don't land on the originals.
  const pastGroup = (axis: 'x' | 'y') => {
    const step = (wallSpan(openings, axis)?.size ?? 0) + 6;
    return farthest(
      [step, -step].map((v) =>
        limitOpenings(openings, axis === 'x' ? { x: v, y: 0 } : { x: 0, y: v }, room),
      ),
    )[axis];
  };
  const along = { x: pastGroup('x'), y: pastGroup('y') };

  const copies = sources.map((source) => {
    const copy = { ...source, id: uid() };
    if (!isWallOpening(source)) return { ...copy, x: copy.x + by.x, y: copy.y + by.y };
    const side = sideOf(source);
    const step = isLevel(side) ? along.x : along.y;
    // A wall with no space left at all passes its copy to the wall across the room.
    const to = step === 0 ? (((side + 2) % 4) as Side) : side;
    return putOnWall(copy, room, to, alongWall(source) + step);
  });
  return { room: copies.reduce(addItem, room), ids: copies.map((i) => i.id) };
}

export function restack(room: Room, ids: string[], to: 'front' | 'back'): Room {
  const moving = room.items.filter((i) => ids.includes(i.id));
  const rest = room.items.filter((i) => !ids.includes(i.id));
  return { ...room, items: to === 'front' ? [...rest, ...moving] : [...moving, ...rest] };
}

/* ---------- Measuring ---------- */

export interface Clearance {
  axis: 'x' | 'y';
  /** Ends of the gap. */
  from: number;
  to: number;
  /** The stretch, on the other axis, over which the gap is this wide. */
  low: number;
  high: number;
}

/**
 * The narrowest open space on each side of an item, across its full width, to the next
 * piece of furniture or the wall. Things it overlaps don't count, and neither do rugs.
 */
export function clearances(item: RoomItem, room: Room): Clearance[] {
  const opening = isWallOpening(item);
  const others = room.items
    .filter((i) => {
      if (i.id === item.id) return false;
      if (opening) return isWallOpening(i) && sideOf(i) === sideOf(item);
      return !isWallOpening(i) && FURNITURE[i.kind].level !== 'under';
    })
    .map(footprint);

  const measure = (axis: 'x' | 'y'): Clearance[] => {
    // Start and end of a box along the gap (a, b) and across it (c, d).
    const ends = (r: Rect) =>
      axis === 'x'
        ? { a: r.x, b: right(r), c: r.y, d: top(r) }
        : { a: r.y, b: top(r), c: r.x, d: right(r) };
    const own = ends(footprint(item));
    let before = { at: 0, low: own.c, high: own.d };
    let after = { ...before, at: axis === 'x' ? room.width : room.length };
    for (const o of others.map(ends)) {
      const low = Math.max(o.c, own.c);
      const high = Math.min(o.d, own.d);
      if (high - low <= EPS) continue;
      if (o.b <= own.a + EPS && o.b > before.at) before = { at: o.b, low, high };
      if (o.a >= own.b - EPS && o.a < after.at) after = { at: o.a, low, high };
    }
    return [
      { axis, from: before.at, to: own.a, low: before.low, high: before.high },
      { axis, from: own.b, to: after.at, low: after.low, high: after.high },
    ];
  };

  const level = isLevel(sideOf(item));
  return [
    ...(!opening || level ? measure('x') : []),
    ...(!opening || !level ? measure('y') : []),
  ].filter((gap) => gap.to - gap.from > EPS);
}

/* ---------- Reading untrusted data ---------- */

function readRoomItem(v: unknown): RoomItem | null {
  if (!isObject(v) || !ROOM_KINDS.includes(v.kind as RoomKind)) return null;
  const x = number(v.x, -2400, 2400);
  const y = number(v.y, -2400, 2400);
  const w = number(v.w, 0.25, ROOM_LIMITS.max);
  const d = number(v.d, 0.25, ROOM_LIMITS.max);
  if (x === null || y === null || w === null || d === null) return null;
  const item: RoomItem = {
    id: text(v.id, uid()),
    kind: v.kind as RoomKind,
    x,
    y,
    w,
    d,
    angle: normalAngle(number(v.angle, -3600, 3600) ?? 0),
  };
  if (typeof v.label === 'string' && v.label) item.label = v.label.slice(0, 120);
  if (typeof v.color === 'string' && /^#[0-9a-f]{6}$/i.test(v.color))
    item.color = v.color;
  if (v.flip === true) item.flip = true;
  if (v.outward === true) item.outward = true;
  return item;
}

export function readRoom(v: unknown, index: number): Room | null {
  if (!isObject(v)) return null;
  const width = number(v.width, ROOM_LIMITS.min, ROOM_LIMITS.max);
  const length = number(v.length, ROOM_LIMITS.min, ROOM_LIMITS.max);
  if (width === null || length === null) return null;
  const seen = new Set<string>();
  const items = (Array.isArray(v.items) ? v.items : [])
    .map(readRoomItem)
    .filter((i): i is RoomItem => {
      if (!i || seen.has(i.id)) return false;
      seen.add(i.id);
      return true;
    });
  const room = {
    id: text(v.id, uid()),
    name: text(v.name, `Room ${index + 1}`),
    width,
    length,
    items,
  };
  // Doors and windows must sit exactly in a wall; furniture is left as it was saved.
  return {
    ...room,
    items: items.map((i) => (isWallOpening(i) ? keepInRoom(i, room) : i)),
  };
}
