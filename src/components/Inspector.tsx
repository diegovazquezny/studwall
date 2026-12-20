import { Copy, RotateCw, Trash2, X } from 'lucide-react';
import { isFramed } from '../lib/framing';
import { studsBehind } from '../lib/geometry';
import {
  isOpening,
  isSheet,
  PARTS,
  SHEET_SIZES,
  stockName,
  thickness,
} from '../lib/parts';
import { STOCKS, type Item, type Stock, type Wall } from '../lib/types';
import { formatLength } from '../lib/units';
import { LengthField } from './LengthField';

interface Props {
  wall: Wall;
  items: Item[];
  step: number;
  onChange: (id: string, patch: Partial<Item>, merge?: boolean) => void;
  onFrame: (id: string, framed: boolean) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onClose: () => void;
}

export function Inspector(props: Props) {
  const { wall, items, step, onChange, onFrame, onDuplicate, onDelete, onClose } = props;
  const item = items.length === 1 ? items[0] : undefined;
  return (
    <section className="panel" aria-label="Selection">
      <header className="panel-head">
        <h2>{item ? PARTS[item.kind].name : `${items.length} parts selected`}</h2>
        <button
          type="button"
          className="icon"
          aria-label="Duplicate"
          onClick={onDuplicate}
        >
          <Copy size={18} />
        </button>
        <button
          type="button"
          className="icon danger"
          aria-label="Delete"
          onClick={onDelete}
        >
          <Trash2 size={18} />
        </button>
        <button
          type="button"
          className="icon"
          aria-label="Clear selection"
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </header>
      {item && (
        <ItemFields
          key={item.id}
          item={item}
          wall={wall}
          step={step}
          onFrame={onFrame}
          onChange={(patch, merge) => onChange(item.id, patch, merge)}
        />
      )}
    </section>
  );
}

function ItemFields(props: {
  item: Item;
  wall: Wall;
  step: number;
  onChange: (patch: Partial<Item>, merge?: boolean) => void;
  onFrame: (id: string, framed: boolean) => void;
}) {
  const { item, wall, step, onChange, onFrame } = props;
  const spec = PARTS[item.kind];
  const framed = isOpening(item) && isFramed(wall.items, item);
  const showsStuds = spec.layer === 'shelving' && item.kind !== 'outlet';
  const studs = showsStuds ? studsBehind(wall, item) : [];

  const setLumber = (stock: Stock, face: boolean) => {
    const t = thickness(stock, face);
    onChange({ stock, face, ...(spec.resize === 'y' ? { w: t } : { h: t }) });
  };

  const width = (
    <LengthField
      unitKey={spec.lumber ? 'part-length' : 'part-width'}
      label={spec.lumber ? 'Length' : 'Width'}
      value={item.w}
      min={0.25}
      max={wall.width}
      step={step}
      onChange={(w, merge) => onChange({ w }, merge)}
    />
  );
  const height = (
    <LengthField
      unitKey={spec.lumber ? 'part-length' : 'part-height'}
      label={spec.lumber ? 'Length' : item.kind === 'shelf' ? 'Thickness' : 'Height'}
      value={item.h}
      min={0.25}
      max={wall.height}
      step={step}
      onChange={(h, merge) => onChange({ h }, merge)}
    />
  );

  return (
    <>
      <div className="fields">
        {spec.resize !== 'y' && width}
        {spec.resize !== 'x' && height}
        <LengthField
          unitKey="part-left"
          label="From left end"
          value={item.x}
          max={wall.width - item.w}
          step={step}
          onChange={(x, merge) => onChange({ x }, merge)}
        />
        <LengthField
          unitKey="part-center"
          label="Center from left"
          value={item.x + item.w / 2}
          min={item.w / 2}
          max={wall.width - item.w / 2}
          step={step}
          onChange={(c, merge) => onChange({ x: c - item.w / 2 }, merge)}
        />
        <LengthField
          unitKey="part-floor"
          label="From floor"
          value={item.y}
          max={wall.height - item.h}
          step={step}
          onChange={(y, merge) => onChange({ y }, merge)}
        />
        {spec.lumber && (
          <>
            <label className="field">
              Lumber
              <select
                value={item.stock ?? '2x4'}
                onChange={(e) => setLumber(e.target.value as Stock, item.face ?? false)}
              >
                {STOCKS.map((s) => (
                  <option key={s} value={s}>
                    {stockName(s)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Side showing
              <select
                value={item.face ? 'face' : 'edge'}
                onChange={(e) =>
                  setLumber(item.stock ?? '2x4', e.target.value === 'face')
                }
              >
                <option value="edge">
                  Edge, {formatLength(thickness(item.stock ?? '2x4'))}
                </option>
                <option value="face">
                  Wide face, {formatLength(thickness(item.stock ?? '2x4', true))}
                </option>
              </select>
            </label>
          </>
        )}
        <label className="field">
          Label
          <input
            key={item.label ?? ''}
            defaultValue={item.label ?? ''}
            placeholder="Optional"
            maxLength={60}
            onBlur={(e) => {
              const label = e.target.value.trim() || undefined;
              if (label !== item.label) onChange({ label });
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
          />
        </label>
      </div>

      {isSheet(item) && (
        <div className="row">
          {SHEET_SIZES.map((s) => (
            <button
              key={s.name}
              type="button"
              className="button"
              onClick={() =>
                onChange(
                  item.w >= item.h
                    ? { w: Math.min(s.long, wall.width), h: Math.min(48, wall.height) }
                    : { w: Math.min(48, wall.width), h: Math.min(s.long, wall.height) },
                )
              }
            >
              {s.name}
            </button>
          ))}
          <button
            type="button"
            className="button"
            onClick={() =>
              onChange({
                w: Math.min(item.h, wall.width),
                h: Math.min(item.w, wall.height),
              })
            }
          >
            <RotateCw size={16} /> Rotate
          </button>
        </div>
      )}

      {isOpening(item) && (
        <>
          <p className="hint">Size is the rough opening, not the unit that goes in it.</p>
          <button
            type="button"
            className="button wide"
            onClick={() => onFrame(item.id, !framed)}
          >
            {framed ? 'Remove framing' : 'Frame this opening'}
          </button>
        </>
      )}

      {item.kind === 'header' && (
        <p className="hint">
          Starting size only. Check header sizes against your local code for the load
          above.
        </p>
      )}

      {showsStuds && (
        <p className="hint">
          {studs.length === 0
            ? 'No studs behind this.'
            : `Studs behind, center from left: ${studs
                .map((s) => formatLength(s.x + s.w / 2))
                .join(', ')}`}
        </p>
      )}
    </>
  );
}
