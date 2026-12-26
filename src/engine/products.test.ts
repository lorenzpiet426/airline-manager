// Named products (2026-12-26): nothing changes until the player edits; standard and own products reach the right routes.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import type { Airport, Country } from '../data/types';
import { applyCommand } from './commands';
import { getAircraftType } from '../data/aircraft';
import { routeWeek } from './economics';
import { createGame } from './game';
import { onboardOf } from './onboard';
import { journey, productsOf, stdId, type Part } from './products';
import type { GameState } from './state';
import { buildEngineWorld } from './world';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);

/** An airline with a short and a long route, both flown with business and economy. */
function game() {
  const state = createGame({ seed: 5, startYear: 2026, timeMode: 'turns', realism: 'realistic' } as never, world);
  const id = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Test', iata: 'TT', icao: 'TTT', primary: '#cc0000', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200e6, controller: 'human', model: 'network' } } as never) as { id: string }).id;
  const cabin = [{ cls: 'J', product: 'flat', pitch: 45, seats: 20 }, { cls: 'Y', product: 'economy', pitch: 31, seats: 180 }];
  const base = { airlineId: id, status: 'active', builtYear: 2024, cabin };
  state.aircraft.A1 = { ...base, id: 'A1', typeId: 'B789', registration: 'OE-T1' } as never;
  const route = (rid: string, to: string, km: number) => {
    state.routes[rid] = { id: rid, airlineId: id, originId: 'LOWW', destinationId: to, distanceKm: km, fareFactor: 1 } as never;
    state.flights[`P${rid}`] = { id: `P${rid}`, routeId: rid, aircraftId: 'A1', days: 127, departure: 600, ground: 60 } as never;
  };
  route('R1', 'EGLL', 1270);
  route('R2', 'KJFK', 6800);
  return { state, id };
}
const ctx = (state: GameState, id: string, to: string) => onboardOf(state, state.airlines[id]!).onboard!.forRoute!('LOWW', to);
const lounge: Part = { part: 'ground', extra: 'fastTrack' };

describe('named products', () => {
  it('start as the airline is: two per class, rated as passengers expect on the ground and in the galley', () => {
    const { state, id } = game();
    const views = productsOf(state, state.airlines[id]!);
    expect(views.map((v) => v.id).sort()).toEqual(['J|long', 'J|near', 'Y|long', 'Y|near']);
    for (const v of views) {
      const j = journey(state, world, state.airlines[id]!, v)!;
      for (const s of j.steps) if (!['seat', 'screen'].includes(s.id)) expect(Math.abs(s.points), `${v.id} ${s.id}`).toBeLessThan(0.01);
    }
  });

  it('change short and long flights apart from each other', () => {
    const { state, id } = game();
    const was = ctx(state, id, 'KJFK').ground('Y', 'fastTrack', 'long');
    expect(applyCommand(state, world, { type: 'SetProductPart', airlineId: id, payload: { productId: stdId('Y', 'near'), part: lounge, value: 'sold' } }).ok).toBe(true);
    expect(ctx(state, id, 'EGLL').ground('Y', 'fastTrack', 'short')).toBe('sold');
    expect(ctx(state, id, 'KJFK').ground('Y', 'fastTrack', 'long')).toBe(was);
    applyCommand(state, world, { type: 'SetProductPart', airlineId: id, payload: { productId: stdId('Y', 'long'), part: lounge, value: 'included' } });
    expect(ctx(state, id, 'EGLL').ground('Y', 'fastTrack', 'short')).toBe('sold');
    expect(ctx(state, id, 'KJFK').ground('Y', 'fastTrack', 'long')).toBe('included');
    // The head of product's airline-wide change brings both together again.
    applyCommand(state, world, { type: 'SetGround', airlineId: id, payload: { extra: 'fastTrack', cls: 'Y', mode: 'none' } });
    expect(ctx(state, id, 'KJFK').ground('Y', 'fastTrack', 'long')).toBe('none');
  });

  it('an own product flies only on its routes, follows the standard where it sets nothing, and can be removed', () => {
    const { state, id } = game();
    const made = applyCommand(state, world, { type: 'CreateProduct', airlineId: id, payload: { from: stdId('J', 'long'), name: 'Transatlantic Business' } }) as { ok: true; id: string };
    expect(made.ok).toBe(true);
    applyCommand(state, world, { type: 'SetProductPart', airlineId: id, payload: { productId: made.id, part: { part: 'meal', band: 'long' }, value: 'premium' } });
    const before = ctx(state, id, 'KJFK').meal('J', 'long');
    expect(applyCommand(state, world, { type: 'AssignProduct', airlineId: id, payload: { productId: made.id, routeIds: ['R2'] } }).ok).toBe(true);
    expect(ctx(state, id, 'KJFK').meal('J', 'long')).toBe('premium');
    expect(ctx(state, id, 'EGLL').meal('J', 'short')).toBe(onboardOf(state, state.airlines[id]!).onboard!.meal('J', 'short'));
    expect(productsOf(state, state.airlines[id]!).find((v) => v.id === made.id)?.routes.map((r) => r.id)).toEqual(['R2']);
    // Follows the standard for the rest.
    applyCommand(state, world, { type: 'SetProductPart', airlineId: id, payload: { productId: stdId('J', 'long'), part: { part: 'kit' }, value: 'premium' } });
    expect(ctx(state, id, 'KJFK').kit('J')).toBe('premium');
    expect(applyCommand(state, world, { type: 'RemoveProduct', airlineId: id, payload: { productId: made.id } }).ok).toBe(true);
    expect(state.routes.R2!.products).toBeUndefined();
    expect(ctx(state, id, 'KJFK').meal('J', 'long')).toBe(before);
  });

  it('connecting passengers leave for another hub when the product is worse than usual, and stay when it is usual', () => {
    const { state, id } = game();
    const [from, to] = [world.airportById.get('LOWW')!, world.airportById.get('KJFK')!];
    const plan = { type: getAircraftType('B789'), seats: 200, cabin: state.aircraft.A1!.cabin, frequency: 7, fareFactor: 1, ageYears: 2, rampUp: 1 };
    const transfer = [{ pax: 400, yield: 0.8 }, { pax: 400, yield: 0.8 }] as const;
    const connecting = () => routeWeek(world, from, to, plan, new Date(Date.UTC(2026, 6, 15)), { transfer, onboard: ctx(state, id, 'KJFK') }).transferPax;
    const usual = connecting();
    expect(usual).toBeCloseTo(routeWeek(world, from, to, plan, new Date(Date.UTC(2026, 6, 15)), { transfer }).transferPax, 6);
    for (const cls of ['J', 'Y'] as const) applyCommand(state, world, { type: 'SetProductPart', airlineId: id, payload: { productId: stdId(cls, 'long'), part: { part: 'meal', band: 'long' }, value: 'snack' } });
    expect(connecting()).toBeLessThan(usual * 0.95);
  });

  it('refuses what makes no sense', () => {
    const { state, id } = game();
    const set = (productId: string, part: Part, value: string) => applyCommand(state, world, { type: 'SetProductPart', airlineId: id, payload: { productId, part, value } });
    expect(set(stdId('J', 'long'), { part: 'meal', band: 'long' }, 'bob').ok).toBe(false);
    expect(set(stdId('Y', 'near'), { part: 'kit' }, 'premium').ok).toBe(false);
    expect(set('PR99', lounge, 'sold').ok).toBe(false);
    expect(applyCommand(state, world, { type: 'CreateProduct', airlineId: id, payload: { from: stdId('Y', 'near'), name: ' ' } }).ok).toBe(false);
  });
});
