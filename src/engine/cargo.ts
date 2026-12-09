// Air cargo (Phase 11.5a, 2026-12-10): freight in the holds of the player's passenger flights.
//
// The market: every airport sends and receives freight (its real tonnage, data/cargo.ts). Half of an airport's freight
// could fly direct; it is spread over the other airports by their size and by distance (none below 500 km: trucks).
// The stronger direction of a route pays more (China → Europe is full, the way back half empty).
//
// On a route the shippers choose between the airlines' capacity: the player's belly space (at its rate), the other
// airlines' bellies and the real cargo airlines' freighters (modelled networks from their hubs), and other ways
// (another hub, a truck to a bigger airport, the sea). The player's flights carry their share, up to 90 % of the
// space by weight. Costs: handling at both ends, the extra fuel the weight burns, and selling the space (a general
// sales agent's commission, the group's cargo company, or the airline's own cargo department with a head of cargo).
import { getAircraftType, type AircraftType } from '../data/aircraft';
import {
  AIRPORT_KT,
  BAG_T_PER_PAX,
  BELLY_T_PER_SEAT,
  CARGO_AIRLINES,
  CARGO_SEASON,
  COUNTRY_KT,
  DEFAULT_EXPORT_SHARE,
  DIRECT_SHARE,
  EXPORT_SHARE,
  FUEL_KG_PER_KG_HOUR,
  FULL_KM,
  GROUP_CARGO,
  GSA_NAMES,
  HANDLING_USD_PER_KG,
  KT_PER_GDP_BN,
  MAX_LOAD,
  OTHER_WAYS,
  RANGE_PAYLOAD,
  RATE,
  RATE_ELASTICITY,
  RATE_RANGE,
  RIVAL_BELLY_T,
  SALES,
  TRUCK_KM,
  type CargoAirline,
} from '../data/cargo';
import { INTO_PLANE_USD_PER_GAL, KG_PER_GALLON } from '../data/fuel';
import { TAKEOVERS } from '../data/takeovers';
import type { Airport } from '../data/types';
import { competitorsOn, market, type PlannedFlight, type RouteWeek } from './economics';
import { distanceKm } from './geo';
import { gauss, headsOf, noiseOf, proposeChoice, type ChoiceIdea } from './managers';
import { planFor } from './operations';
import { conditionsOf } from './worldEvents';
import type { Airline, GameState, Manager, Route } from './state';
import { fromDate, toDate, yearOf, type SimTime } from './time';
import type { Conditions } from './worldEvents';

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
import type { EngineWorld } from './world';

// ─── The market ────────────────────────────────────────────────────────────────

interface CargoWorld {
  /** Thousand tonnes a year handled per airport (only airports with freight). */
  kt: Map<string, number>;
  /** Per origin: Σ over destinations of imports × distance factor (to spread its exports). */
  norm: Map<string, number>;
  pairs: Map<string, number>;
}
const cargoWorlds = new WeakMap<EngineWorld, CargoWorld>();

const exportShare = (country: string) => EXPORT_SHARE[country] ?? DEFAULT_EXPORT_SHARE;

/** Direct flights carry freight from 500 km (trucks below) and all of it from 3,000 km. */
export function distanceFactor(km: number): number {
  if (km <= TRUCK_KM) return 0;
  if (km >= FULL_KM) return 1;
  const x = (km - TRUCK_KM) / (FULL_KM - TRUCK_KM);
  return x * x * (3 - 2 * x);
}

