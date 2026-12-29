// Timetables (Phase 2.2). Every route is flown as "flight pairs": an outbound flight from the hub at a local
// departure time on certain weekdays, a ground time at the destination, and the return flight. In Simple scheduling
// the game plans the pairs itself from the weekly frequency; in Detailed scheduling the player sets every pair.
// Times are hub local time, like published timetables; the airports' time zones turn them into UTC.
import { lookDelta } from './cabinLook';
import { kitsOn } from './upgrades';
import { noiseCancels, noiseProblem } from './noise';
import { minTurn } from './businessModel';
import { closureCancelsPair } from './closures';
import { crewCancelsPair } from './crews';
import { strikeCancelsPair } from './unions';
import { acmiContractOf, charterOff, contractBusy, contractHours } from './charter';
import { fliesWithin, periodsOverlap } from './seasons';
import { tailOn } from './occ';
import { dutyProblem } from './duty';
import { curfewAtTime, hasCurfews } from '../data/curfews';
import { getAircraftType, isFreighter, TURNAROUND_MIN, type AircraftType } from '../data/aircraft';
import { LONG_FLIGHT_MIN, ODD_MIN, PLANNED_BUFFER_MIN } from '../data/flightTimes';
import { goodGround, tripMisfit, type TripShape } from './flightTimes';
import { distanceKm } from './geo';
import type { Airport } from '../data/types';
import { nextId } from './core';
import { checkRoute, roundTripHours, type RouteProblem, WEEKLY_AVAILABLE_HOURS, type PlannedFlight } from './economics';
import type { Aircraft, Airline, ExtraFlight, FlightPair, GameState, Route, RouteSeason } from './state';
import { MINUTES_PER_DAY, MINUTES_PER_WEEK, startOfDay, utcOffsetMin, weekdayOf, yearOf, type SimTime } from './time';
import { blockMinutes, dayBit, dayCount, DAYS_ALL, hasDay, shiftDays, wrapDay } from './timetable';
import type { EngineWorld } from './world';

/** What the player sets for one flight pair. */
export interface FlightSpec {
  /** Existing pair being changed (keeps its flight number). */
  id?: string;
  /** With an id not in the timetable yet: a flight of the season plan already sold under this number. */
  flightNumber?: number;
  aircraftId: string;
  /** Outbound departure, minutes after midnight hub local time (multiple of 5). */
  dep: number;
  /** Weekdays of the outbound departure, bit 0 = Monday. */
  days: number;
  /** Time on the ground at the destination before the return flight (minutes). */
  groundMin: number;
  /** Fares of the two flights relative to the route's fares (kept from the existing pair when left out). */
  fares?: [number, number];
}

export type ScheduleError = 'aircraftConverting' | 'freighterNeeded' | 'passengerAircraftNeeded' | 'noFlights' | 'timeInvalid' | 'daysInvalid' | 'groundTooShort' | 'groundTooLong' | 'overlap' | 'aircraftBusy' | 'curfewHub' | 'curfewDestination' | 'noiseBanned' | 'noiseNight' | 'aircraftElsewhere' | 'aircraftOnAcmi' | 'aircraftSpare' | 'dutyTooLong' | 'aircraftAway';

/** Time on the ground at a freighter route's stop (unloading part of the freight, loading more, fuel; Phase 11.5b). */
export const STOP_MIN = 75;

/** Range and runways for every leg a route flies (a freighter route with a stop has two). */
export function checkLegs(world: EngineWorld, type: AircraftType, route: Pick<Route, 'originId' | 'destinationId' | 'freight'>): RouteProblem | null {
  const a = world.airportById.get(route.originId)!;
  const b = world.airportById.get(route.destinationId)!;
  const via = route.freight?.viaId ? world.airportById.get(route.freight.viaId) : undefined;
  if (!via) return checkRoute(world, type, a, b);
  return checkRoute(world, type, a, via) ?? checkRoute(world, type, via, b);
}

/** Longest planned stay at the destination (a night stop, or a day and a night). */
export const MAX_GROUND_MIN = 36 * 60;

export const pairsOfAircraft = (state: GameState, aircraftId: string) =>
  Object.values(state.flights).filter((p) => p.aircraftId === aircraftId);
export const pairsOfRoute = (state: GameState, routeId: string) =>
  Object.values(state.flights)
    .filter((p) => p.routeId === routeId)
    .sort((a, b) => a.dep - b.dep || a.flightNumber - b.flightNumber);

/** Every route's pairs at once, each list as pairsOfRoute gives it: for steps that look at all routes (2026-12-29). */
export function pairsByRoute(state: GameState): Map<string, FlightPair[]> {
  const out = new Map<string, FlightPair[]>();
  for (const id in state.flights) {
    const p = state.flights[id]!;
    const list = out.get(p.routeId);
    if (list) list.push(p);
    else out.set(p.routeId, [p]);
  }
  for (const list of out.values()) list.sort((a, b) => a.dep - b.dep || a.flightNumber - b.flightNumber);
  return out;
}

