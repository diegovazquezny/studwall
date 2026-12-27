import { describe, expect, it } from 'vitest';
import { FURNITURE, FURNITURE_GROUPS, WALL_THICKNESS } from './furniture';
import { createStarterProject, readProject } from './project';
import {
  addItem,
  clearances,
  createRoom,
  dragItems,
  duplicateInRoom,
  findSpot,
  footprint,
  hitRoom,
  newItem,
  nudgeItems,
  placeItem,
  resizeItem,
  resizeRoom,
  sizeItem,
  turnItems,
} from './room';
import { ROOM_KINDS, type Room, type RoomItem, type RoomKind } from './types';

const free = { grid: 1, tolerance: 0 };
const sticky = { grid: 1, tolerance: 3 };
const room = (...items: RoomItem[]): Room => ({ ...createRoom('Den', 144, 120), items });
const make = (kind: RoomKind, patch: Partial<RoomItem> = {}): RoomItem => ({
  ...newItem(kind),
  x: 72,
  y: 60,
  ...patch,
});
const only = (r: Room) => r.items[0] as RoomItem;

describe('catalog', () => {
  it('lists every kind exactly once', () => {
    expect(FURNITURE_GROUPS.flatMap((g) => g.kinds).sort()).toEqual(
      [...ROOM_KINDS].sort(),
    );
  });
});

describe('footprint', () => {
  it('swaps width and depth when turned a quarter', () => {
    const couch = make('couch', { angle: 90 });
    expect(footprint(couch)).toEqual({ x: 54, y: 18, w: 36, h: 84 });
  });

  it('grows with the corners of a tilted box but not of a circle', () => {
    const box = footprint(make('rectangle', { w: 20, d: 20, angle: 45 }));
    expect(box.w).toBeCloseTo(20 * Math.SQRT2);
    expect(footprint(make('circle', { w: 20, d: 20, angle: 45 })).w).toBeCloseTo(20);
  });
});

describe('doors and windows', () => {
  it.each([
    ['top', { x: 70, y: 4 }, { angle: 0, y: -WALL_THICKNESS / 2 }],
    ['right', { x: 140, y: 60 }, { angle: 90, x: 144 + WALL_THICKNESS / 2 }],
    ['bottom', { x: 70, y: 118 }, { angle: 180, y: 120 + WALL_THICKNESS / 2 }],
    ['left', { x: 3, y: 60 }, { angle: 270, x: -WALL_THICKNESS / 2 }],
  ])('drops into the %s wall', (_, at, expected) => {
    expect(placeItem('door', at, room(), free)).toMatchObject(expected);
  });

  it('hops to another wall when dragged there, and stops at the corners', () => {
    const door = placeItem('door', { x: 70, y: 0 }, room(), free);
    const { items } = dragItems([door], { x: 65, y: 500 }, [], room(door), free);
    expect(items[0]).toMatchObject({ angle: 180, x: 128 });
  });

  it('follows its wall when the room changes size, and shrinks to fit', () => {
    const garage = placeItem('garage-door', { x: 72, y: 120 }, room(), free);
    expect(garage.w).toBe(144);
    const longer = resizeRoom(room(garage), { length: 200, width: 100 });
    expect(only(longer)).toMatchObject({ y: 200 + WALL_THICKNESS / 2, w: 100, x: 50 });
  });

  it('copies along the wall without overlapping, even from the last corner', () => {
    const door = placeItem('door', { x: 140, y: 0 }, room(), free);
    const { room: next, ids } = duplicateInRoom(room(door), [door.id]);
    const copy = next.items.find((i) => i.id === ids[0]);
    expect(Math.abs((copy?.x ?? 0) - door.x)).toBeGreaterThanOrEqual(door.w);
    expect(new Set(next.items.map((i) => i.id)).size).toBe(2);
  });
});

describe('placing and moving', () => {
  it('backs a couch onto the wall it is dropped beside', () => {
    const couch = placeItem('couch', { x: 124, y: 60 }, room(), free);
    expect(couch).toMatchObject({ angle: 90, x: 126, y: 60 });
  });

  it('stops at the walls', () => {
    const { items } = dragItems([make('desk')], { x: -500, y: 0 }, [], room(), free);
    expect(items[0]?.x).toBe(30);
  });

  it('snaps to a neighbor and reports the guide', () => {
    const table = make('rectangle', { x: 20, y: 60, w: 40, d: 20 });
    const box = make('rectangle', { x: 100, y: 60, w: 20, d: 20 });
    const { items, guides } = dragItems([box], { x: -48, y: 0 }, [table], room(), sticky);
    expect(items[0]?.x).toBe(50);
    expect(guides).toContainEqual({ axis: 'x', at: 40 });
  });

  it('lets a TV hang on a wall or stand on a cabinet in front of it', () => {
    const tv = make('tv');
    const drag = (y: number) =>
      dragItems([tv], { x: 0, y: y - tv.y }, [], room(), free).items[0];
    expect(drag(4)).toMatchObject({ angle: 0, y: 1.5 });
    expect(drag(8)?.y).toBe(8.5);
  });

  it('keeps a group together at the walls', () => {
    const a = make('chair', { x: 20 });
    const b = make('chair', { x: 60 });
    const next = nudgeItems(room(a, b), [a.id, b.id], { x: -100, y: 0 });
    expect(next.items.map((i) => i.x)).toEqual([9, 49]);
  });

  it('turns a group around its middle but leaves doors in their walls', () => {
    const a = make('chair', { x: 50 });
    const b = make('chair', { x: 90 });
    const door = placeItem('door', { x: 70, y: 0 }, room(), free);
    const next = turnItems(room(a, b, door), [a.id, b.id, door.id], 90);
    expect(next.items[0]).toMatchObject({ x: 70, y: 40, angle: 90 });
    expect(next.items[1]).toMatchObject({ x: 70, y: 80, angle: 90 });
    expect(next.items[2]).toEqual(door);
  });
});

