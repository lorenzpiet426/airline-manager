// The CEO's business plan (2026-12-27): goals, progress, what holds them back, how the heads lean, and the end.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import type { Airport, Country } from '../data/types';
import { BUSINESS_PLAN, PLAN_GOALS } from '../data/businessPlan';
import en from '../i18n/en.json';
import { behindGoals, blockersOf, businessPlanDailyStep, demand, expectedAt, measurePlan, planNeeds, planView, statusOf, suggestTarget } from './businessPlan';
import { applyCommand } from './commands';
import { leaning } from './directions';
import { createGame } from './game';
import { ensureMgmt, newRoutesLeft } from './managers';
import { growing, helpsPlan, pursued } from './planGoals';
import { emptyPnl } from './state';
import { addMonths, simTime } from './time';
import { buildEngineWorld } from './world';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);

function setup() {
  const state = createGame({ seed: 4, startYear: 2026, startTime: simTime(2026, 6, 1), timeMode: 'weekly', realism: 'realistic', scheduling: 'simple' });
  const id = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Plan Air', iata: 'P7', icao: 'PLN', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } }) as { id: string }).id;
  ensureMgmt(state, world);
  const airline = state.airlines[id]!;
  const set = (goals: { kind: (typeof PLAN_GOALS)[number]; target: number }[], years = 2) => applyCommand(state, world, { type: 'SetPlan', airlineId: id, payload: { goals, years } });
  const routes = (n: number, openedAt = state.time) => {
    for (let i = 0; i < n; i++) state.routes[`X${i}`] = { id: `X${i}`, airlineId: id, originId: 'LOWW', destinationId: i ? `D${i}` : 'KJFK', openedAt, frequency: 7, fareFactor: 1, distanceKm: 1000 } as never;
  };
  return { state, id, airline, set, routes };
}

