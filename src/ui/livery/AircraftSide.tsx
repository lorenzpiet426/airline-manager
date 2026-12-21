import { useId, type PointerEventHandler, type ReactNode, type Ref } from 'react';
import { getAircraftType, isFreighter } from '../../data/aircraft';
import { dimsOf, MAX_HEIGHT_M, MAX_LENGTH_M, type Dims, type NoseStyle } from '../../data/aircraftDims';
import { FRAME } from '../../engine/livery';
import type { Livery, LiveryFont, PaintSlot } from '../../engine/state';
import { SYMBOLS } from './symbols';

// A side view of an aircraft in a livery. Since 2026-12-21 every type is drawn from its real measurements
// (src/data/aircraftDims.ts): length, height, fuselage, wing, engines, landing gear, doors and windows, nose and
// wingtip shapes. In the 1000 × 320 frame each type fills the width ("fill", so patterns and freehand drawings
// fit every aircraft), or all types are drawn to one scale ("true", a 747 is 2.6 times an ATR 72).

const GROUND = 302;
const WHITE = '#f5f7fa';
const DARK = '#2b2f36';
const WING = '#a9b2bc';
const METAL = '#8d96a1';
const TYRE = '#1c1f24';
const rad = (deg: number) => (deg * Math.PI) / 180;

const FONTS: Record<LiveryFont, { family: string; weight: number; style?: string; spacing?: string }> = {
  sans: { family: 'IBM Plex Sans, system-ui, sans-serif', weight: 600 },
  bold: { family: 'IBM Plex Sans, system-ui, sans-serif', weight: 700 },
  italic: { family: 'IBM Plex Sans, system-ui, sans-serif', weight: 700, style: 'italic' },
  serif: { family: 'Georgia, "Times New Roman", serif', weight: 700 },
  mono: { family: 'IBM Plex Mono, ui-monospace, monospace', weight: 600 },
  wide: { family: 'IBM Plex Sans, system-ui, sans-serif', weight: 500, spacing: '0.25em' },
};
export const fontStyle = (font: LiveryFont) => FONTS[font];

export const slotColor = (l: Livery, slot: PaintSlot): string =>
  slot === 'p' ? l.colors[0] : slot === 's' ? l.colors[1] : slot === 'a' ? l.colors[2] : slot === 'w' ? WHITE : DARK;

/** Nose shapes: tip height (share of the fuselage), where the upper and lower outline reach full size (fuselage
 *  heights from the tip) and how blunt the upper curve is. */
const NOSES: Record<NoseStyle, { tip: number; up: number; low: number; a: number; b: number }> = {
  airbus: { tip: 0.36, up: 1.45, low: 0.95, a: 0.4, b: 0.22 },
  boeing: { tip: 0.3, up: 1.5, low: 1.0, a: 0.26, b: 0.45 },
  b787: { tip: 0.4, up: 1.45, low: 1.0, a: 0.3, b: 0.42 },
  a350: { tip: 0.38, up: 1.4, low: 0.95, a: 0.34, b: 0.34 },
  b747: { tip: 0.33, up: 1.3, low: 1.0, a: 0.3, b: 0.4 },
  a380: { tip: 0.3, up: 1.05, low: 0.9, a: 0.48, b: 0.18 },
  regional: { tip: 0.32, up: 1.5, low: 1.0, a: 0.3, b: 0.42 },
  prop: { tip: 0.3, up: 1.55, low: 1.1, a: 0.24, b: 0.46 },
  concorde: { tip: 0.42, up: 4.2, low: 3.2, a: 0.06, b: 0.5 },
};

/** Cockpit windows, as points (share of the nose length, share of the fuselage height above the belly). */
const COCKPIT: Partial<Record<NoseStyle, [number, number][]>> = {
  airbus: [[0.3, 0.68], [0.47, 0.83], [0.78, 0.9], [0.74, 0.72]],
  boeing: [[0.32, 0.6], [0.5, 0.77], [0.74, 0.85], [0.71, 0.65]],
  b787: [[0.36, 0.64], [0.55, 0.81], [0.8, 0.9], [0.76, 0.71]],
  a350: [[0.25, 0.6], [0.45, 0.84], [0.8, 0.93], [0.83, 0.73], [0.48, 0.62]],
  a380: [[0.42, 0.55], [0.6, 0.66], [0.86, 0.7], [0.83, 0.57]],
  regional: [[0.33, 0.6], [0.5, 0.77], [0.74, 0.86], [0.71, 0.66]],
  prop: [[0.36, 0.6], [0.52, 0.76], [0.76, 0.86], [0.73, 0.66]],
  concorde: [[0.84, 0.84], [0.9, 0.95], [0.98, 0.98], [0.98, 0.86]],
};

