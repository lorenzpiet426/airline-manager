// Cabin crew service, uniforms and lounge rooms (2026-12-26).
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import { getAircraftType } from '../data/aircraft';
import { TRAINING } from '../data/crewService';
import type { Airport, Country } from '../data/types';
import { applyCommand } from './commands';
import { careChange, crewServiceDailyStep, uniformPoints } from './crewService';
import { cabinNeeded, crewShortages } from './crews';
import { createGame } from './game';
import { groundContext, LOUNGE_EXPERIENCE, loungeSites } from './hub';
import { onboardOf, productDelta } from './onboard';
import { journey, productsOf, stdId } from './products';
import type { GameState } from './state';
import { MINUTES_PER_DAY } from './time';
import { buildEngineWorld } from './world';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);
const WEEK = 7 * MINUTES_PER_DAY;

/** A Vienna airline flying a 787 to New York and an A320 to London. */
function game() {
  const state = createGame({ seed: 5, startYear: 2026, timeMode: 'turns', realism: 'realistic' } as never, world);
  const id = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Test', iata: 'TT', icao: 'TTT', primary: '#cc0000', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200e6, controller: 'human', model: 'network' } } as never) as { id: string }).id;
  const plane = (aid: string, typeId: string, cabin: unknown[], seats: number) => {
    state.aircraft[aid] = { id: aid, airlineId: id, status: 'active', builtYear: 2024, typeId, registration: aid, cabin, seats } as never;
  };
  plane('A1', 'B789', [{ cls: 'J', product: 'flat', pitch: 45, seats: 30 }, { cls: 'Y', product: 'economy', pitch: 31, seats: 240 }], 270);
  plane('A2', 'A320', [{ cls: 'Y', product: 'economy', pitch: 30, seats: 180 }], 180);
  const route = (rid: string, to: string, km: number, aircraftId: string, groundMin: number) => {
    state.routes[rid] = { id: rid, airlineId: id, originId: 'LOWW', destinationId: to, distanceKm: km, fareFactor: 1, status: 'open' } as never;
    state.flights[`P${rid}`] = { id: `P${rid}`, airlineId: id, routeId: rid, aircraftId, days: 127, dep: 600, groundMin } as never;
  };
  route('R1', 'KJFK', 6800, 'A1', 120);
  route('R2', 'EGLL', 1270, 'A2', 60);
  return { state, id, airline: state.airlines[id]! };
}
const wide = getAircraftType('B789');
const delta = (state: GameState, id: string, cls: 'J' | 'Y') => productDelta(onboardOf(state, state.airlines[id]!).onboard!.forRoute!('LOWW', 'KJFK'), { typeId: 'B789', cabin: state.aircraft.A1!.cabin }, wide, cls, 6800, 1);
const care = (state: GameState, id: string, value: string) => applyCommand(state, world, { type: 'SetProductPart', airlineId: id, payload: { productId: stdId('J', 'long'), part: { part: 'crew' }, value } });
const monday = (state: GameState) => {
  state.time = Math.ceil(state.time / WEEK) * WEEK + WEEK;
  for (let i = 0; i < 7; i++) {
    crewServiceDailyStep(state, (a, extras) => cabinNeeded(state, world, a, extras));
    state.time += MINUTES_PER_DAY;
  }
};

