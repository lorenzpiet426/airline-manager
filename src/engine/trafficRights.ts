// Traffic rights (Phase 12.1): an airline may fly between two countries only where an agreement lets it.
//
// - At home: domestic flights. Abroad: cabotage (flights inside another country) is not allowed, except inside the
//   European single aviation market, whose airlines fly anywhere in it.
// - From the home country (or, for single-market airlines, from a base in another member state, which designates them
//   like its own airlines): the agreement between the two countries. Open skies (US agreements, MALIAT, Australia–New
//   Zealand, the EU single market and EU–US) let any of their airlines fly as often as they like. Everywhere else a
//   bilateral agreement (modelled): each side designates a limited number of airlines and may fly a limited number of
//   flights a week; a new airline applies for a designation, which the other government grants if a place is free.
// - Between two foreign countries (the second leg of a freighter route with a stop): fifth freedom, only where the home
//   country has open skies with both; freighters of a US partner with "all-cargo 7th freedom" may fly between the US and
//   any third country.
// - Existing routes keep their rights when a game first meets these rules (grandfathered), at their present flights.
// - AI airlines' networks are real (or modelled from real ones) and need no check.

import { pairsByRoute } from './schedule';
import { inSingleMarket } from '../data/aviationMarkets';
import { demandIndex } from '../data/economyHistory';
import { ALLIED, faresFreeFrom, fractionalYearOf, GERMAN_REUNIFICATION, sameStateAs, stateOf, WEST_BERLIN } from '../data/eras';
import { HOLIDAY_AIRPORTS } from '../data/charter';
import { ANZ_SAM_FROM, anyNumberDesignated, BILATERAL, charterFree, EU_UK_FROM, EU_US_FROM, MALIAT, US_OPEN_SKIES } from '../data/trafficRights';
import type { Airport } from '../data/types';
import { postMessage } from './core';
import type { RealAirline, RealAirlines } from './realAirlines';
import type { Airline, GameState, Route } from './state';
import { seedOf } from './timetable';
import { toDate, type SimTime } from './time';
import type { EngineWorld } from './world';
import { closureAt } from './worldEvents';

const DAY = 1440;

export type RightsKind = 'domestic' | 'singleMarket' | 'openSkies' | 'bilateral';
export type Agreement = 'domestic' | 'singleMarket' | 'euUs' | 'euUk' | 'usOpenSkies' | 'maliat' | 'anzSam' | 'holidayCharter' | 'bilateral';
export type RightsError = 'cabotage' | 'fifthFreedom' | 'noDesignation' | 'designationPending' | 'flightBan' | 'dividedGermany';

export interface LegRights {
  kind: RightsKind;
  agreement: Agreement;
  /** The countries of the agreement (raw ISO codes): the airline's side first. */
  side: string;
  other: string;
  /** Freedom of the air used: 3/4 = from/to the airline's side, 5 = between two foreign countries on the way, 7 = all-cargo
   * between two foreign countries, 8 = inside a foreign single-market country. */
  freedom: 3 | 5 | 7 | 8;
  since?: string;
}

export interface Designation {
  status: 'granted' | 'pending' | 'refused';
  /** Applied / decided. */
  at: SimTime;
  decideAt?: SimTime;
  /** Granted with the routes flying when the rules came in: their weekly flights at that time stay allowed. */
  historic?: number;
  /** Designated airlines of that side when refused (names for the message). */
  holders?: string[];
}

export interface AirlineRights {
  /** Key "side|other" (ISO codes). */
  designations: Record<string, Designation>;
  /** Existing routes were grandfathered. */
  checked?: boolean;
}

const isoDay = (time: SimTime) => toDate(time).toISOString().slice(0, 10);
const key = (side: string, other: string) => `${side}|${other}`;

// ─── Agreements between two countries ──────────────────────────────────────────

function usOpen(country: string, day: string): string | null {
  const own = US_OPEN_SKIES[country];
  if (own && own[0] <= day) return own[0];
  // The EU–US agreement covers every EU state, also those that joined later.
  if (day >= EU_US_FROM && inSingleMarket(country, day) && !['NO', 'IS', 'CH'].includes(country)) return EU_US_FROM;
  return null;
}

