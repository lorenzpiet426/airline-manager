// The real airlines come alive (Phase 2.1b, "whole world, simplified"). Every airline reviews its network once a
// month (spread over the days so the game never stalls) and reacts according to its type:
//   low-cost  – matches or undercuts your fares at once, enters profitable routes from its bases, quits quickly;
//   network   – matches part of a price cut, adds flights to defend hub routes, keeps routes longer;
//   home rival (network airline at your hub) – defends hardest;
//   regional / charter – react little.
// Our economics model is an approximation, so the AI judges *changes* against the real starting point: a real
// route is only given up when it has become clearly worse than in reality (e.g. because of you) and loses money.
import { rivalPull } from './incentives';
import { conditionsOf } from './worldEvents';
import { regulatedRange } from '../data/eras';
import { AIRCRAFT_TYPES, getAircraftType, isFreighter, isInService, type AircraftType } from '../data/aircraft';
import { FUTURE_TYPE_IDS } from '../data/programmes';
import { RIVAL_CUTS } from '../data/rivalCuts';
import type { Airport } from '../data/types';
import { postMessage } from './core';
import {
  aiRouteKey,
  competitorsOn,
  crewCostPerDayUsd,
  gravityAnnualPax,
  seasonCapacity,
  market,
  homeFare,
  routeWeek,
  totalCosts,
  WEEKLY_AVAILABLE_HOURS,
  type RouteContext,
  type RouteCosts,
} from './economics';
import { fitCabin, haul, MODEL_REPUTATION, modelCabin, totalSeats } from './cabins';
import { typicalRentUsd } from './market';
import { fleetSize, type BusinessModel, type RealAirline } from './realAirlines';
import { random } from './rng';
import { distanceKm } from './geo';
import { stationsOf } from './bases';
import { networkChanged, realLegTransfers } from './transfers';
import { plannedFlights } from './schedule';
import type { AiRouteState, CabinLayout, GameState } from './state';
import { costAge, withFleet } from './rivalFleets';
import { failureReview, refill } from './rivalFailures';
import { auctionFleet, cohortsOf } from './auctions';
import { allowExtra, markBase, noiseBanned } from './rivalLimits';
import { aiRightsAllow } from './trafficRights';
import { MINUTES_PER_DAY, toDate, yearOf } from './time';
import type { EngineWorld } from './world';

export interface Behaviour {
  /** Share of the player's price cut the airline follows (1 = matches fully). */
  priceMatch: number;
  /** Low-cost airlines go a little below the player's fare. */
  undercut: number;
  /** Monthly reviews with clear losses before frequencies are cut (and the route is finally given up). */
  exitAfter: number;
  /** Extra flights added (share) when the player attacks a route at the airline's hub or base. */
  defend: number;
  /** Monthly chance to enter one of the player's profitable routes from a hub/base. */
  entryChance: number;
  /** Monthly chance to open a new route somewhere in its network. */
  growChance: number;
}

export const BEHAVIOUR: Record<BusinessModel, Behaviour> = {
  lowcost: { priceMatch: 1, undercut: 0.03, exitAfter: 2, defend: 0.15, entryChance: 0.3, growChance: 0.3 },
  legacy: { priceMatch: 0.5, undercut: 0, exitAfter: 4, defend: 0.25, entryChance: 0.1, growChance: 0.12 },
  regional: { priceMatch: 0.3, undercut: 0, exitAfter: 3, defend: 0.1, entryChance: 0.05, growChance: 0.06 },
  charter: { priceMatch: 0, undercut: 0, exitAfter: 2, defend: 0, entryChance: 0.08, growChance: 0.1 },
};

/** The network airline based at the player's hub fights harder for "its" airport. */
/** Rivals growing on a full, profitable route shared with the player: load factor and margin needed, extra flights per
 * step, at most this × the flights before, monthly chance = the type's growChance × GROW_CHANCE. */
const GROW_LOAD = 0.85;
const GROW_MARGIN = 0.05;
const GROW_STEP = 0.2;
const GROW_CAP = 1.6;
const GROW_CHANCE = 2;
/**
 * The other half (2026-12-28): flights an airline added on a route it shares with the player come off again when its
 * aircraft there fly this empty, a step a month down to what it really flies; a route it opened in the game is closed
 * when too little is left. And nobody joins a route where they would lose money or fly this empty themselves. Before,
 * flights only ever went up: Porto–Nantes, really 16 flights a week each way, had 46 after a year and a half.
 */
const SHRINK_LOAD = 0.7;
const SHRINK_STEP = 0.2;
const ENTRY_LOAD = 0.72;
/** Airlines that look at a route before nobody joins this month. */
const ENTRY_TRIES = 3;
const HOME_RIVAL: Partial<Behaviour> = { priceMatch: 0.8, defend: 0.4, entryChance: 0.3 };

const REVIEW_CYCLE_DAYS = 28;
const MAX_WORLD_NEWS_PER_DAY = 2;
export const FARE_FLOOR = 0.5;
/** An airline changes a fare only by at least this much (smaller steps aren't worth it): following a cut stops there. */
export const FARE_STEP_MIN = 0.03;

export function behaviourOf(airline: RealAirline, playerHubs: ReadonlySet<string>): Behaviour {
  const b = BEHAVIOUR[airline.model];
  const home = airline.model === 'legacy' && airline.hubs.some((h) => playerHubs.has(h));
  return home ? { ...b, ...HOME_RIVAL } : b;
}

/** Notable airlines make world news (big fleets). */
const notable = (a: RealAirline) => Math.max(fleetSize(a), a.registered.length) >= 60;

// ─── The airline's current network ──────────────────────────────────────────────

export interface AiRoute {
  key: string;
  a: string;
  b: string;
  weeklyAB: number;
  weeklyBA: number;
  fare: number;
  seasonal: boolean;
  added: boolean;
}