/** Timetables planned for a later day: the season plan once handed in, and packages approved earlier. */
export function futureTimetables(airline: Airline): { at: SimTime; label: string; routes: { routeId: string; flights: FlightSpec[] }[] }[] {
  const season = (airline.seasonPlans ?? [])
    .filter((s) => s.submittedAt !== undefined || s.publishedAt !== undefined)
    .map((s) => ({ at: s.start, label: '', routes: Object.entries(s.routes).map(([routeId, flights]) => ({ routeId, flights })) }));
  return [...(airline.plannedTimetables ?? []), ...season];
}

// Single dates (2026-12-23): extra flights fly once, regular ones can rest on some days. Code that plays or books one
// day uses the `dated…` lists; the weekly timetable's planners never see extra flights.
export const restsOn = (pair: Pick<FlightPair, 'off'>, day: SimTime): boolean => !!pair.off?.includes(day);
export const extrasOf = (state: GameState, routeId: string): ExtraFlight[] => Object.values(state.extraFlights ?? {}).filter((x) => x.routeId === routeId);
export const datedPairs = (state: GameState): FlightPair[] => [...Object.values(state.flights), ...Object.values(state.extraFlights ?? {})];
export const datedPairsOfAircraft = (state: GameState, aircraftId: string): FlightPair[] => [
  ...pairsOfAircraft(state, aircraftId),
  ...Object.values(state.extraFlights ?? {}).filter((x) => x.aircraftId === aircraftId),
];
export const pairById = (state: GameState, id: string): FlightPair | undefined => state.flights[id] ?? state.extraFlights?.[id];

/** Block times out and back in minutes (wind makes them differ). */
export function pairBlocks(world: EngineWorld, typeId: string, route: Pick<Route, 'originId' | 'destinationId' | 'distanceKm' | 'freight'>) {
  const hub = world.airportById.get(route.originId)!;
  const dest = world.airportById.get(route.destinationId)!;
  const cruise = getAircraftType(typeId).cruiseKmh;
  // A freighter route with a stop (Phase 11.5b): both legs plus the time on the ground at the stop.
  const via = route.freight?.viaId ? world.airportById.get(route.freight.viaId) : undefined;
  if (via) {
    const a = distanceKm(hub, via);
    const b = distanceKm(via, dest);
    return {
      out: blockMinutes(cruise, hub, via, a) + STOP_MIN + blockMinutes(cruise, via, dest, b),
      back: blockMinutes(cruise, dest, via, b) + STOP_MIN + blockMinutes(cruise, via, hub, a),
    };
  }
  return { out: blockMinutes(cruise, hub, dest, route.distanceKm), back: blockMinutes(cruise, dest, hub, route.distanceKm) };
}

/** The times of one pair on one day: hub local for the outbound departure and return arrival, destination local in between. */
export interface PairTimes {
  outDep: number;
  outArr: number;
  backDep: number;
  backArr: number;
  /** Minutes from outbound departure to return arrival. */
  span: number;
}

/** Block times and clock change of a route's round trip (for judging its times, flightTimes.ts). */
export function tripShape(world: EngineWorld, typeId: string, route: Pick<Route, 'originId' | 'destinationId' | 'distanceKm' | 'freight'>, time: SimTime): TripShape {
  const clock = (id: string) => utcOffsetMin(world.airportById.get(id)!.tz, time);
  return { ...pairBlocks(world, typeId, route), shift: clock(route.destinationId) - clock(route.originId) };
}

export function pairTimes(world: EngineWorld, typeId: string, route: Route, spec: Pick<FlightSpec, 'dep' | 'groundMin'>, time: SimTime): PairTimes {
  const hub = world.airportById.get(route.originId)!;
  const dest = world.airportById.get(route.destinationId)!;
  const { out, back } = pairBlocks(world, typeId, route);
  const shift = utcOffsetMin(dest.tz, time) - utcOffsetMin(hub.tz, time);
  return {
    outDep: spec.dep,
    outArr: spec.dep + out + shift,
    backDep: spec.dep + out + spec.groundMin + shift,
    backArr: spec.dep + out + spec.groundMin + back,
    span: out + spec.groundMin + back,
  };
}

/**
 * Night curfews (Phase 7.2): does a pair take off or land at either airport while it is closed for the night? The hub's
 * times are its local ones, the destination's its own.
 */
