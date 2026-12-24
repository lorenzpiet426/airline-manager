// Safety and compliance, flight operations and shared posts (2026-12-24).
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import { DEPARTMENTS, type Department } from '../data/managers';
import { canShare, extraPosts, SAFETY } from '../data/safety';
import type { Airport, Country } from '../data/types';
import { applyCommand } from './commands';
import { createGame } from './game';
import { addCandidate, ensureMgmt, headsOf, hireManager, managersDailyStep, noiseOf, salaryUsdNow } from './managers';
import { postsDailyStep } from './posts';
import { eventFactor, flyingFactor, rollDamage, safetyDailyStep, safetyFactors, safetyTarget } from './safety';
import type { Aircraft } from './state';
import { looks } from './teams';
import { simTime } from './time';
import { buildEngineWorld } from './world';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);
const DAY = 1440;

function start(heads: Department[] = [], aircraft = 0, skill = 3) {
  const state = createGame({ seed: 5, startYear: 2026, startTime: simTime(2026, 6, 1), timeMode: 'weekly', realism: 'realistic', scheduling: 'simple' });
  const id = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Safe Air', iata: 'S7', icao: 'SFA', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } }) as { id: string }).id;
  const airline = state.airlines[id]!;
  ensureMgmt(state, world);
  for (const dept of heads) {
    const c = addCandidate(state, world, airline, dept);
    Object.assign(c, { skill, traits: { style: null, attitude: null } });
    hireManager(state, world, id, c.id);
  }
  // An airline from before the change has no level for the new department.
  const forget = (list: Partial<Record<Department, unknown>>, dept: Department) => { delete list[dept]; };
  const grow = (n: number) => { for (let i = 0; i < n; i++) state.aircraft[`T${i}`] = { id: `T${i}`, typeId: 'A20N', airlineId: id, registration: `OE-T${i}`, builtYear: 2020, seats: 180, status: 'active', deliveryAt: 0, locationId: 'LOWW' } as never; };
  grow(aircraft);
  const days = (n: number) => { for (let i = 0; i < n; i++) { state.time += DAY; safetyDailyStep(state, world); } };
  return { state, id, airline, mg: airline.mgmt!, grow, days, forget };
}
const share = (s: ReturnType<typeof start>, post: Department, holder: Department | null) => applyCommand(s.state, world, { type: 'SharePost', airlineId: s.id, payload: { post, holder } });

describe('safety', () => {
  it('the level follows who looks after it and what is saved on', () => {
    const none = start([], 5);
    const good = start(['safety'], 5, 5);
    none.days(1); good.days(1);
    none.days(700); good.days(700);
    expect(none.airline.safety!.level).toBeLessThan(66);
    expect(good.airline.safety!.level).toBeGreaterThan(75);
    const before = safetyTarget(safetyFactors(good.state, world, good.airline));
    expect(applyCommand(good.state, world, { type: 'SafetyMeasure', airlineId: good.id, payload: { measure: 'simulator' } }).ok).toBe(true);
    expect(safetyTarget(safetyFactors(good.state, world, good.airline))).toBe(before + SAFETY.measures.simulator.points);
    expect(applyCommand(good.state, world, { type: 'SafetyMeasure', airlineId: good.id, payload: { measure: 'simulator' } })).toMatchObject({ ok: false, error: 'measureRunning' });
  });

  it('damage happens about once in 6,000 departures at a usual airline, more often at a careless one; birds don’t care', () => {
    const s = start([], 1);
    s.days(1);
    const count = (level: number) => {
      s.airline.safety!.level = level;
      const a = s.state.aircraft.T0 as Aircraft;
      const from = s.state.time;
      let n = 0;
      for (let d = 0; d < 40_000; d++) { s.state.time = from + d * DAY; if (rollDamage(s.state, a, [1, 2, 3])) n++; }
      s.state.time = from;
      return n;
    };
    // 3 round trips a day = 6 departures.
    expect(count(70) / (40_000 * 6)).toBeCloseTo(SAFETY.perDeparture, 4);
    expect(count(40)).toBeGreaterThan(count(90) * 1.5);
    expect(eventFactor(s.airline, 'bird', s.state.time)).toBe(1);
  });

  it('the yearly audit leaves findings to close: cheap in time, dear when late', () => {
    const run = (close: boolean) => {
      const s = start([], 5);
      s.days(1);
      s.airline.safety!.level = 50;
      s.airline.safety!.nextAudit = s.state.time + 2 * DAY;
      s.days(2);
      expect(s.airline.safety!.findings!.count).toBeGreaterThan(2);
      const cash = s.airline.cash.amount;
      if (close) expect(applyCommand(s.state, world, { type: 'CloseFindings', airlineId: s.id, payload: {} }).ok).toBe(true);
      s.days(SAFETY.audit.days + 1);
      expect(s.airline.safety!.findings).toBeUndefined();
      return { cost: cash - s.airline.cash.amount, late: s.state.messages.some((m) => m.kind === 'auditLate') };
    };
    const [inTime, late] = [run(true), run(false)];
    expect(late.late).toBe(true);
    expect(inTime.late).toBe(false);
    expect(late.cost).toBeGreaterThan(inTime.cost * 2);
  });
});

