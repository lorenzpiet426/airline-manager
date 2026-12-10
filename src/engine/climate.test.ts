// Phase 12.2: climate costs (EU/UK ETS, CORSIA, SAF) and passenger taxes.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import { getAircraftType } from '../data/aircraft';
import type { Airport, Country } from '../data/types';
import { economyCabin } from './cabins';
import {
  benchmarkFreeShare,
  buyPermits,
  carbonUsd,
  climateDailyStep,
  flightClimate,
  freeShareOf,
  fx2024,
  realCarbonPrices,
  safMandate,
  schemeOf,
  taxDemandFactor,
  taxUsd,
  ticketTaxes,
} from './climate';
import { applyCommand } from './commands';
import { routeWeek } from './economics';
import { createGame } from './game';
import { buildRealAirlines } from './realAirlines';
import { simTime, toDate } from './time';
import { buildEngineWorld } from './world';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const ap = (id: string) => world.airportById.get(id)!;
const km = (a: string, b: string) => {
  const x = ap(a);
  const y = ap(b);
  const r = Math.PI / 180;
  return 6371 * Math.acos(Math.sin(x.lat * r) * Math.sin(y.lat * r) + Math.cos(x.lat * r) * Math.cos(y.lat * r) * Math.cos((x.lon - y.lon) * r));
};
const t = (y: number, m: number, d = 15) => simTime(y, m, d);