/** The agreement between two countries (raw ISO codes) on a day. */
export function agreementBetween(a: string, b: string, day: string): { agreement: Agreement; since?: string } {
  if (a === b) return { agreement: 'domestic' };
  if (inSingleMarket(a, day) && inSingleMarket(b, day)) return { agreement: 'singleMarket' };
  // EU–UK since Brexit (Trade and Cooperation Agreement): third and fourth freedoms without limits.
  if ((a === 'GB' || b === 'GB') && day >= EU_UK_FROM) {
    const eu = a === 'GB' ? b : a;
    if (inSingleMarket(eu, day) && !['NO', 'IS', 'CH'].includes(eu)) return { agreement: 'euUk', since: EU_UK_FROM };
  }
  if (a === 'US' || b === 'US') {
    const partner = a === 'US' ? b : a;
    const since = usOpen(partner, day);
    if (since) return { agreement: since === EU_US_FROM && !US_OPEN_SKIES[partner] ? 'euUs' : 'usOpenSkies', since };
  }
  const ma = MALIAT[a];
  const mb = MALIAT[b];
  if (ma && mb && ma <= day && mb <= day) return { agreement: 'maliat', since: ma > mb ? ma : mb };
  if (((a === 'AU' && b === 'NZ') || (a === 'NZ' && b === 'AU')) && day >= ANZ_SAM_FROM) return { agreement: 'anzSam', since: ANZ_SAM_FROM };
  return { agreement: 'bilateral' };
}

const isOpen = (a: Agreement) => a !== 'bilateral';

/** All-cargo 7th freedom: the side's freighters may fly between the US and third countries. */
function cargoSeventh(side: string, day: string): boolean {
  const us = US_OPEN_SKIES[side];
  return !!us && us[1] && us[0] <= day;
}

const holidayAirports = new Set([...HOLIDAY_AIRPORTS.summer, ...HOLIDAY_AIRPORTS.winter]);
/** A holiday airline's flights between its country and a holiday airport: charters, no designation needed (2026-12-27). */
const holidayCharter = (leisure: boolean, a: Airport, b: Airport, side: string, other: string, day: string): boolean =>
  leisure && (holidayAirports.has(a.id) || holidayAirports.has(b.id)) && charterFree(side, other, day);

// ─── One leg ───────────────────────────────────────────────────────────────────

function dividedGermany(home: string, a: Airport, b: Airport, date: Date): boolean {
  if (date.toISOString().slice(0, 10) >= GERMAN_REUNIFICATION) return false;
  if ((WEST_BERLIN.has(a.id) || WEST_BERLIN.has(b.id)) && !ALLIED.has(home)) return true;
  return a.country === 'DE' && b.country === 'DE' && stateOf('DE', a.id, date) !== stateOf('DE', b.id, date);
}

/**
 * The rights for one leg of a route of `airline`. `fromStation`: the leg starts at the route's origin (the hub or a
 * base); else it is the second leg of a route with a stop.
 */
