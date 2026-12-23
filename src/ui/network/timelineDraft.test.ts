// Changes on the aircraft timeline (2026-12-23): moving a round trip on all days or one, overlaps, saving all at once.
import { describe, expect, it } from 'vitest';
import airportsJson from '../../data/generated/airports.json';
import countriesJson from '../../data/generated/countries.json';
import { getAircraftType } from '../../data/aircraft';
import type { Airport, Country } from '../../data/types';
import { economyCabin } from '../../engine/cabins';
import { applyCommand } from '../../engine/commands';
import { createGame } from '../../engine/game';
import { checkDraft } from '../../engine/networkPlanning';
import { pairsOfRoute } from '../../engine/schedule';
import { simTime } from '../../engine/time';
import { DAYS_ALL } from '../../engine/timetable';
import { buildEngineWorld } from '../../engine/world';
import { changePair, collisions, packageOf, pairsWith, toSpecs } from './timelineDraft';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);
const TUESDAY = 1;

function start() {
  const state = createGame({ seed: 4, startYear: 2026, startTime: simTime(2026, 5, 4), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
  const airlineId = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Line Air', iata: 'L7', icao: 'LNR', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } }) as { id: string }).id;
  for (const id of ['T1', 'T2'])
    state.aircraft[id] = {
      id, typeId: 'A20N', airlineId, registration: `OE-L${id}`, builtYear: 2020, seats: 180, cabin: economyCabin(getAircraftType('A20N'), 180), status: 'active', deliveryAt: state.time, locationId: 'LOWW',
      lease: { lessor: 'AerCap', monthlyRent: { amount: 380_000, currency: 'USD' }, deposit: { amount: 760_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 3 * 365 * 1440 },
    };
  delete state.airlines[airlineId]!.crew;
  const open = (destinationId: string, dep: number) =>
    (applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId, aircraftId: '', frequency: 0, fareFactor: 1, flights: [{ aircraftId: 'T1', dep, days: DAYS_ALL, groundMin: 45 }] } }) as { id: string }).id;
  return { state, airlineId, malaga: open('LEMG', 7 * 60), athens: open('LGAV', 15 * 60) };
}

describe('aircraft timeline', () => {
  it('moves one day only, finds overlaps and saves every route at once', () => {
    const { state, airlineId, malaga, athens } = start();
    const m = pairsWith(state, airlineId, {}).find((p) => p.routeId === malaga)!;
    // Málaga at 14:00 on Tuesdays only: collides with Athens, on the same aircraft.
    const one = changePair(state, {}, m, { dep: 14 * 60 }, TUESDAY);
    const pairs = pairsWith(state, airlineId, one.draft);
    expect(pairs).toHaveLength(3);
    expect(pairs.find((p) => p.key === m.key)!.days).toBe(DAYS_ALL & ~(1 << TUESDAY));
    expect(pairs.find((p) => p.key === one.key)).toMatchObject({ dep: 14 * 60, days: 1 << TUESDAY });
    expect(collisions(state, world, pairs).has(one.key)).toBe(true);
    const asked = (draft: typeof one.draft) => new Map([...packageOf(state, airlineId, draft)].map(([id, l]) => [id, toSpecs(l)]));
    const copy = structuredClone(state);
    const bad = checkDraft(copy, world, copy.airlines[airlineId]!, asked(one.draft));
    expect(bad.problems).toMatchObject([{ routeId: malaga, error: 'overlap' }]);
    expect(bad.gain).toBeNull();
    expect(copy.flights).toEqual(state.flights);

    // On the other aircraft it fits.
    const two = changePair(state, one.draft, pairs.find((p) => p.key === one.key)!, { aircraftId: 'T2' }, TUESDAY);
    expect(two.key).toBe(one.key);
    expect(collisions(state, world, pairsWith(state, airlineId, two.draft)).size).toBe(0);
    const good = checkDraft(copy, world, copy.airlines[airlineId]!, asked(two.draft));
    expect(good.problems).toEqual([]);
    expect(good.gain).not.toBeNull();
    const routes = [...asked(two.draft)].map(([routeId, flights]) => ({ routeId, flights }));
    expect(applyCommand(state, world, { type: 'UpdateTimetable', airlineId, payload: { routes } }).ok).toBe(true);
    expect(pairsOfRoute(state, malaga).map((p) => [p.aircraftId, p.dep, p.days]).sort()).toEqual([['T1', 7 * 60, DAYS_ALL & ~2], ['T2', 14 * 60, 2]]);
    expect(pairsOfRoute(state, athens)).toHaveLength(1);
  });

  it('forgets a change that is taken back', () => {
    const { state, airlineId, malaga } = start();
    const m = pairsWith(state, airlineId, {}).find((p) => p.routeId === malaga)!;
    const moved = changePair(state, {}, m, { dep: 8 * 60 }, null);
    const now = pairsWith(state, airlineId, moved.draft).find((p) => p.key === m.key)!;
    expect(changePair(state, moved.draft, now, { dep: 7 * 60 }, null).draft).toEqual({});
  });
});
