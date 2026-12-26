// What a change to a product would earn (2026-12-26): each option is tried on a copy of the airline on the product's
// busiest routes (passengers' choice, costs, income, and what the better or worse rating does to the brand), scaled up to
// all its passengers — the same sums the head of product uses, without a head's errors.
import { CATERING, DINING, type Caterer } from '../data/dining';
import type { CabinLook } from '../data/cabinLook';
import { lookCostUsd, lookFeesPerDayUsd, lookFleet, lookFor } from './cabinLook';
import { contractPrice, usesChef } from './catering';
import { productKind } from './onboard';
import { planProgramme, supplierOf, suppliersIn, type ProgrammeDraft } from './cabinProgramme';
import { totalSeats } from './cabins';
import { onboardFeesPerDayUsd } from './onboard';
import { yearOf } from './time';
import { bandOf } from '../data/onboard';
import { routesScore } from './product';
import { productsOf, setProductPart, type Part } from './products';
import type { GameState } from './state';
import type { EngineWorld } from './world';

const ROUTES = 8;

/** Change of the weekly result (USD) per option against today. */
export function productEffects(state: GameState, world: EngineWorld, airlineId: string, productId: string, part: Part, values: readonly string[]): Record<string, number> {
  const airline = state.airlines[airlineId];
  const view = airline && productsOf(state, airline).find((v) => v.id === productId);
  const last = state.finance[airlineId]?.history.at(-1);
  if (!airline || !view?.routes.length || !last) return {};
  const pax = (id: string) => last.routes[id]?.classes?.[view.cls]?.pax ?? 0;
  // A meal only concerns the flights of its length.
  const routes = part.part === 'meal' || part.part === 'drinks' ? view.routes.filter((r) => bandOf(r.distanceKm) === part.band) : view.routes;
  const busiest = [...routes].sort((a, b) => pax(b.id) - pax(a.id)).slice(0, ROUTES);
  const some = busiest.reduce((n, r) => n + pax(r.id), 0);
  if (!some) return {};
  const scale = routes.reduce((n, r) => n + pax(r.id), 0) / some;
  const ids = busiest.map((r) => r.id);
  const copy = (): GameState => ({
    ...state,
    airlines: { ...state.airlines, [airlineId]: { ...airline, service: structuredClone(airline.service), productBook: structuredClone(airline.productBook) } },
  });
  const base = routesScore(copy(), world, ids).usd;
  const out: Record<string, number> = {};
  for (const value of values) {
    const trial = copy();
    if (setProductPart(trial, airlineId, { productId, part, value })) continue;
    // A star chef's name costs a yearly fee, whoever flies.
    const chef = (Number(usesChef(trial.airlines[airlineId]!)) - Number(usesChef(airline))) * DINING.chefFeeUsd / 52;
    out[value] = Math.round((routesScore(trial, world, ids).usd - base) * scale - chef);
  }
  return out;
}

/** What a cabin programme would change in the weekly result once the whole fleet has it (USD; its cost not counted). */
export function programmeEffect(state: GameState, world: EngineWorld, airlineId: string, draft: ProgrammeDraft): number | null {
  const airline = state.airlines[airlineId];
  const plan = airline && planProgramme(state, airline, draft);
  if (!airline || !plan || 'error' in plan) return null;
  const ids = new Set(plan.aircraft.map((a) => a.id));
  const last = state.finance[airlineId]?.history.at(-1);
  const routes = [...new Set(Object.values(state.flights).filter((p) => ids.has(p.aircraftId)).map((p) => p.routeId))].filter((id) => state.routes[id] && !state.routes[id]!.charter);
  const pax = (id: string) => last?.routes[id]?.pax ?? 0;
  const busiest = routes.sort((a, b) => pax(b) - pax(a)).slice(0, 12);
  const some = busiest.reduce((n, id) => n + pax(id), 0);
  if (!some) return null;
  const scale = routes.reduce((n, id) => n + pax(id), 0) / some;
  const year = yearOf(state.time);
  const aircraft = { ...state.aircraft };
  const cabin = draft.kind === 'seats' ? draft.cabin! : null;
  const tech = supplierOf(draft.supplier)?.tech ?? suppliersIn(year).at(-1)?.tech;
  const wifi = draft.wifi ?? 'none';
  for (const id of ids) {
    const a = aircraft[id]!;
    aircraft[id] = cabin ? { ...a, cabin, seats: totalSeats(cabin), cabinYear: year } : { ...a, onboard: { wifi, ...(wifi !== 'none' && tech ? { tech } : {}), ife: draft.ife ?? 'none' } };
  }
  const trial: GameState = { ...state, aircraft };
  const fees = plan.aircraft.reduce((n, a) => n + onboardFeesPerDayUsd(trial, airline, aircraft[a.id]!) - onboardFeesPerDayUsd(state, airline, a), 0) * 7;
  return Math.round((routesScore(trial, world, busiest).usd - routesScore(state, world, busiest).usd) * scale - fees);
}

