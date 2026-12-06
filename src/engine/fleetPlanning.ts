// Fleet planning (head of fleet, 2026-12-06): which aircraft to get, how and when. The head looks for needs — full
// routes (more flights or a bigger aircraft), profitable new routes with no aircraft free, aircraft too big for their
// routes, aircraft to renew (old, or leases ending) — and weighs every way of meeting them: leasing, buying used or
// ordering new from the factory. Each option is tried on the game: the aircraft is put on the timetable it would fly
// (`tryPackage` checks turnarounds, slots and gates and scores the routes with their connections), its crews, ownership
// costs and — for a new licence family — type ratings and a spare-parts pool are counted. Only what the airline can
// afford with a cash reserve is proposed (weak ratings: leases only). A replacement is one decision: on arrival the new
// aircraft takes the old one's flights and the old one leaves. Aircraft for more flights or a new route are planned by
// the head of network when they arrive.
import { AIRCRAFT_TYPES, getAircraftType, isFreighter, type AircraftCategory, type AircraftType } from '../data/aircraft';
import { ratingFamily, TYPE_RATING_USD } from '../data/crews';
import { newPriceUsd, orderBlock, PAYMENT_PLAN } from '../data/factory';
import { FLEET_PLAN as P } from '../data/fleetPlanning';
import type { Airport } from '../data/types';
import { stationOf } from './bases';
import { overheadFactor, setupOf } from './businessModel';
import { standardCabin, stylesFor, totalSeats, type CabinLayout, type CabinStyle } from './cabins';
import type { Command } from './commands';
import { postMessage } from './core';
import { creditView } from './debt';
import { crewCostPerDayUsd, overheadPerDayUsd, roundTripHours, routeWeek, seasonFactor, totalCosts, WEEKLY_AVAILABLE_HOURS } from './economics';
import { priceLevelAt } from './era';
import { aircraftMarketValueUsd, dailyDepreciation, deliverySlots, disposeAircraft, earlyReturnFeeUsd, returnLeased } from './fleet';
import { distanceKm } from './geo';
import { groundContext } from './hub';
import { loyaltyPull } from './loyalty';
import { gauss, noiseOf, openRouteIdea, propose, routeOutlook } from './managers';
import { modelContext } from './businessModel';
import { convert } from './money';
import { applyPackage, specsOf, tryPackage, type Package } from './networkPlanning';
import { aircraftHours, pairsOfAircraft, pairsOfRoute } from './schedule';
import { pnlCosts, type Aircraft, type AircraftPlan, type Airline, type GameState, type Manager, type PlanReason, type Route } from './state';
import { addMonths, MINUTES_PER_DAY, simTime, startOfDay, toDate, yearOf, type SimTime } from './time';
import { DAYS_ALL } from './timetable';
import { closureAt, conditionsOf } from './worldEvents';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
/** The aircraft being tried on the timetable (never saved: removed right after). */
const TEMP = '__plan';

export type Acquisition = 'lease' | 'buy' | 'order';

/** One way to get an aircraft. */
interface FleetOption {
  how: Acquisition;
  type: AircraftType;
  seats: number;
  cabin: CabinLayout;
  builtYear: number;
  arrival: SimTime;
  /** Lease rent, or depreciation and cost of capital (USD a week). */
  weeklyUsd: number;
  /** Cash on signing (USD): lease deposit, purchase price, or deposit and pre-delivery payments due now. */
  upfrontUsd: number;
  /** Shown price: monthly rent (lease) or price (buy/order). */
  priceUsd: number;
  offerId?: string;
  style?: CabinStyle;
}

/** Something the fleet needs (one proposal at most per need). */
interface Need {
  key: string;
  reason: PlanReason;
  station: string;
  /** Aircraft to replace (bigger, smaller, renewal). */
  old?: Aircraft;
  route?: Route;
  /** Seats wanted, distance and runway to manage, category, and when the aircraft must arrive. */
  minSeats: number;
  maxSeats: number;
  rangeKm: number;
  runwayM: number;
  category?: AircraftCategory;
  from: SimTime;
  to: SimTime;
}

