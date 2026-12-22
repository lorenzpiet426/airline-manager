// Seat maps (2026-12-22): where every row and seat of a cabin layout sits, seen from above, nose first — with the seat
// arrangement of each product (3-3, 2-4-2, 1-2-1 …), galleys and toilets at the doors, dividers between classes,
// exits and the space left at the back. Plus the edits the seat-map editor makes (rows, pitch, the class border),
// which refill the last class so the cabin keeps its length.
import type { AircraftType } from '../data/aircraft';
import { abreast, cabinLengthIn, dividerIn, economyAbreast, PRODUCTS, rowsOf, totalSeats, usedLengthIn } from './cabins';
import type { CabinClass, CabinLayout, CabinSection, SeatProduct } from './state';

export interface SeatRow {
  /** Row number as passengers see it (1 at the front). */
  row: number;
  cls: CabinClass;
  product: SeatProduct;
  /** Front of the row, inches from the front of the seating area. */
  y: number;
  pitch: number;
  /** Seats per block between aisles (e.g. [3, 3]). */
  groups: number[];
  /** Seats of the row actually there (a short last row) and seats kept free (European business's middle seats). */
  seats: number;
  blocked: number[];
}

export type MonumentKind = 'galley' | 'lav' | 'divider' | 'curtain';
export interface Monument {
  kind: MonumentKind;
  /** Inches from the front of the seating area (negative = ahead of it, past the end = behind it). */
  y: number;
  length: number;
}

export interface SeatMapSection {
  cls: CabinClass;
  product: SeatProduct;
  pitch: number;
  seats: number;
  rows: number;
  start: number;
  end: number;
}

export interface SeatMapGeo {
  /** Usable seating length and the galley/toilet zones at the front and back (inches). */
  lengthIn: number;
  frontIn: number;
  rearIn: number;
  /** Economy seats across, and the aisles of an economy row (the fuselage's width). */
  economyAbreast: number;
  aisles: number;
  sections: SeatMapSection[];
  rows: SeatRow[];
  monuments: Monument[];
  /** Doors and emergency exits (inches from the front of the seating area). */
  exits: { y: number; kind: 'door' | 'overwing' }[];
  /** Inches still free behind the last row (negative = the layout is too long). */
  freeIn: number;
}

const wide = (type: AircraftType) => type.category === 'widebody';

/** Seats per block between aisles for `n` seats across. */
export function seatGroups(type: AircraftType, product: SeatProduct, n: number): number[] {
  if (n <= 0) return [];
  if (wide(type)) {
    if (product === 'flat' || product === 'suite' || product === 'door') return n >= 4 ? [1, n - 2, 1] : n === 3 ? [1, 1, 1] : [1, 1];
    if (product === 'angled' && n === 5) return [2, 1, 2];
    const byN: Record<number, number[]> = { 4: [1, 2, 1], 5: [2, 1, 2], 6: [2, 2, 2], 7: [2, 3, 2], 8: [2, 4, 2], 9: [3, 3, 3], 10: [3, 4, 3], 11: [3, 5, 3] };
    return byN[n] ?? [n];
  }
  const byN: Record<number, number[]> = { 1: [1], 2: [1, 1], 3: [1, 2], 4: [2, 2], 5: [2, 3], 6: [3, 3] };
  return byN[n] ?? [n];
}

/** A row's blocks and blocked seats: European business shows the economy row with its middle seats kept free. */
function rowShape(type: AircraftType, product: SeatProduct): { groups: number[]; blocked: number[] } {
  const n = abreast(type, product);
  if (product === 'euro') {
    const y = economyAbreast(type);
    const groups = seatGroups(type, 'economy', y);
    const blocked: number[] = [];
    let i = 0;
    for (const g of groups) {
      if (g === 3) blocked.push(i + 1);
      i += g;
    }
    if (y - blocked.length === n) return { groups, blocked };
  }
  return { groups: seatGroups(type, product, n), blocked: [] };
}

/** Galley and toilet zone at each end of the cabin (inches). */
const endZone = (type: AircraftType) => (wide(type) ? 110 : type.category === 'narrowbody' ? 70 : type.seats.max > 40 ? 45 : 25);

