// Costs at home and Canada's travel, fitted to real figures (2026-12-30).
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
import { getAircraftType } from '../data/aircraft';
import { homeCosts } from '../data/homeCosts';
import { slow } from '../testing/slow';
import { salesCost } from './businessModel';
import { crewCostPerBlockHourUsd } from './crews';
import { market, overheadPerDayUsd, PILOT_COST_USD, routeWeek, wageFactor } from './economics';
import { buildRealAirlines } from './realAirlines';
import type { Airline } from './state';
import { buildEngineWorld } from './world';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson, historyJson as never, btsJson as never, winterJson, busiestJson as never);
const world = buildEngineWorld(airportsJson as never, countriesJson as never, real);
const airport = (iata: string) => [...world.airportById.values()].find((a) => a.iata === iata)!;

describe('costs at home', () => {
  it('pays American and Australian crews about what they really earn', () => {
    const pilot = (c: string) => PILOT_COST_USD.short * wageFactor(world, c) * homeCosts(c).pilots;
    expect(pilot('US')).toBeGreaterThan(232_000); // the median wage alone (BLS, May 2025)
    expect(pilot('US')).toBeLessThan(300_000);
    expect(pilot('AU')).toBeGreaterThan(155_000);
    expect(pilot('AT')).toBeCloseTo(PILOT_COST_USD.short, -4);
    const hour = (hub: string) => crewCostPerBlockHourUsd(world, { hubId: airport(hub).id } as Airline, getAircraftType('A20N'), 180, undefined, airport(hub).id);
    expect(hour('BOS') / hour('VIE')).toBeGreaterThan(1.5);
  });

  it('has a dearer head office in the US, and Vienna unchanged', () => {
    expect(overheadPerDayUsd(world, 'US', 10) / wageFactor(world, 'US')).toBeCloseTo((overheadPerDayUsd(world, 'AT', 10) / wageFactor(world, 'AT')) * 1.7, 3);
  });

  it("counts Australia's ground staff only for airlines the player runs", () => {
    const type = getAircraftType('A20N');
    const plan = { type, seats: 180, frequency: 14, fareFactor: 0.8, ageYears: 5, rampUp: 1 };
    const week = (climate: boolean) => routeWeek(world, airport('SYD'), airport('ADL'), plan, new Date(Date.UTC(2026, 6, 15)), climate ? { climate: { free: 0, safExtra: 0 } } : {});
    expect(week(true).costs.handling / week(false).costs.handling).toBeCloseTo(1.3, 1);
    // Maintenance too: after Rex's Boeing 737 company.
    expect(week(true).costs.maintenance / week(false).costs.maintenance).toBeCloseTo(1.5, 2);
  });

  it('makes selling tickets dearer in Australia, whatever the sales channel', () => {
    const at = (iata: string) => ({ hubId: airport(iata).id }) as Airline;
    expect(salesCost(world, at('SYD')) - salesCost(world, at('VIE'))).toBeCloseTo(0.03, 6);
    expect(salesCost(world, at('BOS'))).toBe(salesCost(world, at('VIE')));
  });
});

describe('travel in Canada', () => {
  it('is near the real airport totals of 2024', () => {
    const sum = { home: 0, us: 0 };
    const at: Record<string, number> = {};
    for (const a of world.airportById.values()) {
      if (a.country !== 'CA') continue;
      const seen = new Set<string>();
      for (const r of real.routesAt(a.id)) {
        const o = r.a === a.id ? r.b : r.a;
        const b = world.airportById.get(o);
        if (!b || seen.has(o)) continue;
        seen.add(o);
        const m = market(world, a, b).annualPax / 1e6;
        at[a.iata!] = (at[a.iata!] ?? 0) + m;
        if (b.country === 'CA') sum.home += m;
        if (b.country === 'US') sum.us += m;
      }
    }
    // Without passengers changing planes: a little below the reported 85.9 m and 31.8 m.
    expect(sum.home).toBeGreaterThan(58);
    expect(sum.home).toBeLessThan(86);
    expect(sum.us).toBeGreaterThan(20);
    expect(sum.us).toBeLessThan(32);
    expect(at.YYZ).toBeLessThan(46);
    expect(at.YVR).toBeGreaterThan(15);
    expect(at.YQB).toBeLessThan(2.5); // 1.7 m real, 7.2 m before the fit
  }, slow(60_000));
});