const usdToBook = (state: GameState, currency: string) => (state.fx[currency] ?? 1) / (state.fx.USD ?? 1);
const crewPerHour = (world: EngineWorld, type: AircraftType, seats: number, cabin: CabinLayout, country: string) =>
  (crewCostPerDayUsd(world, type, seats, country, cabin) * 7) / WEEKLY_AVAILABLE_HOURS[type.category];
/** Owning: straight-line depreciation to the residual value over the rest of its life, plus the cost of capital. */
const ownWeeklyUsd = (price: number, age: number) => (price * P.capitalRate + (price * (1 - P.residual)) / Math.max(5, P.lifeYears - age)) / 52;

/** A route's load factor over the last weeks (null without enough history). */
function recentLoad(state: GameState, airline: Airline, routeId: string, weeks = 4): number | null {
  const rows = (state.finance[airline.id]?.history.slice(-weeks) ?? []).map((w) => w.routes[routeId]).filter((x) => !!x);
  if (rows.length < weeks) return null;
  const seats = rows.reduce((n, r) => n + r!.seats, 0);
  return seats > 0 ? rows.reduce((n, r) => n + r!.pax, 0) / seats : null;
}

/** An aircraft's load: its routes' load factors weighted by how many of its flight pairs each has. */
function aircraftLoad(state: GameState, airline: Airline, a: Aircraft): number | null {
  const pairs = pairsOfAircraft(state, a.id);
  let sum = 0;
  let n = 0;
  for (const p of pairs) {
    const lf = recentLoad(state, airline, p.routeId);
    if (lf === null) return null;
    sum += lf;
    n++;
  }
  return n ? sum / n : null;
}

/** What an aircraft the airline has costs a week to keep (USD): its rent, or depreciation and the capital in it. */
function keepWeeklyUsd(state: GameState, airline: Airline, a: Aircraft): number {
  if (a.lease) return (convert(a.lease.monthlyRent, 'USD', state.fx).amount * 12) / 52;
  if (a.owned) return dailyDepreciation(a.owned, state.time) * 7 / usdToBook(state, airline.currency) + (aircraftMarketValueUsd(a, state.time) * P.capitalRate) / 52;
  return 0;
}

/** The cabin style a new aircraft is ordered with: dense for low-cost and leisure airlines, two classes otherwise. */
function orderStyle(airline: Airline, type: AircraftType): CabinStyle {
  const styles = stylesFor(type);
  const model = setupOf(airline).model;
  const wish: CabinStyle = model === 'lowcost' || model === 'ultralowcost' || model === 'leisure' ? 'dense' : type.category === 'widebody' ? 'twoLong' : type.category === 'narrowbody' ? 'twoShort' : 'single';
  return styles.includes(wish) ? wish : styles[0]!;
}

/** The ways to meet a need: lease offers, used aircraft for sale and factory orders that fit it. */
function optionsFor(state: GameState, airline: Airline, need: Need): FleetOption[] {
  const year = yearOf(state.time);
  const fits = (type: AircraftType, seats: number, arrival: SimTime) =>
    !isFreighter(type) &&
    (!need.category || type.category === need.category) &&
    seats >= need.minSeats &&
    seats <= need.maxSeats &&
    type.rangeKm * 0.9 >= need.rangeKm &&
    type.takeoffM <= need.runwayM &&
    arrival >= need.from &&
    arrival <= need.to;
  const arrivalIn = (days: number) => startOfDay(state.time) + days * DAY + 9 * 60;
  const leases: FleetOption[] = state.market.offers
    .filter((o) => o.expiresAt > state.time && fits(getAircraftType(o.typeId), o.seats, arrivalIn(o.deliveryDays)))
    .map((o) => {
      const rent = convert(o.monthlyRent, 'USD', state.fx).amount;
      return { how: 'lease', type: getAircraftType(o.typeId), seats: o.seats, cabin: o.cabin, builtYear: o.builtYear, arrival: arrivalIn(o.deliveryDays), weeklyUsd: (rent * 12) / 52, upfrontUsd: convert(o.deposit, 'USD', state.fx).amount, priceUsd: rent, offerId: o.id };
    });
  const used: FleetOption[] = state.market.sales
    .filter((o) => o.expiresAt > state.time && fits(getAircraftType(o.typeId), o.seats, arrivalIn(o.deliveryDays)))
    .map((o) => ({ how: 'buy', type: getAircraftType(o.typeId), seats: o.seats, cabin: o.cabin, builtYear: o.builtYear, arrival: arrivalIn(o.deliveryDays), weeklyUsd: ownWeeklyUsd(o.priceUsd, year - o.builtYear), upfrontUsd: o.priceUsd, priceUsd: o.priceUsd, offerId: o.id }));
  const orders: FleetOption[] = [];
  for (const type of AIRCRAFT_TYPES) {
    if (isFreighter(type) || orderBlock(type, year) || (need.category && type.category !== need.category)) continue;
    const style = orderStyle(airline, type);
    const cabin = standardCabin(type, style);
    const seats = totalSeats(cabin);
    const arrival = deliverySlots(state, airline.id, type.id, 1)[0]!;
    if (!fits(type, seats, arrival)) continue;
    const price = newPriceUsd(type, 1, year);
    const dueNow = PAYMENT_PLAN.filter((p) => p.monthsBefore === 'signing' || (typeof p.monthsBefore === 'number' && addMonths(arrival, -p.monthsBefore) <= state.time)).reduce((n, p) => n + p.share, 0);
    orders.push({ how: 'order', type, seats, cabin, builtYear: yearOf(arrival), arrival, weeklyUsd: ownWeeklyUsd(price, 0), upfrontUsd: price * dueNow, priceUsd: price, style });
  }
  const best = (list: FleetOption[]) => list.sort((x, y) => x.weeklyUsd / x.seats - y.weeklyUsd / y.seats).slice(0, P.optionsPerKind);
  return [...best(leases), ...best(used), ...best(orders)];
}

