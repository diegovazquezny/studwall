import {
  ArrowDownToLine,
  ArrowUpToLine,
  Copy,
  FlipHorizontal2,
  RotateCw,
  Trash2,
  X,
} from 'lucide-react';
import { COLORS, FURNITURE, isRound, isWallOpening } from '../lib/furniture';
import {
  alongWall,
  fits,
  footprint,
  isLevel,
  keepInRoom,
  normalAngle,
  putOnWall,
  ROOM_LIMITS,
  sideLength,
  sideOf,
  sizeItem,
} from '../lib/room';
import type { Room, RoomItem } from '../lib/types';
import { formatLength } from '../lib/units';
import { LengthField } from './LengthField';

type Change = (item: RoomItem) => RoomItem;

interface Props {
  room: Room;
  items: RoomItem[];
  step: number;
  /** Changes one item; `merge` is true while one drag keeps changing the value. */
  onChange: (id: string, change: Change, merge?: boolean) => void;
  onTurn: () => void;
  onRestack: (to: 'front' | 'back') => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onClose: () => void;
}

export function RoomInspector(props: Props) {
  const { room, items, step, onChange } = props;
  const item = items.length === 1 ? items[0] : undefined;
  return (
    <section className="panel" aria-label="Selection">
      <header className="panel-head">
        <h2>{item ? FURNITURE[item.kind].name : `${items.length} items selected`}</h2>
        <button
          type="button"
          className="icon"
          aria-label="Duplicate"
          onClick={props.onDuplicate}
        >
          <Copy size={18} />
        </button>
        <button
          type="button"
          className="icon danger"
          aria-label="Delete"
          onClick={props.onDelete}
        >
          <Trash2 size={18} />
        </button>
        <button
          type="button"
          className="icon"
          aria-label="Clear selection"
          onClick={props.onClose}
        >
          <X size={18} />
        </button>
      </header>
      {item && (
        <ItemFields
          key={item.id}
          item={item}
          room={room}
          step={step}
          onChange={(change, merge) => onChange(item.id, change, merge)}
        />
      )}
      {items.some((i) => !isWallOpening(i)) && (
        <div className="row">
          {!(item && isRound(item)) && (
            <button type="button" className="button" onClick={props.onTurn}>
              <RotateCw size={16} /> Turn 90°
            </button>
          )}
          <button
            type="button"
            className="button"
            onClick={() => props.onRestack('front')}
          >
            <ArrowUpToLine size={16} /> To front
          </button>
          <button
            type="button"
            className="button"
            onClick={() => props.onRestack('back')}
          >
            <ArrowDownToLine size={16} /> To back
          </button>
        </div>
      )}
    </section>
  );
}

function ItemFields(props: {
  item: RoomItem;
  room: Room;
  step: number;
  onChange: (change: Change, merge?: boolean) => void;
}) {
  const { item, room, step, onChange } = props;
  const spec = FURNITURE[item.kind];
  const opening = isWallOpening(item);
  const round = isRound(item);
  const box = footprint(item);
  const side = sideOf(item);

  return (
    <>
      {!fits(item, room) && (
        <p className="notice">
          {opening
            ? `Too wide for this wall, which is ${formatLength(sideLength(room, side))}.`
            : "This doesn't fit in the room."}
        </p>
      )}
      {spec.presets && (
        <div className="row" role="group" aria-label="Common sizes">
          {spec.presets.map((p) => (
            <button
              key={p.name}
              type="button"
              className="button"
              aria-pressed={item.w === p.w && (p.d === undefined || item.d === p.d)}
              onClick={() => onChange((i) => sizeItem(i, p, room))}
            >
              {p.name}
            </button>
          ))}
        </div>
      )}
      <div className="fields">
        <LengthField
          unitKey="room-item-width"
          label={round ? 'Diameter' : 'Width'}
          value={item.w}
          min={opening ? 6 : 1}
          max={ROOM_LIMITS.max}
          step={step}
          onChange={(w, merge) => onChange((i) => sizeItem(i, { w }, room), merge)}
        />
        {!round && !opening && (
          <LengthField
            unitKey="room-item-depth"
            label="Depth"
            value={item.d}
            min={1}
            max={ROOM_LIMITS.max}
            step={step}
            onChange={(d, merge) => onChange((i) => sizeItem(i, { d }, room), merge)}
          />
        )}
        {opening ? (
          <LengthField
            unitKey="room-item-along"
            defaultUnit="ft"
            label={isLevel(side) ? 'From left corner' : 'From top corner'}
            value={Math.max(0, alongWall(item) - item.w / 2)}
            max={Math.max(0, sideLength(room, side) - item.w)}
            step={step}
            onChange={(at, merge) =>
              onChange((i) => putOnWall(i, room, side, at + i.w / 2), merge)
            }
          />
        ) : (
          <>
            <LengthField
              unitKey="room-item-left"
              defaultUnit="ft"
              label="From left wall"
              value={box.x}
              max={Math.max(0, room.width - box.w)}
              step={step}
              onChange={(x, merge) =>
                onChange((i) => ({ ...i, x: i.x + x - footprint(i).x }), merge)
              }
            />
            <LengthField
              unitKey="room-item-top"
              defaultUnit="ft"
              label="From top wall"
              value={box.y}
              max={Math.max(0, room.length - box.h)}
              step={step}
              onChange={(y, merge) =>
                onChange((i) => ({ ...i, y: i.y + y - footprint(i).y }), merge)
              }
            />
          </>
        )}
        {!opening && !round && (
          <label className="field">
            Angle in degrees
            <input
              key={item.angle}
              type="number"
              inputMode="numeric"
              defaultValue={item.angle}
              onBlur={(e) => {
                const value = e.target.valueAsNumber;
                const angle = Number.isFinite(value) ? normalAngle(value) : item.angle;
                e.target.value = String(angle);
                if (angle !== item.angle)
                  onChange((i) => keepInRoom({ ...i, angle }, room));
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
            />
          </label>
        )}
        <label className="field">
          Label
          <input
            key={item.label ?? ''}
            defaultValue={item.label ?? ''}
            placeholder={spec.name}
            maxLength={60}
            onBlur={(e) => {
              const label = e.target.value.trim() || undefined;
              if (label !== item.label) onChange((i) => ({ ...i, label }));
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
          />
        </label>
      </div>

      {(spec.mirror || item.kind === 'door' || item.kind === 'double-door') && (
        <div className="row">
          {spec.mirror && (
            <button
              type="button"
              className="button"
              onClick={() => onChange((i) => ({ ...i, flip: !i.flip }))}
            >
              <FlipHorizontal2 size={16} /> {spec.mirror}
            </button>
          )}
          {opening && (
            <button
              type="button"
              className="button"
              onClick={() => onChange((i) => ({ ...i, outward: !i.outward }))}
            >
              {item.outward ? 'Swing into room' : 'Swing out of room'}
            </button>
          )}
        </div>
      )}

      {!opening && (
        <div className="swatches" role="group" aria-label="Color">
          {[{ name: 'Original', value: undefined }, ...COLORS].map((c) => (
            <button
              key={c.name}
              type="button"
              aria-label={c.name}
              title={c.name}
              aria-pressed={item.color === c.value}
              style={{ background: c.value ?? spec.color }}
              onClick={() => onChange((i) => ({ ...i, color: c.value }))}
            />
          ))}
        </div>
      )}
    </>
  );
}