export function legRights(
  state: GameState,
  world: EngineWorld,
  airline: Airline,
  from: Airport,
  to: Airport,
  opts: { fromStation: boolean; freight?: boolean; time?: SimTime },
): LegRights | { error: RightsError } {
  const time = opts.time ?? state.time;
  const date = toDate(time);
  const day = isoDay(time);
  const hub = world.airportById.get(airline.hubId);
  if (!hub) return { error: 'cabotage' };
  // Flight bans between two countries (e.g. EU–Russia since 2022): no new flights while they last.
  for (const [x, y] of [[from, to], [to, from]] as const) {
    if (closureAt(state, x, time, y).events.some((e) => e.kind === 'flightBan')) return { error: 'flightBan' };
  }
  const home = hub.country;
  const homeState = stateOf(hub.country, hub.id, date);
  const sa = stateOf(from.country, from.id, date);
  const sb = stateOf(to.country, to.id, date);
  const single = (c: string) => inSingleMarket(c, day);
  // Divided Germany (until 3 October 1990): West Berlin only for the Allies' airlines, no flights between the two states.
  if (dividedGermany(home, from, to, date)) return { error: 'dividedGermany' };
  // Inside one country.
  if (sa === sb) {
    if (sa === homeState) return { kind: 'domestic', agreement: 'domestic', side: home, other: home, freedom: 3 };
    if (single(from.country) && single(home)) return { kind: 'singleMarket', agreement: 'singleMarket', side: home, other: from.country, freedom: 8 };
    return { error: 'cabotage' };
  }
  // Inside the single market (any of its airlines, anywhere in it).
  if (single(home) && single(from.country) && single(to.country)) {
    return { kind: 'singleMarket', agreement: 'singleMarket', side: home, other: from.country === home ? to.country : from.country, freedom: from.country === home || to.country === home ? 3 : 5 };
  }
  // Which state designates the airline for this leg: home, or the single-market state of its base.
  let side: string | null = null;
  let otherAp: Airport | null = null;
  if (sa === homeState) [side, otherAp] = [home, to];
  else if (sb === homeState) [side, otherAp] = [home, from];
  else if (opts.fromStation && single(from.country) && single(home)) [side, otherAp] = [from.country, to];
  if (side && otherAp) {
    const other = otherAp.country;
    const { agreement, since } = agreementBetween(side, other, day);
    if (isOpen(agreement)) return { kind: agreement === 'domestic' ? 'domestic' : agreement === 'singleMarket' ? 'singleMarket' : 'openSkies', agreement, side, other, freedom: 3, ...(since && { since }) };
    if (!opts.freight && holidayCharter(airline.business?.model === 'leisure', from, to, side, other, day)) {
      return { kind: 'openSkies', agreement: 'holidayCharter', side, other, freedom: 3 };
    }
    const d = airline.rights?.designations[key(side, other)];
    if (d?.status === 'granted') return { kind: 'bilateral', agreement: 'bilateral', side, other, freedom: 3 };
    return { error: d?.status === 'pending' ? 'designationPending' : 'noDesignation' };
  }
  // Between two foreign countries: fifth freedom where home has open skies with both, all-cargo 7th with the US.
  const ga = agreementBetween(home, from.country, day);
  const gb = agreementBetween(home, to.country, day);
  const fifth = (g: Agreement) => isOpen(g) && g !== 'euUk';
  if (fifth(ga.agreement) && fifth(gb.agreement)) return { kind: 'openSkies', agreement: gb.agreement, side: home, other: to.country, freedom: 5 };
  if (opts.freight && (from.country === 'US' || to.country === 'US') && cargoSeventh(home, day)) {
    return { kind: 'openSkies', agreement: 'usOpenSkies', side: home, other: from.country === 'US' ? to.country : from.country, freedom: 7 };
  }
  return { error: 'fifthFreedom' };
}

/** All legs of a route (origin → [via →] destination). */
export function routeLegs(world: EngineWorld, originId: string, destinationId: string, viaId?: string): [Airport, Airport, boolean][] {
  const o = world.airportById.get(originId);
  const d = world.airportById.get(destinationId);
  if (!o || !d) return [];
  const v = viaId ? world.airportById.get(viaId) : undefined;
  return v ? [[o, v, true], [v, d, false]] : [[o, d, true]];
}

/** The first problem with the rights for a new route, or null when it may fly. */
export function routeRightsProblem(
  state: GameState,
  world: EngineWorld,
  airline: Airline,
  originId: string,
  destinationId: string,
  opts: { viaId?: string; freight?: boolean } = {},
): RightsError | null {
  for (const [a, b, fromStation] of routeLegs(world, originId, destinationId, opts.viaId)) {
    const r = legRights(state, world, airline, a, b, { fromStation, ...(opts.freight && { freight: true }) });
    if ('error' in r) return r.error;
  }
  return null;
}

// ─── Bilateral agreements: who flies how much today ────────────────────────────

interface PairFlights {
  /** Weekly flights by airline, per side (airline country). */
  bySide: Map<string, Map<string, number>>;
  total: number;
}
const indexCache = new WeakMap<RealAirlines, Map<string, PairFlights>>();