/** Extra weekly cost of a licence family the airline doesn't fly yet (type ratings, spares, engineering). */
function familyExtraUsd(state: GameState, airline: Airline, type: AircraftType): number {
  const family = ratingFamily(type.id);
  if (Object.values(state.aircraft).some((a) => a.airlineId === airline.id && ratingFamily(a.typeId) === family)) return 0;
  const level = priceLevelAt(state.time);
  return (((P.newFamilyPilots * TYPE_RATING_USD + P.newFamilySetupUsd) / (P.newFamilyYears * 52) + P.newFamilyYearlyUsd / 52) * level);
}

/** Runs `fn` with the option's aircraft added to the fleet (active, at the station), then takes it away again. */
function withTemp<T>(state: GameState, airline: Airline, o: FleetOption, station: string, fn: () => T): T {
  state.aircraft[TEMP] = {
    id: TEMP, typeId: o.type.id, airlineId: airline.id, registration: '—', builtYear: o.builtYear, seats: o.seats, cabin: o.cabin, status: 'active', deliveryAt: 0, locationId: station,
    ...(station !== airline.hubId ? { baseId: station } : {}),
  };
  // (Delivered long ago: the routes it takes over keep their passengers, no new-route ramp-up.)
  try {
    return fn();
  } finally {
    delete state.aircraft[TEMP];
  }
}

/** The routes an aircraft flies, with its flights handed to `to`. */
function handOver(state: GameState, from: string, to: string): Package {
  const pkg: Package = new Map();
  for (const routeId of new Set(pairsOfAircraft(state, from).map((p) => p.routeId))) {
    pkg.set(routeId, specsOf(state, routeId).map((s) => (s.aircraftId === from ? { ...s, aircraftId: to } : s)));
  }
  return pkg;
}

/** Shortest runway at the airports an aircraft flies to, and its longest route. */
function routeNeeds(state: GameState, world: EngineWorld, a: Aircraft): { km: number; runway: number } {
  let km = 0;
  let runway = Infinity;
  for (const p of pairsOfAircraft(state, a.id)) {
    const r = state.routes[p.routeId];
    if (!r) continue;
    km = Math.max(km, r.distanceKm);
    for (const id of [r.originId, r.destinationId]) runway = Math.min(runway, world.airportById.get(id)?.longestRunwayM ?? Infinity);
  }
  return { km, runway: Number.isFinite(runway) ? runway : 4000 };
}

// ─── Finding the needs ──────────────────────────────────────────────────────────

