import { EPS, overlapsX, overlapsY, right, top } from './geometry';
import { ACTUAL, isOpening, isVerticalFraming, thickness, uid } from './parts';
import type { Item, Kind, Rect, Stock, Wall } from './types';
import { toTape } from './units';

const T = ACTUAL['2x4'].edge;
/** A jack and a king on each side of an opening. */
const SIDE = T * 2;

const same = (a: number, b: number) => Math.abs(a - b) < EPS;

/** The space studs fill: above the bottom plate and below the lowest top plate. */
export function studSpace(wall: Wall): { bottom: number; top: number } {
  const bottoms = wall.items.filter((i) => i.kind === 'bottom-plate').map(top);
  const tops = wall.items.filter((i) => i.kind === 'top-plate').map((i) => i.y);
  return {
    bottom: bottoms.length > 0 ? Math.max(...bottoms) : 0,
    top: tops.length > 0 ? Math.min(...tops) : wall.height,
  };
}

/** Left edges of the studs: one at each end, the rest centered on the layout marks. */
export function studPositions(width: number, spacing: number): number[] {
  const last = width - T;
  const xs = [0];
  for (let k = 1; k * spacing - T / 2 + T <= last + EPS; k += 1) {
    const x = toTape(k * spacing - T / 2);
    if (x >= T) xs.push(x);
  }
  if (last > 0) xs.push(toTape(last));
  return xs;
}

function make(
  wall: Wall,
  kind: Kind,
  rect: Rect,
  extra: Pick<Item, 'openingId' | 'stock' | 'face'> = {},
): Item {
  return { id: uid(), kind, stock: wall.stock, ...rect, ...extra };
}

/** Header size the drawing starts with. A drafting default, not an engineering table. */
export function defaultHeader(span: number, room: number): Stock | null {
  const sizes: Stock[] = ['2x6', '2x8', '2x10', '2x12'];
  const wanted = span <= 48 ? 0 : span <= 72 ? 1 : span <= 96 ? 2 : 3;
  for (const size of sizes.slice(0, wanted + 1).reverse()) {
    if (ACTUAL[size].face <= room + EPS) return size;
  }
  return room >= ACTUAL['2x4'].face - EPS ? '2x4' : null;
}

/** Nudges an opening so its king studs land on, or clear of, the end studs. */
function seat(opening: Item, wall: Wall): Item {
  const min = SIDE;
  const max = wall.width - SIDE - opening.w;
  if (max < min) return opening;
  let x = Math.max(min, Math.min(max, opening.x));
  if (x > min && x < min + T) x = x - min < T / 2 ? min : min + T;
  if (x < max && x > max - T) x = max - x < T / 2 ? max : max - T;
  return { ...opening, x: toTape(Math.max(min, Math.min(max, x))) };
}

/** Adds kings, jacks, header, sill and cripples around a window or door. */
export function frameOpening(wall: Wall, openingId: string): Wall {
  const found = wall.items.find((i) => i.id === openingId);
  if (!found || !isOpening(found)) return wall;
  const o = seat(found, wall);
  const space = studSpace(wall);
  const tag = { openingId };
  const from = o.x - SIDE;
  const to = right(o) + SIDE;
  const added: Item[] = [];
  const add = (kind: Kind, rect: Rect, extra = {}) => {
    if (rect.w <= EPS || rect.h < 0.5) return;
    added.push(make(wall, kind, rect, { ...tag, ...extra }));
  };

  const fullHeight = space.top - space.bottom;
  const openTop = Math.min(top(o), space.top);
  for (const x of [from, to - T]) {
    add('king', { x, y: space.bottom, w: T, h: fullHeight });
  }
  for (const x of [from + T, right(o)]) {
    add('jack', { x, y: space.bottom, w: T, h: openTop - space.bottom });
  }

  const layout = studPositions(wall.width, wall.spacing);
  const cripples = (a: number, b: number, y: number, h: number) => {
    const inner = layout.filter((x) => x >= a + T - EPS && x + T <= b - T + EPS);
    for (const x of [a, ...inner, b - T]) add('cripple', { x, y, w: T, h });
  };

  const headerStock = defaultHeader(o.w, space.top - openTop);
  if (headerStock) {
    const h = thickness(headerStock, true);
    add(
      'header',
      { x: from + T, y: openTop, w: o.w + SIDE, h },
      { stock: headerStock, face: true },
    );
    cripples(from + T, to - T, openTop + h, space.top - openTop - h);
  }

  const sillY = o.y - T;
  if (sillY >= space.bottom - EPS) {
    add('sill', { x: o.x, y: sillY, w: o.w, h: T });
    cripples(o.x, right(o), space.bottom, sillY - space.bottom);
  }

  const items = wall.items
    .filter((i) => i.openingId !== openingId)
    .filter((i) => !(i.kind === 'stud' && overlapsX(i, from, to)))
    .flatMap((i) => {
      if (i.id === openingId) return [o];
      // A door, or a window to the floor, needs the bottom plate cut away.
      if (
        i.kind === 'bottom-plate' &&
        o.y < top(i) - EPS &&
        overlapsX(i, o.x, right(o))
      ) {
        const pieces: Item[] = [];
        if (o.x - i.x > EPS) pieces.push({ ...i, w: o.x - i.x });
        if (right(i) - right(o) > EPS) {
          pieces.push({ ...i, id: uid(), x: right(o), w: right(i) - right(o) });
        }
        return pieces;
      }
      return [i];
    });
  return { ...wall, items: [...items, ...added] };
}

