// Teams under the heads of department (2026-12-24): size, experience, mood, costs, deputies.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import { DEPARTMENTS } from '../data/managers';
import type { Airport, Country } from '../data/types';
import { applyCommand } from './commands';
import { createGame } from './game';
import { addCandidate, ensureMgmt, fireManager, hireManager, noiseOf } from './managers';
import { ensureTeams, looks, strained, teamCostUsd, teamNeed, teamNoise, teamsDailyStep } from './teams';
import { simTime } from './time';
import { buildEngineWorld } from './world';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);
const PLAIN = { style: null, attitude: null };

/** An airline with ten heads and (counted only) `aircraft` aircraft. */
function setup(aircraft = 60, seed = 4) {
  const state = createGame({ seed, startYear: 2026, startTime: simTime(2026, 6, 1), timeMode: 'weekly', realism: 'realistic', scheduling: 'simple' });
  const id = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Team Air', iata: 'T8', icao: 'TMA', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } }) as { id: string }).id;
  const airline = state.airlines[id]!;
  for (let i = 0; i < aircraft; i++) state.aircraft[`X${i}`] = { id: `X${i}`, airlineId: id, status: 'active' } as never;
  ensureMgmt(state, world);
  for (const dept of DEPARTMENTS) {
    const c = addCandidate(state, world, airline, dept);
    Object.assign(c, { skill: 3, experience: 12, traits: PLAIN });
    hireManager(state, world, id, c.id);
  }
  ensureTeams(state, world, airline);
  const weeks = (n: number) => { for (let i = 0; i < n * 7; i++) { state.time += 1440; teamsDailyStep(state, world, airline); } };
  return { state, id, airline, mg: airline.mgmt!, weeks };
}
const order = (s: ReturnType<typeof setup>, payload: object) => applyCommand(s.state, world, { type: 'SetTeam', airlineId: s.id, payload: { dept: 'network', ...payload } } as never);

describe('teams', () => {
  it('a usual team changes nothing: neither judgement, work nor money', () => {
    const s = setup();
    for (const dept of DEPARTMENTS) {
      const t = s.mg.teams![dept]!;
      expect(teamNoise(t)).toBeCloseTo(1, 5);
      expect(teamCostUsd(s.state, world, s.airline, t)).toBe(0);
      expect(looks(s.mg.heads[dept]!, 5)).toBe(5);
    }
    expect(teamNeed(s.state, s.airline, 'operations')).toBeGreaterThan(teamNeed(s.state, s.airline, 'network'));
  });

  it('a lean team saves money, looks at less, judges worse and gets grumpy; a strong one the reverse', () => {
    const [lean, normal, strong] = (['lean', 'normal', 'strong'] as const).map((size) => {
      const s = setup();
      expect(order(s, { size }).ok).toBe(true);
      s.weeks(52);
      return s;
    });
    const t = (s: ReturnType<typeof setup>) => s.mg.teams!.network!;
    expect(t(lean!).staff).toBeLessThan(t(normal!).staff);
    expect(t(strong!).staff).toBeGreaterThan(t(normal!).staff);
    expect(teamCostUsd(lean!.state, world, lean!.airline, t(lean!))).toBeLessThan(0);
    expect(teamCostUsd(strong!.state, world, strong!.airline, t(strong!))).toBeGreaterThan(0);
    expect(noiseOf(lean!.mg.heads.network!)).toBeGreaterThan(noiseOf(normal!.mg.heads.network!));
    expect(noiseOf(strong!.mg.heads.network!)).toBeLessThan(noiseOf(normal!.mg.heads.network!));
    expect(looks(lean!.mg.heads.network!, 8)).toBeLessThan(looks(strong!.mg.heads.network!, 8));
    expect(t(lean!).mood).toBeLessThan(t(normal!).mood);
    expect(strained(t(lean!))).toBe(true);
    expect(strained(t(normal!))).toBe(false);
  });

  it('training builds experience over years, none lets it fade', () => {
    const [none, more] = (['none', 'more'] as const).map((training) => {
      const s = setup();
      order(s, { training });
      s.weeks(104);
      return s.mg.teams!.network!.experience;
    });
    expect(more!).toBeGreaterThan(0.58);
    expect(none!).toBeLessThan(0.45);
  });

  it('a fast-growing airline outgrows its team for a while', () => {
    const s = setup(20);
    for (let i = 20; i < 80; i++) s.state.aircraft[`X${i}`] = { id: `X${i}`, airlineId: s.id, status: 'active' } as never;
    s.weeks(2);
    expect(strained(s.mg.teams!.operations)).toBe(true);
    s.weeks(60);
    expect(strained(s.mg.teams!.operations)).toBe(false);
  });

  it('small teams have no deputy; in bigger ones the deputy steps up, and is confirmed or goes back', () => {
    expect(setup(3).mg.teams!.network!.deputy).toBeUndefined();
    const s = setup();
    const deputy = s.mg.teams!.network!.deputy!;
    deputy.traits = PLAIN;
    fireManager(s.state, world, s.id, 'network');
    expect(s.mg.heads.network).toMatchObject({ name: deputy.name, acting: true });
    expect(applyCommand(s.state, world, { type: 'MoveHead', airlineId: s.id, payload: { dept: 'network', to: 'cargo' } })).toMatchObject({ ok: false, error: 'onlyActing' });
    // Someone from outside: back to being the deputy.
    const c = addCandidate(s.state, world, s.airline, 'network');
    hireManager(s.state, world, s.id, c.id);
    expect(s.mg.teams!.network!.deputy?.name).toBe(deputy.name);
    expect(s.mg.teams!.network!.deputy?.acting).toBeUndefined();
    // Again, and this time for good.
    fireManager(s.state, world, s.id, 'network');
    expect(applyCommand(s.state, world, { type: 'ConfirmHead', airlineId: s.id, payload: { dept: 'network' } }).ok).toBe(true);
    expect(s.mg.heads.network!.acting).toBeUndefined();
    expect(applyCommand(s.state, world, { type: 'ConfirmHead', airlineId: s.id, payload: { dept: 'network' } })).toMatchObject({ ok: false, error: 'notActing' });
    // Dismissing someone who only stands in leaves the seat empty and them in the team; a new deputy comes later.
    s.weeks(10);
    expect(s.mg.teams!.network!.deputy).toBeDefined();
    fireManager(s.state, world, s.id, 'network');
    const acting = s.mg.heads.network!;
    fireManager(s.state, world, s.id, 'network');
    expect(s.mg.heads.network).toBeUndefined();
    expect(s.mg.teams!.network!.deputy?.id).toBe(acting.id);
  });
});