/** All the geometry of one aircraft in the frame, from its measurements. */
export function geometry(d: Dims, freighter = false) {
  const k = Math.min(900 / d.L, 276 / d.H);
  const x0 = (FRAME.width - d.L * k) / 2;
  const X = (m: number) => x0 + m * k;
  const Y = (m: number) => GROUND - m * k;
  const P = (x: number, y: number) => `${X(x).toFixed(1)} ${Y(y).toFixed(1)}`;
  const { L, D, c } = d;
  const top = c + D;
  const nose = NOSES[d.nose];
  const up = nose.up * D;
  const low = nose.low * D;
  const prop = d.engines === 'prop' || d.engines === 'noseProp';
  const tailLen = (d.doubleDeck ? 2.0 : prop ? 3.0 : d.delta ? 3.6 : 2.55) * D;
  const sweepUp = (d.doubleDeck ? 2.6 : prop ? 3.6 : 3.3) * D;
  const endTop = c + (prop ? 0.82 : 0.78) * D;
  const endBot = c + (prop ? 0.66 : 0.6) * D;
  const hump = d.hump;
  const humpTop = hump ? top + hump.h : top;

  // ── Fuselage outline: nose, crown (747 hump), tail cone, belly with the wing fairing or ATR gear pods ──
  const tipY = c + nose.tip * D;
  let upper: string;
  if (hump) {
    const hx = 1.35 * D;
    upper =
      `C ${P(0, tipY + 0.45 * D)} ${P(0.3 * hx, humpTop)} ${P(hx, humpTop)} L ${P(hump.end - 0.9 * D, humpTop)} ` +
      `C ${P(hump.end - 0.35 * D, humpTop)} ${P(hump.end - 0.3 * D, top)} ${P(hump.end + 0.2 * D, top)}`;
  } else upper = `C ${P(0, c + (nose.tip + nose.a) * D)} ${P(nose.b * up, top)} ${P(up, top)}`;
  const xt = L - tailLen;
  const crown = `L ${P(xt, top)} C ${P(xt + 0.5 * tailLen, top)} ${P(L - 0.22 * tailLen, endTop + 0.06 * D)} ${P(L, endTop)} L ${P(L, endBot)}`;
  const xs = L - sweepUp;
  const tailBelly = `C ${P(L - 0.35 * sweepUp, endBot - 0.3 * D)} ${P(L - 0.7 * sweepUp, c)} ${P(xs, c)}`;
  let belly = '';
  if (d.gearIn === 'sponson') {
    const a = d.mainGear - 2.6;
    const b = d.mainGear + 2.2;
    const depth = c - 0.22 * D;
    belly = `L ${P(b + 0.8, c)} C ${P(b, c)} ${P(b, depth)} ${P(b - 0.8, depth)} L ${P(a + 0.6, depth)} C ${P(a, depth)} ${P(a - 0.4, c)} ${P(a - 1.4, c)} `;
  } else if (d.wing === 'low' && !d.delta) {
    const a = d.wingX - 0.8;
    const b = d.wingX + 0.95 * d.chord + 0.8;
    const depth = c - 0.07 * D;
    belly = `L ${P(b, c)} C ${P(b - 1.2, c)} ${P(b - 1.6, depth)} ${P(b - 2.6, depth)} L ${P(a + 2.2, depth)} C ${P(a + 1.2, depth)} ${P(a + 0.8, c)} ${P(a, c)} `;
  }
  const fuselage =
    `M ${P(0, tipY)} ${upper} ${crown} ${tailBelly} ${belly}L ${P(low, c)} ` +
    `C ${P(0.35 * low, c)} ${P(0, tipY - 0.3 * D)} ${P(0, tipY)} Z`;

  // ── Fin and stabiliser ──
  const finH = d.H - (d.tailEngine ? top + 0.8 * d.E : top) - (d.tTail ? 0.35 : 0);
  const finSweep = d.fin?.sweep ?? (prop ? 32 : d.tTail ? 40 : 38);
  const rootChord = Math.min(d.fin?.chord ?? (prop ? 1.0 : 0.85) * finH, 0.3 * L);
  const rootTE = L - (d.tTail ? 0.7 : 0.35);
  const rootLE = rootTE - rootChord;
  // A centre engine in the tail (DC-10, MD-11, TriStar) carries the fin on top of it.
  const rootY = d.tailEngine ? top + 0.8 * d.E : top - 0.12 * D;
  const finTipLE = rootLE + finH * Math.tan(rad(finSweep));
  const finTipChord = Math.min(rootChord * (d.tTail ? 0.75 : 0.36), L + 0.8 - finTipLE);
  const finTop = d.H - (d.tTail ? 0.35 : 0);
  const dorsal = d.dorsal ? `M ${P(rootLE - 0.5 * rootChord, rootY + 0.08 * D)} L ${P(rootLE + 0.28 * finH * Math.tan(rad(finSweep)), top + 0.28 * finH)} ` : `M ${P(rootLE, rootY)} `;
  const tail = `${dorsal}L ${P(finTipLE, finTop)} L ${P(finTipLE + finTipChord, finTop)} L ${P(rootTE, rootY)} Z`;
  const rudder = `M ${P(rootTE - 0.3 * rootChord, rootY + 0.15 * D)} L ${P(finTipLE + 0.72 * finTipChord, finTop - 0.15)}`;
  let stab = '';
  if (d.delta) stab = '';
  else if (d.tTail) {
    const span = 0.13 * L;
    const a = finTipLE - 0.4;
    const b = finTipLE + finTipChord + span * 0.45;
    stab = `M ${P(a, finTop - 0.05)} L ${P(b, finTop + 0.12)} L ${P(b + 0.4, finTop - 0.12)} L ${P(a + 0.6, finTop - 0.38)} Z`;
  } else {
    const chord = 0.095 * L;
    const te = 0.93 * L;
    const le = te - chord;
    const y = c + 0.6 * D;
    const semi = 0.165 * L;
    const tipLE = le + semi * Math.tan(rad(32));
    const tipY = y + semi * 0.1;
    stab = `M ${P(le, y)} L ${P(tipLE, tipY)} L ${P(tipLE + 0.35 * chord, tipY + 0.03 * D)} L ${P(te, y + 0.05 * D)} L ${P(le + 0.2 * chord, y + 0.08 * D)} Z`;
  }
  const tailBox = { x: X(rootLE), y: Y(finTop), w: X(Math.max(rootTE, finTipLE + finTipChord)) - X(rootLE), hgt: Y(rootY) - Y(finTop) };
  // The logo sits halfway up the fin, between its leading and trailing edges at that height.
  const logoM = rootY + (finTop - rootY) * 0.5;
  const t = (logoM - rootY) / (finTop - rootY);
  const lead = rootLE + t * (finTipLE - rootLE);
  const trail = rootTE + t * (finTipLE + finTipChord - rootTE);
  const logo = { x: X((lead + trail) / 2), y: Y(logoM), size: Math.min(95, (trail - lead) * k * 0.62, (finTop - rootY) * k * 0.5) };

  // ── Doors, windows, cockpit ──
  const deck = d.doubleDeck;
  const floor = c + (deck ? 0.16 : prop ? 0.17 : 0.36) * D;
  const doorH = prop ? 1.6 : d.doors >= 4 || deck ? 1.93 : 1.85;
  const doorW = d.doors >= 4 || deck ? 1.07 : 0.81;
  const first = 0.9 * D + (prop ? 1.5 : 2.0);
  const last = L - 0.65 * tailLen;
  const doorsAt: number[] = [];
  const n = freighter ? 1 : d.doors;
  for (let i = 0; i < n; i++) doorsAt.push(n === 1 ? first : first + ((last - first) * i) / (n - 1));
  const doors = doorsAt.map((x) => ({ x: X(x - doorW / 2), y: Y(floor + doorH), w: doorW * k, h: doorH * k }));
  const upperDoors = deck && !freighter ? [0.2, 0.5, 0.78].map((f) => ({ x: X(first + 2 + f * (last - first - 4)), y: Y(c + 0.55 * D + doorH), w: doorW * k, h: doorH * k })) : [];
  const exits =
    freighter || !d.overwing
      ? []
      : Array.from({ length: d.overwing }, (_, i) => ({ x: X(d.wingX + 0.12 * d.chord + i * 0.95), y: Y(floor + 1.35), w: 0.5 * k, h: 0.95 * k }));
  const cargoDoor = freighter
    ? d.doors >= 4 || deck || hump
      ? { x: X(0.7 * L), y: Y(floor + 3.05), w: 3.4 * k, h: 3.05 * k }
      : { x: X(first + 1.6), y: Y(floor + 2.1), w: 3.4 * k, h: 2.1 * k }
    : null;
  const windowRows: { y: number; from: number; to: number }[] = [];
  if (!freighter) {
    if (deck) {
      windowRows.push({ y: c + 0.33 * D, from: first, to: last }, { y: c + 0.7 * D, from: first + 1, to: last - 1.5 });
    } else windowRows.push({ y: floor + 1.05, from: first, to: last });
    if (hump) windowRows.push({ y: top + 0.35 * hump.h, from: 1.35 * D + 0.6, to: hump.end - 1.0 * D });
  }
  const blocked: [number, number][] = [...doorsAt.map((x): [number, number] => [x - doorW / 2 - 0.45, x + doorW / 2 + 0.45]), ...exits.map((_, i): [number, number] => [d.wingX + 0.12 * d.chord + i * 0.95 - 0.3, d.wingX + 0.12 * d.chord + i * 0.95 + 0.8])];
  const windows: { x: number; y: number; w: number; h: number }[] = [];
  for (const row of windowRows) {
    for (let x = row.from + 0.4; x < row.to - 0.4; x += d.win.pitch) {
      if (blocked.some(([a, b]) => x + d.win.w > a && x < b)) continue;
      windows.push({ x: X(x), y: Y(row.y + d.win.h / 2), w: d.win.w * k, h: d.win.h * k });
    }
  }
  const pts: [number, number][] = d.nose === 'b747' && hump
    ? ([[3.9, humpTop - 1.25], [5.0, humpTop - 0.62], [6.6, humpTop - 0.45], [6.6, humpTop - 1.15]] as [number, number][])
    : (COCKPIT[d.nose] ?? COCKPIT.boeing!).map(([fx, fy]): [number, number] => [fx * up, c + fy * D]);
  const cockpit = `M ${pts.map(([x, y]) => P(x, y)).join(' L ')} Z`;

  return {
    k, X, Y, P, d, top, prop, tailLen,
    n: X(0), e: X(L), h: D * k, cy: Y(c + 0.5 * D), topPx: Y(top), bot: Y(c), hump: hump ? hump.h * k : 0,
    fx: (f: number) => X(f * L),
    fuselage, tail, rudder, stab, tailBox, rootLE, rootTE, logo, tipY: Y(finTop), rootY: Y(rootY),
    doors, upperDoors, exits, cargoDoor, windows, cockpit, first, titleY: Y(deck ? c + 0.88 * D : c + 0.82 * D),
  };
}

