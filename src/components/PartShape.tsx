import { PARTS } from '../lib/parts';
import type { Item, Kind } from '../lib/types';

const LUMBER: Partial<Record<Kind, string>> = {
  king: '#d9a962',
  jack: '#eccb93',
  cripple: '#f1d9ae',
  header: '#cf9a55',
  beam: '#d3a160',
};
const EDGE = '#6f4a20';

/**
 * One part at its real size, drawn in inches inside a group the canvas scales. Colors are
 * attributes rather than CSS so saved images look the same as the screen.
 */
export function PartShape({ item, wallHeight }: { item: Item; wallHeight: number }) {
  const { x, w, h, kind } = item;
  const y = wallHeight - item.y - h;
  const line = { vectorEffect: 'non-scaling-stroke' as const, strokeWidth: 1 };

  if (PARTS[kind].lumber) {
    return (
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        fill={LUMBER[kind] ?? '#e4bd80'}
        stroke={EDGE}
        {...line}
      />
    );
  }

  switch (kind) {
    case 'window': {
      const f = Math.min(2, w / 6, h / 6);
      return (
        <g stroke="#3d5a78" {...line}>
          <rect x={x} y={y} width={w} height={h} fill="#ffffff" {...line} />
          <rect
            x={x + f}
            y={y + f}
            width={w - f * 2}
            height={h - f * 2}
            fill="#bfdcf0"
            {...line}
          />
          <rect
            x={x + f}
            y={y + h / 2 - f / 2}
            width={w - f * 2}
            height={f}
            fill="#ffffff"
            {...line}
          />
        </g>
      );
    }
    case 'door': {
      const f = Math.min(1.5, w / 8);
      const inset = w / 6;
      const pw = w - inset * 2;
      return (
        <g stroke="#3d5a78">
          <rect x={x} y={y} width={w} height={h} fill="#ffffff" {...line} />
          <rect
            x={x + f}
            y={y + f}
            width={w - f * 2}
            height={h - f}
            fill="#e8eef4"
            {...line}
          />
          <rect
            x={x + inset}
            y={y + h * 0.08}
            width={pw}
            height={h * 0.38}
            fill="none"
            {...line}
          />
          <rect
            x={x + inset}
            y={y + h * 0.6}
            width={pw}
            height={h * 0.32}
            fill="none"
            {...line}
          />
          <circle
            cx={x + w - inset / 2 - f / 2}
            cy={y + h * 0.55}
            r={Math.min(1.1, w / 20)}
            fill="#3d5a78"
            stroke="none"
          />
        </g>
      );
    }
    case 'drywall':
    case 'plywood': {
      const wood = kind === 'plywood';
      const wide = w >= h;
      // Drywall's long edges are tapered for tape; show which way the sheet runs.
      const taper = Math.min(2.5, Math.min(w, h) / 6);
      return (
        <g stroke={wood ? '#7d5a2c' : '#70808f'}>
          <rect
            x={x}
            y={y}
            width={w}
            height={h}
            fill={wood ? '#dcb478' : '#f6f8fa'}
            fillOpacity={0.74}
            {...line}
          />
          {!wood && (
            <path
              d={
                wide
                  ? `M${x} ${y + taper}h${w}M${x} ${y + h - taper}h${w}`
                  : `M${x + taper} ${y}v${h}M${x + w - taper} ${y}v${h}`
              }
              strokeDasharray="5 4"
              strokeOpacity={0.5}
              fill="none"
              {...line}
            />
          )}
        </g>
      );
    }
    case 'cabinet': {
      const f = Math.min(1.5, w / 8);
      const doors = w > 21 ? 2 : 1;
      const dw = (w - f * (doors + 1)) / doors;
      return (
        <g stroke="#39424e">
          <rect x={x} y={y} width={w} height={h} fill="#aab7c4" {...line} />
          {Array.from({ length: doors }, (_, i) => (
            <rect
              key={i}
              x={x + f + i * (dw + f)}
              y={y + f}
              width={dw}
              height={Math.max(0.1, h - f * 2)}
              fill="#c8d2dc"
              {...line}
            />
          ))}
        </g>
      );
    }
    case 'outlet':
      return (
        <g stroke="#1449a8">
          <rect x={x} y={y} width={w} height={h} rx={0.3} fill="#5b8ee0" {...line} />
          <path
            d={`M${x + w * 0.35} ${y + h * 0.25}v${h * 0.15}M${x + w * 0.65} ${y + h * 0.25}v${h * 0.15}M${x + w * 0.35} ${y + h * 0.6}v${h * 0.15}M${x + w * 0.65} ${y + h * 0.6}v${h * 0.15}`}
            stroke="#ffffff"
            {...line}
          />
        </g>
      );
    default: {
      const fill = { shelf: '#8a5a2b', bracket: '#39424e' }[kind as 'shelf'] ?? '#cfd8e2';
      return (
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
          fill={fill}
          fillOpacity={kind === 'box' ? 0.85 : 1}
          stroke="#2a3441"
          {...line}
        />
      );
    }
  }
}
