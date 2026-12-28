// Travellers and seats on a route (2026-12-27): how many people want to fly between two airports in a week, how many of the
// seats on offer other airlines need for passengers changing planes at their hubs, and who offers the seats. Pure
// reading of the same market model the game plays with; nothing here changes a result.
import type { Airport } from '../data/types';
import type { ModelId } from '../data/businessModels';
import { getAircraftType } from '../data/aircraft';
import { aircraftFor } from './ai';
import { modelContext, setupOf } from './businessModel';
import { competitorsOn, demandSeason, market, nearbyCounted, nearbyTravellers, routeWeek, seasonCapacity, unseatedShare } from './economics';
import { distanceKm } from './geo';
import { loyaltyPull } from './loyalty';
import { pairsOfRoute } from './schedule';
import { outOfSeason } from './seasons';
import type { Airline, CabinLayout, GameState, Route, RouteStats } from './state';
import { toDate } from './time';
import { dayCount } from './timetable';
import { realLegTransfers } from './transfers';
import type { EngineWorld } from './world';
import { RAMP_WEEKS } from './weekReview';
import { conditionsOf, type Conditions } from './worldEvents';

export interface SeatSupplier {
  id: string;
  name: string;
  /** The airline looked at, another airline of the player's group, or a rival. */
  kind: 'own' | 'group' | 'rival';
  /** Round trips and seats a week (seats: each way). */
  weekly: number;
  seats: number;
}

export interface SeatMarket {
  /** People who want to fly between the two cities, a week each way (this month). */
  travellers: number;
  /** People around the same cities' other airports who would use these two as well. */
  nearby: number;
  /** Passengers the airlines bring from and to other flights at their hubs, a week each way. */
  connecting: number;
  /** All seats a week each way. */
  seats: number;
  suppliers: SeatSupplier[];
  /**
   * Travellers and connecting passengers ÷ the seats; null when nobody flies. Without the `nearby` ones: the other
   * airports' airlines already carry most of them, and counting them predicted a new flight's load factor worse.
   */
  ratio: number | null;
  verdict: SeatVerdict;
  /** How full flights there really are (0–1): the airline's own, else a trial flight's (see `withLoad`). */
  load?: number;
  /** What the numbers start from. */
  basis: SeatBasis;
}

/**
 * How sure the numbers are (2026-12-27). measured: passengers and seats counted on this route (Eurostat; how the seats
 * split between the airlines is an estimate); passengers: real passengers (airports' own counts, US tickets), the seats
 * worked out from them; estimate: both from the game's model. Past years are scaled back from today: an estimate too.
 */
export type SeatBasis = 'measured' | 'passengers' | 'estimate';
/** The first year whose travel is close enough to the counted years to call the numbers real. */
const REAL_SINCE = 2023;

function basisOf(world: EngineWorld, a: Airport, b: Airport, m: ReturnType<typeof market>, year: number): SeatBasis {
  if (!m.observed || year < REAL_SINCE) return 'estimate';
  if (m.counted || m.trips) return 'passengers';
  return world.realAirlines?.observedSeatsPerFlight(a.id, b.id) || world.realAirlines?.observedSeatsPerFlight(b.id, a.id) ? 'measured' : 'passengers';
}

/**
 * none: nobody flies; room: more people than the seats can take; balanced; crowded: many seats stay empty. Limits from a
 * trial daily flight on 2,700 routes from five hubs (docs/DATA_SOURCES.md): with 5,000 travellers a week or more it was
 * 85 % full above a ratio of 1.2, 60 % around 1 and 45 % below 0.85.
 */
export type SeatVerdict = 'none' | 'room' | 'balanced' | 'crowded' | 'cheap';

export const SEAT_VERDICT = { room: 1.1, crowded: 0.9 };

export function verdictOf(ratio: number | null): SeatVerdict {
  if (ratio === null) return 'none';
  return ratio >= SEAT_VERDICT.room ? 'room' : ratio >= SEAT_VERDICT.crowded ? 'balanced' : 'crowded';
}

/**
 * The verdict with how full flights there are (2026-12-28). `travellers` are people at normal fares; where airlines fight
 * with low fares many more fly, so a route with twice the seats it normally needs can still be 88 % full. It said "too
 * many seats" there. cheap: well filled, but only thanks to low fares.
 */
export const LOAD_VERDICT = { full: 0.78, thin: 0.58 };
export function withLoad(m: SeatMarket, load: number | null | undefined): SeatMarket {
  if (load === null || load === undefined || m.ratio === null) return m;
  const verdict: SeatVerdict = load >= LOAD_VERDICT.full ? (m.ratio >= SEAT_VERDICT.crowded ? 'room' : 'cheap') : load >= LOAD_VERDICT.thin ? 'balanced' : 'crowded';
  return { ...m, load, verdict };
}