/** The whole map of a layout on an aircraft type. */
export function seatMap(type: AircraftType, cabin: CabinLayout): SeatMapGeo {
  const lengthIn = cabinLengthIn(type);
  const zone = endZone(type);
  const y = economyAbreast(type);
  const sections: SeatMapSection[] = [];
  const rows: SeatRow[] = [];
  const monuments: Monument[] = [
    { kind: 'galley', y: -zone, length: zone * 0.55 },
    { kind: 'lav', y: -zone * 0.45, length: zone * 0.45 },
  ];
  let at = 0;
  let number = 1;
  const list = cabin.filter((s) => s.seats > 0);
  list.forEach((s, i) => {
    const n = Math.max(1, abreast(type, s.product));
    const count = rowsOf(type, s);
    const shape = rowShape(type, s.product);
    const start = at;
    for (let r = 0; r < count; r++) {
      const seats = r === count - 1 ? s.seats - (count - 1) * n : n;
      rows.push({ row: number++, cls: s.cls, product: s.product, y: at, pitch: s.pitch, groups: shape.groups, seats, blocked: shape.blocked });
      at += s.pitch;
    }
    sections.push({ cls: s.cls, product: s.product, pitch: s.pitch, seats: s.seats, rows: count, start, end: at });
    if (i < list.length - 1) {
      const d = dividerIn(s);
      // Behind a premium cabin: a galley on wide-bodies, a toilet/closet block on narrow ones; a curtain for euro business.
      monuments.push(d === 0 ? { kind: 'curtain', y: at, length: 0 } : { kind: wide(type) ? 'galley' : 'divider', y: at, length: d });
      at += d;
    }
  });
  const end = Math.max(at, lengthIn);
  monuments.push({ kind: 'lav', y: end, length: zone * 0.45 }, { kind: 'galley', y: end + zone * 0.45, length: zone * 0.55 });
  // Doors at both ends; over-wing exits on narrow-bodies, more doors along wide-bodies.
  const exits: SeatMapGeo['exits'] = [
    { y: -zone * 0.5, kind: 'door' },
    { y: end + zone * 0.5, kind: 'door' },
  ];
  if (wide(type)) for (const f of type.seats.max >= 400 ? [0.27, 0.52, 0.76] : [0.33, 0.64]) exits.push({ y: lengthIn * f, kind: 'door' });
  else if (type.category === 'narrowbody') for (const f of type.seats.max >= 150 ? [0.4, 0.44] : [0.43]) exits.push({ y: lengthIn * f, kind: 'overwing' });
  const aisles = Math.max(0, seatGroups(type, 'economy', y).length - 1);
  return { lengthIn, frontIn: zone, rearIn: zone, economyAbreast: y, aisles, sections, rows, monuments, exits, freeIn: lengthIn - usedLengthIn(type, cabin) };
}

// ─── Edits made on the map ─────────────────────────────────────────────────────

const rowSeats = (type: AircraftType, s: Pick<CabinSection, 'product'>) => Math.max(1, abreast(type, s.product));

/** Refills the last class with as many rows as fit (at its pitch, within the exit limit), at least one. */
export function refillLast(type: AircraftType, cabin: CabinLayout): CabinLayout {
  const list = cabin.filter((s) => s.seats > 0).map((s) => ({ ...s }));
  if (!list.length) return list;
  const last = list[list.length - 1]!;
  const front = list.slice(0, -1);
  const used = usedLengthIn(type, front) + (front.length ? dividerIn(front[front.length - 1]!) : 0);
  const n = rowSeats(type, last);
  const byLength = Math.floor((cabinLengthIn(type) - used) / last.pitch);
  const byExits = Math.floor((type.seats.max - totalSeats(front)) / n);
  last.seats = Math.max(1, Math.min(byLength, byExits)) * n;
  return list;
}

/** A class with this many rows; the last class takes up or gives back the length. */
export function withRows(type: AircraftType, cabin: CabinLayout, cls: CabinClass, rows: number): CabinLayout {
  const list = cabin.map((s) => (s.cls === cls ? { ...s, seats: Math.max(1, Math.round(rows)) * rowSeats(type, s) } : s));
  return list[list.length - 1]?.cls === cls ? clampLast(type, list) : refillLast(type, list);
}

/** A class at this pitch (within its product's range); the last class takes up or gives back the length. */
export function withPitch(type: AircraftType, cabin: CabinLayout, cls: CabinClass, pitch: number): CabinLayout {
  const list = cabin.map((s) => {
    if (s.cls !== cls) return s;
    const [lo, hi] = PRODUCTS[s.product].pitch;
    return { ...s, pitch: Math.min(hi, Math.max(lo, Math.round(pitch))) };
  });
  return refillLast(type, list);
}

/** The last class cut back to what fits (its own rows changed by hand). */
function clampLast(type: AircraftType, cabin: CabinLayout): CabinLayout {
  const list = cabin.map((s) => ({ ...s }));
  const last = list[list.length - 1]!;
  const n = rowSeats(type, last);
  while (last.seats > n && (usedLengthIn(type, list) > cabinLengthIn(type) || totalSeats(list) > type.seats.max)) last.seats -= n;
  return list;
}

/** Rows of a class that the cabin's free length would still hold at its pitch. */
export const rowsFree = (geo: SeatMapGeo, pitch: number): number => Math.max(0, Math.floor(geo.freeIn / pitch));
