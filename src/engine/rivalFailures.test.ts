// Other airlines run out of money: more often in bad times, big ones shrink in court, rich countries save theirs (2026-12-26).
import { beforeAll, describe, expect, it } from 'vitest';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import type { Airport, Country } from '../data/types';
import { FAILURES } from '../data/rivalFailures';
import { composePartners } from './alliances';
import { applyCommand } from './commands';
import { competitorsOn } from './economics';
import { createGame } from './game';
import { buildRealAirlines } from './realAirlines';
import { failureReview, finances, inTrouble, refill } from './rivalFailures';
import { aiExtraMovements, aiMovementsChanged } from './slots';
import type { AiAirlineState, GameState } from './state';
import { MINUTES_PER_DAY } from './time';
import { buildEngineWorld, type EngineWorld } from './world';
import { REAL_DATA_END } from './worldEvents';

const DAY = MINUTES_PER_DAY;
const YEAR = 365 * DAY;
const ALL = ['EU', 'NA', 'SA', 'AS', 'AF', 'OC'];
let world: EngineWorld;
beforeAll(() => {
  const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
  world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
});

const newGame = () => {
  const state = createGame({ seed: 5, startYear: 2026, startTime: REAL_DATA_END, timeMode: 'realtime', realism: 'realistic', scheduling: 'simple' });
  const r = applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Danube Air', iata: 'D7', icao: 'DNB', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } });
  return { state, airlineId: (r as { id: string }).id };
};
const statusOf = (state: GameState, id: string): AiAirlineState => (state.ai.airlines[id] ??= { status: 'active', health: 0 });

/** Two years of monthly looks at every airline in a few games. */
function twoYears(event: null | 'recession' | 'pandemicSevere') {
  const n = { closed: 0, bigClosed: 0, court: 0, rescued: 0, rescuedPoor: 0 };
  const { state } = newGame();
  for (const seed of [101, 202, 303, 404]) {
    state.seed = seed;
    state.ai.airlines = {};
    const start = REAL_DATA_END;
    state.world!.events = event ? [{ id: 'X', kind: event, start, end: start + 2.5 * YEAR, depth: event === 'recession' ? 0.13 : 0.7, ...(event === 'recession' && { continents: ALL }), profile: [[start, 1], [start + 2.5 * YEAR, 1]] }] : [];
    for (let m = 1; m <= 26; m++) {
      state.time = start + m * 28 * DAY;
      state.world!.fuelHistory = [];
      state.messages = [];
      for (const a of world.realAirlines!.byId.values()) {
        const s = statusOf(state, a.id);
        if (s.status !== 'active') continue;
        const [court, aided] = [s.court, s.aided];
        if (failureReview(state, world, a, s)) {
          n.closed++;
          if (a.fleet.reduce((k, f) => k + f.inService, 0) >= 80) n.bigClosed++;
        }
        if (s.court && !court) n.court++;
        if (s.aided !== aided) {
          n.rescued++;
          if ((world.countries[a.country ?? '']?.gdpPerCapitaUsd ?? 0) < 10_000) n.rescuedPoor++;
        }
      }
    }
  }
  return { ...n, share: n.closed / 4 / 2 / world.realAirlines!.byId.size };
}

