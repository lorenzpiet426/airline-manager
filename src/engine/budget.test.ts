// Yearly goals and budgets (2026-12-23): the autumn round, fair comparisons, bonus, warning and shorter severance.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import type { Airport, Country } from '../data/types';
import { BUDGET } from '../data/budget';
import type { Department } from '../data/managers';
import { restate } from './books';
import { budgetDailyStep, budgetOf, farBehind, goalState, goalTarget, openBudget, severanceMonths } from './budget';
import { applyCommand } from './commands';
import { createGame } from './game';
import { addCandidate, ensureMgmt, hireManager, noiseOf } from './managers';
import { emptyPnl, type GameState } from './state';
import { simTime } from './time';
import { buildEngineWorld } from './world';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);

/** An airline with a year of accounts (2026) and heads of operations, HR and finance. */
function setup() {
  const state = createGame({ seed: 4, startYear: 2026, startTime: simTime(2026, 1, 1), timeMode: 'weekly', realism: 'realistic', scheduling: 'simple' });
  const id = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Goal Air', iata: 'G7', icao: 'GOA', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } }) as { id: string }).id;
  const airline = state.airlines[id]!;
  ensureMgmt(state, world);
  for (const dept of ['operations', 'hr', 'finance'] as Department[]) {
    const c = addCandidate(state, world, airline, dept);
    c.skill = 3;
    hireManager(state, world, id, c.id);
  }
  return { state, id, airline };
}
/** Files a month: on-time share and crew cost per block hour (100 = as in 2026). */
function file(state: GameState, id: string, year: number, month: number, onTime = 0.75, crew = 100, size = 1) {
  state.finance[id]!.months.push({
    start: simTime(year, month, 1),
    lines: { ...emptyPnl(), revenue: 10_000_000 * size, fuel: 5_000_000 * size, crew: crew * 8_000 * size },
    routes: { R1: { flights: 400 * size, seats: 72_000 * size, pax: 58_000 * size, revenue: 10_000_000 * size, directCosts: 6_000_000 * size, ask: 90_000_000 * size, rpk: 70_000_000 * size, blockHours: 1_000 * size, opsFlights: 1_000, onTime: 1_000 * onTime } as never },
  });
}
const on = (state: GameState, y: number, m: number, d: number) => {
  state.time = simTime(y, m, d);
  budgetDailyStep(state, world);
};
/** The budget for 2027, approved, with 2026's accounts filed. */
function agreed() {
  const g = setup();
  for (let m = 1; m <= 9; m++) file(g.state, g.id, 2026, m);
  on(g.state, 2026, 10, 15);
  for (let m = 10; m <= 12; m++) file(g.state, g.id, 2026, m);
  return g;
}