export function curfewProblem(world: EngineWorld, typeId: string, route: Route, spec: Pick<FlightSpec, 'dep' | 'groundMin'>, time: SimTime): 'curfewHub' | 'curfewDestination' | null {
  if (!hasCurfews(route.originId) && !hasCurfews(route.destinationId)) return null;
  const year = yearOf(time);
  const t = pairTimes(world, typeId, route, spec, time);
  const ban = (airportId: string, minute: number) => curfewAtTime(airportId, minute, year)?.kind === 'ban';
  if (ban(route.originId, t.outDep) || ban(route.originId, t.backArr)) return 'curfewHub';
  if (ban(route.destinationId, t.outArr) || ban(route.destinationId, t.backDep)) return 'curfewDestination';
  return null;
}

/** True while the aircraft is in the hangar for a cabin refit (its flights are cancelled). */
export const inRefit = (aircraft: Aircraft, time: SimTime): boolean => (aircraft.refitUntil ?? 0) > time;

/** True while the aircraft can't fly at all: in the hangar for a refit, a maintenance check (4.2) or a repaint (4.3). */
export const grounded = (aircraft: Aircraft, time: SimTime): boolean =>
  inRefit(aircraft, time) ||
  (aircraft.maint?.inCheck?.until ?? 0) > time ||
  (aircraft.paintUntil ?? 0) > time ||
  (!!aircraft.conversion && aircraft.conversion.startAt <= time && aircraft.conversion.until > time) ||
  // Parked or sub-leased out for the winter (2026-12-12).
  (!!aircraft.winter && aircraft.winter.from <= time && aircraft.winter.until > time) ||
  // Fleet grounding or engine inspection (2026-12-13; set each morning).
  (!!aircraft.grounding && aircraft.grounding.since <= time);

/** UTC departure of a pair's outbound flight on the UTC day starting at `day`, or null if it doesn't fly that day. */
export function pairDepartureUtc(world: EngineWorld, route: Route, pair: Pick<FlightPair, 'dep' | 'days' | 'off'> & { date?: SimTime }, day: SimTime): SimTime | null {
  const hub = world.airportById.get(route.originId);
  if (!hub || !hasDay(pair.days, weekdayOf(day))) return null;
  if (restsOn(pair, day) || (pair.date !== undefined && pair.date !== day)) return null;
  return day + pair.dep - utcOffsetMin(hub.tz, day);
}

/** Is this pair cancelled on the day of `time` because its aircraft is grounded by a technical failure? */
export function aogCancels(world: EngineWorld, route: Route, pair: FlightPair, aircraft: Aircraft, time: SimTime): boolean {
  const aog = aircraft.maint?.aog;
  if (!aog) return false;
  const dep = pairDepartureUtc(world, route, pair, startOfDay(time));
  return dep !== null && dep >= aog.from && dep < aog.until;
}

/**
 * The timetable of a route for the economics model: only aircraft that are flying already (not those still being
 * delivered, unless asked, and not those in a refit).
 */
export function plannedFlights(state: GameState, world: EngineWorld, route: Route, time: SimTime, includeDelivering = false): PlannedFlight[] {
  const result: PlannedFlight[] = [];
  // Charter routes fly only on their contract's days (Phase 11.4).
  if (charterOff(state, route, time)) return result;
  const today = startOfDay(time);
  const pairs: (FlightPair & { date?: SimTime })[] = includeDelivering ? pairsOfRoute(state, route.id) : [...pairsOfRoute(state, route.id), ...extrasOf(state, route.id)];
  for (const pair of pairs) {
    const aircraft = state.aircraft[pair.aircraftId];
    // Ops control (2026-12-08): the aircraft that really flies the rotation that day (another of the subfleet, a
    // wet-leased one, or none).
    const tail = includeDelivering ? pair.aircraftId : tailOn(state, pair.aircraftId, time);
    const flier = tail && tail !== 'wet' ? state.aircraft[tail] : undefined;
    if (
      !aircraft ||
      (!includeDelivering &&
        (aircraft.status !== 'active' ||
          tail === null ||
          (flier && (grounded(flier, time) || aogCancels(world, route, pair, flier, time) || noiseCancels(world, flier, route, time))) ||
          (tail !== 'wet' && !flier) ||
          closureCancelsPair(state, world, route, pair, time) ||
          crewCancelsPair(state, world, route, pair, time) ||
          strikeCancelsPair(state, world, route, pair, time)))
    ) {
      continue;
    }
    const flights = specFlights(world, route, aircraft, yearOf(time) - aircraft.builtYear, pair, time);
    if (includeDelivering || (!pair.off?.length && pair.date === undefined)) {
      result.push(...flights);
      continue;
    }
    // Single dates: today's flight of the pair left its base today, or (a return after midnight) a day or two before.
    const bit = dayBit(weekdayOf(today));
    const shift = wrapDay(pairTimes(world, aircraft.typeId, route, pair, time).backDep).shift;
    for (const f of flights) {
      const date = today - (f.dir === 0 ? 0 : shift) * MINUTES_PER_DAY;
      if (pair.date !== undefined) {
        if (pair.date === date) result.push({ ...f, days: bit });
      } else if (!restsOn(pair, date)) result.push(f);
      else if (f.days & ~bit) result.push({ ...f, days: f.days & ~bit });
    }
  }
  return result;
}

