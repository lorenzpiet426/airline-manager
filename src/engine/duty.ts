// Crew duty limits (2026-12-12): how each flight pair is crewed under the EU flight time limitations (src/data/ftl.ts),
// what that costs (relief pilots, hotel nights) and whether a timetable can be crewed legally at all.
// Every pair starts and ends at a crew base (the route's origin), where crews can always change. At the destination:
//  - turnaround: the crew that flew out flies back (one duty of 2 sectors, a long ground time counts as split duty);
//  - night stop: the aircraft stays long enough for its crew's rest; each flight is its own duty, one hotel night;
//  - slip: the arriving crew rests in a hotel and flies back on the route's next departure after its rest (as long-haul
//    airlines do); a rested crew that arrived earlier takes this aircraft back.
// The cheapest legal way is chosen (relief pilots cost per duty hour, hotels per night). Only a flight that even 4
// pilots may not fly is refused.
import {
  ACCLIMATISE_ZONES_MIN,
  AUGMENTED_FDP_MIN,
  DISCRETION_AUGMENTED_MIN,
  DISCRETION_MIN,
  fdpBaseMin,
  fdpLimitMin,
  HOTEL_NIGHT_USD,
  POST_FLIGHT_MIN,
  RELIEF_PILOT_HOUR_USD,
  REPORT_MIN,
  REST_AWAY_MIN,
  SPLIT_BREAK_MIN,
  STANDBY_PER_PAIRS,
  UNKNOWN_STATE_FDP_MIN,
} from '../data/ftl';
import { getAircraftType, type AircraftType } from '../data/aircraft';
import { ratingFamily } from '../data/crews';
import { pairBlocks, type FlightSpec } from './schedule';
import type { Airline, GameState, Route } from './state';
import { MINUTES_PER_WEEK, utcOffsetMin, type SimTime } from './time';
import { dayCount, hasDay } from './timetable';
import type { EngineWorld } from './world';
import { stationOf } from './bases';

export type CrewPattern = 'turn' | 'nightStop' | 'slip';

/** One flight duty period of a pair. */
export interface Duty {
  /** Which flights of the pair it covers: 0 = out, 1 = back. */
  legs: (0 | 1)[];
  /** Minutes from the outbound departure (pair time) to reporting and to the end of the duty, as planned. */
  start: number;
  end: number;
  /** Planned length and the legal limit (minutes), with the pilots it needs (2–4). */
  fdp: number;
  limit: number;
  pilots: number;
  /** Extra minutes the captain may allow on the day. */
  discretion: number;
}

export interface CrewPlan {
  pattern: CrewPattern;
  duties: Duty[];
  /** Pilots on each flight (out, back). */
  pilots: [number, number];
  /** True when no legal crewing exists (a flight longer than even 4 pilots may fly). */
  illegal: boolean;
}

const rest = (fdp: number) => Math.max(REST_AWAY_MIN, fdp);

/** The limit for a duty with the pilots it needs, or null when even 4 pilots may not fly it. */
function crewFor(type: AircraftType, fdp: number, base: number, sectors: number): { pilots: number; limit: number; discretion: number } | null {
  const two = fdpLimitMin(0, sectors, base);
  if (fdp <= two) return { pilots: 2, limit: two, discretion: DISCRETION_MIN };
  // A relief crew needs a rest place on board and allows at most 3 sectors.
  if (sectors > 3) return null;
  const aug = AUGMENTED_FDP_MIN[type.category === 'widebody' ? 'bunk' : 'seat'];
  for (const pilots of [3, 4] as const) if (fdp <= aug[pilots]) return { pilots, limit: aug[pilots], discretion: DISCRETION_AUGMENTED_MIN };
  return null;
}

const planCache = new Map<string, CrewPlan>();

/**
 * How a pair is crewed. `time` picks the summer/winter time zones. Cached per type, route, time and ground time.
 */
