// "Watch the week pass" (2026-12-28): the days shown add up to the week, and playing day by day changes nothing.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import { getAircraftType } from '../data/aircraft';
import type { Airport, Country } from '../data/types';
import { slow } from '../testing/slow';
import { advance } from './advance';
import { economyCabin } from './cabins';
import { applyCommand } from './commands';
import { postMessage } from './core';
import { createGame } from './game';
import { MINUTES_PER_DAY, simTime } from './time';
import { markWatch, newsOf, watchDay, type WatchDay } from './watch';
import { weekOps } from './weekOps';
import { buildEngineWorld } from './world';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);
const DAY = MINUTES_PER_DAY;

describe('watching the week', () => {
  it('records each day and plays the same week as in one go', () => {
    let state = createGame({ seed: 5, startYear: 2026, startTime: simTime(2026, 4, 6), timeMode: 'weekly', realism: 'realistic', scheduling: 'simple' });
    const airlineId = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Watch Air', iata: 'W7', icao: 'WKA', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } }) as { id: string }).id;
    delete state.airlines[airlineId]!.crew;
    state.aircraft.T1 = {
      id: 'T1', typeId: 'A20N', airlineId, registration: 'OE-LW1', builtYear: 2020, seats: 186, cabin: economyCabin(getAircraftType('A20N'), 186), status: 'active', deliveryAt: state.time, locationId: 'LOWW',
      lease: { lessor: 'AerCap', monthlyRent: { amount: 380_000, currency: 'USD' }, deposit: { amount: 760_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 3 * 365 * DAY },
    };
    expect(applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: 'LEPA', aircraftId: 'T1', frequency: 7, fareFactor: 1 } }).ok).toBe(true);
    advance(state, world, state.time + 7 * DAY);

    // Both from a fresh copy: the engine keeps some of a week's forecasts per game object.
    const whole = structuredClone(state);
    state = structuredClone(state);
    advance(whole, world, whole.time + 7 * DAY);

    const days: WatchDay[] = [];
    for (let i = 0; i < 7; i++) {
      const mark = markWatch(state, airlineId);
      advance(state, world, state.time + DAY);
      days.push(watchDay(state, mark));
    }
    expect(state).toEqual(whole);

    const w = weekOps(state, airlineId)!;
    expect(days.reduce((n, d) => n + d.flights.length, 0)).toBe(w.flown);
    expect(days.reduce((n, d) => n + d.cancelled, 0)).toBe(w.cancelled);
    expect(days.reduce((n, d) => n + d.onTime, 0)).toBe(w.onTime);
    expect(days.reduce((n, d) => n + d.pax, 0)).toBeCloseTo(w.pax, 5);
    expect(days.at(-1)!.cash).toBe(state.airlines[airlineId]!.cash.amount);
    for (const d of days) for (const f of d.flights) expect(f.arr).toBeGreaterThan(f.dep);

    // News is shown once, daily routine and other airlines' messages never.
    const mark = markWatch(state, airlineId);
    postMessage(state, { airlineId, kind: 'strikeAnnounced', level: 'warning', params: {} });
    postMessage(state, { airlineId, kind: 'rentPaid', level: 'info', params: {} });
    postMessage(state, { airlineId: 'X', kind: 'strikeAnnounced', level: 'warning', params: {} });
    expect(watchDay(state, mark).messages.map((m) => m.kind)).toEqual(['strikeAnnounced']);
    expect(watchDay(state, markWatch(state, airlineId)).messages).toEqual([]);
    // Closed airspace that goes on for days is told once, until something changes.
    const closures = ['closure', 'closure', 'closure,ash', 'closure'].map((events) => {
      const m = markWatch(state, airlineId);
      postMessage(state, { airlineId, kind: 'eventCancellations', level: 'caution', params: { events } });
      return watchDay(state, m);
    });
    expect(newsOf(closures).map((m) => m.params.events)).toEqual(['closure', 'closure,ash', 'closure']);
  }, slow(30_000));
});