/** The two flights of a pair (outbound in hub local time, return in destination local time). */
export function specFlights(
  world: EngineWorld,
  route: Route,
  aircraft: Pick<Aircraft, 'typeId' | 'seats' | 'cabin' | 'onboard'> & Partial<Pick<Aircraft, 'cabinYear' | 'id' | 'airlineId' | 'engine' | 'builtYear' | 'upgrades' | 'look'>>,
  ageYears: number,
  spec: Pick<FlightSpec, 'dep' | 'days' | 'groundMin' | 'fares'> & { id?: string },
  time: SimTime,
): PlannedFlight[] {
  const times = pairTimes(world, aircraft.typeId, route, spec, time);
  const back = wrapDay(times.backDep);
  const cabinAge = aircraft.cabinYear !== undefined ? Math.max(0, Math.min(ageYears, yearOf(time) - aircraft.cabinYear)) : undefined;
  const tech = kitsOn(aircraft);
  const look = aircraft.look ? lookDelta({ typeId: aircraft.typeId, builtYear: aircraft.builtYear ?? 0, look: aircraft.look, seats: aircraft.seats }, 'network', yearOf(time)) : null;
  const common = { ...(tech ? { tech } : {}), ...(look ? { look } : {}), type: getAircraftType(aircraft.typeId), seats: aircraft.seats, cabin: aircraft.cabin, ageYears, ...(cabinAge !== undefined ? { cabinAgeYears: cabinAge } : {}), ...(aircraft.onboard ? { onboard: aircraft.onboard } : {}) };
  // Saved flights carry their pair's id (connecting passengers are booked flight by flight, Phase 7.1).
  const key = (dir: 0 | 1) => ({ ...(spec.id ? { key: `${spec.id}:${dir}` } : {}), ...(spec.fares && spec.fares[dir] !== 1 ? { fare: spec.fares[dir] } : {}) });
  return [
    { dir: 0, days: spec.days, dep: spec.dep, ...common, ...key(0) },
    { dir: 1, days: shiftDays(spec.days, back.shift), dep: back.min, ...common, ...key(1) },
  ];
}

/** Hours per week an aircraft is planned (flying + minimum turnarounds), optionally ignoring one route. */
export function aircraftHours(state: GameState, aircraftId: string, exceptRouteId?: string, season?: RouteSeason): number {
  const aircraft = state.aircraft[aircraftId];
  if (!aircraft) return 0;
  const type = getAircraftType(aircraft.typeId);
  // Seasonal routes (2026-12-10) count only in their season: the busier season counts (or the one asked for).
  const hours = { summer: 0, winter: 0 };
  for (const p of pairsOfAircraft(state, aircraftId)) {
    if (p.routeId === exceptRouteId) continue;
    const route = state.routes[p.routeId];
    const h = roundTripHours(type, route?.distanceKm ?? 0) * dayCount(p.days);
    if (route?.season?.kind !== 'winter') hours.summer += h;
    if (route?.season?.kind !== 'summer') hours.winter += h;
  }
  // Charter contracts signed for later keep their weekly times (Phase 11.4).
  return (season ? hours[season.kind] : Math.max(hours.summer, hours.winter)) + contractHours(state, aircraftId);
}

/** The time an aircraft is busy with a pair, per weekday: [start, end) in hub local minutes of the week. */
export function busyIntervals(world: EngineWorld, typeId: string, route: Route, spec: Pick<FlightSpec, 'dep' | 'days' | 'groundMin'>, turn = TURNAROUND_MIN[getAircraftType(typeId).category]): [number, number][] {
  const { out, back } = pairBlocks(world, typeId, route);
  // After landing back at the hub the aircraft needs its turnaround before the next departure.
  const span = out + spec.groundMin + back + turn;
  const result: [number, number][] = [];
  for (let d = 0; d < 7; d++) if (hasDay(spec.days, d)) result.push([d * 1440 + spec.dep, d * 1440 + spec.dep + span]);
  return result;
}

const overlaps = (a: [number, number], b: [number, number]) =>
  [-MINUTES_PER_WEEK, 0, MINUTES_PER_WEEK].some((s) => a[0] < b[1] + s && b[0] + s < a[1]);

/** A trip of more than a day can't leave on two days running with one aircraft (2026-12-29: Los Angeles on Sunday and
 * Monday was accepted, as a flight was only compared with other flights). */
export const clashesItself = (busy: readonly [number, number][]): boolean => busy.some((a, i) => busy.some((b, j) => j > i && overlaps(a, b)));

/**
 * Checks a route's complete list of flight pairs (Detailed scheduling). Returns the first problem and the index of
 * the pair it concerns. Pairs of other routes are taken as they are.
 */
