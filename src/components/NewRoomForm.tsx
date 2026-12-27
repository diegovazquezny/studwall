import { useState } from 'react';
import { ROOM_LIMITS } from '../lib/room';
import { LengthField } from './LengthField';

interface Props {
  defaultName: string;
  onCreate: (name: string, width: number, length: number) => void;
}

export function NewRoomForm({ defaultName, onCreate }: Props) {
  const [name, setName] = useState(defaultName);
  const [width, setWidth] = useState(168);
  const [length, setLength] = useState(144);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onCreate(name.trim() || defaultName, width, length);
      }}
    >
      <label className="field">
        Room name
        <input
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          onFocus={(e) => e.target.select()}
        />
      </label>
      <div className="fields">
        <LengthField
          unitKey="room-width"
          defaultUnit="ft"
          label="Room width"
          value={width}
          {...ROOM_LIMITS}
          onChange={setWidth}
        />
        <LengthField
          unitKey="room-length"
          defaultUnit="ft"
          label="Room length"
          value={length}
          {...ROOM_LIMITS}
          onChange={setLength}
        />
      </div>
      <p className="hint">Measure inside, wall to wall. You can change this later.</p>
      <button type="submit" className="button primary wide">
        Add room
      </button>
    </form>
  );
}