/** An airline's routes as they are now in this game: real routes (minus closed ones) plus routes it opened. */
export function currentRoutes(world: EngineWorld, state: GameState, airline: RealAirline): AiRoute[] {
  const real = world.realAirlines!;
  if (state.ai.airlines[airline.id] && state.ai.airlines[airline.id]!.status !== 'active') return [];
  const out: AiRoute[] = [];
  const seen = new Set<string>();
  const pairs = [
    ...real.routesOf(airline.id).map((r) => ({ a: r.a, b: r.b, seasonal: r.seasonal, added: false })),
    ...Object.entries(state.ai.routes)
      .filter(([key, r]) => r.added && key.startsWith(`${airline.id}|`))
      .map(([key]) => {
        const [, a, b] = key.split('|') as [string, string, string];
        return { a, b, seasonal: false, added: true };
      }),
  ];
  for (const p of pairs) {
    const key = aiRouteKey(airline.id, p.a, p.b);
    if (seen.has(key) || state.ai.routes[key]?.closed) continue;
    seen.add(key);
    const A = world.airportById.get(p.a);
    const B = world.airportById.get(p.b);
    if (!A || !B) continue;
    const ab = competitorsOn(world, A, B, undefined, state.ai)?.find((c) => c.airlineId === airline.id);
    const ba = competitorsOn(world, B, A, undefined, state.ai)?.find((c) => c.airlineId === airline.id);
    if (!ab && !ba) continue;
    out.push({ key, a: p.a, b: p.b, weeklyAB: ab?.weekly ?? 0, weeklyBA: ba?.weekly ?? 0, fare: ab?.fareFactor ?? homeFare(airline), seasonal: p.seasonal, added: p.added });
  }
  return out;
}

// ─── An airline's view of one route ─────────────────────────────────────────────

/** The most common passenger type of a year that can fly the distance (for modelled carriers without a fleet list). */
const eraTypes = new Map<string, AircraftType | null>();
function typicalTypeOf(km: number, year: number): AircraftType | null {
  const band = km < 2500 ? 0 : km < 5000 ? 1 : km < 9000 ? 2 : 3;
  const key = `${band}|${year}`;
  if (!eraTypes.has(key)) {
    const need = [2500, 5000, 9000, 15000][band]!;
    const pick = AIRCRAFT_TYPES.filter(
      (t) => !isFreighter(t) && !FUTURE_TYPE_IDS.has(t.id) && isInService(t, year) && t.rangeKm >= need * 1.05 && t.category !== 'turboprop' && (band === 0) === (t.category !== 'widebody'),
    ).sort((x, y) => y.fleetWeight - x.fleetWeight)[0];
    eraTypes.set(key, pick ?? null);
  }
  return eraTypes.get(key) ?? null;
}

/**
 * The aircraft an airline would use on a route. Where the route's real seats per flight are measured (Eurostat), the type
 * closest in size. Otherwise (2026-12-10) the airline spreads its fleet over its routes like real network planners: wide-
 * bodies on long routes, narrow-bodies on short ones, and within one length class the bigger types on the busier routes,
 * in proportion to how many of each type it has (Emirates' 116 A380s fly its densest long routes, its 777s the rest;
 * before, every route got the most common type that could reach it, so the A380s and many 787s were never used).
 */
const aircraftCache = new WeakMap<RealAirline, Map<string, { type: AircraftType; seats: number } | null>>();
/** The route an aircraft is picked for (without it: the most common type that can fly the distance). */
export interface AircraftRoute {
  world: EngineWorld;
  a: Airport;
  b: Airport;
}
/** The airline's aircraft for a route (cached: it is asked for every rival on every route the game prices). */
export function aircraftFor(airline: RealAirline, km: number, year: number, seatsWanted: number | null = null, route?: AircraftRoute): { type: AircraftType; seats: number } | null {
  let cache = aircraftCache.get(airline);
  if (!cache) aircraftCache.set(airline, (cache = new Map()));
  // The route's busyness only matters where nothing is measured.
  const rank = route && !seatsWanted ? cachedRank(route, airline, km) : null;
  const key = `${Math.round(km)}|${year}|${seatsWanted ?? ''}|${rank === null ? '' : Math.round(rank * 100)}`;
  if (cache.has(key)) return cache.get(key)!;
  const result = pickAircraft(airline, km, year, seatsWanted, rank);
  cache.set(key, result);
  return result;
}

/** demandRank per route (asked for every rival on every route the game prices). */
const rankCache = new WeakMap<EngineWorld, Map<string, number | null>>();
function cachedRank(route: AircraftRoute, airline: RealAirline, km: number): number | null {
  let cache = rankCache.get(route.world);
  if (!cache) rankCache.set(route.world, (cache = new Map()));
  const key = `${airline.id}|${route.a.id}|${route.b.id}`;
  let r = cache.get(key);
  if (r === undefined) cache.set(key, (r = demandRank(route.world, airline, route.a, route.b, km)));
  return r;
}

/** Route length classes in which an airline's routes are ranked by busyness (km). */
const LENGTH_CLASSES = [1500, 3500, 7000];
const lengthClass = (km: number) => LENGTH_CLASSES.filter((x) => km >= x).length;
/**
 * How well a type fits a route length (a weight on its share of the fleet): wide-bodies on routes under 3,000 km and
 * narrow-bodies beyond 4,500 km (unless within 1/1.6 of their range: A321XLR, 757) only for the busiest few, as Cathay's
 * A350s to Taipei or Delta's A330s Atlanta–Los Angeles; turboprops beyond 1,000 km hardly ever.
 */
const OFF_LENGTH = 0.15;
function suitability(t: AircraftType, km: number): number {
  if (t.category === 'widebody' && km < 3000) return OFF_LENGTH;
  if ((t.category === 'narrowbody' || t.category === 'regional') && km > 4500 && t.rangeKm < km * 1.6) return OFF_LENGTH;
  if (t.category === 'turboprop' && km > 1000) return OFF_LENGTH / 3;
  return 1;
}

/** The airline's routes per length class, sorted by travellers (gravity model), with their share of the class's flying. */
const rankTables = new WeakMap<EngineWorld, Map<string, { g: number[]; cum: number[] }[]>>();
/**
 * How busy a route is among the airline's routes of the same length: the share of the class's flying hours on thinner
 * routes (0 = its thinnest, 1 = its busiest). Hours ≈ distance × travellers^0.6 (busier routes get more and bigger flights).
 */