function cargoWorld(world: EngineWorld): CargoWorld {
  let cw = cargoWorlds.get(world);
  if (cw) return cw;
  const kt = new Map<string, number>();
  const byCountry = new Map<string, Airport[]>();
  for (const a of world.airportById.values()) (byCountry.get(a.country) ?? byCountry.set(a.country, []).get(a.country)!).push(a);
  for (const [country, airports] of byCountry) {
    const listed = airports.filter((a) => AIRPORT_KT[a.id] !== undefined);
    for (const a of listed) kt.set(a.id, AIRPORT_KT[a.id]!);
    const people = airports.reduce((s, a) => s + a.marketPop, 0);
    const gdpPc = world.countries[country]?.gdpPerCapitaUsd ?? 0;
    const total = COUNTRY_KT[country] ?? ((gdpPc * people) / 1e9) * KT_PER_GDP_BN;
    const rest = Math.max(0, total - listed.reduce((s, a) => s + AIRPORT_KT[a.id]!, 0));
    const others = airports.filter((a) => AIRPORT_KT[a.id] === undefined && (a.size === 'large' || a.size === 'medium'));
    const weight = (a: Airport) => a.marketPop * (a.size === 'large' ? 1 : 0.3);
    const sum = others.reduce((s, a) => s + weight(a), 0);
    if (sum > 0 && rest > 0)
      for (const a of others) {
        const v = (rest * weight(a)) / sum;
        if (v >= 0.5) kt.set(a.id, v);
      }
  }
  cw = { kt, norm: new Map(), pairs: new Map() };
  cargoWorlds.set(world, cw);
  return cw;
}

/** Thousand tonnes of freight an airport handles a year (0 if none). */
export const airportKt = (world: EngineWorld, id: string): number => cargoWorld(world).kt.get(id) ?? 0;

/** Sum over all other airports of `pick(other) × distance factor` (cached per airport and kind). */
function normOf(world: EngineWorld, cw: CargoWorld, a: Airport, kind: 'in' | 'out'): number {
  const key = `${kind}|${a.id}`;
  let n = cw.norm.get(key);
  if (n !== undefined) return n;
  n = 0;
  for (const [id, v] of cw.kt) {
    if (id === a.id) continue;
    const b = world.airportById.get(id)!;
    const e = exportShare(b.country);
    const w = v * (kind === 'in' ? 1 - e : e);
    if (w) n += w * distanceFactor(distanceKm(a, b));
  }
  cw.norm.set(key, n);
  return n;
}

/** Tonnes a year of freight from `a` to `b` that could fly direct (before season, economy and rates). */
export function cargoTonnesYear(world: EngineWorld, a: Airport, b: Airport): number {
  const cw = cargoWorld(world);
  const key = `${a.id}|${b.id}`;
  let t = cw.pairs.get(key);
  if (t !== undefined) return t;
  // The origin's own freight (its tonnage already includes what is trucked in), to the destination's region.
  const ea = (cw.kt.get(a.id) ?? 0) * exportShare(a.country);
  const ib = (cw.kt.get(b.id) ?? 0) * (1 - exportShare(b.country));
  const f = distanceFactor(distanceKm(a, b));
  // A gravity model held to both ends' totals (the geometric mean of "the origin's freight shared over destinations"
  // and "the destination's imports shared over origins"), so a big exporter like Shanghai sends more to Vienna than
  // Vienna sends to it.
  const norm = ea && ib && f ? Math.sqrt(normOf(world, cw, a, 'in') * normOf(world, cw, b, 'out')) : 0;
  t = norm > 0 ? (DIRECT_SHARE * ea * 1000 * ib * f) / norm : 0;
  cw.pairs.set(key, t);
  return t;
}

/** Market rate from `a` to `b` (USD per kg, 2025 money): longer routes and the stronger direction pay more. */
export function cargoRateUsd(world: EngineWorld, a: Airport, b: Airport): number {
  const km = distanceKm(a, b);
  const ab = cargoTonnesYear(world, a, b);
  const ba = cargoTonnesYear(world, b, a);
  const balance = ab > 0 && ba > 0 ? Math.min(1.35, Math.max(0.7, (ab / ba) ** RATE.imbalance)) : 1;
  return (RATE.base + RATE.perKm * km) * balance;
}

/** Freight a week from `a` to `b` in this season and economy (tonnes, at the market rate). */
export function cargoWeekly(world: EngineWorld, a: Airport, b: Airport, time: SimTime, cond?: Conditions): number {
  const month = toDate(time).getUTCMonth();
  const economy = cond ? cond.demand(a, b, 'business') * cond.growth(a, b) : 1;
  return (cargoTonnesYear(world, a, b) / 52) * CARGO_SEASON[month]! * economy;
}