describe('goals and budgets', () => {
  it('heads hand in goals in October; ambition moves them, approval by December or by itself', () => {
    const { state, id, airline } = agreed();
    const b = openBudget(airline)!;
    expect(b.year).toBe(2027);
    expect(b.goals.map((g) => g.dept).sort()).toEqual(['finance', 'hr', 'operations']);
    expect(state.messages.some((m) => m.kind === 'budgetProposed')).toBe(true);
    const ops = b.goals.find((g) => g.dept === 'operations')!;
    const offered = goalTarget(ops);
    expect(applyCommand(state, world, { type: 'SetAmbition', airlineId: id, payload: { dept: 'operations', ambition: 'stretch' } }).ok).toBe(true);
    expect(goalTarget(ops)).toBeGreaterThan(offered);
    // Costs: ambitious means lower.
    const hr = b.goals.find((g) => g.dept === 'hr')!;
    const cost = goalTarget(hr);
    applyCommand(state, world, { type: 'SetAmbition', airlineId: id, payload: { dept: 'hr', ambition: 'stretch' } });
    expect(goalTarget(hr)).toBeLessThan(cost);
    on(state, 2026, 12, 15);
    expect(b.approvedAt).toBe(state.time);
    expect(applyCommand(state, world, { type: 'ApproveBudget', airlineId: id, payload: {} })).toMatchObject({ ok: false, error: 'noBudget' });
    // An ambitious goal makes a head try harder.
    const head = airline.mgmt!.heads.operations!;
    const before = noiseOf(head);
    on(state, 2027, 1, 1);
    expect(noiseOf(head)).toBeLessThan(before);
  });

  it('a good year pays a bonus, a bad one can be warned about and makes dismissal cheaper', () => {
    const { state, id, airline } = agreed();
    applyCommand(state, world, { type: 'ApproveBudget', airlineId: id, payload: {} });
    on(state, 2027, 1, 1);
    // Punctuality up, crews a third dearer.
    for (let m = 1; m <= 6; m++) file(state, id, 2027, m, 0.8, 135);
    on(state, 2027, 7, 1);
    expect(farBehind(state, airline, 'hr')).toBe(true);
    expect(farBehind(state, airline, 'operations')).toBe(false);
    expect(applyCommand(state, world, { type: 'WarnManager', airlineId: id, payload: { dept: 'operations' } })).toMatchObject({ ok: false, error: 'warnNoReason' });
    expect(applyCommand(state, world, { type: 'WarnManager', airlineId: id, payload: { dept: 'hr' } }).ok).toBe(true);
    const hr = airline.mgmt!.heads.hr!;
    expect(severanceMonths(state, airline, hr, 6)).toBe(6);
    for (let m = 7; m <= 12; m++) file(state, id, 2027, m, 0.8, 135);
    on(state, 2027, 10, 1);
    expect(severanceMonths(state, airline, hr, 6)).toBe(BUDGET.warning.severanceMonths);
    on(state, 2028, 1, 1);
    on(state, 2028, 3, 15);
    const b = budgetOf(airline, 2027)!;
    const [ops, crew] = [b.goals.find((g) => g.dept === 'operations')!, b.goals.find((g) => g.dept === 'hr')!];
    expect(ops.score).toBeGreaterThan(1);
    expect(ops.bonus).toBeGreaterThan(0);
    expect(crew.score).toBeLessThan(BUDGET.missed);
    expect(crew.bonus).toBeUndefined();
    expect(state.messages.filter((m) => m.kind === 'yearReview')).toHaveLength(1);
    // Paid once only.
    const paid = ops.bonus;
    on(state, 2028, 3, 16);
    expect(ops.bonus).toBe(paid);
  });

  it('compares with the same months, corrected for demand; a successor starts afresh; a new currency keeps scores', () => {
    const { state, id, airline } = agreed();
    applyCommand(state, world, { type: 'ApproveBudget', airlineId: id, payload: {} });
    const b = budgetOf(airline, 2027)!;
    for (let m = 1; m <= 3; m++) file(state, id, 2027, m);
    state.time = simTime(2027, 4, 1);
    const fin = b.goals.find((g) => g.dept === 'finance')!;
    const normal = goalState(state, airline, b, fin)!;
    airline.mgmt!.market = Object.fromEntries([1, 2, 3].flatMap((m) => [[`2026-0${m}`, [1, 1]], [`2027-0${m}`, [1, 0.8]]])) as never;
    expect(goalState(state, airline, b, fin)!.score).toBeGreaterThan(normal.score);
    airline.mgmt!.market = {};
    const hr = b.goals.find((g) => g.dept === 'hr')!;
    const score = goalState(state, airline, b, hr)!.score;
    restate(state, id, 'USD', 1.1);
    expect(goalState(state, airline, b, hr)!.score).toBeCloseTo(score, 2);
    const c = addCandidate(state, world, airline, 'hr');
    hireManager(state, world, id, c.id);
    on(state, 2027, 4, 2);
    expect(hr.managerId).toBe(c.id);
    expect(goalState(state, airline, b, hr)).toBeNull();
  });
});