describe('airlines that fail', () => {
  it('about 2 % a year normally, twice as many in a recession; a pandemic costs fewer because states pay', () => {
    const calm = twoYears(null);
    const recession = twoYears('recession');
    const pandemic = twoYears('pandemicSevere');
    expect(calm.share).toBeGreaterThan(0.01);
    expect(calm.share).toBeLessThan(0.028);
    expect(recession.closed / calm.closed).toBeGreaterThan(1.7);
    expect(recession.closed / calm.closed).toBeLessThan(3);
    expect(recession.court).toBeGreaterThan(calm.court);
    expect(pandemic.closed).toBeLessThan(recession.closed);
    expect(pandemic.rescued).toBeGreaterThan(4 * calm.rescued);
    // Mostly rich countries' airlines; big ones nearly always survive.
    expect(pandemic.rescuedPoor).toBeLessThan(pandemic.rescued / 2);
    expect(calm.bigClosed + recession.bigClosed + pandemic.bigClosed).toBeLessThan(6);
  }, 60_000);

  it('nothing happens before the real data ends', () => {
    const { state } = newGame();
    state.time = REAL_DATA_END - DAY;
    for (const a of world.realAirlines!.byId.values()) expect(failureReview(state, world, a, { status: 'active', health: -1 })).toBe(false);
    expect(finances(state, [...world.realAirlines!.byId.values()][0]!)).toBeNull();
  });

  it('a closed airline: the others take over part of its flights in time, its slots come free, its codeshare ends', () => {
    const { state, airlineId } = newGame();
    const lhr = world.airportById.get('EGLL')!;
    const jfk = world.airportById.get('KJFK')!;
    const before = competitorsOn(world, lhr, jfk, undefined, state.ai)!;
    const total = (l: { weekly: number }[]) => l.reduce((n, c) => n + c.weekly, 0);
    const gone = before.find((c) => c.name === 'Virgin Atlantic')!;
    state.airlines[airlineId]!.codeshares = [{ partnerId: gone.airlineId, since: state.time }] as never;
    composePartners(state, world, state.airlines[airlineId]!);
    expect(state.airlines[airlineId]!.partners).toContain(gone.airlineId);
    const s = statusOf(state, gone.airlineId);
    s.status = 'bankrupt';
    s.since = state.time;
    aiMovementsChanged(state);
    expect(total(competitorsOn(world, lhr, jfk, undefined, state.ai)!)).toBeCloseTo(total(before) - gone.weekly, 0);
    expect(aiExtraMovements(state, world, 'EGLL')).toBeLessThan(0);
    for (let m = 0; m < 14; m++) refill(s);
    const after = competitorsOn(world, lhr, jfk, undefined, state.ai)!;
    expect(after.some((c) => c.airlineId === gone.airlineId)).toBe(false);
    expect(total(after)).toBeGreaterThan(total(before) - gone.weekly);
    expect(total(after)).toBeLessThan(total(before));
    composePartners(state, world, state.airlines[airlineId]!);
    expect(state.airlines[airlineId]!.codeshares).toHaveLength(0);
    expect(inTrouble(state, world).map((x) => x.what)).toEqual(['closed']);
  });

  it('court protection: fewer flights, back bit by bit afterwards', () => {
    const { state } = newGame();
    const vie = world.airportById.get('LOWW')!;
    const fra = world.airportById.get('EDDF')!;
    const of = (id: string) => competitorsOn(world, vie, fra, undefined, state.ai)!.find((c) => c.airlineId === id)!.weekly;
    const c = [...competitorsOn(world, vie, fra, undefined, state.ai)!].sort((a, b) => b.weekly - a.weekly)[0]!;
    const airline = world.realAirlines!.byId.get(c.airlineId)!;
    const s = statusOf(state, c.airlineId);
    s.court = { since: state.time, until: state.time + 300 * DAY };
    s.cut = FAILURES.courtCut;
    expect(of(c.airlineId)).toBeCloseTo(c.weekly * (1 - FAILURES.courtCut), 0);
    state.time += 10 * DAY;
    failureReview(state, world, airline, s);
    expect(s.court).toBeDefined();
    // (Try days until the court lets it go: a few are wound up after all.)
    state.time += 300 * DAY;
    failureReview(state, world, airline, s);
    if (s.status === 'active') {
      expect(s.court).toBeUndefined();
      for (let m = 0; m < 12; m++) {
        state.time += 28 * DAY;
        failureReview(state, world, airline, s);
      }
      expect(s.cut).toBeUndefined();
      expect(of(c.airlineId)).toBe(c.weekly);
    }
  });
});
