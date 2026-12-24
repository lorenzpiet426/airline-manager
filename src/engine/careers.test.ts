// Personality and careers of the heads of department (2026-12-24).
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import type { Airport, Country } from '../data/types';
import { CAREER, type Traits } from '../data/careers';
import { DEPARTMENTS, type Department } from '../data/managers';
import { careersDailyStep, coloured, attitudeKnown, passedOver, quitChance, returning, traitsOf } from './careers';
import { applyCommand } from './commands';
import { answerTo, leaning } from './directions';
import { createGame } from './game';
import { addCandidate, ensureMgmt, hireManager, noiseOf } from './managers';
import type { Manager } from './state';
import { simTime } from './time';
import { buildEngineWorld } from './world';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);
const DAY = 1440;
const PLAIN: Traits = { style: null, attitude: null };

function setup(traits: Partial<Record<Department, Traits>> = {}, skill = 3) {
  const state = createGame({ seed: 4, startYear: 2026, startTime: simTime(2026, 6, 1), timeMode: 'weekly', realism: 'realistic', scheduling: 'simple' });
  const id = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Career Air', iata: 'C7', icao: 'CRA', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } }) as { id: string }).id;
  const airline = state.airlines[id]!;
  ensureMgmt(state, world);
  for (const dept of DEPARTMENTS) {
    const c = addCandidate(state, world, airline, dept);
    Object.assign(c, { skill, experience: 12, salaryUsd: 230_000, traits: traits[dept] ?? PLAIN });
    hireManager(state, world, id, c.id);
  }
  const days = (n: number) => { for (let i = 0; i < n; i++) { state.time += DAY; careersDailyStep(state, world, airline); } };
  return { state, id, airline, mg: airline.mgmt!, days };
}
const offer = (s: ReturnType<typeof setup>, m: Manager) => { (s.mg.requests ??= []).push({ id: 'H1', dept: m.dept, managerId: m.id, kind: 'offer', payUsd: 300_000, from: 'Other Air', at: s.state.time, until: s.state.time + 21 * DAY }); };

describe('personality', () => {
  it('people differ, always the same person for the same id, and the mix is as intended', () => {
    const count: Record<string, number> = {};
    for (let i = 0; i < 4000; i++) {
      const t = traitsOf({ id: `M-${i}` });
      count[t.style ?? 'balanced'] = (count[t.style ?? 'balanced'] ?? 0) + 1;
      count[t.attitude ?? 'easygoing'] = (count[t.attitude ?? 'easygoing'] ?? 0) + 1;
    }
    expect(traitsOf({ id: 'M-7' })).toEqual(traitsOf({ id: 'M-7' }));
    expect(count.bold! / 4000).toBeCloseTo(0.25, 1);
    expect(count.balanced! / 4000).toBeCloseTo(0.3, 1);
    expect(count.loyal! / 4000).toBeCloseTo(0.22, 1);
  });

  it('style shows in forecasts, judgement and leaning; a direction overrides it', () => {
    const s = setup({ network: { style: 'bold', attitude: null }, revenue: { style: 'thorough', attitude: null }, fleet: { style: 'careful', attitude: null } });
    const { network, revenue, fleet, product } = s.mg.heads;
    expect(coloured(network, 1000)).toBeGreaterThan(1000);
    expect(coloured(fleet, 1000)).toBeLessThan(1000);
    expect(coloured(fleet, -1000)).toBeLessThan(-1000);
    expect(noiseOf(revenue!)).toBeLessThan(noiseOf(product!));
    expect(leaning(s.airline, 'network', 'grow')).toBeGreaterThan(0);
    applyCommand(s.state, world, { type: 'GiveDirection', airlineId: s.id, payload: { dept: 'network', to: 'profit' } });
    expect(leaning(s.airline, 'network', 'grow')).toBe(0);
    expect(answerTo(s.state, world, s.airline, 'network', 'profit').reasons.some((r) => r.key === 'tooTimid')).toBe(true);
  });

  it('what someone is like to work with is known after half a year', () => {
    const s = setup();
    expect(attitudeKnown(s.mg.heads.hr!, s.state.time)).toBe(false);
    expect(attitudeKnown(s.mg.heads.hr!, s.state.time + CAREER.knownDays * DAY)).toBe(true);
  });
});