type Geo = ReturnType<typeof geometry>;

// ── Parts drawn in front of the fuselage ──

/** The near wing, seen from the side: a thin band rising outwards (dihedral) and back (sweep), with its tip device. */
function Wing({ g }: { g: Geo }) {
  const { d, P } = g;
  const semi = d.span / 2 - d.D / 2;
  const tc = d.chord * d.taper * (d.tip === 'raked' ? 0.6 : 1);
  if (d.delta) {
    const y = d.c + 0.15 * d.D;
    return (
      <path
        d={`M ${P(d.wingX, y + 0.5)} C ${P(d.wingX + 8, y + 0.1)} ${P(d.wingX + 20, y - 0.1)} ${P(d.wingX + d.chord, y - 0.2)} L ${P(d.wingX + d.chord + 1.2, y + 0.25)} L ${P(d.wingX + 6, y + 0.8)} Z`}
        fill={WING} stroke={DARK} strokeOpacity={0.35} strokeWidth={1.5}
      />
    );
  }
  const high = d.wing === 'high';
  const yw = high ? g.top + 0.03 : d.c + 0.2 * d.D;
  const tipX = d.wingX + semi * Math.tan(rad(d.sweep)) + (d.tip === 'raked' ? 0.8 : 0);
  const tipY = yw + semi * Math.tan(rad(d.dih));
  const thick = high ? 0.35 : Math.min(0.6, 0.09 * d.chord);
  const band = `M ${P(d.wingX, yw)} L ${P(tipX, tipY)} L ${P(tipX + tc, tipY + 0.06)} L ${P(d.wingX + d.chord, yw + 0.12)} L ${P(d.wingX + 0.3 * d.chord, yw + thick)} Z`;
  // Flap-track fairings under the trailing edge of swept jet wings.
  const fairings =
    high || d.engines === 'prop'
      ? []
      : [0.25, 0.5, 0.72].map((f) => {
          const x = d.wingX + d.chord + f * (tipX + tc - d.wingX - d.chord) - 0.4;
          const y = yw + f * (tipY - yw) - 0.05;
          const len = 0.22 * d.chord * (1 - 0.6 * f);
          return `M ${P(x - len * 0.6, y + 0.08)} Q ${P(x, y - 0.32)} ${P(x + len * 0.6, y + 0.02)} Z`;
        });
  return (
    <g>
      <path d={band} fill={WING} stroke={DARK} strokeOpacity={0.35} strokeWidth={1.5} strokeLinejoin="round" />
      {fairings.map((f, i) => <path key={i} d={f} fill={WING} stroke={DARK} strokeOpacity={0.3} strokeWidth={1.2} />)}
      <WingTip g={g} x={tipX} y={tipY} tc={tc} />
    </g>
  );
}