/** Real airlines' weekly flights between two countries, by airline and side (airlines of other countries left out). */
function pairIndex(world: EngineWorld): Map<string, PairFlights> {
  const real = world.realAirlines;
  if (!real) return new Map();
  const cached = indexCache.get(real);
  if (cached) return cached;
  const out = new Map<string, PairFlights>();
  for (const airline of real.byId.values()) {
    const c = airline.country;
    if (!c) continue;
    for (const r of real.routesOf(airline.id)) {
      if (r.charter) continue;
      const a = world.airportById.get(r.a);
      const b = world.airportById.get(r.b);
      if (!a || !b || a.country === b.country) continue;
      if (a.country !== c && b.country !== c) continue;
      const weekly = Math.max(r.weeklyAB ?? BILATERAL.unknownWeekly, r.weeklyBA ?? BILATERAL.unknownWeekly);
      const k = [a.country, b.country].sort().join('|');
      let p = out.get(k);
      if (!p) out.set(k, (p = { bySide: new Map(), total: 0 }));
      let side = p.bySide.get(c);
      if (!side) p.bySide.set(c, (side = new Map()));
      side.set(airline.id, (side.get(airline.id) ?? 0) + weekly);
      p.total += weekly;
    }
  }
  indexCache.set(real, out);
  return out;
}

/** Flights the AI's airlines opened (+) or gave up (−) between countries in this game, by "A|B" (sorted countries). */
const aiIndexCache = new WeakMap<GameState, { time: SimTime; n: number; byPair: Map<string, { id: string; country: string; weekly: number }[]> }>();
function aiFlights(state: GameState, world: EngineWorld): Map<string, { id: string; country: string; weekly: number }[]> {
  const entries = state.ai?.routes ?? {};
  const n = Object.keys(entries).length;
  const cached = aiIndexCache.get(state);
  if (cached && cached.time === state.time && cached.n === n) return cached.byPair;
  const byPair = new Map<string, { id: string; country: string; weekly: number }[]>();
  for (const [k, r] of Object.entries(entries)) {
    if (!r.added && !r.closed) continue;
    const [id, x, y] = k.split('|') as [string, string, string];
    const country = world.realAirlines?.byId.get(id)?.country;
    const a = world.airportById.get(x);
    const b = world.airportById.get(y);
    if (!country || !a || !b || a.country === b.country || (a.country !== country && b.country !== country)) continue;
    // A closed route the game opened itself is simply gone; a closed real one is taken off the real network below.
    if (r.closed && r.added) continue;
    let weekly = Math.max(r.weeklyAB, r.weeklyBA);
    if (r.closed) {
      const was = world.realAirlines!.routesOf(id).find((q) => (q.a === x && q.b === y) || (q.a === y && q.b === x));
      if (!was || was.charter) continue;
      weekly = -Math.max(was.weeklyAB ?? BILATERAL.unknownWeekly, was.weeklyBA ?? BILATERAL.unknownWeekly);
    }
    const p = [a.country, b.country].sort().join('|');
    (byPair.get(p) ?? byPair.set(p, []).get(p)!).push({ id, country, weekly });
  }
  aiIndexCache.set(state, { time: state.time, n, byPair });
  return byPair;
}

/**
 * Who flies how much between two states now (2026-12-27): the real networks plus what the game's airlines opened or gave
 * up, countries that were one state counted together (the Soviet Union), and today's frequencies scaled to the air travel
 * of the year (Vienna–Zurich had about a third of today's flights in 1990).
 */
function flightsBetween(state: GameState, world: EngineWorld, side: string, other: string): PairFlights {
  const date = toDate(state.time);
  const index = pairIndex(world);
  const ai = aiFlights(state, world);
  const sides = sameStateAs(side, date);
  const others = sameStateAs(other, date);
  const year = fractionalYearOf(date);
  const scale = Math.min(1, Math.sqrt(demandIndex(side, year) * demandIndex(other, year)));
  const mine = new Map<string, number>();
  const theirs = new Map<string, number>();
  const put = (country: string, id: string, weekly: number) => {
    const m = sides.includes(country) ? mine : theirs;
    m.set(id, (m.get(id) ?? 0) + weekly * scale);
  };
  for (const s of sides) {
    for (const o of others) {
      const k = [s, o].sort().join('|');
      for (const [c, list] of index.get(k)?.bySide ?? []) for (const [id, weekly] of list) put(c, id, weekly);
      for (const x of ai.get(k) ?? []) put(x.country, x.id, x.weekly);
    }
  }
  let total = 0;
  for (const m of [mine, theirs]) {
    for (const [id, weekly] of m) {
      if (weekly < 0.25 || state.ai?.airlines[id]?.status === 'bankrupt') m.delete(id);
      else total += weekly;
    }
  }
  return { bySide: new Map([[side, mine], [other, theirs]]), total };
}

