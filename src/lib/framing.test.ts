import { describe, expect, it } from 'vitest';
import { applyEdit, frameWall, resizeWall, studPositions } from './framing';
import { isOutside, overlapsX, overlapsY, right, top } from './geometry';
import { PARTS } from './parts';
import { addPart, createWall, duplicateItems } from './project';
import type { Item, Wall } from './types';

const build = (width = 144) => createWall({ name: 'W', width, height: 97.125 });
const of = (wall: Wall, kind: Item['kind']) => wall.items.filter((i) => i.kind === kind);
const opening = (kind: 'window' | 'door', x: number, over: Partial<Item> = {}): Item =>
  kind === 'door'
    ? { id: 'o', kind, x, y: 0, w: 34, h: 82.5, ...over }
    : { id: 'o', kind, x, y: 34.5, w: 36, h: 48, ...over };

/** No two pieces of lumber may occupy the same space. */
function expectBuildable(wall: Wall) {
  const lumber = wall.items.filter((i) => PARTS[i.kind].lumber);
  for (const a of lumber) {
    expect(isOutside(a, wall), `${a.kind} outside wall`).toBe(false);
    for (const b of lumber) {
      if (a === b) continue;
      const clash = overlapsX(a, b.x, right(b)) && overlapsY(a, b.y, top(b));
      expect(clash, `${a.kind}@${a.x} overlaps ${b.kind}@${b.x}`).toBe(false);
    }
  }
}

describe('stud layout', () => {
  it('centers studs on 16" marks with one at each end', () => {
    expect(studPositions(48, 16)).toEqual([0, 15.25, 31.25, 46.5]);
  });

  it('gives a 12 foot wall ten studs at 92 5/8"', () => {
    const studs = of(build(), 'stud');
    expect(studs).toHaveLength(10);
    expect(new Set(studs.map((s) => s.h))).toEqual(new Set([92.625]));
  });

  it.each([24, 40, 97, 144.5, 301.25])('never overlaps lumber at %s" wide', (width) => {
    expectBuildable(build(width));
  });
});

describe('openings', () => {
  it('frames a window with kings, jacks, header, sill and cripples', () => {
    const wall = addPart(build(), opening('window', 50));
    expect(of(wall, 'king')).toHaveLength(2);
    expect(of(wall, 'jack').map((j) => top(j))).toEqual([82.5, 82.5]);
    expect(of(wall, 'header')[0]).toMatchObject({
      x: 48.5,
      y: 82.5,
      w: 39,
      stock: '2x6',
    });
    expect(of(wall, 'sill')[0]).toMatchObject({ y: 33, w: 36 });
    expect(of(wall, 'cripple').length).toBeGreaterThan(2);
    expectBuildable(wall);
  });

  it('cuts the bottom plate at a door', () => {
    const wall = addPart(build(), opening('door', 60));
    expect(of(wall, 'bottom-plate').map((p) => [p.x, right(p)])).toEqual([
      [0, 60],
      [94, 144],
    ]);
    expect(of(wall, 'sill')).toHaveLength(0);
    expectBuildable(wall);
  });

  it.each([0, 3, 3.5, 4.2, 10, 47, 104, 106.4, 110])(
    'stays buildable with a door at %s"',
    (x) => {
      const wall = addPart(build(), opening('door', x));
      expectBuildable(wall);
      expect(
        wall.items.some((i) => i.x === 0 && (i.kind === 'stud' || i.kind === 'king')),
      ).toBe(true);
    },
  );

  it('moves the framing with the opening and closes the old gap', () => {
    const before = addPart(build(), opening('door', 20));
    const moved = before.items.map((i) => (i.id === 'o' ? { ...i, x: 90 } : i));
    const after = applyEdit(before, moved);
    const direct = addPart(build(), opening('door', 90));
    const shape = (w: Wall) =>
      w.items.map((i) => `${i.kind} ${i.x} ${i.y} ${i.w}`).sort();
    expect(shape(after)).toEqual(shape(direct));
  });

  it('restores the plain wall when the opening is deleted', () => {
    const before = addPart(build(), opening('door', 60));
    const after = applyEdit(
      before,
      before.items.filter((i) => i.id !== 'o'),
    );
    expect(of(after, 'stud')).toHaveLength(10);
    expect(of(after, 'bottom-plate')).toHaveLength(1);
    expect(after.items).toHaveLength(build().items.length);
  });

  it('leaves the opening bare when automatic framing is off', () => {
    const wall = addPart({ ...build(), autoFrame: false }, opening('window', 50));
    expect(of(wall, 'king')).toHaveLength(0);
    expect(of(frameWall(wall), 'king')).toHaveLength(2);
  });

  it('frames the copy when a framed opening is duplicated', () => {
    const wall = addPart(build(240), opening('window', 20));
    const copy = duplicateItems(wall, ['o']);
    expect(of(copy.wall, 'window')).toHaveLength(2);
    expect(of(copy.wall, 'king')).toHaveLength(4);
    expectBuildable(copy.wall);
  });
});

describe('resizeWall', () => {
  it('stretches studs and plates when the wall gets taller and wider', () => {
    const wall = resizeWall(build(), 192, 109.125);
    expect(new Set(of(wall, 'stud').map((s) => s.h))).toEqual(new Set([104.625]));
    expect(of(wall, 'stud').map((s) => s.x)).toEqual(studPositions(192, 16));
    expect(new Set(of(wall, 'top-plate').map((p) => p.w))).toEqual(new Set([192]));
    expectBuildable(wall);
  });

  it('closes the end when the wall gets shorter', () => {
    const wall = resizeWall(build(), 100, 97.125);
    expect(of(wall, 'stud').map((s) => s.x)).toEqual(studPositions(100, 16));
    expectBuildable(wall);
  });

  it('keeps custom parts untouched', () => {
    const shelf: Item = { id: 's', kind: 'shelf', x: 5, y: 40, w: 30, h: 0.75 };
    const wall = resizeWall(addPart(build(), shelf), 120, 97.125);
    expect(wall.items).toContainEqual(shelf);
  });
});
