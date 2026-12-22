// Future aircraft programmes (2026-12-22).
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import { getAircraftType } from '../data/aircraft';
import { PROGRAMMES } from '../data/programmes';
import type { Airport, Country } from '../data/types';
import { applyCommand } from './commands';
import { createGame } from './game';
import { launchFactor, orderBlockIn, programmeView, programmesDailyStep, timelineOf } from './programmes';
import { simTime, yearOf } from './time';
import { buildEngineWorld } from './world';
import { REAL_DATA_END } from './worldEvents';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);
const prog = (id: string) => PROGRAMMES.find((p) => p.id === id)!;

function startup(seed: number) {
  const state = createGame({ seed, startYear: 2026, startTime: simTime(2026, 11, 2), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
  const r = applyCommand(state, world, {
    type: 'FoundAirline',
    payload: { name: 'Danube Air', iata: 'D8', icao: 'DNF', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' },
  }) as { ok: true; id: string };
  delete state.airlines[r.id]!.crew;
  return { state, airlineId: r.id };
}

describe('aircraft programmes', () => {
  it('the past stays real; the future is late more often than not, and differs per game', () => {
    for (const seed of [1, 2, 3]) {
      const tl = timelineOf(seed, prog('b777x'));
      expect(yearOf(tl.launch)).toBe(2013);
      expect(yearOf(tl.firstFlight)).toBe(2020);
      expect(tl.eis).toBeGreaterThanOrEqual(tl.plannedEis);
    }
    let late = 0;
    let shelved = 0;
    const eisYears = new Set<number>();
    for (let seed = 1; seed <= 200; seed++) {
      const tl = timelineOf(seed, prog('airbus-ngsa'));
      if (tl.eis > tl.plannedEis) late++;
      eisYears.add(yearOf(tl.eis));
      if (timelineOf(seed, prog('a220-500')).neverLaunched) shelved++;
      // Every stage in order, delays announced after the real data ends and before the planned date.
      for (const p of PROGRAMMES) {
        const t = timelineOf(seed, p);
        expect(t.firstFlight).toBeLessThan(t.certified);
        expect(t.certified).toBeLessThan(t.eis);
        for (const d of t.delays) {
          expect(d.at).toBeGreaterThan(REAL_DATA_END);
          expect(d.at).toBeLessThan(t.plannedEis);
        }
      }
    }
    expect(late).toBeGreaterThan(150);
    expect(eisYears.size).toBeGreaterThan(3);
    expect(shelved).toBeGreaterThan(25);
    expect(shelved).toBeLessThan(80);
  });

  it('launched types can be ordered as a launch customer; studied ones not yet', () => {
    const { state, airlineId } = startup(4);
    expect(orderBlockIn(state, getAircraftType('ANSA-200'))).toBe('notLaunched');
    expect(orderBlockIn(state, getAircraftType('B3XM'))).toBeNull();
    expect(launchFactor(state, 'B3XM')).toBeCloseTo(0.94);
    const r = applyCommand(state, world, { type: 'OrderAircraft', airlineId, payload: { typeId: 'B3XM', count: 2, cabin: 'single' } });
    expect(r.ok).toBe(true);
    const v = programmeView(state.seed, 'B3XM', state.time)!;
    for (const a of Object.values(state.aircraft).filter((x) => x.typeId === 'B3XM')) expect(a.deliveryAt).toBeGreaterThanOrEqual(v.expectedEis);
  });

  it("a maker's delay moves the orders and their payments; a cancellation gives the money back", () => {
    // A game where the 737-10 is late.
    let seed = 1;
    while (!timelineOf(seed, prog('b737-7-10')).delays.length) seed++;
    const { state, airlineId } = startup(seed);
    applyCommand(state, world, { type: 'OrderAircraft', airlineId, payload: { typeId: 'B3XM', count: 1, cabin: 'single' } });
    const a = Object.values(state.aircraft).find((x) => x.typeId === 'B3XM')!;
    const before = a.deliveryAt;
    const d = timelineOf(seed, prog('b737-7-10')).delays[0]!;
    state.time = d.at;
    programmesDailyStep(state, world);
    expect(a.deliveryAt).toBeGreaterThan(before);
    expect(a.deliveryAt).toBeGreaterThanOrEqual(d.eis);
    expect(a.order!.payments.at(-1)!.due).toBe(a.deliveryAt);
    expect(state.messages.some((m) => m.kind === 'ordersDelayed' && m.airlineId === airlineId)).toBe(true);
    expect(state.messages.some((m) => m.kind === 'programmeDelayed')).toBe(true);

    // A game where Heart's ES-30 is cancelled after its launch.
    let s2 = 1;
    while (timelineOf(s2, prog('es30')).cancelledAt === null) s2++;
    const g = startup(s2);
    const cash0 = g.state.airlines[g.airlineId]!.cash.amount;
    expect(applyCommand(g.state, world, { type: 'OrderAircraft', airlineId: g.airlineId, payload: { typeId: 'ES30', count: 3, cabin: 'single' } }).ok).toBe(true);
    expect(g.state.airlines[g.airlineId]!.cash.amount).toBeLessThan(cash0);
    g.state.time = timelineOf(s2, prog('es30')).cancelledAt!;
    programmesDailyStep(g.state, world);
    expect(Object.values(g.state.aircraft).filter((x) => x.typeId === 'ES30')).toHaveLength(0);
    expect(g.state.airlines[g.airlineId]!.cash.amount).toBe(cash0);
    expect(orderBlockIn(g.state, getAircraftType('ES30'))).toBe('cancelled');
    expect(g.state.messages.some((m) => m.kind === 'ordersCancelledByMaker')).toBe(true);
  });
});