export function validateSpecs(
  state: GameState,
  world: EngineWorld,
  route: Route,
  specs: readonly FlightSpec[],
): { error: ScheduleError | 'aircraftUnknown' | 'range' | 'runwayOrigin' | 'runwayDestination' | 'etops'; index: number } | null {
  if (!specs.length) return { error: 'noFlights', index: -1 };
  const hours = new Map<string, number>();
  const busy = specs.map((spec) => {
    const aircraft = state.aircraft[spec.aircraftId];
    return aircraft ? busyIntervals(world, aircraft.typeId, route, spec, minTurn(state, route.airlineId, getAircraftType(aircraft.typeId).category)) : [];
  });
  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i]!;
    const aircraft = state.aircraft[spec.aircraftId];
    if (!aircraft || aircraft.airlineId !== route.airlineId) return { error: 'aircraftUnknown', index: i };
    // Aircraft fly from where they are stationed (Phase 7.4).
    if ((aircraft.baseId ?? state.airlines[route.airlineId]?.hubId) !== route.originId) return { error: 'aircraftElsewhere', index: i };
    // An aircraft flying for another airline (ACMI), now or later (Phase 11.4).
    // Only when the route flies during the contract: summer routes and a winter wet-lease share one aircraft (2026-12-12).
    const acmi = acmiContractOf(state, aircraft.id);
    if (acmi && fliesWithin(route.season, Math.max(acmi.from, state.time), acmi.until)) return { error: 'aircraftOnAcmi', index: i };
    // Parked or sub-leased out for the winter (2026-12-12).
    if (aircraft.winter && aircraft.winter.until > state.time && fliesWithin(route.season, Math.max(aircraft.winter.from, state.time), aircraft.winter.until)) return { error: 'aircraftAway', index: i };
    // In the conversion shop (Phase 11.5b).
    if (aircraft.conversion?.started) return { error: 'aircraftConverting', index: i };
    // A spare has no rotation of its own (ops control uses it).
    if (aircraft.spare) return { error: 'aircraftSpare', index: i };
    if (!Number.isInteger(spec.dep) || spec.dep < 0 || spec.dep >= 1440 || spec.dep % 5 !== 0) return { error: 'timeInvalid', index: i };
    if (!Number.isInteger(spec.days) || spec.days < 1 || spec.days > DAYS_ALL) return { error: 'daysInvalid', index: i };
    const type = getAircraftType(aircraft.typeId);
    if (!Number.isInteger(spec.groundMin) || spec.groundMin < minTurn(state, route.airlineId, type.category)) return { error: 'groundTooShort', index: i };
    if (spec.groundMin > MAX_GROUND_MIN) return { error: 'groundTooLong', index: i };
    // Freighters fly freighter routes, passenger aircraft passenger routes (Phase 11.5b).
    if (isFreighter(type) !== !!route.freight) return { error: route.freight ? 'freighterNeeded' : 'passengerAircraftNeeded', index: i };
    const problem = checkLegs(world, type, route);
    if (problem) return { error: problem, index: i };
    const curfew = curfewProblem(world, type.id, route, spec, state.time);
    if (curfew) return { error: curfew, index: i };
    // Crew duty limits (2026-12-12): some legal crewing must exist (2–4 pilots, turnaround, night stop or slip crew).
    const duty = dutyProblem(world, type.id, route, spec, state.time);
    if (duty) return { error: duty, index: i };
    // Noise rules (Phase 12.3): Chapter 2 bans and night limits for marginally compliant aircraft.
    const noise = noiseProblem(world, aircraft, route, spec, state.time);
    if (noise) return { error: noise, index: i };
    // The aircraft can't be in two places: other routes' pairs and this route's other pairs.
    // Routes flying in another season don't use the aircraft at the same time (2026-12-10).
    const others = pairsOfAircraft(state, aircraft.id)
      .filter((p) => p.routeId !== route.id && periodsOverlap(state.routes[p.routeId]?.season, route.season))
      .flatMap((p) => {
        const r = state.routes[p.routeId];
        return r ? busyIntervals(world, aircraft.typeId, r, p, minTurn(state, route.airlineId, getAircraftType(aircraft.typeId).category)) : [];
      })
      .concat(contractBusy(state, world, aircraft.id));
    const mineOther = specs.flatMap((s, j) => (j !== i && s.aircraftId === spec.aircraftId ? busy[j]! : []));
    // (Flights saved like this in older games may stay as they are; the timeline marks them.)
    const s = specs[i]!;
    const was = s.id ? state.flights[s.id] : undefined;
    const kept = was && was.aircraftId === s.aircraftId && was.dep === s.dep && was.days === s.days && was.groundMin === s.groundMin;
    if (!kept && clashesItself(busy[i]!)) return { error: 'overlap', index: i };
    if (busy[i]!.some((a) => [...others, ...mineOther].some((b) => overlaps(a, b)))) return { error: 'overlap', index: i };
    hours.set(aircraft.id, (hours.get(aircraft.id) ?? aircraftHours(state, aircraft.id, route.id, route.season)) + roundTripHours(type, route.distanceKm) * dayCount(spec.days));
    if (hours.get(aircraft.id)! > WEEKLY_AVAILABLE_HOURS[type.category] + 1e-9) return { error: 'aircraftBusy', index: i };
  }
  return null;
}

