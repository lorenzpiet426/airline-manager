// Filters of the routes list (2026-12-23), by last week's figures.
import { outOfSeason } from '../../engine/seasons';
import type { GameState, Route, RouteStats } from '../../engine/state';

export const ROUTE_FILTERS = ['all', 'losing', 'full', 'empty', 'new', 'resting', 'pinned'] as const;
export type RouteFilter = (typeof ROUTE_FILTERS)[number];

export const routeResult = (s: RouteStats | undefined): number | null => (s ? s.revenue - s.directCosts : null);
export const routeLoad = (s: RouteStats | undefined): number | null => (s && s.seats > 0 ? s.pax / s.seats : null);

export function passesRoute(game: GameState, r: Route, s: RouteStats | undefined, filter: RouteFilter): boolean {
  const lf = routeLoad(s);
  switch (filter) {
    case 'all':
      return true;
    case 'losing':
      return (routeResult(s) ?? 0) < 0;
    case 'full':
      return lf !== null && lf >= 0.85;
    case 'empty':
      return lf !== null && lf < 0.6;
    case 'new':
      return lf === null && !outOfSeason(r, game.time);
    case 'pinned':
      return !!game.pins?.includes(`route:${r.id}`);
    case 'resting':
      return outOfSeason(r, game.time);
  }
}
