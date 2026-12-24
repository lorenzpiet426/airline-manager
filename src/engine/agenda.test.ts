// When decisions come to the CEO (2026-12-24): weekly, monthly and quarterly meetings, and what can't wait.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import type { Airport, Country } from '../data/types';
import { isYoung, meetingAt, meetingKind, nextManagementMeeting, openNow, prepared, release, urgency } from './agenda';
import { applyCommand } from './commands';
import { createGame } from './game';
import { propose } from './managers';
import { simTime, toDate } from './time';
import { buildEngineWorld } from './world';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);
const DAY = 1440;
const day = (t: number) => toDate(t).toISOString().slice(0, 10);

/** An airline that has flown for `days` (its one route is only there to give it an age). */
function start(days: number) {
  const state = createGame({ seed: 5, startYear: 2026, startTime: simTime(2027, 3, 10), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' }, world);
  const r = applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Meet Air', iata: 'M9', icao: 'MEE', primary: '#000000', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } }) as { id: string };
  const airline = state.airlines[r.id]!;
  airline.mgmt!.proposals = [];
  airline.mgmt!.delegation.product = 'approve';
  if (days) state.routes.R1 = { id: 'R1', airlineId: airline.id, originId: 'LOWW', destinationId: 'EGLL', openedAt: state.time - days * DAY } as never;
  const add = (kind: string, params: Record<string, string | number> = {}) =>
    propose(state, world, airline, 'product', { kind, target: kind, params, command: { type: 'RunCrewPlan', airlineId: airline.id, payload: {} }, forecastUsd: 100, actualUsd: 100 });
  return { state, airline, add };
}

describe('meetings', () => {
  it('fall on Mondays, on the 2nd, and with the February, May, August and November meetings', () => {
    const now = simTime(2027, 3, 10);
    expect(day(meetingAt(now, 'weekly'))).toBe('2027-03-15');
    expect(day(meetingAt(now, 'monthly'))).toBe('2027-04-02');
    expect(day(meetingAt(now, 'quarterly'))).toBe('2027-05-02');
    expect(nextManagementMeeting(simTime(2027, 4, 2))).toEqual({ at: simTime(2027, 5, 2), quarterly: true });
  });

  it('a young airline decides everything weekly, an established one by the size of the matter', () => {
    const young = start(30);
    expect(isYoung(young.state, young.airline)).toBe(true);
    expect(meetingKind(young.state, young.airline, 'fleetOrder')).toBe('weekly');
    const old = start(200);
    expect(['fares', 'openRoute', 'fleetOrder'].map((k) => meetingKind(old.state, old.airline, k))).toEqual(['weekly', 'monthly', 'quarterly']);
  });

  it('decisions are held until their meeting; a newer paper replaces the older one', () => {
    const { state, airline, add } = start(200);
    add('makeSeasonal', { v: 1 });
    add('makeSeasonal', { v: 2 });
    add('basePlan');
    expect(openNow(airline)).toEqual([]);
    expect(prepared(airline).map((p) => [p.kind, p.meeting!.kind])).toEqual([['makeSeasonal', 'monthly'], ['basePlan', 'quarterly']]);
    expect(prepared(airline)[0]!.params.v).toBe(2);
    state.time = simTime(2027, 4, 2);
    expect(release(state, airline)).toBe(1);
    expect(openNow(airline).map((p) => p.kind)).toEqual(['makeSeasonal']);
    expect(openNow(airline)[0]!.expiresAt).toBeGreaterThanOrEqual(state.time + 28 * DAY);
  });

  it('an extraordinary meeting brings everything prepared at once', () => {
    const { state, airline, add } = start(200);
    add('basePlan');
    expect(applyCommand(state, world, { type: 'CallMeeting', airlineId: airline.id, payload: {} }).ok).toBe(true);
    expect(openNow(airline)[0]!.meeting!.kind).toBe('extra');
  });

  it('what cannot wait comes at once with the reason', () => {
    const { state, airline, add } = start(200);
    add('payUp');
    expect(openNow(airline)[0]!.urgent).toEqual({ reason: 'crews' });
    const until = state.time + 20 * DAY;
    state.aircraft.A1 = { id: 'A1', airlineId: airline.id, typeId: 'A20N', status: 'active', lease: { endAt: until + 10 * DAY } } as never;
    const matter = (command: unknown) => urgency(state, airline, { kind: 'x', params: {}, command } as never, until)?.reason ?? null;
    expect(matter({ type: 'ExtendLease', payload: { aircraftId: 'A1', years: 2 } })).toBe('leaseEnds');
    expect(matter({ type: 'OpenRoute', payload: { aircraftId: 'A1' } })).toBe('idle');
    state.aircraft['A1' as string]!.lease!.endAt = until + 400 * DAY;
    expect(matter({ type: 'ReturnLease', payload: { aircraftId: 'A1' } })).toBeNull();
  });
});