/** Next free flight number (odd) of an airline, not used by any route or pair. */
export function freeFlightNumber(state: GameState, airlineId: string, from = 101): number {
  const used = new Set<number>();
  for (const r of Object.values(state.routes)) if (r.airlineId === airlineId) used.add(r.flightNumber);
  for (const p of Object.values(state.flights)) if (p.airlineId === airlineId) used.add(p.flightNumber);
  let n = from % 2 === 1 ? from : from + 1;
  while (used.has(n)) n += 2;
  return n;
}

/** Replaces a route's pairs (Detailed scheduling). Existing pairs keep their flight numbers. */
export function setRoutePairs(state: GameState, route: Route, specs: readonly FlightSpec[]): void {
  const old = new Map(pairsOfRoute(state, route.id).map((p) => [p.id, p]));
  for (const id of old.keys()) delete state.flights[id];
  const add = (spec: FlightSpec, id: string, flightNumber: number) => {
    const fares = spec.fares ?? old.get(id)?.fares;
    const off = old.get(id)?.off;
    state.flights[id] = { id, airlineId: route.airlineId, routeId: route.id, aircraftId: spec.aircraftId, flightNumber, dep: spec.dep, days: spec.days, groundMin: spec.groundMin, ...(fares ? { fares } : {}), ...(off ? { off } : {}) };
  };
  // Kept pairs first (they keep their numbers), then new ones get free numbers.
  for (const spec of specs) {
    const kept = spec.id ? old.get(spec.id) : undefined;
    if (kept) add(spec, kept.id, kept.flightNumber);
  }
  const numbered = new Set(Object.values(state.flights).filter((p) => p.routeId === route.id).map((p) => p.flightNumber));
  for (const spec of specs) {
    if (spec.id && old.has(spec.id)) continue;
    if (spec.id && spec.flightNumber && !state.flights[spec.id]) {
      const free = !Object.values(state.flights).some((p) => p.airlineId === route.airlineId && p.flightNumber === spec.flightNumber);
      numbered.add(spec.flightNumber);
      add(spec, spec.id, free ? spec.flightNumber : freeFlightNumber(state, route.airlineId, route.flightNumber + 2));
      continue;
    }
    const flightNumber = numbered.has(route.flightNumber) ? freeFlightNumber(state, route.airlineId, route.flightNumber + 2) : route.flightNumber;
    numbered.add(flightNumber);
    add(spec, nextId(state, 'F'), flightNumber);
  }
  syncRoute(state, route);
}

/** Keeps a route's summary fields (frequency, main aircraft) in line with its pairs. */
export function syncRoute(state: GameState, route: Route): void {
  const pairs = pairsOfRoute(state, route.id);
  route.frequency = pairs.reduce((s, p) => s + dayCount(p.days), 0);
  if (pairs[0]) route.aircraftId = pairs[0].aircraftId;
}

// ─── Simple scheduling: the game plans the times ──────────────────────────────────

const FIRST_DEPARTURE = 6 * 60;
const LAST_DEPARTURE = 21 * 60;

/** Interleaves routes' round trips: per pass, a route with three times the frequency of the smallest gets three. */
function interleave(routes: readonly Route[]): Route[] {
  const queue: Route[] = [];
  const left = new Map(routes.map((r) => [r.id, r.frequency]));
  const smallest = Math.max(1, Math.min(...routes.map((r) => r.frequency)));
  while ([...left.values()].some((n) => n > 0)) {
    for (const r of routes) {
      const per = Math.max(1, Math.round(r.frequency / smallest));
      for (let i = 0; i < per && left.get(r.id)! > 0; i++) {
        queue.push(r);
        left.set(r.id, left.get(r.id)! - 1);
      }
    }
  }
  return queue;
}

/** One round trip of a planned week. */
interface PlannedPair { route: Route; dep: number; ground: number; days: number }
/** Steps in which a gap in the week is looked for (minutes). */
const GAP_STEP = 15;

/**
 * Plans an aircraft's week from its routes' frequencies (Simple scheduling): round trips one after the other from
 * 06:00 hub time, no departures from the hub after 21:00, routes interleaved so each spreads over the week.
 *
 * All-year and summer flights are planned in a row; winter flights, and trips the row has no time for, go into real
 * gaps. `missing`: round trips no gap was found for (2026-12-28: they were laid over Monday's flights, and summer and
 * winter routes were planned as if they flew together; a double-booked aircraft was three hours late every week).
 */