function demandRank(world: EngineWorld, airline: RealAirline, a: Airport, b: Airport, km: number): number | null {
  const real = world.realAirlines;
  if (!real || !airline.fleet.length) return null;
  let tables = rankTables.get(world);
  if (!tables) rankTables.set(world, (tables = new Map()));
  let table = tables.get(airline.id);
  if (!table) {
    const rows: [number, number][][] = [[], [], [], []];
    for (const r of real.routesOf(airline.id)) {
      const A = world.airportById.get(r.a);
      const B = world.airportById.get(r.b);
      if (!A || !B) continue;
      const d = Math.max(distanceKm(A, B), 50);
      const g = gravityAnnualPax(world, A, B, d);
      rows[lengthClass(d)]!.push([g, d * Math.max(1, g) ** 0.6]);
    }
    table = rows.map((list) => {
      list.sort((x, y) => x[0] - y[0]);
      const total = list.reduce((n, x) => n + x[1], 0) || 1;
      let sum = 0;
      return { g: list.map((x) => x[0]), cum: list.map((x) => (sum += x[1]) / total) };
    });
    tables.set(airline.id, table);
  }
  const t = table[lengthClass(km)]!;
  if (t.g.length < 2) return null;
  const g = gravityAnnualPax(world, a, b, Math.max(km, 50));
  // Binary search: the routes thinner than this one.
  let lo = 0;
  let hi = t.g.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (t.g[mid]! < g) lo = mid + 1;
    else hi = mid;
  }
  // Middle of this route's own share.
  const below = lo > 0 ? t.cum[lo - 1]! : 0;
  const own = lo < t.g.length ? t.cum[lo]! : 1;
  return Math.min(1, Math.max(0, (below + own) / 2));
}

function pickAircraft(airline: RealAirline, km: number, year: number, seatsWanted: number | null, rank: number | null): { type: AircraftType; seats: number } | null {
  const seatsOf = (x: { f: (typeof airline.fleet)[number]; type: AircraftType }) => x.f.seats ?? x.type.seats.typical;
  const usable = airline.fleet
    .map((f) => ({ f, type: safeType(f.type) }))
    .filter((x): x is { f: (typeof airline.fleet)[number]; type: AircraftType } => !!x.type && !isFreighter(x.type) && x.type.rangeKm >= km * 1.05 && x.f.inService > 0);
  if (seatsWanted) {
    // The type closest in size to the aircraft measured on the route.
    usable.sort((x, y) => Math.abs(Math.log(seatsOf(x) / seatsWanted)) - Math.abs(Math.log(seatsOf(y) / seatsWanted)) || y.f.inService - x.f.inService);
    if (usable[0]) return { type: usable[0].type, seats: seatsOf(usable[0]) };
  } else if (usable.length) {
    // Each type's weight: the hours its aircraft can fly, as far as it fits the length.
    const weight = (x: (typeof usable)[number]) => x.f.inService * WEEKLY_AVAILABLE_HOURS[x.type.category] * suitability(x.type, km);
    if (rank === null) {
      usable.sort((x, y) => weight(y) - weight(x));
      return { type: usable[0]!.type, seats: seatsOf(usable[0]!) };
    }
    // Smallest to biggest; the route's busyness picks along the fleet's hours.
    usable.sort((x, y) => seatsOf(x) - seatsOf(y) || x.type.id.localeCompare(y.type.id));
    const total = usable.reduce((n, x) => n + weight(x), 0);
    let sum = 0;
    for (const x of usable) {
      sum += weight(x);
      if (sum / total >= rank) return { type: x.type, seats: seatsOf(x) };
    }
    const last = usable[usable.length - 1]!;
    return { type: last.type, seats: seatsOf(last) };
  }
  // Carriers of past years without a (long-range enough) fleet of that year: the typical type of the time.
  if (airline.modelled || airline.era || airline.startup) {
    const type = typicalTypeOf(km, year);
    return type ? { type, seats: type.seats.typical } : null;
  }
  const fallback = getAircraftType(km < 4000 ? 'A320' : km < 9000 ? 'B789' : 'A359');
  return fallback.rangeKm >= km ? { type: fallback, seats: fallback.seats.typical } : null;
}

function safeType(id: string): AircraftType | null {
  try {
    return getAircraftType(id);
  } catch {
    return null;
  }
}

interface Evaluation {
  margin: number;
  profit: number;
  revenue: number;
  loadFactor: number;
  pax: number;
  seats: number;
  km: number;
  flights: number;
  costs: RouteCosts;
  /** Crew and aircraft ownership (lease) for the hours flown. */
  aircraftCosts: number;
}

/**
 * How an airline type's costs differ from the network carriers' the cost model is built on (Phase 6.1, calibrated to
 * Ryanair's and Wizz Air's annual reports): low-cost airlines use cheaper secondary airports and negotiate discounts,
 * do much of their own handling, fly young aircraft and sell almost only on their own website.
 */
const COST_PROFILE: Record<BusinessModel, Partial<Record<keyof RouteCosts, number>>> = {
  legacy: {},
  regional: {},
  charter: { distribution: 0.5, handling: 0.85 },
  lowcost: { airport: 0.5, handling: 0.6, maintenance: 0.6, distribution: 0.2, service: 0.3 },
};

/**
 * Airlines whose own costs sit far above what the model gives an airline of their type (2026-12-11), × all route and
 * aircraft costs in the AI's sums. Each factor turns the model's margin before overheads into the airline's reported
 * operating margin + ≈ 3 points of overheads: factor = (1 − target) / (1 − model margin). The model's costs come from
 * its type (network / low-cost) and the country's wages and fees; it misses expensive Japanese and Korean airports,
 * low-cost airlines flying from main airports, pilots paid on a world market, fleet renewals and mergers.
 * Results as published (DATA_SOURCES "Per-airline costs").
 */
