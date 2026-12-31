// The own training centre: simulators, hours for others, cadets, pilot school (2026-12-31).
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import { TYPE_RATING_USD, TYPE_RATING_WEEKS } from '../data/crews';
import { CADETS, SIMULATOR } from '../data/training';
import type { Airport, Country } from '../data/types';
import { applyCommand } from './commands';
import { createGame } from './game';
import type { RealAirlines } from './realAirlines';
import type { GameState } from './state';
import { MINUTES_PER_DAY } from './time';
import { bondedAt, centreOutlook, courseTerms, simulatorNeeds, trainingDailyStep, trainingNow, trainingPerDay, trainingValue, trainingYear, type TrainingPlan } from './training';
import { buildEngineWorld } from './world';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);
/** Some smaller airlines in Vienna's reach, and a giant with simulators of its own. */
const airline = (id: string, n: number) => ({ id, name: id, hubs: ['LOWW'], bases: [], fleet: [{ type: 'A320', inService: n, orders: 0, seats: 180 }] });
const busy = { ...world, realAirlines: { byId: new Map([['a', airline('a', 40)], ['b', airline('b', 50)], ['c', airline('c', 300)]]) } as unknown as RealAirlines };
const DAY = MINUTES_PER_DAY;

function game(pilots = 400) {
  const state = createGame({ seed: 5, startYear: 2026, timeMode: 'turns', realism: 'realistic' } as never, world);
  const id = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Test', iata: 'TT', icao: 'TTT', primary: '#cc0000', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200e6, controller: 'human', model: 'network' } } as never) as { id: string }).id;
  const me = state.airlines[id]!;
  me.crew = { stations: { LOWW: { pilots: { A320: { captains: pilots / 2, firstOfficers: pilots / 2 } }, cabin: 0, pay: 1, pipeline: [] } }, auto: false, hired: {} };
  return { state, id, me, run: (type: string, payload: object = {}) => applyCommand(state, world, { type, airlineId: id, payload } as never) as { ok: boolean; error?: string } };
}
const days = (state: GameState, n: number) => {
  for (let i = 0; i < n; i++) {
    state.time += DAY;
    trainingDailyStep(state, busy);
  }
};
const plan = (n: number, used?: boolean): TrainingPlan => ({ airportId: 'LOWW', bays: 2, sims: Array.from({ length: n }, () => ({ family: 'A320', ...(used ? { used } : {}) })), others: true, hourPrice: 'usual' });

