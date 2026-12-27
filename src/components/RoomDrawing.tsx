import { memo } from 'react';
import { FURNITURE, isWallOpening, itemName, WALL_THICKNESS } from '../lib/furniture';
import { footprint } from '../lib/room';
import type { Room, RoomItem } from '../lib/types';
import type { View } from '../lib/view';
import { Dimension, INK, Label } from './Drawing';
import { FurnitureShape } from './FurnitureShape';

export interface RoomDrawingOptions {
  names: boolean;
  floorGrid: boolean;
  dimensions: boolean;
}

const Items = memo(function Items({ items }: { items: RoomItem[] }) {
  return items.map((item) => <FurnitureShape key={item.id} item={item} />);
});

function NameLabel({ item, view }: { item: RoomItem; view: View }) {
  const box = footprint(item);
  const w = box.w * view.scale;
  const h = box.h * view.scale;
  const text = itemName(item);
  const room = text.length * 6.2 + 6;
  const rotate = w < room && h > w;
  // A name someone typed is always shown: it may be all that says what a shape is.
  if (!item.label && ((rotate ? h : w) < room || (rotate ? w : h) < 13)) return null;
  // Things stand in the middle of a rug, so its name goes along the edge.
  const under = FURNITURE[item.kind].level === 'under' && h > 60;
  const y = under ? box.y + box.h - 14 / view.scale : item.y;
  return (
    <Label
      x={view.x + item.x * view.scale}
      y={view.y + y * view.scale}
      halo="#ffffff"
      rotate={rotate && !under}
    >
      {text}
    </Label>
  );
}

interface Props extends RoomDrawingOptions {
  room: Room;
  view: View;
}

/** The room and everything in it, from above. Used on the canvas and for saved images. */
export function RoomDrawing({ room, view, names, floorGrid, dimensions }: Props) {
  const { width, length } = room;
  const t = WALL_THICKNESS;
  const openings = room.items.filter(isWallOpening);
  const furniture = room.items.filter((i) => !isWallOpening(i));
  const right = view.x + width * view.scale;
  const bottom = view.y + length * view.scale;
  const feet = (max: number) =>
    Array.from({ length: Math.ceil(max / 12) - 1 }, (_, i) => (i + 1) * 12);
  return (
    <g>
      <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
        <rect x={-t} y={-t} width={width + t * 2} height={length + t * 2} fill={INK} />
        <rect width={width} height={length} fill="#ffffff" />
        {floorGrid && (
          <path
            d={[
              ...feet(width).map((x) => `M${x} 0V${length}`),
              ...feet(length).map((y) => `M0 ${y}H${width}`),
            ].join('')}
            stroke="#e3e9ef"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        )}
        <Items items={openings} />
        <Items items={furniture} />
      </g>
      {room.items.map((item) =>
        names || item.label ? (
          isWallOpening(item) && !item.label ? null : (
            <NameLabel key={item.id} item={item} view={view} />
          )
        ) : null,
      )}
      {dimensions && (
        <>
          <Dimension
            axis="x"
            from={view.x}
            to={right}
            at={bottom + t * view.scale + 16}
            inches={width}
          />
          <Dimension
            axis="y"
            from={view.y}
            to={bottom}
            at={right + t * view.scale + 14}
            inches={length}
          />
        </>
      )}
    </g>
  );
}
