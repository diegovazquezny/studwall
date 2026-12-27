import { Trash2 } from 'lucide-react';
import { isWallOpening } from '../lib/furniture';
import { isOutside } from '../lib/geometry';
import { extent, footprint, ROOM_LIMITS } from '../lib/room';
import type { Room } from '../lib/types';
import { formatLength } from '../lib/units';
import { Check } from './Check';
import { LengthField } from './LengthField';
import type { RoomDrawingOptions } from './RoomDrawing';

export interface RoomSettings extends RoomDrawingOptions {
  /** Smallest step in inches when moving and resizing. */
  grid: number;
  snapToItems: boolean;
}

interface Props {
  room: Room;
  settings: RoomSettings;
  onSettings: (s: RoomSettings) => void;
  onRename: (name: string) => void;
  onResize: (size: { width?: number; length?: number }, merge?: boolean) => void;
  onClear: () => void;
  onDelete: () => void;
  onSelect: (ids: string[]) => void;
}

export function RoomPanel(props: Props) {
  const { room, settings, onSettings, onRename, onResize } = props;
  const tooBig = room.items.filter(
    (i) => !isWallOpening(i) && isOutside(footprint(i), extent(room)),
  );
  const area = Math.round((room.width * room.length) / 144);

  return (
    <section className="panel" aria-label="Room settings">
      <header className="panel-head">
        <h2>Room</h2>
        <button
          type="button"
          className="icon danger"
          aria-label="Delete room"
          onClick={props.onDelete}
        >
          <Trash2 size={18} />
        </button>
      </header>
      {tooBig.length > 0 && (
        <p className="notice">
          {tooBig.length === 1
            ? "1 item doesn't fit in this room."
            : `${tooBig.length} items don't fit in this room.`}{' '}
          <button
            type="button"
            className="link"
            onClick={() => props.onSelect(tooBig.map((i) => i.id))}
          >
            Select
          </button>
        </p>
      )}
      <div className="fields">
        <label className="field">
          Name
          <input
            key={room.id + room.name}
            defaultValue={room.name}
            maxLength={60}
            onBlur={(e) => {
              const name = e.target.value.trim();
              if (name && name !== room.name) onRename(name);
              else e.target.value = room.name;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
          />
        </label>
        <LengthField
          unitKey="room-width"
          defaultUnit="ft"
          label="Width"
          value={room.width}
          {...ROOM_LIMITS}
          onChange={(width, merge) => onResize({ width }, merge)}
        />
        <LengthField
          unitKey="room-length"
          defaultUnit="ft"
          label="Length"
          value={room.length}
          {...ROOM_LIMITS}
          onChange={(length, merge) => onResize({ length }, merge)}
        />
      </div>
      <p className="hint">
        Inside measurements, about {area} square feet. You can also drag the handles on
        the right and bottom walls.
      </p>
      <button
        type="button"
        className="button wide"
        disabled={room.items.length === 0}
        onClick={props.onClear}
      >
        Clear room
      </button>

      <h3>Show</h3>
      <div className="checks">
        <Check
          label="Names"
          checked={settings.names}
          onChange={(names) => onSettings({ ...settings, names })}
        />
        <Check
          label="1-foot grid"
          checked={settings.floorGrid}
          onChange={(floorGrid) => onSettings({ ...settings, floorGrid })}
        />
        <Check
          label="Room size"
          checked={settings.dimensions}
          onChange={(dimensions) => onSettings({ ...settings, dimensions })}
        />
      </div>

      <h3>Snapping</h3>
      <Check
        label="Line up with other items"
        checked={settings.snapToItems}
        onChange={(snapToItems) => onSettings({ ...settings, snapToItems })}
      />
      <label className="field">
        Move in steps of
        <select
          value={settings.grid}
          onChange={(e) => onSettings({ ...settings, grid: Number(e.target.value) })}
        >
          {[1 / 16, 1 / 4, 1 / 2, 1, 3, 6, 12].map((g) => (
            <option key={g} value={g}>
              {formatLength(g)}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}