function findNeeds(state: GameState, world: EngineWorld, airline: Airline): Need[] {
  const fleet = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id);
  const active = fleet.filter((a) => a.status === 'active' && a.id !== TEMP);
  const replacing = new Set(fleet.map((a) => a.plan?.replaces).filter((x): x is string => !!x));
  const growthComing = fleet.some((a) => a.status === 'delivering' && a.plan && !a.plan.replaces);
  const idle = active.some((a) => !pairsOfAircraft(state, a.id).length);
  const busy = (a: Aircraft) => aircraftHours(state, a.id) >= P.busyShare * WEEKLY_AVAILABLE_HOURS[getAircraftType(a.typeId).category];
  const soon = { from: state.time, to: state.time + P.growthDays * DAY };
  const needs: Need[] = [];

  for (const a of active) {
    if (replacing.has(a.id) || !pairsOfAircraft(state, a.id).length) continue;
    const type = getAircraftType(a.typeId);
    const { km, runway } = routeNeeds(state, world, a);
    const base = { station: stationOf(airline, a), old: a, rangeKm: km, runwayM: runway };
    // Renewal: owned aircraft reaching their age limit (orders years ahead), leases ending.
    const age = yearOf(state.time) - a.builtYear;
    if (a.owned && age >= P.renewAge - P.renewLookYears) {
      const by = Math.max(state.time + 120 * DAY, simTime(a.builtYear + P.renewAge, 7, 1));
      // Due within a year (or overdue): it keeps flying until the new one comes, also from a factory order years ahead.
      const to = by <= state.time + 365 * DAY ? state.time + P.renewLookYears * 365 * DAY : by + 60 * DAY;
      needs.push({ ...base, key: `renew|${a.id}`, reason: 'renewal', minSeats: a.seats * 0.8, maxSeats: a.seats * 1.25, from: Math.min(by - 365 * DAY, state.time), to });
    } else if (a.lease && a.lease.endAt - state.time <= P.leaseLookDays * DAY && (age >= 15 || (type.built[1] !== null && type.built[1] < yearOf(state.time)))) {
      const by = a.lease.endAt;
      needs.push({ ...base, key: `renew|${a.id}`, reason: 'renewal', minSeats: a.seats * 0.8, maxSeats: a.seats * 1.25, from: by - P.leaseEarlyDays * DAY, to: by });
    }
    // Too full or too empty for its routes: a bigger or smaller aircraft takes its flights.
    const lf = aircraftLoad(state, airline, a);
    if (lf !== null && lf >= P.fullLoad && !growthComing) needs.push({ ...base, key: `bigger|${a.id}`, reason: 'bigger', category: type.category, minSeats: a.seats * 1.15, maxSeats: a.seats * 1.8, ...soon });
    if (lf !== null && lf <= P.emptyLoad) needs.push({ ...base, key: `smaller|${a.id}`, reason: 'smaller', minSeats: Math.max(19, a.seats * 0.4), maxSeats: a.seats * 0.85, ...soon });
  }

  // Growth: only when no aircraft stands idle and none is already coming for growth.
  if (!idle && !growthComing) {
    // Full routes whose aircraft are all busy: another aircraft for more flights.
    for (const route of Object.values(state.routes)) {
      if (route.airlineId !== airline.id) continue;
      const lf = recentLoad(state, airline, route.id);
      const ac = [...new Set(pairsOfRoute(state, route.id).map((p) => p.aircraftId))].map((id) => state.aircraft[id]).filter((x): x is Aircraft => !!x);
      if (lf === null || lf < P.fullLoad || !ac.length || !ac.every(busy)) continue;
      const ref = ac[0]!;
      const runway = Math.min(...[route.originId, route.destinationId].map((id) => world.airportById.get(id)?.longestRunwayM ?? 4000));
      needs.push({ key: `more|${route.id}`, reason: 'more', station: route.originId, route, category: getAircraftType(ref.typeId).category, minSeats: ref.seats * 0.75, maxSeats: ref.seats * 1.35, rangeKm: route.distanceKm, runwayM: runway, ...soon });
    }
    // The fleet is busy: an aircraft for the best new route (per category the airline flies, from the hub).
    for (const cat of new Set(active.map((a) => getAircraftType(a.typeId).category))) {
      const own = active.filter((a) => getAircraftType(a.typeId).category === cat && stationOf(airline, a) === airline.hubId);
      if (!own.length || !own.every(busy)) continue;
      const seats = own.reduce((n, a) => n + a.seats, 0) / own.length;
      needs.push({ key: `newRoute|${cat}`, reason: 'newRoute', station: airline.hubId, category: cat, minSeats: seats * 0.7, maxSeats: seats * 1.35, rangeKm: 300, runwayM: 4000, ...soon });
    }
  }
  // Most urgent first: renewals by date, then resizing and growth.
  const order: Record<PlanReason, number> = { renewal: 0, bigger: 1, more: 2, newRoute: 3, smaller: 4 };
  return needs.sort((x, y) => order[x.reason] - order[y.reason] || x.to - y.to);
}

