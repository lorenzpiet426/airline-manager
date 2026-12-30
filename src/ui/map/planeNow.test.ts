// The aircraft panel on the map (2026-12-30).
import { describe, expect, it } from 'vitest';
import airportsJson from '../../data/generated/airports.json';
import type { Airport } from '../../data/types';
import type { GameState, OpsFlight } from '../../engine/state';
import { simTime } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { cruiseFeet, planeNow } from './planeNow';

const world = { airportById: new Map((airportsJson as Airport[]).map((a) => [a.id, a])) } as unknown as EngineWorld;
const day = simTime(2026, 6, 1);
const flight = (fromId: string, toId: string, dep: number, arr: number, more: Partial<OpsFlight> = {}) =>
  ({ airlineId: 'A', routeId: 'R', pairId: 'P', dir: 0, aircraftId: 'W', flightNumber: 1, fromId, toId, dep: day + dep, arr: day + arr, depDelay: 0, arrDelay: 0, cause: null, status: 'ok', pax: 100, transfer: 0, ...more }) as OpsFlight;
const game = { aircraft: { W: { id: 'W', typeId: 'A20N', locationId: 'LOWW' } }, ops: { prev: [], history: [], flights: [flight('LOWW', 'EGLL', 420, 570, { depDelay: 30, arrDelay: 20 }), flight('EGLL', 'LOWW', 630, 770)] } } as unknown as GameState;

describe('an aircraft at a moment', () => {
  it('stands, climbs, cruises and lands with its delays', () => {
    expect(planeNow(game, world, 'W', day + 440)).toMatchObject({ inAir: false, next: { toId: 'EGLL' } });
    const early = planeNow(game, world, 'W', day + 455)!;
    const cruise = planeNow(game, world, 'W', day + 520)!;
    expect(early.inAir && cruise.inAir).toBe(true);
    expect(early.feet!).toBeLessThan(cruise.feet!);
    expect(early.kmh!).toBeLessThan(cruise.kmh!);
    expect(cruise.left).toBe(70);
    expect(planeNow(game, world, 'W', day + 600)).toMatchObject({ inAir: false, flight: { toId: 'EGLL' }, next: { toId: 'LOWW' } });
  });

  it('flies east on odd and west on even thousands of feet, lower on short hops', () => {
    for (const km of [300, 700, 1500, 8000]) {
      expect((cruiseFeet('narrowbody', km, 90) / 1000) % 2).toBe(1);
      expect((cruiseFeet('narrowbody', km, 270) / 1000) % 2).toBe(0);
    }
    expect(cruiseFeet('narrowbody', 300, 90)).toBeLessThan(25_000);
    expect(cruiseFeet('turboprop', 1000, 90)).toBeLessThanOrEqual(25_000);
  });
});
