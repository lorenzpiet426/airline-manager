// Fleet groundings and engine inspections (2026-12-13). Authorities ground a whole type (the 737 MAX in 2019–21, the 787
// in 2013), or engine problems take part of a fleet off the line for months (Pratt & Whitney's GTF from 2023, the 787's
// Trent 1000 in 2018–20). Real events on their dates (data/groundings.ts), random ones at about the real rate after the
// real data ends (the same for every game with the same seed). Each aircraft of a type with a choice of engines has its
// engine (chosen when ordering, otherwise the one it came with). Grounded aircraft don't fly (ops control covers with
// spares or wet leases, or the flights are cancelled); deliveries of a grounded type wait; the manufacturer pays part of
// the loss back; rival airlines flying the type fly less.
import {
  AIRLINE_ENGINES,
  COMPENSATION_RENT_DAYS,
  ENGINE_MAKERS,
  ENGINE_SHARE,
  INSPECTION_BLOCK_DAYS,
  RANDOM_FAMILIES,
  RANDOM_GROUNDINGS,
  REAL_GROUNDINGS,
  RIVAL_COVER,
  type RealGrounding,
} from '../data/groundings';
import { aircraftTypeById, type AircraftType } from '../data/aircraft';
import { book, postMessage, schedule } from './core';
import { bookPnl } from './fleet';
import { typicalRentUsd } from './market';
import { money } from './money';
import type { Aircraft, Airline, GameState } from './state';
import { MINUTES_PER_DAY, simTime, startOfDay, startOfWeek, toDate, type SimTime } from './time';
import type { EngineWorld } from './world';
import { REAL_DATA_END } from './worldEvents';

const DAY = MINUTES_PER_DAY;

export interface Grounding {
  id: string;
  kind: 'grounding' | 'inspection';
  types: string[];
  engine?: string;
  start: SimTime;
  end: SimTime;
  share: number;
  steps?: [SimTime, number][];
  countries?: string[];
  endIn?: Record<string, SimTime>;
  compensation: number;
  holdsDeliveries?: boolean;
  maker: string;
  /** Random ones (after the real data): what they are about, for the texts. */
  random?: boolean;
}

const day = (s: string): SimTime => {
  const [y, m, d] = s.split('-').map(Number);
  return simTime(y!, m!, d!);
};

const fromReal = ({ steps, endIn, ...g }: RealGrounding): Grounding => ({
  ...g,
  start: day(g.start),
  end: day(g.end),
  ...(steps ? { steps: steps.map(([s, v]) => [day(s), v] as [SimTime, number]) } : {}),
  ...(endIn ? { endIn: Object.fromEntries(Object.entries(endIn).map(([c, s]) => [c, day(s)])) } : {}),
});
const REAL = REAL_GROUNDINGS.map(fromReal);

