// Directions for the heads of department (2026-12-24): answers with reasons, objections settled three ways, what a
// direction changes, and the report after a quarter.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import en from '../i18n/en.json';
import de from '../i18n/de.json';
import type { Airport, Country } from '../data/types';
import { DIRECTIONS, LEAN, WATCH, type Direction } from '../data/directions';
import { DEPARTMENTS, type Department } from '../data/managers';
import { restate } from './books';
import { currentGoal, goalTarget, proposeBudget, approveBudget } from './budget';
import { applyCommand } from './commands';
import { answerTo, directedCosts, directionsDailyStep, fareLean, leaning, leant } from './directions';
import { createGame } from './game';
import { addCandidate, ensureMgmt, hireManager, noiseOf, reliabilityFactor } from './managers';
import { swapThresholdMin } from './occ';
import { emptyPnl, type GameState } from './state';
import { simTime } from './time';
import { buildEngineWorld } from './world';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);
const WEEK = 7 * 1440;

function setup(load = 0.78, onTime = 0.78, margin = 0.06) {
  const state = createGame({ seed: 4, startYear: 2026, startTime: simTime(2026, 6, 1), timeMode: 'weekly', realism: 'realistic', scheduling: 'simple' });
  const id = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Lean Air', iata: 'L7', icao: 'LEA', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } }) as { id: string }).id;
  const airline = state.airlines[id]!;
  ensureMgmt(state, world);
  for (const dept of DEPARTMENTS) {
    const c = addCandidate(state, world, airline, dept);
    c.skill = 5;
    c.traits = { style: null, attitude: null };
    hireManager(state, world, id, c.id);
  }
  weeks(state, id, 13, load, onTime, margin);
  return { state, id, airline };
}
function weeks(state: GameState, id: string, n: number, load: number, onTime: number, margin = 0.06) {
  for (let i = 0; i < n; i++) {
    state.finance[id]!.history.push({
      start: state.time,
      lines: { ...emptyPnl(), revenue: 1_000_000, fuel: 1_000_000 * (1 - margin) },
      routes: { R1: { flights: 100, seats: 18_000, pax: 18_000 * load, revenue: 1_000_000, directCosts: 700_000, ask: 20_000_000, blockHours: 250, opsFlights: 100, onTime: 100 * onTime } as never },
    });
    state.time += WEEK;
  }
}
const give = (s: ReturnType<typeof setup>, dept: Department, to: Direction | null) => applyCommand(s.state, world, { type: 'GiveDirection', airlineId: s.id, payload: { dept, to } });
const settle = (s: ReturnType<typeof setup>, dept: Department, how: 'insist' | 'halfway' | 'drop') => applyCommand(s.state, world, { type: 'SettleObjection', airlineId: s.id, payload: { dept, how } });

