// Rivals renew their fleets (2026-12-22).
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import { aircraftTypeById } from '../data/aircraft';
import { programmeOfType } from '../data/programmes';
import type { Airport, Country } from '../data/types';
import { slow } from '../testing/slow';
import { aircraftFor } from './ai';
import { createGame } from './game';
import { programmeView, typeInService } from './programmes';
import { buildRealAirlines } from './realAirlines';
import { costAge, fleetNow, fleetRows, rivalFleetsDailyStep, rivalQueueYears, withFleet, youthPoints } from './rivalFleets';
import type { GameState } from './state';
import { MINUTES_PER_DAY, simTime, yearOf } from './time';
import { buildEngineWorld } from './world';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const game = (seed = 7) => createGame({ seed, startYear: 2026, timeMode: 'realtime', realism: 'realistic', scheduling: 'simple' });
/** Only the fleets, day by day. */
function run(state: GameState, from: number, to: number) {
  for (let t = from; t < to; t += MINUTES_PER_DAY) {
    state.time = t;
    rivalFleetsDailyStep(state, world);
  }
}
const START = simTime(2026, 11, 1);
const line = (state: GameState, id: string, type: string) => fleetRows(state, real.byId.get(id)!)?.find((r) => r.type === type);
const worldFleet = (state: GameState) => Object.values(state.ai.fleets!).reduce((n, f) => n + f.fleet.reduce((m, c) => m + c[2], 0), 0);

describe('rival fleets', () => {
  it('start with the real fleet and order book; nothing changes before', () => {
    const state = game();
    const dlh = real.byId.get('DLH')!;
    state.time = simTime(2026, 3, 1);
    rivalFleetsDailyStep(state, world);
    expect(state.ai.fleets).toBeUndefined();
    expect(withFleet(state.ai, dlh)).toBe(dlh);
    expect([costAge(state.ai, 'DLH', 2026), youthPoints(state.ai, 'DLH')]).toEqual([10, 0]);
    run(state, START, START + MINUTES_PER_DAY);
    expect(fleetNow(state.ai, dlh)).toBe(dlh.fleet.reduce((n, f) => n + f.inService, 0));
    expect(line(state, 'DLH', 'A359')!.orders).toBe(10);
    expect(costAge(state.ai, 'DLH', 2026)).toBeCloseTo(10, 0);
    // Fleet tables without an orders column no longer turn seats into orders.
    expect(real.byId.get('NVD')?.fleet.every((f) => f.orders === 0) ?? true).toBe(true);
  });

  it(
    'renew over the years: orders arrive, old types go, the world fleet grows believably',
    () => {
      const state = game();
      run(state, START, simTime(2041, 1, 1));
      const n0 = 26_600;
      const perYear = (worldFleet(state) / n0) ** (1 / 14) - 1;
      expect(perYear).toBeGreaterThan(0.02);
      expect(perYear).toBeLessThan(0.045);
      // Emirates: 777-9s in, A380s and 777-300ERs going.
      expect(line(state, 'UAE', 'B779')!.count).toBeGreaterThan(100);
      expect(line(state, 'UAE', 'B77W')!.count).toBeLessThan(90);
      // Nobody adds used A380s.
      expect(line(state, 'UAE', 'A388')!.count).toBeLessThan(116);
      // Small orders of a late programme arrive too.
      expect(line(state, 'DLH', 'B779')!.count).toBeGreaterThan(10);
      expect(line(state, 'DLH', 'B744')?.count ?? 0).toBeLessThan(4);
      // Own orders, none of a type that isn't launched, and nothing flies before its entry into service.
      let own = 0;
      for (const f of Object.values(state.ai.fleets!)) {
        for (const o of f.book) {
          if (o.own) own++;
          if (programmeOfType.has(o.type)) expect(['study', 'shelved', 'cancelled']).not.toContain(programmeView(state.seed, o.type, state.time)!.stage);
        }
        for (const [type, built, count] of f.fleet) {
          expect(count).toBeGreaterThan(0);
          expect(built).toBeLessThanOrEqual(yearOf(state.time));
          if (programmeOfType.has(type)) expect(typeInService(state.seed, aircraftTypeById.get(type)!, state.time)).toBe(true);
        }
        expect(Math.abs(f.youth ?? 0)).toBeLessThanOrEqual(3);
      }
      expect(own).toBeGreaterThan(100);
      // The AI plans with the new fleet, and queues for new types are longer once rivals ordered them.
      const uae = withFleet(state.ai, real.byId.get('UAE')!);
      expect(aircraftFor(uae, 12_000, 2041)!.type.id).toBe('B779');
      expect(Math.max(...[...programmeOfType.keys()].map((id) => rivalQueueYears(state, aircraftTypeById.get(id)!)))).toBeGreaterThan(0.5);
      expect(state.messages.some((m) => m.kind === 'rivalOrder')).toBe(true);
    },
    slow(20_000),
  );

  it('an old save catches up quietly, and airlines out of the game leave the list', () => {
    const state = game();
    const messages = state.messages.length;
    state.time = simTime(2035, 5, 1);
    rivalFleetsDailyStep(state, world);
    expect(state.messages.length).toBe(messages);
    expect(line(state, 'UAE', 'B779')!.count).toBeGreaterThan(20);
    state.ai.airlines.UAE = { status: 'bankrupt', health: 0 };
    rivalFleetsDailyStep(state, world);
    expect(state.ai.fleets!.UAE).toBeUndefined();
  });

  it('Russian airlines order Russian aircraft, Western ones neither Russian nor Chinese', () => {
    const state = game();
    run(state, START, simTime(2034, 1, 1));
    const sbi = state.ai.fleets!.SBI?.book.filter((o) => o.own).map((o) => aircraftTypeById.get(o.type)!.manufacturer) ?? [];
    expect(sbi.every((m) => !['Airbus', 'Boeing', 'Embraer'].includes(m))).toBe(true);
    for (const id of ['DLH', 'RYR', 'DAL', 'BAW']) for (const o of state.ai.fleets![id]!.book) expect(['COMAC', 'Irkut', 'Yakovlev', 'Tupolev', 'Sukhoi']).not.toContain(aircraftTypeById.get(o.type)!.manufacturer);
  });
});