describe('sizing', () => {
  it('drags one side and leaves the opposite one alone, whichever way it faces', () => {
    for (const angle of [0, 90, 180, 270]) {
      const item = make('rectangle', { w: 40, d: 20, angle });
      const before = footprint(item);
      const out = { 0: [30, 0], 90: [0, 30], 180: [-30, 0], 270: [0, -30] }[angle];
      const to = { x: 72 + (out?.[0] ?? 0), y: 60 + (out?.[1] ?? 0) };
      const after = resizeItem(item, 'right', to, [], room(), free).items[0] as RoomItem;
      expect(after).toMatchObject({ w: 50, d: 20 });
      const box = footprint(after);
      if (angle === 0) expect(box.x).toBe(before.x);
      if (angle === 180) expect(box.x + box.w).toBe(before.x + before.w);
    }
  });

  it('keeps circles round', () => {
    const circle = make('circle');
    const { items } = resizeItem(circle, 'right', { x: 102, y: 60 }, [], room(), free);
    expect(items[0]).toMatchObject({ w: 48, d: 48 });
    expect(sizeItem(circle, { w: 20 }, room())).toMatchObject({ w: 20, d: 20, x: 72 });
  });

  it('keeps furniture against its wall when its depth changes', () => {
    const couch = placeItem('couch', { x: 124, y: 60 }, room(), free);
    const box = footprint(sizeItem(couch, { d: 30 }, room()));
    expect(box.x + box.w).toBe(144);
  });

  it('pulls furniture back in when the room shrinks', () => {
    const next = resizeRoom(room(make('desk', { x: 110 })), { width: 100 });
    expect(only(next).x).toBe(70);
  });
});

describe('adding', () => {
  it('puts rugs under furniture and lamps on top', () => {
    const next = ['desk', 'table-lamp', 'chair', 'rug'].reduce(
      (r, kind) => addItem(r, make(kind as RoomKind)),
      room(),
    );
    expect(next.items.map((i) => i.kind)).toEqual(['rug', 'desk', 'chair', 'table-lamp']);
  });

  it('finds room for each new piece instead of stacking them', () => {
    let r = room();
    for (const kind of ['chair', 'chair', 'desk', 'window', 'window'] as const) {
      r = addItem(r, findSpot(kind, { x: 72, y: 60 }, r, free));
    }
    const boxes = r.items.map(footprint);
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) {
        const apart =
          a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        expect(apart).toBe(true);
      }
    }
  });
});

it('hangs a tapped shelf clear of doors', () => {
  const door = placeItem('door', { x: 72, y: 0 }, room(), free);
  const shelf = findSpot('wall-shelf', { x: 72, y: 60 }, room(door), free);
  expect(shelf.angle).toBe(0);
  expect(Math.abs(shelf.x - door.x)).toBeGreaterThanOrEqual((shelf.w + door.w) / 2);
});

describe('hitRoom', () => {
  it('reaches through the empty corner of a sectional', () => {
    const table = make('coffee-table', { x: 40, y: 80, w: 20, d: 20 });
    const sofa = make('sectional', { x: 55, y: 60 });
    expect(hitRoom([table, sofa], { x: 40, y: 80 }, 5)).toEqual([table]);
    const flipped = { ...sofa, flip: true };
    expect(hitRoom([table, flipped], { x: 20, y: 95 }, 0)).toEqual([flipped]);
  });
});

describe('clearances', () => {
  it('measures to the nearest furniture or wall, ignoring rugs', () => {
    const couch = make('couch', { x: 72, y: 18 });
    const table = make('coffee-table', { y: 66 });
    const gaps = clearances(couch, room(make('rug'), couch, table));
    expect(gaps.map(({ axis, from, to }) => [axis, from, to])).toEqual([
      ['x', 0, 30],
      ['x', 114, 144],
      ['y', 36, 54],
    ]);
  });
});

describe('reading rooms', () => {
  it('opens projects saved before rooms existed', () => {
    const { rooms, ...old } = createStarterProject();
    expect(rooms).toEqual([]);
    expect(readProject(old)?.rooms).toEqual([]);
  });

  it('round-trips a room and drops anything malformed', () => {
    const den = room(
      make('circle', { label: 'Christmas tree', color: '#a9d3a4' }),
      placeItem('door', { x: 72, y: 0 }, room(), free),
    );
    const project = { ...createStarterProject(), rooms: [den] };
    expect(readProject(JSON.parse(JSON.stringify(project)))).toEqual(project);

    const bad = {
      ...den,
      items: [
        { ...only(den), color: 'url(#x)' },
        { ...make('desk'), w: 'wide' },
        { ...make('desk'), kind: 'spaceship' },
      ],
    };
    const read = readProject({ ...project, rooms: [bad, { width: 3 }] });
    expect(read?.rooms).toHaveLength(1);
    expect(read?.rooms[0]?.items).toHaveLength(1);
    expect(read?.rooms[0]?.items[0]).not.toHaveProperty('color');
  });
});

it('gives every kind a sensible default size', () => {
  for (const kind of ROOM_KINDS) {
    expect(FURNITURE[kind].w).toBeGreaterThan(0);
    if (FURNITURE[kind].round) expect(FURNITURE[kind].d).toBe(FURNITURE[kind].w);
  }
});
