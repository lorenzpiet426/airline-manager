// Weekly view for turn-based games (2026-12-19): the last seven days, the next seven, and playing on to the monthly
// management meeting.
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
import { addCandidate, hireManager } from './managers';
import { buildRealAirlines } from './realAirlines';
import { simTime, startOfDay } from './time';
import { nextMeetingAt, weekAhead, weekOps } from './weekOps';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const DAY = 24 * 60;

describe('weekly view', () => {
  it('finds the next meeting day (the 2nd of a month)', () => {
    expect(nextMeetingAt(simTime(2026, 1, 1))).toBe(simTime(2026, 1, 2));
    expect(nextMeetingAt(simTime(2026, 1, 2))).toBe(simTime(2026, 2, 2));
    expect(nextMeetingAt(simTime(2026, 1, 20, 13))).toBe(simTime(2026, 2, 2));
    expect(nextMeetingAt(simTime(2026, 12, 9))).toBe(simTime(2027, 1, 2));
  });

  it('sums the last seven days, lists what is coming and plays on to the meeting', () => {
    const state = createGame({ seed: 5, startYear: 2026, startTime: simTime(2026, 4, 6), timeMode: 'weekly', realism: 'realistic', scheduling: 'simple' });
    const airlineId = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Week Air', iata: 'W7', icao: 'WKA', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } }) as { id: string }).id;
    delete state.airlines[airlineId]!.crew;
    const t = getAircraftType('A20N');
    state.aircraft.T1 = {
      id: 'T1', typeId: 'A20N', airlineId, registration: 'OE-LW1', builtYear: 2020, seats: 186, cabin: economyCabin(t, 186), status: 'active', deliveryAt: state.time, locationId: 'LOWW',
      lease: { lessor: 'AerCap', monthlyRent: { amount: 380_000, currency: 'USD' }, deposit: { amount: 760_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 3 * 365 * DAY },
    };
    expect(weekOps(state, airlineId)).toBeNull();
    expect(applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: 'LEPA', aircraftId: 'T1', frequency: 7, fareFactor: 1 } }).ok).toBe(true);
    advance(state, world, state.time + 10 * DAY);
    const w = weekOps(state, airlineId)!;
    // Simple scheduling packs the round trips into a few days of the week.
    expect(w.days).toBeGreaterThan(0);
    expect(w.days).toBeLessThanOrEqual(7);
    expect(w.until).toBe(startOfDay(state.time));
    // Seven round trips a week = 14 flights, flown or cancelled.
    expect(w.planned).toBe(14);
    expect(w.flown + w.cancelled).toBe(w.planned);
    expect(w.onTime).toBeLessThanOrEqual(w.flown);
    expect(w.pax).toBeGreaterThan(0);

    // A head of department: the meeting shows up in the week ahead when it is within seven days.
    const airline = state.airlines[airlineId]!;
    const c = addCandidate(state, world, airline, 'network');
    expect(hireManager(state, world, airlineId, c.id)).toBeNull();
    advance(state, world, simTime(2026, 4, 28));
    expect(weekAhead(state, airlineId).some((x) => x.key === 'meeting')).toBe(true);
    // The board reviews on the first day of a quarter (1 July is more than a week away).
    expect(weekAhead(state, airlineId).some((x) => x.key === 'boardReview')).toBe(false);

    // Playing on to the meeting holds it.
    const before = airline.mgmt?.meetings?.length ?? 0;
    advance(state, world, nextMeetingAt(state.time));
    expect(state.time).toBe(simTime(2026, 5, 2));
    expect(state.airlines[airlineId]!.mgmt!.meetings!.length).toBe(before + 1);
  }, slow(30_000));
});
