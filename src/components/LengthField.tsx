import { Minus, Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { loadUnit, saveUnit } from '../lib/storage';
import { formatLength, parseLength, type Unit } from '../lib/units';

interface Props {
  label: string;
  /** Name the chosen unit is remembered under. Fields that share it share a unit. */
  unitKey: string;
  defaultUnit?: Unit;
  value: number;
  onChange: (inches: number) => void;
  min?: number;
  max?: number;
  /** What the buttons add in inches. In feet they always add one foot. */
  step?: number;
}

/** Text box for a length, with its own inches/feet switch and buttons for thumbs. */
export function LengthField({
  label,
  unitKey,
  defaultUnit = 'in',
  value,
  onChange,
  min = 0,
  max = Infinity,
  step = 1,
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
