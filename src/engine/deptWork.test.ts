// Regular work of every department and routine messages (2026-12-24).
import { describe, expect, it } from 'vitest';
import en from '../i18n/en.json';
import de from '../i18n/de.json';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import { getAircraftType } from '../data/aircraft';
import { DEPARTMENTS } from '../data/managers';
import { routineGroup } from '../data/messages';
import { DEPT_TASKS } from '../data/tasks';
import type { Airport, Country } from '../data/types';
import { applyCommand } from './commands';
import { standardCabin } from './cabins';
import { postMessage } from './core';
import { hushkitReview, ipoReview, nextDue, spareReview, standbyReview } from './deptWork';
import { createGame } from './game';
import { addCandidate, comingDestinations, hireManager, managersDailyStep } from './managers';
import { MAX_MESSAGES } from './state';
import { simTime, toDate } from './time';
import { buildEngineWorld } from './world';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);
const DAY = 1440;

function start() {
  const state = createGame({ seed: 5, startYear: 2026, startTime: simTime(2027, 3, 1), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' }, world);
  const r = applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Work Air', iata: 'W9', icao: 'WRK', primary: '#000000', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } }) as { id: string };
  return { state, airline: state.airlines[r.id]! };
}
const headFor = (s: ReturnType<typeof start>, dept: (typeof DEPARTMENTS)[number]) => hireManager(s.state, world, s.airline.id, addCandidate(s.state, world, s.airline, dept).id);

describe('regular work', () => {
  it('every department has tasks, named in both languages, each with a next date or going on daily', () => {
    const now = simTime(2027, 3, 1);
    for (const d of DEPARTMENTS) {
      expect(DEPT_TASKS[d].length).toBeGreaterThan(0);
      for (const t of DEPT_TASKS[d]) {
        for (const lang of [en, de]) expect((lang.tasks.item as Record<string, string>)[t.id], t.id).toBeTruthy();
        const due = nextDue(t, now);
        if (t.every === 'day') expect(due).toBeNull();
        else expect(due).toBeGreaterThan(now);
      }
    }
    expect(toDate(nextDue({ id: 'x', every: 'months', on: 14, months: [8] }, now)!).toISOString().slice(0, 10)).toBe('2027-09-14');
  });

  it('a review leaves a line in the work list even when it changes nothing', () => {
    const s = start();
    headFor(s, 'finance');
    s.state.time = simTime(2027, 3, 27);
    managersDailyStep(s.state, world);
    expect(s.airline.mgmt!.work!.treasury).toMatchObject({ at: s.state.time, acted: 0 });
    expect(s.airline.mgmt!.work!.costs).toBeDefined();
  });

  it('operations keeps an idle aircraft as a spare for a bigger fleet, and HR adds standby crews after lost flights', () => {
    const { state, airline } = start();
    airline.mgmt!.delegation.operations = 'auto';
    const type = getAircraftType('A20N');
    for (let i = 0; i < 13; i++) {
      state.aircraft[`T${i}`] = { id: `T${i}`, typeId: 'A20N', airlineId: airline.id, registration: `OE-T${i}`, builtYear: 2020, seats: 180, cabin: standardCabin(type, 'single'), status: 'active', deliveryAt: 0, locationId: 'LOWW' } as never;
      if (i < 12) state.flights[`F${i}`] = { id: `F${i}`, airlineId: airline.id, routeId: 'R1', aircraftId: `T${i}`, flightNumber: 101 + 2 * i, dep: 420, days: 127, groundMin: 45 } as never;
    }
    spareReview(state, world, airline);
    expect(state.aircraft.T12!.spare).toBe(true);
    state.routes.R1 = { id: 'R1', airlineId: airline.id, originId: 'LOWW', destinationId: 'EGLL' } as never;
    airline.crew ??= { stations: {}, auto: true, hired: {} };
    airline.mgmt!.delegation.hr = 'limits';
    const lost = { airlineId: airline.id, aircraftId: 'T1', reason: 'crewDuty', status: 'cancelled' } as never;
    state.ops = { day: state.time, flights: [], prev: [], ready: {}, history: [lost, lost, lost] };
    standbyReview(state, world, airline);
    expect(Object.values(airline.crew.standby ?? {})).toEqual([2]);
    // Nothing to do for a modern fleet and a young airline.
    hushkitReview(state, world, airline);
    ipoReview(state, world, airline);
    expect(airline.mgmt!.proposals.filter((p) => p.kind !== 'startupPlan')).toEqual([]);
  });
});

describe('plans that no longer hold', () => {
  it('an aircraft planned for a route another one on its way will open is refused', () => {
    const { state, airline } = start();
    const offers = state.market.offers.filter((o) => !getAircraftType(o.typeId).payloadT).slice(0, 2);
    const get = (i: number, to: string) => applyCommand(state, world, { type: 'AcquireAircraft', airlineId: airline.id, payload: { how: 'lease', offerId: offers[i]!.id, plan: { reason: 'newRoute', station: 'LOWW', destinations: [to] } } as never });
    expect(get(0, 'EGCC').ok).toBe(true);
    expect([...comingDestinations(state, airline.id, 'LOWW')]).toEqual(['EGCC']);
    expect(get(1, 'EGCC')).toMatchObject({ ok: false, error: 'routeExists' });
    expect(get(1, 'LEBL').ok).toBe(true);
  });

  it('a cabin planned with an aircraft becomes the standard of its type and goes in before delivery', () => {
    const { state, airline } = start();
    const offer = state.market.offers.find((o) => getAircraftType(o.typeId).category === 'narrowbody' && !getAircraftType(o.typeId).payloadT)!;
    const type = getAircraftType(offer.typeId);
    const cabin = standardCabin(type, 'dense');
    const r = applyCommand(state, world, { type: 'AcquireAircraft', airlineId: airline.id, payload: { how: 'lease', offerId: offer.id, fit: { name: 'Dense', cabin } } }) as { ok: true; id: string };
    expect(r.ok).toBe(true);
    expect(airline.layouts).toHaveLength(1);
    expect(state.aircraft[r.id]!.layoutId).toBe(airline.layouts![0]!.id);
    expect(state.aircraft[r.id]!.cabin).toEqual(cabin);
  });

  it('an aircraft got without a cabin: the head of product proposes one while it is on its way', () => {
    const s = start();
    headFor(s, 'product');
    const offer = s.state.market.offers.find((o) => getAircraftType(o.typeId).category === 'narrowbody' && !getAircraftType(o.typeId).payloadT)!;
    applyCommand(s.state, world, { type: 'LeaseAircraft', airlineId: s.airline.id, payload: { offerId: offer.id } });
    s.state.time += DAY;
    managersDailyStep(s.state, world);
    const p = s.airline.mgmt!.proposals.find((x) => x.kind === 'arrivalCabin')!;
    expect(p).toBeDefined();
    expect(applyCommand(s.state, world, { type: 'ApproveProposal', airlineId: s.airline.id, payload: { id: p.id } }).ok).toBe(true);
    expect(Object.values(s.state.aircraft).find((a) => a.airlineId === s.airline.id)!.layoutId).toBeDefined();
  });
});

describe('routine messages', () => {
  it('a full log drops routine reports before what matters', () => {
    const { state, airline } = start();
    state.messages = [];
    postMessage(state, { airlineId: airline.id, kind: 'boardWarning', level: 'warning', params: {} });
    for (let i = 0; i < MAX_MESSAGES + 50; i++) postMessage(state, { airlineId: airline.id, kind: 'occDay', level: 'info', params: {} });
    expect(state.messages).toHaveLength(MAX_MESSAGES);
    expect(state.messages[0]!.kind).toBe('boardWarning');
    expect(routineGroup({ kind: 'occDay' })).toBe('operations');
    expect(routineGroup({ kind: 'boardWarning' })).toBeNull();
  });
});