/** Airlines each side may designate, by flights a week between the two. */
function designationsFor(total: number, regulated: boolean, year: number, liberal: boolean): number {
  if (liberal) return Infinity;
  const [s1, s2] = BILATERAL.designationSteps;
  // While fares between the two countries were still fixed by governments (Europe until the third package, elsewhere
  // until 1995), so was market access: each side named one airline, two on the busiest pairs (dual designation).
  if (regulated) return total < s2 ? 1 : 2;
  return total < s1 ? (year < 1990 ? 1 : 2) : total < s2 ? (year < 1990 ? 2 : 3) : Infinity;
}

/**
 * May an AI airline open a route between two airports (2026-12-27)? Only from or to its own country, or anywhere in the
 * single market when it belongs to it; while governments still named the airlines, only where its side has a place free.
 * (Before, Ryanair opened Vienna–Leningrad in 1990.) Its real network needs no check.
 */
export function aiRightsAllow(state: GameState, world: EngineWorld, airline: RealAirline, a: Airport, b: Airport): boolean {
  const c = airline.country;
  if (!c) return true;
  const date = toDate(state.time);
  const day = isoDay(state.time);
  // British airlines' EU sisters and the other way round keep each other's bases going after Brexit.
  const single = (x: string) => inSingleMarket(x, day) || (x === 'GB' && day >= EU_UK_FROM);
  const home = stateOf(c, airline.hubs[0] ?? '', date);
  if (dividedGermany(c, a, b, date)) return false;
  const sa = stateOf(a.country, a.id, date);
  const sb = stateOf(b.country, b.id, date);
  if (sa !== home && sb !== home) return single(c) && (sa === sb ? single(a.country) : single(a.country) || single(b.country));
  if (sa === sb) return true;
  const other = sa === home ? b.country : a.country;
  if (isOpen(agreementBetween(c, other, day).agreement) || day >= faresFreeFrom(c, other) || anyNumberDesignated(c, other, day)) return true;
  if (holidayCharter(airline.model === 'charter', a, b, c, other, day)) return true;
  const p = flightsBetween(state, world, c, other);
  const mine = p.bySide.get(c)!;
  if (mine.has(airline.id)) return true;
  // The player's airlines of that side hold places too.
  const players = Object.values(state.airlines).filter((x) => x.controller === 'human' && x.rights?.designations[key(c, other)]?.status === 'granted').length;
  return mine.size + players < designationsFor(p.total, true, date.getUTCFullYear(), false);
}

export interface BilateralView {
  side: string;
  other: string;
  /** Flights a week between the two countries today (both sides' airlines). */
  total: number;
  /** Airlines each side may designate (Infinity = any number). */
  designations: number;
  /** Weekly flights each side may fly. */
  cap: number;
  /** Other airlines of the airline's side flying there today, with their weekly flights. */
  holders: { id: string; name: string; weekly: number }[];
  /** Weekly flights left to the airline (cap − the others' flights, at least what it flew when the rules came in). */
  allowed: number;
  /** The airline's own weekly flights there now (busier season). */
  used: number;
  designation?: Designation;
}

/** Flights under one agreement, countries that were one state counted together. */
function underSame(usage: Map<string, number>, side: string, other: string, date: Date): number {
  let n = 0;
  for (const s of sameStateAs(side, date)) for (const o of sameStateAs(other, date)) n += usage.get(key(s, o)) ?? 0;
  return n;
}

