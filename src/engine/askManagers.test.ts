// Asking the managers about the player's own idea (2026-12-13).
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
import { ensureCrew } from './crews';
import { createGame } from './game';
import { buildRealAirlines } from './realAirlines';
import { simTime } from './time';
import { DAYS_ALL } from './timetable';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const A320 = getAircraftType('A20N');
const DAY = 1440;

function airline() {
  const state = createGame({ seed: 11, startYear: 2026, startTime: simTime(2026, 4, 6), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
  const id = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Ask Air', iata: 'K7', icao: 'ASK', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } }) as { id: string }).id;
  for (const t of ['T1', 'T2']) {
    state.aircraft[t] = {
      id: t, typeId: 'A20N', airlineId: id, registration: `OE-L${t}`, builtYear: 2020, seats: 180, cabin: economyCabin(A320, 180), status: 'active', deliveryAt: state.time, locationId: 'LOWW',
      lease: { lessor: 'AerCap', monthlyRent: { amount: 380_000, currency: 'USD' }, deposit: { amount: 760_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 3 * 365 * DAY },
    };
  }
  expect(applyCommand(state, world, { type: 'OpenRoute', airlineId: id, payload: { destinationId: 'LEMG', aircraftId: '', frequency: 0, fareFactor: 1, flights: [{ aircraftId: 'T1', dep: 7 * 60, days: DAYS_ALL, groundMin: 45 }] } }).ok).toBe(true);
  ensureCrew(state, world);
  advance(state, world, state.time + DAY);
  return { state, id, a: () => state.airlines[id]! };
}

describe('asking the managers', () => {
  it('an aircraft from the lease market: a memo with verdict, reasons, joint plan and the heads’ alternatives; carried out from the inbox', () => {
    const { state, id, a } = airline();
    // An odd one: a lease offer of another family than the A320s.
    const offer = state.market.offers.find((o) => getAircraftType(o.typeId).category === 'narrowbody' && !/^A(19|20|21|32)/.test(o.typeId)) ?? state.market.offers[0]!;
    const r = applyCommand(state, world, { type: 'AskManagers', airlineId: id, payload: { idea: { kind: 'aircraft', how: 'lease', offerId: offer.id } } });
    expect(r.ok).toBe(true);
    const p = a().mgmt!.proposals[0]!;
    expect(p.asked).toBe(true);
    expect(p.params.staff).toBe(1);
    const mine = p.options![0]!;
    expect(mine.params.yours).toBe(1);
    expect(['go', 'doubt', 'against']).toContain(mine.verdict);
    expect(mine.reasons!.length).toBeGreaterThan(1);
    expect(mine.reasons![0]!.key).toMatch(/^(pays|paysLittle|loses)$/);
    if (!/^A(19|20|21|32)/.test(offer.typeId)) expect(mine.reasons!.some((x) => x.key === 'newFamily')).toBe(true);
    expect(mine.parts?.some((x) => x.dept === 'flightops')).toBe(true);
    // Carry it out (whatever the verdict): the aircraft is leased.
    const before = Object.values(state.aircraft).filter((x) => x.airlineId === id).length;
    if (!mine.unavailable) {
      expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId: id, payload: { id: p.id, optionId: 'a' } }).ok).toBe(true);
      expect(Object.values(state.aircraft).filter((x) => x.airlineId === id).length).toBe(before + 1);
    }
  }, slow(120_000));

  it('a route: the head plans aircraft, timetable and fare, and says why or why not; impossible ideas say why', () => {
    const { state, id, a } = airline();
    const r = applyCommand(state, world, { type: 'AskManagers', airlineId: id, payload: { idea: { kind: 'route', destinationId: 'LFPG' } } });
    expect(r.ok).toBe(true);
    const p = a().mgmt!.proposals[0]!;
    const mine = p.options![0]!;
    expect(mine.command.type).toBe('OpenRoute');
    expect((mine.command.payload as { aircraftId: string }).aircraftId).toBe('T2');
    expect(mine.reasons!.some((x) => x.key === 'routePlan')).toBe(true);
    expect(mine.changes?.length).toBeGreaterThan(0);
    // Already flown, or too far for any aircraft: an error, no memo.
    expect(applyCommand(state, world, { type: 'AskManagers', airlineId: id, payload: { idea: { kind: 'route', destinationId: 'LEMG' } } })).toMatchObject({ ok: false, error: 'routeExists' });
    expect(applyCommand(state, world, { type: 'AskManagers', airlineId: id, payload: { idea: { kind: 'route', destinationId: 'YSSY' } } })).toMatchObject({ ok: false, error: 'noAircraftReaches' });
  }, slow(120_000));
});