/** How full flights on a pair are: the airline's own over the last four weeks once people know the route, else a trial's. */
export function loadOn(state: GameState, world: EngineWorld, airline: Airline, a: Airport, b: Airport, conditions = conditionsOf(state, world)): number | null {
  const route = Object.values(state.routes).find((r) => r.airlineId === airline.id && !r.charter && !r.freight && ((r.originId === a.id && r.destinationId === b.id) || (r.originId === b.id && r.destinationId === a.id)));
  if (route && !outOfSeason(route, state.time) && state.time - route.openedAt >= RAMP_WEEKS * 7 * 1440) {
    const weeks = (state.finance[airline.id]?.history.slice(-4) ?? []).map((w) => w.routes[route.id]).filter((r): r is RouteStats => !!r);
    const seats = weeks.reduce((n, r) => n + r.seats, 0);
    if (seats > 0) return Math.min(1, weeks.reduce((n, r) => n + r.pax, 0) / seats);
  }
  return trialLoad(state, world, airline, a, b, distanceKm(a, b), conditions);
}

/** An airline's round trips and seats a week (each way) on its route, from the timetable. */
export function ownSeats(state: GameState, route: Route): { weekly: number; seats: number } {
  let weekly = 0;
  let seats = 0;
  for (const p of pairsOfRoute(state, route.id)) {
    const a = state.aircraft[p.aircraftId];
    if (!a) continue;
    const days = dayCount(p.days);
    weekly += days;
    seats += days * a.seats;
  }
  return { weekly, seats };
}

/** The seat market with the airline's flights as they are, or as `plan` would make them (the route planner). */
export function seatMarket(
  state: GameState,
  world: EngineWorld,
  airlineId: string,
  a: Airport,
  b: Airport,
  { plan, conditions = conditionsOf(state, world), at = state.time }: { plan?: { weekly: number; seats: number; connecting: number }; conditions?: Conditions; at?: number } = {},
): SeatMarket {
  const date = toDate(at);
  const m = market(world, a, b);
  const growth = conditions.growth(a, b);
  const mood = m.businessShare * conditions.demand(a, b, 'business') + (1 - m.businessShare) * conditions.demand(a, b, 'leisure');
  const season = demandSeason(world, a, b, m.businessShare, date);
  const travellers = m.weeklyPax * (1 - unseatedShare(world, a, b)) * season * growth * mood;
  // Travellers from around the same cities' other airports who would come here too.
  const nearby = world.realAirlines ? nearbyTravellers(world, nearbyCounted(world, a, b, state.ai)) * season * growth * mood : 0;
  const suppliers: SeatSupplier[] = [];
  let connecting = 0;

  for (const r of Object.values(state.routes)) {
    if (r.charter || r.freight || !((r.originId === a.id && r.destinationId === b.id) || (r.originId === b.id && r.destinationId === a.id))) continue;
    const own = r.airlineId === airlineId;
    if (own && plan) continue;
    if (outOfSeason(r, at)) continue;
    const s = ownSeats(state, r);
    if (!s.weekly) continue;
    suppliers.push({ id: r.airlineId, name: state.airlines[r.airlineId]?.name ?? r.airlineId, kind: own ? 'own' : 'group', ...s });
    const week: RouteStats | undefined = state.finance[r.airlineId]?.history.at(-1)?.routes[r.id];
    connecting += Math.min(s.seats, (week?.transfer ?? 0) / 2);
  }
  if (plan && plan.weekly > 0) {
    suppliers.push({ id: airlineId, name: state.airlines[airlineId]?.name ?? airlineId, kind: 'own', weekly: plan.weekly, seats: plan.seats });
    connecting += Math.min(plan.seats, plan.connecting);
  }

  const real = world.realAirlines;
  const capacity = seasonCapacity(world, a, b, date);
  const seen = real?.observedSeatsPerFlight(a.id, b.id) ?? null;
  for (const c of competitorsOn(world, a, b, undefined, state.ai) ?? []) {
    const airline = real?.byId.get(c.airlineId);
    const weekly = c.weekly * growth * conditions.capacity(a, b, c.model) * capacity;
    const each = airline ? (aircraftFor(airline, m.distanceKm, date.getUTCFullYear(), seen, { world, a, b })?.seats ?? 0) : 0;
    if (!each || weekly < 0.05) continue;
    const seats = weekly * each;
    suppliers.push({ id: c.airlineId, name: c.name, kind: 'rival', weekly, seats });
    const through = airline ? (realLegTransfers(world, airline, a.id, b.id, state.ai)?.pax ?? 0) * growth * mood * season : 0;
    connecting += Math.min(seats, through);
  }
  const order = { own: 0, group: 1, rival: 2 };
  suppliers.sort((x, y) => order[x.kind] - order[y.kind] || y.seats - x.seats);
  const seats = suppliers.reduce((n, s) => n + s.seats, 0);
  const ratio = seats > 0 ? (travellers + connecting) / seats : null;
  return { travellers, nearby, connecting, seats, suppliers, ratio, verdict: verdictOf(ratio), basis: basisOf(world, a, b, m, date.getUTCFullYear()) };
}