describe('directions', () => {
  it('every direction has texts and a watched figure, and every head has an answer', () => {
    const s = setup();
    for (const dept of DEPARTMENTS)
      for (const to of DIRECTIONS[dept]) {
        expect(WATCH[`${dept}|${to}`], `${dept}|${to}`).toBeDefined();
        for (const texts of [en, de]) {
          const d = texts.directions as unknown as Record<string, Record<string, { name: string; does: string }>>;
          expect(d[dept]![to]!.does.length).toBeGreaterThan(10);
          expect((d.watch as unknown as Record<string, string>)[WATCH[`${dept}|${to}`]!.kind]).toBeTruthy();
        }
        for (const r of answerTo(s.state, world, s.airline, dept, to).reasons) expect((en.directions.reason as Record<string, string>)[r.key], r.key).toBeTruthy();
      }
  });

  it('a head objects with reasons; insisting works but costs goodwill, a compromise goes half as far, dropping does nothing', () => {
    // Aircraft 90 % full: filling them further makes no sense.
    const s = setup(0.9);
    const head = s.airline.mgmt!.heads.revenue!;
    const noise = noiseOf(head);
    expect(give(s, 'revenue', 'fill').ok).toBe(true);
    const o = s.airline.mgmt!.objections!.revenue!;
    expect(o.answer.stance).toBe('objects');
    expect(o.answer.reasons[0]!.key).toBe('alreadyFull');
    expect(o.answer.suggest).toBe('yield');
    expect(leaning(s.airline, 'revenue', 'fill')).toBe(0);
    settle(s, 'revenue', 'drop');
    expect(s.airline.mgmt!.directions?.revenue).toBeUndefined();
    give(s, 'revenue', 'fill');
    settle(s, 'revenue', 'halfway');
    expect(leaning(s.airline, 'revenue', 'fill')).toBe(0.5);
    expect(noiseOf(head)).toBe(noise);
    give(s, 'revenue', null);
    give(s, 'revenue', 'fill');
    settle(s, 'revenue', 'insist');
    expect(leaning(s.airline, 'revenue', 'fill')).toBe(0.8);
    expect(noiseOf(head)).toBeGreaterThan(noise);
    // Cheaper fares look better now, dearer ones worse.
    expect(fareLean(s.airline, 'revenue', 1, 0.94)).toBeGreaterThan(0);
    expect(fareLean(s.airline, 'revenue', 1, 1.06)).toBeLessThan(0);
    give(s, 'revenue', null);
    expect(noiseOf(head)).toBe(noise);
  });

  it('directions change what the departments do, and what it costs', () => {
    const s = setup(0.78, 0.68);
    const swap = swapThresholdMin(s.airline);
    const failures = reliabilityFactor(s.airline, false);
    expect(give(s, 'operations', 'punctual').ok).toBe(true);
    expect(s.airline.mgmt!.directions!.operations!.status).toBe('agreed');
    expect(swapThresholdMin(s.airline)).toBeLessThan(swap);
    give(s, 'maintenance', 'reliable');
    expect(reliabilityFactor(s.airline, false)).toBeCloseTo(failures * LEAN.reliableFailures, 5);
    const week = { costs: { fuel: 1, maintenance: 100, handling: 100 } as never };
    const c = directedCosts(s.airline, week).costs as unknown as Record<string, number>;
    expect(c.handling).toBeCloseTo(105);
    expect(c.maintenance).toBeCloseTo(106);
    expect((week.costs as unknown as Record<string, number>).handling).toBe(100);
    expect(leant(s.airline, 'finance', 1, { safety: 2 })).toBe(1);
  });

  it('a direction against the year’s goal makes the goal easier, once', () => {
    const s = setup();
    for (let m = 1; m <= 8; m++) s.state.finance[s.id]!.months.push({ start: simTime(2026, m, 1), lines: { ...emptyPnl(), revenue: 4_000_000, crew: 400_000 }, routes: s.state.finance[s.id]!.history[0]!.routes });
    proposeBudget(s.state, s.airline, 2026);
    approveBudget(s.state, s.airline);
    const goal = currentGoal(s.state, s.airline, 'revenue')!.goal;
    const before = goalTarget(goal);
    give(s, 'revenue', 'fill');
    if (s.airline.mgmt!.objections?.revenue) settle(s, 'revenue', 'insist');
    expect(s.airline.mgmt!.directions!.revenue!.answer.reasons.some((r) => r.key === 'againstGoal')).toBe(true);
    expect(goalTarget(goal)).toBeLessThan(before);
  });

  it('after a quarter the head reports whether the figure moved', () => {
    const s = setup(0.68);
    give(s, 'revenue', 'fill');
    expect(s.airline.mgmt!.directions!.revenue!.answer.stance).toBe('agrees');
    directionsDailyStep(s.state);
    expect(s.airline.mgmt!.directions!.revenue!.report).toBeUndefined();
    weeks(s.state, s.id, 13, 0.76, 0.78);
    directionsDailyStep(s.state);
    directionsDailyStep(s.state);
    const d = s.airline.mgmt!.directions!.revenue!;
    expect(d.report!.verdict).toBe('helped');
    expect(d.report!.after).toBeCloseTo(0.76, 3);
    expect(s.state.messages.filter((m) => m.kind === 'directionReport')).toHaveLength(1);
    restate(s.state, s.id, 'USD', 1.1);
    expect(d.report!.after).toBeCloseTo(0.76, 3);
  });

  it('when a chosen aircraft has gone, only one of about the same age takes its place', () => {
    const s = setup();
    const offer = s.state.market.offers[0]!;
    s.state.market.offers = [offer];
    const get = (builtYear: number) => applyCommand(s.state, world, { type: 'AcquireAircraft', airlineId: s.id, payload: { how: 'lease', offerId: 'gone', typeId: offer.typeId, builtYear } });
    offer.expiresAt = s.state.time + 30 * 1440;
    expect(get(offer.builtYear + 10).ok).toBe(false);
    expect(get(offer.builtYear + 2).ok).toBe(true);
  });
});