function WingTip({ g, x, y, tc }: { g: Geo; x: number; y: number; tc: number }) {
  const { d, P } = g;
  const s = d.span;
  const style = { fill: WING, stroke: DARK, strokeOpacity: 0.35, strokeWidth: 1.5, strokeLinejoin: 'round' as const };
  const blade = (h: number, lean: number, tipChord: number) =>
    `M ${P(x + 0.05 * tc, y + 0.08)} C ${P(x + 0.55 * tc, y + 0.15)} ${P(x + tc + lean * 0.4 * h, y + 0.35 * h)} ${P(x + tc + lean * h, y + h)} ` +
    `L ${P(x + tc + lean * h + tipChord, y + h)} C ${P(x + tc + lean * 0.7 * h + tipChord * 0.6, y + 0.4 * h)} ${P(x + tc + 0.25, y + 0.12)} ${P(x + tc, y + 0.04)} Z`;
  switch (d.tip) {
    case 'sharklet':
      return <path d={blade(0.065 * s, 0.42, 0.18 * tc + 0.25)} {...style} />;
    case 'blended':
      return <path d={blade(0.07 * s, 0.55, 0.12 * tc + 0.25)} {...style} />;
    case 'a350':
      return <path d={blade(0.055 * s, 0.6, 0.15 * tc + 0.3)} {...style} />;
    case 'scimitar': {
      const h2 = 0.03 * s;
      return (
        <g>
          <path d={blade(0.08 * s, 0.5, 0.12 * tc + 0.25)} {...style} />
          <path d={`M ${P(x + 0.45 * tc, y)} L ${P(x + tc + 0.4 * h2, y - h2)} L ${P(x + tc + 0.4 * h2 + 0.3, y - h2)} L ${P(x + tc, y)} Z`} {...style} />
        </g>
      );
    }
    case 'winglet': {
      const h = (d.hump ? 0.028 : 0.045) * s;
      return <path d={`M ${P(x + 0.1 * tc, y)} L ${P(x + 0.45 * tc + 0.4 * h, y + h)} L ${P(x + 0.45 * tc + 0.4 * h + 0.4 * tc, y + h)} L ${P(x + tc, y)} Z`} {...style} />;
    }
    case 'fence': {
      const h = (d.doubleDeck ? 0.044 : 0.03) * s;
      return (
        <path
          d={`M ${P(x + 0.15 * tc, y)} L ${P(x + 0.5 * tc + 0.3 * h, y + 0.55 * h)} L ${P(x + 0.9 * tc + 0.25 * h, y + 0.55 * h)} L ${P(x + tc, y)} L ${P(x + 0.9 * tc + 0.15 * h, y - 0.45 * h)} L ${P(x + 0.45 * tc + 0.2 * h, y - 0.45 * h)} Z`}
          {...style}
        />
      );
    }
    default:
      return null;
  }
}

