import { describe, expect, it } from 'vitest';
import { bayAt, hitTest, resizeEdge, snapMove, studsBehind } from './geometry';
import { createWall, findFreeSpot, placePart } from './project';
import type { Item } from './types';
import { fitView, toScreen, toWall, zoomAt } from './view';

const wall = createWall({ name: 'W', width: 144, height: 97.125 });
const bare = { ...wall, items: [] as Item[] };
const snap = { tolerance: 2, grid: 0.25 };
const shelf: Item = { id: 's', kind: 'shelf', x: 10, y: 40, w: 36, h: 0.75 };

describe('snapping', () => {
  it('catches a neighboring edge and reports a guide', () => {
    const other: Item = { ...shelf, id: 'o', x: 60 };
    const { box, guides } = snapMove({ ...shelf, x: 23.2 }, [other], bare, snap, false);
    expect(box.x + box.w).toBe(60);
    expect(guides).toContainEqual({ axis: 'x', at: 60 });
  });

  it('falls back to the grid', () => {
    const { box } = snapMove({ ...shelf, x: 10.31, y: 40.1 }, [], bare, snap, false);
    expect(box).toMatchObject({ x: 10.25, y: 40 });
  });

  it('keeps parts inside the wall', () => {
    const { box } = snapMove({ ...shelf, x: 500, y: -20 }, [], bare, snap, false);
    expect(box).toMatchObject({ x: 108, y: 0 });
  });

  it('never resizes past the opposite edge', () => {
    const { item } = resizeEdge(shelf, 'left', 90, [], bare, snap);
    expect(item.w).toBe(0.75);
    expect(item.x + item.w).toBe(46);
  });
});

describe('placing parts', () => {
  it('seats a stud between the plates on the layout mark', () => {
    const stud = placePart(
      'stud',
      { x: 33, y: 10 },
      { ...wall, items: wall.items.filter((i) => i.kind !== 'stud') },
      snap,
    );
    expect(stud).toMatchObject({ x: 31.25, y: 1.5, h: 92.625 });
  });

  it('cuts blocking to fit the bay', () => {
    const block = placePart('blocking', { x: 40, y: 48 }, wall, snap);
    expect(block).toMatchObject({ x: 32.75, w: 14.5, h: 1.5 });
  });

  it('puts doors on the floor', () => {
    expect(placePart('door', { x: 60, y: 70 }, wall, snap).y).toBe(0);
  });

  it('avoids stacking a tapped part on its twin', () => {
    const first = findFreeSpot('shelf', { x: 60, y: 40 }, wall, snap);
    const second = findFreeSpot(
      'shelf',
      { x: 60, y: 40 },
      { ...wall, items: [...wall.items, first] },
      snap,
    );
    expect(second.y).not.toBe(first.y);
  });
});

describe('hit testing', () => {
  it('returns the topmost part first', () => {
    const sheet: Item = { id: 'd', kind: 'drywall', x: 0, y: 0, w: 96, h: 48 };
    const hits = hitTest([sheet, ...wall.items], { x: 16, y: 20 }, 0);
    expect(hits.map((h) => h.kind)).toEqual(['drywall', 'stud']);
  });

  it('forgives a near miss on a thin part', () => {
    expect(hitTest([shelf], { x: 20, y: 43 }, 4)).toEqual([shelf]);
    expect(hitTest([shelf], { x: 20, y: 50 }, 4)).toEqual([]);
  });

  it('finds the bay and the studs a shelf crosses', () => {
    expect(bayAt(wall, { x: 20, y: 40 })).toEqual({ from: 16.75, to: 31.25 });
    expect(studsBehind(wall, shelf).map((s) => s.x + 0.75)).toEqual([16, 32]);
  });
});

describe('view', () => {
  it('draws to scale: equal inches take equal pixels both ways', () => {
    const view = fitView(wall, { width: 800, height: 600 });
    const s = toScreen(view, wall, { x: 0, y: 0, w: 10, h: 10 });
    expect(s.w).toBeCloseTo(s.h);
    expect(wall.width * view.scale).toBeLessThanOrEqual(800);
    expect(wall.height * view.scale).toBeLessThanOrEqual(600);
  });

  it('round-trips between screen and wall and zooms around the cursor', () => {
    const view = fitView(wall, { width: 390, height: 500 });
    const at = { x: 200, y: 180 };
    const p = toWall(view, wall, at);
    const q = toWall(zoomAt(view, at, 2.5), wall, at);
    expect(q.x).toBeCloseTo(p.x);
    expect(q.y).toBeCloseTo(p.y);
  });
});
