import type { Extent, Rect } from '../lib/types';
import { RULER, type Size, type View } from '../lib/view';

const TAPE = '#ffcf1a';
const INK = '#17263a';
const RED = '#c4161c';

interface Tick {
  at: number;
  length: number;
  inches: number;
}

/** Marks along one tape, thinning out as you zoom away like a real scale rule. */
function ticks(length: number, scale: number, from: number, to: number): Tick[] {
  const step = [1 / 16, 1 / 8, 1 / 4, 1 / 2, 1, 2, 6, 12, 24, 60, 120].find(
    (s) => s * scale >= 5,
  );
  if (!step) return [];
  const result: Tick[] = [];
  const first = Math.max(0, Math.floor(from / step));
  const last = Math.min(Math.floor(length / step), Math.ceil(to / step));
  for (let i = first; i <= last; i += 1) {
    const inches = i * step;
    const size =
      inches % 12 === 0
        ? 14
        : inches % 1 === 0
          ? 10
          : inches % 0.5 === 0
            ? 7
            : inches % 0.25 === 0
              ? 5
              : 3;
    result.push({ at: inches * scale, length: size, inches });
  }
  return result;
}

/** Smallest spacing from the list whose labels won't collide. */
const pick = (steps: number[], scale: number, room: number) =>
  steps.find((s) => s * scale >= room);

interface Props {
  /** Red marks are left out when there's no stud spacing. */
  wall: Extent & { spacing?: number };
  view: View;
  size: Size;
  /** Extent of the selected part, shown as a band on both tapes. */
  highlight: Rect | null;
  /** Hooks the upright tape on the top corner and measures down, as rooms do. */
  fromTop?: boolean;
}

/**
 * Two yellow tape measures hooked on the wall's bottom-left corner, or a room's top-left. Like a real tape, the
 * stud layout is called out in red.
 */
export function TapeRulers({ wall, view, size, highlight, fromTop }: Props) {
  const { scale } = view;
  const width = wall.width * scale;
  const height = wall.height * scale;
  /** Where the upright tape starts, and which way it runs on screen. */
  const start = fromTop ? view.y : view.y + height;
  const way = fromTop ? 1 : -1;
  const { spacing } = wall;

  const xTicks = ticks(wall.width, scale, -view.x / scale, (size.width - view.x) / scale);
  const yTicks = fromTop
    ? ticks(wall.height, scale, -start / scale, (size.height - start) / scale)
    : ticks(wall.height, scale, (start - size.height) / scale, start / scale);
  const footStep = pick([12, 24, 60, 120, 240], scale, 34) ?? 240;
  const inchStep = pick([1, 2, 3, 6], scale, 17);
  const studs: number[] = [];
  if (spacing && spacing * scale >= 38) {
    for (let c = spacing; c < wall.width; c += spacing) studs.push(c);
  }

  const numbers = (length: number, withStuds: boolean) => {
    const out: { inches: number; foot: boolean }[] = [];
    for (let i = footStep; i <= length; i += footStep)
      out.push({ inches: i, foot: true });
    if (inchStep) {
      for (let i = inchStep; i <= length; i += inchStep) {
        if (i % 12 === 0) continue;
        const crowded = withStuds && studs.some((s) => Math.abs(s - i) * scale < 19);
        if (!crowded) out.push({ inches: i, foot: false });
      }
    }
    return out;
  };
  const visible = (p: number, max: number) => p > -20 && p < max + 20;
  const font = {
    fontFamily: "'Barlow Semi Condensed', 'Arial Narrow', sans-serif",
    fontWeight: 600,
    textAnchor: 'middle' as const,
    dominantBaseline: 'central' as const,
  };

  return (
    <g className="rulers" aria-hidden="true">
      <g transform={`translate(${view.x} 0)`}>
        <rect width={width} height={RULER} fill={TAPE} />
        {highlight && (
          <rect
            x={highlight.x * scale}
            width={highlight.w * scale}
            height={RULER}
            fill="#1449a8"
            fillOpacity={0.35}
          />
        )}
        <path
          d={xTicks.map((t) => `M${t.at} ${RULER}v${-t.length}`).join('')}
          stroke={INK}
        />
        {numbers(wall.width, true).map(({ inches, foot }) =>
          visible(view.x + inches * scale, size.width) &&
          !(foot && studs.some((s) => Math.abs(s - inches) * scale < 24)) ? (
            <text
              key={inches}
              x={inches * scale}
              y={9}
              fontSize={foot ? 14 : 11}
              fill={INK}
              {...font}
            >
              {foot ? `${inches / 12}′` : inches % 12}
            </text>
          ) : null,
        )}
        {studs.map((s) =>
          visible(view.x + s * scale, size.width) ? (
            <g key={s}>
              <rect x={s * scale - 11} y={2} width={22} height={14} fill={RED} />
              <text x={s * scale} y={9.5} fontSize={12} fill="#ffffff" {...font}>
                {Math.round(s * 10) / 10}
              </text>
              <path d={`M${s * scale} 16V${RULER}`} stroke={RED} strokeWidth={2} />
            </g>
          ) : null,
        )}
        <path d={`M-3 0H3V${RULER + 5}H-3z`} fill="#8c98a6" stroke={INK} />
      </g>

      <g transform={`translate(0 ${start})`}>
        <rect y={fromTop ? 0 : -height} width={RULER} height={height} fill={TAPE} />
        {highlight && (
          <rect
            y={(fromTop ? highlight.y : -(highlight.y + highlight.h)) * scale}
            height={highlight.h * scale}
            width={RULER}
            fill="#1449a8"
            fillOpacity={0.35}
          />
        )}
        <path
          d={yTicks.map((t) => `M${RULER} ${way * t.at}h${-t.length}`).join('')}
          stroke={INK}
        />
        {numbers(wall.height, false).map(({ inches, foot }) =>
          visible(start + way * inches * scale, size.height) ? (
            <text
              key={inches}
              x={9}
              y={way * inches * scale}
              fontSize={foot ? 14 : 11}
              fill={INK}
              {...font}
            >
              {foot ? `${inches / 12}′` : inches % 12}
            </text>
          ) : null,
        )}
        <path d={`M0 -3H${RULER + 5}V3H0z`} fill="#8c98a6" stroke={INK} />
      </g>
      <rect width={RULER} height={RULER} fill="#dbe3ea" />
    </g>
  );
}
