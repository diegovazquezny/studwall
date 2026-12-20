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

export interface Project {
  id: string;
  name: string;
  updatedAt: number;
  walls: Wall[];
}

export interface Point {
  x: number;
  y: number;
}
