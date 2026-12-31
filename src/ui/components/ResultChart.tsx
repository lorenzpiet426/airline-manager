import { useEffect, useState } from 'react';
import { columnPath, niceTicks } from '../charts/line';
import { useWidth } from '../charts/useWidth';

export interface ChartPeriod {
  key: string;
  /** Full name, e.g. "April 2026". */
  label: string;
  /** Axis label, e.g. "Apr". */
  short: string;
  /** The running period (not finished yet): drawn lighter. */
  partial: boolean;
}

/** Columns share the width there is; with many periods older ones are reached by scrolling sideways. */
const SLOT_MIN = 28;
const SLOT_MAX = 72;
const H = 190;
const AXIS_H = 24;
const LEFT = 72;

/**
 * Result per period as bars around a zero line: green = profit, red = loss (sign also in the
 * tooltip and the detail below, so colour is never the only cue). Click a bar to see that period.
 */
export function ResultChart({
  periods,
  selectedKey,
  onSelect,
  format,
  ariaLabel,
  soFar,
}: {
  periods: (ChartPeriod & { value: number })[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
  format: (value: number) => string;
  ariaLabel: string;
  soFar: string;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const [scroller, room] = useWidth<HTMLDivElement>(640);
  // Start at the newest period; only jump again when a period is added, not on every clock tick.
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, [periods.length, scroller]);
  if (!periods.length) return null;

  const max = Math.max(0, ...periods.map((p) => p.value));
  const min = Math.min(0, ...periods.map((p) => p.value));
  const span = max - min || 1;
  const plotH = H - AXIS_H - 8;
  const y = (v: number) => 4 + ((max - v) / span) * plotH;
  const zero = y(0);
  const slot = Math.max(SLOT_MIN, Math.min(SLOT_MAX, room / periods.length));
  const barW = Math.min(34, slot * 0.66);
  const width = Math.max(room, periods.length * slot);
  const ticks = niceTicks(min, max, 3);
  const hovered = periods.find((p) => p.key === hover);
  // Show every n-th axis label so they never collide.
  const every = Math.ceil(40 / slot);

  return (
    <div className="chart">
      {/* The scale stays where it is while the columns scroll. */}
      <svg width={LEFT} height={H} className="chart__scale" aria-hidden="true">
        {ticks.map((v) => (
          <text key={v} x={LEFT - 10} y={y(v) + 4} className="chart__tick" textAnchor="end">
            {v === 0 ? '0' : format(v)}
          </text>
        ))}
      </svg>
      <div className="chart__scroll" ref={scroller}>
        <svg width={width} height={H} role="img" aria-label={ariaLabel} className="chart__svg">
          {ticks.map((v) => (
            <line key={v} x1={0} x2={width} y1={y(v)} y2={y(v)} className={v === 0 ? 'chart__zero' : 'chart__grid'} />
          ))}
          {periods.map((p, i) => {
            const x = i * slot + (slot - barW) / 2;
            const end = p.value >= 0 ? Math.min(y(p.value), zero - 2) : Math.max(y(p.value), zero + 2);
            const selected = p.key === selectedKey;
            return (
              <g
                key={p.key}
                className="chart__bar"
                onClick={() => onSelect(p.key)}
                onMouseEnter={() => setHover(p.key)}
                onMouseLeave={() => setHover(null)}
              >
                {/* The whole column can be tapped; the chosen one is shaded */}
                <rect x={i * slot + 1} y={0} width={slot - 2} height={H} rx={6} className={`chart__slot${selected ? ' chart__slot--selected' : ''}`} />
                <path
                  d={columnPath(x, barW, zero, end)}
                  className={`${p.value >= 0 ? 'chart__profit' : 'chart__loss'}${p.partial ? ' chart__partial' : ''}`}
                >
                  <title>{`${p.label}: ${p.value >= 0 ? '+' : ''}${format(p.value)}`}</title>
                </path>
                {i % every === 0 || selected ? (
                  <text x={x + barW / 2} y={H - 8} textAnchor="middle" className={`chart__label${selected ? ' chart__label--selected' : ''}`}>
                    {p.short}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
      </div>
      <p className="chart__readout mono" aria-live="polite">
        {hovered ? `${hovered.label}: ${hovered.value >= 0 ? '+' : ''}${format(hovered.value)}${hovered.partial ? ` · ${soFar}` : ''}` : ' '}
      </p>
    </div>
  );
}