const AIRLINE_COSTS: Readonly<Record<string, number>> = {
  AIC: 1.26, // Air India incl. Vistara FY 2024/25: net loss ₹3,976 crore on ₹61,080 crore (−6.5 %) → ≈ −3.5 % (1.32 before India's domestic fuel tax)
  SAA: 0.91, // South African Airways FY 2024/25: operating profit R336 m on R8.8 bn (3.8 %) → ≈ +7 % (lean since its 2021 restructuring: debts written off, small leased fleet)
  AKJ: 1.34, // Akasa Air FY 2024/25: net loss ₹1,983 crore on ₹14,583 crore (−13.6 %) → ≈ −11 %
  APJ: 1.21, // Peach FY 2023/24: operating profit ¥13.9 bn on ¥138.1 bn (10 %) → ≈ +13 %
  TGW: 1.11, // Scoot FY 2024/25: S$25 m operating profit in nine months (≈ 1 %) → ≈ +4 % (1.23 before South-East Asia's fares were lowered, 2026-12-23)
  JJA: 1.12, // Jeju Air 2024: operating profit ₩79.9 bn on ₩1.94 tn (4 %) → ≈ +7 %
  JNA: 1.07, // Jin Air 2024: operating profit ₩163.1 bn on ₩1.46 tn (11 %) → ≈ +14 %
  TWB: 1.27, // T'way Air 2024: operating loss ₩12.3 bn (≈ −1 %) → ≈ +2 %
  CEB: 0.98, // Cebu Pacific 2024: operating income ₱9.2 bn on ₱104.9 bn (9 %) → ≈ +12 %
  PAL: 1.1, // Philippine Airlines 2024: net income $51 m (5 % net) → ≈ +10 %
  HVN: 1, // Vietnam Airlines 2024: pre-tax ₫7.7 tn on ₫113.7 tn (7 %) → ≈ +10 %
  CAL: 1.11, // China Airlines 2024: operating profit NT$18.3 bn on NT$203.9 bn (9 %) → ≈ +12 %
  SJX: 1.19, // Starlux 2024: net profit NT$1.32 bn on NT$35.5 bn (4 % net) → ≈ +8 %
  MAS: 1.04, // Malaysia Airlines 2024: operating profit RM139 m (≈ 1 %) → ≈ +4 %
  SWA: 1.13, // Southwest 2024: operating income $321 m on $27.5 bn (1.2 %) → ≈ +4 % (with US low-cost fares at 72 %)
  CPA: 0.99, // Cathay Pacific 2024: attributable profit HK$9.9 bn on HK$104.4 bn group revenue (9.5 %) → ≈ +11 % (with its fare level, AIRLINE_FARE)
  BKP: 0.84, // Bangkok Airways 2024: profitable (owns Samui airport) → ≈ +3 % (2026-12-27, real passenger numbers on its routes)
  VOZ: 1.3, // Virgin Australia FY 2024/25: ≈ +11 % → ≈ +14 % (2026-12-30, with its own fare level)
  THA: 0.86, // Thai Airways 2024: EBIT 22.1 % (excl. one-time items) after its 2020–24 rehabilitation (staff halved, leases cut) → ≈ +22 % (freight, not in these sums, stands in for overheads)
  AAY: 1.08, // Allegiant 2024: adjusted airline operating margin 7.7 % → ≈ +11 % (with its extras, AIRLINE_EXTRAS_USD)
  FFT: 1.21, // Frontier 2024: pre-tax ≈ $85 m on $3.78 bn (≈ 2 %) → ≈ +4 %
};

/**
 * Paid extras per passenger (US dollars of 2024) that the fare data leaves out (2026-12-11). Allegiant flies most of its
 * routes alone from small airports, so the US ticket sample (DB1B) on its pairs holds only its own bare base fare; its
 * bags, seats, priority boarding and travel insurance (2024: $75.83 a passenger, about half its revenue) never appear.
 * Added to the airline's revenue in the AI's sums from 2008, when US airlines began charging for bags.
 */
const AIRLINE_EXTRAS_USD: Readonly<Record<string, number>> = {
  AAY: 75.8, // Allegiant 2024 10-K: average ancillary fare $75.83 a passenger
};
const EXTRAS_SINCE = 2008;

/** Weekly result of the airline on a route, including its aircraft costs (crew, lease). */
export function evaluate(world: EngineWorld, state: GameState, airline: RealAirline, A: Airport, B: Airport, weekly: number, fare: number, extra: RouteContext['extra'], date: Date, withChanges: boolean): Evaluation | null {
  const km = market(world, A, B).distanceKm;
  // With the fleet it has in this game now (2026-12-22): newer types, younger or older aircraft.
  const age = costAge(state.ai, airline.id, date.getUTCFullYear());
  const ac = aircraftFor(withFleet(state.ai, airline), km, date.getUTCFullYear(), world.realAirlines?.observedSeatsPerFlight(A.id, B.id) ?? null, { world, a: A, b: B });
  const conditions = conditionsOf(state, world);
  if (!ac || weekly <= 0) return null;
  // The frequencies are the summer schedule; quiet months see fewer flights.
  weekly *= seasonCapacity(world, A, B, date) * conditions.capacity(A, B, airline.model);
  // Out of season (a summer-only route in winter): nothing to judge this month.
  if (weekly < 0.25) return null;
  const cabin = airlineCabin(ac.type, airline.model, km, ac.seats);
  // Network airlines also carry passengers changing planes at their hub (Phase 6.1).
  const transfer = realLegTransfers(world, airline, A.id, B.id, withChanges ? state.ai : undefined);
  const w = routeWeek(
    world,
    A,
    B,
    { type: ac.type, seats: totalSeats(cabin), cabin, frequency: weekly, fareFactor: fare, classFares: { W: fare, J: fare, F: fare }, ageYears: age, rampUp: 1 },
    date,
    // Both sums (today and the real starting point) see the same world (fuel, recessions, pandemics), so an AI airline
    // compares like with like and only reacts to the competition.
    { ai: withChanges ? state.ai : undefined, exclude: airline.id, extra, brand: { reputation: MODEL_REPUTATION[airline.model], awareness: 1 }, conditions, transfer: [transfer, transfer] },
  );
  const ownPerBlockHour =
    ((crewCostPerDayUsd(world, ac.type, ac.seats, airline.country ?? 'US') * conditions.levels.costs) * 7 + (typicalRentUsd(ac.type, age, date.getUTCFullYear()) * 12) / 52) /
    (WEEKLY_AVAILABLE_HOURS[ac.type.category] * 0.75);
  const profile = COST_PROFILE[airline.model];
  const own = AIRLINE_COSTS[airline.id] ?? 1;
  const costs = Object.fromEntries(Object.entries(w.costs).map(([k, v]) => [k, v * (profile[k as keyof RouteCosts] ?? 1) * own])) as unknown as RouteCosts;
  const aircraftCosts = w.blockHours * ownPerBlockHour * own;
  const extras = date.getUTCFullYear() >= EXTRAS_SINCE ? (AIRLINE_EXTRAS_USD[airline.id] ?? 0) * conditions.levels.fares * w.pax : 0;
  const revenue = w.revenue + extras;
  const profit = revenue - totalCosts(costs) - aircraftCosts;
  return { margin: profit / Math.max(1, revenue), profit, revenue, loadFactor: w.loadFactor, pax: w.pax, seats: w.seats, km, flights: w.flights, costs, aircraftCosts };
}