/** A jet engine nacelle: fan cowl, nozzle, core and inlet lip. */
function Nacelle({ g, x0, yb, color, pylonTo }: { g: Geo; x0: number; yb: number; color: string; pylonTo?: number }) {
  const { d, P } = g;
  const E = d.E;
  const len = d.engLen;
  const yt = yb + E;
  const cy = yb + E / 2;
  const cowl =
    `M ${P(x0 + 0.06 * E, yb + 0.1 * E)} Q ${P(x0 - 0.03 * E, cy)} ${P(x0 + 0.06 * E, yt - 0.1 * E)} ` +
    `Q ${P(x0 + 0.12 * E, yt)} ${P(x0 + 0.32 * E, yt)} L ${P(x0 + 0.62 * len, yt)} Q ${P(x0 + 0.8 * len, yt - 0.02 * E)} ${P(x0 + 0.86 * len, yt - 0.15 * E)} ` +
    `L ${P(x0 + 0.86 * len, yb + 0.15 * E)} Q ${P(x0 + 0.8 * len, yb + 0.02 * E)} ${P(x0 + 0.62 * len, yb)} L ${P(x0 + 0.32 * E, yb)} ` +
    `Q ${P(x0 + 0.12 * E, yb)} ${P(x0 + 0.06 * E, yb + 0.1 * E)} Z`;
  const core = `M ${P(x0 + 0.86 * len, cy + 0.24 * E)} L ${P(x0 + len, cy + 0.07 * E)} L ${P(x0 + len, cy - 0.07 * E)} L ${P(x0 + 0.86 * len, cy - 0.24 * E)} Z`;
  const teeth: string[] = [];
  if (d.chevron) {
    for (let i = 0; i < 5; i++) {
      const y1 = yt - 0.15 * E - (i * 0.7 * E) / 5;
      const y2 = y1 - (0.7 * E) / 5;
      teeth.push(`M ${P(x0 + 0.86 * len, y1)} L ${P(x0 + 0.86 * len + 0.25, (y1 + y2) / 2)} L ${P(x0 + 0.86 * len, y2)}`);
    }
  }
  return (
    <g>
      {pylonTo !== undefined && (
        <path
          d={`M ${P(x0 + 0.35 * len, yt - 0.05)} L ${P(x0 + 0.55 * len, pylonTo + 0.15)} L ${P(x0 + len + 0.8, pylonTo)} L ${P(x0 + 0.86 * len, yt - 0.3 * E)} Z`}
          fill={WING} stroke={DARK} strokeOpacity={0.3} strokeWidth={1.2}
        />
      )}
      <path d={core} fill={METAL} stroke={DARK} strokeOpacity={0.4} strokeWidth={1.2} />
      <path d={cowl} fill={color} stroke={DARK} strokeOpacity={0.4} strokeWidth={1.5} />
      {teeth.length > 0 && <path d={teeth.join(' ')} fill="none" stroke={DARK} strokeOpacity={0.5} strokeWidth={1.2} />}
      <ellipse cx={g.X(x0 + 0.05 * E)} cy={g.Y(cy)} rx={Math.max(1.5, 0.05 * E * g.k)} ry={0.4 * E * g.k} fill={DARK} opacity={0.6} />
    </g>
  );
}

/** A turboprop nacelle with its propeller; Dash 8 nacelles hold the main gear. */
function PropNacelle({ g, x0, cy, color }: { g: Geo; x0: number; cy: number; color: string }) {
  const { d, P, X, Y, k } = g;
  const E = d.E;
  const end = x0 + d.engLen;
  const body =
    `M ${P(x0 + 0.1, cy)} C ${P(x0 + 0.1, cy + 0.45 * E)} ${P(x0 + 0.6, cy + 0.5 * E)} ${P(x0 + 1.4, cy + 0.5 * E)} ` +
    `L ${P(end - 1.2, cy + 0.45 * E)} C ${P(end - 0.5, cy + 0.4 * E)} ${P(end, cy + 0.15 * E)} ${P(end, cy)} ` +
    `C ${P(end - 0.4, cy - 0.35 * E)} ${P(end - 1.4, cy - 0.5 * E)} ${P(end - 2.2, cy - 0.5 * E)} L ${P(x0 + 1.4, cy - 0.5 * E)} ` +
    `C ${P(x0 + 0.6, cy - 0.5 * E)} ${P(x0 + 0.1, cy - 0.45 * E)} ${P(x0 + 0.1, cy)} Z`;
  const r = (d.prop ?? 2.6) / 2;
  return (
    <g>
      <path d={body} fill={color} stroke={DARK} strokeOpacity={0.4} strokeWidth={1.5} />
      <path d={`M ${P(x0 + 0.15, cy + 0.22 * E)} Q ${P(x0 - 0.55, cy)} ${P(x0 + 0.15, cy - 0.22 * E)} Z`} fill={METAL} stroke={DARK} strokeOpacity={0.4} strokeWidth={1.2} />
      <ellipse cx={X(x0 - 0.05)} cy={Y(cy)} rx={Math.max(3, 0.22 * k)} ry={r * k} fill={DARK} opacity={0.14} />
      <rect x={X(x0 - 0.1)} y={Y(cy + r)} width={Math.max(2, 0.12 * k)} height={2 * r * k} rx={1} fill={DARK} opacity={0.45} />
    </g>
  );
}

function Engines({ g, color }: { g: Geo; color: string }) {
  const { d } = g;
  if (d.engines === 'noseProp') {
    const cy = d.c + 0.45 * d.D;
    const r = (d.prop ?? 2.6) / 2;
    return (
      <g>
        <ellipse cx={g.X(-0.15)} cy={g.Y(cy)} rx={Math.max(3, 0.18 * g.k)} ry={r * g.k} fill={DARK} opacity={0.14} />
        <rect x={g.X(-0.2)} y={g.Y(cy + r)} width={Math.max(2, 0.12 * g.k)} height={2 * r * g.k} rx={1} fill={DARK} opacity={0.45} />
      </g>
    );
  }
  if (d.engines === 'prop') return <g>{d.eng.map((e) => <PropNacelle key={e.x} g={g} x0={e.x} cy={e.y} color={color} />)}</g>;
  if (d.engines === 'rear') return <g>{d.eng.map((e) => <Nacelle key={e.x} g={g} x0={e.x} yb={e.y - d.E / 2} color={color} />)}</g>;
  const semi = d.span / 2 - d.D / 2;
  const high = d.wing === 'high';
  const yw = high ? g.top + 0.03 : d.c + 0.2 * d.D;
  return (
    <g>
      {d.eng.map((e) => (
        <Nacelle key={e.x} g={g} x0={e.x} yb={e.y} color={color} pylonTo={high ? yw : Math.max(e.y + d.E * 0.75, yw + e.st * semi * Math.tan(rad(d.dih)) + 0.15)} />
      ))}
    </g>
  );
}

