// The career ladder (2027-01-01): standing, headhunters, and moving to a real airline in the same world.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import winterJson from '../data/generated/routes-eurostat-winter.json';
import type { Airport, Country } from '../data/types';
import { getAircraftType } from '../data/aircraft';
import { JOB_AIRLINES, RUNGS } from '../data/jobs';
import { advance } from './advance';
import { economyCabin } from './cabins';
import { applyCommand } from './commands';
import { competitorsOn } from './economics';
import { createGame, migrate } from './game';
import { answerJob, interviewChance, jobOffers, jobsDailyStep, ladder, LADDER, standing } from './jobs';
import { nextJobProblem, nextWorld } from './nextJob';
import { buildRealAirlines } from './realAirlines';
import { ensureBoard } from './board';
import { ensureEquity } from './shares';
import { withStartups } from './startups';
import { validateCabin } from './cabins';
import type { GameState } from './state';
import { MINUTES_PER_DAY, simTime } from './time';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson, undefined, undefined, winterJson as never);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const DAY = MINUTES_PER_DAY;
const YEAR = 365.25 * DAY;
const at = (s: GameState) => withStartups(world, s);

const START = simTime(2029, 6, 2);
let founded: { state: GameState; id: string } | undefined;
/** A founded airline in summer 2029 with one aircraft, a good record and its owners. */
function ceo(margin = 0.08, aircraft = 30, years = 4) {
  founded ??= found();
  const { state, id } = structuredClone(founded);
  state.career!.jobs = [{ airline: 'Old Air', from: START - years * YEAR, to: START, reason: 'left', margin, aircraft }];
  return { state, id };
}
function found() {
  const state = createGame({ seed: 21, startYear: 2026, startTime: START, timeMode: 'weekly', realism: 'realistic', scheduling: 'simple', career: { jobs: [], wealthEur: 2_000_000 } }, world);
  const r = applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Ladder Air', iata: 'L9', icao: 'LDR', primary: '#123456', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } });
  const id = (r as { id: string }).id;
  state.aircraft.T1 = { id: 'T1', typeId: 'A20N', airlineId: id, registration: 'OE-LT1', builtYear: 2022, seats: 180, cabin: economyCabin(getAircraftType('A20N'), 180), status: 'active', deliveryAt: state.time, locationId: 'LOWW' };
  expect(applyCommand(state, world, { type: 'OpenRoute', airlineId: id, payload: { destinationId: 'LEMG', aircraftId: 'T1', frequency: 7, fareFactor: 0.9 } } as never)).toMatchObject({ ok: true });
  ensureEquity(state);
  ensureBoard(state);
  return { state, id };
}

