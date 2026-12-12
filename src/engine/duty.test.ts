// Crew duty limits (2026-12-12): the EU tables, how pairs are crewed, and what happens on the day.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import { getAircraftType } from '../data/aircraft';
import { fdpBaseMin, fdpLimitMin } from '../data/ftl';
import type { Airport, Country } from '../data/types';
import { advance } from './advance';
import { economyCabin } from './cabins';
import { applyCommand } from './commands';
import { grantCrewForNeeds } from './crews';
import { crewPlan, standbyCrews } from './duty';
import { createGame } from './game';
import { ensureMaint } from './maintenance';
import type { GameState } from './state';
import { simTime } from './time';
import { DAYS_ALL } from './timetable';
import { buildEngineWorld } from './world';
import { buildRealAirlines as build } from './realAirlines';
import { slow } from '../testing/slow';

const world = buildEngineWorld(
  airportsJson as Airport[],
  countriesJson as unknown as Record<string, Country>,
  build(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson),
);
const DAY = 1440;
const T = simTime(2027, 3, 1);
const route = (from: string, to: string, km?: number) => {
  const a = world.airportById.get(from)!;
  const b = world.airportById.get(to)!;
  const R = 6371;
  const d = km ?? 2 * R * Math.asin(Math.sqrt(Math.sin(((b.lat - a.lat) * Math.PI) / 360) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(((b.lon - a.lon) * Math.PI) / 360) ** 2));
  return { originId: from, destinationId: to, distanceKm: d };
};

describe('crew duty limits', () => {
  it('uses the EU tables: 13 h by day, 11 h at night, 30 min less per extra sector', () => {
    expect(fdpBaseMin(8 * 60)).toBe(13 * 60);
    expect(fdpBaseMin(19 * 60)).toBe(11 * 60);
    expect(fdpBaseMin(3 * 60)).toBe(11 * 60);
    expect(fdpBaseMin(5 * 60 + 30)).toBe(12 * 60 + 30);
    expect(fdpBaseMin(15 * 60)).toBe(12 * 60);
    expect(fdpLimitMin(8 * 60, 4)).toBe(12 * 60);
    expect(fdpLimitMin(19 * 60, 10)).toBe(9 * 60);
  });

  it('crews each pair the legal way: turnaround, night stop, slip crew with relief pilots, or not at all', () => {
    const tlv = crewPlan(world, 'A20N', route('LOWW', 'LLBG'), { dep: 8 * 60, groundMin: 50 }, T);
    expect(tlv).toMatchObject({ pattern: 'turn', pilots: [2, 2], illegal: false });
    expect(tlv.duties[0]!.fdp).toBeLessThan(tlv.duties[0]!.limit);
    const night = crewPlan(world, 'A20N', route('LOWW', 'LLBG'), { dep: 20 * 60, groundMin: 13 * 60 }, T);
    expect(night.pattern).toBe('nightStop');
    expect(night.duties).toHaveLength(2);
    // Long-haul: the aircraft turns in 2 h, the crew rests in a hotel; Los Angeles needs a relief crew.
    const jfk = crewPlan(world, 'A359', route('LOWW', 'KJFK'), { dep: 10 * 60, groundMin: 120 }, T);
    expect(jfk.pattern).toBe('slip');
    const lax = crewPlan(world, 'A359', route('LOWW', 'KLAX'), { dep: 13 * 60, groundMin: 150 }, T);
    expect(lax.pattern).toBe('slip');
    expect(Math.max(...lax.pilots)).toBeGreaterThan(2);
    expect(crewPlan(world, 'A359', route('LOWW', 'YSSY'), { dep: 13 * 60, groundMin: 150 }, T).illegal).toBe(true);
  });

  it('on the day, delays past the limit use the captain’s discretion, a standby crew, or cancel the round trip', () => {
    const run = (standby: number) => {
      const state = createGame({ seed: 5, startYear: 2026, startTime: T, timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
      const id = (applyCommand(state, world, {
        type: 'FoundAirline',
        payload: { name: 'Duty Air', iata: 'D8', icao: 'DTY', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' },
      }) as { id: string }).id;
      const A = getAircraftType('A20N');
      state.aircraft.D1 = {
        id: 'D1', typeId: 'A20N', airlineId: id, registration: 'OE-LDA', builtYear: 2019, seats: 180, cabin: economyCabin(A, 180),
        status: 'active', deliveryAt: state.time, locationId: 'LOWW',
        lease: { lessor: 'AerCap', monthlyRent: { amount: 380_000, currency: 'USD' }, deposit: { amount: 760_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 1e7 },
      };
      ensureMaint(state, state.aircraft.D1);
      // A long turnaround (Gran Canaria) with the shortest ground time, leaving when its duty ends just before the limit.
      const r = route('LOWW', 'GCLP');
      const ground = 45;
      let dep = 6 * 60;
      for (; dep < 20 * 60; dep += 5) {
        const p = crewPlan(world, 'A20N', r, { dep, groundMin: ground }, state.time);
        if (p.pattern === 'turn' && p.pilots[0] === 2 && p.duties[0]!.limit - p.duties[0]!.fdp <= 15) break;
      }
      expect(dep).toBeLessThan(20 * 60);
      const opened = applyCommand(state, world, {
        type: 'OpenRoute', airlineId: id,
        payload: { destinationId: 'GCLP', aircraftId: '', frequency: 0, fareFactor: 1, flights: [{ aircraftId: 'D1', dep, days: DAYS_ALL, groundMin: ground }] },
      });
      expect(opened, JSON.stringify(opened)).toMatchObject({ ok: true });
      grantCrewForNeeds(state, world, id);
      expect(applyCommand(state, world, { type: 'SetStandby', airlineId: id, payload: { station: 'LOWW', family: 'A320', count: standby } }).ok).toBe(true);
      expect(standbyCrews(state, state.airlines[id]!).get('LOWW|A320')).toBe(standby);
      const seen = { discretion: 0, standby: 0, cancelled: 0 };
      for (let d = 0; d < 9; d++) {
        advance(state, world, state.time + 7 * DAY);
        for (const f of (state as GameState).ops?.history ?? []) if (f.dep >= state.time - 7 * DAY) {
          if (f.duty === 'discretion') seen.discretion++;
          if (f.duty === 'standby') seen.standby++;
          if (f.reason === 'crewDuty') seen.cancelled++;
        }
      }
      return seen;
    };
    const none = run(0);
    const some = run(2);
    expect(none.discretion).toBeGreaterThan(0);
    expect(none.cancelled).toBeGreaterThan(0);
    expect(none.standby).toBe(0);
    expect(some.standby).toBeGreaterThan(0);
    // Standby crews take over at the base, so captains need to extend less and no more flights are lost.
    expect(some.discretion).toBeLessThan(none.discretion);
    expect(some.cancelled).toBeLessThanOrEqual(none.cancelled);
  }, slow(120_000));
});