/** The airline type's usual cabin on this aircraft, with the seat total from its fleet list where known. */
export function airlineCabin(type: AircraftType, model: RealAirline['model'], km: number, seats: number): CabinLayout {
  const cabin = modelCabin(type, model, haul(km) >= 0.5);
  const premium = totalSeats(cabin.filter((s) => s.cls !== 'Y'));
  const y = cabin.find((s) => s.cls === 'Y');
  if (!y || seats <= premium || seats > type.seats.max) return cabin;
  return fitCabin(type, cabin.map((s) => (s === y ? { ...s, seats: seats - premium } : s)));
}

/** The player's flights on a route, as competitors for the AI. */
function playerSuppliers(state: GameState, world: EngineWorld, a: string, b: string): NonNullable<RouteContext['extra']> {
  return Object.values(state.routes)
    .filter((r) => !r.charter && !r.freight && ((r.originId === a && r.destinationId === b) || (r.originId === b && r.destinationId === a)))
    .flatMap((r) => {
      // The player's real timetable and cabins, seen from airport a.
      const flights = plannedFlights(state, world, r, state.time).map((f) => ({ dir: (r.originId === a ? f.dir : 1 - f.dir) as 0 | 1, days: f.days, dep: f.dep, cabin: f.cabin, ...(f.fare ? { fare: f.fare } : {}) }));
      const rep = state.reputation[r.airlineId];
      const brand = rep ? { reputation: rep.score, awareness: rep.awareness } : undefined;
      return flights.length ? [{ weekly: r.frequency, fareFactor: r.fareFactor, classFares: r.classFares, flights, brand }] : [];
    });
}

// ─── Daily AI step ──────────────────────────────────────────────────────────────

const reviewDay = new Map<string, number>();
function dayOf(id: string): number {
  let d = reviewDay.get(id);
  if (d === undefined) {
    let h = 0;
    for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    d = h % REVIEW_CYCLE_DAYS;
    reviewDay.set(id, d);
  }
  return d;
}

interface Ctx {
  world: EngineWorld;
  state: GameState;
  date: Date;
  playerHubs: Set<string>;
  playerId: string | null;
  /** Airport pairs the player flies ("A|B"). */
  playerPairs: Set<string>;
  /** The player's group partners (Phase 6.2): they never attack the player's routes. */
  partners: Set<string>;
  /** Routes an airline opened during the game: [A, B]. */
  addedBy: (airline: string) => [string, string][];
  news: number;
}

const code = (ctx: Ctx, id: string) => ctx.world.airportById.get(id)?.iata ?? id;

function message(ctx: Ctx, kind: Parameters<typeof postMessage>[1]['kind'], toPlayer: boolean, params: Record<string, string | number>) {
  if (toPlayer && ctx.playerId) {
    postMessage(ctx.state, { airlineId: ctx.playerId, kind, level: 'caution', params });
  } else if (ctx.news < MAX_WORLD_NEWS_PER_DAY) {
    ctx.news++;
    postMessage(ctx.state, { airlineId: null, kind, level: 'info', params });
  }
}

/** Called once a day: the airlines due for their monthly review today, plus (on the 1st) entries into the player's routes. */
export function aiDailyStep(state: GameState, world: EngineWorld): void {
  const real = world.realAirlines;
  if (!real) return;
  const player = Object.values(state.airlines).find((a) => a.controller === 'human' && !a.parentId) ?? Object.values(state.airlines).find((a) => a.controller === 'human') ?? null;
  // All the player's airlines: the parent and its own subsidiaries (Phase 11.3).
  const players = Object.values(state.airlines).filter((a) => a.controller === 'human');
  const ctx: Ctx = {
    world,
    state,
    date: toDate(state.time - 1),
    // The player's hubs and bases (Phase 7.4): the home rivals defend them.
    playerHubs: new Set(players.flatMap((a) => stationsOf(a))),
    playerId: player?.id ?? null,
    partners: new Set(players.flatMap((a) => a.partners ?? [])),
    playerPairs: new Set(
      Object.values(state.routes).filter((r) => !r.charter && !r.freight).map((r) => (r.originId < r.destinationId ? `${r.originId}|${r.destinationId}` : `${r.destinationId}|${r.originId}`)),
    ),
    addedBy: (() => {
      const map = new Map<string, [string, string][]>();
      for (const [key, r] of Object.entries(state.ai.routes)) {
        if (!r.added) continue;
        const [airline, a, b] = key.split('|') as [string, string, string];
        map.set(airline, [...(map.get(airline) ?? []), [a, b]]);
      }
      return (airline: string) => map.get(airline) ?? [];
    })(),
    news: 0,
  };
  const day = Math.floor(state.time / MINUTES_PER_DAY) % REVIEW_CYCLE_DAYS;
  for (const airline of [...real.byId.values()].sort((x, y) => x.id.localeCompare(y.id))) {
    if (dayOf(airline.id) === day) {
      reviewAirline(ctx, airline);
      // Its routes, frequencies or survival may have changed: transfer passengers at its hubs follow (Phase 6.1).
      networkChanged(state.ai, airline.id);
    }
  }
  if (toDate(state.time).getUTCDate() === 1) watchPlayerRoutes(ctx);
}

/** Rough weekly revenue of an airline's whole real network (USD), for judging how much a change hurts it. */
const networkRevenueCache = new Map<string, number>();
function networkRevenue(world: EngineWorld, airline: RealAirline): number {
  let total = networkRevenueCache.get(airline.id);
  if (total === undefined) {
    total = 0;
    for (const r of world.realAirlines!.routesOf(airline.id)) {
      const A = world.airportById.get(r.a);
      const B = world.airportById.get(r.b);
      if (!A || !B) continue;
      const weekly = ((r.weeklyAB ?? 3) + (r.weeklyBA ?? 3)) / 2;
      // The route's length as the market model counts it (at least 50 km), without working out the whole market.
      total += weekly * 2 * 150 * 0.8 * (60 + 0.13 * Math.max(distanceKm(A, B), 50) ** 0.92);
    }
    total = Math.max(total, 1);
    networkRevenueCache.set(airline.id, total);
  }
  return total;
}

