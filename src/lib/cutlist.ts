import { PARTS, stockName } from './parts';
import type { Wall } from './types';
import { formatLength, toTape } from './units';

export interface CutRow {
  key: string;
  name: string;
  material: string;
  size: string;
  count: number;
}

export interface CutList {
  lumber: CutRow[];
  other: CutRow[];
  /** Linear inches of each lumber size. */
  totals: { stock: string; inches: number }[];
}

export function buildCutList(walls: Wall[]): CutList {
  const rows = new Map<string, CutRow & { lumber: boolean; sort: number }>();
  const totals = new Map<string, number>();
  for (const item of walls.flatMap((w) => w.items)) {
    const spec = PARTS[item.kind];
    const name = item.label || spec.name;
    const length = toTape(spec.resize === 'y' ? item.h : item.w);
    const material = spec.lumber && item.stock ? stockName(item.stock) : '';
    const size = spec.lumber
      ? formatLength(length)
      : `${formatLength(item.w)} × ${formatLength(item.h)}`;
    const key = [name, material, size].join('|');
    const row = rows.get(key);
    if (row) row.count += 1;
    else {
      rows.set(key, {
        key,
        name,
        material,
        size,
        count: 1,
        lumber: spec.lumber,
        sort: length,
      });
    }
    if (material) totals.set(material, (totals.get(material) ?? 0) + length);
  }
  const all = [...rows.values()].sort(
    (a, b) =>
      a.material.localeCompare(b.material, undefined, { numeric: true }) ||
      b.sort - a.sort ||
      a.name.localeCompare(b.name),
  );
  const strip = ({ key, name, material, size, count }: CutRow): CutRow => ({
    key,
    name,
    material,
    size,
    count,
  });
  return {
    lumber: all.filter((r) => r.lumber).map(strip),
    other: all.filter((r) => !r.lumber).map(strip),
    totals: [...totals]
      .map(([stock, inches]) => ({ stock, inches }))
      .sort((a, b) => a.stock.localeCompare(b.stock, undefined, { numeric: true })),
  };
}

export function cutListText(title: string, list: CutList): string {
  const line = (r: CutRow) =>
    `${r.count} x ${r.name}${r.material ? ` (${r.material})` : ''}: ${r.size}`;
  return [
    title,
    '',
    ...list.lumber.map(line),
    ...(list.other.length > 0 ? ['', ...list.other.map(line)] : []),
    '',
    ...list.totals.map((t) => `${t.stock} total: ${formatLength(t.inches)}`),
  ].join('\n');
}