// ─── Weighing an option ─────────────────────────────────────────────────────────

/** How a whole year compares with this week for these routes' travellers (a gain measured now, scaled to the year). */
function yearFactor(state: GameState, world: EngineWorld, routeIds: Iterable<string>): number {
  const now = toDate(state.time);
  let sum = 0;
  let n = 0;
  for (const id of routeIds) {
    const r = state.routes[id];
    const a = r && world.airportById.get(r.originId);
    const b = r && world.airportById.get(r.destinationId);
    if (!a || !b) continue;
    let year = 0;
    for (let m = 0; m < 12; m++) year += seasonFactor(a, b, 0.3, new Date(Date.UTC(now.getUTCFullYear(), m, 15))) / 12;
    sum += year / Math.max(0.3, seasonFactor(a, b, 0.3, now));
    n++;
  }
  return n ? sum / n : 1;
}

/** The best new destinations from a station for an aircraft (USD a week before ownership, with crews). */
function newRouteValue(state: GameState, world: EngineWorld, airline: Airline, o: FleetOption, station: Airport, dests: Airport[]): { d: Airport; value: number } | null {
  const conditions = conditionsOf(state, world);
  const loyalty = loyaltyPull(state, airline);
  const model = modelContext(state, world, airline);
  const ground = groundContext(state, world, airline.id);
  const rep = state.reputation[airline.id];
  const perHour = crewPerHour(world, o.type, o.seats, o.cabin, station.country);
  // A whole year, not just this season: a January and a July week of the coming year.
  const y = toDate(state.time + 180 * DAY).getUTCFullYear();
  const dates = [new Date(Date.UTC(y, 0, 15)), new Date(Date.UTC(y, 6, 15))];
  let best: { d: Airport; value: number } | null = null;
  for (const d of dests) {
    const km = distanceKm(station, d);
    if (km > o.type.rangeKm * 0.9 || d.longestRunwayM < o.type.takeoffM) continue;
    const rt = roundTripHours(o.type, km);
    const freq = Math.min(14, Math.floor((WEEKLY_AVAILABLE_HOURS[o.type.category] * 0.85) / rt));
    if (freq < 3) continue;
    let gross = 0;
    for (const date of dates) {
      const w = routeWeek(world, station, d, { type: o.type, seats: o.seats, cabin: o.cabin, frequency: freq, fareFactor: 1, ageYears: Math.max(0, yearOf(state.time) - o.builtYear), rampUp: 1 }, date, {
        ai: state.ai,
        conditions,
        checksSeparate: true,
        ...(loyalty ? { loyalty } : {}),
        ...(model ? { model } : {}),
        ...(ground ? { ground } : {}),
        brand: rep ? { reputation: rep.score, awareness: rep.awareness } : undefined,
      });
      gross += (w.revenue - totalCosts(w.costs)) / dates.length;
    }
    const margin = gross - perHour * rt * freq;
    const value = margin > 0 ? margin * P.newRoutePrudence : margin;
    if (!best || value > best.value) best = { d, value };
  }
  return best;
}

/** Destinations worth trying from a station: busy airports not served yet, flights allowed. */
function destinationsFrom(state: GameState, world: EngineWorld, airline: Airline, station: Airport): Airport[] {
  const served = new Set(Object.values(state.routes).filter((r) => r.airlineId === airline.id && r.originId === station.id).map((r) => r.destinationId));
  return [...world.airportById.values()]
    .filter((d) => d.id !== station.id && !served.has(d.id) && (d.size === 'large' || d.size === 'medium'))
    .filter((d) => {
      const km = distanceKm(station, d);
      return km >= 300 && closureAt(state, d, state.time, station).share < 0.5 && closureAt(state, station, state.time, d).share < 0.5;
    })
    .sort((x, y) => y.marketPop - x.marketPop)
    .slice(0, 12);
}

