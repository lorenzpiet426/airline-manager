// Real passenger numbers on the world's busy routes (2026-12-27, routes-busiest.json).
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import btsJson from '../data/generated/routes-bts.json';
import busiestJson from '../data/generated/routes-busiest.json';
import type { Airport, Country } from '../data/types';
import { competitorsOn, market } from './economics';
import { buildRealAirlines } from './realAirlines';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson, undefined, btsJson as never, undefined, busiestJson as never);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const at = (iata: string) => [...world.airportById.values()].find((a) => a.iata === iata)!;

describe('busy routes', () => {
  it('lists each pair once, between known airports, and none that Eurostat or the US sample measured', () => {
    const seen = new Set<string>();
    for (const [a, b, weekly] of busiestJson.routes as [string, string, number, number][]) {
      expect(a < b && !seen.has(a + b), `${a}-${b}`).toBe(true);
      seen.add(a + b);
      expect(world.airportById.has(a) && world.airportById.has(b)).toBe(true);
      expect(weekly).toBeGreaterThan(100);
      expect(weekly).toBeLessThan(150_000);
      expect(real.observedWeeklyPax(a, b)).toBeNull();
    }
    expect(seen.size).toBeGreaterThan(1200);
  });

  // [route, real passengers a year in millions]
  it.each([['CJU', 'GMP', 13.2], ['HND', 'CTS', 9.0], ['SYD', 'MEL', 8.1], ['LHR', 'JFK', 3.2], ['MEX', 'CUN', 3.2], ['BOG', 'MDE', 3.6]] as const)('%s–%s has about its real travellers and enough seats', { timeout: slow(20_000) }, (a, b, real_) => {
    const [A, B] = [at(a), at(b)];
    const m = market(world, A, B);
    expect(m.counted).toBeGreaterThan(0);
    expect(m.annualPax / 1e6).toBeGreaterThan(real_ * 0.65);
    expect(m.annualPax / 1e6).toBeLessThan(real_ * 1.3);
    const flights = competitorsOn(world, A, B)!.reduce((n, c) => n + c.weekly, 0);
    // At 130–300 seats an aircraft.
    expect(flights * 300).toBeGreaterThan(m.counted!);
    expect(flights * 130).toBeLessThan(m.counted! * 2.2);
  });

  it('leaves routes without counted numbers to the model', () => {
    expect(market(world, at('VIE'), at('LHR')).counted).toBeUndefined();
    expect(market(world, at('JED'), at('RUH')).counted).toBeUndefined();
  });
});
