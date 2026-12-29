// Where everything is in the drawing of a station from above (2026-12-29), in metres: the terminal with its piers, the
// contact gates on both sides of them, below the remote stands, the parking positions and the hangars. A made-up airport,
// true to scale: only the number and kind of positions come from the game.
export type Owner = 'mine' | 'free' | 'other';

export interface Spot {
  place: 'contact' | 'remote' | 'parked';
  no: number;
  owner: Owner;
  wide: boolean;
  /** Where the nose wheel stands, and whether the nose points up (else down) in the drawing. */
  x: number;
  y: number;
  up: boolean;
  w: number;
  d: number;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TerminalPlan {
  width: number;
  height: number;
  terminal: Box;
  piers: (Box & { own?: boolean })[];
  /** Own piers being built. */
  sites: (Box & { index: number })[];
  lounge: Box | null;
  spots: Spot[];
  /** Headings of the parts of the apron. */
  zones: { kind: 'remote' | 'parked' | 'hangar' | 'cargo'; y: number }[];
  cargo: Box | null;
  hangars: (Box & { index: number; bays: number })[];
}

export interface PlanInput {
  width: number;
  contact: { mine: number; wide: number; free: number; other: number };
  remote: { mine: number; wide: number; free: number };
  parked: { count: number; wide: number };
  /** Own piers (their first gate number), and those under construction. */
  own?: { first: number; count: number; wide: number }[];
  sites?: { gates: number }[];
  hangars: { size: 'narrow' | 'wide'; bays: number }[];
  loungeSeats: number;
  /** Own cargo centre: thousand tonnes a year. */
  cargoKt?: number;
}

const MARGIN = 10;
const TERMINAL = 40;
const PIER = 24;
const TAXIWAY = 22;
const HEADING = 26;
/** Width and depth of a position. */
const NARROW = { w: 43, d: 54 };
const WIDE = { w: 74, d: 84 };
/** At most this many free gates are drawn (the text says how many there are). */
const FREE_SHOWN = 8;

type Draft = Pick<Spot, 'place' | 'no' | 'owner' | 'wide'>;

/** Positions side by side in rows no wider than `room`. */
function rows(list: Draft[], room: number): Draft[][] {
  const out: Draft[][] = [];
  let left = 0;
  for (const s of list) {
    const w = (s.wide ? WIDE : NARROW).w;
    if (w > left || !out.length) {
      out.push([]);
      left = room;
    }
    out[out.length - 1]!.push(s);
    left -= w;
  }
  return out;
}

const drafts = (place: Spot['place'], mine: number, wide: number, free: number, freeFrom = mine): Draft[] => [
  ...Array.from({ length: mine }, (_, i): Draft => ({ place, no: i, owner: 'mine', wide: i < wide })),
  ...Array.from({ length: Math.min(free, FREE_SHOWN) }, (_, i): Draft => ({ place, no: freeFrom + i, owner: 'free', wide: false })),
];

export function terminalPlan(p: PlanInput): TerminalPlan {
  const spots: Spot[] = [];
  const piers: TerminalPlan['piers'] = [];
  const sites: TerminalPlan['sites'] = [];
  // Numbers: the rented gates, the own piers', then the free ones and the other airlines'.
  const freeFrom = p.contact.mine + (p.own ?? []).reduce((n, x) => n + x.count, 0);
  const zones: TerminalPlan['zones'] = [];
  const left = MARGIN + TERMINAL;
  const right = p.width - MARGIN;
  const lay = (row: Draft[], from: number, y: number, up: boolean) => {
    let x = from;
    for (const s of row) {
      const size = s.wide ? WIDE : NARROW;
      spots.push({ ...s, x: x + size.w / 2, y, up, w: size.w, d: size.d });
      x += size.w;
    }
    return x;
  };
  const depth = (row: Draft[] | undefined) => (!row?.length ? 0 : row.some((s) => s.wide) ? WIDE.d : NARROW.d);

  let y = MARGIN;
  const gates = rows(drafts('contact', p.contact.mine, p.contact.wide, p.contact.free, freeFrom), right - left - 6);
  // Other airlines' gates fill up the last pier.
  if (p.contact.other > 0) {
    if (!gates.length) gates.push([]);
    if (gates.length % 2) gates.push([]);
    let others = p.contact.other;
    let no = freeFrom + Math.min(p.contact.free, FREE_SHOWN);
    for (const row of gates.slice(-2)) {
      let room = right - left - 6 - row.reduce((n, s) => n + (s.wide ? WIDE : NARROW).w, 0);
      while (room >= NARROW.w && others > 0) {
        row.push({ place: 'contact', no: no++, owner: 'other', wide: false });
        room -= NARROW.w;
        others--;
      }
    }
  }
  const pier = (above: Draft[], below: Draft[], own: boolean) => {
    y += depth(above);
    const end = Math.max(lay(above, left + 6, y, false), lay(below, left + 6, y + PIER, true));
    piers.push({ x: left - 2, y, w: end - left + 6, h: PIER, ...(own ? { own } : {}) });
    y += PIER + depth(below) + TAXIWAY;
  };
  for (let i = 0; i < gates.length; i += 2) pier(gates[i]!, gates[i + 1] ?? [], false);
  for (const o of p.own ?? []) {
    // The first half of its gates above, the others below, as long as the drawing allows.
    const list = Array.from({ length: o.count }, (_, i): Draft => ({ place: 'contact', no: o.first + i, owner: 'mine', wide: i < o.wide }));
    const width = (l: Draft[]) => l.reduce((n, s) => n + (s.wide ? WIDE : NARROW).w, 0);
    const half = rows(list, Math.min(right - left - 6, Math.max(WIDE.w, width(list) / 2 + NARROW.w)));
    for (let i = 0; i < half.length; i += 2) pier(half[i]!, half[i + 1] ?? [], true);
  }
  (p.sites ?? []).forEach((s, index) => {
    const h = PIER + 16;
    sites.push({ x: left - 2, y, w: Math.min(right - left, Math.max(196, (s.gates / 2) * NARROW.w)), h, index });
    y += h + TAXIWAY;
  });
  // Without gates at the building: a terminal along the top.
  const terminal: Box = piers.length || sites.length ? { x: MARGIN, y: MARGIN, w: TERMINAL, h: Math.max(90, y - TAXIWAY - MARGIN) } : { x: MARGIN, y: MARGIN, w: p.width - 2 * MARGIN, h: 34 };
  y = Math.max(y, terminal.y + terminal.h + TAXIWAY);

  const block = (kind: 'remote' | 'parked', list: Draft[]) => {
    if (!list.length) return;
    zones.push({ kind, y: y + HEADING - 9 });
    y += HEADING;
    for (const row of rows(list, right - MARGIN)) {
      lay(row, MARGIN, y + 2, true);
      y += depth(row) + 6;
    }
    y += 10;
  };
  block('remote', drafts('remote', p.remote.mine, p.remote.wide, Math.min(1, p.remote.free)));
  block('parked', drafts('parked', p.parked.count, p.parked.wide, 0));

  const hangars: TerminalPlan['hangars'] = [];
  if (p.hangars.length) {
    zones.push({ kind: 'hangar', y: y + HEADING - 9 });
    y += HEADING;
    let x = MARGIN;
    let deep = 0;
    p.hangars.forEach((h, index) => {
      const size = h.size === 'wide' ? WIDE : NARROW;
      const w = size.w * h.bays + 6;
      if (x > MARGIN && x + w > right) {
        x = MARGIN;
        y += deep + 8;
        deep = 0;
      }
      hangars.push({ x, y, w, h: size.d + 4, index, bays: h.bays });
      x += w + 10;
      deep = Math.max(deep, size.d + 4);
    });
    y += deep + 8;
  }
  let cargo: Box | null = null;
  if (p.cargoKt) {
    zones.push({ kind: 'cargo', y: y + HEADING - 9 });
    y += HEADING;
    cargo = { x: MARGIN, y, w: Math.min(right - MARGIN, 90 + p.cargoKt * 0.7), h: 46 };
    y += 46 + 8;
  }
  // The lounge is a room of the terminal: 3 m² a seat, at most half of the building.
  const area = Math.min(p.loungeSeats * 3, (terminal.w - 8) * terminal.h * 0.5);
  const lounge: Box | null = !p.loungeSeats ? null : piers.length || sites.length ? { x: terminal.x + 4, y: terminal.y + 6, w: terminal.w - 8, h: Math.max(22, area / (terminal.w - 8)) } : { x: terminal.x + 6, y: terminal.y + 5, w: Math.max(34, area / 24), h: 24 };
  return { width: p.width, height: y + MARGIN - 6, terminal, piers, sites, lounge, spots, zones, hangars, cargo };
}
