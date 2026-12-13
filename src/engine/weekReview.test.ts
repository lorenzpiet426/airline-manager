// Week in review (2026-12-13): the causes add up to the change of the result; routes, decisions and rivals of the week.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import { getAircraftType } from '../data/aircraft';
import type { Airport, Country } from '../data/types';
import { advance } from './advance';
import { economyCabin } from './cabins';
import { applyCommand } from './commands';
import { createGame } from './game';
import { buildRealAirlines } from './realAirlines';
import { pnlCosts } from './state';
import { simTime } from './time';
import { weekReview } from './weekReview';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const DAY = 24 * 60;

describe('week in review', () => {
  it('splits the change of the result into causes that add up, and lists the week’s routes and messages', () => {
    const state = createGame({ seed: 4, startYear: 2026, startTime: simTime(2026, 4, 6), timeMode: 'weekly', realism: 'realistic', scheduling: 'simple' });
    const airlineId = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Review Air', iata: 'R7', icao: 'RVW', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } }) as { id: string }).id;
    delete state.airlines[airlineId]!.crew;
    const t = getAircraftType('A20N');
    state.aircraft.T1 = {
      id: 'T1', typeId: 'A20N', airlineId, registration: 'OE-LR1', builtYear: 2020, seats: 186, cabin: economyCabin(t, 186), status: 'active', deliveryAt: state.time, locationId: 'LOWW',
      lease: { lessor: 'AerCap', monthlyRent: { amount: 380_000, currency: 'USD' }, deposit: { amount: 760_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 3 * 365 * DAY },
    };
    expect(weekReview(state, airlineId)).toBeNull();
    expect(applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: 'LEPA', aircraftId: 'T1', frequency: 7, fareFactor: 1 } }).ok).toBe(true);
    expect(applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: 'LIRF', aircraftId: 'T1', frequency: 7, fareFactor: 0.7 } }).ok).toBe(true);
    advance(state, world, state.time + 22 * DAY);
    const r = weekReview(state, airlineId)!;
    expect(r.previous).not.toBeNull();
    const history = state.finance[airlineId]!.history;
    const w = history.at(-1)!;
    expect(r.result).toBeCloseTo(w.lines.revenue - pnlCosts(w.lines), 6);
    // Every cause together = the change of the result against the week before.
    const change = r.result - r.previous!.result;
    expect(r.causes.reduce((n, c) => n + c.amount, 0)).toBeCloseTo(change, 3);
    expect(r.causes.some((c) => c.kind === 'passengers' || c.kind === 'fares')).toBe(true);
    expect(r.pax).toBeGreaterThan(0);
    expect(r.loadFactor).toBeGreaterThan(0);
    // Earlier weeks can be opened too; the first has nothing to compare with.
    const first = weekReview(state, airlineId, 0)!;
    expect(first.index).toBe(0);
    expect(first.previous).toBeNull();
    expect(first.causes).toEqual([]);
    // A rival's move on the airline's route that week is in the report.
    state.messages.push({ id: 999_999, at: w.start + DAY, airlineId, kind: 'aiFare', level: 'info', params: { airline: 'OS', route: 'VIE–PMI' } });
    expect(weekReview(state, airlineId)!.rivals.some((m) => m.id === 999_999)).toBe(true);
    for (const x of r.routes) expect(['losing', 'full', 'empty', 'late']).toContain(x.signal);
  }, slow(60_000));
});
