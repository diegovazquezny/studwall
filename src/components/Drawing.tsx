import { memo } from 'react';
import { drawOrder, PARTS } from '../lib/parts';
import type { Item, Kind, Wall } from '../lib/types';
import { formatLength } from '../lib/units';
import { toScreen, type View } from '../lib/view';
import { PartShape } from './PartShape';

export const INK = '#17263a';
export const CHALK = '#1449a8';
const FONT = "'Barlow Semi Condensed', 'Arial Narrow', sans-serif";

const Parts = memo(function Parts({ items, height }: { items: Item[]; height: number }) {
  return drawOrder(items).map((item) => (
    <PartShape key={item.id} item={item} wallHeight={height} />
  ));
});

/** The letters framers pencil on the plates to mark what stands where. */
const MARKS: Partial<Record<Kind, string>> = {
  stud: 'X',
  king: 'K',
  jack: 'J',
  cripple: 'C',
};

interface TextProps {
  x: number;
  y: number;
  children: string;
  size?: number;
  color?: string;
  halo?: string;
  rotate?: boolean;
}

export function Label({
  x,
  y,
  children,
  size = 13,
  color = INK,
  halo,
  rotate,
}: TextProps) {
  return (
    <text
      x={x}
      y={y}
      fill={color}
      fontFamily={FONT}
      fontWeight={600}
      fontSize={size}
      textAnchor="middle"
      dominantBaseline="central"
      transform={rotate ? `rotate(-90 ${x} ${y})` : undefined}
      stroke={halo}
      strokeWidth={halo ? 4 : undefined}
      strokeLinejoin="round"
      paintOrder="stroke"
    >
      {children}
    </text>
  );
}

/** A dimension line with ticks, in screen pixels. Skips itself when there's no room. */
export function Dimension(props: {
  from: number;
  to: number;
  at: number;
  axis: 'x' | 'y';
  inches: number;
  color?: string;
}) {
  const { from, to, at, axis, inches, color = INK } = props;
  if (inches < 0.03) return null;
  const middle = (from + to) / 2;
  const text = formatLength(inches);
  const horizontal = axis === 'x';
  const x = horizontal ? middle : at;
  const y = horizontal ? at : middle;
  const room = text.length * 6.2 + 8;
  return (
    <g>
      <path
        d={
          horizontal
            ? `M${from} ${at}H${to}M${from} ${at - 5}v10M${to} ${at - 5}v10`
            : `M${at} ${from}V${to}M${at - 5} ${from}h10M${at - 5} ${to}h10`
        }
        stroke={color}
        strokeWidth={1.25}
        fill="none"
      />
      <rect
        x={x - (horizontal ? room / 2 : 8)}
        y={y - (horizontal ? 8 : room / 2)}
        width={horizontal ? room : 16}
        height={horizontal ? 16 : room}
        rx={3}
        fill="#ffffff"
      />
      <Label x={x} y={y} color={color} rotate={!horizontal}>
        {text}
      </Label>
    </g>
  );
}

function PartLabel({ item, wall, view }: { item: Item; wall: Wall; view: View }) {
  const r = toScreen(view, wall, item);
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const mark = MARKS[item.kind];
  if (mark && !item.label) {
    if (r.w < 9 || r.h < 14) return null;
    return (
      <Label x={cx} y={cy} size={Math.min(r.w * 0.8, 22)} color="#6f4a20">
        {mark}
      </Label>
    );
  }
  const size = `${formatLength(item.w)} × ${formatLength(item.h)}`;
  const text = item.label ?? (PARTS[item.kind].lumber ? '' : size);
  const upright = r.h > r.w * 1.5 && r.w < text.length * 6.5;
  const along = upright ? r.h : r.w;
  const across = upright ? r.w : r.h;
  if (!text || along < text.length * 6.5 + 8 || across < 14) return null;
  const sheet = PARTS[item.kind].layer === 'sheets';
  return (
    <Label
      x={cx}
      y={sheet && r.h > 60 ? r.y + 18 : cy}
      halo={PARTS[item.kind].lumber ? undefined : '#ffffff'}
      rotate={upright}
    >
      {text}
    </Label>
  );
}

interface DrawingProps {
  wall: Wall;
  items: Item[];
  view: View;
  dimensions: boolean;
}

/** The wall and everything on it. Used both on the canvas and for saved images. */
export function Drawing({ wall, items, view, dimensions }: DrawingProps) {
  const w = wall.width * view.scale;
  const h = wall.height * view.scale;
  return (
    <g>
      <rect x={view.x} y={view.y} width={w} height={h} fill="#ffffff" />
      <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
        <Parts items={items} height={wall.height} />
      </g>
      <rect x={view.x} y={view.y} width={w} height={h} fill="none" stroke={INK} />
      <path
        d={`M${view.x - 12} ${view.y + h}H${view.x + w + 12}`}
        stroke={INK}
        strokeWidth={3}
      />
      {items.map((item) => (
        <PartLabel key={item.id} item={item} wall={wall} view={view} />
      ))}
      {dimensions && (
        <>
          <Dimension
            axis="x"
            from={view.x}
            to={view.x + w}
            at={view.y + h + 22}
            inches={wall.width}
          />
          <Dimension
            axis="y"
            from={view.y}
            to={view.y + h}
            at={view.x + w + 14}
            inches={wall.height}
          />
        </>
      )}
    </g>
  );
}
