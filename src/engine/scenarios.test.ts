// Phase 13.1: goal scenarios (rescues, build-ups, sandbox) and medals.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import historyJson from '../data/generated/airline-history.json';
import fxJson from '../data/generated/fx-history.json';
import airportHistoryJson from '../data/generated/airport-history.json';
import { goalScenario, GOAL_SCENARIOS } from '../data/scenarios';
import type { Airport, Country } from '../data/types';
import { advance } from './advance';
import { applyCommand } from './commands';
import { createGame } from './game';
import { buildRealAirlines } from './realAirlines';
import { goalView, levelOf } from './scenarios';
import { pairsOfRoute, validateSpecs } from './schedule';
import type { GameState } from './state';
import { simTime, toDate } from './time';
import { worldCache } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson, historyJson as never);
const worldAt = worldCache({ airports: airportsJson as Airport[], countries: countriesJson as unknown as Record<string, Country>, realAirlines: real, fxHistory: fxJson as never, airportHistory: airportHistoryJson as never });
const provider = (s: GameState) => worldAt(s.options.startYear, toDate(s.time));

function rescue(id: string) {
  const s = goalScenario(id)!;
  const start = simTime(s.startYear!, 1, 1);
  const state = createGame({ seed: 5, startYear: s.startYear!, startTime: start, timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed', goal: id }, provider({ options: { startYear: s.startYear }, time: start } as GameState));
  const r = applyCommand(state, provider(state), { type: 'TakeOverAirline', payload: { realId: s.realId! } });
  expect(r).toMatchObject({ ok: true });
  const airlineId = (r as { id: string }).id;
  return { state, airlineId, airline: state.airlines[airlineId]! };
}

describe('goal scenarios (13.1)', () => {
  it('medal levels', () => {
    expect(levelOf({ metric: 'margin', levels: [-3, 0, 4] }, -1)).toBe(1);
    expect(levelOf({ metric: 'margin', levels: [-3, 0, 4] }, 5)).toBe(3);
    expect(levelOf({ metric: 'margin', levels: [-3, 0, 4] }, -8)).toBe(0);
    expect(levelOf({ metric: 'survive', levels: [0, 0, 0] }, 1)).toBe(3);
    expect(GOAL_SCENARIOS.filter((s) => s.kind === 'rescue')).toHaveLength(4);
  });

  it.each(['swissair2001', 'alitalia2008', 'malev2011', 'austrian2008'])('rescue %s starts with the real airline of the year', (id) => {
    const { state, airline, airlineId } = rescue(id);
    const fleet = Object.values(state.aircraft).filter((a) => a.airlineId === airlineId);
    expect(fleet.length).toBeGreaterThan(15);
    expect(new Set(fleet.map((a) => a.registration)).size).toBe(fleet.length);
    const routes = Object.values(state.routes).filter((r) => r.airlineId === airlineId);
    expect(routes.length).toBeGreaterThan(10);
    const w = provider(state);
    for (const r of routes) expect(validateSpecs(state, w, r, pairsOfRoute(state, r.id))).toBeNull();
    expect(airline.cash.amount).toBeGreaterThan(0);
    expect(state.goal?.deadline).toBe(simTime(goalScenario(id)!.startYear! + 3, 1, 1));
    const view = goalView(state, w)!;
    expect(view.goals[0]!.level).toBe(3); // still flying
  }, slow(60_000));

  it('Swissair is at Zurich with HB- registrations', () => {
    const { state, airline, airlineId } = rescue('swissair2001');
    expect(airline.hubId).toBe('LSZH');
    expect(Object.values(state.aircraft).filter((a) => a.airlineId === airlineId).every((a) => a.registration.startsWith('HB-I'))).toBe(true);
  }, slow(60_000));

  it('sandbox: owners top up the cash, no board', () => {
    const start = simTime(2026, 1, 1);
    const state = createGame({ seed: 1, startYear: 2026, startTime: start, timeMode: 'weekly', realism: 'realistic', scheduling: 'simple', goal: 'sandbox' }, provider({ options: { startYear: 2026 }, time: start } as GameState));
    const w = provider(state);
    const r = applyCommand(state, w, { type: 'FoundAirline', payload: { name: 'Play Air', iata: 'P9', icao: 'PLY', primary: '#000000', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 75_000_000, controller: 'human' } }) as { id: string };
    expect(state.options.sandbox).toBe(true);
    advance(state, provider, start + 3 * 1440);
    expect(state.airlines[r.id]!.cash.amount).toBeGreaterThan(1_000_000_000);
  }, slow(60_000));

  it('a build-up scenario gets its medal at the deadline and the game goes on', () => {
    const start = simTime(2026, 1, 1);
    const state = createGame({ seed: 1, startYear: 2026, startTime: start, timeMode: 'weekly', realism: 'realistic', scheduling: 'simple', goal: 'regionalSmall' }, provider({ options: { startYear: 2026 }, time: start } as GameState));
    const w = provider(state);
    applyCommand(state, w, { type: 'FoundAirline', payload: { name: 'Small Air', iata: 'S9', icao: 'SMA', primary: '#000000', secondary: '#ffffff', hubId: 'LOWL', capitalEur: 25_000_000, controller: 'human' } });
    state.goal!.deadline = start + 2 * 1440;
    advance(state, provider, start + 4 * 1440);
    expect(state.goal!.result).toBeDefined();
    expect(state.goal!.result!.medal).toBe(0); // no routes, no margin
    expect(state.career?.medals?.[0]?.scenario).toBe('regionalSmall');
    expect(state.messages.some((m) => m.kind === 'scenarioResult')).toBe(true);
  }, slow(60_000));
});
