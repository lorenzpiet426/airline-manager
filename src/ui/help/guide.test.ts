// The guided game (2026-12-12): first steps tick themselves off.
import { describe, expect, it } from 'vitest';
import airportsJson from '../../data/generated/airports.json';
import countriesJson from '../../data/generated/countries.json';
import airlinesJson from '../../data/generated/airlines.json';
import networksJson from '../../data/generated/networks.json';
import detailsJson from '../../data/generated/airline-details.json';
import registersJson from '../../data/generated/registers.json';
import eurostatJson from '../../data/generated/routes-eurostat.json';
import type { Airport, Country } from '../../data/types';
import { applyCommand } from '../../engine/commands';
import { createGame } from '../../engine/game';
import { buildRealAirlines } from '../../engine/realAirlines';
import { simTime } from '../../engine/time';
import { buildEngineWorld } from '../../engine/world';
import { firstSteps, firstStepsDone, guideByDefault } from './guide';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);

describe('guided game', () => {
  it('a new start-up starts at the first step, which ticks off as the airline gets going', () => {
    const state = createGame({ seed: 5, startYear: 2026, timeMode: 'weekly', realism: 'realistic', scheduling: 'simple', startTime: simTime(2026, 11, 2) }, world);
    const r = applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Guide Air', iata: 'G9', icao: 'GDA', primary: '#000000', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 75_000_000, controller: 'human' } }) as { id: string };
    const airline = state.airlines[r.id]!;
    expect(guideByDefault(state, airline)).toBe(true);
    let steps = firstSteps(state, airline, {});
    expect(steps.map((s) => s.done)).toEqual([false, false, false, false, false, false, false, false]);
    // Opening Management ticks the founders' plans.
    expect(firstSteps(state, airline, { management: state.time })[0]!.done).toBe(true);
    // Leasing an aircraft ticks the plans and the aircraft; HR plans crews for it ahead of delivery.
    expect(applyCommand(state, world, { type: 'LeaseAircraft', airlineId: r.id, payload: { offerId: state.market.offers[0]!.id } })).toMatchObject({ ok: true });
    steps = firstSteps(state, airline, {});
    expect(steps.slice(0, 3).map((s) => s.done)).toEqual([true, true, true]);
    expect(firstStepsDone(steps)).toBe(false);
    // Half a year after the first passengers the first steps are over, whatever was never opened.
    const week = structuredClone(state.finance[r.id]!.week);
    state.finance[r.id]!.history.push({ ...week, start: state.time, routes: { X: { pax: 100, seats: 200, flights: 2, revenue: 1, directCosts: 1 } } });
    expect(firstStepsDone(firstSteps(state, airline, {}))).toBe(false);
    state.time += 27 * 7 * 1440;
    expect(firstStepsDone(firstSteps(state, airline, {}))).toBe(true);
    // Each step points at a screen.
    for (const s of steps) expect(s.route).toBeTruthy();
  });
});
