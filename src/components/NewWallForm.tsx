import { useState } from 'react';
import { LIMITS, STANDARD_HEIGHT, type WallOptions } from '../lib/project';
import { LengthField } from './LengthField';

interface Props {
  nameLabel: string;
  defaultName: string;
  action: string;
  onCreate: (name: string, wall: Omit<WallOptions, 'name'>) => void;
}

export function NewWallForm({ nameLabel, defaultName, action, onCreate }: Props) {
  const [name, setName] = useState(defaultName);
  const [width, setWidth] = useState(144);
  const [height, setHeight] = useState(STANDARD_HEIGHT);
  const [spacing, setSpacing] = useState(16);
  const [framed, setFramed] = useState(true);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onCreate(name.trim() || defaultName, { width, height, spacing, framed });
      }}
    >
      <div className="fields">
        <label className="field">
          {nameLabel}
          <input
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            onFocus={(e) => e.target.select()}
          />
        </label>
        <label className="field">
          Stud spacing
          <select value={spacing} onChange={(e) => setSpacing(Number(e.target.value))}>
            {[12, 16, 19.2, 24].map((s) => (
              <option key={s} value={s}>
                {s}&quot; on center
              </option>
            ))}
          </select>
        </label>
        <LengthField
          unitKey="wall-width"
          defaultUnit="ft"
          label="Wall width"
          value={width}
          {...LIMITS.width}
          onChange={setWidth}
        />
        <LengthField
          unitKey="wall-height"
          defaultUnit="ft"
          label="Wall height"
          value={height}
          {...LIMITS.height}
          onChange={setHeight}
        />
      </div>
      <label className="check">
        <input
          type="checkbox"
          checked={framed}
          onChange={(e) => setFramed(e.target.checked)}
        />
        Start with plates and studs
      </label>
      <button type="submit" className="button primary wide">
        {action}
      </button>
    </form>
  );
}
