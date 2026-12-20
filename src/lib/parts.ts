import type { Item, Kind, Layer, Stock } from './types';

export interface PartSpec {
  name: string;
  layer: Layer;
  /** Directions in which the part can be resized. */
  resize: 'x' | 'y' | 'both';
  lumber: boolean;
}

const member = (name: string, resize: 'x' | 'y'): PartSpec => ({
  name,
  resize,
  layer: 'framing',
  lumber: true,
});
const panel = (name: string, layer: Layer): PartSpec => ({
  name,
  layer,
  resize: 'both',
  lumber: false,
});

export const PARTS: Record<Kind, PartSpec> = {
  stud: member('Stud', 'y'),
  king: member('King stud', 'y'),
  jack: member('Jack stud', 'y'),
  cripple: member('Cripple stud', 'y'),
  'bottom-plate': member('Bottom plate', 'x'),
  'top-plate': member('Top plate', 'x'),
  header: member('Header', 'x'),
  sill: member('Rough sill', 'x'),
  blocking: member('Blocking', 'x'),
  beam: member('Support beam', 'x'),
  window: panel('Window', 'openings'),
  door: panel('Door', 'openings'),
  drywall: panel('Drywall', 'sheets'),
  plywood: panel('Plywood', 'sheets'),
  shelf: panel('Shelf', 'shelving'),
  bracket: panel('Bracket', 'shelving'),
  cabinet: panel('Cabinet', 'shelving'),
  outlet: panel('Outlet box', 'shelving'),
  box: panel('Custom box', 'shelving'),
};

export const PART_GROUPS: { name: string; kinds: Kind[] }[] = [
  {
    name: 'Framing',
    kinds: [
      'stud',
      'blocking',
      'beam',
      'top-plate',
      'bottom-plate',
      'king',
      'jack',
      'cripple',
      'header',
      'sill',
    ],
  },
  { name: 'Openings', kinds: ['window', 'door'] },
  { name: 'Sheets', kinds: ['drywall', 'plywood'] },
  { name: 'Shelving', kinds: ['shelf', 'bracket', 'cabinet', 'outlet', 'box'] },
];

export const LAYER_NAMES: Record<Layer, string> = {
  framing: 'Framing',
  openings: 'Openings',
  sheets: 'Sheets',
  shelving: 'Shelving',
};

/** Nominal name -> the actual dressed size, in inches. */
export const ACTUAL: Record<Stock, { edge: number; face: number }> = {
  '2x4': { edge: 1.5, face: 3.5 },
  '2x6': { edge: 1.5, face: 5.5 },
  '2x8': { edge: 1.5, face: 7.25 },
  '2x10': { edge: 1.5, face: 9.25 },
  '2x12': { edge: 1.5, face: 11.25 },
  '4x4': { edge: 3.5, face: 3.5 },
};

export const SHEET_SIZES = [
  { name: '4×8', long: 96 },
  { name: '4×10', long: 120 },
  { name: '4×12', long: 144 },
] as const;

export function thickness(stock: Stock, face = false): number {
  return face ? ACTUAL[stock].face : ACTUAL[stock].edge;
}

export const isOpening = (item: Item) => item.kind === 'window' || item.kind === 'door';
export const isSheet = (item: Item) => PARTS[item.kind].layer === 'sheets';
export const isVerticalFraming = (item: Item) =>
  PARTS[item.kind].lumber && PARTS[item.kind].resize === 'y';

const LAYER_ORDER: Record<Layer, number> = {
  framing: 0,
  openings: 1,
  sheets: 2,
  shelving: 3,
};

/** Back-to-front order. The sort is stable, so later items stay on top in a layer. */
export function drawOrder(items: Item[]): Item[] {
  return [...items].sort(
    (a, b) => LAYER_ORDER[PARTS[a.kind].layer] - LAYER_ORDER[PARTS[b.kind].layer],
  );
}

let counter = 0;
export function uid(): string {
  counter += 1;
  return `${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/** Display name for lumber: 2x4 -> 2×4 */
export const stockName = (stock: Stock) => stock.replace('x', '×');