/** The third engine at the fin of the DC-10, MD-11 and TriStar. */
function TailEngine({ g, color }: { g: Geo; color: string }) {
  const { d } = g;
  if (!d.tailEngine) return null;
  // The DC-10 and MD-11 carry it straight through the fin; the TriStar's sits at the very end (S-duct).
  const x0 = g.d.L - d.engLen - 0.3 < g.rootLE - 0.6 ? g.rootLE - 0.6 : g.d.L - d.engLen - 0.3;
  return <Nacelle g={g} x0={x0} yb={g.top - 0.15 * d.E} color={color} />;
}

function Gear({ g }: { g: Geo }) {
  const { d, X, Y, k } = g;
  const wheel = (x: number, r: number, key: string) => (
    <g key={key}>
      <circle cx={X(x)} cy={Y(r)} r={r * k} fill={TYRE} />
      <circle cx={X(x)} cy={Y(r)} r={0.45 * r * k} fill={METAL} />
    </g>
  );
  const strut = (x: number, from: number, to: number, w: number, key: string) => (
    <rect key={key} x={X(x) - (w * k) / 2} y={Y(to)} width={w * k} height={(to - from) * k} fill={METAL} stroke={DARK} strokeOpacity={0.4} strokeWidth={1} />
  );
  const parts: ReactNode[] = [];
  const nr = 0.37 * d.wheel;
  parts.push(strut(d.noseGear, nr, d.c + 0.1, Math.max(0.16, 0.18 * d.wheel), 'ns'), wheel(d.noseGear, nr, 'nw'));
  const r = d.wheel / 2;
  const yw = d.wing === 'high' ? (d.gearIn === 'nacelle' ? d.eng[0]!.y - d.E / 2 : d.c - 0.1) : d.c + 0.2 * d.D;
  const mains = [d.mainGear, ...(d.bodyGear !== undefined ? [d.bodyGear] : [])];
  mains.forEach((x, i) => {
    parts.push(strut(x, r, i === 0 ? yw : d.c, Math.max(0.22, 0.28 * d.wheel), `ms${i}`));
    const n = d.bogie;
    if (n > 1) parts.push(<rect key={`mb${i}`} x={X(x - ((n - 1) / 2) * 1.4 * d.wheel)} y={Y(r) - 2} width={(n - 1) * 1.4 * d.wheel * k} height={4} fill={METAL} />);
    for (let j = 0; j < n; j++) parts.push(wheel(x + (j - (n - 1) / 2) * 1.4 * d.wheel, r, `mw${i}${j}`));
  });
  return <g>{parts}</g>;
}

/** The fuselage pattern, drawn inside the fuselage outline. Positions along the aircraft are shares of its length. */
function FuselagePaint({ l, g }: { l: Livery; g: Geo }) {
  const c = slotColor(l, l.fuselageColor);
  const { h, topPx: top, bot, cy, fx } = g;
  switch (l.fuselage) {
    case 'plain':
      return null;
    case 'cheatline':
      return (
        <g>
          <rect x={0} y={cy - 0.17 * h} width={1000} height={0.19 * h} fill={c} />
          <rect x={0} y={cy + 0.04 * h} width={1000} height={0.04 * h} fill={l.colors[2]} />
        </g>
      );
    case 'belly':
      return <path d={`M 0 ${cy + 0.14 * h} L ${fx(0.673)} ${cy + 0.14 * h} C ${fx(0.807)} ${cy + 0.14 * h} ${fx(0.919)} ${top + 0.3 * h} ${fx(1.031)} ${top + 0.1 * h} L 1000 ${bot + 40} L 0 ${bot + 40} Z`} fill={c} />;
    case 'twoTone':
      return <rect x={0} y={0} width={1000} height={cy - 0.04 * h} fill={c} />;
    case 'sweep':
      return <path d={`M ${fx(0.359)} ${bot + 30} C ${fx(0.628)} ${bot} ${fx(0.74)} ${cy} ${fx(0.807)} ${top - 60} L 1000 ${top - 60} L 1000 ${bot + 40} Z`} fill={c} />;
    case 'nose':
      return <path d={`M 0 0 L ${g.n + 2.6 * h} 0 L ${g.n + 1.5 * h} 330 L 0 330 Z`} fill={c} />;
    case 'stripes':
      return (
        <g fill="none" strokeWidth={0.06 * h}>
          {[l.colors[0], l.colors[1], l.colors[2]].map((color, i) => {
            const y = cy + 0.2 * h + i * 0.1 * h;
            return <path key={i} d={`M 0 ${y} L ${fx(0.628)} ${y} C ${fx(0.785)} ${y} ${fx(0.874)} ${top + 0.1 * h + i * 0.1 * h} ${fx(1.009)} ${top - 0.3 * h + i * 0.1 * h}`} stroke={color} />;
          })}
        </g>
      );
    case 'full':
      return <rect x={0} y={0} width={1000} height={330} fill={c} />;
  }
}

