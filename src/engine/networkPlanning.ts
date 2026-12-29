// Network planning (Phase 11.1 follow-up): how the head of network reworks the timetable, as real network planners do.
// Every change is a *package*: one or several routes' flights at once (moving a flight, giving it another aircraft,
// trading flights between two aircraft, shifting a whole run of an aircraft's flights, other times on some days, more
// or fewer days, a second daily flight, a bigger aircraft on peak days, swapping aircraft sizes between two routes, and
// before each IATA season a rebuild of flights around a hub wave). Each package is tried on the game and scored for the
// whole station: the routes' own results plus every connecting passenger there (moving one flight changes others'
// connections); then it is put back. Packages are applied all at once or not at all; season packages on the season's
// first day.
import { clonePlain } from './clone';
import { getAircraftType, isFreighter } from '../data/aircraft';
import { stationOf } from './bases';
import { applyCommand, type CommandResult } from './commands';
import { postMessage } from './core';
import { DRAFT_LOAD } from '../data/seasonPlan';
import { demandSeason, market, marketFareUsd, WEEKLY_AVAILABLE_HOURS, roundTripHours } from './economics';
import { routeOutlook } from './managers';
import { trimPackage } from './seasonPlan';
import { weeklyNow } from './takeover';
import { conditionsOf } from './worldEvents';
import { crewShortWithin } from './crews';
import { aircraftHours, pairsOfAircraft, pairsOfRoute, setRoutePairs, tripShape, validateSpecs, type FlightSpec } from './schedule';
import { LONG_FLIGHT_MIN, ODD_MIN } from '../data/flightTimes';
import { goodGround, longDepartures, tripMisfit } from './flightTimes';
import { minTurn } from './businessModel';
import { slotNeeds, slotsFit, type SlotNeeds } from './slots';
import { freeGates, gatesOf, hubGates, pierGates } from './hub';
import type { Airline, FlightPair, GameState, Route, TimetableChangeView } from './state';
import { MINUTES_PER_DAY, toDate, utcOffsetMin, weekdayOf, type SimTime } from './time';
import { dayCount, DAYS_ALL } from './timetable';
import { playerConnections, routeTransfers } from './transfers';
import type { EngineWorld } from './world';

/** A timetable package: the complete new flights of every route it touches. */
export type Package = Map<string, FlightSpec[]>;

export type PlanKind = 'seasonSchedule' | 'retime' | 'moveAircraft' | 'tailSwap' | 'chainShift' | 'splitDays' | 'addFlights' | 'peakAircraft' | 'gaugeSwap' | 'cutFlights' | 'waveRebuild';

export interface PlanOption {
  kind: PlanKind;
  pkg: Package;
  /** True effect (USD a week) on the routes' results and the station's connecting passengers. */
  gain: number;
  params: Record<string, string | number>;
}

const SHIFTS = [-120, -60, -30, 30, 60, 120];
const SPLIT_SHIFTS = [-60, 60, 120];
const WEEKEND = (1 << 5) | (1 << 6);
const WORKDAYS = DAYS_ALL & ~WEEKEND;
/** Peak days of leisure and business travel: Friday and Sunday. */
const PEAK = (1 << 4) | (1 << 6);
const DAY_SETS = [DAYS_ALL, WORKDAYS, (1 << 4) | (1 << 5) | (1 << 6)];
const NEW_DEPS = [7 * 60, 13 * 60, 19 * 60];

export const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
export const daysText = (days: number) => [0, 1, 2, 3, 4, 5, 6].map((d) => (days & (1 << d) ? String(d + 1) : '·')).join('');

export const specsOf = (state: GameState, routeId: string): FlightSpec[] =>
  pairsOfRoute(state, routeId).map((p) => ({ id: p.id, aircraftId: p.aircraftId, dep: p.dep, days: p.days, groundMin: p.groundMin }));

// ─── Trying a package ───────────────────────────────────────────────────────────

/** Puts a package on the game; returns how to take it back. */
function put(state: GameState, pkg: Package): () => void {
  const saved = new Map<string, { pairs: Record<string, FlightPair>; frequency: number; aircraftId: string }>();
  for (const routeId of pkg.keys()) {
    const route = state.routes[routeId]!;
    saved.set(routeId, { pairs: clonePlain(Object.fromEntries(pairsOfRoute(state, routeId).map((p) => [p.id, p]))), frequency: route.frequency, aircraftId: route.aircraftId });
  }
  const next = state.nextId;
  for (const [routeId, specs] of pkg) setRoutePairs(state, state.routes[routeId]!, specs);
  return () => {
    for (const [routeId, s] of saved) {
      for (const p of pairsOfRoute(state, routeId)) delete state.flights[p.id];
      Object.assign(state.flights, s.pairs);
      const route = state.routes[routeId]!;
      route.frequency = s.frequency;
      route.aircraftId = s.aircraftId;
    }
    state.nextId = next;
  };
}

