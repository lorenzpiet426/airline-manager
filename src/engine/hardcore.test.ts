// Phase 12.4: Hardcore realism sub-models.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import { AIRPORT_CHARGES } from '../data/hardcore';
import { getAircraftType } from '../data/aircraft';
import type { Airport, Country } from '../data/types';
import { economyCabin } from './cabins';
import { applyCommand } from './commands';
import { routeWeek, totalCosts } from './economics';
import { createGame } from './game';
import { enRouteUsd, hardcoreOf, kmByZone, localFactor, payloadShare, taxMonthEnd, taxRate } from './hardcore';
import { buildRealAirlines } from './realAirlines';
import { emptyPnl } from './state';
import { simTime, toDate } from './time';
import { buildEngineWorld } from './world';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const ap = (id: string) => world.airportById.get(id)!;
const t = (y: number, m: number, d = 15) => simTime(y, m, d);

describe('Hardcore realism (12.4)', () => {
  it('route charges country by country (EUROCONTROL formula)', () => {
    const zones = kmByZone(world, ap('LOWW'), ap('EGLL'));
    expect(zones.get('AT')).toBeGreaterThan(50);
    expect(zones.get('DE')).toBeGreaterThan(300);
    expect(zones.get('GB')).toBeGreaterThan(50);
    const a320 = getAircraftType('A320');
    const vieLhr = enRouteUsd(world, a320, ap('LOWW'), ap('EGLL'));
    expect(vieLhr).toBeGreaterThan(800);
    expect(vieLhr).toBeLessThan(1600);
    // Within the USA no en-route charges; a Swiss flight costs more per km than a Spanish one.
    expect(enRouteUsd(world, a320, ap('KJFK'), ap('KORD'))).toBe(0);
    const perKm = (a: string, b: string) => enRouteUsd(world, a320, ap(a), ap(b)) / [...kmByZone(world, ap(a), ap(b)).values()].reduce((s, x) => s + x, 0);
    expect(perKm('LSZH', 'LSGG')).toBeGreaterThan(perKm('LEMD', 'LEBL'));
  });

  it('ground costs follow the local currency', () => {
    expect(localFactor('EUR', { fx: { EUR: 1, USD: 1.2 }, fxRef: { EUR: 1, USD: 1.1 } })).toBeCloseTo(1.2 / 1.1);
    expect(localFactor('USD', { fx: { EUR: 1, USD: 1.2 }, fxRef: { EUR: 1, USD: 1.1 } })).toBe(1);
  });

  it('payload limits at hot and high airports and at the edge of the range', () => {
    const a320 = getAircraftType('A320');
    expect(payloadShare(a320, ap('LOWW'), 1000, 0)).toBe(1);
    // A high, hot airport with a short runway (like La Paz or Toluca): a full A320 can't take off.
    const high = { ...ap('MMMX'), elevationFt: 8000, lat: 15, runways: [{ lengthM: 2200, surface: 'hard' }] } as unknown as Airport;
    const mex = payloadShare(a320, high, 2500, 5);
    expect(mex).toBeLessThan(1);
    expect(mex).toBeGreaterThanOrEqual(0.6);
    expect(payloadShare(a320, ap('LOWW'), a320.rangeKm * 0.98, 0)).toBeLessThan(1);
  });

  it('about the same costs on average as Realistic, but airports differ more', () => {
    const type = getAircraftType('A20N');
    const plan = { type, seats: 180, cabin: economyCabin(type, 180), frequency: 7, fareFactor: 1, ageYears: 5, rampUp: 1 };
    const date = toDate(t(2026, 5));
    const hc = { hardcore: { fx: { EUR: 1, USD: 1.08 }, fxRef: { EUR: 1, USD: 1.08 } } };
    const ratios: number[] = [];
    const dests = [...Object.keys(AIRPORT_CHARGES).filter((id) => id !== 'LOWW'), 'LIPZ', 'LROP', 'LBSF', 'LDZA', 'EPKK', 'LTAI', 'GCLP', 'LEMG', 'LFMN', 'EDDS'];
    for (const id of dests) {
      const to = world.airportById.get(id);
      if (!to) continue;
      const km = Math.hypot(to.lat - 48, to.lon - 16) * 90;
      if (km > 3200) continue;
      const a = routeWeek(world, ap('LOWW'), to, plan, date);
      const b = routeWeek(world, ap('LOWW'), to, plan, date, hc);
      const ground = (w: typeof a) => w.costs.airport + w.costs.handling + w.costs.navigation + w.costs.fuel;
      ratios.push(ground(b) / ground(a));
      expect(totalCosts(b.costs)).toBeGreaterThan(0);
    }
    const mean = ratios.reduce((s, x) => s + x, 0) / ratios.length;
    expect(ratios.length).toBeGreaterThan(20);
    expect(mean).toBeGreaterThan(0.9);
    expect(mean).toBeLessThan(1.1);
    expect(Math.max(...ratios) - Math.min(...ratios)).toBeGreaterThan(0.05);
  });

  it('corporate tax at each month end, losses carried forward', () => {
    expect(taxRate('AT', 2026)).toBe(0.23);
    expect(taxRate('US', 1985)).toBe(0.46);
    const state = createGame({ seed: 2, startYear: 2026, startTime: t(2027, 1, 1), timeMode: 'weekly', realism: 'hardcore', scheduling: 'detailed' });
    const r = applyCommand(state, world, {
      type: 'FoundAirline',
      payload: { name: 'Taxed Air', iata: 'T9', icao: 'TXA', primary: '#000000', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 75_000_000, controller: 'human' },
    }) as { ok: true; id: string };
    expect(hardcoreOf(state).hardcore).toBeDefined();
    const fin = state.finance[r.id]!;
    const cash = () => state.airlines[r.id]!.cash.amount;
    // January: a profit of 1 m → 23 % tax at the 1 February month end.
    fin.month.lines = { ...emptyPnl(), revenue: 1_000_000 };
    state.time = t(2027, 2, 1) - 0;
    const before = cash();
    taxMonthEnd(state, world);
    expect(before - cash()).toBe(230_000);
    // A loss in the next month gives part of it back within the year.
    fin.months.push(fin.month);
    fin.month = { ...fin.month, start: t(2027, 2, 1), lines: { ...emptyPnl(), revenue: 0, overhead: 600_000 } };
    state.time = t(2027, 3, 1);
    taxMonthEnd(state, world);
    expect(state.airlines[r.id]!.tax!.booked).toBe(92_000);
  });
});