describe('business plan', () => {
  it('takes one to three goals above today’s figures', () => {
    const s = setup();
    expect(s.set([])).toMatchObject({ ok: false, error: 'planGoals' });
    expect(s.set([{ kind: 'fleet', target: 0 }])).toMatchObject({ ok: false, error: 'planTarget' });
    expect(s.set([{ kind: 'fleet', target: 2.5 }])).toMatchObject({ ok: false, error: 'planTarget' });
    expect(s.set([{ kind: 'fleet', target: 4 }], 7)).toMatchObject({ ok: false, error: 'planYears' });
    expect(applyCommand(s.state, world, { type: 'DropPlan', airlineId: s.id, payload: {} })).toMatchObject({ ok: false, error: 'noPlan' });
    expect(s.set([{ kind: 'fleet', target: 4 }, { kind: 'margin', target: 5 }]).ok).toBe(true);
    expect(s.airline.strategy!.now!.goals).toEqual([{ kind: 'fleet', from: 0, target: 4 }, { kind: 'margin', from: 0, target: 5 }]);
  });

  it('counts destinations and long-haul routes, and suggests what an airline of the size manages', () => {
    const s = setup();
    s.routes(5);
    s.airline.bases = [{ airportId: 'KJFK', openedAt: 0 }] as never;
    // A base stays a destination of the hub.
    expect(measurePlan(s.state, world, s.airline, 'destinations')).toBe(5);
    expect(measurePlan(s.state, world, s.airline, 'longHaul')).toBe(1);
    expect(measurePlan(s.state, world, s.airline, 'margin')).toBeNull();
    expect(suggestTarget('fleet', 2, 2, 'normal')).toBe(6);
    expect(suggestTarget('fleet', 100, 1, 'normal')).toBe(106);
    expect(suggestTarget('margin', 14, 3, 'ambitious')).toBeLessThanOrEqual(15);
    for (const k of PLAN_GOALS) for (const from of [0, 7, 60]) expect(suggestTarget(k, from, 1, 'careful')).toBeGreaterThan(from);
    expect(demand('fleet', 100, 124, 2)).toBeCloseTo(2);
    const needs = planNeeds(s.state, world, s.airline, [{ kind: 'fleet', from: 0, target: 3 }]);
    expect(needs.aircraft).toBe(3);
    expect(needs.rentUsd).toBeGreaterThan(100_000);
  });

  it('compares with the straight way to the target, with some patience at the start', () => {
    const s = setup();
    s.set([{ kind: 'fleet', target: 10 }]);
    const plan = s.airline.strategy!.now!;
    const [goal] = plan.goals;
    const at = (f: number) => plan.startedAt + f * (plan.until - plan.startedAt);
    expect(expectedAt(plan, goal!, at(0.5))).toBeCloseTo(5);
    expect(statusOf(plan, goal!, 0, at(0.15))).toBe('onTrack');
    expect(statusOf(plan, goal!, 2, at(0.5))).toBe('behind');
    expect(statusOf(plan, goal!, 5, at(0.5))).toBe('onTrack');
    expect(statusOf(plan, goal!, 8, at(0.5))).toBe('ahead');
    expect(statusOf(plan, goal!, 10, at(0.1))).toBe('reached');
  });

  it('makes the heads lean towards it, unless they were told otherwise', () => {
    const s = setup();
    const old = s.state.time - 800 * 1440;
    s.routes(100, old);
    const before = newRoutesLeft(s.state, s.airline);
    expect(leaning(s.airline, 'network', 'grow')).toBe(0);
    s.set([{ kind: 'destinations', target: 140 }]);
    expect(growing(s.airline)).toBe(true);
    expect(leaning(s.airline, 'network', 'grow')).toBe(BUSINESS_PLAN.lean);
    expect(newRoutesLeft(s.state, s.airline)).toBeGreaterThan(before);
    expect(newRoutesLeft(s.state, s.airline)).toBeLessThanOrEqual(40);
    s.airline.mgmt!.directions = { network: { to: 'profit', status: 'agreed', since: s.state.time } as never };
    expect(leaning(s.airline, 'network', 'grow')).toBe(0);
    expect(blockersOf(s.state, s.airline, s.airline.strategy!.now!, 'destinations').map((b) => b.key)).toContain('direction');
    delete s.airline.mgmt!.directions;
    s.set([{ kind: 'margin', target: 5 }]);
    expect(leaning(s.airline, 'network', 'profit')).toBe(BUSINESS_PLAN.lean);
    expect(leaning(s.airline, 'network', 'grow')).toBe(0);
  });

  it('marks the proposals that help, but not a replacement', () => {
    const s = setup();
    s.set([{ kind: 'fleet', target: 4 }]);
    const p = (kind: string, plan: object = {}) => ({ kind, command: { type: 'AcquireAircraft', airlineId: s.id, payload: { plan } } }) as never;
    expect(helpsPlan(s.airline, p('acquire'))).toBe('fleet');
    expect(helpsPlan(s.airline, p('acquire', { replaces: 'X' }))).toBeUndefined();
    expect(helpsPlan(s.airline, p('fares'))).toBeUndefined();
  });

  it('names what holds a goal back, each with a text', () => {
    const s = setup();
    s.set([{ kind: 'fleet', target: 4 }, { kind: 'longHaul', target: 2 }]);
    const keys = () => planView(s.state, world, s.airline)!.goals.flatMap((g) => g.blockers.map((b) => b.key));
    expect(keys()).toEqual(expect.arrayContaining(['young', 'noHead', 'noLongRange']));
    for (let i = 0; i < 10; i++) s.state.finance[s.id]!.history.push({ start: s.state.time, lines: { ...emptyPnl(), revenue: 1_000_000, fuel: 1_200_000 }, routes: {} });
    expect(keys()).toContain('losing');
    s.airline.cash.amount = 1_000_000;
    expect(keys()).toContain('cash');
    const texts = Object.keys(en.plan.blocker);
    for (const k of keys()) expect(texts.some((x) => x === k || x === `${k}_other`), k).toBe(true);
  });

  it('is measured each month, tells once when a goal is reached, and is settled with the board at the end', () => {
    const s = setup();
    s.set([{ kind: 'destinations', target: 3 }, { kind: 'fleet', target: 5 }], 1);
    s.state.time = simTime(2026, 7, 1);
    businessPlanDailyStep(s.state, world);
    const plan = s.airline.strategy!.now!;
    expect(plan.checks).toHaveLength(2);
    s.routes(3);
    s.state.time = simTime(2027, 2, 1);
    businessPlanDailyStep(s.state, world);
    s.state.time = simTime(2027, 3, 1);
    businessPlanDailyStep(s.state, world);
    expect(s.state.messages.filter((m) => m.kind === 'planGoalReached')).toHaveLength(1);
    expect(pursued(s.airline, 'destinations')).toBeUndefined();
    expect(behindGoals(s.airline)).toEqual(['fleet']);
    s.state.time = addMonths(plan.startedAt, 12);
    businessPlanDailyStep(s.state, world);
    expect(s.airline.strategy!.now).toBeUndefined();
    expect(s.airline.strategy!.past.at(-1)!.ended).toMatchObject({ met: 1 });
    expect(s.state.messages.some((m) => m.kind === 'planEnded')).toBe(true);
  });

  it('raising the bar later costs no trust, lowering it does (2026-12-28)', () => {
    const s = setup();
    s.set([{ kind: 'fleet', target: 4 }]);
    s.state.time += 200 * 1440;
    s.airline.board!.confidence = 60;
    s.set([{ kind: 'fleet', target: 6 }]);
    expect(s.airline.board!.confidence).toBe(60);
    s.state.time += 200 * 1440;
    s.set([{ kind: 'fleet', target: 5 }]);
    expect(s.airline.board!.confidence).toBeLessThan(60);
  });

  it('can be changed freely at first; later the earlier plan is filed as dropped', () => {
    const s = setup();
    s.set([{ kind: 'fleet', target: 4 }]);
    s.set([{ kind: 'fleet', target: 5 }]);
    expect(s.airline.strategy!.past).toHaveLength(0);
    s.state.time += 200 * 1440;
    expect(applyCommand(s.state, world, { type: 'DropPlan', airlineId: s.id, payload: {} }).ok).toBe(true);
    expect(s.airline.strategy!.past[0]!.ended).toMatchObject({ dropped: true, met: 0 });
  });
});
