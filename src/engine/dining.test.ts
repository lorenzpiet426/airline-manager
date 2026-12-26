// Food and drink, caterers and the look of the cabin (2026-12-26).
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import type { Airport, Country } from '../data/types';
import { applyCommand } from './commands';
import { getAircraftType } from '../data/aircraft';
import { cabinLookDailyStep, lookDelta, lookWaiting } from './cabinLook';
import { cateringDailyStep, caterersFor } from './catering';
import { createGame } from './game';
import { onboardOf, productDelta } from './onboard';
import { journey, productsOf, stdId, type Part } from './products';
import type { GameState } from './state';
import { addMonths } from './time';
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
const type = getAircraftType('B789');
const delta = (state: GameState, id: string, cls: 'J' | 'Y' = 'J') => productDelta(ctx(state, id, 'KJFK'), { typeId: 'B789' }, type, cls, 6800, 1);
const set = (state: GameState, id: string, productId: string, part: Part, value: string) => applyCommand(state, world, { type: 'SetProductPart', airlineId: id, payload: { productId, part, value } });

describe('food and drink', () => {
  it('drinks, menu and service cost money and please guests; the usual changes nothing', () => {
    const { state, id } = game();
    expect(delta(state, id)).toEqual({ points: 0, costPerPaxUsd: 0, revenuePerPaxUsd: 0 });
    expect(set(state, id, stdId('J', 'long'), { part: 'style' }, 'anytime').ok).toBe(true);
    expect(set(state, id, stdId('J', 'long'), { part: 'menu' }, 'chef').ok).toBe(true);
    const better = delta(state, id);
    expect(better.points).toBeGreaterThan(3);
    expect(better.costPerPaxUsd).toBeGreaterThan(20);
    // Short flights keep their own menu.
    expect(ctx(state, id, 'EGLL').menu('J', 'short')).toBe('standard');
    set(state, id, stdId('Y', 'long'), { part: 'drinks', band: 'long' }, 'sold');
    const y = delta(state, id, 'Y');
    expect(y.points).toBeLessThan(-3);
    expect(y.costPerPaxUsd).toBeLessThan(0);
    expect(y.revenuePerPaxUsd).toBeGreaterThan(0);
    // No star chef in economy.
    expect(set(state, id, stdId('Y', 'long'), { part: 'menu' }, 'chef').ok).toBe(false);
  });

  it('the journey shows the same points and costs as the route model', () => {
    const { state, id } = game();
    const food = () => {
      const a = state.airlines[id]!;
      return journey(state, world, a, productsOf(state, a).find((v) => v.id === 'J|long')!)!.steps.find((s) => s.id === 'food')!;
    };
    const before = food();
    const d0 = delta(state, id);
    set(state, id, stdId('J', 'long'), { part: 'drinks', band: 'long' }, 'soft');
    set(state, id, stdId('J', 'long'), { part: 'menu' }, 'regional');
    const d1 = delta(state, id);
    expect(food().points - before.points).toBeCloseTo(d1.points - d0.points, 0);
    expect(food().costUsd - before.costUsd).toBeCloseTo(d1.costPerPaxUsd - d0.costPerPaxUsd, 0);
  });
});

describe('caterers', () => {
  it('a new kitchen starts after months, roughly at first; a renewal follows on; leaving early costs', () => {
    const { state, id } = game();
    const a = state.airlines[id]!;
    expect(caterersFor(state, world, a).map((c) => c.id)).toEqual(expect.arrayContaining(['gate', 'doco']));
    expect(caterersFor(state, world, a).map((c) => c.id)).not.toContain('lsg');
    const sign = (caterer: string, early = false) => applyCommand(state, world, { type: 'SignCaterer', airlineId: id, payload: { caterer, years: 5, early } });
    expect(sign('sats').ok).toBe(false);
    expect(sign('doco').ok).toBe(true);
    expect(a.catering).toBeUndefined();
    expect(sign('gate').ok).toBe(false);
    state.time = a.cateringNext!.since;
    cateringDailyStep(state);
    expect(a.catering?.id).toBe('doco');
    const rough = delta(state, id).points;
    state.time = addMonths(state.time, 3);
    expect(delta(state, id).points).toBeGreaterThan(rough);
    expect(delta(state, id).costPerPaxUsd).toBeGreaterThan(5);
    const end = a.catering!.until;
    expect(sign('doco').ok).toBe(true);
    expect(a.cateringNext!.since).toBe(end);
    state.time = end;
    cateringDailyStep(state);
    expect(a.catering).toMatchObject({ id: 'doco', settled: true });
  });
});

describe('the look of the cabin', () => {
  it('goes through the fleet at night, is paid per aircraft and shows in ratings, weight and cleaning', () => {
    const { state, id } = game();
    const a = state.airlines[id]!;
    const old = { ...state.aircraft.A1!, id: 'A2', typeId: 'B763', builtYear: 2000, seats: 200 };
    state.aircraft.A1!.seats = 200;
    state.aircraft.A2 = old as never;
    expect(applyCommand(state, world, { type: 'SetCabinLook', airlineId: id, payload: { look: { cover: 'light', light: 'mood', theme: 'night' } } }).ok).toBe(true);
    expect(lookWaiting(state, a)).toHaveLength(2);
    const cash = a.cash.amount;
    cabinLookDailyStep(state);
    expect(lookWaiting(state, a)).toHaveLength(1);
    cabinLookDailyStep(state);
    expect(lookWaiting(state, a)).toHaveLength(0);
    expect(a.cash.amount).toBeLessThan(cash - 100_000);
    expect(old.onboardDepreciation?.perDay).toBeGreaterThan(0);
    expect(state.messages.some((m) => m.kind === 'lookDone')).toBe(true);
    const d = lookDelta(old as never, 'network', 2026)!;
    expect(d.long).toBeGreaterThan(1);
    expect(d.kg).toBeLessThan(0);
    // The 787 was built with coloured light: only the covers count.
    expect(lookDelta(state.aircraft.A1!, 'network', 2026)!.long).toBeLessThan(0.1);
  });
});