/** Every route of the package flies a valid timetable once all of it is in place. */
function valid(state: GameState, world: EngineWorld, pkg: Package): boolean {
  for (const routeId of pkg.keys()) {
    const specs = specsOf(state, routeId);
    if (!specs.length || validateSpecs(state, world, state.routes[routeId]!, specs)) return false;
  }
  return pkg.size > 0;
}

/** Would the timetable hold with the package? Routes left without flights in it are not looked at. Nothing is changed. */
export function fitsTimetable(state: GameState, world: EngineWorld, pkg: Package): boolean {
  const undo = put(state, pkg);
  try {
    return [...pkg].every(([routeId, specs]) => !specs.length || !validateSpecs(state, world, state.routes[routeId]!, specsOf(state, routeId)));
  } finally {
    undo();
  }
}

/** The package also fits the airports: slots at coordinated airports, enough stands at the stations (a proposal that
 * would be refused when approved is not made). */
function fitsAirports(state: GameState, world: EngineWorld, airline: Airline, pkg: Package, needed?: SlotNeeds): boolean {
  if (!slotsFit(state, world, airline.id, needed)) return false;
  for (const station of new Set([...pkg.keys()].map((id) => state.routes[id]!.originId))) {
    const g = gatesOf(airline, station);
    if (!g) continue;
    if (hubGates(state, world, airline.id, station).peak > g.contact + g.remote + pierGates(airline, station) + freeGates(state, world, airline.id, station).remote) return false;
  }
  return true;
}

/** A route's result without its connecting passengers (USD a week). */
function local(state: GameState, world: EngineWorld, route: Route): number {
  const o = routeOutlook(state, world, route);
  if (!o) return 0;
  const a = world.airportById.get(route.originId)!;
  const b = world.airportById.get(route.destinationId)!;
  const [out, back] = routeTransfers(world, state, route);
  return o.result - ((out?.pax ?? 0) * (out?.yield ?? 1) + (back?.pax ?? 0) * (back?.yield ?? 1)) * marketFareUsd(world, a, b, toDate(state.time));
}

/** What the connecting passengers at a station bring a week (USD, at their prorated fares). */
export function connectionsValue(state: GameState, world: EngineWorld, airline: Airline, station: string): number {
  const date = toDate(state.time);
  let value = 0;
  for (const [routeId, [out, back]] of playerConnections(world, state, airline.id, station).legs) {
    const route = state.routes[routeId];
    const a = route && world.airportById.get(route.originId);
    const b = route && world.airportById.get(route.destinationId);
    if (a && b) value += (out.pax * out.yield + back.pax * back.yield) * marketFareUsd(world, a, b, date);
  }
  return value;
}

/** The score of the routes in the package and their stations, in the game as it is now. */
function score(state: GameState, world: EngineWorld, airline: Airline, routeIds: Iterable<string>): number {
  let s = 0;
  const stations = new Set<string>();
  for (const id of routeIds) {
    const route = state.routes[id]!;
    s += local(state, world, route);
    stations.add(route.originId);
  }
  for (const st of stations) s += connectionsValue(state, world, airline, st);
  return s;
}

/** The package's effect (USD a week), or null when its timetable isn't possible. `base` keeps the scores of today's
 * timetable for the route sets already tried (the game is the same between tries). */
/** Crews ready within two days count as there. */
const CREW_READY = 2 * MINUTES_PER_DAY;

export function tryPackage(state: GameState, world: EngineWorld, airline: Airline, pkg: Package, base = new Map<string, number>(), opts: { ignoreCrew?: boolean; historic?: boolean } = {}): number | null {
  const key = [...pkg.keys()].sort().join(',');
  const before = base.get(key) ?? base.set(key, score(state, world, airline, pkg.keys())).get(key)!;
  const crewBefore = opts.ignoreCrew ? 0 : (base.get('#crew') ?? base.set('#crew', crewShortWithin(state, world, airline.id, CREW_READY)).get('#crew')!);
  let undo = put(state, pkg);
  try {
    // (A real airline's own season schedule holds its slots as historic rights: granted when it takes effect.)
    if (!valid(state, world, pkg)) return null;
    if (!opts.historic && !fitsAirports(state, world, airline, pkg)) {
      // Again, leaving out flights that were short of a slot before (2026-12-22).
      undo();
      const needed = slotNeeds(state, world, airline.id);
      undo = put(state, pkg);
      if (!fitsAirports(state, world, airline, pkg, needed)) return null;
    }
    // More flying needs crews who are there now (the changes start at once); otherwise flights would be cancelled
    // until HR's hires or agency crews arrive.
    // (Fleet planning looks months ahead: HR hires for the aircraft before it arrives.)
    if (!opts.ignoreCrew && crewShortWithin(state, world, airline.id, CREW_READY) > crewBefore) return null;
    return score(state, world, airline, pkg.keys()) - before;
  } finally {
    undo();
  }
}