interface Weighed {
  o: FleetOption;
  truth: number;
  destinationId?: string;
  fee?: number;
}

/** The old aircraft's own score on its flights, per need and review (the same for every option). */
const twinCache = new Map<string, number | null>();

/** The true weekly effect of an option for a need (USD), or null when it doesn't work. */
function weigh(state: GameState, world: EngineWorld, airline: Airline, need: Need, o: FleetOption, dests: Airport[]): Weighed | null {
  const station = world.airportById.get(need.station);
  if (!station) return null;
  const extra = familyExtraUsd(state, airline, o.type);
  // A replacement keeps the fleet's size; another aircraft adds to the head office (sales, planning, admin).
  const overhead = need.old ? 0 : (overheadPerDayUsd(world, station.country, 1) - overheadPerDayUsd(world, station.country, 0)) * 7 * priceLevelAt(state.time) * overheadFactor(airline);
  const own = o.weeklyUsd + extra + overhead;
  const newPerHour = crewPerHour(world, o.type, o.seats, o.cabin, station.country);
  if (need.old) {
    // A replacement: the new aircraft flies the old one's flights, the old one leaves (its costs end, a lease returned
    // early costs a fee).
    const old = need.old;
    const pkg = handOver(state, old.id, TEMP);
    const gain = withTemp(state, airline, o, need.station, () => tryPackage(state, world, airline, pkg, new Map(), { ignoreCrew: true }));
    // Against a copy of the old aircraft flying the same flights (so a check or repair it is in today doesn't count).
    const refKey = `${need.key}|${state.time}`;
    let ref = twinCache.get(refKey);
    if (ref === undefined) {
      const twin: FleetOption = { ...o, type: getAircraftType(old.typeId), seats: old.seats, cabin: old.cabin, builtYear: old.builtYear };
      ref = withTemp(state, airline, twin, need.station, () => tryPackage(state, world, airline, handOver(state, old.id, TEMP), new Map(), { ignoreCrew: true }));
      if (twinCache.size > 50) twinCache.clear();
      twinCache.set(refKey, ref);
    }
    if (gain === null || ref === null) return null;
    const hours = aircraftHours(state, old.id);
    const year = yearFactor(state, world, pkg.keys());
    const oldPerHour = crewPerHour(world, getAircraftType(old.typeId), old.seats, old.cabin, station.country);
    const fee = old.lease && old.lease.endAt > o.arrival ? earlyReturnFeeUsd(old, o.arrival) : 0;
    const truth = (gain - ref) * year - (newPerHour - oldPerHour) * hours - own + keepWeeklyUsd(state, airline, old) - fee / P.feeWeeks;
    return { o, truth, ...(fee ? { fee } : {}) };
  }
  if (need.reason === 'more' && need.route) {
    // Another aircraft on a full route: one to three more daily round trips (morning, midday, evening).
    const route = need.route;
    const ground = pairsOfRoute(state, route.id)[0]?.groundMin ?? 45;
    const rt = roundTripHours(o.type, route.distanceKm);
    let best: number | null = null;
    for (const deps of [[7 * 60], [7 * 60, 13 * 60], [7 * 60, 13 * 60, 19 * 60]]) {
      const specs = [...specsOf(state, route.id), ...deps.map((dep) => ({ aircraftId: TEMP, dep, days: DAYS_ALL, groundMin: ground }))];
      const gain = withTemp(state, airline, o, need.station, () => tryPackage(state, world, airline, new Map([[route.id, specs]]), new Map(), { ignoreCrew: true }));
      if (gain === null) continue;
      const value = gain * yearFactor(state, world, [route.id]) - newPerHour * rt * 7 * deps.length;
      if (best === null || value > best) best = value;
    }
    return best === null ? null : { o, truth: best - own };
  }
  // A new route.
  const r = newRouteValue(state, world, airline, o, station, dests);
  return r ? { o, truth: r.value - own, destinationId: r.d.id } : null;
}

