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

type Pt = [number, number];

/** Nose outlines as points (x back from the tip, y up from the belly, both in fuselage heights), drawn as smooth
 *  curves. The Airbus outline was measured on a side photo of an A320 (F-WWIO, Wikimedia Commons): a blunt round
 *  radome, then the windshield sitting on it at a steeper angle, then the brow into the roof. Boeing noses are lower
 *  and more pointed, the 787/A350 one smooth sweep. Cockpit windows: a level bottom edge at `bot`, from `from` to `to`,
 *  split at `cuts`; their top follows the outline `brow` below it (thin over the windshield, `browBack` over the side
 *  windows), at most `maxH` tall; `slant` leans the last pane's rear edge. The 747's outline is given for an upper
 *  deck measured on a photo of a 747-400 as shares of the height to the upper deck's top. */
interface NoseSpec {
  upper: Pt[]; lower: Pt[]; bot: number; from: number; to: number; cuts: number[];
  brow: number; browBack: number; maxH: number; slant?: number; mask?: boolean;
  /** How far back the first pane's top starts from its bottom corner (a raked windshield). */
  lead?: number;
  /** Points given as shares of the roof height (747: measured belly to upper-deck top) instead of fuselage heights. */
  roofFrac?: boolean;
}
const NOSE_SPECS: Record<NoseStyle, NoseSpec> = {
  // A320 family (A321 N966JB side-on, checked on A320 9A-BTI): the windshield sits on the outline, cockpit windows just below the cabin-window line
  airbus: {
    upper: [[0, 0.34], [0.019, 0.396], [0.047, 0.434], [0.095, 0.472], [0.142, 0.5], [0.19, 0.543], [0.237, 0.571], [0.284, 0.595], [0.33, 0.632], [0.38, 0.672], [0.427, 0.709], [0.474, 0.744], [0.52, 0.777], [0.569, 0.806], [0.664, 0.853], [0.758, 0.89], [0.853, 0.912], [0.948, 0.93], [1.04, 0.946], [1.14, 0.963], [1.5, 0.985], [2, 0.997], [2.4, 1]],
    lower: [[0, 0.34], [0.019, 0.263], [0.047, 0.216], [0.095, 0.168], [0.142, 0.14], [0.19, 0.121], [0.284, 0.088], [0.47, 0.06], [0.76, 0.035], [1.1, 0.015], [1.6, 0]],
    bot: 0.59, from: 0.34, to: 0.75, cuts: [0.51, 0.635], brow: 0.012, browBack: 0.03, maxH: 0.135, slant: 0.03,
  },
  // 777 (Saudia HZ-AKx side-on, scale checked by the cabin windows): blunt radome, long straight forehead, windows from 0.19 to 0.57
  boeing: {
    upper: [[0, 0.34], [0.01, 0.385], [0.03, 0.42], [0.07, 0.46], [0.11, 0.493], [0.15, 0.526], [0.2, 0.565], [0.25, 0.62], [0.3, 0.656], [0.4, 0.72], [0.5, 0.77], [0.6, 0.8], [0.7, 0.835], [0.8, 0.87], [0.9, 0.905], [1, 0.935], [1.1, 0.955], [1.2, 0.975], [1.3, 0.985], [1.5, 0.995], [1.8, 1]],
    lower: [[0, 0.34], [0.02, 0.27], [0.07, 0.21], [0.15, 0.16], [0.3, 0.11], [0.5, 0.065], [0.7, 0.035], [1, 0.01], [1.3, 0]],
    bot: 0.535, from: 0.19, to: 0.57, cuts: [0.36, 0.47], brow: 0.02, browBack: 0.03, maxH: 0.09, slant: 0.03, lead: 0.03,
  },
  // 737-800 (9M-MLN, traced outline): radome to 0.6, then the windshield, crown falling from two heights back
  b737: {
    upper: [[0, 0.36], [0.01, 0.41], [0.03, 0.44], [0.06, 0.465], [0.12, 0.502], [0.18, 0.535], [0.24, 0.562], [0.3, 0.59], [0.36, 0.635], [0.42, 0.685], [0.48, 0.726], [0.54, 0.76], [0.6, 0.787], [0.66, 0.809], [0.72, 0.83], [0.78, 0.851], [0.84, 0.866], [0.9, 0.881], [0.96, 0.897], [1.02, 0.909], [1.14, 0.93], [1.26, 0.945], [1.38, 0.957], [1.56, 0.973], [1.8, 0.99], [2, 1]],
    lower: [[0, 0.36], [0.02, 0.3], [0.06, 0.27], [0.12, 0.246], [0.2, 0.204], [0.32, 0.158], [0.5, 0.09], [0.75, 0.035], [1, 0.01], [1.3, 0]],
    bot: 0.66, from: 0.44, to: 0.98, cuts: [0.62, 0.8], brow: 0.02, browBack: 0.06, maxH: 0.14, slant: 0.04,
  },
  // 757-200 (DHL G-DHKx side-on, belly and crown traced from the paint; United N1xxUW checks tip and windows): blunt tip
  // at a quarter of the height, a long sloping forehead, big cockpit windows from a quarter to 0.86 of a height back
  b757: {
    upper: [[0, 0.245], [0.011, 0.295], [0.023, 0.32], [0.045, 0.35], [0.068, 0.383], [0.09, 0.405], [0.113, 0.424], [0.135, 0.447], [0.158, 0.467], [0.18, 0.485], [0.203, 0.502], [0.225, 0.518], [0.248, 0.54], [0.27, 0.567], [0.304, 0.604], [0.338, 0.64], [0.372, 0.676], [0.405, 0.71], [0.45, 0.75], [0.563, 0.824], [0.676, 0.874], [0.788, 0.908], [0.9, 0.937], [1.014, 0.962], [1.126, 0.98], [1.24, 0.991], [1.35, 0.998], [1.5, 1]],
    lower: [[0, 0.245], [0.011, 0.21], [0.023, 0.178], [0.045, 0.155], [0.068, 0.137], [0.09, 0.125], [0.113, 0.113], [0.158, 0.09], [0.203, 0.074], [0.248, 0.061], [0.338, 0.047], [0.45, 0.029], [0.563, 0.018], [0.676, 0.009], [0.9, 0.002], [1.1, 0]],
    bot: 0.515, from: 0.24, to: 0.86, cuts: [0.46, 0.63], brow: 0.012, browBack: 0.02, maxH: 0.145, slant: 0.02, lead: 0.05,
  },
  // 787 (JAL JA8xx side-on, scale checked by the cabin windows): low tip, smooth sweep, cockpit windows from a quarter to two thirds of a height back
  b787: {
    upper: [[0, 0.23], [0.015, 0.3], [0.067, 0.375], [0.098, 0.406], [0.18, 0.469], [0.254, 0.531], [0.338, 0.594], [0.42, 0.656], [0.556, 0.74], [0.656, 0.78], [0.756, 0.815], [0.856, 0.85], [0.956, 0.88], [1.056, 0.9], [1.256, 0.935], [1.456, 0.965], [1.656, 0.99], [2, 1]],
    lower: [[0, 0.23], [0.01, 0.19], [0.035, 0.156], [0.09, 0.094], [0.18, 0.05], [0.33, 0.02], [0.55, 0.005], [0.8, 0]],
    bot: 0.535, from: 0.256, to: 0.676, cuts: [0.47], brow: 0.015, browBack: 0.02, maxH: 0.12, slant: 0.06, lead: 0.04,
  },
  // A350-900 (Iberojet EC-NXx side-on): low tip, long smooth nose, the black mask from a quarter to almost three quarters of a height back
  a350: {
    upper: [[0, 0.257], [0.02, 0.3], [0.05, 0.35], [0.1, 0.415], [0.15, 0.47], [0.2, 0.53], [0.25, 0.58], [0.3, 0.63], [0.35, 0.67], [0.4, 0.71], [0.5, 0.78], [0.6, 0.84], [0.7, 0.885], [0.8, 0.925], [0.9, 0.955], [1, 0.975], [1.1, 0.99], [1.3, 1]],
    lower: [[0, 0.257], [0.01, 0.2], [0.04, 0.15], [0.09, 0.09], [0.19, 0.04], [0.3, 0.015], [0.5, 0]],
    bot: 0.55, from: 0.28, to: 0.72, cuts: [0.39, 0.53, 0.63], brow: 0.04, browBack: 0.05, maxH: 0.13, mask: true,
  },
  // 747-400 (KLM PH-BFE side-on, scale checked against the real fuselage height): sloping forehead from a tip at 0.4 of the height to the upper deck, cockpit windows on the outline
  b747: {
    upper: [[0, 0.41], [0.01, 0.45], [0.03, 0.49], [0.06, 0.52], [0.1, 0.55], [0.2, 0.6], [0.3, 0.66], [0.4, 0.72], [0.5, 0.78], [0.6, 0.83], [0.65, 0.86], [0.7, 0.9], [0.75, 0.93], [0.8, 0.955], [0.9, 0.98], [1, 0.993], [1.1, 1]],
    lower: [[0, 0.41], [0.01, 0.37], [0.05, 0.34], [0.1, 0.3], [0.2, 0.23], [0.3, 0.18], [0.4, 0.14], [0.5, 0.1], [0.6, 0.07], [0.7, 0.05], [0.8, 0.03], [1, 0.01], [1.3, 0]],
    bot: 0.845, from: 0.63, to: 0.93, cuts: [0.79], brow: 0.012, browBack: 0.015, maxH: 0.075, roofFrac: true,
  },
  a380: {
    upper: [[0, 0.32], [0.02, 0.4], [0.06, 0.47], [0.13, 0.53], [0.21, 0.58], [0.27, 0.62], [0.33, 0.69], [0.42, 0.78], [0.55, 0.86], [0.72, 0.93], [0.9, 0.975], [1.1, 1]],
    lower: [[0, 0.32], [0.01, 0.26], [0.04, 0.2], [0.1, 0.14], [0.22, 0.08], [0.45, 0.03], [0.95, 0]],
    bot: 0.62, from: 0.29, to: 0.62, cuts: [0.45], brow: 0.015, browBack: 0.05, maxH: 0.075,
  },
  // E190 (UR-EMA): long pointed cone, low tip, big windows
  regional: {
    upper: [[0, 0.2], [0.02, 0.26], [0.065, 0.38], [0.135, 0.48], [0.23, 0.576], [0.32, 0.645], [0.41, 0.7], [0.53, 0.76], [0.67, 0.82], [0.79, 0.87], [0.93, 0.91], [1.07, 0.947], [1.25, 0.977], [1.53, 1]],
    lower: [[0, 0.2], [0.02, 0.14], [0.07, 0.09], [0.15, 0.05], [0.3, 0.02], [0.5, 0]],
    bot: 0.59, from: 0.5, to: 1.07, cuts: [0.82], brow: 0.02, browBack: 0.05, maxH: 0.17, lead: 0.08,
  },
  // A220-300 (N3023J): long pointed nose like the E-Jets
  a220: {
    upper: [[0, 0.2], [0.01, 0.25], [0.04, 0.31], [0.12, 0.41], [0.22, 0.49], [0.35, 0.56], [0.47, 0.63], [0.59, 0.7], [0.73, 0.78], [0.9, 0.85], [1.06, 0.9], [1.24, 0.94], [1.45, 0.975], [1.71, 0.995], [1.9, 1]],
    lower: [[0, 0.2], [0.02, 0.13], [0.08, 0.08], [0.18, 0.04], [0.35, 0.015], [0.55, 0]],
    bot: 0.54, from: 0.39, to: 0.92, cuts: [0.6, 0.78], brow: 0.02, browBack: 0.05, maxH: 0.15, lead: 0.06,
  },
  // CRJ900 (B-3366): long drooping nose, tip near the belly, long raked windshield
  crj: {
    upper: [[0, 0.15], [0.01, 0.2], [0.064, 0.294], [0.164, 0.404], [0.264, 0.494], [0.364, 0.57], [0.464, 0.624], [0.58, 0.7], [0.7, 0.774], [0.82, 0.844], [0.92, 0.894], [1.04, 0.938], [1.22, 0.98], [1.42, 1]],
    lower: [[0, 0.15], [0.03, 0.08], [0.1, 0.04], [0.25, 0.015], [0.5, 0]],
    bot: 0.594, from: 0.49, to: 1.38, cuts: [0.9], brow: 0.02, browBack: 0.04, maxH: 0.17, lead: 0.18,
  },
  // ATR 72-600 (VH-VPJ): full round nose, windows from just behind the radome
  prop: {
    upper: [[0, 0.24], [0.01, 0.3], [0.064, 0.37], [0.13, 0.455], [0.21, 0.54], [0.32, 0.62], [0.41, 0.69], [0.51, 0.81], [0.62, 0.87], [0.77, 0.91], [0.98, 0.95], [1.19, 0.98], [1.4, 0.99], [1.62, 1]],
    lower: [[0, 0.24], [0.02, 0.17], [0.07, 0.11], [0.15, 0.06], [0.3, 0.025], [0.5, 0]],
    bot: 0.62, from: 0.33, to: 1.16, cuts: [0.62, 0.9], brow: 0.02, browBack: 0.05, maxH: 0.16, lead: 0.08,
  },
  // Dash 8 Q400 (G-ECOO): long pointed nose, tip low, windows far back
  dash8: {
    upper: [[0, 0.16], [0.015, 0.2], [0.06, 0.27], [0.14, 0.36], [0.245, 0.44], [0.37, 0.52], [0.49, 0.585], [0.61, 0.637], [0.71, 0.7], [0.86, 0.79], [0.96, 0.84], [1.12, 0.9], [1.33, 0.955], [1.53, 0.985], [1.73, 1]],
    lower: [[0, 0.16], [0.02, 0.1], [0.08, 0.05], [0.2, 0.02], [0.4, 0]],
    bot: 0.645, from: 0.67, to: 1.3, cuts: [0.9], brow: 0.02, browBack: 0.04, maxH: 0.19, lead: 0.15,
  },
  concorde: {
    upper: [[0, 0.45], [0.5, 0.55], [1.2, 0.66], [2, 0.75], [2.8, 0.84], [3.4, 0.92], [3.9, 0.97], [4.3, 1]],
    lower: [[0, 0.45], [0.5, 0.36], [1.2, 0.26], [2, 0.16], [2.8, 0.08], [3.5, 0.03], [4.2, 0]],
    bot: 0.9, from: 3.55, to: 3.85, cuts: [], brow: 0.02, browBack: 0.02, maxH: 0.05,
  },
};