/** Frequencies of a real route without official numbers (the demand model's estimate, as in competitorsOn). */
function weeklyOf(world: EngineWorld, state: GameState, airline: RealAirline, A: Airport, B: Airport): number {
  return competitorsOn(world, A, B, undefined, state.ai)?.find((c) => c.airlineId === airline.id)?.weekly ?? 0;
}

/**
 * Routes where the last change (the airline's own or another airline joining) is more than a year old, that don't lose
 * money and don't meet the player are looked at every third month (2026-12-22): the list grows by about 300 routes a
 * year, and after a few years of play these reviews were more than half of a day's calculation. In between they count
 * with their last sums (`AiAirlineState.settled`).
 */
const SETTLED_EVERY = 3;
const SETTLED_AFTER = 365 * MINUTES_PER_DAY;
const settled = (r: AiRouteState, now: number): boolean => r.badReviews === 0 && now - r.since > SETTLED_AFTER;
/** Which of the three months a route is looked at (stable, spread evenly). */
function settledTurn(key: string): number {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return h % SETTLED_EVERY;
}

function reviewAirline(ctx: Ctx, airline: RealAirline): void {
  const { state, world } = ctx;
  const status = (state.ai.airlines[airline.id] ??= { status: 'active', health: 0 });
  refill(status);
  if (status.status !== 'active') return;
  const b = behaviourOf(airline, ctx.playerHubs);
  const bases = new Set([...airline.hubs, ...airline.bases]);
  // In a slump airlines cut flights (worldEvents.ts, 2026-12-25): they neither open routes nor add flights.
  const { capacity } = conditionsOf(state, world);
  const slump = (x: Airport, y: Airport) => capacity(x, y, airline.model) < RIVAL_CUTS.noGrowth;
  const home = world.airportById.get(airline.hubs[0] ?? airline.bases[0] ?? '');
  let delta = 0; // profit change against the real starting point, on affected routes
  let affectedRevenue = 0;
  let affectedProfit = 0;

  // Only routes where something differs from reality need a review: the player flies there, the AI changed the
  // route, another airline entered the pair, or the airline opened it during the game. Untouched routes stay as
  // they are in the real-world data (that keeps the world stable and the game fast).
  const routes = [
    ...world.realAirlines!.routesOf(airline.id).map((r) => ({ a: r.a, b: r.b, added: false })),
    ...ctx.addedBy(airline.id).map(([a, b2]) => ({ a, b: b2, added: true })),
  ];
  // Settled routes: this month's third is worked out again, the others count with their last sums. The first time, all.
  const thisTurn = Math.floor(state.time / (28 * MINUTES_PER_DAY)) % SETTLED_EVERY;
  const sums: ([number, number, number] | undefined)[] = [];
  for (const r of routes) {
    const key = aiRouteKey(airline.id, r.a, r.b);
    const change = state.ai.routes[key];
    if (change?.closed) continue;
    const pair = r.a < r.b ? `${r.a}|${r.b}` : `${r.b}|${r.a}`;
    const players = ctx.playerPairs.has(pair) ? playerSuppliers(state, world, r.a, r.b) : [];
    if (!change && !players.length && !state.ai.added[pair]) continue;
    const A = world.airportById.get(r.a);
    const B = world.airportById.get(r.b);
    if (!A || !B) continue;
    let bucket: [number, number, number] | null = null;
    if (!players.length) {
      const entrants = (state.ai.added[pair] ?? []).filter((x) => x !== airline.id).map((x) => state.ai.routes[aiRouteKey(x, r.a, r.b)]);
      // Every airline that had joined has left again: the route is as in reality.
      if (!change && entrants.every((e) => !e || e.closed)) continue;
      if ((!change || settled(change, state.time)) && entrants.every((e) => !e || e.closed || state.time - e.since > SETTLED_AFTER)) {
        const turn = settledTurn(key);
        if (turn !== thisTurn && status.settled) continue;
        bucket = (sums[turn] ??= [0, 0, 0]);
      }
    }
    const weeklyAB = change ? change.weeklyAB : weeklyOf(world, state, airline, A, B);
    const weeklyBA = change ? change.weeklyBA : weeklyOf(world, state, airline, B, A);
    const fare = change?.fare ?? homeFare(airline);
    const weekly = (weeklyAB + weeklyBA) / 2;
    const now = evaluate(world, state, airline, A, B, weekly, fare, players, ctx.date, true);
    if (!now) continue;
    // The real-world starting point of this route (no player, no AI changes): what "normal" looks like here.
    const base = r.added ? null : evaluate(world, state, airline, A, B, weekly, homeFare(airline), [], ctx.date, false);
    // Health counts how much the airline's *real* routes suffered; a new route that doesn't work is simply dropped.
    const change0 = base ? now.profit - base.profit : 0;
    if (bucket) {
      bucket[0] += change0;
      bucket[1] += now.revenue;
      bucket[2] += now.profit;
    } else {
      delta += change0;
      affectedRevenue += now.revenue;
      affectedProfit += now.profit;
    }
    const edit = (): AiRouteState => {
      const e = (state.ai.routes[key] ??= { weeklyAB, weeklyBA, fare, badReviews: 0, since: state.time });
      markBase(e);
      return e;
    };
    // More flights need slots at both ends and pilots (2026-12-13, rivalLimits.ts).
    const extra = (want: number) => allowExtra(state, world, airline, A, B, now.km, aircraftFor(withFleet(state.ai, airline), now.km, yearOf(state.time))?.type.id ?? null, want);
    // Name the route from the player's hub, otherwise from the airline's own base (VIE–ATH, not ATH–VIE).
    const flip = ctx.playerHubs.has(r.b) || (!ctx.playerHubs.has(r.a) && bases.has(r.b) && !bases.has(r.a));
    const from = code(ctx, flip ? r.b : r.a);
    const to = code(ctx, flip ? r.a : r.b);

    if (players.length && !ctx.partners.has(airline.id)) {
      // a) Price: follow the player's cut (low-cost: go just below it).
      const playerFare = Math.min(...players.map((p) => p.fareFactor));
      if (playerFare < fare - 0.01 && b.priceMatch > 0) {
        let target = fare - b.priceMatch * (fare - playerFare);
        if (b.undercut > 0) target = playerFare * (1 - b.undercut);
        target = Math.max(FARE_FLOOR, Math.round(target * 100) / 100);
        // Before deregulation fares were fixed: no price wars, only the small discounts the tariff allowed.
        const regulated = regulatedRange(A.country, B.country, ctx.date);
        if (regulated) target = Math.max(target, regulated[0]);
        if (fare - target >= FARE_STEP_MIN) {
          edit().fare = target;
          message(ctx, 'aiFare', true, { airline: airline.name, from, to, value: Math.round((target / fare - 1) * 100) });
        }
      }
      // b) Defend a hub/base route with more flights (once).
      if (!slump(A, B) && b.defend > 0 && !change?.defended && (bases.has(r.a) || bases.has(r.b))) {
        // Without slots or pilots this month the airline tries again at its next review.
        const more = extra(Math.max(1, Math.round(weekly * b.defend)));
        if (more > 0) {
          const e = edit();
          e.defended = true;
          e.weeklyAB = weeklyAB + more;
          e.weeklyBA = weeklyBA + more;
          message(ctx, 'aiFrequency', true, { airline: airline.name, from, to, value: more });
        }
      }
      // c) A full route that earns well draws more flights (2026-12-11): rivals keep adding capacity while a route they
      //    share with the player stays full and profitable, until the extra profit is gone (at most GROW_CAP × the
      //    flights before). Without it a start-up's best routes stayed 40–60 % above their flying costs for good.
      else if (!slump(A, B) && now.loadFactor >= GROW_LOAD && now.margin >= GROW_MARGIN && random(state) < Math.min(1, b.growChance * GROW_CHANCE)) {
        const e = edit();
        const from0 = (e.grownFrom ??= weekly);
        const cap = from0 * GROW_CAP;
        const more = extra(Math.min(Math.max(1, Math.round(weekly * GROW_STEP)), Math.floor(cap - weekly)));
        if (more >= 1) {
          e.weeklyAB = weeklyAB + more;
          e.weeklyBA = weeklyBA + more;
          message(ctx, 'aiFrequency', true, { airline: airline.name, from, to, value: more });
        }
      }
      // d) Too many seats: the added flights come off again.
      const real0 = change?.added ? 0 : (change?.base ?? 0) / 2;
      const flown = change ? (change.weeklyAB + change.weeklyBA) / 2 : 0;
      if (change && flown === weekly && now.loadFactor < SHRINK_LOAD && weekly > real0 + 0.5) {
        const less = Math.max(1, Math.round(weekly * SHRINK_STEP));
        const cut = (w: number) => Math.max(real0, Math.round((w - less) * 2) / 2);
        const e = edit();
        e.weeklyAB = cut(weeklyAB);
        e.weeklyBA = cut(weeklyBA);
        const left = (e.weeklyAB + e.weeklyBA) / 2;
        if (e.added && left < 2) e.closed = true;
        message(ctx, 'aiExit', true, { airline: airline.name, from, to, value: e.closed ? 0 : Math.round(left) });
        if (e.closed) continue;
      }
    } else if (change && change.fare < homeFare(airline) - 0.01) {
      // Price war over: fares slowly return to normal.
      change.fare = Math.min(homeFare(airline), change.fare + 0.05);
    }

    // e) Losing money and clearly worse than the real starting point (or a new route that doesn't work) → fewer
    //    flights, and after a while the airline gives the route up.
    const worse = now.margin < -0.05 && (base ? now.margin < base.margin - 0.12 : true);
    if (worse) {
      const e = edit();
      e.badReviews++;
      if (e.badReviews >= b.exitAfter) {
        e.badReviews = 0;
        e.weeklyAB = Math.round(e.weeklyAB * 6) / 10;
        e.weeklyBA = Math.round(e.weeklyBA * 6) / 10;
        const closed = (e.weeklyAB + e.weeklyBA) / 2 < 1.5;
        if (closed) e.closed = true;
        if (players.length || notable(airline)) {
          message(ctx, 'aiExit', players.length > 0, { airline: airline.name, from, to, value: closed ? 0 : Math.round((e.weeklyAB + e.weeklyBA) / 2) });
        }
      }
    } else if (change && change.badReviews > 0) {
      change.badReviews--;
    }
  }

  if (sums.length || status.settled) {
    status.settled = Array.from({ length: SETTLED_EVERY }, (_, i) => {
      const s = sums[i] ?? (i !== thisTurn ? status.settled?.[i] : undefined) ?? [0, 0, 0];
      return s.map(Math.round) as [number, number, number];
    });
    for (const [d, rev, p] of status.settled) {
      delta += d;
      affectedRevenue += rev;
      affectedProfit += p;
    }
  }

  // The airline's health: how much its network lost or gained against the real starting point.
  status.health = 0.6 * (Number.isFinite(status.health) ? status.health : 0) + 0.4 * Math.max(-1, Math.min(1, delta / networkRevenue(world, airline)));

  // e) Growth: open a new route from a hub or base.
  if (random(state) < b.growChance && !(home && slump(home, home)) && !status.court && !status.cut) openNewRoute(ctx, airline);

  // e) Bankruptcy: a network that became clearly worse than at the start (small airlines only), or — rarely — a
  //    small airline whose changed routes keep losing a lot.
  const small = Math.max(fleetSize(airline), airline.registered.length) < 120;
  const weak = affectedRevenue > 0.1 * networkRevenue(world, airline) && affectedProfit / affectedRevenue < -0.25;
  const odds = small && status.health < -0.1 ? 0.08 : small && weak && airline.model !== 'legacy' ? 0.004 : 0;
  if (odds > 0 && random(state) < odds) {
    status.status = 'bankrupt';
    status.since = state.time;
    message(ctx, 'aiBankrupt', currentRoutesShared(ctx, airline), { airline: airline.name, routes: ctx.world.realAirlines!.routesOf(airline.id).length });
    if (!airline.startup) auctionFleet(state, airline, cohortsOf(state, airline), 'failed');
    return;
  }
  // f) Money worries of its own, in recessions and fuel shocks more often (2026-12-26).
  failureReview(state, world, airline, status);
}

