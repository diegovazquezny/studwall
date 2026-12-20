import { Hammer, Trash2 } from 'lucide-react';
import { isOutside } from '../lib/geometry';
import { LAYER_NAMES } from '../lib/parts';
import { LIMITS } from '../lib/project';
import { LAYERS, type Layer, type Wall } from '../lib/types';
import { formatLength } from '../lib/units';
import { LengthField } from './LengthField';

export interface Settings {
  hidden: Layer[];
  dimensions: boolean;
  grid: number;
  snapToParts: boolean;
}

interface Props {
  wall: Wall;
  canDelete: boolean;
  settings: Settings;
  onSettings: (s: Settings) => void;
  onWall: (patch: Partial<Wall>) => void;
  onResize: (size: { width?: number; height?: number }, merge?: boolean) => void;
  onFrame: () => void;
  onClear: () => void;
  onDelete: () => void;
  onSelectOutside: (ids: string[]) => void;
}

export function WallPanel(props: Props) {
  const { wall, settings, onSettings, onWall, onResize } = props;
  const outside = wall.items.filter((i) => isOutside(i, wall));
  const framed = wall.items.some((i) => i.kind === 'stud');

  return (
    <section className="panel" aria-label="Wall settings">
      <header className="panel-head">
        <h2>Wall</h2>
        <button
          type="button"
          className="icon danger"
          aria-label="Delete wall"
          disabled={!props.canDelete}
          onClick={props.onDelete}
        >
          <Trash2 size={18} />
        </button>
      </header>
      {outside.length > 0 && (
        <p className="notice">
          {outside.length === 1
            ? '1 part sits outside the wall.'
            : `${outside.length} parts sit outside the wall.`}{' '}
          <button
            type="button"
            className="link"
            onClick={() => props.onSelectOutside(outside.map((i) => i.id))}
          >
            Select
          </button>
        </p>
      )}
      <div className="fields">
        <label className="field">
          Name
          <input
            key={wall.id + wall.name}
            defaultValue={wall.name}
            maxLength={60}
            onBlur={(e) => {
              const name = e.target.value.trim();
              if (name && name !== wall.name) onWall({ name });
              else e.target.value = wall.name;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
          />
        </label>
        <LengthField
          unitKey="wall-width"
          defaultUnit="ft"
          label="Width"
          value={wall.width}
          {...LIMITS.width}
          onChange={(width, merge) => onResize({ width }, merge)}
        />
        <LengthField
          unitKey="wall-height"
          defaultUnit="ft"
          label="Height"
          value={wall.height}
          {...LIMITS.height}
          onChange={(height, merge) => onResize({ height }, merge)}
        />
        <label className="field">
          Stud spacing
          <select
            value={wall.spacing}
            onChange={(e) => onWall({ spacing: Number(e.target.value) })}
          >
            {[...new Set([12, 16, 19.2, 24, wall.spacing])]
              .sort((a, b) => a - b)
              .map((s) => (
                <option key={s} value={s}>
                  {s}&quot; on center
                </option>
              ))}
          </select>
        </label>
        <label className="field">
          Lumber
          <select
            value={wall.stock}
            onChange={(e) => onWall({ stock: e.target.value === '2x6' ? '2x6' : '2x4' })}
          >
            <option value="2x4">2×4</option>
            <option value="2x6">2×6</option>
          </select>
        </label>
      </div>
      <Check
        label="Double top plate"
        checked={wall.doubleTop}
        onChange={(doubleTop) => onWall({ doubleTop })}
      />
      <Check
        label="Frame windows and doors as I add them"
        checked={wall.autoFrame}
        onChange={(autoFrame) => onWall({ autoFrame })}
      />
      <div className="row">
        <button type="button" className="button primary" onClick={props.onFrame}>
          <Hammer size={16} /> {framed ? 'Re-frame wall' : 'Frame wall'}
        </button>
        <button
          type="button"
          className="button"
          disabled={wall.items.length === 0}
          onClick={props.onClear}
        >
          Clear wall
        </button>
      </div>
      <p className="hint">
        {framed
          ? 'Re-framing replaces studs, plates and headers using the settings above. Blocking, beams and everything else stay put.'
          : `Adds plates and studs every ${formatLength(wall.spacing)}, and frames any windows and doors.`}
      </p>

      <h3>Show</h3>
      <div className="checks">
        {LAYERS.map((layer) => (
          <Check
            key={layer}
            label={LAYER_NAMES[layer]}
            checked={!settings.hidden.includes(layer)}
            onChange={(on) =>
              onSettings({
                ...settings,
                hidden: on
                  ? settings.hidden.filter((l) => l !== layer)
                  : [...settings.hidden, layer],
              })
            }
          />
        ))}
        <Check
          label="Wall size"
          checked={settings.dimensions}
          onChange={(dimensions) => onSettings({ ...settings, dimensions })}
        />
      </div>

      <h3>Snapping</h3>
      <Check
        label="Line up with other parts"
        checked={settings.snapToParts}
        onChange={(snapToParts) => onSettings({ ...settings, snapToParts })}
      />
      <label className="field">
        Move in steps of
        <select
          value={settings.grid}
          onChange={(e) => onSettings({ ...settings, grid: Number(e.target.value) })}
        >
          {[1 / 16, 1 / 8, 1 / 4, 1 / 2, 1].map((g) => (
            <option key={g} value={g}>
              {formatLength(g)}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}

function Check(props: {
  label: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <label className="check">
      <input
        type="checkbox"
        checked={props.checked}
        onChange={(e) => props.onChange(e.target.checked)}
      />
      {props.label}
    </label>
  );
}
