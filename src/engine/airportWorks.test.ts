// Airports' own projects (2026-12-29, step 4 of the own airports).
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
import { advance } from './advance';
import { balanceSheet } from './debt';
import { ensureMgmt } from './managers';
import { REAL_WORKS } from '../data/airportProjects';
import { airportWorksDailyStep, approval, sayAt, waivedCharges } from './airportWorks';
import { conditionsOf } from './worldEvents';
import { gatesAt } from './hub';
import { freeSlots, slotUse } from './slots';
import { payValueYear, workOutlook, workReview } from './hubMgmt';
import type { AirportWork, GameState } from './state';
import { MINUTES_PER_DAY, simTime } from './time';
import { buildEngineWorld } from './world';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);


// One takeover played for two weeks, copied for each test.
const start = createGame({ seed: 5, startYear: 2026, startTime: simTime(2026, 11, 2), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' }, world);
const taken = applyCommand(start, world, { type: 'TakeOverAirline', payload: { realId: 'AUA' } }) as { id: string };
advance(start, world, start.time + 14 * MINUTES_PER_DAY);
const austrian = () => {
  const state = structuredClone(start);
  return { state, id: taken.id, airline: state.airlines[taken.id]! };
};
const VIE = 'LOWW';


const use = (s: GameState) => (id: string) => slotUse(world, id, s.time, s);
/** Only the airports' projects, day by day (the airlines stand still). */
const days = (s: GameState, until: number) => {
  while (s.time < until) {
    s.time += MINUTES_PER_DAY;
    airportWorksDailyStep(s, world, use(s));
  }
};
const plan = (x: Partial<AirportWork> = {}): AirportWork => ({
  id: 'test', airportId: VIE, kind: 'runway', status: 'planned', usd: 1e9, slots: 0.3, gates: 10, rise: 0.1, chance: 1, announcedAt: 0,
  decisionAt: simTime(2028, 1, 1), opensAt: simTime(2032, 1, 1), ...x,
});

describe("airports' own projects", () => {
  it('the real ones are there; what opens brings slots, gates and higher charges', () => {
    const { state } = austrian();
    airportWorksDailyStep(state, world, use(state));
    expect(state.airportWorks!.length).toBe(REAL_WORKS.length);
    for (const r of REAL_WORKS) expect(world.airportById.has(r.airport), r.id).toBe(true);
    const before = { gates: gatesAt(world.airportById.get(VIE)!, state).contact, charges: conditionsOf(state, world).charges?.(VIE) ?? 1 };
    days(state, simTime(2029, 1, 1));
    expect(state.airportWorks!.find((w) => w.id === 'vie-t3')!.status).toBe('open');
    expect(gatesAt(world.airportById.get(VIE)!, state).contact).toBeGreaterThan(before.gates);
    expect(conditionsOf(state, world).charges!(VIE)).toBeGreaterThan(before.charges);
  });

  it('new room is free at first and fills up over the years', () => {
    const { state } = austrian();
    const free = () => freeSlots(state, world, 'EGLL', 24 + 10);
    state.airportWorks = [plan({ airportId: 'EGLL', status: 'building', opensAt: simTime(2029, 1, 1) })];
    days(state, simTime(2028, 12, 31));
    expect(free()).toBe(0);
    days(state, simTime(2029, 1, 3));
    const fresh = free();
    expect(fresh).toBeGreaterThan(5);
    days(state, simTime(2037, 1, 1));
    expect(free()).toBeLessThan(fresh);
  });

  it('your word moves the odds; money spares you the higher charges, half comes back after a refusal', () => {
    const { state, id, airline } = austrian();
    const w = plan({ chance: 0.5 });
    state.airportWorks = [w];
    const say = (stance: 'support' | 'oppose' | 'pay' | 'none', share?: number) => applyCommand(state, world, { type: 'AirportStance', airlineId: id, payload: { workId: 'test', stance, ...(share ? { share } : {}) } });
    const { share, weight } = sayAt(state, world, airline, VIE);
    expect(share).toBeGreaterThan(0.2);
    expect(say('support').ok).toBe(true);
    expect(approval(state, world, w)).toBeCloseTo(0.5 + weight);
    expect(say('oppose').ok).toBe(true);
    expect(approval(state, world, w)).toBeCloseTo(0.5 - weight);
    expect(say('pay', 0.3)).toMatchObject({ ok: false, error: 'workShare' });
    airline.cash.amount = 3e8;
    expect(say('pay', 0.1).ok).toBe(true);
    expect(say('support')).toMatchObject({ ok: false, error: 'workPaid' });
    expect(balanceSheet(state, airline).other).toBeGreaterThan(5e6);
    const yes = structuredClone(state);
    yes.airportWorks![0]!.chance = 5;
    yes.airlines[id]!.cash.amount = 3e8;
    days(yes, simTime(2036, 1, 1));
    const built = yes.airportWorks!.find((x) => x.id === 'test')!;
    expect(built.status).toBe('open');
    expect(yes.airlines[id]!.workStakes![0]!.paidUsd).toBeCloseTo(1e8, -3);
    expect(waivedCharges(yes, yes.airlines[id]!).get(VIE)).toBeCloseTo(built.rise);
    w.chance = -5;
    w.courts = 1;
    const cash = airline.cash.amount;
    // (The odds never go below 5 %: another project id if this seed is the lucky one.)
    days(state, simTime(2028, 1, 2));
    if (w.status === 'refused') {
      expect(airline.cash.amount).toBeGreaterThan(cash);
      expect(airline.workStakes).toHaveLength(0);
    }
  });

  it('the head of network takes a side', () => {
    const { state, airline } = austrian();
    const w = plan();
    state.airportWorks = [w];
    ensureMgmt(state, world);
    airline.mgmt!.proposals = [];
    airline.cash.amount = 4e8;
    const o = workOutlook(state, world, airline, w);
    expect(o.charges).toBeGreaterThan(1e6);
    expect(payValueYear(w, o, 0.05)).toBeLessThan(o.charges);
    workReview(state, world, airline, airline.mgmt!.heads.network!);
    const p = airline.mgmt!.proposals.filter((x) => x.kind === 'airportWork');
    expect(p).toHaveLength(1);
  });

  it('over 25 years: some are refused, some late, full airports get room', () => {
    const { state } = austrian();
    days(state, simTime(2052, 1, 1));
    const done = state.airportWorks!.filter((w) => w.status === 'open' || w.status === 'refused');
    expect(done.filter((w) => w.status === 'refused').length).toBeGreaterThan(3);
    expect(done.filter((w) => w.slip?.known).length).toBeGreaterThan(5);
  });
});