/** What stands in the way of the player's changes on the timeline (2026-12-23), and what they are worth. */
export interface BetterTime {
  dep: number;
  groundMin: number;
  /** Effect a week against the timetable as drafted, USD. */
  gain: number;
}

/**
 * Better times for one round trip on its own aircraft (the timeline's "Find better times", 2026-12-23): every hour of
 * the day with a stay that suits the return, tried on the timetable as drafted. The best three that earn more (at
 * least an hour apart), without times passengers avoid.
 */
export function betterTimes(state: GameState, world: EngineWorld, airline: Airline, pkg: Package, routeId: string, index: number): BetterTime[] {
  const undo = put(state, pkg);
  try {
    const route = state.routes[routeId]!;
    const wanted = pkg.get(routeId)?.[index];
    const specs = specsOf(state, routeId);
    const at = specs.findIndex((s) => wanted && s.aircraftId === wanted.aircraftId && s.dep === wanted.dep && s.days === wanted.days);
    const spec = specs[at];
    const aircraft = spec && state.aircraft[spec.aircraftId];
    if (!aircraft) return [];
    const trip = tripShape(world, aircraft.typeId, route, state.time);
    const turn = minTurn(state, airline.id, getAircraftType(aircraft.typeId).category);
    const now = Math.max(...tripMisfit(trip, spec.dep, spec.groundMin));
    const base = new Map<string, number>();
    const found: BetterTime[] = [];
    for (let dep = 5 * 60 + 30; dep <= 23 * 60 + 30; dep += 30) {
      const stays = new Set([goodGround(trip, dep, turn), Math.max(turn, spec.groundMin)]);
      for (const groundMin of stays) {
        if (Math.max(...tripMisfit(trip, dep, groundMin)) > Math.max(ODD_MIN, now)) continue;
        const gain = tryPackage(state, world, airline, new Map([[routeId, specs.map((s, i) => (i === at ? { ...s, dep, groundMin } : s))]]), base);
        if (gain !== null && gain > 0) found.push({ dep, groundMin, gain });
      }
    }
    found.sort((a, b) => b.gain - a.gain);
    const best: BetterTime[] = [];
    for (const f of found) if (best.length < 3 && best.every((b) => Math.abs(b.dep - f.dep) >= 60)) best.push(f);
    return best;
  } finally {
    undo();
  }
}

export interface DraftCheck {
  /** The first problem of each route (`index` = its flight in the package). */
  problems: { routeId: string; index: number; error: string }[];
  /** Slots and stands allow it. */
  airports: boolean;
  /** Crews missing that weren't missing before. */
  crewShort: number;
  /** Effect on the routes and the connecting passengers (USD a week); null while something is impossible. */
  gain: number | null;
}

/** Tries a package on the game (put back afterwards; the screen passes a copy). */
export function checkDraft(state: GameState, world: EngineWorld, airline: Airline, pkg: Package): DraftCheck {
  const before = score(state, world, airline, pkg.keys());
  const crewBefore = crewShortWithin(state, world, airline.id, CREW_READY);
  const needed = slotNeeds(state, world, airline.id);
  const undo = put(state, pkg);
  try {
    const problems: DraftCheck['problems'] = [];
    for (const routeId of pkg.keys()) {
      const flights = pkg.get(routeId)!;
      const found = validateSpecs(state, world, state.routes[routeId]!, specsOf(state, routeId));
      if (!found) continue;
      // The game lists the flights in its own order: find the one meant in the package.
      const bad = specsOf(state, routeId)[found.index];
      problems.push({ routeId, index: flights.findIndex((f) => bad && f.aircraftId === bad.aircraftId && f.dep === bad.dep && f.days === bad.days), error: found.error });
    }
    return {
      problems,
      airports: fitsAirports(state, world, airline, pkg, needed),
      crewShort: Math.max(0, crewShortWithin(state, world, airline.id, CREW_READY) - crewBefore),
      gain: problems.length ? null : score(state, world, airline, pkg.keys()) - before,
    };
  } finally {
    undo();
  }
}

// ─── Applying a package (command UpdateTimetable) ───────────────────────────────

/** Applies a package all at once: if any route's timetable isn't possible, nothing changes. */
export function applyPackage(state: GameState, world: EngineWorld, airlineId: string, routes: { routeId: string; flights: FlightSpec[] }[]): CommandResult {
  if (state.options.scheduling !== 'detailed') return { ok: false, error: 'notDetailed' };
  if (!routes.length || routes.some((r) => state.routes[r.routeId]?.airlineId !== airlineId)) return { ok: false, error: 'routeUnknown' };
  const pkg: Package = new Map(routes.map((r) => [r.routeId, r.flights]));
  const undo = put(state, pkg);
  if (!valid(state, world, pkg)) {
    undo();
    return { ok: false, error: 'overlap' };
  }
  return { ok: true };
}

