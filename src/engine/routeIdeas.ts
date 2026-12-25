// Destinations worth a look for one aircraft (2026-12-25): what the route planner suggests before the player has picked one.
// The same market model as the heads of department use, without their judgement errors, but only for the busiest routes.
import { getAircraftType } from '../data/aircraft';
import type { Airport } from '../data/types';
import { competitorsOn } from './economics';
import { distanceKm } from './geo';
import { comingDestinations } from './managers';
import { destinationContext, freeHours, planDestination } from './managers';
import { routePax } from './modelPlans';
import type { Aircraft, Airline, GameState, Manager } from './state';
import { rightsAllow } from './trafficRights';
import type { EngineWorld } from './world';
import { closureAt } from './worldEvents';

export interface RouteIdea {
  airport: Airport;
  km: number;
  /** Travellers a week each way (all airlines). */
  travellers: number;
  /** Rivals' non-stop round trips a week. */
  rivals: number;
  /** Best plan found: result a week over the period it flies, after fuel, fees and crews (USD); null without free hours. */
  plan: { frequency: number; fare: number; season?: 'summer' | 'winter'; resultUsd: number } | null;
}

/** Busiest routes looked at (each costs a few market forecasts). */
const LOOK_AT = 18;

export function routeIdeas(state: GameState, world: EngineWorld, airline: Airline, aircraft: Aircraft, originId: string, count = 6): RouteIdea[] {
  const origin = world.airportById.get(originId);
  if (!origin) return [];
  const type = getAircraftType(aircraft.typeId);
  const served = new Set(Object.values(state.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight && r.originId === originId).map((r) => r.destinationId));
  for (const id of comingDestinations(state, airline.id, originId)) served.add(id);
  const pax = routePax(world, origin);
  const near = [...world.airportById.values()]
    .filter((d) => d.id !== originId && !served.has(d.id) && (d.size === 'large' || d.size === 'medium') && d.longestRunwayM >= type.takeoffM)
    .map((d) => ({ d, km: distanceKm(origin, d) }))
    .filter((x) => x.km >= 250 && x.km <= type.rangeKm * 0.9)
    .map((x) => ({ ...x, pax: pax(x.d) }))
    .sort((x, y) => y.pax - x.pax || y.d.marketPop - x.d.marketPop)
    .slice(0, LOOK_AT * 2)
    .filter((x) => closureAt(state, x.d, state.time, origin).share < 0.5 && rightsAllow(state, world, airline, origin, x.d))
    .slice(0, LOOK_AT);
  const free = freeHours(state, aircraft);
  // Nobody's judgement: the plain forecast.
  const ctx = { ...destinationContext(state, world, airline, { skill: 5 } as Manager, aircraft, free), sigma: 0 };
  const ideas = near
    .map(({ d, km, pax: travellers }) => {
      const best = planDestination(state, world, airline, ctx, d, km).best;
      const rivals = (competitorsOn(world, origin, d, undefined, state.ai) ?? []).reduce((n, c) => n + c.weekly, 0);
      return {
        airport: d,
        km,
        travellers: Math.round(travellers),
        rivals: Math.round(rivals),
        plan: best ? { frequency: best.freq, fare: best.fare, ...(best.season ? { season: best.season } : {}), resultUsd: Math.round(best.w.result) } : null,
      };
    })
    .sort((x, y) => (y.plan?.resultUsd ?? -Infinity) - (x.plan?.resultUsd ?? -Infinity) || y.travellers - x.travellers);
  // Those that would earn something; where none would, the three closest to it.
  const earning = ideas.filter((x) => !x.plan || x.plan.resultUsd > 0);
  return (earning.length ? earning : ideas.slice(0, 3)).slice(0, count);
}