// ─── Capacity ──────────────────────────────────────────────────────────────────

/** Freight a passenger flight can take (tonnes): the hold minus bags, less on flights near the aircraft's range. */
export function bellyTonnes(type: AircraftType, seats: number, pax: number, km: number): number {
  if (type.payloadT !== undefined) return type.payloadT;
  const gross = seats * BELLY_T_PER_SEAT[type.category];
  const share = km / Math.max(1, type.rangeKm);
  const range = share <= RANGE_PAYLOAD ? 1 : Math.max(0.15, 1 - ((share - RANGE_PAYLOAD) / (1 - RANGE_PAYLOAD)) * 0.85);
  return Math.max(0, gross - pax * BAG_T_PER_PAX) * range;
}

interface CargoRoute {
  airline: CargoAirline;
  weekly: number;
  tonnes: number;
}
const cargoNetworks = new WeakMap<EngineWorld, Map<number, Map<string, CargoRoute[]>>>();

/** The real cargo airlines' modelled networks in a year: from their hubs to the biggest freight markets they can reach. */
export function cargoNetworks_(world: EngineWorld, year: number): Map<string, CargoRoute[]> {
  let byYear = cargoNetworks.get(world);
  if (!byYear) cargoNetworks.set(world, (byYear = new Map()));
  let net = byYear.get(year);
  if (net) return net;
  net = new Map();
  for (const c of CARGO_AIRLINES) {
    if (year < c.from || (c.to !== undefined && year >= c.to)) continue;
    const hub = world.airportById.get(c.hub);
    if (!hub) continue;
    const type = getAircraftType(c.types[0]!);
    const options: { b: Airport; score: number }[] = [];
    for (const id of Object.keys(AIRPORT_KT)) {
      const b = world.airportById.get(id);
      if (!b || b.id === hub.id || b.longestRunwayM < 2400) continue;
      if (distanceKm(hub, b) > type.rangeKm) continue;
      const score = cargoTonnesYear(world, hub, b) + cargoTonnesYear(world, b, hub);
      if (score > 0) options.push({ b, score });
    }
    options.sort((x, y) => y.score - x.score);
    const chosen = options.slice(0, c.destinations);
    const total = chosen.reduce((s, o) => s + o.score, 0);
    for (const o of chosen) {
      const weekly = Math.max(1, Math.round((c.weekly * o.score) / total));
      const r: CargoRoute = {
        airline: c,
        weekly,
        tonnes: (type.payloadT ?? 0) * MAX_LOAD,
      };
      for (const key of [`${hub.id}|${o.b.id}`, `${o.b.id}|${hub.id}`]) (net.get(key) ?? net.set(key, []).get(key)!).push(r);
    }
  }
  byYear.set(year, net);
  return net;
}

export interface CargoRival {
  id: string;
  name: string;
  /** 'belly' = a passenger airline's holds, 'freighter' = a cargo airline. */
  kind: 'belly' | 'freighter';
  weekly: number;
  tonnes: number;
}

/** Other airlines' freight capacity from `a` to `b` a week (tonnes), passenger bellies and cargo airlines' freighters. */
export function cargoRivals(state: GameState, world: EngineWorld, a: Airport, b: Airport, time = state.time): CargoRival[] {
  const km = distanceKm(a, b);
  const out: CargoRival[] = [];
  for (const c of competitorsOn(world, a, b, market(world, a, b), state.ai) ?? []) {
    const per = km > 4000 ? RIVAL_BELLY_T.long : km > 2000 ? RIVAL_BELLY_T.medium : c.model === 'regional' ? RIVAL_BELLY_T.regional : RIVAL_BELLY_T.short;
    out.push({
      id: c.airlineId,
      name: c.name,
      kind: 'belly',
      weekly: c.weekly,
      tonnes: c.weekly * per,
    });
  }
  for (const r of cargoNetworks_(world, yearOf(time)).get(`${a.id}|${b.id}`) ?? []) {
    out.push({
      id: r.airline.id,
      name: r.airline.name,
      kind: 'freighter',
      weekly: r.weekly,
      tonnes: r.weekly * r.tonnes,
    });
  }
  return out;
}

