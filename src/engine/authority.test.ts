// Delegation of authority (2026-12-19): what a head decides alone within limits and what waits for the CEO.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import type { Airport, Country } from '../data/types';
import { applyCommand } from './commands';
import { createGame } from './game';
import { authorityLimitUsd, authorityOf, decidesAlone, ensureMgmt, managersDailyStep } from './managers';
import { simTime } from './time';
import { buildEngineWorld } from './world';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);

function setup() {
  const state = createGame({ seed: 8, startYear: 2026, startTime: simTime(2026, 4, 6), timeMode: 'weekly', realism: 'realistic', scheduling: 'simple' });
  const airlineId = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Rule Air', iata: 'R8', icao: 'RUL', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } }) as { id: string }).id;
  ensureMgmt(state, world);
  return { state, airline: state.airlines[airlineId]! };
}

describe('delegation of authority', () => {
  it('sorts decisions: day-to-day alone, big ones to the CEO, the rest up to a limit', () => {
    expect(authorityOf('fares')).toBe('own');
    expect(authorityOf('bucketLimits')).toBe('own');
    expect(authorityOf('openRoute')).toBe('ceo');
    expect(authorityOf('acquire')).toBe('ceo');
    expect(authorityOf('wageOffer')).toBe('ceo');
    expect(authorityOf('addFlights')).toBe('limit');
    const { state, airline } = setup();
    // New games decide within limits (ops control always alone).
    expect(airline.mgmt!.delegation.revenue).toBe('limits');
    expect(airline.mgmt!.delegation.operations).toBe('auto');
    // No revenue yet: the smallest limit.
    expect(authorityLimitUsd(state, airline, 'network')).toBe(50_000);
    expect(decidesAlone(state, airline, 'revenue', 'fares', 999_999)).toBe(true);
    expect(decidesAlone(state, airline, 'network', 'openRoute', 1)).toBe(false);
    expect(decidesAlone(state, airline, 'network', 'addFlights', 500)).toBe(true); // $26k a year
    expect(decidesAlone(state, airline, 'network', 'addFlights', -2_000)).toBe(false); // $104k a year either way
    expect(decidesAlone(state, airline, 'network', 'addFlights', null)).toBe(false);
    // The limit grows with the airline: 0.1 % of a year's revenue ($2.6 bn → $2.6 m), wide = 0.3 %.
    state.finance[airline.id]!.history = Array.from({ length: 13 }, (_, i) => ({ start: i, lines: { revenue: 50_000_000 / ((state.fx.USD ?? 1) / (state.fx[airline.currency] ?? 1)) }, routes: {} }) as never);
    expect(authorityLimitUsd(state, airline, 'network')).toBe(2_600_000);
    expect(applyCommand(state, world, { type: 'SetDelegation', airlineId: airline.id, payload: { dept: 'network', level: 'limits', limit: 'wide' } }).ok).toBe(true);
    expect(authorityLimitUsd(state, airline, 'network')).toBe(7_800_000);
    // Other levels: advise and "after my OK" never alone, "decide alone" always.
    airline.mgmt!.delegation.network = 'approve';
    expect(decidesAlone(state, airline, 'network', 'retime', 1)).toBe(false);
    airline.mgmt!.delegation.network = 'auto';
    expect(decidesAlone(state, airline, 'network', 'openRoute', 1)).toBe(true);
  });

  it('moves older games from "after my OK" to "within limits" once', () => {
    const { state, airline } = setup();
    airline.mgmt!.delegation.revenue = 'approve';
    airline.mgmt!.delegation.network = 'advise';
    delete airline.mgmt!.authorityV;
    managersDailyStep(state, world);
    expect(airline.mgmt!.delegation.revenue).toBe('limits');
    expect(airline.mgmt!.delegation.network).toBe('advise');
    // A player who chooses "after my OK" again keeps it.
    airline.mgmt!.delegation.revenue = 'approve';
    managersDailyStep(state, world);
    expect(airline.mgmt!.delegation.revenue).toBe('approve');
  });
});
