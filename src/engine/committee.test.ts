// Managers working together (2026-12-08): the other heads' opinions on proposals, the monthly management meeting.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import { getAircraftType } from '../data/aircraft';
import type { Department } from '../data/managers';
import type { Airport, Country } from '../data/types';
import { advance } from './advance';
import { economyCabin } from './cabins';
import { applyCommand } from './commands';
import { opinionsOn } from './committee';
import { createGame } from './game';
import { ensureMaint } from './maintenance';
import { hireManager, propose } from './managers';
import { buildRealAirlines } from './realAirlines';
import type { GameState } from './state';
import { simTime } from './time';
import { DAYS_ALL } from './timetable';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const A320 = getAircraftType('A20N');

function startup() {
  const state = createGame({ seed: 5, startYear: 2026, startTime: simTime(2027, 2, 10), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
  const founded = applyCommand(state, world, {
    type: 'FoundAirline',
    payload: { name: 'Danube Air', iata: 'D7', icao: 'DNB', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' },
  });
  const airlineId = (founded as { id: string }).id;
  for (const id of ['T1', 'T2']) {
    state.aircraft[id] = {
      id, typeId: 'A20N', airlineId, registration: `OE-L${id}`, builtYear: 2019, seats: 180, cabin: economyCabin(A320, 180), status: 'active', deliveryAt: state.time, locationId: 'LOWW',
      lease: { lessor: 'AerCap', monthlyRent: { amount: 380_000, currency: 'USD' }, deposit: { amount: 760_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 1e7 },
    };
    ensureMaint(state, state.aircraft[id]!);
  }
  return { state, airlineId };
}
const hire = (state: GameState, airlineId: string, dept: Department, skill: number) => {
  const c = state.airlines[airlineId]!.mgmt!.candidates.find((x) => x.dept === dept)!;
  c.skill = skill;
  expect(hireManager(state, world, airlineId, c.id)).toBeNull();
};

describe('managers working together', () => {
  it('the other heads give their views: HR on crews, operations on a full rotation', () => {
    const { state, airlineId } = startup();
    for (const d of ['network', 'hr', 'operations'] as Department[]) hire(state, airlineId, d, 5);
    const airline = state.airlines[airlineId]!;
    // A new airline has no crews: HR has concerns about more flying.
    const open = { type: 'OpenRoute' as const, airlineId, payload: { destinationId: 'LGAV', aircraftId: '', frequency: 0, fareFactor: 1, flights: [{ aircraftId: 'T1', dep: 6 * 60, days: DAYS_ALL, groundMin: 45 }] } };
    const views = opinionsOn(state, world, airline, 'network', open, 'k1');
    expect(views.find((v) => v.dept === 'hr')).toMatchObject({ stance: 'concern', reason: 'crewsShort' });
    expect(views.some((v) => v.dept === 'network')).toBe(false);
    // T2 flown almost all week: operations worries about the buffer.
    delete airline.crew;
    applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: 'LEMD', aircraftId: '', frequency: 0, fareFactor: 1, flights: [{ aircraftId: 'T2', dep: 6 * 60, days: DAYS_ALL, groundMin: 45 }, { aircraftId: 'T2', dep: 14 * 60, days: DAYS_ALL, groundMin: 45 }] } });
    const more = { ...open, payload: { ...open.payload, flights: [{ aircraftId: 'T2', dep: 6 * 60, days: DAYS_ALL, groundMin: 45 }] } };
    expect(opinionsOn(state, world, airline, 'network', more, 'k2').find((v) => v.dept === 'operations')).toMatchObject({ stance: 'concern', reason: 'tightRotation' });
  });

  it('weaker heads misjudge more often', () => {
    const { state, airlineId } = startup();
    hire(state, airlineId, 'hr', 1);
    const airline = state.airlines[airlineId]!;
    const open = { type: 'OpenRoute' as const, airlineId, payload: { destinationId: 'LGAV', aircraftId: '', frequency: 0, fareFactor: 1, flights: [{ aircraftId: 'T1', dep: 6 * 60, days: DAYS_ALL, groundMin: 45 }] } };
    const wrong = (n: number) => Array.from({ length: n }, (_, i) => opinionsOn(state, world, airline, 'network', open, `w${i}`)[0]!).filter((v) => v.misjudged).length / n;
    const weak = wrong(400);
    hire(state, airlineId, 'hr', 5);
    const strong = wrong(400);
    expect(weak).toBeGreaterThan(0.12);
    expect(strong).toBeLessThan(0.06);
  });

  it('proposals carry the views; the heads meet on the 2nd of the month', () => {
    const { state, airlineId } = startup();
    delete state.airlines[airlineId]!.crew;
    for (const d of ['network', 'fleet', 'maintenance', 'operations'] as Department[]) hire(state, airlineId, d, 4);
    // A route for the idle aircraft from the network department: the fleet head welcomes it.
    const airline = state.airlines[airlineId]!;
    airline.mgmt!.delegation.network = 'approve';
    propose(state, world, airline, 'network', {
      kind: 'openRoute', target: 'test|T1', params: {}, forecastUsd: 1000, actualUsd: 1000,
      command: { type: 'OpenRoute', airlineId, payload: { destinationId: 'LGAV', aircraftId: '', frequency: 0, fareFactor: 1, flights: [{ aircraftId: 'T1', dep: 6 * 60, days: DAYS_ALL, groundMin: 45 }] } },
    });
    const mg = airline.mgmt!;
    const p = mg.proposals.find((x) => x.target === 'test|T1');
    expect(p?.opinions?.find((v) => v.dept === 'fleet')).toMatchObject({ reason: 'usesIdle' });
    advance(state, world, simTime(2027, 3, 2) + 60);
    const report = mg.meetings?.at(-1);
    expect(report).toBeDefined();
    expect(report!.items.length).toBe(7);
    expect(report!.items.find((i) => i.dept === 'product')?.key).toBe('noHead');
    expect(state.messages.some((m) => m.kind === 'managementMeeting')).toBe(true);
  }, slow(120_000));
});