export function crewPlan(world: EngineWorld, typeId: string, route: Pick<Route, 'originId' | 'destinationId' | 'distanceKm' | 'freight'>, spec: Pick<FlightSpec, 'dep' | 'groundMin'>, time: SimTime): CrewPlan {
  const from = world.airportById.get(route.originId)!;
  const to = world.airportById.get(route.destinationId)!;
  const shift = utcOffsetMin(to.tz, time) - utcOffsetMin(from.tz, time);
  const key = `${typeId}|${route.originId}|${route.destinationId}|${route.freight?.viaId ?? ''}|${spec.dep}|${spec.groundMin}|${shift}`;
  const hit = planCache.get(key);
  if (hit) return hit;
  const type = getAircraftType(typeId);
  const { out, back } = pairBlocks(world, typeId, route);
  const report = REPORT_MIN[type.category];
  const sectorsEach = route.freight?.viaId ? 2 : 1;
  // Turnaround: one duty from reporting at the base to landing back, the ground time as a split duty if long enough.
  const turnFdp = report + out + spec.groundMin + back + POST_FLIGHT_MIN;
  const breakMin = spec.groundMin - POST_FLIGHT_MIN - 15;
  const splitExt = breakMin >= SPLIT_BREAK_MIN ? Math.floor(breakMin / 2) : 0;
  const turnCrew = crewFor(type, turnFdp, fdpBaseMin(spec.dep - report) + splitExt, 2 * sectorsEach);
  // One-way duties (night stop or slip): out from the base, back from the destination (local or home time).
  const outFdp = report + out + POST_FLIGHT_MIN;
  const backFdp = report + back + POST_FLIGHT_MIN;
  const backLocal = spec.dep + out + spec.groundMin + shift - report;
  const backBase = Math.abs(shift) >= ACCLIMATISE_ZONES_MIN ? Math.min(UNKNOWN_STATE_FDP_MIN, fdpBaseMin(backLocal - shift)) : fdpBaseMin(backLocal);
  const outCrew = crewFor(type, outFdp, fdpBaseMin(spec.dep - report), sectorsEach);
  const backCrew = crewFor(type, backFdp, backBase, sectorsEach);
  const oneWay = (pattern: 'nightStop' | 'slip'): CrewPlan => ({
    pattern,
    duties: [
      { legs: [0], start: -report, end: out + POST_FLIGHT_MIN, fdp: outFdp, limit: outCrew!.limit, pilots: outCrew!.pilots, discretion: outCrew!.discretion },
      { legs: [1], start: out + spec.groundMin - report, end: out + spec.groundMin + back + POST_FLIGHT_MIN, fdp: backFdp, limit: backCrew!.limit, pilots: backCrew!.pilots, discretion: backCrew!.discretion },
    ],
    pilots: [outCrew!.pilots, backCrew!.pilots],
    illegal: false,
  });
  let plan: CrewPlan;
  const canOneWay = !!outCrew && !!backCrew;
  const nightStop = canOneWay && spec.groundMin - POST_FLIGHT_MIN - report >= rest(outFdp);
  if (nightStop) {
    plan = oneWay('nightStop');
  } else if (turnCrew && turnCrew.pilots === 2) {
    plan = turnPlan(turnCrew, turnFdp, report);
  } else if (turnCrew && canOneWay) {
    // Relief pilots for the whole turnaround, or a hotel for the slip crew (about a day): the cheaper one.
    const relief = (turnCrew.pilots - 2) * (turnFdp / 60) * RELIEF_PILOT_HOUR_USD;
    const hotel = (outCrew!.pilots + cabinGuess(type)) * HOTEL_NIGHT_USD;
    plan = relief <= hotel ? turnPlan(turnCrew, turnFdp, report) : oneWay('slip');
  } else if (turnCrew) {
    plan = turnPlan(turnCrew, turnFdp, report);
  } else if (canOneWay) {
    plan = oneWay('slip');
  } else {
    plan = { pattern: 'slip', duties: [], pilots: [4, 4], illegal: true };
  }
  if (planCache.size > 50_000) planCache.clear();
  planCache.set(key, plan);
  return plan;
}

const turnPlan = (c: { pilots: number; limit: number; discretion: number }, fdp: number, report: number): CrewPlan => ({
  pattern: 'turn',
  duties: [{ legs: [0, 1], start: -report, end: fdp - report, fdp, limit: c.limit, pilots: c.pilots, discretion: c.discretion }],
  pilots: [c.pilots, c.pilots],
  illegal: false,
});

/** Rough cabin crew size, only to compare relief pilots with hotel nights. */
const cabinGuess = (type: AircraftType) => Math.max(1, Math.ceil(type.seats.typical / 50)) + (type.category === 'widebody' ? 4 : 0);

/** The timetable check: a pair no legal crew can fly. */
export function dutyProblem(world: EngineWorld, typeId: string, route: Pick<Route, 'originId' | 'destinationId' | 'distanceKm' | 'freight'>, spec: Pick<FlightSpec, 'dep' | 'groundMin'>, time: SimTime): 'dutyTooLong' | null {
  return crewPlan(world, typeId, route, spec, time).illegal ? 'dutyTooLong' : null;
}

