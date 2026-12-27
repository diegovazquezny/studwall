export const KINDS = [
  'stud',
  'king',
  'jack',
  'cripple',
  'bottom-plate',
  'top-plate',
  'header',
  'sill',
  'blocking',
  'beam',
  'window',
  'door',
  'drywall',
  'plywood',
  'shelf',
  'bracket',
  'cabinet',
  'outlet',
  'box',
] as const;
export type Kind = (typeof KINDS)[number];

export const STOCKS = ['2x4', '2x6', '2x8', '2x10', '2x12', '4x4'] as const;
export type Stock = (typeof STOCKS)[number];

export const LAYERS = ['framing', 'openings', 'sheets', 'shelving'] as const;
export type Layer = (typeof LAYERS)[number];

/** A rectangle in inches. x runs from the wall's left end, y runs up from the floor. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The size of a wall or a room. */
export interface Extent {
  width: number;
  height: number;
}

export interface Item extends Rect {
  id: string;
  kind: Kind;
  /** Lumber size. Only set on framing. */
  stock?: Stock;
  /** True when the wide face of the board shows instead of its 1 1/2" edge. */
  face?: boolean;
  label?: string;
  /** Set on members generated for a window or door, so they can follow it. */
  openingId?: string;
}

export interface Wall {
  id: string;
  name: string;
  width: number;
  height: number;
  /** On-center stud spacing in inches. */
  spacing: number;
  stock: '2x4' | '2x6';
  doubleTop: boolean;
  /** Frame windows and doors as soon as they are placed. */
  autoFrame: boolean;
  items: Item[];
}

export const ROOM_KINDS = [
  'door',
  'double-door',
  'sliding-door',
  'opening',
  'window',
  'garage-door',
  'couch',
  'sectional',
  'loveseat',
  'armchair',
  'chair',
  'office-chair',
  'stool',
  'bench',
  'desk',
  'dining-table',
  'round-table',
  'coffee-table',
  'side-table',
  'bed',
  'nightstand',
  'dresser',
  'wardrobe',
  'bookcase',
  'wall-shelf',
  'cabinet',
  'tv',
  'tv-stand',
  'floor-lamp',
  'table-lamp',
  'rug',
  'round-rug',
  'plant',
  'fridge',
  'washer',
  'workbench',
  'car',
  'rectangle',
  'circle',
  'oval',
  'triangle',
  'l-shape',
] as const;
export type RoomKind = (typeof ROOM_KINDS)[number];

/**
 * Something in a room seen from above, in inches. x and y are its center, measured from
 * the room's top-left inside corner with y running down the screen.
 */
export interface RoomItem {
  id: string;
  kind: RoomKind;
  x: number;
  y: number;
  /** Side to side, before turning. */
  w: number;
  /** Back to front, before turning. */
  d: number;
  /** Degrees clockwise. At 0 the back faces the top wall. */
  angle: number;
  label?: string;
  color?: string;
  /** Mirrored left to right: door hinges, the long end of a sectional. */
  flip?: boolean;
  /** Doors only: swings out of the room instead of into it. */
  outward?: boolean;
}

export interface Room {
  id: string;
  name: string;
  /** Inside measurements, wall to wall. */
  width: number;
  length: number;
  /** Bottom to top: later items are drawn over earlier ones. */
  items: RoomItem[];
}

export interface Project {
  id: string;
  name: string;
  updatedAt: number;
  /** Always at least one. */
  walls: Wall[];
  rooms: Room[];
}

export interface Point {
  x: number;
  y: number;
}