describe('training centre', () => {
  it('pays for big airlines, not for small ones, and never sells more hours than there are', () => {
    const small = game(60);
    const big = game(600);
    expect(centreOutlook(small.state, busy, small.me, plan(1)).net).toBeLessThan(0);
    expect(centreOutlook(big.state, busy, big.me, plan(1)).net).toBeGreaterThan(0);
    const f = trainingYear(big.state, busy, big.me, plan(1), 1).families[0]!;
    expect(f.own + f.group + f.others).toBeLessThanOrEqual(SIMULATOR.hoursYear);
    // Far more pilots than one simulator can take: the rest still rent.
    const huge = game(2000);
    expect(trainingYear(huge.state, busy, huge.me, plan(1), 1).families[0]!.cover).toBeLessThan(0.5);
    // A dearer hour finds fewer customers.
    const sold = (hourPrice: 'low' | 'usual' | 'high') => trainingYear(small.state, busy, small.me, { ...plan(1), hourPrice }, 1).families[0]!.others;
    expect(sold('low')).toBeGreaterThan(sold('usual'));
    expect(sold('high')).toBeLessThan(sold('usual'));
  });

  it('is built, paid in two parts, saves rent and makes type ratings cheaper and quicker', () => {
    const { state, id, me, run } = game();
    const cash = me.cash.amount;
    expect(run('BuildTraining', { airportId: 'LOWW', bays: 2, sims: plan(3).sims }).error).toBe('trainingInvalid');
    expect(run('BuildTraining', { airportId: 'LOWW', bays: 2, sims: plan(1).sims }).ok).toBe(true);
    const first = cash - me.cash.amount;
    expect(first).toBeGreaterThan(0);
    expect(run('BuildTraining', { airportId: 'LOWW', bays: 2, sims: [] }).error).toBe('trainingExists');
    expect(trainingNow(state, busy, me)).toBeNull();
    days(state, 560);
    expect(me.training!.centre!.open).toBe(true);
    expect(me.training!.sims[0]!.open).toBe(true);
    // 30 % on signing, 70 % at the opening.
    expect((cash - me.cash.amount) / first).toBeCloseTo(1 / 0.3, 0);
    expect(trainingValue(me, state.time)).toBeCloseTo(cash - me.cash.amount, -6);
    // Customers come little by little.
    const early = trainingNow(state, busy, me)!.others;
    days(state, 400);
    expect(trainingNow(state, busy, me)!.others).toBeGreaterThan(early);
    expect(trainingPerDay(state, busy, me).usd).toBeLessThan(0);
    const terms = courseTerms(me, 'A320');
    expect(terms.ratingUsd).toBeLessThan(TYPE_RATING_USD);
    expect(terms.ratingWeeks).toBe(TYPE_RATING_WEEKS - 1);
    expect(courseTerms(me, 'B777').ratingUsd).toBe(TYPE_RATING_USD);
    // A second one for the free bay, no third; selling brings part of the value back.
    expect(run('BuySimulator', { family: 'A320', used: true }).ok).toBe(true);
    expect(run('BuySimulator', { family: 'A320' }).error).toBe('trainingFull');
    const before = me.cash.amount;
    expect(run('SellTraining').ok).toBe(true);
    expect(me.cash.amount).toBeGreaterThan(before);
    expect(me.training!.sims).toHaveLength(0);
    expect(state.airlines[id]!.training!.centre).toBeUndefined();
  });

  it('airlines of a group and subsidiaries use the group’s centre', () => {
    const { me, run } = game();
    me.board = { ...(me.board ?? {}), owner: 'group' } as never;
    expect(run('BuildTraining', { airportId: 'LOWW', bays: 2, sims: [] }).error).toBe('trainingGroup');
    expect(run('OpenSchool').error).toBe('trainingGroup');
  });

  it('cadets finish after 18 months, most of them, and stay when the airline paid', () => {
    const { state, id, me, run } = game();
    expect(run('StartClass', { station: 'LOWW', family: 'A320', size: 24, pay: 'airline' }).error).toBe('cadetsNoFamily');
    state.aircraft.X = { id: 'X', airlineId: id, typeId: 'A320', status: 'active' } as never;
    expect(run('StartClass', { station: 'LOWW', family: 'A320', size: 24, pay: 'airline' }).ok).toBe(true);
    const cash = me.cash.amount;
    days(state, 300);
    expect(me.cash.amount).toBeLessThan(cash);
    expect(me.crew!.stations.LOWW!.pipeline).toHaveLength(0);
    days(state, 260);
    const batch = me.crew!.stations.LOWW!.pipeline[0]!;
    expect(batch).toMatchObject({ role: 'firstOfficer', family: 'A320', source: 'cadet' });
    expect(batch.count).toBeGreaterThan(24 * (1 - CADETS.dropOut * 5));
    expect(batch.count).toBeLessThanOrEqual(24);
    expect(bondedAt(me, 'LOWW', state.time)).toBe(batch.count);
    expect(simulatorNeeds(me)[0]!.pilots).toBe(400);
    // Too many at once for this airline.
    for (let i = 0; i < 3; i++) run('StartClass', { station: 'LOWW', family: 'A320', size: 48, pay: 'cadet' });
    expect(run('StartClass', { station: 'LOWW', family: 'A320', size: 48, pay: 'cadet' }).error).toBe('cadetsTooMany');
  });
});
