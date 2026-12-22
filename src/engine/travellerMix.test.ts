// Who flies (2026-12-22): business travellers, holidaymakers and connecting passengers per flight and route.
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
import { knownFlights } from './delays';
import { createGame } from './game';
import { buildRealAirlines } from './realAirlines';
import { simTime } from './time';
import { DAYS_ALL } from './timetable';
import { mixPax, mixShares, periodMix, routeCharacter } from './travellerMix';
import { weekRoutes } from './weekReview';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const A320 = getAircraftType('A20N');
const DAY = 24 * 60;

describe('business and leisure passengers', () => {
  it(
    'every route and flight counts its business travellers, holidaymakers and connecting passengers',
    () => {
      const state = createGame({ seed: 7, startYear: 2026, startTime: simTime(2026, 5, 4), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
      const founded = applyCommand(state, world, {
        type: 'FoundAirline',
        payload: { name: 'Test Air', iata: 'T7', icao: 'TST', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' },
      });
      const airlineId = (founded as { id: string }).id;
      for (const id of ['T1', 'T2']) {
        state.aircraft[id] = {
          id, typeId: 'A20N', airlineId, registration: `OE-L${id}`, builtYear: 2020, seats: 180, cabin: economyCabin(A320, 180), status: 'active', deliveryAt: state.time, locationId: 'LOWW',
          lease: { lessor: 'AerCap', monthlyRent: { amount: 380_000, currency: 'USD' }, deposit: { amount: 760_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 3 * 365 * DAY },
        };
      }
      delete state.airlines[airlineId]!.crew;
      const open = (dest: string, aircraftId: string, dep: number) =>
        applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: dest, aircraftId: '', frequency: 0, fareFactor: 1, flights: [{ aircraftId, dep, days: DAYS_ALL, groundMin: 45 }] } });
      expect(open('LEPA', 'T1', 7 * 60).ok).toBe(true);
      expect(open('EDDH', 'T2', 7 * 60).ok).toBe(true);
      advance(state, world, state.time + 15 * DAY);
      const week = state.finance[airlineId]!.history.at(-1)!;
      const routes = Object.values(state.routes).filter((r) => r.airlineId === airlineId);
      const of = (dest: string) => week.routes[routes.find((r) => r.destinationId === dest)!.id]!;
      for (const r of [of('LEPA'), of('EDDH')]) {
        expect(r.mix).toBeDefined();
        // The kinds add up to the route's passengers; their ticket money is the route's revenue without extras.
        expect(mixPax(r.mix!)).toBeCloseTo(r.pax, 3);
        const tickets = r.mix!.revenue.business + r.mix!.revenue.leisure + r.mix!.revenue.transfer;
        expect(tickets).toBeGreaterThan(r.revenue * 0.8);
        expect(tickets).toBeLessThanOrEqual(r.revenue * 1.0001);
      }
      // Palma is a holiday route; Hamburg has far more business travellers, and they pay more on average.
      const palma = mixShares(of('LEPA').mix)!;
      const hamburg = mixShares(of('EDDH').mix)!;
      expect(routeCharacter(of('LEPA').mix)).toBe('holiday');
      expect(palma.business).toBeLessThan(0.1);
      expect(hamburg.business).toBeGreaterThan(palma.business + 0.1);
      const h = of('EDDH').mix!;
      expect(h.revenue.business / h.pax.business).toBeGreaterThan(h.revenue.leisure / h.pax.leisure);
      // The airline's week adds up its routes; each flown flight carries its own mix.
      expect(mixPax(periodMix(week)!)).toBeCloseTo(of('LEPA').pax + of('EDDH').pax, 3);
      const flown = knownFlights(state).filter((f) => f.econ && f.econ.pax > 0);
      expect(flown.length).toBeGreaterThan(10);
      for (const f of flown) expect(mixPax(f.econ!.mix!)).toBeCloseTo(f.econ!.pax, 3);
    },
    slow(60_000),
  );
});

describe('week in review: business travellers staying away', () => {
  it('flags a route whose business share fell clearly', () => {
    const mix = (b: number, l: number) => ({ pax: { business: b, leisure: l, transfer: 0 }, revenue: { business: b * 300, leisure: l * 120, transfer: 0 } });
    const row = (b: number, l: number) => ({ flights: 14, seats: 2500, pax: b + l, revenue: b * 300 + l * 120, directCosts: 100_000, mix: mix(b, l) });
    const state = { routes: { R1: { id: 'R1', airlineId: 'A', charter: undefined }, R2: { id: 'R2', airlineId: 'A' } } } as never;
    const prev = { start: 0, lines: {} as never, routes: { R1: row(600, 1200), R2: row(600, 1200) } };
    const now = { start: 0, lines: {} as never, routes: { R1: row(380, 1300), R2: row(580, 1210) } };
    const flags = weekRoutes(state, 'A', now, prev).filter((r) => r.signal === 'businessLost');
    expect(flags.map((r) => r.routeId)).toEqual(['R1']);
    expect(flags[0]!.params).toMatchObject({ from: 33, to: 23, lost: 220 });
  });
});
