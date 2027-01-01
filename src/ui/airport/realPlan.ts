// Puts the station's gates, stands, parking, hangars and own buildings on the airport's real layout (2027-01-01): your
// gates at the terminal your airline (or its alliance) uses, the other airlines' at theirs.
import { LAYOUTS, type TerminalUse } from '../../data/layoutAirports';
import type { AirportLayout, LayoutStand } from '../../data/layoutTypes';
import { clash, mostStands, standBox } from '../../data/stands';
import type { Owner, PlanInput, Spot } from './plan';

export interface RealSpot {
  place: Spot['place'];
  no: number;
  owner: Owner;
  wide: boolean;
  x: number;
  y: number;
  /** Direction the nose points, degrees (0 = east, 90 = south). */
  h: number;
  ref: string;
  gate?: string;
  /** The terminal it belongs to (index in LAYOUTS). */
  terminal: number;
}
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface RealPlan {
  spots: RealSpot[];
  /** Stands nobody of these uses. */
  idle: LayoutStand[];
  /** Your hangars: outlines of real ones, or a made-up place. */
  hangars: { index: number; bays: number; ring?: number[]; rect?: Rect; x: number; y: number }[];
  piers: Rect[];
  sites: (Rect & { index: number })[];
  cargo: Rect | null;
  lounge: { x: number; y: number } | null;
  /** What to show first. */
  home: Rect;
}

export const terminalOf = (l: AirportLayout, s: LayoutStand): number =>
  LAYOUTS[l.id]!.terminals.findIndex((t) => (t.stands?.test(s.ref) ?? true) && (!t.building || (s.b !== undefined && t.building.test(l.terminals[s.b]!.name))) && (!t.area || (s.x >= t.area[0] && s.y >= t.area[1] && s.x <= t.area[2] && s.y <= t.area[3])));

/** The same for all stands; one without a number belongs to the terminal of its nearest neighbour. */
export function terminalsOf(l: AirportLayout): Map<LayoutStand, number> {
  const known = l.stands.map((s) => ({ s, t: terminalOf(l, s) })).filter((a) => a.t >= 0 && (!a.s.ref.startsWith('?') || a.s.b !== undefined));
  return new Map(
    l.stands.map((s) => {
      const own = terminalOf(l, s);
      // (By its building it is known even without a number.)
      if (!s.ref.startsWith('?') || (own >= 0 && LAYOUTS[l.id]!.terminals[own]!.building)) return [s, own];
      const near = known.reduce<{ d: number; t: number }>((b, a) => { const d = Math.hypot(a.s.x - s.x, a.s.y - s.y); return d < b.d ? { d, t: a.t } : b; }, { d: 400, t: terminalOf(l, s) });
      return [s, near.t];
    }),
  );
}

export interface Who {
  realId?: string;
  alliance?: string | null;
  model?: string;
}
/** The terminal an airline uses: its own, its alliance's, its business model's, or where everybody else goes. */
export function terminalFor(airportId: string, who: Who): number {
  const list = LAYOUTS[airportId]!.terminals;
  const find = (test: (t: TerminalUse) => unknown) => list.findIndex((t) => !!test(t));
  for (const i of [find((t) => who.realId && t.airlines?.includes(who.realId)), find((t) => who.alliance && t.alliances?.includes(who.alliance as 'star')), find((t) => who.model && t.models?.includes(who.model)), find((t) => t.rest)]) if (i >= 0) return i;
  return 0;
}

const CELL = 20;
const each = (l: number[], f: (x: number, y: number) => void) => {
  for (let i = 0; i < l.length; i += 2) f(l[i]!, l[i + 1]!);
};
const insideRing = (x: number, y: number, r: number[]) => {
  let on = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1]! > y !== r[j + 1]! > y && x < ((r[j]! - r[i]!) * (y - r[i + 1]!)) / (r[j + 1]! - r[i + 1]!) + r[i]!) on = !on;
  return on;
};