/** The bilateral agreement between the airline's side and another country as the game sees it. */
export function bilateralView(state: GameState, world: EngineWorld, airline: Airline, side: string, other: string): BilateralView {
  const p = flightsBetween(state, world, side, other);
  const year = toDate(state.time).getUTCFullYear();
  const total = p.total;
  const regulated = toDate(state.time).toISOString().slice(0, 10) < faresFreeFrom(side, other);
  const designations = designationsFor(total, regulated, year, anyNumberDesignated(side, other, isoDay(state.time)));
  const sideFlights = (c: string) => [...(p.bySide.get(c)?.values() ?? [])].reduce((s, x) => s + x, 0);
  const busier = Math.max(sideFlights(side), sideFlights(other));
  const cap = Math.max(BILATERAL.capMin[year < 1990 ? 0 : 1], Math.ceil((busier * BILATERAL.capHeadroom) / 7) * 7);
  const own = new Set([airline.realId, ...(airline.absorbed ?? [])].filter(Boolean) as string[]);
  const holders = [...(p.bySide.get(side)?.entries() ?? [])]
    .filter(([id]) => !own.has(id))
    .map(([id, weekly]) => ({ id, name: world.realAirlines?.byId.get(id)?.name ?? id, weekly: Math.max(1, Math.round(weekly)) }))
    .sort((a, b) => b.weekly - a.weekly);
  const others = holders.reduce((s, h) => s + h.weekly, 0);
  const designation = airline.rights?.designations[key(side, other)];
  const allowed = Math.max(0, cap - others, designation?.historic ?? 0);
  const used = underSame(rightsUsage(state, world, airline), side, other, toDate(state.time));
  return { side, other, total, designations, cap, holders, allowed, used, ...(designation && { designation }) };
}

/** Weekly flights of a route (the round trips of its timetable; Simple routes their frequency). */
function routeWeekly(pairs: readonly { days: number }[] | undefined, route: Route): number {
  let n = 0;
  for (const f of pairs ?? []) {
    let d = f.days;
    while (d) {
      n += d & 1;
      d >>= 1;
    }
  }
  return n || route.frequency || 0;
}

const usageCache = new WeakMap<GameState, { sig: string; byAirline: Map<string, Map<string, number>> }>();

/** The airline's weekly flights under each bilateral agreement ("side|other"), in its busier season. */
export function rightsUsage(state: GameState, world: EngineWorld, airline: Airline): Map<string, number> {
  const sig = `${state.time}|${state.nextId}`;
  let c = usageCache.get(state);
  if (!c || c.sig !== sig) usageCache.set(state, (c = { sig, byAirline: new Map() }));
  const hit = c.byAirline.get(airline.id);
  if (hit) return hit;
  const seasons: Record<'summer' | 'winter', Map<string, number>> = { summer: new Map(), winter: new Map() };
  const pairs = pairsByRoute(state);
  for (const r of Object.values(state.routes)) {
    if (r.airlineId !== airline.id || r.charter) continue;
    const weekly = routeWeekly(pairs.get(r.id), r);
    if (!weekly) continue;
    for (const [a, b, fromStation] of routeLegs(world, r.originId, r.destinationId, r.freight?.viaId)) {
      const lr = legRights(state, world, airline, a, b, { fromStation, ...(r.freight && { freight: true }) });
      if ('error' in lr || lr.kind !== 'bilateral') continue;
      const k = key(lr.side, lr.other);
      for (const s of ['summer', 'winter'] as const) {
        if (r.season && r.season.kind !== s) continue;
        seasons[s].set(k, (seasons[s].get(k) ?? 0) + weekly);
      }
    }
  }
  const out = new Map<string, number>();
  for (const s of ['summer', 'winter'] as const) for (const [k, v] of seasons[s]) out.set(k, Math.max(out.get(k) ?? 0, v));
  c.byAirline.set(airline.id, out);
  return out;
}

/** Usage for the cap check: computed fresh (no cache), for before/after a timetable change. */
export function usageNow(state: GameState, world: EngineWorld, airline: Airline): Map<string, number> {
  usageCache.delete(state);
  return rightsUsage(state, world, airline);
}

/** After a timetable change: the first agreement whose flights grew beyond what the airline may fly, or null. */
export function capExceeded(state: GameState, world: EngineWorld, airline: Airline, before: Map<string, number>): { side: string; other: string; allowed: number; used: number } | null {
  const after = usageNow(state, world, airline);
  for (const [k, used] of after) {
    if (used <= (before.get(k) ?? 0)) continue;
    const [side, other] = k.split('|') as [string, string];
    const v = bilateralView(state, world, airline, side, other);
    if (v.used > v.allowed) return { side, other, allowed: v.allowed, used: v.used };
  }
  return null;
}

