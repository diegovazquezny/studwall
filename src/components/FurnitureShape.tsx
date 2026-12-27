import type { ReactNode } from 'react';
import { armOf, FURNITURE } from '../lib/furniture';
import type { RoomItem, RoomKind } from '../lib/types';

const EDGE = '#3f4f63';
const FRAME = '#17263a';
const line = { vectorEffect: 'non-scaling-stroke' as const, strokeWidth: 1.25 };
const thin = { vectorEffect: 'non-scaling-stroke' as const, strokeWidth: 0.75 };

/**
 * One thing in a room at its real size, seen from above, in inches. Its back is along the
 * top. Colors are attributes rather than CSS so saved images look the same as the screen.
 */
export function FurnitureShape({ item }: { item: RoomItem }) {
  const { w, d } = item;
  const flip = item.flip ? ' scale(-1 1)' : '';
  return (
    <g
      transform={`translate(${item.x} ${item.y}) rotate(${item.angle})${flip} translate(${-w / 2} ${-d / 2})`}
      stroke={EDGE}
      fill="none"
    >
      {draw(item, item.color ?? FURNITURE[item.kind].color)}
    </g>
  );
}

/** Draws from 0,0 at the back left to w,d at the front right. */
function draw(item: RoomItem, fill: string): ReactNode {
  const { kind, w, d } = item;
  const min = Math.min(w, d);
  const body = (rx = 0) => <rect width={w} height={d} rx={rx} fill={fill} {...line} />;
  const disc = (
    <ellipse cx={w / 2} cy={d / 2} rx={w / 2} ry={d / 2} fill={fill} {...line} />
  );
  const ring = (k: number) => (
    <ellipse cx={w / 2} cy={d / 2} rx={(w / 2) * k} ry={(d / 2) * k} {...thin} />
  );

  switch (kind) {
    case 'door':
    case 'double-door': {
      const leaves = kind === 'door' ? [w] : [w / 2, w / 2];
      return (
        <>
          <Gap w={w} d={d} />
          {leaves.map((leaf, i) => {
            const hinge = i === 0 ? 0 : w;
            const tip = i === 0 ? leaf : w - leaf;
            const face = item.outward ? 0 : d;
            const end = item.outward ? -leaf : d + leaf;
            const sweep = (i === 0) === !item.outward ? 0 : 1;
            return (
              <g key={i}>
                <path
                  d={`M${hinge} ${end}A${leaf} ${leaf} 0 0 ${sweep} ${tip} ${face}`}
                  strokeDasharray="4 3"
                  {...thin}
                />
                <path d={`M${hinge} ${face}V${end}`} {...line} strokeWidth={3} />
              </g>
            );
          })}
        </>
      );
    }
    case 'sliding-door':
      return (
        <>
          <Gap w={w} d={d} />
          <rect
            y={d * 0.25}
            width={w * 0.54}
            height={d * 0.25}
            fill="#bfdcf0"
            {...line}
          />
          <rect
            x={w * 0.46}
            y={d * 0.5}
            width={w * 0.54}
            height={d * 0.25}
            fill="#bfdcf0"
            {...line}
          />
        </>
      );
    case 'opening':
      return <Gap w={w} d={d} />;
    case 'window':
      return (
        <>
          <Gap w={w} d={d} />
          <rect y={d * 0.3} width={w} height={d * 0.4} fill="#bfdcf0" {...line} />
          <path d={`M0 ${d / 2}H${w}`} {...thin} />
        </>
      );
    case 'garage-door': {
      const panels = Math.max(2, Math.round(w / 24));
      const marks = Array.from({ length: panels - 1 }, (_, i) => {
        const x = (w * (i + 1)) / panels;
        return `M${x} ${d * 0.35}V${d * 0.75}`;
      });
      return (
        <>
          <Gap w={w} d={d} />
          <rect y={d * 0.35} width={w} height={d * 0.4} fill="#e8eef4" {...line} />
          <path d={marks.join('')} {...thin} />
        </>
      );
    }

    case 'couch':
    case 'loveseat':
    case 'armchair': {
      const arm = Math.min(7, w / 5);
      const back = Math.min(9, d / 3);
      const seats = kind === 'couch' ? 3 : kind === 'loveseat' ? 2 : 1;
      const seat = (w - arm * 2) / seats;
      return (
        <>
          {body(min / 10)}
          <path d={`M${arm} ${d}V${back}H${w - arm}V${d}`} {...line} />
          {Array.from({ length: seats - 1 }, (_, i) => (
            <path key={i} d={`M${arm + seat * (i + 1)} ${back}V${d}`} {...thin} />
          ))}
        </>
      );
    }
    case 'sectional': {
      const arm = armOf(item) ?? d;
      const back = arm / 4;
      return (
        <>
          <path
            d={`M0 0H${w}V${d}H${w - arm}V${arm}H0z`}
            fill={fill}
            strokeLinejoin="round"
            {...line}
          />
          <path d={`M${back} ${arm}V${back}H${w - back}V${d}`} {...line} />
          <path
            d={`M${w - arm} ${back}V${arm}H${w - back}M${(back + w - arm) / 2} ${back}V${arm}`}
            {...thin}
          />
        </>
      );
    }
    case 'chair':
      return (
        <>
          {body(min / 8)}
          <path d={`M0 ${d * 0.18}H${w}`} {...line} />
        </>
      );
    case 'office-chair':
      return (
        <>
          <rect
            x={w * 0.1}
            y={d * 0.12}
            width={w * 0.8}
            height={d * 0.88}
            rx={min * 0.3}
            fill={fill}
            {...line}
          />
          <rect
            x={w * 0.15}
            width={w * 0.7}
            height={d * 0.2}
            rx={d * 0.1}
            fill={fill}
            {...line}
          />
          <path
            d={`M${w * 0.02} ${d * 0.35}v${d * 0.35}M${w * 0.98} ${d * 0.35}v${d * 0.35}`}
            {...line}
            strokeWidth={3}
          />
        </>
      );

    case 'bed': {
      const two = w >= 50;
      const gap = w * 0.06;
      const pillow = two ? (w - gap * 3) / 2 : w - gap * 2;
      const deep = Math.min(16, d / 4);
      return (
        <>
          {body(2)}
          {(two ? [gap, gap * 2 + pillow] : [gap]).map((x) => (
            <rect
              key={x}
              x={x}
              y={d * 0.04}
              width={pillow}
              height={deep}
              rx={deep / 4}
              fill="#ffffff"
              {...line}
            />
          ))}
          <path d={`M0 ${d * 0.07 + deep}H${w}`} {...line} />
        </>
      );
    }
    case 'dresser':
    case 'nightstand':
    case 'cabinet':
    case 'wardrobe': {
      const doors = Math.max(1, Math.round(w / 24));
      const front = Math.min(1.5, d / 6);
      return (
        <>
          {body()}
          <path
            d={`M0 ${d - front}H${w}${Array.from({ length: doors - 1 }, (_, i) => `M${(w * (i + 1)) / doors} ${d - front}V${d}`).join('')}`}
            {...thin}
          />
        </>
      );
    }
    case 'bookcase': {
      const books = Math.max(2, Math.round(w / 5));
      return (
        <>
          {body()}
          <path
            d={Array.from(
              { length: books - 1 },
              (_, i) => `M${(w * (i + 1)) / books} ${d * 0.15}V${d * 0.8}`,
            ).join('')}
            {...thin}
          />
        </>
      );
    }
    case 'wall-shelf':
      return <rect width={w} height={d} fill={fill} strokeDasharray="6 3" {...line} />;
    case 'desk':
    case 'workbench':
      return (
        <>
          {body(1)}
          <path d={`M0 ${d * 0.12}H${w}`} {...thin} />
        </>
      );
    case 'dining-table':
    case 'coffee-table':
    case 'side-table':
      return (
        <>
          {body(min / 14)}
          <rect
            x={min * 0.08}
            y={min * 0.08}
            width={w - min * 0.16}
            height={d - min * 0.16}
            {...thin}
          />
        </>
      );
    case 'rug':
      return (
        <>
          {body()}
          <rect
            x={min * 0.06}
            y={min * 0.06}
            width={w - min * 0.12}
            height={d - min * 0.12}
            {...thin}
          />
        </>
      );
    case 'round-table':
    case 'stool':
    case 'round-rug':
      return (
        <>
          {disc}
          {ring(0.86)}
        </>
      );
    case 'floor-lamp':
    case 'table-lamp':
      return (
        <>
          {disc}
          {ring(0.3)}
          <path
            d={`M${w * 0.15} ${d * 0.15}L${w * 0.85} ${d * 0.85}M${w * 0.85} ${d * 0.15}L${w * 0.15} ${d * 0.85}`}
            {...thin}
          />
        </>
      );
    case 'plant': {
      const leaves = Array.from({ length: 6 }, (_, i) => i * 60);
      return (
        <>
          {leaves.map((turn) => (
            <ellipse
              key={turn}
              cx={w / 2}
              cy={d * 0.25}
              rx={w * 0.15}
              ry={d * 0.25}
              fill={fill}
              transform={`rotate(${turn} ${w / 2} ${d / 2})`}
              {...thin}
            />
          ))}
          <circle cx={w / 2} cy={d / 2} r={min * 0.12} fill={fill} {...line} />
        </>
      );
    }
    case 'tv-stand':
      return (
        <>
          {body()}
          <path
            d={`M${w / 3} ${d * 0.85}V${d}M${(w * 2) / 3} ${d * 0.85}V${d}`}
            {...thin}
          />
        </>
      );
    case 'fridge':
      return (
        <>
          {body(1)}
          <path
            d={`M0 ${d * 0.88}H${w}M${w * 0.1} ${d}v${d * 0.04}h${w * 0.3}v${-d * 0.04}`}
            {...line}
          />
        </>
      );
    case 'washer':
      return (
        <>
          {body(1)}
          <circle cx={w / 2} cy={d * 0.55} r={min * 0.32} {...line} />
          <path d={`M0 ${d * 0.15}H${w}`} {...thin} />
        </>
      );
    case 'car':
      return (
        <>
          {body(min * 0.22)}
          <path
            d={`M${w * 0.14} ${d * 0.3}Q${w / 2} ${d * 0.22} ${w * 0.86} ${d * 0.3}L${w * 0.8} ${d * 0.41}H${w * 0.2}z`}
            fill="#bfdcf0"
            {...line}
          />
          <path
            d={`M${w * 0.2} ${d * 0.76}H${w * 0.8}L${w * 0.86} ${d * 0.86}H${w * 0.14}z`}
            fill="#bfdcf0"
            {...line}
          />
          <path
            d={`M${w * 0.2} ${d * 0.41}V${d * 0.76}M${w * 0.8} ${d * 0.41}V${d * 0.76}`}
            {...thin}
          />
        </>
      );

    case 'circle':
    case 'oval':
      return disc;
    case 'triangle':
      return <path d={`M${w / 2} 0L${w} ${d}H0z`} fill={fill} {...line} />;
    case 'l-shape': {
      const arm = armOf(item) ?? d;
      return <path d={`M0 0H${w}V${d}H${w - arm}V${arm}H0z`} fill={fill} {...line} />;
    }
    case 'bench':
    case 'tv':
    case 'rectangle':
      return body();
  }
}

/** A break in the wall, closed off by the jambs. */
function Gap({ w, d }: { w: number; d: number }) {
  return (
    <>
      <rect width={w} height={d} fill="#ffffff" stroke="none" />
      <path d={`M0 0V${d}M${w} 0V${d}`} stroke={FRAME} {...line} />
    </>
  );
}

/** Small picture for the list, scaled to fit but never blown up past recognition. */
export function FurnitureIcon({ kind }: { kind: RoomKind }) {
  const spec = FURNITURE[kind];
  const swing = kind === 'door' ? spec.w : kind === 'double-door' ? spec.w / 2 : 0;
  // Things set in a wall are far too thin to make out at their real proportions.
  const thickness = spec.wall === 'opening' ? spec.w / 7 : spec.d;
  const d = kind === 'tv' ? 6 : thickness;
  const scale = 34 / Math.max(spec.w, d + swing);
  const item: RoomItem = { id: kind, kind, x: 0, y: -swing / 2, w: spec.w, d, angle: 0 };
  return (
    <svg width={40} height={40} viewBox="0 0 40 40" aria-hidden="true">
      <g transform={`translate(20 20) scale(${scale})`}>
        <FurnitureShape item={item} />
      </g>
    </svg>
  );
}