/** Finds free ground for buildings the real airport doesn't have: no runway, taxiway, apron, stand or terminal there. */
function groundFinder(l: AirportLayout) {
  const [cols, rows] = [Math.ceil(l.size[0] / CELL), Math.ceil(l.size[1] / CELL)];
  const [x0, y0] = [-l.size[0] / 2, -l.size[1] / 2];
  const used = new Uint8Array(cols * rows);
  const outside = new Uint8Array(cols * rows);
  const mark = (x: number, y: number, r: number) => {
    for (let j = Math.max(0, Math.floor((y - r - y0) / CELL)); j <= Math.min(rows - 1, (y + r - y0) / CELL); j++) for (let i = Math.max(0, Math.floor((x - r - x0) / CELL)); i <= Math.min(cols - 1, (x + r - x0) / CELL); i++) used[j * cols + i] = 1;
  };
  const line = (p: number[], r: number) => {
    for (let i = 2; i < p.length; i += 2) {
      const n = Math.ceil(Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!) / CELL) || 1;
      for (let k = 0; k <= n; k++) mark(p[i - 2]! + ((p[i]! - p[i - 2]!) * k) / n, p[i - 1]! + ((p[i + 1]! - p[i - 1]!) * k) / n, r);
    }
  };
  for (const r of l.runways) line(r.line, 110);
  for (const t of l.taxi) line(t, 28);
  const areas = [...l.aprons, ...l.terminals.map((t) => t.ring), ...l.hangars];
  for (const a of areas) {
    line([...a, a[0]!, a[1]!], 10);
    let [ax, ay, bx, by] = [Infinity, Infinity, -Infinity, -Infinity];
    each(a, (x, y) => ([ax, ay, bx, by] = [Math.min(ax, x), Math.min(ay, y), Math.max(bx, x), Math.max(by, y)]));
    for (let y = ay; y <= by; y += CELL) for (let x = ax; x <= bx; x += CELL) if (insideRing(x, y, a)) mark(x, y, 1);
  }
  for (const s of l.stands) mark(s.x, s.y, 45);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (!l.field.some((r) => insideRing(x0 + (i + 0.5) * CELL, y0 + (j + 0.5) * CELL, r))) outside[j * cols + i] = 1;
  /** The free rectangle nearest to a point (taken from now on). */
  const find = (w: number, h: number, near: { x: number; y: number }, within: boolean): Rect | null => {
    const sum = new Int32Array((cols + 1) * (rows + 1));
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) sum[(j + 1) * (cols + 1) + i + 1] = (used[j * cols + i]! || (within ? outside[j * cols + i]! : 0)) + sum[j * (cols + 1) + i + 1]! + sum[(j + 1) * (cols + 1) + i]! - sum[j * (cols + 1) + i]!;
    const [cw, ch] = [Math.ceil(w / CELL), Math.ceil(h / CELL)];
    let best: Rect | null = null;
    let least = Infinity;
    for (let j = 0; j + ch <= rows; j++)
      for (let i = 0; i + cw <= cols; i++) {
        if (sum[(j + ch) * (cols + 1) + i + cw]! - sum[j * (cols + 1) + i + cw]! - sum[(j + ch) * (cols + 1) + i]! + sum[j * (cols + 1) + i]!) continue;
        const [x, y] = [x0 + i * CELL, y0 + j * CELL];
        const d = Math.hypot(x + w / 2 - near.x, y + h / 2 - near.y);
        if (d < least) [least, best] = [d, { x, y, w, h }];
      }
    return best;
  };
  // (A full airport like Lisbon has no room left: then on new land beside it.)
  return (w: number, h: number, near: { x: number; y: number }): Rect => {
    const r = find(w, h, near, true) ?? find(w, h, near, false) ?? { x: near.x - w / 2, y: near.y - h / 2, w, h };
    for (let y = r.y; y <= r.y + h; y += CELL) for (let x = r.x; x <= r.x + w; x += CELL) mark(Math.min(x, r.x + w), Math.min(y, r.y + h), 1);
    return r;
  };
}

const FREE_SHOWN = 8;
const [GATE_W, GATE_WIDE, PIER] = [43, 74, 24];

