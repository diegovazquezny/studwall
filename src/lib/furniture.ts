import type { RoomItem, RoomKind } from './types';

/** How far the walls are drawn around a room: a 2×4 with drywall on both sides. */
export const WALL_THICKNESS = 4.5;

export interface FurnitureSpec {
  name: string;
  w: number;
  d: number;
  /**
   * opening: sits in a wall. mounted: hangs on a wall when it's near one.
   * back: turns its back to a wall when first dropped beside it.
   */
  wall?: 'opening' | 'mounted' | 'back';
  /** Always as deep as it is wide, and sized by diameter. */
  round?: boolean;
  /** Rugs go under everything; lamps and TVs go on top. */
  level?: 'under' | 'over';
  color: string;
  /** What the mirror button does, for things that aren't symmetrical. */
  mirror?: string;
  presets?: { name: string; w: number; d?: number }[];
}

const FABRIC = '#c9d5e3';
const WOOD = '#e4c795';
const WHITE = '#f4f6f8';
const DARK = '#3a4656';
const OPENING = '#ffffff';
const SHAPE = '#d5c8ea';

/** A TV's width is about 87% of its diagonal, which is what's on the box. */
const tvSize = (diagonal: number) => ({
  name: `${diagonal}"`,
  w: Math.round(diagonal * 0.8716 * 2) / 2,
});

export const FURNITURE: Record<RoomKind, FurnitureSpec> = {
  door: {
    name: 'Door',
    w: 32,
    d: WALL_THICKNESS,
    wall: 'opening',
    color: OPENING,
    mirror: 'Switch hinge side',
  },
  'double-door': {
    name: 'Double door',
    w: 60,
    d: WALL_THICKNESS,
    wall: 'opening',
    color: OPENING,
  },
  'sliding-door': {
    name: 'Sliding door',
    w: 72,
    d: WALL_THICKNESS,
    wall: 'opening',
    color: OPENING,
  },
  opening: {
    name: 'Open doorway',
    w: 36,
    d: WALL_THICKNESS,
    wall: 'opening',
    color: OPENING,
  },
  window: { name: 'Window', w: 36, d: WALL_THICKNESS, wall: 'opening', color: OPENING },
  'garage-door': {
    name: 'Garage door',
    w: 192,
    d: WALL_THICKNESS,
    wall: 'opening',
    color: OPENING,
    presets: [
      { name: "8'", w: 96 },
      { name: "9'", w: 108 },
      { name: "16'", w: 192 },
    ],
  },

  couch: { name: 'Couch', w: 84, d: 36, wall: 'back', color: FABRIC },
  sectional: {
    name: 'Sectional',
    w: 110,
    d: 84,
    wall: 'back',
    color: FABRIC,
    mirror: 'Switch long side',
  },
  loveseat: { name: 'Loveseat', w: 60, d: 36, wall: 'back', color: FABRIC },
  armchair: { name: 'Armchair', w: 34, d: 34, wall: 'back', color: FABRIC },
  chair: { name: 'Chair', w: 18, d: 20, color: WOOD },
  'office-chair': { name: 'Office chair', w: 26, d: 26, color: '#aab6c4' },
  stool: { name: 'Stool', w: 14, d: 14, round: true, color: WOOD },
  bench: { name: 'Bench', w: 48, d: 16, wall: 'back', color: WOOD },

  desk: { name: 'Desk', w: 60, d: 30, wall: 'back', color: WOOD },
  'dining-table': { name: 'Dining table', w: 72, d: 36, color: WOOD },
  'round-table': { name: 'Round table', w: 42, d: 42, round: true, color: WOOD },
  'coffee-table': { name: 'Coffee table', w: 48, d: 24, color: WOOD },
  'side-table': { name: 'Side table', w: 20, d: 20, color: WOOD },

  bed: {
    name: 'Bed',
    w: 60,
    d: 80,
    wall: 'back',
    color: FABRIC,
    presets: [
      { name: 'Twin', w: 38, d: 75 },
      { name: 'Full', w: 54, d: 75 },
      { name: 'Queen', w: 60, d: 80 },
      { name: 'King', w: 76, d: 80 },
    ],
  },
  nightstand: { name: 'Nightstand', w: 22, d: 16, wall: 'back', color: WOOD },
  dresser: { name: 'Dresser', w: 60, d: 18, wall: 'back', color: WOOD },
  wardrobe: { name: 'Wardrobe', w: 48, d: 24, wall: 'back', color: WOOD },

  bookcase: { name: 'Bookcase', w: 36, d: 12, wall: 'back', color: WOOD },
  'wall-shelf': {
    name: 'Wall shelf',
    w: 36,
    d: 10,
    wall: 'mounted',
    level: 'over',
    color: '#f0dfc0',
  },
  cabinet: { name: 'Cabinet', w: 36, d: 24, wall: 'back', color: WOOD },

  tv: {
    name: 'TV',
    w: 48,
    d: 3,
    wall: 'mounted',
    level: 'over',
    color: DARK,
    presets: [43, 55, 65, 75, 85].map(tvSize),
  },
  'tv-stand': { name: 'TV stand', w: 60, d: 16, wall: 'back', color: WOOD },
  'floor-lamp': { name: 'Floor lamp', w: 14, d: 14, round: true, color: '#ffe9a8' },
  'table-lamp': {
    name: 'Table lamp',
    w: 10,
    d: 10,
    round: true,
    level: 'over',
    color: '#ffe9a8',
  },
  rug: {
    name: 'Rug',
    w: 96,
    d: 60,
    level: 'under',
    color: '#ecd9d2',
    presets: [
      { name: '5×8', w: 96, d: 60 },
      { name: '8×10', w: 120, d: 96 },
      { name: '9×12', w: 144, d: 108 },
    ],
  },
  'round-rug': {
    name: 'Round rug',
    w: 72,
    d: 72,
    round: true,
    level: 'under',
    color: '#ecd9d2',
  },
  plant: { name: 'Plant', w: 18, d: 18, round: true, color: '#a9d3a4' },

  fridge: { name: 'Fridge', w: 36, d: 32, wall: 'back', color: WHITE },
  washer: { name: 'Washer or dryer', w: 27, d: 30, wall: 'back', color: WHITE },
  workbench: { name: 'Workbench', w: 72, d: 24, wall: 'back', color: WOOD },
  car: { name: 'Car', w: 73, d: 190, color: '#c3ccd6' },

  rectangle: { name: 'Rectangle', w: 36, d: 24, color: SHAPE },
  circle: { name: 'Circle', w: 36, d: 36, round: true, color: SHAPE },
  oval: { name: 'Oval', w: 60, d: 36, color: SHAPE },
  triangle: { name: 'Triangle', w: 36, d: 36, color: SHAPE },
  'l-shape': {
    name: 'L shape',
    w: 60,
    d: 60,
    color: SHAPE,
    mirror: 'Mirror',
  },
};

