// How the business model shapes plans (2026-12-09): the aircraft, cabin, destinations and timetable a start-up and the
// heads of department look at (data/modelPlans.ts).
import { rightsAllow } from './trafficRights';
import type { AircraftType } from '../data/aircraft';
import { HOLIDAY_AIRPORTS } from '../data/charter';
import { LONG_HAUL_KM, MODEL_PLANS, THIN_ABROAD_KM, THIN_KM, THIN_MAX_ROUTES, type DestinationKind, type ModelPlan } from '../data/modelPlans';
import type { Airport } from '../data/types';
import { isSecondary, setupOf } from './businessModel';
import { standardCabin, stylesFor, type CabinLayout, type CabinStyle } from './cabins';
import { market } from './economics';
import { distanceKm } from './geo';
import type { Airline, GameState } from './state';
import { closureAt } from './worldEvents';
import type { EngineWorld } from './world';

const DAY = 1440;

export const planOf = (airline: Airline): ModelPlan => MODEL_PLANS[setupOf(airline).model];

/** The cabin style the model fits into an aircraft of this type. */
export function modelCabinStyle(airline: Airline, type: AircraftType): CabinStyle {
  const styles = stylesFor(type);
  const want = planOf(airline).cabin;
  const wish: CabinStyle = want === 'dense' ? 'dense' : want === 'single' ? 'single' : type.category === 'widebody' ? 'twoLong' : type.category === 'narrowbody' ? 'twoShort' : 'single';
  return styles.includes(wish) ? wish : styles[0]!;
}

export const modelCabin = (airline: Airline, type: AircraftType): CabinLayout => standardCabin(type, modelCabinStyle(airline, type));

/**
 * Destinations of the given kinds from a station (not served by the airline yet, flights allowed), `count` of each kind,
 * in the order of the kinds.
 */
/**
 * Travellers a week from a station to each destination, for ranking "the busiest routes": measured where Eurostat or the
 * US DOT count them, otherwise — on routes real airlines fly from the station — the market model's estimate (2026-12-10:
 * outside Europe and the US only routes to Europe were measured, so Delhi's founders ranked Istanbul and Frankfurt first
 * and never looked at Mumbai or Bangalore). Destinations nobody flies to from the station get 0.
 */
export function routePax(world: EngineWorld, station: Airport): (d: Airport) => number {
  const real = world.realAirlines;
  if (!real) return () => 0;
  const flown = new Set(real.routesAt(station.id).map((r) => (r.a === station.id ? r.b : r.a)));
  const cache = new Map<string, number>();
  return (d: Airport) => {
    let v = cache.get(d.id);
    if (v === undefined) {
      v = real.observedWeeklyPax(station.id, d.id) ?? real.travellers?.(station.id, d.id)?.weekly ?? (flown.has(d.id) ? market(world, station, d).weeklyPax : 0);
      cache.set(d.id, v);
    }
    return v;
  };
}

/** `maxKm`: only destinations the planned aircraft can reach (2026-12-11: a narrow-body plan from Johannesburg looked only
 * at Hong Kong, Tokyo and New York — the world's richest cities — and found nothing it could fly). */
export function modelDestinations(state: GameState, world: EngineWorld, airline: Airline, station: Airport, kinds: readonly DestinationKind[], count: number, maxKm = Infinity): Airport[] {
  const served = new Set(Object.values(state.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight && r.originId === station.id).map((r) => r.destinationId));
  const ok = (d: Airport) => closureAt(state, d, state.time, station).share < 0.5 && closureAt(state, station, state.time, d).share < 0.5;
  const real = world.realAirlines;
  const pax = routePax(world, station);
  const routesAt = (d: Airport) => real?.routesAt(d.id).length ?? 0;
  // Traffic rights only for the airports a list would pick (2026-12-20: checking all ~4,000 first was most of the time).
  const rights = new Map<string, boolean>();
  const allowed = (d: Airport) => rights.get(d.id) ?? rights.set(d.id, rightsAllow(state, world, airline, station, d, true)).get(d.id)!;
  const base = [...world.airportById.values()].filter((d) => d.id !== station.id && !served.has(d.id) && distanceKm(station, d) <= maxKm);
  const near = (d: Airport, lo: number, hi = Infinity) => {
    const km = distanceKm(station, d);
    return km >= lo && km <= hi;
  };
  const big = base.filter((d) => (d.size === 'large' || d.size === 'medium') && near(d, 300));
  // The season when the aircraft fly (IATA summer: April–October).
  const month = new Date(Date.UTC(1950, 0, 1) + (state.time + 120 * DAY) * 60_000).getUTCMonth();
  const season = month >= 3 && month <= 9 ? 'summer' : 'winter';
  // Both seasons' holiday airports (2026-12-10): planners fly them summer-only or winter-only where that pays; the
  // coming season's come first.
  const holidays = new Set([...HOLIDAY_AIRPORTS[season], ...HOLIDAY_AIRPORTS[season === 'summer' ? 'winter' : 'summer']]);
  const byPaxThenPop = (x: Airport, y: Airport) => pax(y) - pax(x) || y.marketPop - x.marketPop;
  const lists: Record<DestinationKind, () => Airport[]> = {
    big: () => [...big].sort((x, y) => y.marketPop - x.marketPop),
    business: () => {
      const sun = new Set([...HOLIDAY_AIRPORTS.summer, ...HOLIDAY_AIRPORTS.winter]);
      const wealth = (d: Airport) => d.marketPop * Math.min(80_000, world.countries[d.country]?.gdpPerCapitaUsd ?? 5_000);
      return big.filter((d) => !sun.has(d.id) && d.marketPop >= 1_000_000).sort((x, y) => wealth(y) - wealth(x));
    },
    busy: () => big.filter((d) => pax(d) > 0).sort(byPaxThenPop),
    holiday: () => {
      const now = new Set(HOLIDAY_AIRPORTS[season]);
      return big.filter((d) => holidays.has(d.id)).sort((x, y) => Number(now.has(y.id)) - Number(now.has(x.id)) || byPaxThenPop(x, y));
    },
    secondary: () => big.filter((d) => isSecondary(world, d)).sort(byPaxThenPop),
    // Regional airlines fly mostly at home and to the neighbours: own country first.
    thin: () => {
      const score = (d: Airport) => d.marketPop * (d.country === station.country ? 4 : 1) * (pax(d) > 0 ? 2 : 1);
      return base
        .filter((d) => d.size !== 'large' && routesAt(d) > 0 && routesAt(d) < THIN_MAX_ROUTES && near(d, THIN_KM[0], d.country === station.country ? THIN_KM[1] : THIN_ABROAD_KM))
        .sort((x, y) => score(y) - score(x));
    },
    long: () => big.filter((d) => near(d, LONG_HAUL_KM)).sort(byPaxThenPop),
    unflown: () => {
      if (!real?.travellersFrom) return [];
      const ids = new Map(big.map((d) => [d.id, d]));
      const out: Airport[] = [];
      for (const [to, t] of real.travellersFrom(station.id)) {
        const d = ids.get(to);
        if (d && t.nonstop <= 0.3 && !real.on(station.id, to).length && allowed(d)) out.push(d);
        if (out.length >= count * 3) break;
      }
      return out;
    },
  };
  const out = new Set<Airport>();
  for (const kind of kinds) {
    let n = 0;
    for (const d of lists[kind]()) {
      if (n >= count) break;
      if (!allowed(d) || !ok(d)) continue;
      out.add(d);
      n++;
    }
  }
  return [...out];
}