/** Points along a cubic Bézier curve (without its start). */
function bezier(p0: Pt, p1: Pt, p2: Pt, p3: Pt, n: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 1; i <= n; i++) {
    const u = i / n;
    const v = 1 - u;
    out.push([
      v * v * v * p0[0] + 3 * v * v * u * p1[0] + 3 * v * u * u * p2[0] + u * u * u * p3[0],
      v * v * v * p0[1] + 3 * v * v * u * p1[1] + 3 * v * u * u * p2[1] + u * u * u * p3[1],
    ]);
  }
  return out;
}

/** A nose outline and cockpit windows in fuselage heights; `roof` = height the upper outline reaches (1, or the top
 *  of the 747's upper deck). */
function noseProfile(style: NoseStyle, roof: number) {
  const n = NOSE_SPECS[style];
  const f = n.roofFrac ? roof : 1;
  const lift = (y: number) => y * f;
  const upper: Pt[] = n.upper.map(([x, y]) => [x * f, y * f]);
  const lower: Pt[] = n.lower.map(([x, y]) => [x * f, y * f]);
  const topAt = (x: number) => {
    for (let i = 1; i < upper.length; i++) {
      const [x1, y1] = upper[i]!;
      if (x1 >= x) {
        const [x0, y0] = upper[i - 1]!;
        return y0 + ((y1 - y0) * (x - x0)) / Math.max(1e-6, x1 - x0);
      }
    }
    return roof;
  };
  const bottom = lift(n.bot);
  const from = n.from * f;
  const to = n.to * f;
  const brow = n.brow * f;
  const browBack = n.browBack * f;
  const maxH = n.maxH * f;
  const browAt = (x: number) => brow + (browBack - brow) * Math.min(1, Math.max(0, (x - from) / (to - from))) ** 0.7;
  const paneTop = (x: number) => Math.min(topAt(x) - browAt(x), bottom + maxH);
  let start = from;
  while (start < to && paneTop(start) - bottom < 0.02) start += 0.005;
  const cuts = [start, ...n.cuts.map((c) => c * f).filter((c) => c > start + 0.05), to];
  const gap = 0.022;
  const panes: Pt[][] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const a0 = cuts[i]! + (i === 0 ? 0 : gap / 2);
    const b0 = cuts[i + 1]! - (i === cuts.length - 2 ? 0 : gap / 2);
    const lean = i === cuts.length - 2 ? (n.slant ?? 0) : 0;
    const s0 = a0 + (i === 0 ? (n.lead ?? 0) * f : 0);
    const pts: Pt[] = [[a0, bottom]];
    for (let j = 0; j <= 6; j++) {
      const x = s0 + ((b0 - lean - s0) * j) / 6;
      pts.push([x, Math.max(bottom + 0.01, paneTop(x))]);
    }
    pts.push([b0, bottom]);
    panes.push(pts);
  }
  let mask: Pt[] | undefined;
  if (n.mask) {
    const m: Pt[] = [[start - 0.05, bottom - 0.035]];
    for (let j = 0; j <= 8; j++) {
      const x = start - 0.03 + ((to + 0.05 - start) * j) / 8;
      m.push([x, Math.min(topAt(x) - 0.015, paneTop(Math.min(x, to)) + 0.03)]);
    }
    m.push([to + 0.1, bottom + 0.02], [to + 0.03, bottom - 0.035]);
    mask = m;
  }
  return { upper, lower, panes, mask };
}

