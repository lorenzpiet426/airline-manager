// The automatic world check (2026-12-11): 49 big airlines on every continent, each flying its real network for a model
// year (the AI's view: four sample months, margin before overheads, ≈ 3 % of revenue). Each was fitted to its reports in
// the realism sessions (docs/DATA_SOURCES.md, "World check"). The ranges are today's model values with wide room
// (passengers × 0.8 … 1.25, load factor ± 0.08, margin ± 6 points), so a later change that quietly breaks an airline,
// a country or a region fails here. When a change moves an airline on purpose (a new fit), update its row and say why
// in DATA_SOURCES.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import historyJson from '../data/generated/airline-history.json';
import btsJson from '../data/generated/routes-bts.json';
import winterJson from '../data/generated/routes-eurostat-winter.json';
import busiestJson from '../data/generated/routes-busiest.json';
import type { Airport, Country } from '../data/types';
import { evaluate } from './ai';
import { competitorsOn } from './economics';
import { createGame } from './game';
import { buildRealAirlines } from './realAirlines';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson, historyJson as never, btsJson as never, winterJson, busiestJson as never);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const state = createGame({ seed: 1, startYear: 2026, timeMode: 'realtime', realism: 'realistic', scheduling: 'simple' });

/** An airline's model year: its real network in four sample months (January, April, July, October 2025). */
function year(id: string) {
  const airline = real.byId.get(id);
  if (!airline) throw new Error(`${id} missing from the airline data`);
  const t = { revenue: 0, profit: 0, pax: 0, ask: 0, rpk: 0 };
  for (const month of [0, 3, 6, 9]) {
    const date = new Date(Date.UTC(2025, month, 15));
    for (const r of real.routesOf(id)) {
      const A = world.airportById.get(r.a);
      const B = world.airportById.get(r.b);
      if (!A || !B) continue;
      const me = competitorsOn(world, A, B)?.find((c) => c.airlineId === id);
      if (!me) continue;
      const e = evaluate(world, state, airline, A, B, me.weekly, me.fareFactor, undefined, date, false);
      if (!e) continue;
      t.revenue += e.revenue;
      t.profit += e.profit;
      t.pax += e.pax;
      t.ask += e.seats * e.km;
      t.rpk += e.pax * e.km;
    }
  }
  return { paxM: (t.pax * 52) / 4 / 1e6, loadFactor: t.rpk / t.ask, margin: t.profit / t.revenue };
}

/**
 * [airline, model passengers (m a year), load factor, margin before overheads] as fitted on 2026-12-11, with the real
 * figures they were fitted to (2024 or the fiscal year ending in 2025; margins = operating margin, to which the model adds
 * ≈ 3 points of overheads). Known gaps are kept as they are and named.
 */