/** A stable number in [0, 1) from a text (FNV-1a). */
export function unit(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  // Final mix (MurmurHash3), so texts differing only at the end give unrelated numbers.
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** The engines a type can have ("LEAP-1A / PW1100G" → two). */
export const engineOptions = (type: AircraftType): string[] => type.engines.split(' / ').map((e) => e.trim()).filter(Boolean);

/** Share of a type's fleet with this engine. */
export function engineShare(type: AircraftType, engine: string): number {
  const options = engineOptions(type);
  if (options.length <= 1) return 1;
  return ENGINE_SHARE[engine]?.[type.id] ?? 1 / options.length;
}

/** The engine an aircraft has: chosen when ordered, otherwise picked by the makes' shares (the same every time; one make
 * per airline and type, as airlines keep their engines common). */
export function engineOf(a: Pick<Aircraft, 'id' | 'typeId' | 'engine'> & { airlineId?: string }): string {
  const type = aircraftTypeById.get(a.typeId);
  if (!type) return '';
  const options = engineOptions(type);
  if (a.engine && options.includes(a.engine)) return a.engine;
  if (options.length <= 1) return options[0] ?? type.engines;
  let u = unit(a.airlineId ? `engine|${a.airlineId}|${a.typeId}` : `engine|${a.id}`);
  for (const e of options) {
    u -= engineShare(type, e);
    if (u < 0) return e;
  }
  return options.at(-1)!;
}

/** The maker who pays: the engine maker for engine problems, otherwise the aircraft maker. */
export function engineMaker(engine: string): string {
  return ENGINE_MAKERS.find(([p]) => engine.startsWith(p))?.[1] ?? engine;
}

/** Random groundings for a game (after the real data), the same for the same seed. */
function randomGroundings(seed: number): Grounding[] {
  const out: Grounding[] = [];
  const startYear = toDate(REAL_DATA_END).getUTCFullYear();
  const totalWeight = RANDOM_FAMILIES.reduce((n, f) => n + f.weight, 0);
  for (let year = startYear; year <= startYear + 80; year++) {
    // Poisson count with the yearly rate.
    let n = 0;
    let p = Math.exp(-RANDOM_GROUNDINGS.perYear);
    let cum = p;
    const u0 = unit(`g|${seed}|${year}`);
    while (u0 > cum && n < 4) {
      n++;
      p *= RANDOM_GROUNDINGS.perYear / n;
      cum += p;
    }
    for (let i = 0; i < n; i++) {
      const r = (k: string) => unit(`g|${seed}|${year}|${i}|${k}`);
      let w = r('family') * totalWeight;
      const family = RANDOM_FAMILIES.find((f) => (w -= f.weight) < 0) ?? RANDOM_FAMILIES[0]!;
      const types = family.types.filter((id) => {
        const t = aircraftTypeById.get(id);
        return t && t.built[0] <= year && (t.built[1] === null || t.built[1] >= year - 20);
      });
      if (!types.length) continue;
      const start = Math.max(REAL_DATA_END + DAY, simTime(year, 1, 1) + Math.floor(r('start') * 365) * DAY);
      const full = r('kind') < RANDOM_GROUNDINGS.groundingShare;
      const id = `rnd_${year}_${i}`;
      if (full) {
        const [lo, hi] = RANDOM_GROUNDINGS.groundingDays;
        const days = Math.round(lo + (hi - lo) * r('days') ** 2);
        out.push({ id, kind: 'grounding', types, start, end: start + days * DAY, share: 1, compensation: RANDOM_GROUNDINGS.compensation.grounding, holdsDeliveries: true, maker: family.maker, random: true });
      } else {
        const type = aircraftTypeById.get(types[0]!)!;
        const options = engineOptions(type);
        const engine = options[Math.floor(r('engine') * options.length)] ?? options[0]!;
        const [lo, hi] = RANDOM_GROUNDINGS.inspectionDays;
        const [slo, shi] = RANDOM_GROUNDINGS.inspectionShare;
        const days = Math.round(lo + (hi - lo) * r('days'));
        out.push({
          id, kind: 'inspection', types, ...(options.length > 1 ? { engine } : {}), start, end: start + days * DAY, share: slo + (shi - slo) * r('share'),
          compensation: RANDOM_GROUNDINGS.compensation.inspection, maker: engineMaker(engine), random: true,
        });
      }
    }
  }
  return out;
}

const cache = new Map<number, Grounding[]>();
/** Every grounding of a game: the real ones and its random ones. */
export function groundingsOf(state: Pick<GameState, 'seed'>): Grounding[] {
  let list = cache.get(state.seed);
  if (!list) cache.set(state.seed, (list = [...REAL, ...randomGroundings(state.seed)]));
  return list;
}

export const groundingById = (state: Pick<GameState, 'seed'>, id: string): Grounding | undefined => groundingsOf(state).find((g) => g.id === id);

/** When it ends for airlines of a country (some authorities let the type fly earlier or later). */
export const endFor = (g: Grounding, country: string | null | undefined): SimTime => (country ? g.endIn?.[country] : undefined) ?? g.end;

/** Share of the matching fleet on the ground at a time (0 when not running there). */
export function shareAt(g: Grounding, t: SimTime, country: string | null | undefined): number {
  if (t < g.start || t >= endFor(g, country)) return 0;
  if (g.countries && (!country || !g.countries.includes(country))) return 0;
  if (!g.steps) return g.share;
  let s = g.steps[0]![1];
  for (const [at, v] of g.steps) if (at <= t) s = v;
  return s;
}

/** Does it hit this type (and engine)? */
export const hits = (g: Grounding, typeId: string, engine: string): boolean => g.types.includes(typeId) && (!g.engine || engine.startsWith(g.engine));

/** The grounding an aircraft falls under on a day, if any (in a rolling inspection, its turn comes for a while). */
export function groundingFor(state: Pick<GameState, 'seed'>, a: Pick<Aircraft, 'id' | 'typeId' | 'engine'> & { airlineId?: string }, t: SimTime, country: string | null | undefined): Grounding | null {
  const engine = engineOf(a);
  for (const g of groundingsOf(state)) {
    if (!hits(g, a.typeId, engine)) continue;
    const share = shareAt(g, t, country);
    if (share <= 0) continue;
    if (share >= 1) return g;
    const block = Math.floor((t - g.start) / (INSPECTION_BLOCK_DAYS * DAY));
    if (unit(`${g.id}|${a.id}|${block}`) < share) return g;
  }
  return null;
}

/** Until when an aircraft is expected to stay on the ground: the end of the grounding, or of its turn in a rolling
 * engine inspection. */
export function groundedUntil(g: Grounding, t: SimTime, country: string | null | undefined): SimTime {
  const end = endFor(g, country);
  if (shareAt(g, t, country) >= 1) return end;
  const block = Math.floor((t - g.start) / (INSPECTION_BLOCK_DAYS * DAY));
  return Math.min(end, g.start + (block + 1) * INSPECTION_BLOCK_DAYS * DAY);
}

const countryOf = (world: EngineWorld, airline: Airline | undefined) => (airline ? (world.airportById.get(airline.hubId)?.country ?? null) : null);

/** A new aircraft of a grounded type waits for the end (the factory doesn't deliver): the day it may come, or null. */
export function deliveryHold(state: GameState, world: EngineWorld, a: Aircraft): SimTime | null {
  const country = countryOf(world, state.airlines[a.airlineId]);
  for (const g of groundingsOf(state)) {
    if (!g.holdsDeliveries || !g.types.includes(a.typeId)) continue;
    if (shareAt(g, state.time, country) > 0) return endFor(g, country) + 14 * DAY;
  }
  return null;
}

/** Holds a delivery: the aircraft comes later (message), the delivery event moved. */
export function holdDelivery(state: GameState, world: EngineWorld, a: Aircraft): boolean {
  const until = deliveryHold(state, world, a);
  if (until === null || until <= state.time) return false;
  a.deliveryAt = until;
  schedule(state, { at: until, kind: 'delivery', aircraftId: a.id });
  postMessage(state, { airlineId: a.airlineId, kind: 'deliveryHeld', level: 'caution', params: { registration: a.registration, until } });
  return true;
}

/** What the manufacturer pays per aircraft-day on the ground (USD). */
export function compensationPerDayUsd(state: GameState, typeId: string): number {
  const type = aircraftTypeById.get(typeId);
  if (!type) return 0;
  const year = toDate(state.time).getUTCFullYear();
  return (typicalRentUsd(type, 8, year) / 30) * COMPENSATION_RENT_DAYS;
}

/**
 * Every day: aircraft go onto and come off the ground (messages per airline and grounding), aircraft-days are counted,
 * the manufacturer pays at the end and every quarter while it lasts; world news when a grounding starts or ends; on
 * Mondays the rivals' share of grounded fleet.
 */
export function groundingsDailyStep(state: GameState, world: EngineWorld): void {
  const today = startOfDay(state.time);
  const list = groundingsOf(state);
  for (const g of list) {
    if (g.start === today) postMessage(state, { airlineId: null, kind: 'groundingNews', level: 'caution', params: { id: g.id, ...nameParams(g) } });
    else if (g.end === today) postMessage(state, { airlineId: null, kind: 'groundingOverNews', level: 'info', params: { id: g.id, ...nameParams(g) } });
  }
  const started = new Map<string, number>();
  const ended = new Map<string, number>();
  const bump = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  for (const a of Object.values(state.aircraft)) {
    if (a.status !== 'active') {
      delete a.grounding;
      continue;
    }
    const airline = state.airlines[a.airlineId];
    // A taken-over airline's aircraft have the engines it really chose.
    if (!a.engine && airline?.realId && AIRLINE_ENGINES[airline.realId]) {
      const type = aircraftTypeById.get(a.typeId);
      const chosen = type && engineOptions(type).find((e) => e.startsWith(AIRLINE_ENGINES[airline.realId!]!));
      if (chosen && engineOptions(type!).length > 1) a.engine = chosen;
    }
    const g = groundingFor(state, a, today, countryOf(world, airline));
    if (g) {
      if (a.grounding?.id !== g.id) {
        a.grounding = { id: g.id, since: today };
        bump(started, `${a.airlineId}|${g.id}`);
      }
      if (airline) {
        const r = ((airline.groundings ??= {})[g.id] ??= { days: 0, paidDays: 0 });
        r.days += 1;
        r.usd = (r.usd ?? 0) + compensationPerDayUsd(state, a.typeId) * g.compensation;
      }
    } else if (a.grounding) {
      bump(ended, `${a.airlineId}|${a.grounding.id}`);
      delete a.grounding;
    }
  }
  for (const [key, count] of started) {
    const [airlineId, id] = key.split('|') as [string, string];
    const g = list.find((x) => x.id === id)!;
    const airline = state.airlines[airlineId];
    postMessage(state, { airlineId, kind: 'groundingStarted', level: 'warning', params: { id, count, until: endFor(g, countryOf(world, airline)), ...nameParams(g) } });
  }
  for (const [key, count] of ended) {
    const [airlineId, id] = key.split('|') as [string, string];
    const g = list.find((x) => x.id === id);
    if (g) postMessage(state, { airlineId, kind: 'groundingEnded', level: 'normal', params: { id, count, ...nameParams(g) } });
  }
  // The manufacturer pays: when the grounding is over, and each quarter while it lasts.
  const quarter = toDate(today);
  const quarterStart = quarter.getUTCDate() === 1 && quarter.getUTCMonth() % 3 === 0;
  for (const airline of Object.values(state.airlines)) {
    for (const [id, r] of Object.entries(airline.groundings ?? {})) {
      const g = list.find((x) => x.id === id);
      const owed = (r.usd ?? 0) - (r.paidUsd ?? 0);
      if (!g || owed < 1 || g.compensation <= 0) continue;
      const over = today >= endFor(g, countryOf(world, airline));
      if (!over && !quarterStart) continue;
      const paid = book(state, airline.id, 'manufacturer', money(Math.round(owed), 'USD')).amount;
      bookPnl(state, airline.id, 'manufacturer', -paid);
      r.paidUsd = (r.paidUsd ?? 0) + owed;
      postMessage(state, { airlineId: airline.id, kind: 'groundingCompensation', level: 'normal', params: { id, amount: paid, currency: airline.currency, days: r.days - r.paidDays, maker: g.maker, ...nameParams(g) } });
      r.paidDays = r.days;
    }
  }
  if (startOfWeek(state.time) === state.time) rivalGroundings(state, world);
}

/** Texts of a grounding: real ones by id; random ones by their type and engine. */
export function nameParams(g: Grounding): Record<string, string> {
  if (!g.random) return { name: g.id };
  const type = aircraftTypeById.get(g.types[0]!);
  return { name: g.kind === 'grounding' ? 'randomGrounding' : 'randomInspection', type: type?.name ?? g.types[0]!, engine: g.engine ?? type?.engines ?? '' };
}

/** Mondays: the share of each rival's fleet on the ground (less the part they cover with wet leases and spares). */
export function rivalGroundings(state: GameState, world: EngineWorld): void {
  const ai = state.ai;
  const real = world.realAirlines;
  if (!ai || !real) return;
  const active = groundingsOf(state).filter((g) => state.time >= g.start && state.time < Math.max(g.end, ...Object.values(g.endIn ?? {})));
  if (!active.length) {
    if (ai.grounded) delete ai.grounded;
    return;
  }
  const out: Record<string, number> = {};
  for (const airline of real.byId.values()) {
    const fleet = airline.fleet.filter((f) => f.inService > 0);
    const total = fleet.reduce((n, f) => n + f.inService, 0);
    if (!total) continue;
    const country = airline.hubs[0] ? (world.airportById.get(airline.hubs[0])?.country ?? airline.country) : airline.country;
    let down = 0;
    for (const f of fleet) {
      const type = aircraftTypeById.get(f.type);
      if (!type) continue;
      for (const g of active) {
        if (!g.types.includes(f.type)) continue;
        const share = shareAt(g, state.time, country);
        if (share <= 0) continue;
        const chosen = AIRLINE_ENGINES[airline.id];
        const withEngine = !g.engine ? 1 : chosen ? (chosen.startsWith(g.engine) ? 1 : engineOptions(type).some((e) => e.startsWith(chosen)) ? 0 : engineShare(type, g.engine)) : engineOptions(type).filter((e) => e.startsWith(g.engine!)).reduce((n, e) => n + engineShare(type, e), 0);
        down += f.inService * withEngine * share;
        break;
      }
    }
    const lost = (down / total) * (1 - RIVAL_COVER);
    if (lost >= 0.005) out[airline.id] = Math.min(0.8, lost);
  }
  ai.grounded = out;
}
