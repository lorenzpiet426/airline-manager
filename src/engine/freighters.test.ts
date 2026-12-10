import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import { getAircraftType, isFreighter } from '../data/aircraft';
import { standardCabin, totalSeats } from './cabins';
import type { Airport, Country } from '../data/types';
import { advance } from './advance';
import { freighterRouteOutlook } from './cargo';
import { applyCommand } from './commands';
import { conversionQuote } from './conversion';
import { createGame } from './game';
import { refreshMarket } from './market';
import { money } from './money';
import { pairBlocks, pairsOfAircraft } from './schedule';
import type { GameState } from './state';
import { MINUTES_PER_DAY, simTime } from './time';
import { buildRealAirlines } from './realAirlines';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);

function startup(start = simTime(2026, 3, 2)) {
  const state = createGame({ seed: 7, startYear: 2026, startTime: start, timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' }, world);
  const r = applyCommand(state, world, {
    type: 'FoundAirline',
    payload: { name: 'Danube Cargo', iata: 'D7', icao: 'DNB', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' },
  }) as { ok: true; id: string };
  // Crews paid per aircraft (this test is about freight, not hiring).
  delete state.airlines[r.id]!.crew;
  return { state, id: r.id };
}

/** Leases an aircraft of a type through a made-up offer arriving in `days`. */
function leaseType(state: GameState, airlineId: string, typeId: string, builtYear = 2015, days = 10): string {
  const type = getAircraftType(typeId);
  const cabin = standardCabin(type, 'single');
  state.market.offers.push({
    id: `LT-${typeId}`,
    typeId,
    lessor: 'Test Lessor',
    builtYear,
    seats: totalSeats(cabin),
    cabin,
    monthlyRent: money(600_000, 'USD'),
    deposit: money(1_200_000, 'USD'),
    termMonths: 96,
    deliveryDays: days,
    expiresAt: state.time + 60 * MINUTES_PER_DAY,
  });
  const r = applyCommand(state, world, { type: 'LeaseAircraft', airlineId, payload: { offerId: `LT-${typeId}` } }) as { ok: true; id: string };
  expect(r.ok).toBe(true);
  return r.id;
}

describe('freighters (11.5b)', () => {
  it('markets offer freighters, today and in 1980; factory freighters can be ordered, converted ones not', () => {
    const { state } = startup();
    refreshMarket(state);
    const freighters = state.market.offers.filter((o) => isFreighter(getAircraftType(o.typeId)));
    expect(freighters.length).toBeGreaterThan(0);
    expect(freighters.every((o) => o.seats === 0 && o.cabin.length === 0)).toBe(true);
    const old = createGame({ seed: 7, startYear: 1980, startTime: simTime(1980, 3, 3), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' }, world);
    refreshMarket(old);
    expect(old.market.offers.some((o) => isFreighter(getAircraftType(o.typeId)))).toBe(true);
  });

  it(
    'a freighter route with a stop: legs checked, freight on every market, passenger aircraft refused',
    () => {
      const { state, id } = startup();
      const f = leaseType(state, id, 'B77L-F');
      const pax = leaseType(state, id, 'A321');
      advance(state, world, state.time + 12 * MINUTES_PER_DAY);
      expect(state.aircraft[f]!.status).toBe('active');
      const spec = { aircraftId: f, dep: 22 * 60, days: 1 | 4 | 16, groundMin: 180 };
      const open = (aircraftId: string, freight?: { viaId?: string }) =>
        applyCommand(state, world, {
          type: 'OpenRoute',
          airlineId: id,
          payload: { destinationId: 'KLAX', aircraftId, frequency: 0, fareFactor: 1, flights: [{ ...spec, aircraftId }], ...(freight ? { freight } : {}) },
        });
      // A passenger aircraft can't fly a freighter route, a freighter no passenger route.
      expect(open(pax, { viaId: 'BIKF' })).toMatchObject({ ok: false, error: 'freighterNeeded' });
      expect(open(f)).toMatchObject({ ok: false, error: 'passengerAircraftNeeded' });
      const r = open(f, { viaId: 'BIKF' }) as { ok: true; id: string };
      expect(r.ok).toBe(true);
      const route = state.routes[r.id]!;
      expect(route.freight?.viaId).toBe('BIKF');
      // Distance flown = both legs; block time = both legs + the stop.
      expect(route.distanceKm).toBeGreaterThan(9_500);
      const direct = pairBlocks(world, 'B77L-F', { ...route, freight: {} });
      expect(pairBlocks(world, 'B77L-F', route).out).toBeGreaterThan(direct.out + 60);
      const o = freighterRouteOutlook(state, world, state.airlines[id]!, route)!;
      // Outbound: Vienna → Keflavík, Vienna → Los Angeles, Keflavík → Los Angeles (a stop Austria may use: open skies with both).
      expect(o.dirs![0].segments.filter((s) => !s.connecting).map((s) => `${s.from.id}-${s.to.id}`).sort()).toEqual(['BIKF-KLAX', 'LOWW-BIKF', 'LOWW-KLAX']);
      for (const d of o.dirs!) for (const l of d.legs) expect(l.tonnes).toBeLessThanOrEqual(0.9 * d.capacity + 1e-6);
      // Freight both ways.
      expect(o.dirs![1].tonnes).toBeGreaterThan(o.dirs![0].tonnes * 0.5);
      expect(o.revenueUsd).toBeGreaterThan(200_000);
      // A passenger route from the hub feeds the freighter (holds → freighter at Vienna).
      const before = o.dirs![0].segments.filter((s) => s.connecting).length;
      expect(
        applyCommand(state, world, {
          type: 'OpenRoute',
          airlineId: id,
          payload: { destinationId: 'EGLL', aircraftId: pax, frequency: 0, fareFactor: 1, flights: [{ aircraftId: pax, dep: 7 * 60, days: 127, groundMin: 60 }] },
        }).ok || applyCommand(state, world, {
          type: 'OpenRoute',
          airlineId: id,
          payload: { destinationId: 'LFPG', aircraftId: pax, frequency: 0, fareFactor: 1, flights: [{ aircraftId: pax, dep: 7 * 60, days: 127, groundMin: 60 }] },
        }).ok,
      ).toBe(true);
      // Crews for exactly these timetables (ensureCrew gives an airline without a crew record what it needs).
      delete state.airlines[id]!.crew;
      advance(state, world, state.time + MINUTES_PER_DAY);
      const after = freighterRouteOutlook(state, world, state.airlines[id]!, route)!;
      expect(after.dirs![0].segments.filter((s) => s.connecting).length).toBeGreaterThan(before);
      // Flown: two weeks of freight in the accounts.
      advance(state, world, state.time + 15 * MINUTES_PER_DAY);
      const w = state.finance[id]!.history.at(-1)!;
      const s = w.routes[route.id]!;
      expect(s.flights).toBeGreaterThan(0);
      expect(s.cargoT!).toBeGreaterThan(0);
      expect(s.cargoT! / s.cargoCap!).toBeLessThanOrEqual(0.9 + 1e-6);
      expect(w.lines.cargo ?? 0).toBeGreaterThan(0);
      expect(s.pax).toBe(0);
    },
    slow(120_000),
  );

  it(
    'conversions: only real programmes, old enough, owned, with a wait at the shop; comes back as a freighter',
    () => {
      const { state, id } = startup();
      const airline = state.airlines[id]!;
      const buy = (typeId: string, builtYear: number) => {
        const type = getAircraftType(typeId);
        const cabin = standardCabin(type, 'single');
        state.market.sales.push({ id: `S-${typeId}-${builtYear}`, typeId, seller: 'Test', builtYear, seats: totalSeats(cabin), cabin, priceUsd: 12_000_000, deliveryDays: 5, expiresAt: state.time + 30 * MINUTES_PER_DAY });
        const r = applyCommand(state, world, { type: 'BuyAircraft', airlineId: id, payload: { offerId: `S-${typeId}-${builtYear}` } }) as { ok: true; id: string };
        expect(r.ok).toBe(true);
        return r.id;
      };
      const old = buy('A321', 2006);
      const young = buy('A321', 2020);
      const noProgramme = buy('E190', 2008);
      const leased = leaseType(state, id, 'B738', 2008);
      advance(state, world, state.time + 12 * MINUTES_PER_DAY);
      const convert = (aircraftId: string) => applyCommand(state, world, { type: 'ConvertAircraft', airlineId: id, payload: { aircraftId } });
      expect(convert(young)).toMatchObject({ ok: false, error: 'tooYoung' });
      expect(convert(noProgramme)).toMatchObject({ ok: false, error: 'noConversion' });
      expect(convert(leased)).toMatchObject({ ok: false, error: 'notOwned' });
      const q = conversionQuote(state, state.aircraft[old]!);
      expect('error' in q).toBe(false);
      if ('error' in q) return;
      // 2026: the P2F boom, about 10 months on the waiting list; a few million dollars.
      expect(q.waitMonths).toBeGreaterThanOrEqual(8);
      expect(q.costUsd).toBeGreaterThan(4e6);
      expect(q.costUsd).toBeLessThan(9e6);
      // It keeps flying passengers until its slot: booking needs no empty timetable.
      expect(
        applyCommand(state, world, {
          type: 'OpenRoute',
          airlineId: id,
          payload: { destinationId: 'LEMD', aircraftId: old, frequency: 0, fareFactor: 1, flights: [{ aircraftId: old, dep: 8 * 60, days: 127, groundMin: 60 }] },
        }).ok,
      ).toBe(true);
      const cash = airline.cash.amount;
      expect(convert(old).ok).toBe(true);
      expect(pairsOfAircraft(state, old).length).toBe(1);
      expect(airline.cash.amount).toBeLessThan(cash);
      const a = state.aircraft[old]!;
      expect(a.conversion?.toTypeId).toBe('A321-F');
      // Shorten the wait for the test: the slot starts tomorrow.
      a.conversion!.startAt = state.time + MINUTES_PER_DAY;
      a.conversion!.until = a.conversion!.startAt + 110 * MINUTES_PER_DAY;
      const book = a.owned!.price;
      advance(state, world, state.time + 2 * MINUTES_PER_DAY);
      expect(pairsOfAircraft(state, old)).toHaveLength(0);
      advance(state, world, state.time + 113 * MINUTES_PER_DAY);
      expect(a.typeId).toBe('A321-F');
      expect(a.seats).toBe(0);
      expect(a.conversion).toBeUndefined();
      expect(a.owned!.price).toBeGreaterThan(book * 0.5);
      expect(state.messages.some((m) => m.kind === 'conversionDone')).toBe(true);
    },
    slow(120_000),
  );
});
