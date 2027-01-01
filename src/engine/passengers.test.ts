// Follow a passenger (2027-01-01): made-up people whose trips, seats, prices and ratings come from the real flight.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import type { Airport, Country } from '../data/types';
import { passengerName } from '../data/passengers';
import { advance } from './advance';
import { applyCommand } from './commands';
import { knownFlights } from './delays';
import { createGame } from './game';
import { passengerOn, passengersOn, reviewsOf } from './passengers';
import { ratingOf } from './reputation';
import type { Aircraft, GameState } from './state';
import { MINUTES_PER_DAY } from './time';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);

function flown() {
  const state = createGame({ seed: 11, startYear: 2026, timeMode: 'weekly', realism: 'realistic', scheduling: 'simple' });
  const id = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'People Air', iata: 'P7', icao: 'PPL', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } }) as { id: string }).id;
  const me = state.airlines[id]!;
  delete me.crew;
  const cabin = [{ cls: 'J', product: 'euro', pitch: 31, seats: 20 }, { cls: 'Y', product: 'economy', pitch: 30, seats: 144 }] as Aircraft['cabin'];
  state.aircraft.A1 = { id: 'A1', typeId: 'A320', airlineId: id, registration: 'OE-LAA', builtYear: 2018, seats: 164, cabin, status: 'active', deliveryAt: state.time, locationId: 'LOWW' } as Aircraft;
  for (const destinationId of ['EDDF', 'LEMD']) expect(applyCommand(state, world, { type: 'OpenRoute', airlineId: id, payload: { destinationId, aircraftId: 'A1', frequency: 7, fareFactor: 1 } } as never)).toMatchObject({ ok: true });
  advance(state, world, state.time + 75 * MINUTES_PER_DAY);
  return { state, me };
}
const flightsOf = (state: GameState) => knownFlights(state).filter((f) => f.econ && f.econ.pax > 20);

describe('passengers of a flight', () => {
  it('are the same every time, sit in real seats and paid real fares; their ratings add up to the reputation', { timeout: slow(60_000) }, () => {
    const { state, me } = flown();
    const before = JSON.stringify(state);
    const f = flightsOf(state)[0]!;
    const list = passengersOn(state, world, me, f, 30);
    expect(list.length).toBeGreaterThan(10);
    expect(passengersOn(state, world, me, f, 30)).toEqual(list);
    expect(passengerOn(state, world, me, f, 3)).toEqual(list[3]);
    expect(passengerOn(state, world, me, f, 9999)).toBeNull();
    for (const p of list) {
      expect(f.econ!.classes[p.cls]!.pax).toBeGreaterThan(0);
      expect([1, 2, 3, 4, 5]).toContain(p.stars);
      expect(p.stages[0]!.id).toBe('booked');
      // European business keeps its middle seats free.
      if (p.cls === 'J') expect(p.seat!.place).not.toBe('middle');
      if (p.seat) expect('ABCDEF').toContain(p.seat.letter);
      expect(p.stages.at(-1)!.mood).toBe(p.rating);
    }
    const fares = list.filter((p) => p.cls === 'Y' && p.fare).map((p) => p.fare!.price);
    const mean = f.econ!.classes.Y!.revenue / f.econ!.classes.Y!.pax;
    expect(Math.min(...fares)).toBeLessThanOrEqual(mean * 1.05);
    expect(Math.max(...fares)).toBeGreaterThanOrEqual(mean * 0.95);

    const r = reviewsOf(state, world, me, 400)!;
    expect(r.stars.reduce((a, b) => a + b, 0)).toBe(r.list.length);
    const week = Object.values(state.reputation[me.id]!.lastWeek).filter((e) => e!.pax > 0);
    const game = week.reduce((n, e) => n + e!.pax * ratingOf(e!), 0) / week.reduce((n, e) => n + e!.pax, 0);
    expect(Math.abs(r.mean - game)).toBeLessThan(6);
    // Looking at people changes nothing.
    expect(JSON.stringify(state)).toBe(before);
  });

  it('remember a cancelled or very late flight', { timeout: slow(60_000) }, () => {
    const { state, me } = flown();
    const f = flightsOf(state)[0]!;
    const fine = passengersOn(state, world, me, { ...f, arrDelay: 0, depDelay: 0 }, 20);
    const late = passengersOn(state, world, me, { ...f, arrDelay: 200, depDelay: 200, cause: 'airline' }, 20);
    const gone = passengersOn(state, world, me, { ...f, status: 'cancelled', reason: 'technical', econ: undefined, pax: 90 }, 20);
    const mean = (l: typeof fine) => l.reduce((n, p) => n + p.rating, 0) / l.length;
    expect(mean(late)).toBeLessThan(mean(fine) - 10);
    expect(mean(gone)).toBeLessThan(mean(late));
    expect(late.filter((p) => p.bad.some((v) => v.topic === 'delay' && v.n === 200)).length).toBeGreaterThan(15);
    expect(gone.every((p) => p.bad[0]?.topic === 'cancelled')).toBe(true);
  });

  it('have names from where they live', () => {
    expect(passengerName('JP', 0, 0)).toBe('Haruto Sato');
    expect(passengerName('AT', 0, 0)).toBe('Anna Gruber');
    for (const c of ['TR', 'IN', 'BR', 'XX']) expect(passengerName(c, 0.999, 0.999)).not.toContain('undefined');
  });
});
