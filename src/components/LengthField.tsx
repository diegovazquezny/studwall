import { Minus, Plus } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { loadUnit, saveUnit } from '../lib/storage';
import { formatLength, parseLength, toTape, type Unit } from '../lib/units';

interface Props {
  label: string;
  /** Name the chosen unit is remembered under. Fields that share it share a unit. */
  unitKey: string;
  defaultUnit?: Unit;
  value: number;
  /** `merge` is true while one drag keeps changing the value. */
  onChange: (inches: number, merge?: boolean) => void;
  min?: number;
  max?: number;
  /** What the buttons add in inches. In feet they always add one foot. */
  step?: number;
}

const DRAG_STEP = 1 / 16;
const PIXELS_PER_STEP = 3;

/** Text box for a length, with its own inches/feet switch and buttons for thumbs. */
export function LengthField({
  label,
  unitKey,
  defaultUnit = 'in',
  value,
  onChange,
  min = 0,
  max = Infinity,
  step = DRAG_STEP,
}: Props) {
  const id = useId();
  const [text, setText] = useState<string | null>(null);
  const [unit, setUnit] = useState(() => loadUnit(unitKey, defaultUnit));
  const parsed = text === null ? value : parseLength(text, unit);
  const invalid = parsed === null;
  const jump = unit === 'ft' ? 12 : step;
  const name = label.toLowerCase();

  const commit = (next: number) => {
    setText(null);
    const clamped = Math.max(min, Math.min(max, next));
    if (Math.abs(clamped - value) > 0.001) onChange(clamped);
  };
  // Phones can keep the text box focused while a button is tapped, so every button
  // starts from what has been typed so far.
  const finish = () => commit(parsed ?? value);

  // Dragging sideways across the number turns it up or down. Once the box is focused a
  // drag selects text as usual.
  const drag = useRef<{ x: number; from: number; last: number; on: boolean } | null>(
    null,
  );
  const dragged = useRef(false);
  const startDrag = (e: PointerEvent<HTMLInputElement>) => {
    dragged.current = false;
    if (e.button !== 0 || document.activeElement === e.currentTarget) return;
    drag.current = { x: e.clientX, from: value, last: value, on: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const moveDrag = (e: PointerEvent<HTMLInputElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (!dragged.current && Math.abs(dx) < PIXELS_PER_STEP * 2) return;
    dragged.current = true;
    const steps = Math.trunc(dx / PIXELS_PER_STEP);
    const next = Math.max(min, Math.min(max, toTape(d.from + steps * DRAG_STEP)));
    if (next === d.last) return;
    onChange(next, d.on);
    d.last = next;
    d.on = true;
  };
  const endDrag = () => {
    drag.current = null;
  };

  const switchUnit = () => {
    finish();
    const next = unit === 'in' ? 'ft' : 'in';
    setUnit(next);
    saveUnit(unitKey, next);
  };

  return (
    <div className="field">
      <div className="field-head">
        <label htmlFor={id}>{label}</label>
        <button
          type="button"
          className="unit"
          aria-label={unit === 'in' ? `Show ${name} in feet` : `Show ${name} in inches`}
          onClick={switchUnit}
        >
          <span data-on={unit === 'in' || undefined}>in</span>
          <span data-on={unit === 'ft' || undefined}>ft</span>
        </button>
      </div>
      <div className="stepper">
        <button
          type="button"
          aria-label={`Decrease ${name}`}
          onClick={() => commit((parsed ?? value) - jump)}
        >
          <Minus size={16} />
        </button>
        <input
          id={id}
          value={text ?? formatLength(value, unit)}
          aria-invalid={invalid}
          autoComplete="off"
          enterKeyHint="done"
          title="Drag left or right to adjust by 1/16 inch"
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onMouseDown={(e) => {
            // Wait to see whether this is a click or a drag before focusing.
            if (document.activeElement !== e.currentTarget) e.preventDefault();
          }}
          onClick={(e) => {
            if (!dragged.current) e.currentTarget.focus();
          }}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setText(e.target.value)}
          onBlur={finish}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') setText(null);
          }}
        />
        <button
          type="button"
          aria-label={`Increase ${name}`}
          onClick={() => commit((parsed ?? value) + jump)}
        >
          <Plus size={16} />
        </button>
      </div>
      {invalid && (
        <p className="field-error">
          Try a length like {unit === 'in' ? '63 1/2' : `5' 3 1/2"`}
        </p>
      )}
    </div>
  );
}