/** The tail pattern, drawn inside the tail outline. */
function TailPaint({ l, g, gradientId }: { l: Livery; g: Geo; gradientId: string }) {
  const [p, s, a] = l.colors;
  const { x, y, w, hgt } = g.tailBox;
  const bottom = y + hgt;
  const X0 = x - 30;
  const W = w + 60;
  switch (l.tail) {
    case 'solid':
      return <rect x={X0} y={y - 10} width={W} height={hgt + 20} fill={p} />;
    case 'split':
      return (
        <g>
          <rect x={X0} y={y - 10} width={W} height={hgt + 20} fill={p} />
          <path d={`M ${x} ${bottom + 10} L ${x + w} ${bottom + 10} L ${x + w} ${y + hgt * 0.15} Z`} fill={s} />
        </g>
      );
    case 'stripes':
      return (
        <g>
          {[p, s, a].map((color, i) => (
            <rect key={i} x={X0} y={y - 10 + ((hgt + 20) * i) / 3} width={W} height={(hgt + 20) / 3 + 1} fill={color} />
          ))}
        </g>
      );
    case 'chevron':
      return (
        <g>
          <rect x={X0} y={y - 10} width={W} height={hgt + 20} fill={p} />
          <path d={`M ${x + 10} ${bottom + 10} L ${x + w * 0.62} ${y + hgt * 0.25} L ${x + w + 60} ${bottom + 10}`} fill="none" stroke={s} strokeWidth={hgt * 0.16} />
        </g>
      );
    case 'band':
      return (
        <g>
          <rect x={X0} y={y - 10} width={W} height={hgt + 20} fill={p} />
          <rect x={x + w * 0.66} y={y - 10} width={w * 0.14} height={hgt + 20} fill={s} />
        </g>
      );
    case 'sweep':
      return (
        <g>
          <rect x={X0} y={y - 10} width={W} height={hgt + 20} fill={p} />
          <path d={`M ${x} ${bottom + 10} C ${x + w * 0.45} ${bottom} ${x + w * 0.75} ${y + hgt * 0.5} ${x + w * 0.9} ${y - 10} L ${x + w + 10} ${y - 10} L ${x + w + 10} ${bottom + 10} Z`} fill={s} />
        </g>
      );
    case 'disc':
      return (
        <g>
          <rect x={X0} y={y - 10} width={W} height={hgt + 20} fill={WHITE} />
          <circle cx={g.logo.x} cy={g.logo.y} r={g.logo.size * 0.62} fill={p} />
        </g>
      );
    case 'gradient':
      return (
        <g>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={p} />
              <stop offset="1" stopColor={s} />
            </linearGradient>
          </defs>
          <rect x={X0} y={y - 10} width={W} height={hgt + 20} fill={`url(#${gradientId})`} />
        </g>
      );
  }
}

function Logo({ l, g }: { l: Livery; g: Geo }) {
  const { x, y, size } = g.logo;
  const logo = l.logo;
  if (logo.kind === 'symbol') {
    const sym = SYMBOLS[logo.symbol];
    if (!sym) return null;
    const color = slotColor(l, logo.color);
    return (
      <g transform={`translate(${x - size / 2} ${y - size / 2}) scale(${size / 100})`}>
        <path d={sym.d} fill={sym.stroke ? 'none' : color} stroke={sym.stroke ? color : 'none'} strokeWidth={sym.stroke ? 7 : 0} strokeLinecap="round" />
      </g>
    );
  }
  if (logo.kind === 'letters' && logo.text) {
    const f = FONTS[logo.font];
    const fontSize = (size * 1.05) / Math.max(1.4, logo.text.length * 0.62);
    return (
      <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontFamily={f.family} fontWeight={f.weight} fontStyle={f.style} letterSpacing={f.spacing} fontSize={fontSize} fill={slotColor(l, logo.color)}>
        {logo.text}
      </text>
    );
  }
  if (logo.kind === 'image') {
    return <image href={logo.image} x={x - size / 2} y={y - size / 2} width={size} height={size} preserveAspectRatio="xMidYMid meet" />;
  }
  return null;
}

function Titles({ l, g }: { l: Livery; g: Geo }) {
  const t = l.titles;
  if (!t || !t.text) return null;
  const f = FONTS[t.font];
  const size = Math.min(g.h * { s: 0.17, m: 0.23, l: 0.3 }[t.size], 34);
  const x = t.position === 'front' ? g.X(g.first + 1.0 + (g.d.hump ? g.d.hump.end - g.first : 0)) : g.fx(0.48);
  return (
    <text x={x} y={g.titleY} textAnchor={t.position === 'front' ? 'start' : 'middle'} dominantBaseline="central" fontFamily={f.family} fontWeight={f.weight} fontStyle={f.style} letterSpacing={f.spacing} fontSize={size} fill={slotColor(l, t.color)}>
      {t.text}
    </text>
  );
}

/** Doors, windows and the cockpit, drawn over the paint. */
function Openings({ g }: { g: Geo }) {
  const rx = (w: number) => Math.min(w / 2, 0.25 * g.k);
  return (
    <g>
      <g fill={DARK} opacity={0.72}>
        {g.windows.map((w, i) => <rect key={i} x={w.x} y={w.y} width={w.w} height={w.h} rx={w.w / 2} />)}
      </g>
      <g fill="none" stroke={DARK} strokeOpacity={0.4} strokeWidth={1.2}>
        {[...g.doors, ...g.upperDoors].map((d, i) => <rect key={i} x={d.x} y={d.y} width={d.w} height={d.h} rx={rx(d.w)} />)}
        {g.exits.map((d, i) => <rect key={`e${i}`} x={d.x} y={d.y} width={d.w} height={d.h} rx={rx(d.w) / 2} />)}
        {g.cargoDoor && <rect x={g.cargoDoor.x} y={g.cargoDoor.y} width={g.cargoDoor.w} height={g.cargoDoor.h} rx={3} />}
      </g>
      <path d={g.cockpit} fill={DARK} opacity={0.85} stroke={DARK} strokeLinejoin="round" strokeWidth={1} />
    </g>
  );
}

