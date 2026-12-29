// Gate contracts and own piers (2026-12-29, step 2 of the own airports).
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import type { Airport, Country } from '../data/types';
import { applyCommand } from './commands';
import { createGame } from './game';
import { buildRealAirlines } from './realAirlines';
import { balanceSheet } from './debt';
import { apronOf } from './apron';
import { gatesDailyStep, gatesSeasonStep, mostDealGates, mostPierGates, pierForecast, pierValue } from './gates';
import { gateCostUsdYear, gatesOf, hubGates } from './hub';
import { gateContractReview, pierReview, pierValueWeek } from './hubMgmt';
import { ensureMgmt } from './managers';
import { terminalPlan } from '../ui/airport/plan';
import { addMonths, MINUTES_PER_DAY, simTime } from './time';
import { buildEngineWorld } from './world';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);


const austrian = (seed = 5) => {
  const state = createGame({ seed, startYear: 2026, startTime: simTime(2026, 11, 2), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' }, world);
  const { id } = applyCommand(state, world, { type: 'TakeOverAirline', payload: { realId: 'AUA' } }) as { id: string };
  return { state, id, airline: state.airlines[id]! };
};
const VIE = 'LOWW';

describe('gates for years', () => {
  it('cost less, stay fixed, bind, and need enough departures', () => {
    const { state, id, airline } = austrian();
    const most = mostDealGates(state, world, airline, VIE);
    expect(most).toBeGreaterThan(5);
    const sign = (contact: number, years: 3 | 5 | 10) => applyCommand(state, world, { type: 'SignGateDeal', airlineId: id, payload: { airportId: VIE, contact, years } });
    expect(sign(most + 1, 5)).toMatchObject({ ok: false });
    const before = gateCostUsdYear(airline, VIE, state.time).rent;
    expect(sign(most, 5).ok).toBe(true);
    const rent = airline.gateDeals![0]!.rentUsd;
    expect(before - gateCostUsdYear(airline, VIE, state.time).rent).toBeCloseTo(most * rent * (1 / 0.9 - 1), -3);
    expect(sign(most - 1, 10)).toMatchObject({ ok: false, error: 'gateDealExists' });
    const g = gatesOf(airline, VIE)!;
    expect(applyCommand(state, world, { type: 'RentGates', airlineId: id, payload: { contact: most - 1, remote: g.remote + g.contact, airportId: VIE } })).toMatchObject({ ok: false });
    // Fewer flights: gates fall out of the contract at the next season.
    for (const f of Object.values(state.flights)) if (Number(f.id.slice(1)) % 2) delete state.flights[f.id];
    gatesSeasonStep(state, world);
    expect(airline.gateDeals![0]!.contact).toBeLessThan(most);
    const cash = airline.cash.amount;
    expect(applyCommand(state, world, { type: 'EndGateDeal', airlineId: id, payload: { airportId: VIE } }).ok).toBe(true);
    expect(airline.cash.amount).toBeLessThan(cash);
    expect(airline.gateDeals).toHaveLength(0);
  });

  it('a full airport takes back what stands empty', () => {
    const { state, airline } = austrian();
    airline.hubId = VIE;
    const g = gatesOf(airline, VIE)!;
    const need = hubGates(state, world, airline.id, VIE).peak;
    airline.gates = { contact: need + 10, remote: g.remote };
    gatesSeasonStep(state, world);
    expect(gatesOf(airline, VIE)!.contact).toBeLessThanOrEqual(need + 10);
    expect(gatesOf(airline, VIE)!.contact).toBeGreaterThanOrEqual(need);
  });
});

describe('an own pier', () => {
  it('is paid while it is built, opens, adds gates and can be sold', () => {
    for (const seed of [5, 6, 7]) {
      const { state, id, airline } = austrian(seed);
      const build = (gates: number) => applyCommand(state, world, { type: 'BuildPier', airlineId: id, payload: { airportId: VIE, gates, style: 'modern', joint: true } });
      expect(build(mostPierGates(airline, world, VIE) + 1)).toMatchObject({ ok: false, error: 'pierTooBig' });
      const start = airline.cash.amount;
      const equity = balanceSheet(state, airline).equity;
      expect(build(10).ok).toBe(true);
      expect(build(8)).toMatchObject({ ok: false, error: 'pierExists' });
      // Building isn't a loss: the money is in the building.
      expect(Math.abs(balanceSheet(state, airline).equity - equity)).toBeLessThan(10);
      const pier = airline.piers![0]!;
      const planned = pier.plannedAt;
      const before = hubGates(state, world, id, VIE);
      expect(before.pierOf.size).toBe(0);
      while (!pier.open) {
        state.time += MINUTES_PER_DAY;
        gatesDailyStep(state, world);
        expect(state.time).toBeLessThan(addMonths(planned, 20));
      }
      expect(state.time).toBeGreaterThanOrEqual(planned);
      expect(pier.paidUsd).toBeCloseTo(pierForecast(pier).usd, 0);
      expect(start - airline.cash.amount).toBeCloseTo(pier.price, -1);
      const after = hubGates(state, world, id, VIE);
      expect(after.pierOf.size).toBeGreaterThan(20);
      const apron = apronOf(state, world, id, VIE);
      expect(apron.piers).toHaveLength(1);
      const contact = gatesOf(airline, VIE)!.contact;
      const plan = terminalPlan({ width: 900, contact: { mine: contact, wide: apron.contact.wide, free: 2, other: 5 }, own: apron.piers, sites: [{ gates: 12 }], remote: { mine: 2, wide: 0, free: 1 }, parked: apron.parked, hangars: [], loungeSeats: 100 });
      const nos = plan.spots.filter((s) => s.place === 'contact').map((s) => s.no);
      expect(new Set(nos).size).toBe(nos.length);
      expect(plan.spots.filter((s) => s.place === 'contact' && s.owner === 'mine')).toHaveLength(contact + 10);
      const cash = airline.cash.amount;
      const value = pierValue(pier, state.time);
      expect(applyCommand(state, world, { type: 'GivePierUp', airlineId: id, payload: { pierId: pier.id } }).ok).toBe(true);
      expect(airline.cash.amount - cash).toBeCloseTo(value * 0.8, -1);
      expect(gatesOf(airline, VIE)!.contact).toBe(contact + 10);
    }
  }, 60_000);

  it('and a contract are proposed by the head of network, for you to decide, when they pay', () => {
    const { state, id, airline } = austrian();
    ensureMgmt(state, world);
    const m = airline.mgmt!.heads.network!;
    gateContractReview(state, world, airline, m);
    const of = (kind: string) => airline.mgmt!.proposals.find((p) => p.kind === kind);
    expect(of('gateContract')?.command).toMatchObject({ type: 'SignGateDeal' });
    expect(of('gateContract')!.options!.length).toBeGreaterThan(1);
    // A pier only for an airline that earns money and has the cash.
    pierReview(state, world, airline, m);
    expect(of('ownPier')).toBeUndefined();
    airline.cash.amount = 3_000_000_000;
    const week = structuredClone(state.finance[id]!.week);
    week.lines.revenue = 50_000_000;
    state.finance[id]!.history = Array.from({ length: 52 }, () => structuredClone(week));
    pierReview(state, world, airline, m);
    expect(of('ownPier')?.command).toMatchObject({ type: 'BuildPier' });
  }, 60_000);

  it('brings something, but is no gold mine', () => {
    const { state, airline } = austrian();
    for (const style of ['simple', 'modern', 'flagship'] as const) {
      const v = pierValueWeek(state, world, airline, VIE, { gates: 12, style, joint: false });
      expect(v.gain).toBeGreaterThan(0);
      // Pays back in no less than about six years.
      expect((v.gain + v.rentSaved - v.run) * 52 * 6).toBeLessThan(v.writeOff * 52 * 30);
    }
  }, 60_000);
});