function currentRoutesShared(ctx: Ctx, airline: RealAirline): boolean {
  return Object.values(ctx.state.routes).some((r) =>
    ctx.world.realAirlines!.on(r.originId, r.destinationId).some((c) => c.airline.id === airline.id),
  );
}

/** Opens a route from a hub/base to a busy airport the airline doesn't serve yet (others fly there from that base). */
function openNewRoute(ctx: Ctx, airline: RealAirline): void {
  const { world, state } = ctx;
  const real = world.realAirlines!;
  const bases = [...airline.hubs, ...airline.bases];
  if (!bases.length) return;
  const base = bases[Math.floor(random(state) * bases.length)]!;
  const served = new Set([
    ...real.routesOf(airline.id).flatMap((r) => [r.a, r.b]),
    ...ctx.addedBy(airline.id).flat(),
  ]);
  // Group partners of the player leave the player's routes alone (Phase 6.2).
  const partner = ctx.partners.has(airline.id);
  const candidates = [...new Set(real.routesAt(base).map((r) => (r.a === base ? r.b : r.a)))]
    .filter((ap) => !served.has(ap) && !(partner && ctx.playerPairs.has(base < ap ? `${base}|${ap}` : `${ap}|${base}`)))
    .slice(0, 25);
  const A = world.airportById.get(base);
  if (!A) return;
  let best: { ap: Airport; pax: number; others: number; score: number } | null = null;
  for (const id of candidates) {
    const B = world.airportById.get(id);
    if (!B) continue;
    const m = market(world, A, B);
    const t = aircraftFor(withFleet(state.ai, airline), m.distanceKm, yearOf(state.time));
    if (!t || noiseBanned(t.type, A, B, state)) continue;
    const others = competitorsOn(world, A, B, m, state.ai)?.length ?? 0;
    // Low-cost airlines go where smaller airports pay them to come (airport incentives, 2026-12-13).
    const pull = airline.model === 'lowcost' ? rivalPull(world, B, state.time) : 1;
    const score = (m.weeklyPax / (others + 1)) * pull;
    if ((!best || score > best.score) && aiRightsAllow(state, world, airline, A, B)) best = { ap: B, pax: m.weeklyPax, others, score };
  }
  if (!best || best.score * (best.others + 1) < 300) return;
  const wanted = Math.max(2, Math.min(14, Math.round((best.pax / (best.others + 1) / 150) * 2) / 2));
  const km = distanceKm(A, best.ap);
  // Slots at both ends and pilots this month (2026-12-13).
  const weekly = allowExtra(state, world, airline, A, best.ap, km, aircraftFor(withFleet(state.ai, airline), km, yearOf(state.time))?.type.id ?? null, Math.ceil(wanted));
  if (weekly < 2) return;
  const key = aiRouteKey(airline.id, base, best.ap.id);
  state.ai.routes[key] = { weeklyAB: weekly, weeklyBA: weekly, fare: homeFare(airline), added: true, base: 0, badReviews: 0, since: state.time };
  const pair = base < best.ap.id ? `${base}|${best.ap.id}` : `${best.ap.id}|${base}`;
  state.ai.added[pair] = [...new Set([...(state.ai.added[pair] ?? []), airline.id])];
  const touchesPlayer = !!ctx.playerId && ctx.playerHubs.has(base);
  if (notable(airline) || touchesPlayer) {
    message(ctx, 'aiNewRoute', false, { airline: airline.name, from: code(ctx, base), to: code(ctx, best.ap.id), value: weekly });
  }
}

