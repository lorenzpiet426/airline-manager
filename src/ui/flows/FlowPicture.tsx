// A flow picture (2026-12-30): people on the left, where they go on the right, bands as wide as their number.
import { useId, useLayoutEffect, useRef, useState } from 'react';

export interface FlowNode {
  id: string;
  label: string;
  /** Where the label doesn't fit (phones). */
  short?: string;
  value: string;
  color: string;
  /** Can be tapped (shows only its own bands). */
  pick?: boolean;
}
export interface FlowBand {
  from: string;
  to: string;
  n: number;
  color: string;
  title: string;
}

const NODE = 10;
const SLOT = 34;
const GAP = 8;
/** Height of all bands together. */
const FLOW = 260;

export function FlowPicture({ left, right, bands, label, chosen, onChoose }: { left: FlowNode[]; right: FlowNode[]; bands: FlowBand[]; label: string; chosen?: string | null; onChoose?: (id: string | null) => void; }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setWidth(Math.max(280, el.clientWidth));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const total = Math.max(1, bands.reduce((n, b) => n + b.n, 0));
  const k = FLOW / total;
  const side = (nodes: FlowNode[], end: 'from' | 'to') => {
    const sum = new Map<string, number>();
    for (const b of bands) sum.set(b[end], (sum.get(b[end]) ?? 0) + b.n);
    let y = 0;
    const at = new Map<string, { y: number; h: number; mid: number }>();
    for (const node of nodes) {
      const h = Math.max(2, (sum.get(node.id) ?? 0) * k);
      const slot = Math.max(SLOT, h);
      const top = y + (slot - h) / 2;
      at.set(node.id, { y: top, h, mid: top + h / 2 });
      y += slot + GAP;
    }
    return { at, height: y - GAP };
  };
  const L = side(left, 'from');
  const R = side(right, 'to');
  const height = Math.max(L.height, R.height);
  const shift = { l: (height - L.height) / 2, r: (height - R.height) / 2 };
  const text = Math.min(170, width * (left.length > 1 ? 0.27 : 0.34));
  const x0 = left.length > 1 ? text : 0;
  const x1 = width - text - NODE;
  const usedL = new Map<string, number>();
  const usedR = new Map<string, number>();
  const rank = new Map(right.map((n, i) => [n.id, i]));
  const rankL = new Map(left.map((n, i) => [n.id, i]));
  const paths = [...bands]
    .filter((b) => L.at.has(b.from) && R.at.has(b.to) && b.n > 0)
    .sort((a, b) => rankL.get(a.from)! - rankL.get(b.from)! || rank.get(a.to)! - rank.get(b.to)!)
    .map((b) => {
      const h = b.n * k;
      const yl = shift.l + L.at.get(b.from)!.y + (usedL.get(b.from) ?? 0);
      const yr = shift.r + R.at.get(b.to)!.y + (usedR.get(b.to) ?? 0);
      usedL.set(b.from, (usedL.get(b.from) ?? 0) + h);
      usedR.set(b.to, (usedR.get(b.to) ?? 0) + h);
      const a = x0 + NODE;
      const m = (a + x1) / 2;
      return { ...b, thick: h > 5, d: `M${a},${yl}C${m},${yl} ${m},${yr} ${x1},${yr}V${yr + h}C${m},${yr + h} ${m},${yl + h} ${a},${yl + h}Z` };
    });
  const lit = (b: FlowBand) => !chosen || b.from === chosen || b.to === chosen;
  const node = (n: FlowNode, where: 'l' | 'r') => {
    const p = (where === 'l' ? L : R).at.get(n.id)!;
    const y = p.y + shift[where];
    const mid = p.mid + shift[where];
    const x = where === 'l' ? x0 : x1;
    const tx = where === 'l' ? x - 8 : x + NODE + 8;
    const tap = n.pick && onChoose ? () => onChoose(chosen === n.id ? null : n.id) : undefined;
    return (
      <g
        key={`${where}${n.id}`}
        className={`flowpic__node${tap ? ' flowpic__node--tap' : ''}${chosen === n.id ? ' flowpic__node--on' : ''}`}
        {...(tap ? { role: 'button', tabIndex: 0, 'aria-pressed': chosen === n.id, onClick: tap, onKeyDown: (e: React.KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), tap()) } : {})}
      >
        <title>{`${n.label}: ${n.value}`}</title>
        {tap && <rect x={where === 'l' ? 0 : x} y={Math.min(y, mid - SLOT / 2)} width={where === 'l' ? x + NODE : width - x} height={Math.max(p.h, SLOT)} fill="transparent" />}
        <rect x={x} y={y} width={NODE} height={p.h} rx={3} fill={n.color} className="flowpic__bar" />
        {!(where === 'l' && left.length === 1) && (
          <>
            <text x={tx} y={mid - 2} textAnchor={where === 'l' ? 'end' : 'start'} className="flowpic__label">
              {n.short && fit(n.label, text - 12) !== n.label ? fit(n.short, text - 12) : fit(n.label, text - 12)}
            </text>
            <text x={tx} y={mid + 12} textAnchor={where === 'l' ? 'end' : 'start'} className="flowpic__value">
              {n.value}
            </text>
          </>
        )}
      </g>
    );
  };
  return (
    <div ref={box} className="flowpic">
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="group" aria-label={label}>
        <defs>
          {[...new Set(paths.map((b) => b.color))].map((c, i) => (
            <linearGradient key={c} id={`${id}${i}`} gradientUnits="userSpaceOnUse" x1={x0} x2={x1} y1={0} y2={0}>
              <stop offset="0" stopColor={c} stopOpacity={0.22} />
              <stop offset="1" stopColor={c} stopOpacity={0.7} />
            </linearGradient>
          ))}
        </defs>
        {paths.map((b) => (
          <path key={`${b.from}>${b.to}`} d={b.d} fill={`url(#${id}${[...new Set(paths.map((x) => x.color))].indexOf(b.color)})`} className={`flowpic__band${b.thick ? ' flowpic__band--thick' : ''}${lit(b) ? '' : ' flowpic__band--dim'}`}>
            <title>{b.title}</title>
          </path>
        ))}
        {left.map((n) => node(n, 'l'))}
        {right.map((n) => node(n, 'r'))}
      </svg>
    </div>
  );
}

/** Cuts a name that would run out of its column (about 6.6 px a letter). */
const fit = (s: string, px: number) => {
  const max = Math.max(5, Math.floor(px / 6.6));
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
};
