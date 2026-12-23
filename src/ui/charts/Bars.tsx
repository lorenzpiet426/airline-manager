// Small inline charts (2026-12-22): bars next to the numbers, in the cockpit colours (green good, red bad, magenta
// planned or forecast, cyan yours). Every bar carries its value as text too, so nothing depends on colour alone.
import type { ReactNode } from 'react';

export interface BarRow {
  key: string;
  label: ReactNode;
  value: number;
  /** The text shown next to the bar (formatted value). */
  text: string;
  /** Link for the label (optional). */
  href?: string;
  /** Good when positive (default) or when negative (costs). */
  goodUp?: boolean;
  /** Something shown after the value (e.g. a second small bar). */
  extra?: ReactNode;
}

/** Horizontal bars around a zero line: gains to the right in green, losses to the left in red. */
export function DivergingBars({ rows, label }: { rows: BarRow[]; label: string }) {
  const max = Math.max(1e-9, ...rows.map((r) => Math.abs(r.value)));
  const anyNeg = rows.some((r) => r.value < 0);
  const anyPos = rows.some((r) => r.value > 0);
  // The zero line sits where the room is needed: in the middle when both signs occur, else at an edge.
  const zero = anyNeg && anyPos ? 50 : anyNeg ? 100 : 0;
  const room = anyNeg && anyPos ? 50 : 100;
  return (
    <ul className={`dbars${rows.some((r) => r.extra) ? ' dbars--extra' : ''}`} aria-label={label}>
      {rows.map((r) => {
        const w = (Math.abs(r.value) / max) * room;
        const good = (r.value >= 0) === (r.goodUp ?? true);
        const left = r.value >= 0 ? zero : zero - w;
        return (
          <li key={r.key} className="dbars__row">
            <span className="dbars__label">{r.href ? <a href={r.href}>{r.label}</a> : r.label}</span>
            <span className="dbars__track">
              <span className="dbars__zero" style={{ left: `${zero}%` }} />
              <span className={`dbars__bar ${good ? 'dbars__bar--good' : 'dbars__bar--bad'}`} style={{ left: `${left}%`, width: `${Math.max(w, r.value ? 0.8 : 0)}%` }} />
            </span>
            <span className={`dbars__value mono ${good ? 'text--normal' : 'text--warning'}`}>{r.text}</span>
            {r.extra}
          </li>
        );
      })}
    </ul>
  );
}

/** One bar around a zero line in the middle, on a scale shared with the other rows of a list. */
export function ZeroBar({ value, max }: { value: number; max: number }) {
  const w = Math.min(50, (Math.abs(value) / Math.max(max, 1e-9)) * 50);
  return (
    <span className="dbars__track zerobar" aria-hidden="true">
      <span className="dbars__zero" style={{ left: '50%' }} />
      <span className={`dbars__bar ${value >= 0 ? 'dbars__bar--good' : 'dbars__bar--bad'}`} style={{ left: `${value >= 0 ? 50 : 50 - w}%`, width: `${Math.max(w, value ? 0.8 : 0)}%` }} />
    </span>
  );
}