/** The airline's busiest passenger routes, and how much more all of them carry. */
function sample(state: GameState, airlineId: string, n: number): { ids: string[]; scale: number } | null {
  const last = state.finance[airlineId]?.history.at(-1);
  if (!last) return null;
  const all = Object.values(state.routes).filter((r) => r.airlineId === airlineId && !r.charter && !r.freight && last.routes[r.id]);
  const pax = (id: string) => last.routes[id]?.pax ?? 0;
  const ids = all.map((r) => r.id).sort((a, b) => pax(b) - pax(a)).slice(0, n);
  const some = ids.reduce((k, id) => k + pax(id), 0);
  return some ? { ids, scale: all.reduce((k, r) => k + pax(r.id), 0) / some } : null;
}

/** The weekly result with each caterer in the kitchen against today (USD), without the cost of the change. */
export function catererEffects(state: GameState, world: EngineWorld, airlineId: string, caterers: readonly Caterer[], years: number): Record<string, number> {
  const airline = state.airlines[airlineId];
  const s = sample(state, airlineId, 12);
  if (!airline || !s) return {};
  const base = routesScore(state, world, s.ids).usd;
  const out: Record<string, number> = {};
  for (const c of caterers) {
    const catering = { id: c.id, since: state.time, until: state.time + years * 365 * 1440, price: contractPrice(c, years), settled: true };
    const trial: GameState = { ...state, airlines: { ...state.airlines, [airlineId]: { ...airline, catering } } };
    out[c.id] = Math.round((routesScore(trial, world, s.ids).usd - base) * s.scale);
  }
  return out;
}
export const CATERER_YEARS = CATERING.years;

export interface LookEffect {
  /** Weekly result once every aircraft has it (USD), without the fitting; and what fitting the fleet costs. */
  weekUsd: number;
  costUsd: number;
}
export function lookEffect(state: GameState, world: EngineWorld, airlineId: string, look: CabinLook): LookEffect | null {
  const airline = state.airlines[airlineId];
  if (!airline) return null;
  const y = yearOf(state.time);
  const kind = productKind(airline);
  const fleet = lookFleet(state, airline);
  const costUsd = fleet.reduce((n, a) => n + lookCostUsd(a, look, kind, y), 0);
  const s = sample(state, airlineId, 12);
  if (!s) return { weekUsd: 0, costUsd };
  const aircraft = { ...state.aircraft };
  for (const a of fleet) aircraft[a.id] = { ...a, look: lookFor(a, look, kind, y) };
  const trial: GameState = { ...state, aircraft };
  const fees = fleet.reduce((n, a) => n + lookFeesPerDayUsd(trial, airline, aircraft[a.id]!) - lookFeesPerDayUsd(state, airline, a), 0) * 7;
  return { weekUsd: Math.round((routesScore(trial, world, s.ids).usd - routesScore(state, world, s.ids).usd) * s.scale - fees), costUsd };
}