describe('the career ladder', () => {
  it('standing grows with years, results and size, and falls with a dismissal', { timeout: slow(60_000) }, () => {
    const points = (m: number, n: number, y: number) => standing(ceo(m, n, y).state).points;
    expect(points(0.08, 30, 4)).toBeGreaterThan(points(0, 30, 4) + 10);
    expect(points(0.08, 90, 4)).toBeGreaterThan(points(0.08, 10, 4) + 5);
    expect(points(0.08, 30, 6)).toBeGreaterThan(points(0.08, 30, 2) + 10);
    const { state } = ceo();
    const before = standing(state).points;
    state.career!.jobs[0]!.reason = 'dismissed';
    expect(standing(state).points).toBeLessThan(before - 15);
  });

  it('asks for more on every step; nobody starts at the top', () => {
    const open = (m: number, n: number, y: number) => ladder(ceo(m, n, y).state, world).filter((r) => !r.missing.length).map((r) => r.rung);
    expect(open(0.05, 5, 0.5)).toEqual([]);
    expect(Math.max(...open(0.05, 20, 3))).toBe(2);
    expect(Math.max(...open(0.08, 90, 8))).toBe(4);
    for (const r of [2, 3, 4] as const) expect(RUNGS[r].standing).toBeGreaterThan(RUNGS[(r - 1) as 1].standing);
  });

  it('a headhunter calls for a vacant post, the board decides after the interview, and a no is a no for a year', () => {
    const { state } = ceo();
    // Some month with an open post the player is good enough for.
    let calls = 0;
    for (let m = 0; m < 36 && !calls; m++) {
      state.time = simTime(2029 + Math.floor((6 + m) / 12), ((6 + m) % 12) + 1, 5);
      jobsDailyStep(state, world);
      calls = state.career!.offers?.length ?? 0;
    }
    expect(calls).toBe(1);
    const o = state.career!.offers![0]!;
    expect(o.status).toBe('called');
    expect(state.messages.some((x) => x.kind === 'jobCall')).toBe(true);
    expect(nextJobProblem(state, world, o.realId, [])).toBe('jobNotNow');
    expect(answerJob(state, o.realId, true)).toBeNull();
    expect(o.status).toBe('interview');
    const copy = structuredClone(state);
    const decision = o.until;
    for (const s of [state, copy]) {
      s.time = decision;
      jobsDailyStep(s, world);
    }
    // The same answer when the game is loaded again.
    expect(copy.career).toEqual(state.career);
    const kind = state.career!.offers!.length ? 'jobOffer' : 'jobNo';
    expect(state.messages.some((x) => x.kind === kind)).toBe(true);
    if (kind === 'jobOffer') expect(nextJobProblem(state, world, o.realId, [])).toBeNull();
    else expect(state.career!.rest![o.realId]).toBeGreaterThan(state.time + 300 * DAY);
    expect(interviewChance(1, { points: 90, parts: {}, years: 9, margin: 0.1, aircraft: 90 })).toBe(0.95);
  });

  it('without a job: airlines that would take you, never the one that fired you', () => {
    const { state } = ceo(0.08, 40, 5);
    state.career!.jobs[0] = { ...state.career!.jobs[0]!, realId: 'FIN', reason: 'dismissed', margin: 0.08 };
    state.dismissed = state.time;
    const list = jobOffers(state, world);
    expect(list.length).toBeGreaterThan(0);
    expect(list).not.toContain('FIN');
    const poor = ceo(-0.2, 3, 1).state;
    poor.dismissed = poor.time;
    expect(jobOffers(poor, world)).toEqual([]);
  });

  it('the next job starts in the same world; the old airline flies on as a rival', { timeout: slow(60_000) }, () => {
    const { state, id } = ceo();
    advance(state, at, state.time + 10 * DAY);
    state.world.fuel = 4.44;
    const before = JSON.stringify(state);
    const next = nextWorld(state, at(state));
    expect(JSON.stringify(state)).toBe(before);
    expect(next.seed).toBe(state.seed);
    expect(next.time).toBeGreaterThan(state.time);
    expect(next.time - state.time).toBeLessThanOrEqual(DAY);
    expect(next.world).toEqual(state.world);
    expect(next.career!.jobs.at(-1)).toMatchObject({ airline: 'Ladder Air', reason: 'left', aircraft: 1 });
    expect(next.career!.wealthEur).toBeGreaterThan(1_900_000);
    const r = applyCommand(next, at(next), { type: 'TakeOverAirline', payload: { realId: 'BEL' } });
    expect(r).toMatchObject({ ok: true });
    const me = next.airlines[(r as { id: string }).id]!;
    expect([me.name, me.hubId]).toEqual(['Brussels Airlines', 'EBBR']);
    // Ladder Air still flies Vienna–Málaga.
    const former = at(next).realAirlines!.byId.get(Object.keys(next.ai.startups!).find((k) => k.startsWith('*F'))!)!;
    expect([former.name, former.hubs[0], former.startup!.former]).toMatchObject(['Ladder Air', 'LOWW', expect.any(String)]);
    const rivals = competitorsOn(at(next), world.airportById.get('LOWW')!, world.airportById.get('LEMG')!, undefined, next.ai)!;
    expect(rivals.find((c) => c.airlineId === former.id)?.weekly).toBe(7);
    expect(next.airlines[id]).toBeUndefined();
    advance(next, at, next.time + 40 * DAY);
    expect(next.finance[me.id]!.history.length).toBeGreaterThan(3);
    expect(me.equity!.playerCash).toBeGreaterThan(1_900_000);
    expect(migrate(structuredClone(next))).not.toBeNull();
  });
});

describe('the airlines on the ladder', () => {
  it('have a hub, a fleet and sound figures; each can be run', { timeout: slow(90_000) }, () => {
    expect(new Set(LADDER.map((x) => x.id)).size).toBe(LADDER.length);
    for (const j of JOB_AIRLINES) {
      const a = real.byId.get(j.id)!;
      expect(a, j.id).toBeDefined();
      expect(a.hubs, j.id).toContain(j.hubId);
      expect(j.revenueEur, j.id).toBeGreaterThan(1e9);
    }
    for (const id of ['ICE', 'FIN', 'SWR']) {
      const state = createGame({ seed: 4, startYear: 2026, startTime: simTime(2026, 11, 2), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
      const r = applyCommand(state, world, { type: 'TakeOverAirline', payload: { realId: id } });
      expect(r, id).toMatchObject({ ok: true });
      const me = state.airlines[(r as { id: string }).id]!;
      const fleet = Object.values(state.aircraft);
      const now = fleet.filter((a) => a.status === 'active');
      expect(now.length, id).toBe(real.byId.get(id)!.fleet.reduce((n, f) => n + f.inService, 0));
      expect(new Set(fleet.map((a) => a.registration)).size).toBe(fleet.length);
      for (const a of fleet) expect(validateCabin(getAircraftType(a.typeId), a.cabin)).toBeNull();
      const leased = now.filter((a) => a.lease).length / now.length;
      expect(leased).toBeGreaterThan(0.35);
      expect(leased).toBeLessThan(0.55);
      // Nearly every aircraft has work.
      const idle = now.filter((a) => !Object.values(state.flights).some((f) => f.aircraftId === a.id)).length;
      expect(idle / now.length, id).toBeLessThan(0.06);
      expect(me.partners!.length, id).toBeGreaterThan(0);
    }
  });
});