/** 1st of the month: airlines with a base at either end may enter the player's profitable routes. */
function watchPlayerRoutes(ctx: Ctx): void {
  const { world, state } = ctx;
  const real = world.realAirlines!;
  if (!ctx.playerId) return;
  const conditions = conditionsOf(state, world);
  for (const route of Object.values(state.routes)) {
    if (route.charter || route.freight) continue;
    const stats = state.finance[route.airlineId]?.history.at(-1)?.routes[route.id];
    if (!stats || stats.seats === 0 || stats.pax / stats.seats < 0.8 || stats.revenue <= stats.directCosts) continue;
    const A = world.airportById.get(route.originId);
    const B = world.airportById.get(route.destinationId);
    if (!A || !B) continue;
    // Nobody opens routes while travel is down and they are cutting flights themselves.
    if (conditions.capacity(A, B, 'legacy') < RIVAL_CUTS.noGrowth) continue;
    const present = new Set((competitorsOn(world, A, B, undefined, state.ai) ?? []).map((c) => c.airlineId));
    const candidates = [...real.byId.values()]
      .filter((a) => !present.has(a.id) && (state.ai.airlines[a.id]?.status ?? 'active') === 'active' && !ctx.partners.has(a.id))
      .filter((a) => [...a.hubs, ...a.bases].some((h) => h === A.id || h === B.id))
      .filter((a) => {
        const t = aircraftFor(withFleet(state.ai, a), market(world, A, B).distanceKm, yearOf(state.time));
        return !!t && !noiseBanned(t.type, A, B, state) && aiRightsAllow(state, world, a, A, B);
      })
      .sort((x, y) => behaviourOf(y, ctx.playerHubs).entryChance - behaviourOf(x, ctx.playerHubs).entryChance || x.id.localeCompare(y.id));
    if (!candidates[0] || random(state) >= behaviourOf(candidates[0], ctx.playerHubs).entryChance) continue;
    // The keenest airline that would earn money there and fill its aircraft (2026-12-28).
    const players = playerSuppliers(state, world, A.id, B.id);
    const wanted = Math.max(3, Math.round(route.frequency * 0.7));
    const entrant = candidates.slice(0, ENTRY_TRIES).find((x) => {
      const e = evaluate(world, state, x, A, B, wanted, homeFare(x), players, ctx.date, true);
      return !!e && e.margin >= 0 && e.loadFactor >= ENTRY_LOAD;
    });
    if (!entrant) continue;
    const km = distanceKm(A, B);
    const weekly = allowExtra(state, world, entrant, A, B, km, aircraftFor(withFleet(state.ai, entrant), km, yearOf(state.time))?.type.id ?? null, wanted);
    if (weekly < 3) continue;
    const key = aiRouteKey(entrant.id, A.id, B.id);
    state.ai.routes[key] = { weeklyAB: weekly, weeklyBA: weekly, fare: homeFare(entrant), added: true, base: 0, badReviews: 0, since: state.time };
    const pair = A.id < B.id ? `${A.id}|${B.id}` : `${B.id}|${A.id}`;
    state.ai.added[pair] = [...new Set([...(state.ai.added[pair] ?? []), entrant.id])];
    message(ctx, 'aiEnter', true, { airline: entrant.name, from: code(ctx, A.id), to: code(ctx, B.id), value: weekly });
    networkChanged(state.ai, entrant.id);
  }
}