/** A smooth curve through points (Catmull-Rom as cubic Béziers). `start`/`end` set the tangent there: level
 *  (crown, belly) or upright (the rounded nose tip). */
type Tangent = 'level' | 'upright';
function smooth(pts: Pt[], P: (x: number, y: number) => string, ends: { start?: Tangent; end?: Tangent } = {}): string {
  const first = pts[0]!;
  const last = pts.at(-1)!;
  const ghost = (p: Pt, next: Pt, how?: Tangent): Pt =>
    how === 'level' ? [2 * p[0] - next[0], p[1]] : how === 'upright' ? [p[0], 2 * p[1] - next[1]] : p;
  const before = ghost(first, pts[1]!, ends.start);
  const after = ghost(last, pts.at(-2)!, ends.end);
  const q = [before, ...pts, after];
  let out = '';
  for (let i = 1; i < q.length - 2; i++) {
    const [p0, p1, p2, p3] = [q[i - 1]!, q[i]!, q[i + 1]!, q[i + 2]!];
    // Control points kept between the segment's ends in height, so a steep step (windshield on the radome)
    // doesn't dent the outline next to it.
    const lo = Math.min(p1[1], p2[1]);
    const hi = Math.max(p1[1], p2[1]);
    const cy = (y: number) => Math.min(hi, Math.max(lo, y));
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, cy(p1[1] + (p2[1] - p0[1]) / 6)];
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, cy(p2[1] - (p3[1] - p1[1]) / 6)];
    out += `C ${P(...c1)} ${P(...c2)} ${P(...p2)} `;
  }
  return out;
}