const BASELINE: [string, number, number, number, string][] = [
  // Europe
  ['AUA', 15.6, 0.75, 0.144, 'Austrian: 14.6 m, LF 0.81, 3.1 % (the AI view runs high; the player takeover is fitted)'],
  ['DLH', 48.4, 0.76, 0.14, 'Lufthansa brand'],
  ['RYR', 191.3, 0.86, 0.137, 'Ryanair FY25: ≈ 200 m, LF 0.94, ≈ 11 %'],
  ['WZZ', 67.6, 0.8, 0.082, 'Wizz Air FY25: ≈ 63 m'],
  ['EZY', 92.3, 0.87, 0.141, 'easyJet FY24: ≈ 90 m'],
  ['BAW', 42.3, 0.76, 0.065, 'British Airways (low: UK routes unmeasured)'],
  ['AFR', 36.2, 0.76, 0.106, 'Air France'],
  ['KLM', 30.5, 0.7, 0.11, 'KLM'],
  ['THY', 58.5, 0.75, 0.127, 'Turkish Airlines'],
  // Middle East and Africa
  ['UAE', 56.1, 0.77, 0.046, 'Emirates FY25: 53.7 m, ≈ +15 … 20 % (known gap: too low)'],
  ['QTR', 40.7, 0.73, 0.06, 'Qatar: ≈ 43 m, ≈ +12 % (known gap: too low)'],
  ['ETH', 22.1, 0.73, 0.094, 'Ethiopian FY24: ≈ 17 m, profitable'],
  ['SAA', 1.8, 0.6, 0.077, 'South African Airways FY 2024/25: +3.8 % operating, load factor ≈ 65 %'],
  // Asia
  ['SIA', 25.6, 0.81, 0.134, 'Singapore Airlines: ≈ 24 m without Scoot'],
  ['TGW', 18.2, 0.93, 0.038, 'Scoot FY 2024/25: 12.9 m, LF 0.88, ≈ +1 % (South-East Asian fares, 2026-12-23; known gap: too many passengers)'],
  ['HVN', 22.8, 0.76, 0.096, 'Vietnam Airlines 2024: ≈ +7 %'],
  ['CEB', 19.3, 0.91, 0.115, 'Cebu Pacific 2024: ≈ +9 %'],
  ['CPA', 24.6, 0.71, 0.113, 'Cathay Pacific 2024: 22.8 m, LF 0.83, ≈ +10 % (2026-12-23: Hong Kong fitted to its airport; known gap: load factor)'],
  ['ANA', 39.2, 0.85, 0.151, 'ANA brand: ≈ 42 m'],
  ['JAL', 33.4, 0.83, 0.134, 'Japan Airlines'],
  ['KAL', 28.5, 0.8, 0.154, 'Korean Air'],
  ['CCA', 125.4, 0.86, -0.039, 'Air China (China network fares × 0.75, China demand fit): 2024 ≈ 0 %'],
  ['CSN', 163.8, 0.88, 0.023, 'China Southern: 2024 ≈ −1 %'],
  ['CES', 182.1, 0.9, 0.027, 'China Eastern: 2024 ≈ −3 %'],
  ['CQH', 44.8, 0.96, 0.147, 'Spring Airlines: ≈ 12 %'],
  ['IGO', 115.8, 0.85, 0.102, 'IndiGo FY25: ≈ 118 m, LF 0.86'],
  ['AIC', 41.4, 0.79, -0.039, 'Air India incl. Vistara FY25: −6.5 %'],
  ['THA', 14.0, 0.62, 0.193, 'Thai Airways: 16.1 m, LF 0.79, EBIT 22.1 %'],
  ['AIQ', 20.9, 0.96, 0.132, 'Thai AirAsia'],
  ['VJC', 30.6, 0.87, 0.033, 'VietJet: 25.9 m'],
  ['GIA', 13.3, 0.64, -0.064, 'Garuda Indonesia (real 11.4 m; 2026-12-22: Semarang, Padang, Solo … connected again; known gap: loses money)'],
  ['LNI', 13.7, 0.68, -0.019, 'Lion Air (2026-12-22: Semarang, Padang, Solo … connected again)'],
  // Oceania
  ['QFA', 24.8, 0.62, 0.155, 'Qantas brand: ≈ 28 m (2026-12-27: real passenger numbers on the busy routes)'],
  ['JST', 21.6, 0.9, 0.167, 'Jetstar (2026-12-27: real passenger numbers on the busy routes)'],
  ['VOZ', 23.5, 0.84, 0.142, 'Virgin Australia: 20.7 m, LF 0.85, ≈ +11 % (2026-12-30: its own fare level)'],
  ['VIR', 4.8, 0.5, -0.053, 'Virgin Atlantic: ≈ 5.6 m (known gap: half empty; 1.2 m before the real numbers of the London routes)'],
  // Latin America
  ['AZU', 28.3, 0.86, 0.104, 'Azul: ≈ 30 m, ≈ $115 a passenger (Brazil fare and fuel fit)'],
  ['GLO', 28.3, 0.86, 0.195, 'GOL: ≈ 29 m'],
  ['TAM', 34.7, 0.74, 0.181, 'LATAM Brasil'],
  ['CMP', 14.0, 0.77, 0.17, 'Copa: ≈ 14 m'],
  ['AMX', 22.5, 0.76, 0.165, 'Aeroméxico: ≈ 25 m'],
  // North America
  ['DAL', 125.0, 0.72, 0.165, 'Delta (above its ≈ 11 %)'],
  ['UAL', 132.4, 0.74, 0.188, 'United (known gap: above its ≈ 9 %)'],
  ['AAL', 121.6, 0.71, 0.133, 'American'],
  ['SWA', 120.5, 0.81, 0.038, 'Southwest: ≈ 140 m, 1.2 %'],
  ['JBU', 32.6, 0.87, -0.031, 'JetBlue: ≈ −1 %'],
  ['FFT', 47.0, 0.89, 0.005, 'Frontier: ≈ 38 m, ≈ 2 % (known gap: too many passengers)'],
  ['AAY', 14.2, 0.55, 0.105, 'Allegiant: 16.8 m, LF 0.84, 7.7 % (known gap: load factor)'],
  ['ACA', 28.5, 0.69, 0.16, 'Air Canada: ≈ 47 m incl. regional partners (2026-12-30: Canada fitted to its airports; known gaps: too few passengers, too profitable)'],
];

describe('world check: big airlines stay near their fitted results', () => {
  it.each(BASELINE)('%s', (id, paxM, loadFactor, margin) => {
    const y = year(id);
    expect(y.paxM, 'passengers (m a year)').toBeGreaterThan(paxM * 0.8);
    expect(y.paxM, 'passengers (m a year)').toBeLessThan(paxM * 1.25);
    expect(y.loadFactor, 'load factor').toBeGreaterThan(loadFactor - 0.08);
    expect(y.loadFactor, 'load factor').toBeLessThan(loadFactor + 0.08);
    expect(y.margin, 'margin before overheads').toBeGreaterThan(margin - 0.06);
    expect(y.margin, 'margin before overheads').toBeLessThan(margin + 0.06);
  }, slow(600_000));
});