export function planWeek(state: GameState, world: EngineWorld, aircraftId: string, routes: readonly Route[]): { pairs: PlannedPair[]; missing: number } {
  const aircraft = state.aircraft[aircraftId];
  if (!aircraft || !routes.length) return { pairs: [], missing: 0 };
  const turn = minTurn(state, aircraft.airlineId, getAircraftType(aircraft.typeId).category);
  // Charter flights keep the times agreed with the client.
  const fixed = contractBusy(state, world, aircraftId);
  for (const p of pairsOfAircraft(state, aircraftId)) {
    const r = state.routes[p.routeId];
    if (r?.charter) fixed.push(...busyIntervals(world, aircraft.typeId, r, p, turn));
  }
  const winter = routes.some((r) => r.season?.kind !== 'winter') ? routes.filter((r) => r.season?.kind === 'winter') : [];
  const queue = interleave(routes.filter((r) => !winter.includes(r)));
  const later = interleave(winter);

  // Same route, departure time and ground time on several days = one pair with several weekdays. First with good times
  // for long flights and a few spare minutes after each trip (2026-12-23); the fuller the week, the tighter.
  // `patience`: how long an aircraft waits at the base for a good departure (minutes); 0 = back to back.
  const add = (pairs: Map<string, PlannedPair>, route: Route, dep: number, ground: number, day: number) => {
    const key = `${route.id}|${dep}|${ground}`;
    const entry = pairs.get(key) ?? { route, dep, ground, days: 0 };
    entry.days |= dayBit(day);
    pairs.set(key, entry);
  };
  const plan = (patience: number) => {
    const good = patience > 0;
    const pairs = new Map<string, PlannedPair>();
    const busy: { route: Route; at: [number, number] }[] = [];
    const over: Route[] = [];
    let cursor = FIRST_DEPARTURE; // hub local minutes since Monday 00:00
    for (const route of queue) {
      const shape = tripShape(world, aircraft.typeId, route, state.time);
      const { out, back } = shape;
      const long = good && !route.freight && out >= LONG_FLIGHT_MIN;
      const last = long ? 23 * 60 + 30 : LAST_DEPARTURE;
      const tod = cursor % 1440;
      if (tod > last || tod < FIRST_DEPARTURE) {
        // Night stop at the hub: wait for 06:00.
        cursor = (Math.floor(cursor / 1440) + (tod > last ? 1 : 0)) * 1440 + FIRST_DEPARTURE;
      }
      const ground = () => (long ? goodGround(shape, cursor % 1440, turn) : turn);
      const refused = (odd: boolean) => {
        const spec = { dep: cursor % 1440, groundMin: ground() };
        return curfewProblem(world, aircraft.typeId, route, spec, state.time) || dutyProblem(world, aircraft.typeId, route, spec, state.time) || (odd && Math.max(...tripMisfit(shape, spec.dep, spec.groundMin)) > ODD_MIN);
      };
      // Night curfews (Phase 7.2) and crew duty limits (2026-12-12): wait until the trip fits, in half-hour steps (at
      // most a day).
      const from = cursor;
      for (let tries = 0; tries < patience / 30 && refused(long); tries++) cursor += 30;
      if (refused(long)) {
        // No usual time in reach: the first that is allowed.
        cursor = from;
        for (let tries = 0; tries < 48 && refused(false); tries++) cursor += 30;
      }
      const dep = cursor % 1440;
      const stay = ground();
      const day = Math.floor(cursor / 1440) % 7;
      const start = day * 1440 + dep;
      const at: [number, number] = [start, start + out + stay + back + turn];
      if (busy.some((x) => overlaps(x.at, at)) || fixed.some((x) => overlaps(x, at))) over.push(route);
      else {
        busy.push({ route, at });
        add(pairs, route, dep, stay, day);
      }
      cursor += out + stay + back + turn + (good ? PLANNED_BUFFER_MIN : 0);
    }
    return { pairs, busy, over, end: cursor };
  };
  let chosen = plan(MINUTES_PER_DAY);
  for (const patience of [480, 240, 120, 0]) {
    if (chosen.end <= FIRST_DEPARTURE + MINUTES_PER_WEEK) break;
    chosen = plan(patience);
  }
  const { pairs, busy, over } = chosen;
  // What is left goes into gaps, each route's trips spread over the week.
  let missing = 0;
  const placed = new Map<string, number>();
  for (const route of [...over, ...later]) {
    const shape = tripShape(world, aircraft.typeId, route, state.time);
    const long = !route.freight && shape.out >= LONG_FLIGHT_MIN;
    const n = placed.get(route.id) ?? 0;
    placed.set(route.id, n + 1);
    const taken = [...busy.filter((x) => periodsOverlap(x.route.season, route.season)).map((x) => x.at), ...fixed];
    let found = false;
    for (let k = 0; k < 7 && !found; k++) {
      const day = (Math.floor((n * 7) / Math.max(1, route.frequency)) + k) % 7;
      for (let dep = FIRST_DEPARTURE; dep <= (long ? 23 * 60 + 30 : LAST_DEPARTURE); dep += GAP_STEP) {
        const ground = long ? goodGround(shape, dep, turn) : turn;
        const start = day * 1440 + dep;
        const at: [number, number] = [start, start + shape.out + ground + shape.back + turn];
        if (taken.some((x) => overlaps(x, at))) continue;
        const spec = { dep, groundMin: ground };
        if (curfewProblem(world, aircraft.typeId, route, spec, state.time) || dutyProblem(world, aircraft.typeId, route, spec, state.time)) continue;
        busy.push({ route, at });
        add(pairs, route, dep, ground, day);
        found = true;
        break;
      }
    }
    if (!found) missing++;
  }
  return { pairs: [...pairs.values()], missing };
}