// ─── The review ─────────────────────────────────────────────────────────────────

const MONTHS = (t: SimTime) => toDate(t).toISOString().slice(0, 10);
const millions = (usd: number) => `US$ ${(usd / 1e6).toFixed(usd >= 1e7 ? 0 : usd >= 1e6 ? 1 : 2)} m`;

/** The head of fleet's monthly look at the fleet's future (part of the fleet review). */
export function fleetPlanReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  // A few needs a month, taking turns: the ones looked at longest ago first (urgency breaks ties).
  const seen = airline.mgmt!.reviewed;
  const needs = findNeeds(state, world, airline)
    .map((n, i) => ({ n, i }))
    .sort((x, y) => (seen[`f|${x.n.key}`] ?? 0) - (seen[`f|${y.n.key}`] ?? 0) || x.i - y.i)
    .slice(0, P.needsPerReview)
    .map((x) => x.n);
  for (const n of needs) seen[`f|${n.key}`] = state.time;
  if (!needs.length) return;
  // Money: a reserve of some months' costs stays in the bank; weak ratings only lease.
  const week = state.finance[airline.id]?.history.at(-1);
  const reserveBook = (week ? pnlCosts(week.lines) : 0) * (airline.parentRating ? P.groupReserveWeeks : P.reserveWeeks);
  let spare = airline.cash.amount - reserveBook;
  const onlyLease = P.weakRatings.includes(creditView(state, airline).rating);
  const toBook = usdToBook(state, airline.currency);
  let proposals = 0;
  const max = 1 + (m.skill >= 4 ? 1 : 0);
  const hub = world.airportById.get(airline.hubId);
  const dests = hub ? destinationsFrom(state, world, airline, hub) : [];
  for (const need of needs) {
    if (proposals >= max) break;
    const options = optionsFor(state, airline, need).filter((o) => (!onlyLease || o.how === 'lease') && o.upfrontUsd * toBook <= spare);
    const sigma = noiseOf(m, m.specialty === 'leasing' || m.specialty === (need.category === 'widebody' ? 'widebody' : 'narrowbody'));
    let pick: { w: Weighed; est: number } | null = null;
    for (const o of options) {
      const w = weigh(state, world, airline, need, o, dests);
      if (!w) continue;
      const est = w.truth + gauss(`fleet|${need.key}|${o.how}|${o.type.id}|${o.offerId ?? ''}|${state.time}`) * sigma * 0.25 * Math.max(o.weeklyUsd, Math.abs(w.truth));
      if (!pick || est > pick.est) pick = { w, est };
    }
    // Only clear gains: at least a share of what the aircraft costs a week (changing the fleet has its risks).
    if (!pick || pick.est <= P.minGainShare * pick.w.o.weeklyUsd) continue;
    const { o } = pick.w;
    const plan: AircraftPlan = {
      reason: need.reason,
      station: need.station,
      ...(need.old ? { replaces: need.old.id } : {}),
      ...(need.route ? { routeId: need.route.id } : {}),
      ...(pick.w.destinationId ? { destinationId: pick.w.destinationId } : {}),
    };
    const command: Command = {
      type: 'AcquireAircraft',
      airlineId: airline.id,
      payload: { how: o.how, ...(o.offerId ? { offerId: o.offerId } : {}), ...(o.how === 'order' ? { typeId: o.type.id, cabin: o.style! } : {}), plan },
    };
    const code = (id: string) => world.airportById.get(id)?.iata ?? id;
    propose(state, world, airline, 'fleet', {
      kind: 'acquire',
      target: `fleet|${need.key}`,
      params: {
        how: o.how,
        reason: need.reason,
        type: o.type.name,
        seats: o.seats,
        built: o.builtYear,
        price: millions(o.priceUsd),
        arrival: MONTHS(o.arrival),
        ...(need.old ? { registration: need.old.registration, oldSeats: need.old.seats } : {}),
        ...(need.route ? { route: `${code(need.route.originId)}–${code(need.route.destinationId)}` } : {}),
        ...(pick.w.destinationId ? { route: `${code(need.station)}–${code(pick.w.destinationId)}` } : {}),
        ...(pick.w.fee ? { fee: millions(pick.w.fee) } : {}),
        ...(familyExtraUsd(state, airline, o.type) > 0 ? { newFamily: 1 } : {}),
      },
      command,
      forecastUsd: Math.round(pick.est),
      actualUsd: Math.round(pick.w.truth),
    });
    spare -= o.upfrontUsd * toBook;
    proposals++;
  }
}