/** Season packages approved earlier take effect on their day. */
export function plannedTimetablesDailyStep(state: GameState, world: EngineWorld): void {
  for (const airline of Object.values(state.airlines)) {
    if (!airline.plannedTimetables?.length) continue;
    const due = airline.plannedTimetables.filter((p) => p.at <= state.time);
    if (!due.length) continue;
    airline.plannedTimetables = airline.plannedTimetables.filter((p) => p.at > state.time);
    for (const p of due) {
      // Routes closed meanwhile drop out of the package.
      let routes = p.routes.filter((r) => state.routes[r.routeId]);
      if (p.partial) routes = trimPackage(state, world, airline.id, routes as { routeId: string; flights: FlightPair[] }[]);
      const r = routes.length ? applyCommand(state, world, { type: 'UpdateTimetable', airlineId: airline.id, payload: { routes, ...(p.historic ? { historic: true } : {}) } }) : { ok: false };
      postMessage(state, { airlineId: airline.id, kind: r.ok ? 'timetableApplied' : 'timetableFailed', level: r.ok ? 'info' : 'caution', params: { label: p.label, routes: routes.length } });
    }
  }
}

// ─── The preview ────────────────────────────────────────────────────────────────

/** Every flight the package changes, before and after. */
export function preview(state: GameState, world: EngineWorld, airline: Airline, pkg: Package): TimetableChangeView[] {
  const out: TimetableChangeView[] = [];
  const reg = (id: string) => state.aircraft[id]?.registration ?? id;
  const line = (s: { dep: number; days: number; aircraftId: string }) => `${hhmm(s.dep)} ${daysText(s.days)} ${reg(s.aircraftId)}`;
  for (const [routeId, specs] of pkg) {
    const route = state.routes[routeId]!;
    const name = `${world.airportById.get(route.originId)?.iata ?? route.originId}–${world.airportById.get(route.destinationId)?.iata ?? route.destinationId}`;
    const old = new Map(pairsOfRoute(state, routeId).map((p) => [p.id, p]));
    for (const s of specs) {
      const p = s.id ? old.get(s.id) : undefined;
      if (p && p.dep === s.dep && p.days === s.days && p.aircraftId === s.aircraftId) continue;
      out.push({ route: name, flight: p ? `${airline.iata} ${p.flightNumber}` : `${airline.iata} …`, before: p ? line(p) : '', after: line(s) });
    }
    for (const p of old.values()) if (!specs.some((s) => s.id === p.id)) out.push({ route: name, flight: `${airline.iata} ${p.flightNumber}`, before: line(p), after: '' });
  }
  return out;
}

// ─── Candidates ─────────────────────────────────────────────────────────────────

/** Seat load factor of each weekday (hub local) of a pair's outbound flights over the last 7 days (null = not flown). */
function loadByDay(state: GameState, world: EngineWorld, route: Route, pairId: string): (number | null)[] {
  const offset = utcOffsetMin(world.airportById.get(route.originId)?.tz ?? 'UTC', state.time);
  const sums = Array.from({ length: 7 }, () => ({ pax: 0, seats: 0 }));
  for (const f of state.ops?.history ?? []) {
    if (f.pairId !== pairId || f.dir !== 0 || !f.econ) continue;
    const d = weekdayOf(f.dep + offset);
    sums[d]!.pax += f.econ.pax;
    sums[d]!.seats += f.econ.seats;
  }
  return sums.map((s) => (s.seats > 0 ? s.pax / s.seats : null));
}

const sameCategory = (state: GameState, a: string, b: string) =>
  getAircraftType(state.aircraft[a]!.typeId).category === getAircraftType(state.aircraft[b]!.typeId).category;

/** Other aircraft of the airline stationed at the route's origin (same category, or bigger ones). */
function stationFleet(state: GameState, airline: Airline, route: Route, except: string): string[] {
  return Object.values(state.aircraft)
    .filter((x) => x.airlineId === airline.id && x.status === 'active' && x.id !== except && !isFreighter(getAircraftType(x.typeId)) && stationOf(airline, x) === route.originId)
    .map((x) => x.id);
}