/**
 * Hotel nights a week of an airline's crews (crew members × nights): night stops one night per crew; slip crews wait for
 * the route's next departure after their rest. Charter and seasonal routes resting now are skipped.
 */
export function hotelNightsPerWeek(state: GameState, world: EngineWorld, airline: Airline, cabinOf: (aircraftId: string) => number): number {
  const byRoute = new Map<string, { pair: (typeof state.flights)[string]; route: Route }[]>();
  for (const pair of Object.values(state.flights)) {
    if (pair.airlineId !== airline.id) continue;
    const route = state.routes[pair.routeId];
    if (!route || route.charter) continue;
    (byRoute.get(route.id) ?? byRoute.set(route.id, []).get(route.id)!).push({ pair, route });
  }
  let total = 0;
  for (const list of byRoute.values()) {
    // Return departures of the route in the week (minutes from Monday 00:00, origin local).
    const returns: number[] = [];
    for (const { pair, route } of list) {
      const a = state.aircraft[pair.aircraftId];
      if (!a) continue;
      const { out } = pairBlocks(world, a.typeId, route);
      for (let d = 0; d < 7; d++) if (hasDay(pair.days, d)) returns.push((d * 1440 + pair.dep + out + pair.groundMin) % MINUTES_PER_WEEK);
    }
    returns.sort((x, y) => x - y);
    for (const { pair, route } of list) {
      const a = state.aircraft[pair.aircraftId];
      if (!a) continue;
      const plan = crewPlan(world, a.typeId, route, pair, state.time);
      if (plan.pattern === 'turn') continue;
      const crew = plan.pilots[0] + cabinOf(a.id);
      const days = dayCount(pair.days);
      if (plan.pattern === 'nightStop') {
        total += crew * days * Math.max(1, Math.round(pair.groundMin / 1440));
        continue;
      }
      const { out } = pairBlocks(world, a.typeId, route);
      for (let d = 0; d < 7; d++) {
        if (!hasDay(pair.days, d)) continue;
        // Ready to fly again: landed, off duty, rested.
        const ready = d * 1440 + pair.dep + out + POST_FLIGHT_MIN + REST_AWAY_MIN;
        const next = returns.find((r) => r >= ready % MINUTES_PER_WEEK) ?? (returns[0] ?? 0) + MINUTES_PER_WEEK;
        const wait = ((next - (ready % MINUTES_PER_WEEK) + MINUTES_PER_WEEK) % MINUTES_PER_WEEK) + REST_AWAY_MIN;
        total += crew * Math.max(1, Math.round(wait / 1440));
      }
    }
  }
  return total;
}

/** Standby crews per day at each base and licence family ("station|family"): the airline's own numbers, else the default. */
export function standbyCrews(state: GameState, airline: Airline): Map<string, number> {
  const pairs = new Map<string, number>();
  for (const pair of Object.values(state.flights)) {
    if (pair.airlineId !== airline.id) continue;
    const a = state.aircraft[pair.aircraftId];
    const route = state.routes[pair.routeId];
    if (!a || !route || route.charter) continue;
    const key = `${stationOf(airline, a)}|${ratingFamily(a.typeId)}`;
    pairs.set(key, (pairs.get(key) ?? 0) + dayCount(pair.days) / 7);
  }
  const out = new Map<string, number>();
  for (const [key, perDay] of pairs) out.set(key, airline.crew?.standby?.[key] ?? standbyDefault(perDay));
  for (const [key, n] of Object.entries(airline.crew?.standby ?? {})) if (!out.has(key)) out.set(key, n);
  return out;
}

/** Default standby crews: one per 10 pairs a day, rounded (a very small airline keeps none unless it chooses to). */
export const standbyDefault = (pairsPerDay: number) => Math.round(pairsPerDay / STANDBY_PER_PAIRS);

/** Sets the standby crews of a base and family (null = the default). */
export function setStandby(state: GameState, airlineId: string, station: string, family: string, count: number | null): 'unknownAirline' | 'standbyInvalid' | null {
  const airline = state.airlines[airlineId];
  if (!airline?.crew) return 'unknownAirline';
  if (count !== null && (!Number.isInteger(count) || count < 0 || count > 50)) return 'standbyInvalid';
  const key = `${station}|${family}`;
  const standby = { ...(airline.crew.standby ?? {}) };
  if (count === null) delete standby[key];
  else standby[key] = count;
  airline.crew.standby = standby;
  return null;
}