/** Fills in missing layout studs between two points, leaving openings clear. */
export function fillStuds(wall: Wall, from: number, to: number): Wall {
  const space = studSpace(wall);
  const blocked = wall.items.filter(
    (i) =>
      (isVerticalFraming(i) && i.kind !== 'cripple') ||
      (isOpening(i) && overlapsY(i, space.bottom, space.top)),
  );
  const studs = studPositions(wall.width, wall.spacing)
    .filter((x) => x < to - EPS && x + T > from + EPS)
    .filter((x) => !blocked.some((b) => overlapsX(b, x, x + T)))
    .map((x) =>
      make(wall, 'stud', { x, y: space.bottom, w: T, h: space.top - space.bottom }),
    );
  return { ...wall, items: [...wall.items, ...studs] };
}

/** Removes an opening's framing and closes the wall back up where it was. */
export function unframeOpening(wall: Wall, opening: Item): Wall {
  let items = wall.items.filter((i) => i.openingId !== opening.id);
  const leftPiece = items.find(
    (i) => i.kind === 'bottom-plate' && same(right(i), opening.x),
  );
  const rightPiece = items.find(
    (i) => i.kind === 'bottom-plate' && same(i.x, right(opening)),
  );
  if (leftPiece && rightPiece && same(leftPiece.y, rightPiece.y)) {
    items = items
      .filter((i) => i !== rightPiece)
      .map((i) => (i === leftPiece ? { ...i, w: right(rightPiece) - i.x } : i));
  }
  const bare = { ...wall, items };
  if (!items.some((i) => i.kind === 'stud')) return bare;
  // The opening itself may still be in the list at its old spot; ignore it here.
  const without = { ...bare, items: items.filter((i) => i.id !== opening.id) };
  const filled = fillStuds(without, opening.x - SIDE, right(opening) + SIDE);
  const studs = filled.items.slice(without.items.length);
  return { ...bare, items: [...items, ...studs] };
}

export const isFramed = (items: Item[], opening: Item) =>
  items.some((i) => i.openingId === opening.id);

/**
 * Applies an edit, then makes the framing of any window or door follow it: moved or
 * resized openings are re-framed in place, deleted ones are closed up.
 */
export function applyEdit(wall: Wall, next: Item[]): Wall {
  let result: Wall = { ...wall, items: next };
  for (const before of wall.items) {
    if (!isOpening(before) || !isFramed(wall.items, before)) continue;
    const after = next.find((i) => i.id === before.id);
    const moved =
      !after ||
      !same(after.x, before.x) ||
      !same(after.y, before.y) ||
      !same(after.w, before.w) ||
      !same(after.h, before.h);
    if (!moved) continue;
    result = unframeOpening(result, before);
    if (after) result = frameOpening(result, after.id);
  }
  return result;
}

const GENERATED: Kind[] = [
  'stud',
  'king',
  'jack',
  'cripple',
  'bottom-plate',
  'top-plate',
  'header',
  'sill',
];

/** Frames the whole wall from its settings. Keeps blocking, beams and everything else. */
export function frameWall(wall: Wall): Wall {
  const kept = wall.items.filter((i) => !GENERATED.includes(i.kind));
  const plate = (kind: Kind, y: number) =>
    make(wall, kind, { x: 0, y, w: wall.width, h: T });
  const plates = [plate('bottom-plate', 0), plate('top-plate', wall.height - T)];
  if (wall.doubleTop) plates.push(plate('top-plate', wall.height - T * 2));
  // Openings are framed after the studs, so hold them back while filling.
  const solid = fillStuds(
    { ...wall, items: [...kept.filter((i) => !isOpening(i)), ...plates] },
    0,
    wall.width,
  );
  let result: Wall = { ...solid, items: [...solid.items, ...kept.filter(isOpening)] };
  for (const opening of kept.filter(isOpening)) {
    result = frameOpening(result, opening.id);
  }
  return result;
}

/** Changes the wall's size, stretching the plates and studs that reach its edges. */
export function resizeWall(wall: Wall, width: number, height: number): Wall {
  const space = studSpace(wall);
  const dh = height - wall.height;
  let items = wall.items.flatMap((item): Item[] => {
    let next = item;
    if (dh !== 0) {
      if (item.kind === 'top-plate') next = { ...next, y: item.y + dh };
      else if (isVerticalFraming(item) && same(top(item), space.top)) {
        if (item.h + dh < 0.5) return [];
        next = { ...next, h: item.h + dh };
      }
    }
    const isPlate = item.kind === 'top-plate' || item.kind === 'bottom-plate';
    if (width !== wall.width && isPlate && same(right(item), wall.width)) {
      if (width - item.x < T) return [];
      next = { ...next, w: width - item.x };
    }
    return [next];
  });
  const result = { ...wall, width, height, items };
  if (width === wall.width || !items.some((i) => i.kind === 'stud')) return result;

  const oldEnd = wall.width - T;
  items = items.filter(
    (i) => i.kind !== 'stud' || !(same(i.x, oldEnd) || right(i) > width - T + EPS),
  );
  return fillStuds({ ...result, items }, Math.min(wall.width, width) - SIDE, width);
}
