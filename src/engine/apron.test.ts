// One of your airports from above (2026-12-29): every aircraft on the ground has its own place.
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
import { terminalPlan } from '../ui/airport/plan';
import { apronOf, covers, onGround, WEEK_MIN } from './apron';
import { applyCommand } from './commands';
import { createGame } from './game';
import { gatesOf, hubGates } from './hub';
import { buildRealAirlines } from './realAirlines';
import { specsOf } from './networkPlanning';
import { validateSpecs } from './schedule';
import { simTime } from './time';
import { buildEngineWorld } from './world';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);

describe('an airport of yours from above', () => {
  const state = createGame({ seed: 5, startYear: 2026, startTime: simTime(2026, 11, 2), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' }, world);
  const { id } = applyCommand(state, world, { type: 'TakeOverAirline', payload: { realId: 'AUA' } }) as { id: string };
  const apron = apronOf(state, world, id, 'LOWW');
  const gates = gatesOf(state.airlines[id], 'LOWW')!;

  it('shows every aircraft on the ground once, and as many at the gates as the hub counts', () => {
    const load = hubGates(state, world, id, 'LOWW').load;
    for (let m = 0; m < WEEK_MIN; m += 35) {
      const here = onGround(apron, m).filter((s) => s.place !== 'hangar');
      expect(new Set(here.map((s) => s.aircraftId)).size).toBe(here.length);
      expect(here.filter((s) => s.place === 'contact' || s.place === 'remote').length).toBe(load[m / 5]);
      expect(here.filter((s) => s.place === 'contact').length).toBeLessThanOrEqual(gates.contact);
    }
  });

  it('two aircraft hardly ever share a place, and wide-bodies get the big gates', () => {
    let shared = 0;
    let all = 0;
    for (let m = 0; m < WEEK_MIN; m += 35) {
      const here = onGround(apron, m);
      all += here.length;
      shared += here.length - new Set(here.map((s) => `${s.place}${s.no}`)).size;
    }
    expect(shared / all).toBeLessThan(0.02);
    const wide = apron.stands.filter((s) => s.place === 'contact' && getAircraftType(state.aircraft[s.aircraftId]!.typeId).category === 'widebody');
    expect(wide.length).toBeGreaterThan(5);
    expect(wide.filter((s) => s.no < apron.contact.wide).length / wide.length).toBeGreaterThan(0.9);
  });

  it('knows visits over the end of the week', () => {
    expect(covers({ from: WEEK_MIN - 30, to: WEEK_MIN + 30 }, 10)).toBe(true);
    expect(covers({ from: WEEK_MIN - 30, to: WEEK_MIN + 30 }, 40)).toBe(false);
  });

  it('the drawing has a place for each of them, inside the picture and without overlaps', () => {
    for (const width of [400, 900]) {
      const plan = terminalPlan({ width, contact: { mine: gates.contact, wide: apron.contact.wide, free: 3, other: 12 }, remote: { mine: apron.remote.count, wide: apron.remote.wide, free: 2 }, parked: apron.parked, hangars: [{ size: 'wide', bays: 2 }], loungeSeats: 300 });
      expect(plan.spots.filter((s) => s.place === 'contact' && s.owner === 'mine')).toHaveLength(gates.contact);
      expect(plan.spots.filter((s) => s.place === 'parked')).toHaveLength(apron.parked.count);
      const boxes = plan.spots.map((s) => ({ x: s.x - s.w / 2, y: s.up ? s.y : s.y - s.d, w: s.w, h: s.d }));
      for (const [i, a] of boxes.entries()) {
        expect(a.x).toBeGreaterThanOrEqual(0);
        expect(a.x + a.w).toBeLessThanOrEqual(width);
        expect(a.y).toBeGreaterThanOrEqual(0);
        expect(a.y + a.h).toBeLessThanOrEqual(plan.height);
        for (const b of boxes.slice(i + 1)) expect(a.x + a.w <= b.x + 0.01 || b.x + b.w <= a.x + 0.01 || a.y + a.h <= b.y + 0.01 || b.y + b.h <= a.y + 0.01).toBe(true);
      }
    }
  });
});

describe('trips of more than a day (2026-12-29)', () => {
  it('need two aircraft to leave on two days running; a taken-over timetable has none that clash', () => {
    const state = createGame({ seed: 5, startYear: 2026, startTime: simTime(2026, 11, 2), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' }, world);
    const { id } = applyCommand(state, world, { type: 'TakeOverAirline', payload: { realId: 'AUA' } }) as { id: string };
    for (const r of Object.values(state.routes)) expect([r.destinationId, validateSpecs(state, world, r, specsOf(state, r.id).map((x) => ({ ...x, id: undefined })))?.error]).toEqual([r.destinationId, undefined]);
    const lax = Object.values(state.routes).find((r) => r.airlineId === id && r.destinationId === 'KLAX')!;
    expect(lax).toBeDefined();
    const spec = specsOf(state, lax.id)[0]!;
    // (New days: a flight saved so in an older game may stay.)
    // Alone on the aircraft: every other day works, every day doesn't.
    for (const p of Object.values(state.flights)) if (p.aircraftId === spec.aircraftId && p.routeId !== lax.id) delete state.flights[p.id];
    expect(validateSpecs(state, world, lax, [{ ...spec, days: 0b0010101 }])).toBeNull();
    expect(validateSpecs(state, world, lax, [{ ...spec, days: 0b0000011 }])?.error).toBe('overlap');
    expect(validateSpecs(state, world, lax, [{ ...spec, days: 0b1000001 }])?.error).toBe('overlap');
  });
});
