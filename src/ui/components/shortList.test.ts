// Short lists (2026-12-23): the search, and the filters behind the chips and the to-do list's links.
import { describe, expect, it } from 'vitest';
import type { Aircraft, GameState, Route, RouteStats } from '../../engine/state';
import { passesFleet } from '../fleet/fleetFilters';
import { passesRoute } from '../network/routeFilters';
import { matches } from './ShortList';

const DAY = 1440;

describe('short lists', () => {
  it('search ignores accents and capitals, needs every word, and takes "VIE-LHR"', () => {
    expect(matches('malaga', 'VIE AGP Vienna Málaga OS 385')).toBe(true);
    expect(matches('vie-agp', 'VIE AGP Vienna Málaga OS 385')).toBe(true);
    expect(matches('os385', 'VIE AGP OS OS385 385')).toBe(true);
    expect(matches('vie lhr', 'VIE AGP Vienna Málaga')).toBe(false);
  });

  it('route filters follow last week', () => {
    const game = { time: 0 } as GameState;
    const r = {} as Route;
    const s = (pax: number, revenue: number) => ({ pax, seats: 100, revenue, directCosts: 100 }) as RouteStats;
    expect(passesRoute(game, r, s(90, 50), 'losing')).toBe(true);
    expect(passesRoute(game, r, s(90, 150), 'losing')).toBe(false);
    expect(passesRoute(game, r, s(90, 150), 'full')).toBe(true);
    expect(passesRoute(game, r, s(50, 150), 'empty')).toBe(true);
    expect(passesRoute(game, r, undefined, 'new')).toBe(true);
    expect(passesRoute(game, r, undefined, 'losing')).toBe(false);
  });

  it('aircraft filters: idle, on the way, lease ending within 90 days', () => {
    const game = { time: 1000 * DAY, flights: {}, routes: {} } as unknown as GameState;
    const a = { id: 'A1', status: 'active', lease: { endAt: 1050 * DAY } } as unknown as Aircraft;
    expect(passesFleet(game, a, 'idle')).toBe(true);
    expect(passesFleet(game, { ...a, spare: true }, 'idle')).toBe(false);
    expect(passesFleet(game, a, 'lease')).toBe(true);
    expect(passesFleet(game, { ...a, lease: { ...a.lease!, endAt: 1100 * DAY } }, 'lease')).toBe(false);
    expect(passesFleet(game, { ...a, status: 'delivering' }, 'coming')).toBe(true);
  });
});
