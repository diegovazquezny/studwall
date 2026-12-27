import { drawOrder, isVerticalFraming } from './parts';
import type { Extent, Item, Point, Rect, Wall } from './types';
import { roundTo, toTape } from './units';

export const EPS = 0.02;

export const right = (r: Rect) => r.x + r.w;
export const top = (r: Rect) => r.y + r.h;

export function overlapsX(a: Rect, from: number, to: number): boolean {
  return a.x < to - EPS && right(a) > from + EPS;
}

export function overlapsY(a: Rect, from: number, to: number): boolean {
  return a.y < to - EPS && top(a) > from + EPS;
}

export function contains(r: Rect, p: Point): boolean {
  return p.x >= r.x && p.x <= right(r) && p.y >= r.y && p.y <= top(r);
}

export function bounds(rects: Rect[]): Rect {
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  return {
    x,
    y,
    w: Math.max(...rects.map(right)) - x,
    h: Math.max(...rects.map(top)) - y,
  };
}

/** Moves a rectangle the least distance needed to sit inside the wall or room. */
export function keepInside<T extends Rect>(rect: T, wall: Extent): T {
  return {
    ...rect,
    x: Math.max(0, Math.min(rect.x, wall.width - rect.w)),
    y: Math.max(0, Math.min(rect.y, wall.height - rect.h)),
  };
}

export function isOutside(rect: Rect, wall: Extent): boolean {
  return (
    rect.x < -EPS ||
    rect.y < -EPS ||
    right(rect) > wall.width + EPS ||
    top(rect) > wall.height + EPS
  );
}

/**
 * Parts under a point, topmost first. When nothing is directly under it, returns the
 * nearest part within `slop` inches: a stud is only a few pixels wide on a phone.
 */
export function hitTest(items: Item[], p: Point, slop: number): Item[] {
  const exact = drawOrder(items)
    .filter((i) => contains(i, p))
    .reverse();
  if (exact.length > 0) return exact;
  let best: Item | null = null;
  let bestDistance = slop;
  for (const item of items) {
    const dx = Math.max(item.x - p.x, 0, p.x - right(item));
    const dy = Math.max(item.y - p.y, 0, p.y - top(item));
    const distance = Math.hypot(dx, dy);
    if (distance <= bestDistance) {
      best = item;
      bestDistance = distance;
    }
  }
  return best ? [best] : [];
}

export interface SnapOptions {
  /** How close, in inches, an edge must be to catch. Zero turns part snapping off. */
  tolerance: number;
  grid: number;
}

export interface Guide {
  axis: 'x' | 'y';
  at: number;
}

export interface Targets {
  edges: number[];
  centers: number[];
}

function targetsX(others: Item[], wall: Wall, layout: boolean): Targets {
  const centers = [wall.width / 2, ...others.map((o) => o.x + o.w / 2)];
  if (layout) {
    for (let c = wall.spacing; c < wall.width; c += wall.spacing) centers.push(c);
  }
  return {
    edges: [0, wall.width, ...others.flatMap((o) => [o.x, right(o)])],
    centers,
  };
}

function targetsY(others: Item[], wall: Wall): Targets {
  return {
    edges: [0, wall.height, ...others.flatMap((o) => [o.y, top(o)])],
    centers: others.map((o) => o.y + o.h / 2),
  };
}

export function nearest(
  value: number,
  targets: number[],
  tolerance: number,
): number | null {
  let best: number | null = null;
  let distance = tolerance;
  for (const t of targets) {
    const d = Math.abs(t - value);
    if (d <= distance) {
      best = t;
      distance = d;
    }
  }
  return best;
}

export function snapSpan(start: number, size: number, targets: Targets, o: SnapOptions) {
  if (o.tolerance > 0) {
    const options = [
      { offset: 0, at: nearest(start, targets.edges, o.tolerance) },
      { offset: size, at: nearest(start + size, targets.edges, o.tolerance) },
      { offset: size / 2, at: nearest(start + size / 2, targets.centers, o.tolerance) },
    ].flatMap(({ offset, at }) =>
      at === null
        ? []
        : [{ start: at - offset, at, distance: Math.abs(at - offset - start) }],
    );
    options.sort((a, b) => a.distance - b.distance);
    const best = options[0];
    if (best) return { start: best.start, guide: best.at };
  }
  return { start: roundTo(start, o.grid), guide: null };
}

/** Snaps a moving box to other parts, the stud layout and the grid, in that order. */
export function snapMove<T extends Rect>(
  box: T,
  others: Item[],
  wall: Wall,
  options: SnapOptions,
  layout: boolean,
): { box: T; guides: Guide[] } {
  const sx = snapSpan(box.x, box.w, targetsX(others, wall, layout), options);
  const sy = snapSpan(box.y, box.h, targetsY(others, wall), options);
  const snapped = keepInside({ ...box, x: toTape(sx.start), y: toTape(sy.start) }, wall);
  const guides: Guide[] = [];
  if (sx.guide !== null) guides.push({ axis: 'x', at: sx.guide });
  if (sy.guide !== null) guides.push({ axis: 'y', at: sy.guide });
  return { box: snapped, guides };
}

export type Handle = 'left' | 'right' | 'top' | 'bottom';
const MIN_SIZE = 0.75;

/** Drags one edge of a part to `to` (inches), snapping it along the way. */
export function resizeEdge(
  item: Item,
  handle: Handle,
  to: number,
  others: Item[],
  wall: Wall,
  options: SnapOptions,
): { item: Item; guides: Guide[] } {
  const horizontal = handle === 'left' || handle === 'right';
  const { edges } = horizontal ? targetsX(others, wall, false) : targetsY(others, wall);
  const limit = horizontal ? wall.width : wall.height;
  const caught = options.tolerance > 0 ? nearest(to, edges, options.tolerance) : null;
  let at = Math.max(0, Math.min(limit, toTape(caught ?? roundTo(to, options.grid))));
  const guides: Guide[] =
    caught === null ? [] : [{ axis: horizontal ? 'x' : 'y', at: caught }];

  switch (handle) {
    case 'left':
      at = Math.min(at, right(item) - MIN_SIZE);
      return { item: { ...item, x: at, w: right(item) - at }, guides };
    case 'right':
      at = Math.max(at, item.x + MIN_SIZE);
      return { item: { ...item, w: at - item.x }, guides };
    case 'bottom':
      at = Math.min(at, top(item) - MIN_SIZE);
      return { item: { ...item, y: at, h: top(item) - at }, guides };
    case 'top':
      at = Math.max(at, item.y + MIN_SIZE);
      return { item: { ...item, h: at - item.y }, guides };
  }
}

/** The clear bay around a point: the faces of the nearest uprights on each side. */
export function bayAt(wall: Wall, p: Point): { from: number; to: number } {
  let from = 0;
  let to = wall.width;
  for (const item of wall.items) {
    if (!isVerticalFraming(item) || !overlapsY(item, p.y - 0.5, p.y + 0.5)) continue;
    const center = item.x + item.w / 2;
    if (center <= p.x) from = Math.max(from, right(item));
    else to = Math.min(to, item.x);
  }
  return { from, to };
}

/** Uprights a part crosses, left to right: what a shelf could be screwed into. */
export function studsBehind(wall: Wall, item: Item): Item[] {
  return wall.items
    .filter(
      (s) =>
        isVerticalFraming(s) &&
        overlapsX(s, item.x, right(item)) &&
        overlapsY(s, item.y, top(item)),
    )
    .sort((a, b) => a.x - b.x);
}