/** For the planners (managers, start-up plans): may the airline open this route now with a few flights a week? */
export function rightsAllow(state: GameState, world: EngineWorld, airline: Airline, origin: Airport, dest: Airport, obtainable = false): boolean {
  const r = legRights(state, world, airline, origin, dest, { fromStation: true });
  if ('error' in r) {
    // No designation yet: fleet and start-up plans count the route when one can be had (a designation free, no recent
    // refusal, room under the cap); the plan applies for it when taken. Managers' route proposals need it granted.
    if (!obtainable || (r.error !== 'noDesignation' && r.error !== 'designationPending')) return false;
    const k = designationFor(state, world, airline, origin, dest);
    if (!k) return false;
    const v = bilateralView(state, world, airline, k.side, k.other);
    if (v.allowed - v.used < BILATERAL.plannerMin) return false;
    if (r.error === 'designationPending') return true;
    const d = v.designation;
    if (d?.status === 'refused' && state.time - d.at < BILATERAL.retryDays * DAY) return false;
    return v.holders.length < v.designations;
  }
  if (r.kind !== 'bilateral') return true;
  const v = bilateralView(state, world, airline, r.side, r.other);
  return v.allowed - v.used >= BILATERAL.plannerMin;
}

/** A plan's routes need designations: apply for the missing ones now. Returns the latest day an answer is due
 * (0 = everything granted already), or null when a route can't get one. */
export function applyForRoutes(state: GameState, world: EngineWorld, airline: Airline, origin: Airport, destIds: string[]): SimTime | null {
  let due = 0;
  for (const id of destIds) {
    const dest = world.airportById.get(id);
    if (!dest) continue;
    for (const [a, b] of routeLegs(world, origin.id, dest.id)) {
      const k = designationFor(state, world, airline, a, b);
      if (!k) continue;
      const rights = (airline.rights ??= { designations: {} });
      let d = rights.designations[key(k.side, k.other)];
      if (!d || d.status === 'refused') {
        if (applyDesignation(state, world, airline.id, k.side, k.other)) return null;
        d = rights.designations[key(k.side, k.other)]!;
      }
      if (d.status === 'pending') due = Math.max(due, d.decideAt ?? state.time);
    }
  }
  return due;
}

// ─── Designations ──────────────────────────────────────────────────────────────

export type DesignationError = 'notBilateral' | 'notYourSide' | 'designationExists' | 'designationRecent' | 'airlineUnknown';

/** The countries that may designate the airline: home, and the single-market states of its bases. */
export function designatingSides(world: EngineWorld, airline: Airline, time: SimTime): string[] {
  const day = isoDay(time);
  const hub = world.airportById.get(airline.hubId);
  if (!hub) return [];
  const sides = new Set([hub.country]);
  if (inSingleMarket(hub.country, day)) {
    for (const b of airline.bases ?? []) {
      const ap = world.airportById.get(b.airportId);
      if (ap && inSingleMarket(ap.country, day)) sides.add(ap.country);
    }
  }
  return [...sides];
}

/** Apply for a designation under the bilateral agreement between `side` and `other`. */
export function applyDesignation(state: GameState, world: EngineWorld, airlineId: string, side: string, other: string): DesignationError | null {
  const airline = state.airlines[airlineId];
  if (!airline) return 'airlineUnknown';
  if (!designatingSides(world, airline, state.time).includes(side)) return 'notYourSide';
  if (agreementBetween(side, other, isoDay(state.time)).agreement !== 'bilateral') return 'notBilateral';
  const rights = (airline.rights ??= { designations: {} });
  const d = rights.designations[key(side, other)];
  if (d?.status === 'granted' || d?.status === 'pending') return 'designationExists';
  if (d?.status === 'refused' && state.time - d.at < BILATERAL.retryDays * DAY) return 'designationRecent';
  const [lo, hi] = BILATERAL.decisionDays;
  const days = lo + (seedOf(`${state.seed}|${airlineId}|${side}|${other}|${state.time}`) % (hi - lo + 1));
  rights.designations[key(side, other)] = { status: 'pending', at: state.time, decideAt: state.time + days * DAY };
  return null;
}