/** The route-level options for one route of the network: times, aircraft, days, flights. */
export function routeOptions(state: GameState, world: EngineWorld, airline: Airline, route: Route, load: number | null): PlanOption[] {
  const options: PlanOption[] = [];
  const base = new Map<string, number>();
  const pairs = pairsOfRoute(state, route.id).sort((x, y) => x.dep - y.dep);
  const specs = specsOf(state, route.id);
  const name = `${world.airportById.get(route.originId)?.iata ?? ''}–${world.airportById.get(route.destinationId)?.iata ?? ''}`;
  const add = (kind: PlanKind, pkg: Package, params: Record<string, string | number>) => {
    const gain = tryPackage(state, world, airline, pkg, base);
    if (gain !== null) options.push({ kind, pkg, gain, params: { route: name, ...params } });
  };
  const withPair = (pairId: string, change: Partial<FlightSpec>) => specs.map((s) => (s.id === pairId ? { ...s, ...change } : s));
  const fleet = stationFleet(state, airline, route, '');

  for (const p of pairs.slice(0, 2)) {
    const flight = `${airline.iata} ${p.flightNumber}`;
    const others = fleet.filter((id) => id !== p.aircraftId && sameCategory(state, id, p.aircraftId));
    // a) Another time (on its own aircraft, else another one that's free, else trading with the one that's busy, else
    //    moving the aircraft's following/preceding flights along).
    for (const shift of SHIFTS) {
      const dep = p.dep + shift;
      if (dep < 4 * 60 + 30 || dep > 23 * 60 + 30) continue;
      const own: Package = new Map([[route.id, withPair(p.id, { dep })]]);
      const before = options.length;
      add('retime', own, { flight, from: hhmm(p.dep), to: hhmm(dep) });
      if (options.length > before) continue;
      let placed = false;
      for (const other of others.slice(0, 3)) {
        const moved: Package = new Map([[route.id, withPair(p.id, { dep, aircraftId: other })]]);
        const n = options.length;
        add('moveAircraft', moved, { flight, from: hhmm(p.dep), to: hhmm(dep), registration: state.aircraft[other]!.registration });
        if (options.length > n) {
          placed = true;
          break;
        }
        // Tail swap: the other aircraft's flight at that time takes this flight's aircraft instead.
        const clash = pairsOfAircraft(state, other).find((q) => q.routeId !== route.id && !state.routes[q.routeId]?.charter && !state.routes[q.routeId]?.freight && q.days & p.days && Math.abs(q.dep - dep) < 4 * 60);
        if (clash) {
          const swap: Package = new Map([[route.id, withPair(p.id, { dep, aircraftId: other })]]);
          const qSpecs = specsOf(state, clash.routeId).map((s) => (s.id === clash.id ? { ...s, aircraftId: p.aircraftId } : s));
          swap.set(clash.routeId, qSpecs);
          const m = options.length;
          add('tailSwap', swap, { flight, from: hhmm(p.dep), to: hhmm(dep) });
          if (options.length > m) {
            placed = true;
            break;
          }
        }
      }
      if (placed) continue;
      // Chain shift: the aircraft's flights after (later) or before (earlier) this one move by the same time.
      const chain = pairsOfAircraft(state, p.aircraftId).filter((q) => !state.routes[q.routeId]?.charter && !state.routes[q.routeId]?.freight && q.days & p.days && (shift > 0 ? q.dep >= p.dep : q.dep <= p.dep)).slice(0, 4);
      if (chain.length > 1 && chain.every((q) => q.dep + shift >= 4 * 60 + 30 && q.dep + shift <= 23 * 60 + 30)) {
        const pkg: Package = new Map();
        for (const q of chain) {
          const list = pkg.get(q.routeId) ?? specsOf(state, q.routeId);
          pkg.set(q.routeId, list.map((s) => (s.id === q.id ? { ...s, dep: s.dep + shift } : s)));
        }
        add('chainShift', pkg, { flight, from: hhmm(p.dep), to: hhmm(dep), count: chain.length });
      }
    }
    // A long flight at an odd time (2026-12-23): the hours airlines use for it, with a stay that suits the return.
    const typeId = state.aircraft[p.aircraftId]!.typeId;
    const trip = tripShape(world, typeId, route, state.time);
    if (trip.out >= LONG_FLIGHT_MIN && Math.max(...tripMisfit(trip, p.dep, p.groundMin)) >= ODD_MIN) {
      for (const { dep, ground } of longDepartures(trip, 3, minTurn(state, airline.id, getAircraftType(typeId).category))) {
        for (const aircraftId of [p.aircraftId, ...others.slice(0, 3)]) {
          const n = options.length;
          add('retime', new Map([[route.id, withPair(p.id, { dep, groundMin: ground, aircraftId })]]), { flight, from: hhmm(p.dep), to: hhmm(dep) });
          if (options.length > n) break;
        }
      }
    }
    // b) Other times on some days: the weekend (or the weekdays) at another time (same aircraft).
    if (dayCount(p.days) >= 5) {
      for (const part of [p.days & WEEKEND]) {
        if (!part || part === p.days) continue;
        for (const shift of SPLIT_SHIFTS) {
          const dep = p.dep + shift;
          if (dep < 4 * 60 + 30 || dep > 23 * 60 + 30) continue;
          const list = [...withPair(p.id, { days: p.days & ~part }), { aircraftId: p.aircraftId, dep, days: part, groundMin: p.groundMin }];
          add('splitDays', new Map([[route.id, list]]), { flight, days: daysText(part), from: hhmm(p.dep), to: hhmm(dep) });
        }
      }
    }
  }

  const byDay = pairs.map((p) => loadByDay(state, world, route, p.id));
  // c) Full: more days, another daily (or weekday/weekend) flight, a bigger aircraft on peak days or for good.
  if (load !== null && load >= 0.85) {
    pairs.slice(0, 1).forEach((p) => {
      for (let d = 0; d < 7; d++) if (!(p.days & (1 << d))) add('addFlights', new Map([[route.id, withPair(p.id, { days: p.days | (1 << d) })]]), { count: 1 });
    });
    const type = getAircraftType(state.aircraft[pairs[0]?.aircraftId ?? '']?.typeId ?? 'A20N');
    const spare = fleet
      .filter((id) => getAircraftType(state.aircraft[id]!.typeId).category === type.category)
      .map((id) => ({ id, free: WEEKLY_AVAILABLE_HOURS[type.category] - aircraftHours(state, id) }))
      .filter((s) => s.free >= roundTripHours(getAircraftType(state.aircraft[s.id]!.typeId), route.distanceKm) * 3)
      .sort((x, y) => y.free - x.free)[0];
    if (spare) {
      for (const days of DAY_SETS) {
        for (const dep of NEW_DEPS) {
          const list = [...specs, { aircraftId: spare.id, dep, days, groundMin: pairs[0]?.groundMin ?? 45 }];
          add('addFlights', new Map([[route.id, list]]), { count: dayCount(days) });
        }
      }
    }
    for (const p of pairs.slice(0, 2)) {
      const seats = state.aircraft[p.aircraftId]!.seats;
      const bigger = fleet.filter((id) => state.aircraft[id]!.seats > seats * 1.15).slice(0, 3);
      for (const big of bigger) {
        // On peak days only: the bigger aircraft flies Friday and Sunday at the same time.
        const peak = p.days & PEAK;
        if (peak && peak !== p.days) {
          const list = [...withPair(p.id, { days: p.days & ~peak }), { aircraftId: big, dep: p.dep, days: peak, groundMin: p.groundMin }];
          add('peakAircraft', new Map([[route.id, list]]), { flight: `${airline.iata} ${p.flightNumber}`, registration: state.aircraft[big]!.registration });
        }
        // Gauge swap: a flight of the bigger aircraft on a quieter route trades aircraft with this one.
        const q = pairsOfAircraft(state, big).find((x) => x.routeId !== route.id && !state.routes[x.routeId]?.charter && !state.routes[x.routeId]?.freight && Math.abs(x.dep - p.dep) <= 90 && (x.days & p.days) === p.days);
        if (q) {
          const swap: Package = new Map([[route.id, withPair(p.id, { aircraftId: big })]]);
          swap.set(q.routeId, specsOf(state, q.routeId).map((s) => (s.id === q.id ? { ...s, aircraftId: p.aircraftId } : s)));
          add('gaugeSwap', swap, { flight: `${airline.iata} ${p.flightNumber}`, registration: state.aircraft[big]!.registration });
        }
      }
    }
  }
  // d) Empty: the weakest days (from the last week's flights), the weekend or weekdays only, or one flight less.
  if (load !== null && load <= 0.6) {
    pairs.slice(0, 2).forEach((p, i) => {
      const flown = [0, 1, 2, 3, 4, 5, 6].filter((d) => p.days & (1 << d));
      if (flown.length <= 1) return;
      const days = byDay[i]!;
      const weakest = [...flown].sort((x, y) => (days[x] ?? 0.7) - (days[y] ?? 0.7));
      const sets = [1 << weakest[0]!, (1 << weakest[0]!) | (1 << (weakest[1] ?? weakest[0]!)), p.days & WEEKEND, p.days & ~((1 << 4) | (1 << 5) | (1 << 6))];
      for (const cut of new Set(sets)) {
        if (!cut || cut === p.days) continue;
        add('cutFlights', new Map([[route.id, withPair(p.id, { days: p.days & ~cut })]]), { count: dayCount(cut) });
      }
      if (pairs.length > 1) add('cutFlights', new Map([[route.id, specs.filter((s) => s.id !== p.id)]]), { count: dayCount(p.days) });
    });
  }
  return options;
}

