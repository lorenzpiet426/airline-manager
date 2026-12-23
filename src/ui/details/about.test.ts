// The pages of one route and one aircraft (2026-12-23): flights added up, seats sold ahead, whose proposals show there.
import { describe, expect, it } from 'vitest';
import type { GameState, OpsFlight, Proposal } from '../../engine/state';
import { bookedAhead, concerns, sumFlights } from './about';
import { rememberOrder, stepsOf } from './listOrder';

const DAY = 24 * 60;
const flight = (x: object) => ({ status: 'ok', arrDelay: 0, ...x }) as unknown as OpsFlight;
const proposal = (x: object) => x as unknown as Proposal;

describe('route and aircraft pages', () => {
  it('adds up the settled flights; the running day has no numbers yet', () => {
    const econ = { seats: 100, pax: 80, revenue: 9000, costs: { fuel: 3000 } };
    const s = sumFlights([flight({ econ }), flight({ econ, arrDelay: 90, disruption: 500 }), flight({})]);
    expect(s).toMatchObject({ flown: 2, onTime: 1, cancelled: 0, seats: 200, pax: 160, revenue: 18000, result: 11500 });
    expect(s.costs).toEqual({ fuel: 6000, disruption: 500 });
  });

  it('seats sold ahead week by week, only this route and only future flights', () => {
    const b = (routeId: string, day: number, n: number) => ({ routeId, dep: 1000 + day * DAY, cap: [0, 0, 0, 100], sold: { Y: { saver: n } } });
    const game = { time: 1000, bookings: { a: b('R1', 1, 60), b: b('R1', 8, 20), c: b('R2', 1, 99), d: b('R1', -1, 99) } } as unknown as GameState;
    expect(bookedAhead(game, 'R1').map((w) => [w.sold, w.seats])).toEqual([[60, 100], [20, 100]]);
  });

  it('shows proposals about it, not plans for the whole fleet or a similar number', () => {
    const fares = proposal({ command: { type: 'SetFares', payload: { routeId: 'R23' } } });
    expect([concerns(fares, 'R23'), concerns(fares, 'R2')]).toEqual([true, false]);
    const wifi = proposal({ command: { type: 'ApplyPlan', payload: ['AC1', 'AC2', 'AC3', 'AC4', 'AC5'].map((aircraftId) => ({ aircraftId })) } });
    expect(concerns(wifi, 'AC1')).toBe(false);
  });

  it('steps through the list as it was shown', () => {
    rememberOrder('network', ['R3', 'R1', 'R2']);
    expect(stepsOf('network', 'R1')).toEqual({ prev: 'R3', next: 'R2', at: 1, count: 3 });
    expect(stepsOf('network', 'R9').count).toBe(0);
  });
});