const BASE = { w: WHITE, grey: '#c8ced6', p: '' } as const;

const ONE_SCALE = Math.min(900 / MAX_LENGTH_M, 276 / MAX_HEIGHT_M);

/** Another type's fuselage and fin as a dashed outline, drawn to one scale. */
function outline(typeId: string) {
  const g = geometry(dimsOf(getAircraftType(typeId)));
  const r = ONE_SCALE / g.k;
  return (
    <g transform={`translate(${FRAME.width / 2} ${GROUND}) scale(${r}) translate(${-FRAME.width / 2} ${-GROUND})`} fill="none" stroke={DARK} strokeOpacity={0.6} strokeDasharray={`${6 / r} ${5 / r}`} strokeWidth={1.6 / r}>
      <path d={g.fuselage} />
      <path d={g.tail} />
    </g>
  );
}

export interface AircraftSideProps {
  livery: Livery;
  typeId: string;
  /** Show only the tail (for small fins in lists). */
  crop?: 'tail';
  /** "fill": each type fills the frame (default); "true": all types to one scale. */
  scale?: 'fill' | 'true';
  /** To scale only: the dashed outline of another type for comparison. */
  reference?: string;
  className?: string;
  title?: string;
  svgRef?: Ref<SVGSVGElement>;
  onPointerDown?: PointerEventHandler<SVGSVGElement>;
  onPointerMove?: PointerEventHandler<SVGSVGElement>;
  onPointerUp?: PointerEventHandler<SVGSVGElement>;
}

export function AircraftSide({ livery: l, typeId, crop, scale = 'fill', reference, className, title, svgRef, ...pointer }: AircraftSideProps) {
  const id = useId().replace(/:/g, '');
  const type = getAircraftType(typeId);
  const d = dimsOf(type);
  const g = geometry(d, isFreighter(type));
  const engines = slotColor(l, l.engines);
  const base = l.base === 'p' ? l.colors[0] : l.base === 'metal' ? `url(#${id}m)` : BASE[l.base];
  const tb = g.tailBox;
  const cropW = Math.max(tb.w + 50, tb.hgt + 40);
  const viewBox = crop === 'tail' ? `${tb.x + tb.w / 2 - cropW / 2} ${g.tipY - 16} ${cropW} ${tb.hgt + 30}` : `0 0 ${FRAME.width} ${FRAME.height}`;
  // To one scale: the whole drawing shrinks around the middle of the ground line.
  const r = scale === 'true' ? ONE_SCALE / g.k : 1;
  const transform = r !== 1 ? `translate(${FRAME.width / 2} ${GROUND}) scale(${r}) translate(${-FRAME.width / 2} ${-GROUND})` : undefined;
  const full = crop !== 'tail';
  const ref = scale === 'true' && reference && reference !== typeId && full ? outline(reference) : null;
  return (
    <svg ref={svgRef} viewBox={viewBox} className={className} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true} {...pointer}>
      <defs>
        <clipPath id={`${id}f`}>
          <path d={g.fuselage} />
        </clipPath>
        <clipPath id={`${id}t`}>
          <path d={g.tail} />
        </clipPath>
        <clipPath id={`${id}a`}>
          <path d={g.fuselage} />
          <path d={g.tail} />
        </clipPath>
        <linearGradient id={`${id}m`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e4e8ec" />
          <stop offset="0.5" stopColor="#b9c1ca" />
          <stop offset="1" stopColor="#8d96a1" />
        </linearGradient>
      </defs>
      <g transform={transform}>
        {full && <ellipse cx={(g.n + g.e) / 2} cy={GROUND + 2} rx={(g.e - g.n) * 0.46} ry={5} fill="#000" opacity={0.16} />}
        {g.stab && d.tTail && <path d={g.stab} fill={slotColor(l, l.tail === 'disc' ? 'w' : 'p')} stroke={DARK} strokeOpacity={0.35} strokeWidth={1.5} />}
        <path d={g.tail} fill={l.colors[0]} />
        <g clipPath={`url(#${id}t)`}>
          <TailPaint l={l} g={g} gradientId={`${id}g`} />
          <Logo l={l} g={g} />
        </g>
        <path d={g.rudder} fill="none" stroke={DARK} strokeOpacity={0.18} strokeWidth={1.2} />
        {full && d.wing === 'high' && <Wing g={g} />}
        <path d={g.fuselage} fill={base} />
        <g clipPath={`url(#${id}f)`}>
          <FuselagePaint l={l} g={g} />
          <Openings g={g} />
          <Titles l={l} g={g} />
        </g>
        <g clipPath={`url(#${id}a)`}>
          {l.drawing.map((stroke, i) => (
            <polyline key={i} points={stroke.points.join(' ')} fill="none" stroke={stroke.color} strokeWidth={stroke.width} strokeLinecap="round" strokeLinejoin="round" />
          ))}
        </g>
        <path d={g.fuselage} fill="none" stroke={DARK} strokeOpacity={0.4} strokeWidth={2} />
        <path d={g.tail} fill="none" stroke={DARK} strokeOpacity={0.4} strokeWidth={2} />
        {g.stab && !d.tTail && <path d={g.stab} fill={WING} stroke={DARK} strokeOpacity={0.35} strokeWidth={1.5} strokeLinejoin="round" />}
        {full && <TailEngine g={g} color={engines} />}
        {full && <Gear g={g} />}
        {full && d.wing === 'low' && <Wing g={g} />}
        {full && <Engines g={g} color={engines} />}
      </g>
      {ref}
    </svg>
  );
}
