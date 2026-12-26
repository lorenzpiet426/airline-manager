// Product decisions stand for a while, and heads don't overdo it (2026-12-27 play-test).
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import type { Airport, Country } from '../data/types';
import { applyCommand } from './commands';
import { createGame } from './game';
import { seenPoints } from './onboard';
import { mealKey, partKey, settled } from './productMemory';
import { MINUTES_PER_DAY } from './time';
import { buildEngineWorld } from './world';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);

describe('product decisions', () => {
  it('are remembered for a year, whichever screen or head made them', () => {
    const state = createGame({ seed: 5, startYear: 2026, timeMode: 'turns', realism: 'realistic' } as never, world);
    const id = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Test', iata: 'TT', icao: 'TTT', primary: '#cc0000', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200e6, controller: 'human', model: 'network' } } as never) as { id: string }).id;
    const airline = state.airlines[id]!;
    expect(settled(airline, mealKey('J', 'short'), state.time)).toBe(false);
    expect(applyCommand(state, world, { type: 'SetProductPart', airlineId: id, payload: { productId: 'J|near', part: { part: 'meal', band: 'short' }, value: 'premium' } }).ok).toBe(true);
    expect(settled(airline, mealKey('J', 'short'), state.time)).toBe(true);
    expect(settled(airline, mealKey('J', 'medium'), state.time)).toBe(false);
    // The same ground extra, set on the product's page or by the head for the whole airline.
    expect(applyCommand(state, world, { type: 'SetGround', airlineId: id, payload: { extra: 'fastTrack', cls: 'Y', mode: 'sold' } }).ok).toBe(true);
    expect(settled(airline, partKey('Y|near', { part: 'ground', extra: 'fastTrack' }), state.time)).toBe(true);
    // A refused change is no decision.
    expect(applyCommand(state, world, { type: 'SetProductPart', airlineId: id, payload: { productId: 'J|near', part: { part: 'crew' }, value: 'many' } }).ok).toBe(false);
    expect(settled(airline, partKey('J|near', { part: 'crew' }), state.time)).toBe(false);
    expect(settled(airline, mealKey('J', 'short'), state.time + 366 * MINUTES_PER_DAY)).toBe(false);
  });

  it('extras fill fewer seats where people pick the airline by its price', () => {
    expect(seenPoints('lowcost', 5, false)).toBeLessThan(3);
    expect(seenPoints('lowcost', 5, true)).toBe(5);
    expect(seenPoints('lowcost', -5, false)).toBe(-5);
    expect(seenPoints('network', 5, false)).toBe(5);
  });
});