describe('flight operations', () => {
  it('HR stands in until there is a chief pilot, and old games keep who plans their crews', () => {
    const s = start(['hr'], 2);
    expect(headsOf(s.state, s.airline).flightops).toMatchObject({ name: s.mg.heads.hr!.name, alsoOf: 'hr' });
    // An older game: HR asked first, with a direction for the crews.
    s.forget(s.mg.delegation, 'flightops');
    s.mg.delegation.hr = 'approve';
    s.airline.crew!.auto = false;
    s.mg.directions = { hr: { to: 'reserve' } as never };
    managersDailyStep(s.state, world);
    expect(s.mg.delegation.flightops).toBe('approve');
    expect(s.airline.crew!.auto).toBe(false);
    expect(s.mg.directions.flightops?.to).toBe('reserve');
    expect(s.mg.directions.hr).toBeUndefined();
  });

  it('flying to save fuel depends on the chief pilot', () => {
    const s = start(['flightops'], 4, 5);
    expect(flyingFactor(s.airline)).toBe(1);
    expect(applyCommand(s.state, world, { type: 'EfficientFlying', airlineId: s.id, payload: {} }).ok).toBe(true);
    const good = flyingFactor(s.airline);
    expect(1 - good).toBeCloseTo(0.017, 3);
    delete s.mg.heads.flightops;
    expect(flyingFactor(s.airline)).toBeGreaterThan(good);
  });
});

describe('shared posts', () => {
  it('one head runs neighbouring departments at a small airline, for a little more pay and rougher estimates', () => {
    const s = start(['network', 'maintenance'], 3);
    const m = s.mg.heads.network!;
    const [pay, noise] = [salaryUsdNow(world, s.airline, m, s.state.time), noiseOf(m)];
    expect(share(s, 'revenue', 'network').ok).toBe(true);
    expect(headsOf(s.state, s.airline).revenue).toMatchObject({ id: m.id, dept: 'revenue', alsoOf: 'network', specialty: null });
    expect(salaryUsdNow(world, s.airline, m, s.state.time)).toBeGreaterThan(pay);
    expect(noiseOf(m)).toBeGreaterThan(noise);
    expect(looks(m, 10)).toBeLessThan(10);
    // Not across areas, and safety stays independent.
    expect(share(s, 'finance', 'network')).toMatchObject({ error: 'postNotShareable' });
    expect(DEPARTMENTS.some((d) => canShare(d, 'safety') || canShare('safety', d))).toBe(false);
    // All open posts at once; a real head takes the post back.
    applyCommand(s.state, world, { type: 'SharePost', airlineId: s.id, payload: { auto: true } });
    const heads = headsOf(s.state, s.airline);
    expect(DEPARTMENTS.filter((d) => !heads[d])).toEqual(['hr', 'finance', 'safety']);
    const c = addCandidate(s.state, world, s.airline, 'revenue');
    hireManager(s.state, world, s.id, c.id);
    expect(s.mg.shared!.revenue).toBeUndefined();
    expect(headsOf(s.state, s.airline).revenue!.id).toBe(c.id);
    expect(share(s, 'cargo', null).ok).toBe(true);
    expect(headsOf(s.state, s.airline).cargo).toBeUndefined();
  });

  it('an airline that outgrows it gets half a year to hire', () => {
    const s = start(['network'], 3);
    for (const d of ['revenue', 'charter', 'product'] as Department[]) expect(share(s, d, 'network').ok).toBe(true);
    s.grow(12);
    expect(extraPosts(12)).toBe(1);
    expect(share(s, 'cargo', 'network')).toMatchObject({ error: 'postsFull' });
    postsDailyStep(s.state, s.airline);
    expect(s.mg.postsUntil).toBeDefined();
    expect(Object.keys(s.mg.shared!).length).toBe(3);
    s.state.time = s.mg.postsUntil!;
    postsDailyStep(s.state, s.airline);
    expect(Object.keys(s.mg.shared!).length).toBe(1);
    expect(s.state.messages.map((m) => m.kind)).toEqual(expect.arrayContaining(['postsOutgrown', 'postsEnded']));
  });
});
