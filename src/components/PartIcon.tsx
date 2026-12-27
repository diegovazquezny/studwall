import type { Item, Kind } from '../lib/types';
import { PartShape } from './PartShape';

/** Proportions for the little pictures; chosen to read well, not to be to scale. */
const ICONS: Partial<Record<Kind, [number, number]>> = {
  stud: [5, 34],
  king: [5, 34],
  jack: [5, 27],
  cripple: [5, 15],
  blocking: [26, 5],
  beam: [34, 9],
  header: [34, 12],
  sill: [26, 5],
  'top-plate': [38, 5],
  'bottom-plate': [38, 5],
  window: [26, 32],
  door: [18, 36],
  drywall: [38, 22],
  plywood: [38, 22],
  shelf: [38, 4],
  bracket: [4, 22],
  cabinet: [30, 28],
  outlet: [15, 24],
  box: [26, 26],
};

export function PartIcon({ kind }: { kind: Kind }) {
  const [w, h] = ICONS[kind] ?? [24, 24];
  const item: Item = { id: kind, kind, x: 20 - w / 2, y: 20 - h / 2, w, h };
  return (
    <svg width={40} height={40} viewBox="0 0 40 40" aria-hidden="true">
      <PartShape item={item} wallHeight={40} />
    </svg>
  );
}
