// The market cycle (2026-12-09): aircraft on offer and job candidates change with the industry's ups and downs and
// with chance; a headhunter finds candidates for a fee.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import { getAircraftType } from '../data/aircraft';
import { MAX_CANDIDATES } from '../data/managers';
import type { Airport, Country } from '../data/types';
import { advance } from './advance';
import { applyCommand } from './commands';
import { createGame } from './game';
import { candidateOutlook } from './managers';
import { availability, rentFactor } from './marketCycle';
import { refreshMarket } from './market';
import { simTime } from './time';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);
const WEEK = 7 * 1440;

function game(seed: number, year = 2026, month = 3) {
  const state = createGame({ seed, startYear: year, startTime: simTime(year, month, 2), timeMode: 'weekly', realism: 'realistic', scheduling: 'simple' }, world);
  const r = applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Test Air', iata: 'T7', icao: 'TST', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 75_000_000, controller: 'human' } });
  return { state, airlineId: (r as { id: string }).id };
}

describe('market cycle', () => {
  it('aircraft are plentiful in downturns and scarce in the shortage; rents follow', () => {
    const at = (y: number, m: number) => availability(createGame({ seed: 1, startYear: y, startTime: simTime(y, m, 1), timeMode: 'weekly', realism: 'realistic', scheduling: 'simple' }, world));
    expect(at(2020, 9)).toBeGreaterThan(1.6);
    expect(at(2002, 6)).toBeGreaterThan(1.4);
    expect(at(2024, 6)).toBeLessThan(0.75);
    expect(at(2016, 6)).toBeGreaterThan(0.8);
    expect(rentFactor(at(2024, 6))).toBeGreaterThan(1.1);
    expect(rentFactor(at(2020, 9))).toBeLessThan(0.85);
  });

  it('the number of aircraft on offer changes from month to month, and with the cycle', () => {
    const { state } = game(3, 2026, 3);
    const sizes: number[] = [];
    for (let i = 0; i < 12; i++) {
      refreshMarket(state);
      sizes.push(state.market.offers.length + state.market.sales.length * 1000);
    }
    expect(new Set(sizes.map((n) => n % 1000)).size).toBeGreaterThan(3);
    expect(new Set(sizes.map((n) => Math.floor(n / 1000))).size).toBeGreaterThan(3);
    // 2020 (pandemic) against 2024 (shortage): many more offers, cheaper.
    const avg = (y: number, m: number) => {
      const g = game(5, y, m).state;
      let offers = 0;
      let rent = 0;
      for (let i = 0; i < 8; i++) {
        refreshMarket(g);
        offers += g.market.offers.length;
        const a = g.market.offers.filter((o) => getAircraftType(o.typeId).category === 'narrowbody');
        rent += a.reduce((n, o) => n + o.monthlyRent.amount / getAircraftType(o.typeId).lease.usdK, 0) / Math.max(1, a.length);
      }
      return { offers: offers / 8, rent: rent / 8 };
    };
    const slack = avg(2020, 9);
    const tight = avg(2024, 6);
    expect(slack.offers).toBeGreaterThan(tight.offers * 2);
    expect(tight.rent).toBeGreaterThan(slack.rent * 1.25);
  });

  it('job candidates come and go every week, differ between games and grow with the airline', () => {
    const a = game(11);
    const b = game(12);
    const names = (g: ReturnType<typeof game>) => g.state.airlines[g.airlineId]!.mgmt!.candidates.map((c) => c.name).sort().join();
    expect(names(a)).not.toBe(names(b));
    const counts: number[] = [];
    const ids = new Set<string>();
    for (let w = 0; w < 10; w++) {
      advance(a.state, world, a.state.time + WEEK);
      const c = a.state.airlines[a.airlineId]!.mgmt!.candidates;
      counts.push(c.length);
      for (const x of c) ids.add(x.id);
      for (const dept of new Set(c.map((x) => x.dept))) expect(c.filter((x) => x.dept === dept).length).toBeLessThanOrEqual(MAX_CANDIDATES);
      expect(c.every((x) => x.until! > a.state.time)).toBe(true);
    }
    expect(new Set(counts).size).toBeGreaterThan(2);
    expect(ids.size).toBeGreaterThan(counts[0]! * 1.5);
    // A big airline attracts more people.
    const airline = a.state.airlines[a.airlineId]!;
    const small = candidateOutlook(a.state, airline);
    for (let i = 0; i < 40; i++) a.state.aircraft[`X${i}`] = { ...Object.values(a.state.aircraft)[0]!, id: `X${i}`, airlineId: a.airlineId } as never;
    expect(candidateOutlook(a.state, airline)).toBeGreaterThan(small * 1.5);
  }, slow(60_000));

  it('a headhunter costs a fee now and brings good candidates in 4–8 weeks', () => {
    const { state, airlineId } = game(21);
    const airline = state.airlines[airlineId]!;
    const cash = airline.cash.amount;
    expect(applyCommand(state, world, { type: 'Headhunt', airlineId, payload: { dept: 'fleet' } }).ok).toBe(true);
    expect(applyCommand(state, world, { type: 'Headhunt', airlineId, payload: { dept: 'fleet' } })).toMatchObject({ ok: false, error: 'searchRunning' });
    expect(airline.cash.amount).toBeLessThan(cash - 30_000);
    advance(state, world, state.time + 9 * WEEK);
    const found = airline.mgmt!.candidates.filter((c) => c.headhunted);
    expect(found.length).toBeGreaterThanOrEqual(2);
    expect(found.every((c) => c.dept === 'fleet')).toBe(true);
    expect(state.messages.some((m) => m.kind === 'headhuntDone')).toBe(true);
    expect(airline.mgmt!.searches ?? []).toHaveLength(0);
  }, slow(60_000));
});
