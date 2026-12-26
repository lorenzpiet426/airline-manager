// What a change to a product would earn (2026-12-26): each option is tried on a copy of the airline on the product's
// busiest routes (passengers' choice, costs, income, and what the better or worse rating does to the brand), scaled up to
// all its passengers — the same sums the head of product uses, without a head's errors.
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
  const routes = part.part === 'meal' ? view.routes.filter((r) => bandOf(r.distanceKm) === part.band) : view.routes;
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
    out[value] = Math.round((routesScore(trial, world, ids).usd - base) * scale);
  }
  return out;
}