export const FURNITURE_GROUPS: { name: string; kinds: RoomKind[] }[] = [
  {
    name: 'Walls',
    kinds: ['door', 'double-door', 'sliding-door', 'opening', 'window', 'garage-door'],
  },
  {
    name: 'Seating',
    kinds: [
      'couch',
      'sectional',
      'loveseat',
      'armchair',
      'chair',
      'office-chair',
      'stool',
      'bench',
    ],
  },
  {
    name: 'Tables',
    kinds: ['desk', 'dining-table', 'round-table', 'coffee-table', 'side-table'],
  },
  {
    name: 'Bedroom',
    kinds: ['bed', 'nightstand', 'dresser', 'wardrobe'],
  },
  {
    name: 'Storage',
    kinds: ['bookcase', 'wall-shelf', 'cabinet'],
  },
  {
    name: 'Decor',
    kinds: ['tv', 'tv-stand', 'floor-lamp', 'table-lamp', 'rug', 'round-rug', 'plant'],
  },
  { name: 'Utility', kinds: ['fridge', 'washer', 'workbench', 'car'] },
  { name: 'Shapes', kinds: ['rectangle', 'circle', 'oval', 'triangle', 'l-shape'] },
];

export const COLORS = [
  { name: 'Red', value: '#e7a9a4' },
  { name: 'Orange', value: '#f2c194' },
  { name: 'Yellow', value: '#f6e08f' },
  { name: 'Green', value: '#a9d3a4' },
  { name: 'Blue', value: '#a9c8ec' },
  { name: 'Purple', value: '#d5c8ea' },
  { name: 'Brown', value: '#b98f66' },
  { name: 'Gray', value: '#c3ccd6' },
  { name: 'White', value: '#ffffff' },
];

export const isWallOpening = (item: RoomItem) => FURNITURE[item.kind].wall === 'opening';
export const isRound = (item: RoomItem) => FURNITURE[item.kind].round === true;
export const itemName = (item: RoomItem) => item.label ?? FURNITURE[item.kind].name;

/** How thick the two arms of an L are, or null for anything that isn't one. */
export function armOf(item: Pick<RoomItem, 'kind' | 'w' | 'd'>): number | null {
  if (item.kind === 'sectional') return Math.min(38, item.w * 0.6, item.d * 0.6);
  if (item.kind === 'l-shape') return Math.min(item.w, item.d) * 0.4;
  return null;
}