/** Everywhere people want to fly from a station: routes somebody flies, and the biggest nobody does. */
export function marketDestinations(state: GameState, world: EngineWorld, station: Airport, { minWeekly = 40, unflown = 25 } = {}): Airport[] {
  const ids = new Set<string>();
  for (const r of world.realAirlines?.routesAt(station.id) ?? []) ids.add(r.a === station.id ? r.b : r.a);
  for (const k of Object.keys(state.ai?.routes ?? {})) {
    const [, x, y] = k.split('|');
    if (x === station.id) ids.add(y!);
    else if (y === station.id) ids.add(x!);
  }
  for (const r of Object.values(state.routes)) if (!r.charter && !r.freight) {
    if (r.originId === station.id) ids.add(r.destinationId);
    else if (r.destinationId === station.id) ids.add(r.originId);
  }
  const flown = [...ids].map((id) => world.airportById.get(id)).filter((d): d is Airport => !!d);
  const others = [...world.airportById.values()]
    .filter((d) => d.size === 'large' && d.id !== station.id && !ids.has(d.id))
    .map((d) => ({ d, n: market(world, station, d).weeklyPax }))
    .filter((x) => x.n >= minWeekly)
    .sort((x, y) => y.n - x.n)
    .slice(0, unflown)
    .map((x) => x.d);
  return [...flown, ...others];
}

export interface TrialPlane {
  typeId: string;
  seats: number;
  cabin?: CabinLayout;
}

/** The aircraft a trial flight uses: the commonest of the airline's own types that gets there, else a typical one. */
export function trialPlane(state: GameState, airlineId: string, km: number): TrialPlane {
  const count = new Map<string, { n: number; plane: TrialPlane }>();
  for (const a of Object.values(state.aircraft)) {
    const type = getAircraftType(a.typeId);
    if (a.airlineId !== airlineId || a.seats <= 0 || type.payloadT || type.rangeKm * 0.9 < km) continue;
    const c = count.get(a.typeId) ?? { n: 0, plane: { typeId: a.typeId, seats: a.seats, cabin: a.cabin } };
    c.n++;
    count.set(a.typeId, c);
  }
  // Wide-bodies only where the others don't reach.
  const wide = (id: string) => (getAircraftType(id).category === 'widebody' ? 1 : 0);
  const best = [...count.values()].sort((x, y) => wide(x.plane.typeId) - wide(y.plane.typeId) || y.n - x.n)[0];
  return best?.plane ?? (km <= 5000 ? { typeId: 'A20N', seats: 180 } : { typeId: 'B789', seats: 290 });
}

/** What airlines of a business model usually charge against the average fare (network and regional: the average). */
const TRIAL_FARE: Partial<Record<ModelId, number>> = { leisure: 0.85, lowcost: 0.7, ultralowcost: 0.65 };

/** The fare level a trial flight sells at: the middle of the airline's own routes, else what its business model charges. */
export function trialFare(state: GameState, airline: Airline): number {
  const fares = Object.values(state.routes)
    .filter((r) => r.airlineId === airline.id && !r.charter && !r.freight)
    .map((r) => r.fareFactor)
    .sort((a, b) => a - b);
  return fares.length ? fares[Math.floor(fares.length / 2)]! : (TRIAL_FARE[setupOf(airline).model] ?? 1);
}

/** How full one new daily round trip would be (0–1), once people know it; without passengers changing planes at your hub. */
export function trialLoad(state: GameState, world: EngineWorld, airline: Airline, a: Airport, b: Airport, km: number, conditions = conditionsOf(state, world)): number {
  const plane = trialPlane(state, airline.id, km);
  const rep = state.reputation[airline.id];
  const loyalty = loyaltyPull(state, airline);
  const model = modelContext(state, world, airline);
  const plan = { type: getAircraftType(plane.typeId), seats: plane.seats, ...(plane.cabin ? { cabin: plane.cabin } : {}), frequency: 7, fareFactor: trialFare(state, airline), ageYears: 5, rampUp: 1 };
  return routeWeek(world, a, b, plan, toDate(state.time), {
    ai: state.ai,
    conditions,
    checksSeparate: true,
    ...(rep ? { brand: { reputation: rep.score, awareness: rep.awareness } } : {}),
    ...(loyalty ? { loyalty } : {}),
    ...(model ? { model } : {}),
  }).loadFactor;
}
