// "Play on until something needs me" (2026-12-19): what stops the game and what doesn't.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import type { Airport, Country } from '../data/types';
import { applyCommand } from './commands';
import { postMessage } from './core';
import { createGame } from './game';
import { DEFAULT_STOPS, markPlay, playStops } from './playOn';
import type { Proposal } from './state';
import { simTime } from './time';
import { buildEngineWorld } from './world';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);

describe('play on until something needs me', () => {
  it('stops for new warnings, proposals and chosen messages, not for what was known before', () => {
    const state = createGame({ seed: 6, startYear: 2026, startTime: simTime(2026, 4, 6), timeMode: 'weekly', realism: 'realistic', scheduling: 'simple' });
    const airlineId = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Stop Air', iata: 'S7', icao: 'STP', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } }) as { id: string }).id;
    postMessage(state, { airlineId, kind: 'cashNegative', level: 'warning', params: {} });
    const mark = markPlay(state, airlineId);
    // Nothing new yet: the old warning doesn't count.
    expect(playStops(state, mark, DEFAULT_STOPS)).toEqual([]);
    // Information and other airlines' warnings don't stop the game.
    postMessage(state, { airlineId, kind: 'rentPaid', level: 'info', params: {} });
    postMessage(state, { airlineId: null, kind: 'awardsPresented', level: 'info', params: {} });
    expect(playStops(state, mark, DEFAULT_STOPS)).toEqual([]);
    // The monthly meeting only when chosen.
    postMessage(state, { airlineId, kind: 'managementMeeting', level: 'info', params: {} });
    expect(playStops(state, mark, DEFAULT_STOPS)).toEqual([]);
    expect(playStops(state, mark, [...DEFAULT_STOPS, 'meeting']).map((r) => r.kind)).toEqual(['meeting']);
    // Routine operations (a technical failure ops control covers) don't stop it either.
    postMessage(state, { airlineId, kind: 'failure', level: 'warning', params: {} });
    expect(playStops(state, mark, DEFAULT_STOPS)).toEqual([]);
    // A warning and an arriving aircraft.
    postMessage(state, { airlineId, kind: 'strikeAnnounced', level: 'warning', params: {} });
    postMessage(state, { airlineId, kind: 'delivered', level: 'normal', params: {} });
    const stops = playStops(state, mark, DEFAULT_STOPS);
    expect(stops.map((r) => [r.kind, r.count])).toEqual([
      ['warning', 1],
      ['fleet', 1],
    ]);
    // The messages that caused it are named.
    expect(state.messages.find((m) => m.id === stops[0]!.messages![0])!.kind).toBe('strikeAnnounced');
    // A new proposal waiting for the OK (advice alone doesn't wait for anything).
    const airline = state.airlines[airlineId]!;
    airline.mgmt ??= { heads: {}, delegation: {}, candidates: [], proposals: [], decisions: [] } as never;
    const p = { id: 'P1', dept: 'revenue', kind: 'fare', params: {}, target: 'x', command: { type: 'SetFares' }, forecastUsd: 1, expiresAt: state.time + 14 * 1440, advice: false } as unknown as Proposal;
    airline.mgmt!.proposals.push({ ...p, id: 'P0', advice: true }, p);
    expect(playStops(state, mark, ['proposal'])).toEqual([{ kind: 'proposal', count: 1 }]);
    expect(playStops(state, mark, ['board'])).toEqual([]);
  });

  it('an idle aircraft stops the game once, not every month', () => {
    const state = createGame({ seed: 6, startYear: 2026, startTime: simTime(2026, 4, 6), timeMode: 'weekly', realism: 'realistic', scheduling: 'simple' });
    const airlineId = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Stop Air', iata: 'S7', icao: 'STP', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } }) as { id: string }).id;
    let mark = markPlay(state, airlineId);
    postMessage(state, { airlineId, kind: 'noProfitableRoute', level: 'caution', params: { registration: 'OE-AAA' } });
    expect(playStops(state, mark, DEFAULT_STOPS).map((r) => r.kind)).toEqual(['fleet']);
    mark = markPlay(state, airlineId);
    postMessage(state, { airlineId, kind: 'noProfitableRoute', level: 'caution', params: { registration: 'OE-AAA' } });
    expect(playStops(state, mark, DEFAULT_STOPS)).toEqual([]);
    // Another aircraft, but within four weeks of the last one: not again.
    postMessage(state, { airlineId, kind: 'noProfitableRoute', level: 'caution', params: { registration: 'OE-BBB' } });
    expect(playStops(state, mark, DEFAULT_STOPS)).toEqual([]);
    state.time += 29 * 1440;
    postMessage(state, { airlineId, kind: 'noProfitableRoute', level: 'caution', params: { registration: 'OE-CCC' } });
    expect(playStops(state, mark, DEFAULT_STOPS).map((r) => r.kind)).toEqual(['fleet']);
  });
});