/**
 * Before a season: the flights around a hub wave planned together. Greedily, each of the station's flights with the
 * fewest connecting passengers is moved (±30/60 min, on its own aircraft) while that makes the whole station better.
 */
export function waveRebuild(state: GameState, world: EngineWorld, airline: Airline, station: string, flights = 8, frozen?: Set<string>): PlanOption | null {
  const conn = playerConnections(world, state, airline.id, station);
  const transferOf = (p: FlightPair) => (conn.legs.get(p.routeId)?.[0].perFlight?.get(`${p.id}:0`) ?? []).reduce((a, b) => a + b, 0) / Math.max(1, dayCount(p.days));
  const candidates = Object.values(state.flights)
    
    .filter((p) => p.airlineId === airline.id && !state.routes[p.routeId]?.charter && !state.routes[p.routeId]?.freight && state.routes[p.routeId]?.originId === station && !frozen?.has(p.routeId) && p.dep >= 6 * 60 && p.dep <= 22 * 60)
    .sort((x, y) => transferOf(x) - transferOf(y))
    .slice(0, flights);
  if (candidates.length < 2) return null;
  const pkg: Package = new Map();
  const base = new Map<string, number>();
  let total = 0;
  for (let round = 0; round < 1; round++) {
    for (const p of candidates) {
      let best: { pkg: Package; gain: number } | null = null;
      for (const shift of [-60, -30, 30, 60]) {
        const current = pkg.get(p.routeId) ?? specsOf(state, p.routeId);
        const spec = current.find((s) => s.id === p.id);
        if (!spec || spec.dep + shift < 4 * 60 + 30 || spec.dep + shift > 23 * 60 + 30) continue;
        const next: Package = new Map(pkg);
        next.set(p.routeId, current.map((s) => (s.id === p.id ? { ...s, dep: s.dep + shift } : s)));
        // The effect of the whole package so far against today's timetable.
        const gain = tryPackage(state, world, airline, next, base);
        if (gain !== null && gain > total + 50 && (!best || gain > best.gain)) best = { pkg: next, gain };
      }
      if (best) {
        for (const [k, v] of best.pkg) pkg.set(k, v);
        total = best.gain;
      }
    }
  }
  if (!pkg.size) return null;
  return { kind: 'waveRebuild', pkg, gain: total, params: { station: world.airportById.get(station)?.iata ?? station, count: preview(state, world, airline, pkg).length } };
}