describe('crew service', () => {
  it('more crew have to be hired, and guests notice them only once they are there', () => {
    const { state, id, airline } = game();
    expect(delta(state, id, 'J').points).toBe(0);
    const before = cabinNeeded(state, world, id, true);
    airline.crew = { stations: { LOWW: { pilots: { B787: { captains: 50, firstOfficers: 50 }, A320: { captains: 50, firstOfficers: 50 } }, cabin: before, pay: 1, pipeline: [] } }, auto: true, hired: {} };
    expect(care(state, id, 'more').ok).toBe(true);
    const need = cabinNeeded(state, world, id, true);
    expect(need).toBeGreaterThan(before);
    expect(cabinNeeded(state, world, id, false)).toBe(before);
    // No flight waits for them.
    expect(crewShortages(state, world, id).size).toBe(0);
    monday(state);
    expect(delta(state, id, 'J').points).toBeCloseTo(0, 5);
    airline.crew.stations.LOWW!.cabin = need;
    monday(state);
    expect(airline.careStaffed).toBe(1);
    expect(delta(state, id, 'J').points).toBeGreaterThan(2);
    expect(delta(state, id, 'Y').points).toBe(0);
    // The journey says the same.
    const step = journey(state, world, airline, productsOf(state, airline).find((v) => v.id === 'J|long')!)!.steps.find((s) => s.id === 'crew')!;
    expect(step.points).toBeCloseTo(delta(state, id, 'J').points, 5);
    // Fewer: guests miss them, and fewer are needed.
    care(state, id, 'lean');
    expect(delta(state, id, 'J').points).toBeLessThan(-3);
    expect(cabinNeeded(state, world, id, true)).toBeLessThan(before);
  });

  it('nobody flies with fewer crew than the law asks for', () => {
    const { state, airline } = game();
    const lean = careChange(getAircraftType('A320'), state.aircraft.A2!.cabin, () => 'lean');
    expect(lean).toEqual({ crew: 0, room: 0 });
    const short = journey(state, world, airline, productsOf(state, airline).find((v) => v.id === 'Y|near')!)!.steps.find((s) => s.id === 'crew')!;
    expect(short.choices[0]!.options.map((o) => o.value)).toEqual(['usual', 'more']);
  });

  it('training works through the crews in a year', () => {
    const { state, id, airline } = game();
    expect(applyCommand(state, world, { type: 'SetCrewTraining', airlineId: id, payload: { level: 'hospitality' } }).ok).toBe(true);
    for (let i = 0; i < 26; i++) monday(state);
    expect(airline.crewTraining!.done).toBeGreaterThan(0.4);
    expect(airline.crewTraining!.done).toBeLessThan(0.7);
    for (let i = 0; i < 30; i++) monday(state);
    expect(airline.crewTraining!.done).toBe(1);
    expect(delta(state, id, 'J').points).toBeCloseTo(TRAINING.points('J', 1), 5);
  });

  it('a new uniform is designed, tested, paid on its first day, and looks tired after many years', () => {
    const { state, id, airline } = game();
    const cash = airline.cash.amount;
    const order = { type: 'OrderUniform', airlineId: id, payload: { style: 'modern', colour: 'livery', tier: 'tailored', tested: true } } as const;
    expect(applyCommand(state, world, order).ok).toBe(true);
    expect(applyCommand(state, world, order)).toMatchObject({ ok: false, error: 'uniformRunning' });
    const start = airline.cash.amount;
    expect(start).toBeLessThan(cash);
    state.time = airline.uniformNext!.launchAt;
    crewServiceDailyStep(state, () => 0);
    expect(airline.uniform).toMatchObject({ style: 'modern', since: state.time });
    expect(airline.uniformNext).toBeUndefined();
    expect(airline.cash.amount).toBeLessThan(start);
    const year = 365 * MINUTES_PER_DAY;
    expect(uniformPoints(airline.uniform, state.time)).toBeGreaterThan(uniformPoints(airline.uniform, state.time + 5 * year));
    expect(uniformPoints(airline.uniform, state.time + 18 * year)).toBeLessThan(0);
  });
});

describe('lounge rooms', () => {
  it('rooms cost money and please guests; a rebuild closes it for a while and makes it new', () => {
    const { state, id, airline } = game();
    const at = 'LOWW';
    expect(applyCommand(state, world, { type: 'BuildLounge', airlineId: id, payload: { seats: 100, quality: 'premium', features: ['showers', 'dining'] } }).ok).toBe(true);
    const l = airline.lounges![0]!;
    expect(applyCommand(state, world, { type: 'RebuildLounge', airlineId: id, payload: { airportId: at, seats: 100, quality: 'premium', features: [] } })).toMatchObject({ ok: false, error: 'loungeClosed' });
    state.time = l.readyAt;
    const points = () => groundContext(state, world, id)!.lounges!.get(at)!.experience;
    expect(points()).toBeGreaterThan(LOUNGE_EXPERIENCE.premium + 2);
    const fresh = points();
    state.time += 12 * 365 * MINUTES_PER_DAY;
    expect(points()).toBeLessThan(fresh - 2);
    const cash = airline.cash.amount;
    expect(applyCommand(state, world, { type: 'RebuildLounge', airlineId: id, payload: { airportId: at, seats: 120, quality: 'premium', features: ['showers', 'dining', 'spa'] } }).ok).toBe(true);
    expect(airline.cash.amount).toBeLessThan(cash);
    expect(groundContext(state, world, id)!.lounges).toBeUndefined();
    state.time = l.readyAt;
    expect(points()).toBeGreaterThan(fresh);
  });

  it('lounges away from the hub need enough business guests', () => {
    const { state, id, airline } = game();
    expect(loungeSites(state, airline)).toEqual(['LOWW']);
    expect(applyCommand(state, world, { type: 'BuildLounge', airlineId: id, payload: { seats: 60, quality: 'premium', airportId: 'KJFK' } })).toMatchObject({ ok: false, error: 'baseUnknown' });
    state.finance[id] = { history: [{ routes: { R1: { classes: { J: { pax: 600 } } } } }] } as never;
    expect(loungeSites(state, airline)).toContain('KJFK');
    expect(applyCommand(state, world, { type: 'BuildLounge', airlineId: id, payload: { seats: 60, quality: 'premium', airportId: 'KJFK' } }).ok).toBe(true);
  });
});
