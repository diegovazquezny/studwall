import { bayAt, contains, keepInside, snapMove, type SnapOptions } from './geometry';
import { frameOpening, frameWall, isFramed, studSpace } from './framing';
import { isOpening, PARTS, thickness, uid } from './parts';
import { KINDS, STOCKS } from './types';
import type { Item, Kind, Point, Project, Rect, Stock, Wall } from './types';

export const LIMITS = {
  width: { min: 12, max: 1200 },
  height: { min: 12, max: 360 },
} as const;

/** 92 5/8" precut studs plus three plates: the usual "8 foot" wall. */
export const STANDARD_HEIGHT = 97.125;

export interface WallOptions {
  name: string;
  width: number;
  height: number;
  spacing?: number;
  framed?: boolean;
}

export function createWall(options: WallOptions): Wall {
  const wall: Wall = {
    id: uid(),
    name: options.name,
    width: options.width,
    height: options.height,
    spacing: options.spacing ?? 16,
    stock: '2x4',
    doubleTop: true,
    autoFrame: true,
    items: [],
  };
  return options.framed === false ? wall : frameWall(wall);
}

export function createProject(name: string, wall: WallOptions): Project {
  return { id: uid(), name, updatedAt: Date.now(), walls: [createWall(wall)] };
}

/** What a first-time visitor sees: a real wall they can start pulling apart. */
export function createStarterProject(): Project {
  const project = createProject('My first wall', {
    name: 'Wall 1',
    width: 144,
    height: STANDARD_HEIGHT,
  });
  const [wall] = project.walls;
  if (!wall) return project;
  const openings: Item[] = [
    { id: uid(), kind: 'door', x: 100, y: 0, w: 34, h: 82.5 },
    { id: uid(), kind: 'window', x: 48, y: 34.5, w: 36, h: 48 },
  ];
  const shelves: Item[] = [30, 46, 62].map((y) => ({
    id: uid(),
    kind: 'shelf',
    x: 4,
    y,
    w: 32,
    h: 0.75,
  }));
  project.walls = [frameWall({ ...wall, items: [...openings, ...shelves] })];
  return project;
}

interface Size {
  w: number;
  h: number;
  stock?: Stock;
  face?: boolean;
}

function defaultSize(kind: Kind, wall: Wall): Size {
  const space = studSpace(wall);
  const upright = space.top - space.bottom;
  const lumber = (stock: Stock, length: number, face = false): Size =>
    PARTS[kind].resize === 'y'
      ? { w: thickness(stock, face), h: length, stock, face }
      : { w: length, h: thickness(stock, face), stock, face };
  switch (kind) {
    case 'stud':
    case 'king':
      return lumber(wall.stock, upright);
    case 'jack':
      return lumber(wall.stock, Math.min(81, upright));
    case 'cripple':
      return lumber(wall.stock, Math.min(24, upright));
    case 'bottom-plate':
    case 'top-plate':
      return lumber(wall.stock, wall.width);
    case 'header':
      return lumber('2x6', 39, true);
    case 'sill':
      return lumber(wall.stock, 36);
    case 'blocking':
      return lumber(wall.stock, wall.spacing - 1.5);
    case 'beam':
      return lumber('2x4', 48, true);
    case 'window':
      return { w: 36, h: 48 };
    case 'door':
      return { w: 34, h: 82.5 };
    case 'drywall':
    case 'plywood':
      return { w: 96, h: 48 };
    case 'shelf':
      return { w: 36, h: 0.75 };
    case 'bracket':
      return { w: 1, h: 8 };
    case 'cabinet':
      return { w: 30, h: 30 };
    case 'outlet':
      return { w: 2.25, h: 3.75 };
    case 'box':
      return { w: 24, h: 24 };
  }
}

/** Builds a part where it was dropped, sized and seated the way it would be installed. */
export function placePart(
  kind: Kind,
  center: Point,
  wall: Wall,
  options: SnapOptions,
): Item {
  const size = defaultSize(kind, wall);
  const space = studSpace(wall);
  const base: Item = {
    ...size,
    id: uid(),
    kind,
    w: Math.min(size.w, wall.width),
    h: Math.min(size.h, wall.height),
    x: 0,
    y: 0,
  };

  switch (kind) {
    case 'bottom-plate':
      return base;
    case 'top-plate': {
      const stacked = wall.items.some((i) => i.kind === 'top-plate')
        ? space.top
        : wall.height;
      return { ...base, y: Math.max(0, stacked - base.h) };
    }
    case 'blocking': {
      const bay = bayAt(wall, center);
      if (bay.to - bay.from >= 1) {
        const { box } = snapMove(
          { x: bay.from, y: center.y - base.h / 2, w: bay.to - bay.from, h: base.h },
          [],
          wall,
          options,
          false,
        );
        return { ...base, x: bay.from, w: bay.to - bay.from, y: box.y };
      }
      break;
    }
  }

  let y = center.y - base.h / 2;
  if (kind === 'stud' || kind === 'king' || kind === 'jack') y = space.bottom;
  if (kind === 'door') y = 0;
  const layout = kind === 'stud' || kind === 'king' || kind === 'jack';
  const free = { ...base, x: center.x - base.w / 2, y };
  const { box } = snapMove(free, wall.items, wall, options, layout);
  return layout || kind === 'door' ? { ...box, y } : box;
}