/** All the geometry of one aircraft in the frame, from its measurements. */
export function geometry(d: Dims, freighter = false) {
  const k = Math.min(900 / d.L, 276 / d.H);
  const x0 = (FRAME.width - d.L * k) / 2;
  const X = (m: number) => x0 + m * k;
  const Y = (m: number) => GROUND - m * k;
  const P = (x: number, y: number) => `${X(x).toFixed(1)} ${Y(y).toFixed(1)}`;
  const { L, D, c } = d;
  const top = c + D;
  const N = (p: Pt): Pt => [p[0] * D, c + p[1] * D];
  const prop = d.engines === 'prop' || d.engines === 'noseProp';
  const tailLen = (d.doubleDeck ? 2.0 : prop ? 3.0 : d.delta ? 3.6 : 2.55) * D;
  const sweepUp = (d.doubleDeck ? 2.6 : prop ? 3.6 : 3.3) * D;
  const endTop = c + (prop ? 0.82 : 0.78) * D;
  const endBot = c + (prop ? 0.66 : 0.6) * D;
  const hump = d.hump;
  const humpTop = hump ? top + hump.h : top;
  const nose = noseProfile(d.nose, (humpTop - c) / D);
  const low = nose.lower.at(-1)![0] * D;

  // ── Fuselage outline: nose, crown (747 hump), tail cone, belly with the wing fairing or ATR gear pods ──
  const tipY = c + nose.upper[0]![1] * D;
  // The 747 profile ends at the top of its hump; types without a hump keep the plain 747 nose shape below it.
  const upperPts = nose.upper.map((p) => N(p)).map(([x, y]): Pt => [x, Math.min(y, humpTop)]);
  let upper = smooth(upperPts, P, { start: 'upright', end: 'level' });
  if (hump) {
    upper +=
      `L ${P(hump.end - 0.9 * D, humpTop)} ` +
      `C ${P(hump.end - 0.35 * D, humpTop)} ${P(hump.end - 0.3 * D, top)} ${P(hump.end + 0.2 * D, top)}`;
  }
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
    `${smooth([...nose.lower].reverse().map(N), P, { start: 'level', end: 'upright' })}Z`;

  // ── Fin and stabiliser ──
  // Height of the fuselage's upper outline over the tail cone (the fin's root sits on it).
  const crownPts = [[xt, top] as Pt, ...bezier([xt, top], [xt + 0.5 * tailLen, top], [L - 0.22 * tailLen, endTop + 0.06 * D], [L, endTop], 16)];
  const crownAt = (x: number) => {
    if (x <= xt) return top;
    for (let i = 1; i < crownPts.length; i++) {
      const [x1, y1] = crownPts[i]!;
      if (x1 >= x) {
        const [x0, y0] = crownPts[i - 1]!;
        return y0 + ((y1 - y0) * (x - x0)) / Math.max(1e-6, x1 - x0);
      }
    }
    return endTop;
  };
  // As on real aircraft (checked on A320 photos): the trailing edge leans back going up and its top ends a little
  // ahead of the tail cone's end; the leading edge runs into the fuselage through a curved fillet (long on the 737's
  // dorsal fin); a centre engine (DC-10, MD-11, TriStar) carries the fin on top of it.
  const engineTop = top + 0.8 * d.E;
  const finTop = d.H - (d.tTail ? 0.35 : 0);
  const finH = finTop - (d.tailEngine ? engineTop : top);
  const finSweep = d.fin?.sweep ?? (prop ? 32 : d.tTail ? 40 : 38);
  const teSweep = d.tTail ? 28 : prop ? 10 : d.tailEngine ? 20 : 13;
  const rootChord = Math.min(d.fin?.chord ?? (prop ? 1.0 : 0.85) * finH, 0.3 * L);
  const tipTE = d.tTail ? L - 0.35 : d.tailEngine ? L - 0.2 : L - (prop ? 0.1 : 0.25) * D;
  const rootTE = tipTE - finH * Math.tan(rad(teSweep));
  let rootLE = rootTE - rootChord;
  let finTipLE = rootLE + finH * Math.tan(rad(finSweep));
  const minTip = rootChord * (d.tTail ? 0.62 : prop ? 0.45 : 0.3);
  if (tipTE - finTipLE < minTip) finTipLE = tipTE - minTip;
  if (finTipLE < rootLE) rootLE = finTipLE - 0.3 * rootChord;
  const finTipChord = tipTE - finTipLE;
  const rootY = d.tailEngine ? engineTop : top;
  const baseY = d.tailEngine ? engineTop - 0.3 * d.E : c + 0.55 * D; // hidden inside the fuselage or the engine
  const leAt = (y: number) => rootLE + ((finTipLE - rootLE) * (y - rootY)) / (finTop - rootY);
  const fillet = rootChord * (d.dorsal ? 0.75 : prop ? 0.45 : d.tailEngine ? 0.1 : 0.28);
  const filletY = rootY + (d.dorsal ? 0.32 : 0.16) * finH;
  const fStart: Pt = [rootLE - fillet, d.tailEngine ? rootY : crownAt(rootLE - fillet)];
  const teBase = d.tailEngine ? rootY : crownAt(rootTE);
  const tipCap = Math.min(0.12, 0.04 * finTipChord);
  // Outline drawn on top (no root line), and the closed shape (reaching down inside the fuselage) for paint.
  const finEdge =
    `M ${P(fStart[0], fStart[1])} Q ${P(leAt(rootY), rootY + 0.02 * finH)} ${P(leAt(filletY), filletY)} ` +
    `L ${P(finTipLE, finTop - tipCap)} Q ${P(finTipLE + 0.02, finTop)} ${P(finTipLE + 0.25, finTop)} L ${P(tipTE, finTop)} L ${P(rootTE, teBase)}`;
  const tail = `M ${P(fStart[0], baseY)} L ${P(fStart[0], fStart[1])} ${finEdge.slice(finEdge.indexOf('Q'))} L ${P(rootTE, baseY)} Z`;
  // Rudder hinge: about 30 % of the chord ahead of the trailing edge; a short cap line at the tip.
  const rudder =
    `M ${P(rootTE - 0.3 * rootChord, teBase + 0.06 * finH)} L ${P(tipTE - 0.3 * finTipChord, finTop - 0.05 * finH)} ` +
    `M ${P(finTipLE + 0.1, finTop - 0.06 * finH)} L ${P(tipTE - 0.02, finTop - 0.06 * finH)}`;
  let stab = '';
  if (d.delta) stab = '';
  else if (d.tTail) {
    // Seen from the side: the root on top of the fin, the swept tip trailing behind it.
    const rc = 0.95 * finTipChord;
    const le = finTipLE + 0.05;
    const tipLE = le + 0.12 * L * Math.tan(rad(32));
    const tc = 0.45 * rc;
    stab = `M ${P(le, finTop - 0.02)} L ${P(tipLE, finTop + 0.12)} L ${P(tipLE + tc, finTop + 0.1)} L ${P(le + rc, finTop - 0.22)} L ${P(le + 0.15 * rc, finTop - 0.25)} Z`;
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
  const tailBox = { x: X(fStart[0]), y: Y(finTop), w: X(Math.max(rootTE, tipTE)) - X(fStart[0]), hgt: Y(rootY) - Y(finTop) };
  // The logo sits halfway up the fin, between its leading and trailing edges at that height.
  const logoM = rootY + (finTop - rootY) * 0.5;
  const t = (logoM - rootY) / (finTop - rootY);
  const lead = rootLE + t * (finTipLE - rootLE);
  const trail = rootTE + t * (tipTE - rootTE);
  const logo = { x: X((lead + trail) / 2), y: Y(logoM), size: Math.min(95, (trail - lead) * k * 0.62, (finTop - rootY) * k * 0.5) };

  // ── Doors, windows, cockpit ──
  const deck = d.doubleDeck;
  const floor = c + (deck ? 0.16 : prop ? 0.17 : D < 3.2 ? 0.22 : 0.36) * D;
  const doorH = prop ? 1.6 : D < 3.2 ? 1.7 : d.doors >= 4 || deck ? 1.93 : 1.85;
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
  // Lower-deck cargo doors (jets): one ahead of the wing, one behind it.
  const holdDoors: { x: number; y: number; w: number; h: number }[] = [];
  if (!prop && !d.delta) {
    const wide = d.doors >= 4 || deck || !!hump;
    const w = wide ? 2.7 : D < 3.4 ? 1.1 : 1.8;
    const h = wide ? 1.7 : D < 3.4 ? 0.9 : 1.24;
    const y0 = c + 0.1 * D;
    for (const x of [Math.max(first + 2.2, d.noseGear + 2.2), d.wingX + d.chord + 1.4]) {
      if (x + w < L - tailLen * 0.8) holdDoors.push({ x: X(x), y: Y(y0 + h), w: w * k, h: h * k });
    }
  }
  const apu = { x: X(L - 0.08), y: Y((endTop + endBot) / 2), rx: Math.max(1.2, 0.1 * k), ry: Math.max(1.5, 0.28 * (endTop - endBot) * k) };
  // VHF antennas on the crown: small swept blades.
  const antennas = d.delta
    ? []
    : [0.3, 0.6].map((f) => {
        const x = f * L;
        const h = Math.max(0.35, 0.07 * D);
        return `M ${P(x, top - 0.05)} L ${P(x + 0.25 * h, top + h)} L ${P(x + 0.55 * h, top + h)} L ${P(x + 0.7 * h, top - 0.05)} Z`;
      });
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
  const poly = (pts: Pt[]) => `M ${pts.map((p) => P(...N(p))).join(' L ')} Z`;
  const cockpit = nose.panes.map(poly).join(' ');
  const cockpitMask = nose.mask ? poly(nose.mask) : '';

  return {
    k, X, Y, P, d, top, prop, tailLen,
    n: X(0), e: X(L), h: D * k, cy: Y(c + 0.5 * D), topPx: Y(top), bot: Y(c), hump: hump ? hump.h * k : 0,
    fx: (f: number) => X(f * L),
    fuselage, tail, finEdge, rudder, stab, tailBox, rootLE, rootTE, logo, tipY: Y(finTop), rootY: Y(rootY),
    doors, upperDoors, exits, cargoDoor, holdDoors, apu, antennas, windows, cockpit, cockpitMask, first, titleY: Y(deck ? c + 0.88 * D : c + 0.82 * D),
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
function Nacelle({ g, x0, yb, color, pylonTo, shade }: { g: Geo; x0: number; yb: number; color: string; pylonTo?: number; shade: string }) {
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
  // Inlet lip (bare metal) in front of the painted fan cowl.
  const lip =
    `M ${P(x0 + 0.06 * E, yb + 0.1 * E)} Q ${P(x0 - 0.03 * E, cy)} ${P(x0 + 0.06 * E, yt - 0.1 * E)} ` +
    `Q ${P(x0 + 0.12 * E, yt)} ${P(x0 + 0.24 * E, yt)} L ${P(x0 + 0.24 * E, yb)} Q ${P(x0 + 0.12 * E, yb)} ${P(x0 + 0.06 * E, yb + 0.1 * E)} Z`;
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
      <path d={cowl} fill={color} />
      <path d={lip} fill="#cdd3da" />
      <path d={`M ${P(x0 + 0.55 * len, yt - 0.03 * E)} L ${P(x0 + 0.55 * len, yb + 0.03 * E)}`} stroke={DARK} strokeOpacity={0.25} strokeWidth={1} />
      <path d={cowl} fill={`url(#${shade})`} stroke={DARK} strokeOpacity={0.4} strokeWidth={1.5} />
      {teeth.length > 0 && <path d={teeth.join(' ')} fill="none" stroke={DARK} strokeOpacity={0.5} strokeWidth={1.2} />}
      <ellipse cx={g.X(x0 + 0.05 * E)} cy={g.Y(cy)} rx={Math.max(1.5, 0.05 * E * g.k)} ry={0.4 * E * g.k} fill={DARK} opacity={0.6} />
    </g>
  );
}

/** A turboprop nacelle with its propeller; Dash 8 nacelles hold the main gear. */
function PropNacelle({ g, x0, cy, color, shade }: { g: Geo; x0: number; cy: number; color: string; shade: string }) {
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
      <path d={body} fill={color} />
      <path d={body} fill={`url(#${shade})`} stroke={DARK} strokeOpacity={0.4} strokeWidth={1.5} />
      <path d={`M ${P(x0 + 0.15, cy + 0.22 * E)} Q ${P(x0 - 0.55, cy)} ${P(x0 + 0.15, cy - 0.22 * E)} Z`} fill={METAL} stroke={DARK} strokeOpacity={0.4} strokeWidth={1.2} />
      <ellipse cx={X(x0 - 0.05)} cy={Y(cy)} rx={Math.max(3, 0.22 * k)} ry={r * k} fill={DARK} opacity={0.14} />
      <rect x={X(x0 - 0.1)} y={Y(cy + r)} width={Math.max(2, 0.12 * k)} height={2 * r * k} rx={1} fill={DARK} opacity={0.45} />
    </g>
  );
}

function Engines({ g, color, shade }: { g: Geo; color: string; shade: string }) {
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
  if (d.engines === 'prop') return <g>{d.eng.map((e) => <PropNacelle key={e.x} g={g} x0={e.x} cy={e.y} color={color} shade={shade} />)}</g>;
  if (d.engines === 'rear') return <g>{d.eng.map((e) => <Nacelle key={e.x} g={g} x0={e.x} yb={e.y - d.E / 2} color={color} shade={shade} />)}</g>;
  const semi = d.span / 2 - d.D / 2;
  const high = d.wing === 'high';
  const yw = high ? g.top + 0.03 : d.c + 0.2 * d.D;
  return (
    <g>
      {d.eng.map((e) => (
        <Nacelle key={e.x} g={g} x0={e.x} yb={e.y} color={color} shade={shade} pylonTo={high ? yw : Math.max(e.y + d.E * 0.75, yw + e.st * semi * Math.tan(rad(d.dih)) + 0.15)} />
      ))}
    </g>
  );
}

/** The third engine at the fin of the DC-10, MD-11 and TriStar. */
function TailEngine({ g, color, shade }: { g: Geo; color: string; shade: string }) {
  const { d } = g;
  if (!d.tailEngine) return null;
  // The DC-10 and MD-11 carry it straight through the fin; the TriStar's sits at the very end (S-duct).
  const x0 = g.d.L - d.engLen - 0.3 < g.rootLE - 0.6 ? g.rootLE - 0.6 : g.d.L - d.engLen - 0.3;
  return <Nacelle g={g} x0={x0} yb={g.top - 0.15 * d.E} color={color} shade={shade} />;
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
      <g fill="#36404c" opacity={0.85}>
        {g.windows.map((w, i) => <rect key={i} x={w.x} y={w.y} width={w.w} height={w.h} rx={w.w / 2} />)}
      </g>
      <g fill="none" stroke={DARK} strokeOpacity={0.4} strokeWidth={1.2}>
        {[...g.doors, ...g.upperDoors].map((d, i) => <rect key={i} x={d.x} y={d.y} width={d.w} height={d.h} rx={rx(d.w)} />)}
        {g.exits.map((d, i) => <rect key={`e${i}`} x={d.x} y={d.y} width={d.w} height={d.h} rx={rx(d.w) / 2} />)}
        {g.holdDoors.map((d, i) => <rect key={`h${i}`} x={d.x} y={d.y} width={d.w} height={d.h} rx={2} strokeOpacity={0.2} strokeWidth={0.9} />)}
        {g.cargoDoor && <rect x={g.cargoDoor.x} y={g.cargoDoor.y} width={g.cargoDoor.w} height={g.cargoDoor.h} rx={3} />}
      </g>
      <ellipse cx={g.apu.x} cy={g.apu.y} rx={g.apu.rx} ry={g.apu.ry} fill="#1f242b" opacity={0.75} />
      {g.cockpitMask && <path d={g.cockpitMask} fill="#15181d" />}
      <path d={g.cockpit} fill={g.cockpitMask ? '#3d4754' : '#26303c'} strokeLinejoin="round" />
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
        {/* Light from above: a highlight along the crown, shadow towards the belly (fuselage, nacelles). */}
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity={0.3} />
          <stop offset="0.22" stopColor="#fff" stopOpacity={0.06} />
          <stop offset="0.5" stopColor="#000" stopOpacity={0} />
          <stop offset="0.82" stopColor="#000" stopOpacity={0.1} />
          <stop offset="1" stopColor="#000" stopOpacity={0.24} />
        </linearGradient>
        <linearGradient id={`${id}c`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity={0.15} />
          <stop offset="0.25" stopColor="#fff" stopOpacity={0.4} />
          <stop offset="0.45" stopColor="#fff" stopOpacity={0} />
          <stop offset="1" stopColor="#000" stopOpacity={0.32} />
        </linearGradient>
        <linearGradient id={`${id}w`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity={0.12} />
          <stop offset="1" stopColor="#000" stopOpacity={0.12} />
        </linearGradient>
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
        <path d={g.tail} fill={`url(#${id}w)`} />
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
        <path d={g.fuselage} fill={`url(#${id}s)`} />
        <path d={g.fuselage} fill="none" stroke={DARK} strokeOpacity={0.4} strokeWidth={2} />
        <path d={g.finEdge} fill="none" stroke={DARK} strokeOpacity={0.4} strokeWidth={2} strokeLinejoin="round" />
        {full && g.antennas.map((a, i) => <path key={i} d={a} fill="#4a525c" />)}
        {g.stab && !d.tTail && <path d={g.stab} fill={WING} stroke={DARK} strokeOpacity={0.35} strokeWidth={1.5} strokeLinejoin="round" />}
        {full && <TailEngine g={g} color={engines} shade={`${id}c`} />}
        {full && <Gear g={g} />}
        {full && d.wing === 'low' && <Wing g={g} />}
        {full && <Engines g={g} color={engines} shade={`${id}c`} />}
      </g>
      {ref}
    </svg>
  );
}