// ─── On arrival ─────────────────────────────────────────────────────────────────

/** A planned aircraft has arrived: it takes over the old aircraft's flights (which then leaves), or the head of network
 * plans its flights. */
export function plannedArrival(state: GameState, world: EngineWorld, aircraft: Aircraft): void {
  const plan = aircraft.plan;
  const airline = state.airlines[aircraft.airlineId];
  if (!plan || !airline) return;
  delete aircraft.plan;
  if (plan.station !== airline.hubId && airline.bases?.some((b) => b.airportId === plan.station)) {
    aircraft.baseId = plan.station;
    aircraft.locationId = plan.station;
  }
  const params = { registration: aircraft.registration, reason: plan.reason };
  if (plan.replaces) {
    const old = state.aircraft[plan.replaces];
    if (!old || old.airlineId !== airline.id) {
      postMessage(state, { airlineId: airline.id, kind: 'planArrived', level: 'info', params });
      return;
    }
    const pkg = handOver(state, old.id, aircraft.id);
    const ok = pkg.size > 0 && applyPackage(state, world, airline.id, [...pkg].map(([routeId, flights]) => ({ routeId, flights }))).ok;
    if (!ok) {
      postMessage(state, { airlineId: airline.id, kind: 'replacementFailed', level: 'caution', params: { ...params, old: old.registration } });
      return;
    }
    if (old.lease) returnLeased(state, world, airline.id, old.id, old.lease.endAt > state.time);
    else if (old.owned) disposeAircraft(state, world, airline.id, old.id, 'sell');
    postMessage(state, { airlineId: airline.id, kind: 'replacementDone', level: 'info', params: { ...params, old: old.registration } });
    return;
  }
  const head = airline.mgmt?.heads.network;
  postMessage(state, { airlineId: airline.id, kind: 'planArrived', level: 'info', params });
  if (!head) return;
  if (plan.reason === 'newRoute') openRouteIdea(state, world, airline, head, { aircraftId: aircraft.id, ...(plan.destinationId ? { destinationId: plan.destinationId } : {}) });
  else if (plan.reason === 'more' && plan.routeId) moreFlightsIdea(state, world, airline, head, aircraft, plan.routeId);
}

/** The head of network puts the new aircraft on its full route: the best one to three daily round trips. */
function moreFlightsIdea(state: GameState, world: EngineWorld, airline: Airline, m: Manager, aircraft: Aircraft, routeId: string): void {
  const route = state.routes[routeId];
  if (!route) return;
  const ground = pairsOfRoute(state, route.id)[0]?.groundMin ?? 45;
  let best: { specs: ReturnType<typeof specsOf>; gain: number; count: number } | null = null;
  for (const deps of [[7 * 60], [7 * 60, 13 * 60], [7 * 60, 13 * 60, 19 * 60], [13 * 60], [19 * 60]]) {
    const specs = [...specsOf(state, route.id), ...deps.map((dep) => ({ aircraftId: aircraft.id, dep, days: DAYS_ALL, groundMin: ground }))];
    const gain = tryPackage(state, world, airline, new Map([[route.id, specs]]));
    if (gain !== null && (!best || gain > best.gain)) best = { specs, gain, count: deps.length * 7 };
  }
  if (!best) return;
  const outlook = routeOutlook(state, world, route);
  const est = best.gain + gauss(`more|${aircraft.id}|${state.time}`) * noiseOf(m) * 0.04 * (outlook?.revenue ?? best.gain);
  const code = (id: string) => world.airportById.get(id)?.iata ?? id;
  propose(state, world, airline, 'network', {
    kind: 'addFlights',
    target: `tt|${route.id}`,
    params: { route: `${code(route.originId)}–${code(route.destinationId)}`, count: best.count },
    command: { type: 'UpdateTimetable', airlineId: airline.id, payload: { routes: [{ routeId: route.id, flights: best.specs }] } },
    forecastUsd: Math.round(est),
    actualUsd: Math.round(best.gain),
  });
}