/** Days added first when a route flies more (the busiest travel days), and taken off first when it flies less. */
const ADD_ORDER = [4, 6, 0, 3, 1, 5, 2];
const CUT_ORDER = [2, 1, 5, 3, 0, 6, 4];
/** Routes a season schedule changes at most, and the smallest change of round trips a week it bothers with. */
const SEASON_ROUTES = 40;
const SEASON_MIN_CHANGE = 2;

/**
 * Next season's frequencies (2026-12-20): a taken-over real airline flies its routes as often as the real airline does
 * in that season (more in summer, less in winter, from the measured schedules). Year-round routes get weekdays added to
 * their flights where the aircraft is free, or taken off (quiet days first); the package starts on the season's first
 * day and is valued in the middle of the season. Before, a takeover kept the frequencies of the season it started in.
 */
export function seasonSchedule(state: GameState, world: EngineWorld, airline: Airline, start: SimTime): PlanOption | null {
  const real = airline.realId ? world.realAirlines?.byId.get(airline.realId) : undefined;
  const hub = world.airportById.get(airline.hubId);
  if (!real || !hub) return null;
  const date = toDate(start + 60 * MINUTES_PER_DAY);
  const conditions = conditionsOf(state, world);
  return frequencies(state, world, airline, start, (route) => {
    const dest = world.airportById.get(route.destinationId);
    if (route.originId !== hub.id || !dest || !world.realAirlines!.routesOf(real.id).some((r) => (r.a === hub.id && r.b === dest.id) || (r.b === hub.id && r.a === dest.id))) return null;
    return weeklyNow(world, real, hub, dest, date, conditions.growth(hub, dest));
  });
}

/**
 * A draft for the next season (2026-12-23): real airlines follow their real season schedule; others fly more where the
 * season brings more travellers than the seats of today, less where it brings few (load now × the season's demand against
 * today's). Only the changes that pay together are kept.
 */
export function draftSeason(state: GameState, world: EngineWorld, airline: Airline, start: SimTime): PlanOption | null {
  if (state.options.scheduling !== 'detailed') return null;
  const own = seasonSchedule(state, world, airline, start);
  if (own || airline.realId) return own;
  const then = toDate(start + 60 * MINUTES_PER_DAY);
  const now = toDate(state.time);
  const weeks = state.finance[airline.id]?.history.slice(-4) ?? [];
  const targets = new Map<string, number>();
  for (const route of Object.values(state.routes)) {
    if (route.airlineId !== airline.id || route.charter || route.freight || route.season) continue;
    const [a, b] = [world.airportById.get(route.originId), world.airportById.get(route.destinationId)];
    const seats = weeks.reduce((n, w) => n + (w.routes[route.id]?.seats ?? 0), 0);
    if (!a || !b || !seats || weeks.length < 4) continue;
    const share = market(world, a, b).businessShare;
    const load = (weeks.reduce((n, w) => n + (w.routes[route.id]?.pax ?? 0), 0) / seats) * (demandSeason(world, a, b, share, then) / Math.max(0.05, demandSeason(world, a, b, share, now)));
    if (load <= DRAFT_LOAD.more && load >= DRAFT_LOAD.fewer) continue;
    const flown = pairsOfRoute(state, route.id).reduce((n, p) => n + dayCount(p.days), 0);
    targets.set(route.id, Math.max(2, Math.round(flown * Math.min(1.5, Math.max(0.6, load / DRAFT_LOAD.aim)))));
  }
  const options = [() => true, (more: boolean) => more, (more: boolean) => !more].map((keep) =>
    frequencies(state, world, airline, start, (route, flown) => {
      const t = targets.get(route.id);
      return t !== undefined && keep(t > flown) ? t : null;
    }),
  );
  return options.filter((o): o is PlanOption => !!o && o.gain > 0).sort((x, y) => y.gain - x.gain)[0] ?? null;
}

