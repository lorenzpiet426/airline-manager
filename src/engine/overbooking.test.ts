// No-shows and overbooking (2026-12-12): who turns up, upgrades, volunteers, denied boarding, the settings and the
// revenue manager's review.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import type { Airport, Country } from '../data/types';
import { NO_SHOW, OVERBOOK_SHARE } from '../data/fares';
import { boardFlight, noShowRate, overbookLevel, sellable } from './bookings';
import { applyCommand } from './commands';
import { newPeriod } from './finance';
import { createGame } from './game';
import { addCandidate, ensureMgmt, hireManager, overbookReview } from './managers';
import type { BookingRecord, GameState, Route } from './state';
import { simTime } from './time';
import { buildEngineWorld } from './world';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);

function setup() {
  const state = createGame({ seed: 4, startYear: 2026, startTime: simTime(2027, 5, 3), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
  const id = (applyCommand(state, world, {
    type: 'FoundAirline',
    payload: { name: 'Gate Air', iata: 'G4', icao: 'GTE', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 75_000_000, controller: 'human' },
  }) as { id: string }).id;
  const route: Route = { id: 'R1', airlineId: id, originId: 'LOWW', destinationId: 'LFPG', distanceKm: 1034, aircraftId: '', frequency: 0, fareFactor: 1, openedAt: state.time } as unknown as Route;
  state.routes.R1 = route;
  return { state, id, route };
}
const record = (state: GameState, id: string, sold: BookingRecord['sold'], cap = [0, 20, 0, 150]): BookingRecord => ({
  airlineId: id, routeId: 'R1', key: 'P1:0', dep: state.time + 1440, cap, sold, transfer: {}, value: { J: 20 * 1.6, Y: 160 }, curve: {}, last: 0,
});

describe('no-shows and overbooking', () => {
  it('flexible tickets no-show more than fixed ones, connecting passengers more, long-haul less', () => {
    expect(noShowRate(true, false)).toBe(NO_SHOW.flexible);
    expect(noShowRate(false, false)).toBe(NO_SHOW.fixed);
    expect(noShowRate(false, false, 1)).toBeGreaterThan(noShowRate(false, false));
    expect(noShowRate(true, true)).toBeLessThan(noShowRate(true, false));
  });

  it('a cabin sells its seats plus a share of the expected no-shows, by the airline’s or the route’s setting', () => {
    const { state, id, route } = setup();
    const airline = state.airlines[id]!;
    const rec = record(state, id, { Y: { basic: 100, flex: 20 } });
    expect(overbookLevel(airline, route, 'Y')).toBe('normal');
    const normal = sellable(rec, route, airline, 'Y');
    expect(normal).toBeGreaterThan(150);
    expect(normal).toBeLessThan(160);
    expect(applyCommand(state, world, { type: 'SetOverbooking', airlineId: id, payload: { cls: 'Y', level: 'off' } }).ok).toBe(true);
    expect(sellable(rec, route, airline, 'Y')).toBe(150);
    expect(applyCommand(state, world, { type: 'SetOverbooking', airlineId: id, payload: { routeId: 'R1', cls: 'Y', level: 'aggressive' } }).ok).toBe(true);
    expect(overbookLevel(airline, route, 'Y')).toBe('aggressive');
    expect(sellable(rec, route, airline, 'Y')).toBeGreaterThan(normal);
    expect(applyCommand(state, world, { type: 'SetOverbooking', airlineId: id, payload: { routeId: 'R1', cls: 'Y', level: null } }).ok).toBe(true);
    expect(route.overbook).toBeUndefined();
    expect(OVERBOOK_SHARE.off).toBe(0);
  });

  it('at the gate: no-shows, then upgrades into free business seats, volunteers, and only then denied boarding', () => {
    const { state, id, route } = setup();
    let seen = { up: 0, vol: 0, den: 0, ns: 0, refund: 0, cost: 0 };
    // 165 economy passengers booked for 150 seats, business half empty: on most days upgrades are enough.
    for (let d = 0; d < 200; d++) {
      const b = boardFlight(state, record(state, id, { Y: { basic: 145, flex: 20 }, J: { flex: 10 } }), route, `day${d}`);
      const carried = (b.carried.Y ?? 0) + (b.carried.J ?? 0);
      expect(b.carried.Y ?? 0).toBeLessThanOrEqual(150 + 1e-9);
      expect(b.carried.J ?? 0).toBeLessThanOrEqual(20 + 1e-9);
      expect(carried + b.noShows + b.volunteers + b.denied).toBeCloseTo(175, 6);
      seen = { up: seen.up + b.upgrades, vol: seen.vol + b.volunteers, den: seen.den + b.denied, ns: seen.ns + b.noShows, refund: seen.refund + (b.refund.Y ?? 0), cost: seen.cost + b.costEur };
    }
    expect(seen.ns / 200).toBeGreaterThan(5);
    expect(seen.up).toBeGreaterThan(0);
    expect(seen.refund).toBeGreaterThan(0);
    // Business full too: the overflow goes to volunteers first, a few are denied, and both cost money.
    let vol = 0;
    let den = 0;
    let cost = 0;
    for (let d = 0; d < 200; d++) {
      const b = boardFlight(state, record(state, id, { Y: { basic: 165, flex: 5 }, J: { flex: 22 } }), route, `full${d}`);
      vol += b.volunteers;
      den += b.denied;
      cost += b.costEur;
    }
    expect(vol).toBeGreaterThan(4 * den);
    expect(den).toBeGreaterThan(0);
    expect(cost).toBeGreaterThan(vol * 150);
  });

  it('the head of revenue lowers overbooking where too many were turned away and raises it on full flights with empty no-show seats', () => {
    const { state, id } = setup();
    const airline = state.airlines[id]!;
    ensureMgmt(state, world);
    const c = airline.mgmt!.candidates.find((x) => x.dept === 'revenue') ?? addCandidate(state, world, airline, 'revenue');
    c.skill = 5;
    expect(hireManager(state, world, id, c.id)).toBeNull();
    const head = airline.mgmt!.heads.revenue!;
    // Every change waits for the OK here, so the proposals can be checked (within limits, overbooking is the department's own).
    airline.mgmt!.delegation.revenue = 'approve';
    state.routes.R2 = { ...state.routes.R1!, id: 'R2', destinationId: 'EGLL' } as Route;
    const fin = state.finance[id]!;
    fin.history = [0, 1, 2, 3].map((i) => {
      const w = newPeriod(state.time - (4 - i) * 7 * 1440);
      w.routes.R1 = { flights: 14, seats: 2_100, pax: 2_000, revenue: 300_000, directCosts: 200_000, noShows: 100, denied: 6 };
      w.routes.R2 = { flights: 14, seats: 2_100, pax: 1_950, revenue: 300_000, directCosts: 200_000, noShows: 110, denied: 0 };
      return w;
    });
    overbookReview(state, world, airline, head);
    const props = airline.mgmt!.proposals.filter((p) => p.kind === 'overbook');
    const r1 = props.find((p) => p.target === 'overbook|R1');
    const r2 = props.find((p) => p.target === 'overbook|R2');
    expect(r1?.command).toMatchObject({ type: 'SetOverbooking', payload: { routeId: 'R1', level: 'cautious' } });
    expect(r2?.command).toMatchObject({ type: 'SetOverbooking', payload: { routeId: 'R2', level: 'aggressive' } });
  });
});
