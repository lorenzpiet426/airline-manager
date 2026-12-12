// Seasonal routes and the real airlines' winter networks (2026-12-10).
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import winterJson from '../data/generated/routes-eurostat-winter.json';
import { getAircraftType } from '../data/aircraft';
import type { Airport, Country } from '../data/types';
import { economyCabin } from './cabins';
import { applyCommand } from './commands';
import { seasonCapacity } from './economics';
import { createGame } from './game';
import { ensureMaint } from './maintenance';
import { addCandidate, ensureMgmt, hireManager, seasonalReview } from './managers';
import { buildRealAirlines } from './realAirlines';
import { aircraftHours, plannedFlights } from './schedule';
import { fliesWithin, inSeason, nextPeriod, periodsOverlap, seasonProblem, yearShare } from './seasons';
import type { GameState } from './state';
import { simTime, toDate } from './time';
import { DAYS_ALL } from './timetable';
import { buildEngineWorld } from './world';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson, undefined, undefined, winterJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const A320 = getAircraftType('A20N');
const at = (id: string) => world.airportById.get(id)!;

function startup() {
  const state = createGame({ seed: 3, startYear: 2026, startTime: simTime(2027, 2, 1), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
  const founded = applyCommand(state, world, {
    type: 'FoundAirline',
    payload: { name: 'Season Air', iata: 'S7', icao: 'SSN', primary: '#0055a4', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' },
  });
  const airlineId = (founded as { id: string }).id;
  delete state.airlines[airlineId]!.crew;
  state.aircraft.T1 = {
    id: 'T1', typeId: 'A20N', airlineId, registration: 'OE-LT1', builtYear: 2019, seats: 180, cabin: economyCabin(A320, 180), status: 'active', deliveryAt: state.time, locationId: 'LOWW',
    lease: { lessor: 'AerCap', monthlyRent: { amount: 380_000, currency: 'USD' }, deposit: { amount: 760_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 1e7 },
  };
  ensureMaint(state, state.aircraft.T1);
  return { state, airlineId };
}
const open = (state: GameState, airlineId: string, dest: string, dep: number, season?: { kind: 'summer' | 'winter'; from?: string; until?: string }) =>
  applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: dest, aircraftId: '', frequency: 0, fareFactor: 1, season, flights: [{ aircraftId: 'T1', dep, days: DAYS_ALL, groundMin: 45 }] } });

describe('seasons', () => {
  it('periods: IATA seasons, dates inside them, overlaps', () => {
    expect(seasonProblem({ kind: 'winter', from: '12-20', until: '03-31' })).toBeNull();
    expect(seasonProblem({ kind: 'summer', from: '12-20' })).toBe('seasonInvalid');
    expect(seasonProblem({ kind: 'summer', from: '07-01', until: '07-05' })).toBe('seasonInvalid');
    const summer = { kind: 'summer' as const };
    expect(inSeason(summer, simTime(2027, 7, 15))).toBe(true);
    expect(inSeason(summer, simTime(2027, 1, 15))).toBe(false);
    const ski = { kind: 'winter' as const, from: '12-20', until: '03-31' };
    expect(inSeason(ski, simTime(2027, 12, 10))).toBe(false);
    expect(inSeason(ski, simTime(2027, 12, 21))).toBe(true);
    expect(inSeason(ski, simTime(2028, 2, 10))).toBe(true);
    const p = nextPeriod(ski, simTime(2027, 8, 1))!;
    expect(toDate(p[0]).toISOString().slice(0, 10)).toBe('2027-12-20');
    expect(fliesWithin(ski, simTime(2027, 11, 1), simTime(2027, 12, 1))).toBe(false);
    expect(periodsOverlap(summer, ski)).toBe(false);
    expect(periodsOverlap(ski, { kind: 'winter', from: '11-01', until: '12-10' })).toBe(false);
    expect(periodsOverlap(ski, { kind: 'winter' })).toBe(true);
    expect(periodsOverlap(undefined, ski)).toBe(true);
    expect(yearShare(summer)).toBeCloseTo(214 / 365, 2);
    expect(yearShare(ski)).toBeLessThan(0.3);
  });

  it('a summer route rests in winter; one aircraft flies a summer and a winter route at the same times', () => {
    const { state, airlineId } = startup();
    expect(open(state, airlineId, 'LGIR', 7 * 60, { kind: 'summer' }).ok).toBe(true);
    // Same times all year: collides with the summer route.
    expect(open(state, airlineId, 'LOWI', 7 * 60).ok).toBe(false);
    // Same times in winter: fine.
    const r = open(state, airlineId, 'GCTS', 7 * 60, { kind: 'winter' });
    expect(r.ok).toBe(true);
    const her = Object.values(state.routes).find((x) => x.destinationId === 'LGIR')!;
    const tfs = state.routes[(r as { id: string }).id]!;
    expect(plannedFlights(state, world, her, simTime(2027, 7, 6), true).length).toBeGreaterThan(0);
    expect(plannedFlights(state, world, her, simTime(2028, 1, 11), true).length).toBe(0);
    expect(plannedFlights(state, world, tfs, simTime(2028, 1, 11), true).length).toBeGreaterThan(0);
    expect(plannedFlights(state, world, tfs, simTime(2027, 7, 6), true).length).toBe(0);
    // Hours: the busier season counts, not both.
    expect(aircraftHours(state, 'T1')).toBeLessThan(aircraftHours(state, 'T1', her.id) + aircraftHours(state, 'T1', tfs.id));
    // Turning the winter route into an all-year one collides again.
    expect(applyCommand(state, world, { type: 'UpdateRoute', airlineId, payload: { routeId: tfs.id, aircraftId: '', frequency: 0, fareFactor: 1, season: null, flights: [{ aircraftId: 'T1', dep: 7 * 60, days: DAYS_ALL, groundMin: 45 }] } }).ok).toBe(false);
  });

  it('the head of network proposes a summer-only timetable for a holiday island that loses money in winter', () => {
    const { state, airlineId } = startup();
    // Three times a week (Monday, Thursday, Saturday).
    expect(applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: 'LGIR', aircraftId: '', frequency: 0, fareFactor: 0.9, flights: [{ aircraftId: 'T1', dep: 9 * 60, days: 0b0101001, groundMin: 45 }] } }).ok).toBe(true);
    // Opened long ago (a fresh decision is left alone until the next IATA season).
    for (const r of Object.values(state.routes)) delete r.decidedAt;
    const route = Object.values(state.routes).find((x) => x.destinationId === 'LGIR')!;
    route.openedAt -= 12 * 7 * 1440;
    ensureMgmt(state, world);
    const airline = state.airlines[airlineId]!;
    const c = airline.mgmt!.candidates.find((x) => x.dept === 'network') ?? addCandidate(state, world, airline, 'network');
    expect(hireManager(state, world, airlineId, c.id)).toBeNull();
    const head = airline.mgmt!.heads.network!;
    expect(seasonalReview(state, world, airline, head).has(route.id)).toBe(true);
    const p = airline.mgmt!.proposals.find((x) => x.kind === 'makeSeasonal')!;
    expect(p.params.season).toBe('summer');
    expect(p.forecastUsd).toBeGreaterThan(0);
    // Approving it makes the route summer-only.
    expect(applyCommand(state, world, p.command).ok).toBe(true);
    expect(state.routes[route.id]!.season).toEqual({ kind: 'summer' });
  });

  it('real airlines fly their measured winter network', () => {
    const jan = toDate(simTime(2027, 1, 15));
    const jul = toDate(simTime(2027, 7, 15));
    // Heraklion from Vienna: a summer route (≈ 15 a week in summer, almost nothing in winter).
    expect(seasonCapacity(world, at('LOWW'), at('LGIR'), jan)).toBeLessThan(0.1);
    expect(seasonCapacity(world, at('LOWW'), at('LGIR'), jul)).toBeGreaterThan(0.8);
    // Innsbruck from Gatwick: a ski route, far more flights in winter.
    expect(seasonCapacity(world, at('EGKK'), at('LOWI'), jan)).toBeGreaterThan(2);
    // Vienna–Heathrow: about the same all year.
    expect(seasonCapacity(world, at('LOWW'), at('EGLL'), jan)).toBeGreaterThan(0.9);
  });
});
