// Things no real airline would do, found by playing (2026-12-25).
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import { getAircraftType } from '../data/aircraft';
import { cityOf } from '../data/cityNames';
import type { ModelId } from '../data/businessModels';
import type { Airport, Country } from '../data/types';
import { economyCabin } from './cabins';
import { applyCommand } from './commands';
import { createGame } from './game';
import { ensureMaint } from './maintenance';
import { addCandidate, closuresLeft, newRoutesLeft, openRouteIdea } from './managers';
import { cabinChoices } from './product';
import { buildRealAirlines } from './realAirlines';
import { routeIdeas } from './routeIdeas';
import type { Proposal } from './state';
import { simTime } from './time';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);

function startup(model: ModelId) {
  const state = createGame({ seed: 5, startYear: 2026, startTime: simTime(2026, 5, 1), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' }, world);
  const r = applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Danube Air', iata: 'D7', icao: 'DNB', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human', model } });
  const airline = state.airlines[(r as { id: string }).id]!;
  delete airline.crew;
  const a = (state.aircraft.T1 = {
    id: 'T1', typeId: 'A20N', airlineId: airline.id, registration: 'OE-LT1', builtYear: 2020, seats: 180, cabin: economyCabin(getAircraftType('A20N'), 180), status: 'active' as const, deliveryAt: state.time, locationId: 'LOWW',
    lease: { lessor: 'AerCap', monthlyRent: { amount: 380_000, currency: 'USD' as const }, deposit: { amount: 760_000, currency: 'USD' as const }, startAt: state.time, endAt: state.time + 1e7 },
  });
  ensureMaint(state, a);
  return { state, airline, a };
}

describe('realism found by playing', () => {
  it('low-cost and leisure airlines get one-class cabins on short-haul aircraft; network airlines may choose business', () => {
    const has = (m: ModelId) => cabinChoices(startup(m).airline, getAircraftType('B739')).some((c) => c.cabin.some((x) => x.cls === 'J'));
    expect([has('lowcost'), has('ultralowcost'), has('leisure'), has('network')]).toEqual([false, false, false, true]);
    // And a network airline is never offered an all-economy one (Austrian's new A320neos had come without business).
    expect(cabinChoices(startup('network').airline, getAircraftType('A20N')).every((c) => c.cabin.some((x) => x.cls === 'J'))).toBe(true);
    expect(cabinChoices(startup('network').airline, getAircraftType('A20N')).length).toBeGreaterThanOrEqual(2);
  }, slow(30_000));

  it('a network airline flies to one airport per city, and to the main one', () => {
    const { state, airline } = startup('network');
    const head = addCandidate(state, world, airline, 'network');
    airline.mgmt!.delegation.network = 'approve';
    openRouteIdea(state, world, airline, head, { aircraftId: 'T1' });
    const offered = airline.mgmt!.proposals.flatMap((p: Proposal) => (p.options ?? [p]).map((o) => o.command)).flatMap((c) => (c.type === 'OpenRoute' ? [c.payload.destinationId] : []));
    for (const secondary of ['EGSS', 'EGGW', 'LFOB', 'EBCI', 'LTFJ']) expect(offered).not.toContain(secondary);
  }, slow(60_000));

  it('an established network airline opens a few new destinations a year, a young one as many as it likes', () => {
    const { state, airline } = startup('network');
    expect(newRoutesLeft(state, airline)).toBe(Infinity);
    const add = (n: number, from: number, openedAt: number) => {
      for (let i = 0; i < n; i++) state.routes[`X${from + i}`] = { id: `X${from + i}`, airlineId: airline.id, openedAt } as never;
    };
    add(130, 0, state.time - 800 * 1440);
    expect(newRoutesLeft(state, airline)).toBe(9);
    add(9, 200, state.time - 100 * 1440);
    expect(newRoutesLeft(state, airline)).toBe(0);
    // And it gives up a few a year, not two every month.
    addCandidate(state, world, airline, 'network');
    expect(closuresLeft(state, airline)).toBe(6);
    airline.mgmt!.reviewed['closing|X1'] = state.time - 30 * 1440;
    airline.mgmt!.reviewed['closing|X2'] = state.time - 400 * 1440;
    expect(closuresLeft(state, airline)).toBe(5);
  });

  it('the route planner suggests destinations the aircraft can fly and that would earn something', () => {
    const { state, airline, a } = startup('lowcost');
    const ideas = routeIdeas(state, world, airline, a, 'LOWW');
    expect(ideas.length).toBeGreaterThan(0);
    expect(ideas.length).toBeLessThanOrEqual(6);
    for (const x of ideas) {
      expect(x.km).toBeLessThan(getAircraftType('A20N').rangeKm);
      expect(x.travellers).toBeGreaterThan(0);
    }
    const values = ideas.map((x) => x.plan?.resultUsd ?? 0);
    expect(values).toEqual([...values].sort((p, q) => q - p));
  }, slow(30_000));

  it('airports carry the name of the city they serve', () => {
    expect([cityOf('ATH', 'Spata-Artemida'), cityOf('CDG', "Paris (Roissy-en-France, Val-d'Oise)"), cityOf('PSA', 'Pisa (PI)'), cityOf('MAN', 'Manchester, Greater Manchester'), cityOf(null, 'Vienna')]).toEqual(['Athens', 'Paris', 'Pisa', 'Manchester', 'Vienna']);
    for (const a of airportsJson as Airport[]) if (a.city) expect(cityOf(a.iata, a.city).length, a.id).toBeGreaterThan(0);
  });
});