/** Adds a part, framing it straight away if it's an opening in a framed wall. */
export function addPart(wall: Wall, item: Item): Wall {
  const next = { ...wall, items: [...wall.items, item] };
  const hasPlates = wall.items.some((i) => i.kind === 'top-plate');
  return isOpening(item) && wall.autoFrame && hasPlates
    ? frameOpening(next, item.id)
    : next;
}

/** A spot for a part added by tapping: near `around`, but not on top of its twin. */
export function findFreeSpot(
  kind: Kind,
  around: Point,
  wall: Wall,
  options: SnapOptions,
): Item {
  const taken = (r: Rect) =>
    wall.items.some(
      (i) =>
        i.kind === kind && contains(i, { x: r.x + r.w / 2, y: r.y + r.h / 2 }) && r.w > 0,
    );
  const first = placePart(kind, around, wall, options);
  if (!taken(first)) return first;
  const vertical = PARTS[kind].resize === 'x' || kind === 'shelf';
  const step = vertical ? 8 : Math.max(first.w, wall.spacing / 2);
  const limit = vertical ? wall.height : wall.width;
  for (let d = step; d < limit; d += step) {
    for (const offset of [d, -d]) {
      const p = vertical
        ? { x: around.x, y: around.y + offset }
        : { x: around.x + offset, y: around.y };
      if (p.x < 0 || p.x > wall.width || p.y < 0 || p.y > wall.height) continue;
      const spot = placePart(kind, p, wall, options);
      if (!taken(spot)) return spot;
    }
  }
  return first;
}

/** Copies parts a little to the right. Openings keep being framed if they were. */
export function duplicateItems(wall: Wall, ids: string[]): { wall: Wall; ids: string[] } {
  const sources = wall.items.filter((i) => ids.includes(i.id));
  let next = wall;
  const newIds: string[] = [];
  for (const source of sources) {
    // Members made for a copied opening are regenerated with it.
    if (source.openingId && ids.includes(source.openingId)) continue;
    const shift =
      PARTS[source.kind].resize === 'x' || source.kind === 'shelf'
        ? { x: source.x, y: source.y + Math.max(12, source.h) }
        : { x: source.x + Math.max(wall.spacing, source.w + 6), y: source.y };
    const copy = keepInside({ ...source, ...shift, id: uid() }, wall);
    delete copy.openingId;
    next = { ...next, items: [...next.items, copy] };
    if (isOpening(source) && isFramed(wall.items, source)) {
      next = frameOpening(next, copy.id);
    }
    newIds.push(copy.id);
  }
  return { wall: next, ids: newIds };
}

/* ---------- Reading untrusted data (localStorage and backup files) ---------- */

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown, fallback: string) =>
  typeof v === 'string' && v.trim() ? v.slice(0, 120) : fallback;

function number(v: unknown, min: number, max: number): number | null {
  return typeof v === 'number' && Number.isFinite(v)
    ? Math.max(min, Math.min(max, v))
    : null;
}

function readItem(v: unknown): Item | null {
  if (!isObject(v) || !KINDS.includes(v.kind as Kind)) return null;
  const x = number(v.x, -2400, 2400);
  const y = number(v.y, -2400, 2400);
  const w = number(v.w, 0.0625, 2400);
  const h = number(v.h, 0.0625, 2400);
  if (x === null || y === null || w === null || h === null) return null;
  const item: Item = { id: text(v.id, uid()), kind: v.kind as Kind, x, y, w, h };
  if (PARTS[item.kind].lumber) {
    item.stock = STOCKS.includes(v.stock as Stock) ? (v.stock as Stock) : '2x4';
    if (typeof v.face === 'boolean') item.face = v.face;
  }
  if (typeof v.label === 'string' && v.label) item.label = v.label.slice(0, 120);
  if (typeof v.openingId === 'string') item.openingId = v.openingId;
  return item;
}

function readWall(v: unknown, index: number): Wall | null {
  if (!isObject(v)) return null;
  const width = number(v.width, LIMITS.width.min, LIMITS.width.max);
  const height = number(v.height, LIMITS.height.min, LIMITS.height.max);
  if (width === null || height === null) return null;
  const seen = new Set<string>();
  const items = (Array.isArray(v.items) ? v.items : [])
    .map(readItem)
    .filter((i): i is Item => {
      if (!i || seen.has(i.id)) return false;
      seen.add(i.id);
      return true;
    });
  return {
    id: text(v.id, uid()),
    name: text(v.name, `Wall ${index + 1}`),
    width,
    height,
    spacing: number(v.spacing, 8, 48) ?? 16,
    stock: v.stock === '2x6' ? '2x6' : '2x4',
    doubleTop: v.doubleTop !== false,
    autoFrame: v.autoFrame !== false,
    items,
  };
}

/** Turns unknown JSON into a project, dropping anything malformed. */
export function readProject(v: unknown): Project | null {
  if (!isObject(v) || !Array.isArray(v.walls)) return null;
  const walls = v.walls.map(readWall).filter((w): w is Wall => w !== null);
  if (walls.length === 0) return null;
  return {
    id: text(v.id, uid()),
    name: text(v.name, 'Untitled project'),
    updatedAt: number(v.updatedAt, 0, Number.MAX_SAFE_INTEGER) ?? Date.now(),
    walls,
  };
}