/** Existing routes keep their rights (once per airline, when the rules first meet them). */
export function ensureRights(state: GameState, world: EngineWorld): void {
  for (const airline of Object.values(state.airlines)) {
    if (airline.controller !== 'human' || airline.rights?.checked) continue;
    const rights = (airline.rights ??= { designations: {} });
    const hub = world.airportById.get(airline.hubId);
    if (!hub) continue;
    // Usage by agreement, as if every bilateral were granted (to find which ones the routes use).
    const usage = new Map<string, number>();
    const pairs = pairsByRoute(state);
    for (const r of Object.values(state.routes)) {
      if (r.airlineId !== airline.id || r.charter) continue;
      const weekly = routeWeekly(pairs.get(r.id), r);
      for (const [a, b, fromStation] of routeLegs(world, r.originId, r.destinationId, r.freight?.viaId)) {
        const lr = legRights(state, world, airline, a, b, { fromStation, ...(r.freight && { freight: true }) });
        if (!('error' in lr) || (lr.error !== 'noDesignation' && lr.error !== 'designationPending')) continue;
        // The agreement it needs: from the station's side.
        const side = fromStation && a.country !== hub.country && inSingleMarket(a.country, isoDay(state.time)) ? a.country : hub.country;
        const other = side === a.country ? b.country : a.country;
        usage.set(key(side, other), (usage.get(key(side, other)) ?? 0) + weekly);
      }
    }
    for (const [k, weekly] of usage) {
      const had = rights.designations[k];
      rights.designations[k] = { status: 'granted', at: state.time, historic: Math.max(weekly, had?.status === 'granted' ? (had.historic ?? 0) : 0) };
    }
    rights.checked = true;
  }
}

/** Daily: governments answer applications. */
export function rightsDailyStep(state: GameState, world: EngineWorld): void {
  ensureRights(state, world);
  for (const airline of Object.values(state.airlines)) {
    const ds = airline.rights?.designations;
    if (!ds) continue;
    for (const [k, d] of Object.entries(ds)) {
      if (d.status !== 'pending' || (d.decideAt ?? 0) > state.time) continue;
      const [side, other] = k.split('|') as [string, string];
      const v = bilateralView(state, world, airline, side, other);
      if (v.holders.length < v.designations) {
        ds[k] = { status: 'granted', at: state.time };
        postMessage(state, { airlineId: airline.id, kind: 'designationGranted', level: 'info', params: { side, other, cap: v.allowed } });
      } else {
        const names = v.holders.slice(0, 3).map((h) => h.name);
        ds[k] = { status: 'refused', at: state.time, holders: names };
        postMessage(state, { airlineId: airline.id, kind: 'designationRefused', level: 'caution', params: { side, other, holders: names.join(', '), n: v.designations } });
      }
    }
  }
}

/** The bilateral agreement a route from `from` to `to` would fly under (the airline's side first), or null. */
export function designationFor(state: GameState, world: EngineWorld, airline: Airline, from: Airport, to: Airport): { side: string; other: string } | null {
  const hub = world.airportById.get(airline.hubId);
  if (!hub) return null;
  const day = isoDay(state.time);
  let side: string | null = null;
  let other: string | null = null;
  if (from.country === hub.country) [side, other] = [hub.country, to.country];
  else if (to.country === hub.country) [side, other] = [hub.country, from.country];
  else if (inSingleMarket(from.country, day) && inSingleMarket(hub.country, day)) [side, other] = [from.country, to.country];
  if (!side || !other || side === other) return null;
  if (holidayCharter(airline.business?.model === 'leisure', from, to, side, other, day)) return null;
  return agreementBetween(side, other, day).agreement === 'bilateral' ? { side, other } : null;
}

/** Every bilateral agreement the airline holds or asked for a designation under, with its view (for the Rights tab). */
export function designationsOf(state: GameState, world: EngineWorld, airline: Airline): BilateralView[] {
  return Object.keys(airline.rights?.designations ?? {})
    .map((k) => k.split('|') as [string, string])
    .map(([side, other]) => bilateralView(state, world, airline, side, other))
    .sort((a, b) => b.used - a.used || a.other.localeCompare(b.other));
}
