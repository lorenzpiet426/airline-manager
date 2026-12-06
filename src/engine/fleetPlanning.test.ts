// Fleet planning: the head of fleet proposes aircraft to lease, buy or order — for growth, resizing and renewal.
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
import { createGame } from './game';
import { buildRealAirlines } from './realAirlines';
import { pairsOfAircraft } from './schedule';
import type { Department } from '../data/managers';
import type { GameState } from './state';
import { simTime } from './time';
import { DAYS_ALL } from './timetable';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);

/** A startup with one aircraft flying Vienna–Palma (an established route) and a head of fleet. */
function airline(typeId: string, seats: number, builtYear: number, deps: number[], owned = false, fare = 0.9) {
  const state = createGame({ seed: 5, startYear: 2026, startTime: simTime(2026, 5, 4), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
  const r = applyCommand(state, world, {
    type: 'FoundAirline',
    payload: { name: 'Test Air', iata: 'T7', icao: 'TST', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' },
  });
  const airlineId = (r as { id: string }).id;
  const type = getAircraftType(typeId);
  state.aircraft.T1 = {
    id: 'T1', typeId, airlineId, registration: 'OE-LT1', builtYear, seats, cabin: economyCabin(type, seats), status: 'active', deliveryAt: 0, locationId: 'LOWW',
    ...(owned
      ? { owned: { price: 40_000_000, boughtAt: 0, residual: 4_000_000, writtenOffAt: simTime(2026, 1, 1) } }
      : { lease: { lessor: 'AerCap', monthlyRent: { amount: 330_000, currency: 'USD' }, deposit: { amount: 660_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 2000 * 24 * 60 } }),
  };
  delete state.airlines[airlineId]!.crew;
  const open = applyCommand(state, world, {
    type: 'OpenRoute',
    airlineId,
    payload: { destinationId: 'LEPA', aircraftId: '', frequency: 0, fareFactor: fare, flights: deps.map((dep) => ({ aircraftId: 'T1', dep, days: DAYS_ALL, groundMin: 40 })) },
  });
  expect(open.ok).toBe(true);
  state.routes[Object.keys(state.routes)[0]!]!.openedAt = 0;
  advance(state, world, state.time + 24 * 60);
  return { state, airlineId, mg: () => state.airlines[airlineId]!.mgmt! };
}

function hire(state: GameState, airlineId: string, dept: Department, skill: number) {
  const mg = state.airlines[airlineId]!.mgmt!;
  const c = mg.candidates.find((x) => x.dept === dept)!;
  c.skill = skill;
  expect(applyCommand(state, world, { type: 'HireManager', airlineId, payload: { candidateId: c.id } }).ok).toBe(true);
}

describe('fleet planning (head of fleet)', () => {
  it('a busy fleet: the head proposes another aircraft for a new route; on arrival the head of network plans it', () => {
    const { state, airlineId, mg } = airline('A20N', 180, 2018, [6 * 60, 12 * 60, 18 * 60]);
    hire(state, airlineId, 'fleet', 4);
    hire(state, airlineId, 'network', 4);
    advance(state, world, simTime(2026, 7, 12));
    const p = mg().proposals.find((x) => x.kind === 'acquire');
    expect(p).toBeDefined();
    expect(p!.params.reason).toBe('newRoute');
    // A startup without a credit history only leases; the forecast is counted after crews, rent and head office.
    expect(p!.params.how).toBe('lease');
    expect(p!.actualUsd!).toBeGreaterThan(0);
    expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId, payload: { id: p!.id } }).ok).toBe(true);
    const a = Object.values(state.aircraft).find((x) => x.plan)!;
    expect(a.plan!.reason).toBe('newRoute');
    advance(state, world, a.deliveryAt + 2 * 24 * 60);
    expect(state.messages.some((m) => m.kind === 'planArrived')).toBe(true);
    // The head of network plans its route now, or once its crews are there.
    expect(mg().proposals.some((x) => x.kind === 'openRoute') || !!mg().recheckOpen).toBe(true);
  }, slow(300_000));

  it('too big for its route: a smaller aircraft takes over all its flights and the old one leaves the fleet', () => {
    const { state, airlineId, mg } = airline('A320', 170, 2001, [6 * 60, 12 * 60], true, 1);
    hire(state, airlineId, 'fleet', 4);
    advance(state, world, simTime(2026, 6, 12));
    const p = mg().proposals.find((x) => x.kind === 'acquire' && (x.params.reason === 'smaller' || x.params.reason === 'renewal'));
    expect(p).toBeDefined();
    expect(p!.params.registration).toBe('OE-LT1');
    expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId, payload: { id: p!.id } }).ok).toBe(true);
    const next = Object.values(state.aircraft).find((x) => x.plan?.replaces === 'T1')!;
    expect(next).toBeDefined();
    const flights = pairsOfAircraft(state, 'T1').length;
    advance(state, world, next.deliveryAt + 2 * 24 * 60);
    expect(state.messages.some((m) => m.kind === 'replacementDone')).toBe(true);
    expect(pairsOfAircraft(state, next.id).length).toBe(flights);
    expect(state.aircraft.T1?.airlineId === airlineId && state.aircraft.T1.status === 'active').toBe(false);
  }, slow(300_000));

  it('without a head of fleet nothing is proposed; with cash below the reserve nothing that needs cash', () => {
    const { state, airlineId, mg } = airline('A20N', 180, 2018, [6 * 60, 12 * 60, 18 * 60]);
    advance(state, world, simTime(2026, 6, 12));
    expect(mg().proposals.some((x) => x.kind === 'acquire')).toBe(false);
    hire(state, airlineId, 'fleet', 4);
    state.airlines[airlineId]!.cash.amount = 100_000;
    advance(state, world, simTime(2026, 7, 12));
    expect(mg().proposals.some((x) => x.kind === 'acquire')).toBe(false);
  }, slow(300_000));
});
