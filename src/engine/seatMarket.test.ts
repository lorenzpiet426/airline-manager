// Travellers and seats per route (2026-12-27).
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import btsJson from '../data/generated/routes-bts.json';
import busiestJson from '../data/generated/routes-busiest.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import { getAircraftType } from '../data/aircraft';
import type { Airport, Country } from '../data/types';
import { slow } from '../testing/slow';
import { economyCabin } from './cabins';
import { applyCommand } from './commands';
import { createGame } from './game';
import { buildRealAirlines } from './realAirlines';
import { marketDestinations, seatMarket, trialLoad, trialPlane, verdictOf, withLoad } from './seatMarket';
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
  return { state, id };
}

describe('travellers and seats', () => {
  it('count everybody’s seats, and the player’s own once the route is open', { timeout: slow(30_000) }, () => {
    const { state, id } = game();
    const before = seatMarket(state, world, id, vie, cdg);
    expect(before.travellers).toBeGreaterThan(1000);
    expect(before.connecting).toBeGreaterThan(0);
    expect(before.suppliers.map((s) => s.id)).toEqual(expect.arrayContaining(['AUA', 'AFR']));
    expect(before.seats).toBeCloseTo(before.suppliers.reduce((n, s) => n + s.seats, 0));
    // The planner's flights, before anything is opened.
    const planned = seatMarket(state, world, id, vie, cdg, { plan: { weekly: 14, seats: 2520, connecting: 0 } });
    expect(planned.seats).toBeCloseTo(before.seats + 2520);
    expect(applyCommand(state, world, { type: 'OpenRoute', airlineId: id, payload: { destinationId: 'LFPG', aircraftId: 'W1', frequency: 14, fareFactor: 1 } }).ok).toBe(true);
    const after = seatMarket(state, world, id, vie, cdg);
    expect(after.suppliers[0]).toMatchObject({ kind: 'own', weekly: 14, seats: 2520 });
    expect(after.seats).toBeCloseTo(planned.seats);
    expect(after.ratio!).toBeLessThan(before.ratio!);
    // Looking changes nothing, from either end.
    expect(seatMarket(state, world, id, cdg, vie).suppliers[0]!.seats).toBe(2520);
  });

  it('a route short of seats fills a new flight better than a crowded one of the same size', { timeout: slow(60_000) }, () => {
    const { state, id } = game();
    const rows = marketDestinations(state, world, vie).map((d) => ({ m: seatMarket(state, world, id, vie, d), d }));
    expect(rows.length).toBeGreaterThan(150);
    const big = rows.filter((r) => r.m.travellers > 2000 && r.m.ratio !== null);
    const mean = (l: typeof big) => l.reduce((n, r) => n + trialLoad(state, world, state.airlines[id]!, vie, r.d, 1000), 0) / l.length;
    const room = big.filter((r) => r.m.verdict === 'room');
    const rest = big.filter((r) => r.m.verdict !== 'room');
    expect(room.length).toBeGreaterThan(3);
    expect(rest.length).toBeGreaterThan(3);
    expect(mean(room)).toBeGreaterThan(mean(rest) + 0.05);
  });

  it('says how sure the numbers are', { timeout: slow(60_000) }, () => {
    const all = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson, undefined, btsJson as never, undefined, busiestJson as never);
    const w = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, all);
    const { state, id } = game();
    const basis = (a: string, b: string, at = state.time) => seatMarket(state, w, id, w.airportById.get(a)!, w.airportById.get(b)!, { at }).basis;
    expect(basis('LOWW', 'LFPG')).toBe('measured'); // Eurostat
    expect(basis('YMML', 'YSSY')).toBe('passengers'); // counted by the airports
    expect(basis('KJFK', 'KLAX')).toBe('passengers'); // US tickets
    expect(basis('OEJN', 'OERK')).toBe('estimate');
    expect(basis('LOWW', 'LFPG', simTime(1990, 5, 4))).toBe('estimate');
  });

  it('the verdict listens to how full flights really are: many seats, full at low fares (2026-12-28)', () => {
    const m = { ratio: 0.5, verdict: 'crowded' } as never;
    expect(withLoad(m, 0.88).verdict).toBe('cheap');
    expect(withLoad(m, 0.65).verdict).toBe('balanced');
    expect(withLoad(m, 0.4).verdict).toBe('crowded');
    expect(withLoad({ ratio: 1.3, verdict: 'room' } as never, 0.9).verdict).toBe('room');
    expect(withLoad(m, null).verdict).toBe('crowded');
  });

  it('verdicts and the trial aircraft', () => {
    const { state, id } = game();
    expect([verdictOf(null), verdictOf(1.3), verdictOf(1), verdictOf(0.6)]).toEqual(['none', 'room', 'balanced', 'crowded']);
    expect(trialPlane(state, id, 1000).typeId).toBe('A20N');
    expect(getAircraftType(trialPlane(state, id, 9000).typeId).category).toBe('widebody');
  });
});
