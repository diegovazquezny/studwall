import { Minus, Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { formatLength, parseLength } from '../lib/units';

interface Props {
  label: string;
  value: number;
  onChange: (inches: number) => void;
  min?: number;
  max?: number;
  step?: number;
}

/** Text box for a length in feet and inches, with buttons for thumbs. */
export function LengthField({
  label,
  value,
  onChange,
  min = 0,
  max = Infinity,
  step = 1,
}: Props) {
  const id = useId();
  const [text, setText] = useState<string | null>(null);
  const parsed = text === null ? value : parseLength(text);
  const invalid = parsed === null;

  const commit = (next: number) => {
    const clamped = Math.max(min, Math.min(max, next));
    if (Math.abs(clamped - value) > 0.001) onChange(clamped);
  };
  const finish = () => {
    if (text !== null && parsed !== null) commit(parsed);
    setText(null);
  };

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="stepper">
        <button
          type="button"
          aria-label={`Decrease ${label.toLowerCase()}`}
          onClick={() => commit(value - step)}
        >
          <Minus size={16} />
        </button>
        <input
          id={id}
          value={text ?? formatLength(value)}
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
          aria-label={`Increase ${label.toLowerCase()}`}
          onClick={() => commit(value + step)}
        >
          <Plus size={16} />
        </button>
      </div>
      {invalid && <p className="field-error">Try a length like 5&apos; 3 1/2&quot;</p>}
    </div>
  );
}