// ─── Selling the space ─────────────────────────────────────────────────────────

export type CargoChannel = {
  kind: 'gsa' | 'group' | 'own';
  name: string;
  commission: number;
  reach: number;
};

/** Who sells the airline's freight space: its own cargo department (with a head of cargo), the group's cargo company,
 * or a general sales agent. */
export function cargoChannel(state: GameState, airline: Airline): CargoChannel {
  // A group airline's space is sold by the group's cargo company (Austrian: Lufthansa Cargo); its head of cargo only
  // sets the rates.
  const scenario = airline.realId ? TAKEOVERS[airline.realId] : undefined;
  if (scenario && GROUP_CARGO[scenario.group] && state.time >= fromDate(new Date(scenario.groupFrom))) {
    return {
      kind: 'group',
      name: GROUP_CARGO[scenario.group]!,
      ...SALES.group,
    };
  }
  const head = headsOf(state, airline).cargo;
  if (head)
    return {
      kind: 'own',
      name: airline.name,
      commission: SALES.own.commission,
      reach: SALES.own.reachBase + SALES.own.reachPerStar * head.skill,
    };
  let h = 0;
  for (const ch of airline.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return { kind: 'gsa', name: GSA_NAMES[h % GSA_NAMES.length]!, ...SALES.gsa };
}

/** The rate level (share of the market rate) the airline asks on a route. */
export const cargoRateOf = (airline: Airline, routeId: string): number => airline.cargo?.routes?.[routeId] ?? airline.cargo?.rate ?? 1;

export const validRate = (x: number) => Number.isFinite(x) && x >= RATE_RANGE[0] - 1e-9 && x <= RATE_RANGE[1] + 1e-9;

// ─── A route's freight ─────────────────────────────────────────────────────────

const popcount = (x: number) => {
  let n = 0;
  for (let v = x; v; v &= v - 1) n++;
  return n;
};

export interface CargoDir {
  /** The market (tonnes a week at the market rate), the airline's space, what it carries, the rate (USD/kg). */
  market: number;
  capacity: number;
  tonnes: number;
  rateUsd: number;
  rivals: number;
}

/**
 * The freight a route carries in a typical week, per direction (0 = origin → destination): the market, the airline's
 * belly space (seats from the timetable, an average load of passengers), what shippers give it at its rate.
 */
export function cargoOutlook(
  state: GameState,
  world: EngineWorld,
  airline: Airline,
  from: Airport,
  to: Airport,
  flights: readonly PlannedFlight[],
  rateLevel: number,
  cond: Conditions | undefined,
  time = state.time,
): [CargoDir, CargoDir] {
  const km = distanceKm(from, to);
  const channel = cargoChannel(state, airline);
  const levels = cond?.levels ?? { prices: 1, fares: 1, costs: 1 };
  const dirs = [0, 1].map((dir) => {
    const [a, b] = dir === 0 ? [from, to] : [to, from];
    let capacity = 0;
    for (const f of flights) if (f.dir === dir) capacity += popcount(f.days) * bellyTonnes(f.type, f.seats, f.seats * 0.8, km);
    const market0 = cargoWeekly(world, a, b, time, cond);
    const rivals = cargoRivals(state, world, a, b, time).reduce((s, r) => s + r.tonnes, 0);
    const market = market0 * rateLevel ** -RATE_ELASTICITY.market;
    const q = channel.reach * rateLevel ** -RATE_ELASTICITY.share;
    const share = capacity > 0 ? (q * capacity) / (q * capacity + rivals + OTHER_WAYS * market0) : 0;
    const tonnes = Math.min(MAX_LOAD * capacity, share * market);
    return {
      market: market0,
      capacity,
      tonnes,
      rateUsd: cargoRateUsd(world, a, b) * rateLevel * levels.fares,
      rivals,
    };
  });
  return [dirs[0]!, dirs[1]!];
}

export interface CargoResult {
  tonnes: number;
  capacity: number;
  revenue: number;
}

/**
 * Adds a day's freight to a route's result (after the passengers are known): each flight carries its belly space ×
 * the route's load in its direction; revenue, handling, extra fuel and sales costs go into the flight and the week.
 */
export function addCargo(
  state: GameState,
  world: EngineWorld,
  airline: Airline,
  route: Route,
  week: RouteWeek,
  flights: readonly PlannedFlight[],
  cond: Conditions | undefined,
  time: SimTime,
): void {
  if (route.charter) return;
  const from = world.airportById.get(route.originId);
  const to = world.airportById.get(route.destinationId);
  if (!from || !to) return;
  const dirs = cargoOutlook(state, world, airline, from, to, flights, cargoRateOf(airline, route.id), cond, time);
  if (!dirs[0].capacity && !dirs[1].capacity) return;
  const km = distanceKm(from, to);
  const channel = cargoChannel(state, airline);
  const levels = cond?.levels ?? { prices: 1, fares: 1, costs: 1 };
  const fuelUsdPerKg = ((cond?.fuelSpot ?? 2.5) + INTO_PLANE_USD_PER_GAL * levels.prices) / KG_PER_GALLON;
  const total: CargoResult = { tonnes: 0, capacity: 0, revenue: 0 };
  week.timetable.forEach((f, i) => {
    const r = week.byFlight[i];
    if (!r || !r.flights) return;
    const d = dirs[f.dir];
    const load = d.capacity > 0 ? d.tonnes / d.capacity : 0;
    const capacity = bellyTonnes(f.type, f.seats, r.pax / r.flights, km) * r.flights;
    const tonnes = capacity * load;
    const kg = tonnes * 1000;
    const revenue = kg * d.rateUsd;
    const handling = kg * HANDLING_USD_PER_KG * levels.costs;
    const fuel = kg * FUEL_KG_PER_KG_HOUR * (r.blockMin / 60) * fuelUsdPerKg;
    const sales = revenue * channel.commission;
    r.revenue += revenue;
    r.costs.handling += handling;
    r.costs.fuel += fuel;
    r.costs.distribution += sales;
    r.cargo = { tonnes, capacity, revenue };
    week.revenue += revenue;
    week.costs.handling += handling;
    week.costs.fuel += fuel;
    week.costs.distribution += sales;
    total.tonnes += tonnes;
    total.capacity += capacity;
    total.revenue += revenue;
  });
  if (total.capacity > 0) week.cargo = total;
}

/** Sets the airline's rate level (all routes) or one route's (null: back to the airline's level). */
export function setCargoRate(airline: Airline, rate: number, routeId?: string | null): void {
  const c = (airline.cargo ??= {});
  if (!routeId) {
    c.rate = rate;
    return;
  }
  (c.routes ??= {})[routeId] = rate;
}

export function clearCargoRate(airline: Airline, routeId: string): void {
  if (airline.cargo?.routes) delete airline.cargo.routes[routeId];
}

/** Today's typical weekly outlook of a route (for screens and managers). */
export function routeCargo(
  state: GameState,
  world: EngineWorld,
  airline: Airline,
  route: Route,
  flights: readonly PlannedFlight[],
  cond?: Conditions,
  rateLevel = cargoRateOf(airline, route.id),
) {
  const from = world.airportById.get(route.originId);
  const to = world.airportById.get(route.destinationId);
  if (!from || !to || route.charter) return null;
  return cargoOutlook(state, world, airline, from, to, flights, rateLevel, cond);
}

// ─── The head of cargo ─────────────────────────────────────────────────────────

const RATE_STEPS = [0.85, 0.92, 1, 1.08, 1.16] as const;

/** Freight result of a route for a week at a rate level (USD): revenue less sales, handling and extra fuel. */
function cargoProfit(
  state: GameState,
  world: EngineWorld,
  airline: Airline,
  route: Route,
  flights: readonly PlannedFlight[],
  level: number,
  cond: Conditions,
): { profit: number; revenue: number; tonnes: number } | null {
  const dirs = routeCargo(state, world, airline, route, flights, cond, level);
  if (!dirs || !(dirs[0].capacity + dirs[1].capacity)) return null;
  const channel = cargoChannel(state, airline);
  const hours = route.distanceKm / 800 + 0.5;
  const fuelUsdPerKg = (cond.fuelSpot + INTO_PLANE_USD_PER_GAL * cond.levels.prices) / KG_PER_GALLON;
  let profit = 0;
  let revenue = 0;
  let tonnes = 0;
  for (const d of dirs) {
    const kg = d.tonnes * 1000;
    revenue += kg * d.rateUsd;
    profit += kg * (d.rateUsd * (1 - channel.commission) - HANDLING_USD_PER_KG * cond.levels.costs - FUEL_KG_PER_KG_HOUR * hours * fuelUsdPerKg);
    tonnes += d.tonnes;
  }
  return { profit, revenue, tonnes };
}

/**
 * The head of cargo's monthly review (day 24): on the routes with the most belly space (a few more with a better head)
 * they try rate levels from 85 to 116 % of the market rate and propose the ones they expect to earn more (a choice;
 * judged with an error by skill).
 */
export function cargoReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const mg = airline.mgmt!;
  const cond = conditionsOf(state, world);
  const routes = Object.values(state.routes)
    .filter((r) => r.airlineId === airline.id && !r.charter)
    .map((r) => ({ r, plan: planFor(state, world, r, state.time, true) }))
    .filter((x) => x.plan?.flights?.length)
    .sort((x, y) => (mg.reviewed[`cargo|${x.r.id}`] ?? 0) - (mg.reviewed[`cargo|${y.r.id}`] ?? 0) || y.r.distanceKm - x.r.distanceKm)
    .slice(0, 2 + m.skill);
  for (const { r: route, plan } of routes) {
    mg.reviewed[`cargo|${route.id}`] = state.time;
    const now = cargoRateOf(airline, route.id);
    const levels = [...new Set([...RATE_STEPS.map((k) => Math.round(clamp(now * k, RATE_RANGE[0], RATE_RANGE[1]) * 100) / 100)])];
    const outs = levels.map((k) => ({
      k,
      x: cargoProfit(state, world, airline, route, plan!.flights!, k, cond),
    }));
    const base = outs.find((o) => Math.abs(o.k - now) < 0.005)?.x;
    if (!base || base.revenue < 500) continue;
    const sigma = noiseOf(m, m.specialty === 'longHaul' && route.distanceKm > 4000);
    const ideas: ChoiceIdea[] = [];
    for (const [i, o] of outs.entries()) {
      if (!o.x || Math.abs(o.k - now) < 0.005) continue;
      const est = o.x.profit - base.profit + gauss(`cargo|${route.id}|${state.time}|${i}`) * sigma * 0.08 * base.revenue;
      if (est < 0.01 * base.revenue) continue;
      const spread = 1.3 * sigma * 0.08 * base.revenue * Math.SQRT2;
      ideas.push({
        kind: 'cargoRate',
        target: `cargo|${route.id}`,
        params: {
          route: `${world.airportById.get(route.originId)?.iata ?? route.originId}–${world.airportById.get(route.destinationId)?.iata ?? route.destinationId}`,
          from: Math.round(now * 100),
          to: Math.round(o.k * 100),
        },
        command: {
          type: 'SetCargoRate',
          airlineId: airline.id,
          payload: { routeId: route.id, rate: o.k },
        },
        forecastUsd: Math.round(est),
        actualUsd: Math.round(o.x.profit - base.profit),
        memo: {
          low: Math.round(est - spread),
          high: Math.round(est + spread),
          cashNowUsd: 0,
          startAt: state.time,
          facts: {
            rate: `${Math.round(o.k * 100)} %`,
            tonnes: Math.round(o.x.tonnes),
            revenueUsd: Math.round(o.x.revenue - base.revenue),
          },
        },
      });
    }
    proposeChoice(state, world, airline, 'cargo', m, ideas, true);
  }
}