/** Brings routes to a number of round trips a week from a season's first day: weekdays added to their flights where the
 * aircraft (or another of the type) is free, or taken off. `targetOf` null = the route stays. */
function frequencies(state: GameState, world: EngineWorld, airline: Airline, start: SimTime, targetOf: (route: Route, flown: number) => number | null): PlanOption | null {
  const hub = world.airportById.get(airline.hubId);
  if (!hub) return null;
  const mid = start + 60 * MINUTES_PER_DAY;
  const pkg: Package = new Map();
  let changed = 0;
  const routes = Object.values(state.routes)
    .filter((r) => r.airlineId === airline.id && !r.charter && !r.freight && !r.season && r.closesAt === undefined)
    .sort((a, b) => b.distanceKm - a.distanceKm);
  // Built on the game route by route (each change sees those before it: two routes can't take the same free hours
  // of one aircraft), then taken back.
  const undos: (() => void)[] = [];
  try {
    for (const route of routes) {
      if (pkg.size >= SEASON_ROUTES) break;
      const specs = specsOf(state, route.id);
      const now = specs.reduce((n, x) => n + dayCount(x.days), 0);
      const wanted = targetOf(route, now);
      if (wanted === null) continue;
      // Under a crisis plan a new season only takes flights off.
      const target = airline.crisis?.plan ? Math.min(wanted, now) : wanted;
      if (Math.abs(target - now) < SEASON_MIN_CHANGE || !specs.length) continue;
      let next = specs.map((x) => ({ ...x }));
      let count = now;
      if (target > now) {
        for (const d of ADD_ORDER) {
          for (let i = 0; i < next.length && count < target; i++) {
            if (next[i]!.days & (1 << d)) continue;
            const tryNext = next.map((x, j) => (j === i ? { ...x, days: x.days | (1 << d) } : x));
            if (validateSpecs(state, world, route, tryNext)) continue;
            next = tryNext;
            count++;
          }
          // The route's aircraft are busy that day: another aircraft of the same type at the hub flies it at the time.
          for (const x of specs) {
            if (count >= target || next.filter((y) => y.dep === x.dep).some((y) => y.days & (1 << d))) continue;
            const type = state.aircraft[x.aircraftId]?.typeId;
            for (const a of Object.values(state.aircraft)) {
              if (a.airlineId !== airline.id || a.typeId !== type || a.status !== 'active' || a.spare || a.id === x.aircraftId || stationOf(airline, a) !== route.originId) continue;
              const tryNext = [...next, { aircraftId: a.id, dep: x.dep, days: 1 << d, groundMin: x.groundMin }];
              if (validateSpecs(state, world, route, tryNext)) continue;
              next = tryNext;
              count++;
              break;
            }
          }
        }
      } else {
        for (const d of CUT_ORDER) {
          for (let i = next.length - 1; i >= 0 && count > target; i--) {
            if (!(next[i]!.days & (1 << d)) || dayCount(next[i]!.days) <= 1) continue;
            next[i] = { ...next[i]!, days: next[i]!.days & ~(1 << d) };
            count--;
          }
        }
      }
      if (count === now) continue;
      // (Slots: the real airline holds them as historic rights; granted when the schedule takes effect.)
      undos.push(put(state, new Map([[route.id, next]])));
      pkg.set(route.id, next);
      changed += Math.abs(count - now);
    }
  } finally {
    for (const undo of undos.reverse()) undo();
  }
  if (!pkg.size) return null;
  // Valued in the middle of the season (crews are hired for it by then).
  const t = state.time;
  state.time = mid;
  let gain: number | null;
  try {
    gain = tryPackage(state, world, airline, pkg, new Map(), { ignoreCrew: true, historic: true });
  } finally {
    state.time = t;
  }
  if (gain === null) return null;
  return { kind: 'seasonSchedule', pkg, gain, params: { station: hub.iata ?? hub.id, routes: pkg.size, flights: changed } };
}