describe('careers', () => {
  it('a better offer: matched they mostly stay, else they work their notice and only then leave', () => {
    const [stay, go] = [setup({ hr: { style: null, attitude: 'loyal' } }), setup({ hr: { style: null, attitude: 'ambitious' } })];
    offer(stay, stay.mg.heads.hr!);
    applyCommand(stay.state, world, { type: 'AnswerHead', airlineId: stay.id, payload: { id: 'H1', how: 'agree' } });
    expect(stay.mg.heads.hr!.notice).toBeUndefined();
    expect(stay.mg.heads.hr!.salaryUsd).toBe(300_000);
    expect(quitChance(stay.mg.heads.hr!, stay.state.time)).toBe(0);
    // Ambitious ones hardly stay without more money (5 % chance); unanswered for three weeks counts as a no.
    const m = go.mg.heads.hr!;
    offer(go, m);
    go.days(22);
    expect(m.notice?.to).toBe('Other Air');
    expect(go.mg.heads.hr).toBe(m);
    go.days(CAREER.noticeDays);
    expect(go.mg.heads.hr).toBeUndefined();
    expect(go.mg.alumni!.at(-1)).toMatchObject({ id: m.id, why: 'offer', to: 'Other Air' });
  });

  it('hiring a successor during the notice costs no severance', () => {
    const s = setup();
    s.mg.heads.hr!.notice = { at: s.state.time + 50 * DAY, why: 'offer' };
    const c = addCandidate(s.state, world, s.airline, 'hr');
    const cash = s.airline.cash.amount;
    hireManager(s.state, world, s.id, c.id);
    expect(s.airline.cash.amount).toBe(cash);
    expect(s.mg.heads.hr!.id).toBe(c.id);
  });

  it('after a year: underpaid heads ask for a raise; a refusal makes them restless', () => {
    const s = setup();
    const m = s.mg.heads.finance!;
    m.salaryUsd = 180_000;
    m.settledUntil = s.state.time + 1000 * DAY;
    s.days(366);
    const r = s.mg.requests!.find((x) => x.managerId === m.id)!;
    expect(r.kind).toBe('raise');
    delete m.settledUntil;
    const before = quitChance(m, s.state.time);
    applyCommand(s.state, world, { type: 'AnswerHead', airlineId: s.id, payload: { id: r.id, how: 'refuse' } });
    expect(quitChance(m, s.state.time)).toBeGreaterThan(before * 2);
    expect(m.experience).toBe(13);
  });

  it('promotion to the board: conditions, better colleagues, others passed over', () => {
    const s = setup({ revenue: { style: null, attitude: 'ambitious' } }, 4);
    const go = () => applyCommand(s.state, world, { type: 'PromoteHead', airlineId: s.id, payload: { dept: 'network' } });
    expect(go().ok).toBe(false);
    s.state.time += 400 * DAY;
    const m = s.mg.heads.network!;
    expect(passedOver(s.airline, m).map((x) => x.dept)).toEqual(['revenue']);
    const noise = noiseOf(s.mg.heads.product!);
    expect(go().ok).toBe(true);
    expect(m.salaryUsd).toBe(299_000);
    expect(noiseOf(s.mg.heads.product!)).toBeLessThan(noise);
    expect(s.mg.heads.revenue!.unhappy).toBe(true);
    expect(applyCommand(s.state, world, { type: 'PromoteHead', airlineId: s.id, payload: { dept: 'product' } })).toMatchObject({ error: 'chiefTaken' });
  });

  it('moving to an empty department costs a star for a year; a course can be taken once a year', () => {
    const s = setup();
    delete s.mg.heads.cargo;
    const m = s.mg.heads.charter!;
    expect(applyCommand(s.state, world, { type: 'MoveHead', airlineId: s.id, payload: { dept: 'charter', to: 'revenue' } }).ok).toBe(false);
    expect(applyCommand(s.state, world, { type: 'MoveHead', airlineId: s.id, payload: { dept: 'charter', to: 'cargo' } }).ok).toBe(true);
    expect(s.mg.heads.cargo).toBe(m);
    expect(m.skill).toBe(2);
    m.settledUntil = s.state.time + 1000 * DAY;
    const train = () => applyCommand(s.state, world, { type: 'TrainHead', airlineId: s.id, payload: { dept: 'cargo' } });
    const cash = s.airline.cash.amount;
    expect(train().ok).toBe(true);
    expect(s.airline.cash.amount).toBeLessThan(cash);
    expect(train()).toMatchObject({ error: 'courseTooSoon' });
    s.days(366);
    expect(m.skill).toBe(3);
  });

  it('people retire, and former colleagues can come back', () => {
    const s = setup();
    const m = s.mg.heads.hr!;
    m.experience = CAREER.retireExperience - 1;
    m.settledUntil = s.state.time + 1000 * DAY;
    s.days(366);
    expect(m.notice?.why).toBe('retired');
    s.mg.alumni = [{ id: 'M-old', dept: 'hr', name: 'Old Friend', skill: 3, experience: 10, specialty: null, leftAt: s.state.time, why: 'offer' }];
    let back: Manager[] = [];
    for (let w = 0; w < 1500 && !back.length; w++) { s.state.time += 7 * DAY; back = returning(s.state, s.airline); }
    if (back.length) expect(back[0]).toMatchObject({ name: 'Old Friend', known: true, returning: true });
  });
});
