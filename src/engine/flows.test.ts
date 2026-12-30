// Passenger flows (2026-12-30): the picture shows the game's own choice, adds up, and changes nothing.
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
import { slow } from '../testing/slow';
import { economyCabin } from './cabins';
import { applyCommand } from './commands';
import { newTrace } from './economics';
import { hubFlow, marketFlow } from './flows';
import { createGame } from './game';
import { routeOutlook } from './managers';
import { buildRealAirlines } from './realAirlines';
import { simTime } from './time';
import { buildEngineWorld } from './world';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const vie = world.airportById.get('LOWW')!;
const cdg = world.airportById.get('LFPG')!;

function game() {
  const state = createGame({ seed: 9, startYear: 2026, startTime: simTime(2026, 5, 4), timeMode: 'weekly', realism: 'realistic', scheduling: 'simple' });
  const r = applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Danube Air', iata: 'D7', icao: 'DNB', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } });
  const id = (r as { id: string }).id;
  state.aircraft.W1 = {
    id: 'W1', typeId: 'A20N', airlineId: id, registration: 'OE-LWA', builtYear: 2020, seats: 180, cabin: economyCabin(getAircraftType('A20N'), 180),
    status: 'active', deliveryAt: state.time, locationId: 'LOWW', paint: 0,
    lease: { lessor: 'AerCap', monthlyRent: { amount: 300_000, currency: 'USD' }, deposit: { amount: 600_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 3000 * 1440 },
  };
  const open = (destinationId: string) => applyCommand(state, world, { type: 'OpenRoute', airlineId: id, payload: { destinationId, aircraftId: 'W1', frequency: 7, fareFactor: 1 } });
  return { state, id, open };
}

describe('passenger flows', () => {
  it('one route: everybody is counted once, whether you fly there or not', { timeout: slow(60_000) }, () => {
    const { state, id, open } = game();
    const before = marketFlow(state, world, state.airlines[id]!, vie, cdg);
    expect(before.route).toBeUndefined();
    expect(before.ideas).toEqual([]);
    expect(before.choices.some((c) => c.kind === 'own')).toBe(false);
    expect(before.choices.filter((c) => c.kind === 'rival').length).toBeGreaterThan(1);

    expect(open('LFPG')).toMatchObject({ ok: true });
    const copy = structuredClone(state);
    const m = marketFlow(state, world, state.airlines[id]!, vie, cdg);
    expect(state).toEqual(copy);
    const own = m.choices.find((c) => c.kind === 'own')!;
    expect(own.pax).toBeGreaterThan(50);
    expect(m.choices.reduce((n, c) => n + c.pax, 0)).toBeCloseTo(m.total, 5);
    // The travellers were mostly there before: a new airline takes them from the others.
    expect(m.total / before.total).toBeGreaterThan(0.9);
    expect(m.total / before.total).toBeLessThan(1.25);
    const others = (x: typeof m) => x.choices.filter((c) => c.kind === 'rival').reduce((n, c) => n + c.pax, 0);
    expect(others(m)).toBeLessThan(others(before));
    // No airline flies more people than its aircraft hold.
    for (const c of before.choices) if (c.weekly) expect(c.pax / c.weekly).toBeLessThan(420);
    // Nobody chooses you at an hour more often than people want to leave then.
    m.hours.mine.forEach((x, h) => expect(x).toBeLessThanOrEqual(m.hours.wish[h]! + 1e-9));
    // A lower fare brings people, fewer once the rivals follow; a second flight brings more.
    const cheaper = m.ideas.find((i) => i.kind === 'cheaper')!;
    expect(cheaper.pax).toBeGreaterThanOrEqual(0);
    expect(cheaper.later).toBeLessThanOrEqual(cheaper.pax + 1);
    expect(m.ideas.find((i) => i.kind === 'extraFlight')!.pax).toBeGreaterThan(20);
  });

  it('writing the choice down changes no result', { timeout: slow(30_000) }, () => {
    const { state, id, open } = game();
    open('LFPG');
    const route = Object.values(state.routes).find((r) => r.airlineId === id)!;
    const plain = routeOutlook(state, world, route)!;
    const traced = routeOutlook(state, world, route, 1, undefined, state.time, { ctx: { trace: newTrace() } })!;
    expect(traced.week.pax).toBe(plain.week.pax);
    expect(traced.result).toBe(plain.result);
  });

  it('a hub: as many leave as arrive, connections only between places you fly to', { timeout: slow(30_000) }, () => {
    const { state, id, open } = game();
    for (const d of ['LFPG', 'EGSS', 'LROP']) open(d);
    const flown = new Set(Object.values(state.routes).filter((r) => r.airlineId === id).map((r) => r.destinationId));
    expect(flown.size).toBeGreaterThan(1);
    const h = hubFlow(state, world, state.airlines[id]!, 'LOWW');
    expect(h.counted).toBe(false);
    for (const l of h.links) expect(flown.has(l.from) && flown.has(l.to) && l.from !== l.to).toBe(true);
    expect(h.ends.reduce((n, e) => n + e.through, 0)).toBeCloseTo(h.through, 5);
  });
});