/** The scheduled routes an aircraft flies in Simple scheduling (charter routes keep their own times). */
const simpleRoutes = (state: GameState, aircraftId: string): Route[] =>
  Object.values(state.routes)
    .filter((r) => r.aircraftId === aircraftId && !r.charter)
    .sort((a, b) => a.flightNumber - b.flightNumber);

/** Is there time in the aircraft's week for a route as set (instead of what it is now)? A week that was already too full
 * may stay so, but not get fuller. */
export function fitsWeek(state: GameState, world: EngineWorld, aircraftId: string, route: Route): boolean {
  const now = simpleRoutes(state, aircraftId);
  const { missing } = planWeek(state, world, aircraftId, [...now.filter((r) => r.id !== route.id), route]);
  return missing === 0 || missing <= planWeek(state, world, aircraftId, now).missing;
}

/** Plans an aircraft's flights again (Simple scheduling). Round trips there is no time for are taken off the route. */
export function autoPlanAircraft(state: GameState, world: EngineWorld, aircraftId: string): void {
  const routes = simpleRoutes(state, aircraftId);
  const { pairs } = planWeek(state, world, aircraftId, routes);
  for (const p of pairsOfAircraft(state, aircraftId)) if (!state.routes[p.routeId]?.charter) delete state.flights[p.id];
  for (const { route, dep, ground, days } of pairs) {
    const id = nextId(state, 'F');
    state.flights[id] = { id, airlineId: route.airlineId, routeId: route.id, aircraftId, flightNumber: route.flightNumber, dep, days, groundMin: ground };
  }
  for (const r of routes) {
    const flown = pairs.filter((p) => p.route.id === r.id).reduce((n, p) => n + dayCount(p.days), 0);
    if (flown) r.frequency = flown;
  }
}

/** Is the aircraft planned for two flights at once? */
function doubleBooked(state: GameState, world: EngineWorld, a: Aircraft): boolean {
  const turn = minTurn(state, a.airlineId, getAircraftType(a.typeId).category);
  const all = pairsOfAircraft(state, a.id).flatMap((p) => {
    const r = state.routes[p.routeId];
    return r && !r.charter ? busyIntervals(world, a.typeId, r, p, turn).map((at) => ({ season: r.season, at })) : [];
  });
  return all.some((x, i) => all.some((y, j) => j > i && periodsOverlap(x.season, y.season) && overlaps(x.at, y.at)));
}

/** Saves from before 2.2 (and Simple games after loading): make sure every route has its pairs. */
export function ensureFlights(state: GameState, world: EngineWorld): void {
  if (state.options.scheduling !== 'simple') return;
  const planned = new Set(Object.values(state.flights).map((p) => p.routeId));
  const missing = new Set(Object.values(state.routes).filter((r) => !planned.has(r.id)).map((r) => r.aircraftId));
  // Weeks planned before 2026-12-28 can have two flights at once (see planWeek).
  for (const a of Object.values(state.aircraft)) if (doubleBooked(state, world, a)) missing.add(a.id);
  for (const id of missing) autoPlanAircraft(state, world, id);
}

/** Switching a game to Detailed scheduling: the planned pairs stay; each gets its own flight number. */
export function makeDetailed(state: GameState): void {
  state.options.scheduling = 'detailed';
  for (const route of Object.values(state.routes)) {
    pairsOfRoute(state, route.id).forEach((pair, i) => {
      if (i > 0) pair.flightNumber = freeFlightNumber(state, route.airlineId, route.flightNumber + 2);
    });
  }
}

/** Hub of a route as an airport (helper for screens). */
export const hubOf = (world: EngineWorld, route: Route): Airport | undefined => world.airportById.get(route.originId);

export type { FlightPair };
