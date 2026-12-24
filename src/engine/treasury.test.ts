// The head of finance (2026-12-13): borrowing when cash runs short, repaying dear loans, a hedging ladder, permits and
// dividends, and their view of big spending.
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
import { opinionsOn } from './committee';
import { createGame } from './game';
import { addCandidate, ensureMgmt } from './managers';
import { buildRealAirlines } from './realAirlines';
import { emptyPnl, type GameState } from './state';
import { simTime } from './time';
import { cashMonths, treasuryReview } from './treasury';
import { buildEngineWorld } from './world';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);

/** An airline with 12 months of accounts: `revenue` and `costs` a month (euros). */
function airline(start: number, revenue: number, costs: number, cashEur: number) {
  const state = createGame({ seed: 3, startYear: 2026, startTime: start, timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' }, world);
  const id = (applyCommand(state, world, {
    type: 'FoundAirline',
    payload: { name: 'Danube Air', iata: 'D7', icao: 'DNB', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 75_000_000, controller: 'human' },
  }) as { id: string }).id;
  const a = state.airlines[id]!;
  a.cash.amount = cashEur;
  const fin = state.finance[id]!;
  for (let i = 12; i >= 1; i--) fin.months.push({ start: start - i * 30 * 1440, lines: { ...emptyPnl(), revenue, fuel: costs * 0.3, crew: costs * 0.2, overhead: costs * 0.5 }, routes: {} });
  ensureMgmt(state, world);
  const c = addCandidate(state, world, a, 'finance');
  c.traits = { style: null, attitude: null };
  c.skill = 4;
  expect(applyCommand(state, world, { type: 'HireManager', airlineId: id, payload: { candidateId: c.id } }).ok).toBe(true);
  // Every decision waits for the OK here, so the proposals can be checked (within limits, repaying and hedging are the treasury's own).
  a.mgmt!.delegation.finance = 'approve';
  return { state, id, airline: a };
}

const proposalsOf = (state: GameState, id: string) => state.airlines[id]!.mgmt!.proposals.filter((p) => p.dept === 'finance');

describe('head of finance', () => {
  it('proposes borrowing when cash covers less than 3 months of costs; taking a bank loan fills the gap', () => {
    const { state, id, airline: a } = airline(simTime(2027, 5, 15), 10_000_000, 9_000_000, 12_000_000);
    a.loans = [];
    // An owned aircraft for aircraft finance or a sale-and-leaseback.
    state.aircraft.X1 = { id: 'X1', typeId: 'A20N', airlineId: id, registration: 'OE-DAA', builtYear: 2020, seats: 180, cabin: [], status: 'active', deliveryAt: state.time, locationId: 'LOWW', owned: { price: 40_000_000, boughtAt: state.time, residual: 4_000_000, years: 25 } } as unknown as GameState['aircraft'][string];
    expect(cashMonths(state, a)).toBeLessThan(3);
    treasuryReview(state, world, a, a.mgmt!.heads.finance!);
    const p = proposalsOf(state, id).find((x) => x.target === 'finance|cash');
    expect(p).toBeDefined();
    const kinds = (p!.options ?? [p!]).map((o) => o.kind);
    expect(kinds).toContain('financeLoan');
    const bank = (p!.options ?? [p!]).find((o) => (o.params as { loan?: string }).loan === 'bank')!;
    expect(bank.forecastUsd).toBeLessThan(0);
    expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId: id, payload: { id: p!.id, ...(p!.options ? { optionId: (bank as { id: string }).id } : {}) } }).ok).toBe(true);
    expect(a.loans!.length).toBe(1);
    expect(cashMonths(state, a)!).toBeGreaterThan(2.9);
  });

  it('repays a dear loan when cash piles up, and offers a hedging ladder to an airline without one', () => {
    const { state, id, airline: a } = airline(simTime(2027, 4, 15), 20_000_000, 15_000_000, 200_000_000);
    a.loans = [{ id: 'L1', kind: 'bank', lender: 'bank', original: 20_000_000, outstanding: 18_000_000, rate: 9, startAt: state.time - 400 * 1440, endAt: state.time + 1400 * 1440, amortizing: true }];
    treasuryReview(state, world, a, a.mgmt!.heads.finance!);
    const repay = proposalsOf(state, id).find((x) => x.kind === 'financeRepay');
    expect(repay?.forecastUsd).toBeGreaterThan(0);
    const hedge = proposalsOf(state, id).find((x) => x.target === 'finance|hedge');
    expect(hedge?.options?.length).toBeGreaterThanOrEqual(2);
    const standard = hedge!.options!.find((o) => (o.params as { policy: string }).policy === 'standard')!;
    expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId: id, payload: { id: hedge!.id, optionId: standard.id } }).ok).toBe(true);
    expect(a.hedging!.policy.fuel[0]).toBeCloseTo(0.75);
    expect(a.hedging!.contracts.length).toBeGreaterThan(0);
  });

  it('proposes a dividend in April after a profitable year, keeping 4 months of costs', () => {
    const { state, id, airline: a } = airline(simTime(2028, 4, 15), 20_000_000, 15_000_000, 150_000_000);
    expect(a.equity).toBeDefined();
    treasuryReview(state, world, a, a.mgmt!.heads.finance!);
    const d = proposalsOf(state, id).find((x) => x.kind === 'financeDividend');
    expect(d).toBeDefined();
    // 30 % of 12 × €5 m.
    expect((d!.command.payload as { total: number }).total).toBe(18_000_000);
  });

  it('warns when a purchase would leave too little cash', () => {
    const { state, id, airline: a } = airline(simTime(2027, 5, 15), 10_000_000, 9_000_000, 30_000_000);
    const sale = state.market.sales[0]!;
    a.cash.amount = (sale.priceUsd * state.fx.EUR!) / state.fx.USD! + 5_000_000;
    const views = opinionsOn(state, world, a, 'fleet', { type: 'BuyAircraft', airlineId: id, payload: { offerId: sale.id } } as never, 'k');
    const f = views.find((v) => v.dept === 'finance');
    expect(f?.reason).toBe('cashTooLow');
  });
});
