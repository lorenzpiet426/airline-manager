// Rivals cut flights in a slump and bring them back (2026-12-25).
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import { getAircraftType } from '../data/aircraft';
import type { Airport, Country } from '../data/types';
import { advance } from './advance';
import { economyCabin } from './cabins';
import { applyCommand } from './commands';
import { routeWeek } from './economics';
import { createGame } from './game';
import { planFor } from './operations';
import { MINUTES_PER_DAY, toDate } from './time';
import { buildEngineWorld } from './world';
import { capacityFor, conditionsOf, flightsNow, REAL_DATA_END, rivalFlightsShare } from './worldEvents';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);
const DAY = MINUTES_PER_DAY;
const WEEK = 7 * DAY;
const vie = world.airportById.get('LOWW')!;
const cdg = world.airportById.get('LFPG')!;

function game() {
  const state = createGame({ seed: 9, startYear: 2026, startTime: REAL_DATA_END, timeMode: 'realtime', realism: 'realistic', scheduling: 'simple' });
  const r = applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Danube Air', iata: 'D7', icao: 'DNB', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } });
  const airlineId = (r as { id: string }).id;
  state.aircraft.W1 = {
    id: 'W1', typeId: 'A20N', airlineId, registration: 'OE-LWA', builtYear: 2020, seats: 180, cabin: economyCabin(getAircraftType('A20N'), 180),
    status: 'active', deliveryAt: state.time, locationId: 'LOWW', paint: 0,
    lease: { lessor: 'AerCap', monthlyRent: { amount: 300_000, currency: 'USD' }, deposit: { amount: 600_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 3000 * DAY },
  };
  expect(applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: 'LFPG', aircraftId: 'W1', frequency: 14, fareFactor: 1 } }).ok).toBe(true);
  return { state, airlineId };
}

describe('rivals in a slump', () => {
  it('cut as deep as airlines really did', () => {
    // 2020: travellers −65.9 %, seats −56.5 %.
    expect(Math.abs(capacityFor(0.341, 'legacy') - 0.435)).toBeLessThan(0.01);
    // A mild recession: seats nearly follow, low-cost airlines cut about half as much; in a collapse all do the same.
    expect(capacityFor(0.9, 'legacy')).toBeCloseTo(0.91, 2);
    expect(capacityFor(0.9, 'lowcost')).toBeCloseTo(0.955, 2);
    expect(capacityFor(0.4, 'lowcost')).toBe(capacityFor(0.4, 'legacy'));
    expect(capacityFor(1, 'legacy')).toBe(1);
  });

  it('follow the travellers with a delay, down and up again', () => {
    const { state, airlineId } = game();
    const start = state.time;
    state.world!.events = [{ id: 'R', kind: 'recession', start, end: start + 60 * WEEK, depth: 0.15, continents: ['EU'], profile: [[start, 1], [start + 60 * WEEK, 1]] }];
    const at = (weeks: number, model = 'legacy') => conditionsOf(state, world, start + weeks * WEEK).capacity(vie, cdg, model);
    expect(at(0)).toBe(1);
    expect(at(2)).toBe(1);
    expect(at(8)).toBeLessThan(1);
    expect(at(20)).toBeLessThan(at(8));
    expect(at(20, 'lowcost')).toBeGreaterThan(at(20));
    // The recession is over: still fewer flights for a while, then normal again.
    expect(at(62)).toBe(at(20));
    expect(at(80)).toBe(1);
    // What the screens show, and the share on the airline's own routes.
    const c = conditionsOf(state, world, start + 20 * WEEK);
    expect(flightsNow(c, vie, cdg, { weekly: 40, model: 'legacy' })).toMatchObject({ normally: 40 });
    expect(rivalFlightsShare(state, world, airlineId, start + 20 * WEEK)).toBe(at(20));
  });

  it('a pandemic: within weeks; fewer rival flights fill the own ones better; the player hears of it', () => {
    const { state, airlineId } = game();
    const start = state.time;
    state.world!.events = [{ id: 'P', kind: 'pandemicSevere', start, end: start + 60 * WEEK, depth: 0.6, profile: [[start, 1], [start + 60 * WEEK, 1]] }];
    const later = start + 7 * WEEK;
    const c = conditionsOf(state, world, later);
    expect(c.capacity(vie, cdg, 'lowcost')).toBeLessThan(0.55);
    const route = Object.values(state.routes)[0]!;
    const plan = planFor(state, world, route, later, true)!;
    const load = (capacity: typeof c.capacity) => routeWeek(world, vie, cdg, plan, toDate(later), { conditions: { ...c, capacity } }).loadFactor;
    expect(load(c.capacity)).toBeGreaterThan(load(() => 1) * 1.1);
    advance(state, world, start + 8 * WEEK);
    expect(state.messages.some((m) => m.kind === 'rivalsCut' && m.airlineId === airlineId)).toBe(true);
  });
});