export function realPlan(l: AirportLayout, p: PlanInput, who: Who, longHaul: (terminal: number) => number): RealPlan {
  const home = terminalFor(l.id, who);
  const terminal = terminalsOf(l);
  const middle = (list: LayoutStand[]) => ({ x: list.reduce((n, s) => n + s.x, 0) / (list.length || 1), y: list.reduce((n, s) => n + s.y, 0) / (list.length || 1) });
  const homeStands = l.stands.filter((s) => s.contact && terminal.get(s) === home);
  const centre = middle(homeStands.length ? homeStands : l.stands);
  const taken: { s: LayoutStand; wide: boolean }[] = [];
  const far = (s: LayoutStand) => Math.hypot(s.x - centre.x, s.y - centre.y);
  const open = (s: LayoutStand, wide: boolean) => !taken.some((o) => o.s === s || clash(o.s, o.wide, s, wide));
  const contact = l.stands.filter((s) => s.contact);
  const remote = l.stands.filter((s) => !s.contact);
  // How many smaller aircraft a wide-body keeps away: the centre lines of double stands cost least.
  const costs = new Map(l.stands.map((s) => [s, mostStands(l.stands.filter((o) => o !== s && clash(s, true, o, false))).length]));
  // The centre line of a double stand lies between two others: for wide-bodies, not for small aircraft.
  const between = new Map(l.stands.map((s) => [s, l.stands.filter((o) => o !== s && clash(s, false, o, false)).length]));
  const spots: RealSpot[] = [];
  const add = (s: LayoutStand, place: Spot['place'], no: number, owner: Owner, wide: boolean) => {
    taken.push({ s, wide });
    spots.push({ place, no, owner, wide, x: s.x, y: s.y, h: s.h, ref: s.ref, ...(s.gate ? { gate: s.gate } : {}), terminal: terminal.get(s)! });
  };
  /** The next stand from these pools: free of its neighbours; when everything is full, any that is left. */
  const next = (pools: LayoutStand[][], wide: boolean): LayoutStand | undefined => {
    for (const pool of pools) {
      const fit = pool.filter((s) => (!wide || s.wide) && open(s, wide));
      if (fit.length) return fit.reduce((a, b) => (rank(b, wide) < rank(a, wide) ? b : a));
    }
    const left = pools.flat().filter((s) => !taken.some((o) => o.s === s));
    return left.length ? left.reduce((a, b) => (far(b) < far(a) ? b : a)) : undefined;
  };
  // A double stand's outer lines first for small aircraft; the own terminal before the others.
  const rank = (s: LayoutStand, wide: boolean) => far(s) + (terminal.get(s) === home ? 0 : 1500) + (wide ? costs.get(s)! * 250 - (between.get(s)! > 1 ? 400 : 0) : between.get(s)! > 1 ? 900 : 0);
  const place = (kind: Spot['place'], count: number, wides: number, pools: LayoutStand[][]) => {
    for (let no = 0; no < count; no++) {
      const s = next(pools, no < wides);
      if (s) add(s, kind, no, 'mine', no < wides);
    }
  };
  place('contact', p.contact.mine, p.contact.wide, [contact, remote]);
  place('remote', p.remote.mine, p.remote.wide, [remote, contact]);
  const ownGates = (p.own ?? []).reduce((n, x) => n + x.count, 0);
  let no = p.contact.mine + ownGates;
  const firstFree = no;
  for (const s of [...mostStands(contact.filter((x) => open(x, false)))].sort((a, b) => rank(a, false) - rank(b, false))) {
    if (no - firstFree >= Math.min(p.contact.free, FREE_SHOWN)) break;
    if (open(s, false)) add(s, 'contact', no++, 'free', false);
  }
  // (Before the others: an airport with few remote stands parks aircraft at its gates.)
  place('parked', p.parked.count, p.parked.wide, [remote, contact]);
  // The other airlines: wide-bodies on a share of the gates, then as many others as fit.
  const wides = contact.filter((s) => s.wide && open(s, true)).sort((a, b) => costs.get(a)! - costs.get(b)! || (a.ref < b.ref ? -1 : 1));
  for (const t of new Set(wides.map((s) => terminal.get(s)!))) {
    const here = wides.filter((s) => terminal.get(s) === t);
    let more = Math.round(here.length * longHaul(t));
    for (const s of here) {
      if (more <= 0) break;
      if (!open(s, true)) continue;
      add(s, 'contact', no++, 'other', true);
      more--;
    }
  }
  for (const s of mostStands(contact.filter((x) => open(x, false)))) add(s, 'contact', no++, 'other', false);
  const nextRemote = remote.filter((s) => open(s, false)).sort((a, b) => far(a) - far(b))[0];
  if (p.remote.free > 0 && nextRemote) add(nextRemote, 'remote', p.remote.mine, 'free', false);

  const needGround = !!(p.own?.length || p.sites?.length || p.cargoKt || p.hangars.length > l.hangars.length);
  const ground = needGround ? groundFinder(l) : null;
  const piers: Rect[] = [];
  for (const o of p.own ?? []) {
    // Half of the gates above the pier, half below; the wide ones first.
    const list = Array.from({ length: o.count }, (_, i) => ({ no: o.first + i, wide: i < o.wide }));
    const sides = [list.filter((_, i) => i % 2 === 0), list.filter((_, i) => i % 2 === 1)];
    const width = Math.max(...sides.map((s) => s.reduce((n, g) => n + (g.wide ? GATE_WIDE : GATE_W), 0)));
    const deep = sides.map((s) => (s.some((g) => g.wide) ? 84 : 54));
    const r = ground!(width + 20, PIER + deep[0]! + deep[1]! + 20, centre);
    const top = r.y + 10 + deep[0]!;
    piers.push({ x: r.x + 8, y: top, w: width + 4, h: PIER });
    sides.forEach((s, side) => {
      let x = r.x + 10;
      for (const g of s) {
        const w = g.wide ? GATE_WIDE : GATE_W;
        spots.push({ place: 'contact', no: g.no, owner: 'mine', wide: g.wide, x: x + w / 2, y: side ? top + PIER + 4 : top - 4, h: side ? -90 : 90, ref: `P${g.no + 1}`, terminal: home });
        x += w;
      }
    });
  }
  const sites = (p.sites ?? []).map((s, index) => ({ ...ground!(Math.min(420, Math.max(200, (s.gates / 2) * GATE_W)), 60, centre), index }));
  const cargo = p.cargoKt ? ground!(Math.min(300, 90 + p.cargoKt * 0.7), 60, centre) : null;
  const hangars = p.hangars.map((h, index) => {
    const ring = l.hangars[index];
    if (ring) {
      const m = { x: 0, y: 0 };
      each(ring, (x, y) => ((m.x += (x * 2) / ring.length), (m.y += (y * 2) / ring.length)));
      return { index, bays: h.bays, ring, ...m };
    }
    const rect = ground!((h.size === 'wide' ? 74 : 43) * h.bays + 6, h.size === 'wide' ? 88 : 58, centre);
    return { index, bays: h.bays, rect, x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
  });

  const mine = spots.filter((s) => s.owner === 'mine' && s.place === 'contact');
  const shown = mine.length ? mine : homeStands.length ? homeStands : l.stands;
  const box = { x1: Math.min(...shown.map((s) => s.x)), x2: Math.max(...shown.map((s) => s.x)), y1: Math.min(...shown.map((s) => s.y)), y2: Math.max(...shown.map((s) => s.y)) };
  return {
    spots,
    idle: remote.filter((s) => !taken.some((o) => o.s === s) && open(s, false)),
    hangars,
    piers,
    sites,
    cargo,
    lounge: p.loungeSeats ? loungeAt(l, centre) : null,
    home: { x: box.x1 - 90, y: box.y1 - 90, w: box.x2 - box.x1 + 180, h: box.y2 - box.y1 + 180 },
  };
}

/** The point of the nearest terminal building that lies inside it. */
function loungeAt(l: AirportLayout, near: { x: number; y: number }): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null;
  let least = Infinity;
  for (const t of l.terminals) {
    let [ax, ay, bx, by] = [Infinity, Infinity, -Infinity, -Infinity];
    each(t.ring, (x, y) => ([ax, ay, bx, by] = [Math.min(ax, x), Math.min(ay, y), Math.max(bx, x), Math.max(by, y)]));
    for (let x = ax; x <= bx; x += 8)
      for (let y = ay; y <= by; y += 8) {
        const d = Math.hypot(x - near.x, y - near.y);
        if (d < least && [-9, 0, 9].every((i) => insideRing(x + i, y, t.ring) && insideRing(x, y + i, t.ring))) [least, best] = [d, { x, y }];
      }
  }
  return best;
}

/** The corners of a stand, for drawing. */
export const spotPath = (s: { x: number; y: number; h: number; wide?: boolean }): string => {
  const b = standBox(s.x, s.y, (s.h * Math.PI) / 180, s.wide ? 62 : 36, s.wide ? 70 : 42);
  return `M${b.map((q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join('L')}Z`;
};
