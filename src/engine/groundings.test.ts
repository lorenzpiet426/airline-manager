// Fleet groundings and engine inspections (2026-12-13).
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import { getAircraftType } from '../data/aircraft';
import type { Airport, Country } from '../data/types';
import { advance } from './advance';
import { economyCabin } from './cabins';
import { applyCommand } from './commands';
import { schedule } from './core';
import { competitorsOn, market } from './economics';
import { createGame } from './game';
import { engineOf, groundingFor, groundingsOf, rivalGroundings, shareAt } from './groundings';
import { buildRealAirlines } from './realAirlines';
import { grounded } from './schedule';
import type { Aircraft, GameState } from './state';
import { MINUTES_PER_DAY, simTime } from './time';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const DAY = MINUTES_PER_DAY;

function startup(time: number) {
  const state = createGame({ seed: 5, startYear: 2026, startTime: time, timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
  const r = applyCommand(state, world, {
    type: 'FoundAirline',
    payload: { name: 'Danube Air', iata: 'D8', icao: 'DNF', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' },
  }) as { ok: true; id: string };
  delete state.airlines[r.id]!.crew;
  return { state, airlineId: r.id };
}

function addAircraft(state: GameState, airlineId: string, id: string, typeId: string, engine?: string): Aircraft {
  const ty = getAircraftType(typeId);
  state.aircraft[id] = {
    id, typeId, airlineId, registration: `OE-${id}`, builtYear: 2018, seats: ty.seats.typical, cabin: economyCabin(ty, ty.seats.typical), status: 'active', deliveryAt: state.time, locationId: 'LOWW',
    ...(engine ? { engine } : {}),
    lease: { lessor: 'AerCap', monthlyRent: { amount: 350_000, currency: 'USD' }, deposit: { amount: 700_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 1e7 },
  };
  return state.aircraft[id]!;
}

describe('fleet groundings', () => {
  it('engines: chosen ones kept, others spread by the makes’ shares', () => {
    expect(engineOf({ id: 'x', typeId: 'A20N', engine: 'PW1100G' })).toBe('PW1100G');
    expect(engineOf({ id: 'x', typeId: 'B38M' })).toBe('LEAP-1B');
    const pw = Array.from({ length: 1000 }, (_, i) => engineOf({ id: `a${i}`, typeId: 'A20N' })).filter((e) => e === 'PW1100G').length;
    expect(pw).toBeGreaterThan(330);
    expect(pw).toBeLessThan(470);
  });

  it('the 737 MAX grounding: all of them, ending country by country', () => {
    const max = groundingsOf({ seed: 1 }).find((g) => g.id === 'max_2019')!;
    expect(shareAt(max, simTime(2019, 3, 11), 'AT')).toBe(0);
    expect(shareAt(max, simTime(2019, 6, 1), 'AT')).toBe(1);
    expect(shareAt(max, simTime(2020, 12, 1), 'US')).toBe(0);
    expect(shareAt(max, simTime(2020, 12, 1), 'AT')).toBe(1);
    expect(shareAt(max, simTime(2022, 1, 1), 'CN')).toBe(1);
    expect(groundingFor({ seed: 1 }, { id: 'a', typeId: 'B38M' }, simTime(2019, 6, 1), 'AT')?.id).toBe('max_2019');
    expect(groundingFor({ seed: 1 }, { id: 'a', typeId: 'B738' }, simTime(2019, 6, 1), 'AT')).toBeNull();
  });

  it('GTF inspections take only Pratt-powered A320neos, a rolling share at a time', () => {
    const at = simTime(2024, 6, 1);
    const pw = Array.from({ length: 400 }, (_, i) => groundingFor({ seed: 1 }, { id: `p${i}`, typeId: 'A20N', engine: 'PW1100G' }, at, 'AT')).filter(Boolean).length;
    const leap = Array.from({ length: 400 }, (_, i) => groundingFor({ seed: 1 }, { id: `l${i}`, typeId: 'A20N', engine: 'LEAP-1A' }, at, 'AT')).filter(Boolean).length;
    expect(pw / 400).toBeGreaterThan(0.12);
    expect(pw / 400).toBeLessThan(0.3);
    expect(leap).toBe(0);
  });

  it('random groundings after the real data, the same for the same seed', () => {
    const a = groundingsOf({ seed: 11 }).filter((g) => g.random);
    const b = groundingsOf({ seed: 11 }).filter((g) => g.random);
    expect(a).toEqual(b);
    // ≈ 0.4 a year over 80 years.
    expect(a.length).toBeGreaterThan(15);
    expect(a.length).toBeLessThan(60);
    expect(a.every((g) => g.start > simTime(2026, 10, 24))).toBe(true);
  });

  it('a grounded aircraft stays on the ground, the maker pays back, deliveries wait, rivals fly less', () => {
    const { state, airlineId } = startup(simTime(2019, 3, 1));
    const a = addAircraft(state, airlineId, 'M1', 'B38M');
    addAircraft(state, airlineId, 'N1', 'B738');
    const ordered = applyCommand(state, world, { type: 'OrderAircraft', airlineId, payload: { typeId: 'B38M', count: 1, cabin: 'single' } });
    expect(ordered.ok).toBe(true);
    const order = Object.values(state.aircraft).find((x) => x.order)!;
    order.deliveryAt = simTime(2019, 6, 1);
    schedule(state, { at: order.deliveryAt, kind: 'delivery', aircraftId: order.id });
    advance(state, world, simTime(2019, 7, 2));
    expect(a.grounding?.id).toBe('max_2019');
    expect(grounded(a, state.time)).toBe(true);
    expect(state.aircraft.N1!.grounding).toBeUndefined();
    expect(state.airlines[airlineId]!.groundings?.max_2019?.days).toBeGreaterThan(100);
    // Paid each quarter while it lasts (1 July).
    expect(state.ledger.some((l) => l.kind === 'manufacturer' && l.amount.amount > 0)).toBe(true);
    // The ordered aircraft waits.
    expect(order.status).toBe('delivering');
    expect(order.deliveryAt).toBeGreaterThan(simTime(2021, 1, 1));
    expect(state.messages.some((m) => m.kind === 'deliveryHeld')).toBe(true);
    expect(state.messages.some((m) => m.kind === 'groundingStarted')).toBe(true);
    // Rivals with MAX in their fleets fly less.
    rivalGroundings(state, world);
    const down = Object.values(state.ai.grounded ?? {});
    expect(down.length).toBeGreaterThan(5);
  }, slow(90_000));

  it('rivals with grounded aircraft offer fewer flights on a route', () => {
    const { state } = startup(simTime(2027, 1, 4));
    const from = world.airportById.get('LOWW')!;
    const to = world.airportById.get('EGLL')!;
    const before = competitorsOn(world, from, to, market(world, from, to), state.ai)!;
    const first = before[0]!;
    state.ai.grounded = { [first.airlineId]: 0.5 };
    const after = competitorsOn(world, from, to, market(world, from, to), state.ai)!;
    const x = after.find((c) => c.airlineId === first.airlineId)!;
    expect(x.weekly).toBeLessThan(first.weekly);
    expect(x.weekly).toBeGreaterThan(first.weekly * 0.4);
  });

  it('nothing happens to a fleet without affected types', () => {
    const { state, airlineId } = startup(simTime(2019, 3, 1));
    const a = addAircraft(state, airlineId, 'N1', 'B738');
    advance(state, world, simTime(2019, 3, 1) + 30 * DAY);
    expect(a.grounding).toBeUndefined();
    expect(state.airlines[airlineId]!.groundings).toBeUndefined();
  }, slow(60_000));
});
