// Phase 12.3: noise rules (chapters, Chapter 2 bans, marginal aircraft at night, noise charges, night quotas, caps).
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
import { economyCabin } from './cabins';
import { applyCommand, draftRoute } from './commands';
import { createGame } from './game';
import { capFactor, chapter2Ban, noiseChargeFactor, noiseOf, noiseProblem, quotaAt, quotaLimits } from './noise';
import { buildRealAirlines } from './realAirlines';
import type { Aircraft, GameState, Route } from './state';
import { simTime } from './time';
import { DAYS_ALL } from './timetable';
import { buildEngineWorld } from './world';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const t = (y: number, m: number, d = 15) => simTime(y, m, d);
const type = (id: string) => getAircraftType(id);

function startup(time = t(2027, 6, 1)) {
  const state = createGame({ seed: 3, startYear: 2026, startTime: time, timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
  const r = applyCommand(state, world, {
    type: 'FoundAirline',
    payload: { name: 'Danube Air', iata: 'D8', icao: 'DNF', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' },
  }) as { ok: true; id: string };
  delete state.airlines[r.id]!.crew;
  return { state, airlineId: r.id };
}

function addAircraft(state: GameState, airlineId: string, id: string, typeId: string): Aircraft {
  const ty = type(typeId);
  state.aircraft[id] = {
    id, typeId, airlineId, registration: `OE-${id}`, builtYear: 2016, seats: ty.seats.typical, cabin: economyCabin(ty, ty.seats.typical), status: 'active', deliveryAt: state.time, locationId: 'LOWW',
    lease: { lessor: 'AerCap', monthlyRent: { amount: 400_000, currency: 'USD' }, deposit: { amount: 800_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 1e7 },
  };
  return state.aircraft[id]!;
}

const route = (originId: string, destinationId: string): Route => ({ ...draftRoute('x', world.airportById.get(originId)!, world.airportById.get(destinationId)!), id: 'r' });

describe('noise rules (12.3)', () => {
  it('noise classes and London Quota Count points by type', () => {
    expect(noiseOf(type('A20N')).chapter).toBe(14);
    expect(noiseOf(type('A20N')).qcDep).toBe(0.25);
    expect(noiseOf(type('A320')).qcDep).toBe(0.5);
    expect(noiseOf(type('B77W')).qcDep).toBe(2);
    expect(noiseOf(type('B744')).qcDep).toBe(4);
    expect(noiseOf(type('B744')).chapter).toBe(3);
    expect(noiseOf(type('B722')).chapter).toBe(2);
    expect(noiseOf(type('B722'), { hushkit: true }).chapter).toBe(3);
    expect(noiseOf(type('AT76')).qcDep).toBeLessThanOrEqual(0.125);
  });

  it('Chapter 2 jets: banned in the US from 2000 and the EU from April 2002; hush kits and Concorde exempt', () => {
    const b722 = type('B722');
    expect(chapter2Ban(b722, undefined, 'DE', t(2002, 3, 1))).toBeNull();
    expect(chapter2Ban(b722, undefined, 'DE', t(2002, 5, 1))).not.toBeNull();
    expect(chapter2Ban(b722, undefined, 'US', t(1999, 12, 1))).toBeNull();
    expect(chapter2Ban(b722, undefined, 'US', t(2000, 2, 1))).not.toBeNull();
    expect(chapter2Ban(b722, { hushkit: true }, 'DE', t(2005, 1, 1))).toBeNull();
    expect(chapter2Ban(b722, undefined, 'RU', t(2005, 1, 1))).toBeNull();
    expect(chapter2Ban(type('CONC'), undefined, 'FR', t(2003, 1, 1))).toBeNull();
    // Small Chapter 2 jets: in the EU never, in the US from 2016.
    expect(chapter2Ban(type('YK40'), undefined, 'DE', t(2010, 1, 1))).toBeNull();
    expect(chapter2Ban(type('YK40'), undefined, 'US', t(2017, 1, 1))).not.toBeNull();
  });

  it('marginally compliant aircraft may not use EU airports at night', () => {
    const { state, airlineId } = startup(t(2018, 6, 1));
    const md = addAircraft(state, airlineId, 'M1', 'MD82');
    const fra = route('LOWW', 'EDDF');
    // Landing at Frankfurt about 22:45 local (quota period) vs at noon.
    expect(noiseProblem(world, md, fra, { dep: 21 * 60 + 30, groundMin: 60 }, state.time)).toBe('noiseNight');
    expect(noiseProblem(world, md, fra, { dep: 11 * 60, groundMin: 60 }, state.time)).toBeNull();
    const neo = addAircraft(state, airlineId, 'N1', 'A20N');
    expect(noiseProblem(world, neo, fra, { dep: 21 * 60 + 30, groundMin: 60 }, state.time)).toBeNull();
    // Before 2016 only margins under 5 counted: the MD-82 (5) was allowed.
    expect(noiseProblem(world, md, fra, { dep: 21 * 60 + 30, groundMin: 60 }, t(2010, 6, 1))).toBeNull();
  });

  it('noise charges: quiet jets pay less, loud ones more, nights more', () => {
    const at = t(2026, 6, 1);
    expect(noiseChargeFactor('EGLL', noiseOf(type('A20N')).margin, 720, at)).toBeCloseTo(0.8);
    expect(noiseChargeFactor('EGLL', noiseOf(type('B744')).margin, 720, at)).toBeCloseTo(1.6);
    expect(noiseChargeFactor('EGLL', noiseOf(type('A320')).margin, 5 * 60, at)).toBeCloseTo(2.5);
    expect(noiseChargeFactor('KJFK', 10, 720, at)).toBeNull();
  });

  it('night quotas: what is left for a newcomer; caps move slot capacity', () => {
    const lhr = quotaAt('EGLL', t(2026, 7, 1))!;
    expect(quotaLimits(lhr, t(2026, 7, 1)).movements).toBeCloseTo(3250 / 31, 0);
    expect(quotaLimits(lhr, t(2026, 12, 1)).qc).toBeCloseTo(2415 / 21, 0);
    expect(quotaAt('EHAM', t(2025, 6, 1))!.movements[0]).toBeGreaterThan(quotaAt('EHAM', t(2026, 6, 1))!.movements[0]);
    expect(capFactor('EHAM', t(2025, 12, 1))).toBeCloseTo(478 / 500);
    expect(capFactor('EHAM', t(2027, 1, 1))).toBe(1);
    expect(capFactor('EGLC', t(2012, 1, 1))).toBeCloseTo(120 / 111);

    // A newcomer at Vienna flying to Amsterdam early in the morning: one daily pair fits what is free, three don't.
    const { state, airlineId } = startup();
    for (const id of ['A1', 'A2', 'A3']) addAircraft(state, airlineId, id, 'A20N');
    const open = (dep: number, aircraftIds: string[]) =>
      applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: 'EHAM', aircraftId: '', frequency: 0, fareFactor: 1, flights: aircraftIds.map((aircraftId, k) => ({ aircraftId, dep: dep + 10 * k, days: DAYS_ALL, groundMin: 60 })) } });
    const r = open(4 * 60, ['A1', 'A2', 'A3']);
    expect(r).toMatchObject({ ok: false, error: 'nightQuota' });
    expect((r as { nightQuota?: { airport: string } }).nightQuota?.airport).toBe('EHAM');
    const ok = open(4 * 60, ['A1']);
    expect(ok.ok || (ok as { error: string }).error === 'noSlot').toBe(true);
  });
});
