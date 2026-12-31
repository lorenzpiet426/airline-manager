// A line over time (2026-12-31): one drawing for shares, bookings, the board's confidence, plans and crises. It is
// drawn at its real size (never stretched), with a light area below, quiet guide lines and the value under the pointer.
import { useId, useState } from 'react';
import { areaPath, smoothPath, type Point } from './line';
import { useWidth } from './useWidth';

export interface LinePoint {
  at: number;
  value: number;
  /** What the pointer shows besides the value (a date). */
  label: string;
}
export interface Guide {
  value: number;
  tone: 'caution' | 'warning' | 'normal' | 'quiet';
  label?: string;
}

const PAD = { top: 10, bottom: 6, right: 8 };

export function LineChart({
  points,
  format,
  label,
  guides = [],
  min,
  max,
  from,
  to,
  step = false,
  height = 96,
  planned,
}: {
  points: LinePoint[];
  format: (v: number) => string;
  /** Read out by screen readers. */
  label: string;
  guides?: Guide[];
  /** Fixed ends of the scale; otherwise the line's own lowest and highest value. */
  min?: number;
  max?: number;
  /** First and last moment, where the line doesn't fill them. */
  from?: number;
  to?: number;
  /** A value that stays until it changes (steps instead of a soft line). */
  step?: boolean;
  height?: number;
  /** The dashed line of what was planned, from the first moment to the last. */
  planned?: [number, number];
}) {
  const id = useId();
  const [box, width] = useWidth<HTMLDivElement>(320);
  const [hover, setHover] = useState<number | null>(null);
  if (points.length === 0) return null;

  const all = [...points.map((p) => p.value), ...guides.map((g) => g.value), ...(planned ?? [])];
  const lo = min ?? Math.min(...all);
  const hi = max ?? Math.max(...all);
  const t0 = from ?? points[0]!.at;
  const t1 = to ?? points.at(-1)!.at;
  const right = width - PAD.right;
  const bottom = height - PAD.bottom;
  const x = (at: number) => (t1 > t0 ? ((at - t0) / (t1 - t0)) * right : 0);
  const y = (v: number) => PAD.top + ((hi - Math.max(lo, Math.min(hi, v))) / (hi - lo || 1)) * (bottom - PAD.top);
  const xy: Point[] = points.map((p) => [x(p.at), y(p.value)]);

  const stairs = () => {
    let d = `M${xy[0]![0]},${xy[0]![1]}`;
    for (const [px, py] of xy.slice(1)) d += `H${px.toFixed(1)}V${py.toFixed(1)}`;
    return d;
  };
  const line = step ? stairs() : smoothPath(xy);
  const area = step ? `${line}V${bottom}H${xy[0]![0]}Z` : areaPath(xy, bottom);
  const last = xy.at(-1)!;
  const shown = hover === null ? null : points[hover];
  const at = hover === null ? null : xy[hover]!;

  return (
    <div
      ref={box}
      className="line-chart"
      onPointerMove={(e) => {
        const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
        let best = 0;
        xy.forEach(([v], i) => Math.abs(v - px) < Math.abs(xy[best]![0] - px) && (best = i));
        setHover(best);
      }}
      onPointerLeave={() => setHover(null)}
    >
      <svg width={width} height={height} role="img" aria-label={label}>
        <defs>
          <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" className="line-chart__fade" />
            <stop offset="1" className="line-chart__fade line-chart__fade--end" />
          </linearGradient>
        </defs>
        {guides.map((g) => (
          <g key={`${g.tone}${g.value}`}>
            <line x1={0} x2={right} y1={y(g.value)} y2={y(g.value)} className={`line-chart__guide line-chart__guide--${g.tone}`} />
            {g.label && (
              <text x={right} y={y(g.value) - 4} textAnchor="end" className="line-chart__note">
                {g.label}
              </text>
            )}
          </g>
        ))}
        {planned && <line x1={0} x2={right} y1={y(planned[0])} y2={y(planned[1])} className="line-chart__planned" />}
        {points.length > 1 && <path d={area} fill={`url(#${id})`} />}
        {points.length > 1 && <path d={line} className="line-chart__line" />}
        {at && <line x1={at[0]} x2={at[0]} y1={PAD.top} y2={bottom} className="line-chart__pointer" />}
        <circle cx={Math.max(4, (at ?? last)[0])} cy={(at ?? last)[1]} r={4} className="line-chart__dot" />
      </svg>
      {shown && at && (
        <span className="line-chart__tip" style={at[0] > width / 2 ? { right: width - at[0] + 10 } : { left: at[0] + 10 }}>
          {shown.label && <span className="muted">{shown.label} </span>}
          <strong>{format(shown.value)}</strong>
        </span>
      )}
    </div>
  );
}