/** A forecast (magenta outline) against what really happened (green or red) on one shared scale. */
export function ForecastBars({ rows, label, forecastLabel, actualLabel }: { rows: { key: string; label: ReactNode; forecast: number; actual: number | null; forecastText: string; actualText: string }[]; label: string; forecastLabel: string; actualLabel: string }) {
  const max = Math.max(1e-9, ...rows.flatMap((r) => [Math.abs(r.forecast), Math.abs(r.actual ?? 0)]));
  const anyNeg = rows.some((r) => r.forecast < 0 || (r.actual ?? 0) < 0);
  const zero = anyNeg ? 35 : 0;
  const room = 100 - zero;
  const scale = (v: number) => (Math.abs(v) / max) * (v >= 0 ? room : zero);
  const bar = (v: number, cls: string) => (
    <span className={`fbars__bar ${cls}`} style={{ left: `${v >= 0 ? zero : zero - scale(v)}%`, width: `${Math.max(scale(v), v ? 0.8 : 0)}%` }} />
  );
  return (
    <div>
      <p className="fbars__legend small">
        <span className="fbars__key fbars__key--forecast" /> {forecastLabel} <span className="fbars__key fbars__key--good" /> {actualLabel}
      </p>
      <ul className="fbars" aria-label={label}>
        {rows.map((r) => (
          <li key={r.key} className="fbars__row">
            <span className="fbars__label small">{r.label}</span>
            <span className="fbars__track">
              {anyNeg && <span className="dbars__zero" style={{ left: `${zero}%` }} />}
              {bar(r.forecast, 'fbars__bar--forecast')}
              {r.actual !== null && bar(r.actual, `fbars__bar--actual ${r.actual >= 0 ? 'dbars__bar--good' : 'dbars__bar--bad'}`)}
            </span>
            <span className="fbars__value mono small">
              <span className="text--planned">{r.forecastText}</span>
              <br />
              <span className={r.actual === null ? 'muted' : r.actual >= 0 ? 'text--normal' : 'text--warning'}>{r.actualText}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Have against need: a filled bar for what there is, a tick for what is needed (amber/red when short). */
export function HaveNeed({ have, need, text, label }: { have: number; need: number; text: string; label: string }) {
  const max = Math.max(1, have, need) * 1.08;
  const short = have < need;
  const tone = !short ? 'hn__bar--ok' : have >= need * 0.94 ? 'hn__bar--caution' : 'hn__bar--short';
  return (
    <span className="hn" role="img" aria-label={`${label}: ${text}`}>
      <span className="hn__track">
        <span className={`hn__bar ${tone}`} style={{ width: `${(have / max) * 100}%` }} />
        <span className="hn__need" style={{ left: `${(need / max) * 100}%` }} />
      </span>
      <span className={`hn__text mono small ${short ? 'text--caution' : ''}`}>{text}</span>
    </span>
  );
}

export interface WaterStep {
  key: string;
  label: string;
  /** Revenue positive, costs negative; the total row is worked out. */
  value: number;
}

/**
 * From revenue to result, one row per step: revenue as a bar from zero, each cost as a red piece taken off what is
 * left, the result as a bar from zero (green profit, red loss). Income among the costs (negative costs) shows green.
 */
export function Waterfall({ steps, totalLabel, format, label }: { steps: WaterStep[]; totalLabel: string; format: (n: number) => string; label: string }) {
  let run = 0;
  const rows = steps.map((s) => {
    const from = run;
    run += s.value;
    return { ...s, from, to: run };
  });
  const total = run;
  const lo = Math.min(0, ...rows.map((r) => Math.min(r.from, r.to)));
  const hi = Math.max(1e-9, ...rows.map((r) => Math.max(r.from, r.to)));
  const pos = (v: number) => ((v - lo) / (hi - lo)) * 100;
  const bar = (a: number, b: number, cls: string) => (
    <span className={`dbars__bar ${cls}`} style={{ left: `${pos(Math.min(a, b))}%`, width: `${Math.max(0.6, pos(Math.max(a, b)) - pos(Math.min(a, b)))}%` }} />
  );
  return (
    <ul className="dbars waterfall" aria-label={label}>
      {rows.map((r, i) => (
        <li key={r.key} className="dbars__row">
          <span className="dbars__label">{r.label}</span>
          <span className="dbars__track">
            {lo < 0 && <span className="dbars__zero" style={{ left: `${pos(0)}%` }} />}
            {bar(r.from, r.to, i === 0 ? 'waterfall__bar--revenue' : r.value <= 0 ? 'dbars__bar--bad' : 'dbars__bar--good')}
          </span>
          <span className={`dbars__value mono ${i === 0 ? '' : r.value <= 0 ? 'muted' : 'text--normal'}`}>{i === 0 ? format(r.value) : `${r.value <= 0 ? '−' : '+'} ${format(Math.abs(r.value))}`}</span>
        </li>
      ))}
      <li className="dbars__row waterfall__total">
        <strong className="dbars__label">{totalLabel}</strong>
        <span className="dbars__track">
          {lo < 0 && <span className="dbars__zero" style={{ left: `${pos(0)}%` }} />}
          {bar(0, total, total >= 0 ? 'dbars__bar--good' : 'dbars__bar--bad')}
        </span>
        <strong className={`dbars__value mono ${total >= 0 ? 'text--normal' : 'text--warning'}`}>{format(total)}</strong>
      </li>
    </ul>
  );
}

/** A small bar 0–100 % (load factors): green from 75 %, amber from 55 %, red below; `plain` = no judgement (hours). */
export function ShareBar({ share, text, plain }: { share: number; text: string; plain?: boolean }) {
  const tone = plain ? 'hn__bar--plain' : share >= 0.75 ? 'hn__bar--ok' : share >= 0.55 ? 'hn__bar--caution' : 'hn__bar--short';
  return (
    <span className="sharebar">
      <span className="hn__track">
        <span className={`hn__bar ${tone}`} style={{ width: `${Math.min(100, share * 100)}%` }} />
      </span>
      <span className="mono small">{text}</span>
    </span>
  );
}