function startup(time = t(2026, 3, 2)) {
  const state = createGame({ seed: 5, startYear: 2026, startTime: time, timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
  const r = applyCommand(state, world, {
    type: 'FoundAirline',
    payload: { name: 'Danube Air', iata: 'D8', icao: 'DNF', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 75_000_000, controller: 'human' },
  }) as { ok: true; id: string };
  return { state, airlineId: r.id, airline: state.airlines[r.id]! };
}

describe('climate costs and ticket taxes (12.2)', () => {
  it('schemes by route and year: EU ETS inside Europe, UK ETS from the UK, CORSIA between taking-part states', () => {
    expect(schemeOf(ap('LOWW'), ap('EDDF'), t(2011, 6))).toBeNull();
    expect(schemeOf(ap('LOWW'), ap('EDDF'), t(2013, 6))).toBe('euEts');
    expect(schemeOf(ap('LOWW'), ap('EGLL'), t(2019, 6))).toBe('euEts');
    expect(schemeOf(ap('EGLL'), ap('LOWW'), t(2022, 6))).toBe('ukEts');
    expect(schemeOf(ap('LOWW'), ap('EGLL'), t(2022, 6))).toBe('euEts');
    expect(schemeOf(ap('LOWW'), ap('KJFK'), t(2019, 6))).toBeNull();
    expect(schemeOf(ap('LOWW'), ap('KJFK'), t(2025, 6))).toBe('corsia');
    expect(schemeOf(ap('LOWW'), ap('ZBAA'), t(2025, 6))).toBeNull();
    expect(schemeOf(ap('LOWW'), ap('ZBAA'), t(2027, 6), world.countries)).toBe('corsia');
    // Prices: real yearly averages.
    expect(realCarbonPrices(t(2024, 7, 1)).euaEur).toBeCloseTo(64.8, 0);
    expect(realCarbonPrices(t(2010, 7, 1)).euaEur).toBe(0);
    // SAF mandate at EU and UK airports from 2025.
    expect(safMandate(ap('LOWW'), t(2024, 6))).toBe(0);
    expect(safMandate(ap('LOWW'), t(2026, 6))).toBe(0.02);
    expect(safMandate(ap('LOWW'), t(2031, 6))).toBe(0.06);
    expect(safMandate(ap('KJFK'), t(2031, 6))).toBe(0);
    expect(safMandate(ap('EGLL'), t(2030, 1, 1))).toBeCloseTo(0.1, 2);
  });

  it('free permits for airlines flying by 2010 only, falling to none in 2026; costs per flight', () => {
    expect(benchmarkFreeShare(t(2023, 6))).toBeCloseTo(0.42);
    expect(benchmarkFreeShare(t(2026, 6))).toBe(0);
    const { state, airline } = startup(t(2024, 3, 4));
    expect(freeShareOf(state, airline)).toBe(0);
    expect(freeShareOf(state, { ...airline, realId: 'AUA' })).toBeCloseTo(0.3);
    const prices = carbonUsd(realCarbonPrices(t(2026, 6)), fx2024);
    // An A320 from Vienna to Frankfurt (≈ 3.3 t of fuel): ≈ 10 t CO2 at ≈ €73 + SAF premium on 2 % of the fuel.
    const c = flightClimate(ap('LOWW'), ap('EDDF'), 3300, t(2026, 6), prices, 0.75, { free: 0, safExtra: 0 });
    expect(c.co2).toBeCloseTo(10.43, 1);
    expect(c.ets).toBeGreaterThan(700);
    expect(c.ets).toBeLessThan(950);
    expect(c.saf).toBeGreaterThan(80);
    expect(c.saf).toBeLessThan(110);
    const extra = flightClimate(ap('LOWW'), ap('EDDF'), 3300, t(2026, 6), prices, 0.75, { free: 0, safExtra: 0.1 });
    expect(extra.saf).toBeGreaterThan(5 * c.saf);
  });

  it('ticket taxes by country, date, distance and cabin', () => {
    const fx = fx2024;
    const tax = (a: string, b: string, when: number, premium = false, fare = 200) => taxUsd(ticketTaxes(ap(a), ap(b), km(a, b), premium, when, fare, fx));
    // Austria: €12, under 350 km €30; nothing before April 2011.
    expect(tax('LOWW', 'EDDF', t(2026, 6))).toBeCloseTo(12 / fx('EUR'), 1);
    expect(tax('LOWW', 'LOWS', t(2026, 6))).toBeCloseTo(30 / fx('EUR'), 1);
    expect(tax('LOWW', 'EDDF', t(2010, 6))).toBe(0);
    // Germany: cut back on 1 July 2026.
    expect(tax('EDDF', 'LOWW', t(2026, 6))).toBeCloseTo(15.53 / fx('EUR'), 1);
    expect(tax('EDDF', 'LOWW', t(2026, 8))).toBeCloseTo(13.03 / fx('EUR'), 1);
    expect(tax('EDDF', 'KJFK', t(2026, 8))).toBeCloseTo(59.43 / fx('EUR') + 22.9, 1);
    // UK: band A £15 / premium £32; to New York band B; plus the US arrival tax on the way in.
    expect(tax('EGLL', 'LOWW', t(2026, 6))).toBeCloseTo(15 / fx('GBP'), 1);
    expect(tax('EGLL', 'LOWW', t(2026, 6), true)).toBeCloseTo(32 / fx('GBP'), 1);
    expect(tax('EGLL', 'KJFK', t(2026, 6))).toBeCloseTo(102 / fx('GBP') + 22.9, 0);
    // US domestic: 7.5 % of the fare + segment and security fees.
    expect(tax('KJFK', 'KLAX', t(2026, 6), false, 300)).toBeCloseTo(0.075 * 300 + 10.9, 1);
    // Sweden abolished its tax in July 2025.
    expect(tax('ESSA', 'EDDF', t(2024, 6))).toBeGreaterThan(5);
    expect(tax('ESSA', 'EDDF', t(2025, 8))).toBe(0);
    // Travellers: same tax as in 2024 → no change; Germany's cut and Sweden's end → more travellers, leisure most.
    const f = (a: string, b: string, when: number, seg: 'business' | 'leisure') => taxDemandFactor(ap(a), ap(b), km(a, b), when, 150, 1, fx, seg);
    expect(f('LOWW', 'EDDF', t(2026, 6), 'leisure')).toBeCloseTo(1, 5);
    expect(f('EDDF', 'LOWW', t(2026, 8), 'leisure')).toBeGreaterThan(1.01);
    expect(f('ESSA', 'EDDF', t(2025, 8), 'leisure')).toBeGreaterThan(f('ESSA', 'EDDF', t(2025, 8), 'business'));
    expect(f('EHAM', 'LOWW', t(2026, 6), 'leisure')).toBeLessThan(1);
  });

  it('routes pay climate costs; a new airline without free permits pays more; permits bought ahead cover them', () => {
    const { state, airlineId, airline } = startup(t(2024, 3, 4));
    const type = getAircraftType('A320');
    const plan = { type, seats: 180, cabin: economyCabin(type, 180), frequency: 14, fareFactor: 1, ageYears: 8, rampUp: 1 };
    const date = toDate(t(2024, 6));
    const old = routeWeek(world, ap('LOWW'), ap('EDDF'), plan, date);
    const mine = routeWeek(world, ap('LOWW'), ap('EDDF'), plan, date, { climate: { free: freeShareOf(state, airline), safExtra: 0 } });
    expect(old.costs.climate).toBeGreaterThan(0);
    expect(mine.costs.climate).toBeGreaterThan(old.costs.climate * 1.3);
    expect(mine.climateDetail!.euTonnes).toBeGreaterThan(100);
    // Long-haul to the US: CORSIA from 2024, a few dollars a flight.
    const wide = getAircraftType('B789');
    const lh = routeWeek(world, ap('LOWW'), ap('KJFK'), { type: wide, seats: 290, cabin: economyCabin(wide, 290), frequency: 7, fareFactor: 1, ageYears: 5, rampUp: 1 }, toDate(t(2025, 6)));
    expect(lh.climateDetail!.corsia).toBeGreaterThan(0);
    expect(lh.climateDetail!.ets).toBe(0);
    // Permits: bought at today's price + 1 %, used against the day's EU tonnes.
    const cash = airline.cash.amount;
    expect(buyPermits(state, airlineId, 50)).toBe('tonnesInvalid');
    expect(buyPermits(state, airlineId, 1000)).toBeNull();
    expect(airline.cash.amount).toBeLessThan(cash - 1000 * 60);
    airline.climate!.euTonnesDue = 400;
    climateDailyStep(state);
    expect(airline.climate!.permits).toBeCloseTo(600);
    // Voluntary SAF: 0 … 20 %.
    expect(applyCommand(state, world, { type: 'SetSaf', airlineId, payload: { share: 0.3 } })).toMatchObject({ ok: false, error: 'safInvalid' });
    expect(applyCommand(state, world, { type: 'SetSaf', airlineId, payload: { share: 0.05 } }).ok).toBe(true);
    const green = routeWeek(world, ap('LOWW'), ap('EDDF'), plan, date, { climate: { free: 0, safExtra: 0.05 } });
    expect(green.climateDetail!.saf).toBeGreaterThan(mine.climateDetail!.saf);
  });
});
