// Several routes or aircraft at once, and pins (2027-01-01).
import { beforeAll, describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import { getAircraftType } from '../data/aircraft';
import { fareChange, fareNow, previewBulk, type BulkItem } from './bulk';
import { economyCabin } from './cabins';
import { applyCommand } from './commands';
import { createGame } from './game';
import { livePins, MAX_PINS, setPins } from './pins';
import { buildRealAirlines } from './realAirlines';
import type { GameState } from './state';
import { MINUTES_PER_DAY, simTime } from './time';
import { buildEngineWorld } from './world';
import { pinFor } from '../ui/pins/pinViews';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as never, countriesJson as never, real);
let base: GameState;
let id: string;
beforeAll(() => {
  base = createGame({ seed: 3, startYear: 2026, startTime: simTime(2026, 6, 1), timeMode: 'weekly', realism: 'realistic', scheduling: 'simple' });
  id = (applyCommand(base, world, { type: 'FoundAirline', payload: { name: 'Bulk Air', iata: 'B9', icao: 'BLK', primary: '#123456', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } }) as { id: string }).id;
  for (const [n, dest, months] of [[1, 'LEMG', 12], [2, 'LGAV', 12], [3, 'EDDF', 60]] as const) {
    base.aircraft[`T${n}`] = {
      id: `T${n}`, typeId: 'A20N', airlineId: id, registration: `OE-LT${n}`, builtYear: 2018, seats: 180, cabin: economyCabin(getAircraftType('A20N'), 180), status: 'active', deliveryAt: base.time, locationId: 'LOWW',
      lease: { lessor: 'AerCap', monthlyRent: { amount: 300_000 + n, currency: 'USD' }, deposit: { amount: 600_000, currency: 'USD' }, startAt: base.time, endAt: base.time + months * 30 * MINUTES_PER_DAY },
    };
    expect(applyCommand(base, world, { type: 'OpenRoute', airlineId: id, payload: { destinationId: dest, aircraftId: `T${n}`, frequency: 7, fareFactor: 1 } } as never)).toMatchObject({ ok: true });
  }
}, slow(60_000));

describe('several at once', () => {
  it('fares: every cabin moves, the preview says what it brings and changes nothing; it can be put back', { timeout: slow(60_000) }, () => {
    const s = structuredClone(base);
    const routes = Object.values(s.routes);
    const before = JSON.stringify(s);
    const items = routes.map((r) => fareChange(s, world, r, 1.1));
    expect(items[0]!.command).toMatchObject({ payload: { fareFactor: 1.1, classFares: { W: 1.1, J: 1.1, F: 1.1 } } });
    const p = previewBulk(s, world, id, items);
    expect(JSON.stringify(s)).toBe(before);
    expect(p.items.every((x) => x.ok)).toBe(true);
    expect(p.cost).toBe(0);
    expect(p.effect).not.toBe(0);
    const back = routes.map(fareNow);
    expect(applyCommand(s, world, { type: 'ApplyPlan', airlineId: id, payload: { commands: items.map((x) => x.command!) } }).ok).toBe(true);
    expect(Object.values(s.routes).map((r) => r.fareFactor)).toEqual([1.1, 1.1, 1.1]);
    expect(applyCommand(s, world, { type: 'ApplyPlan', airlineId: id, payload: { commands: back } }).ok).toBe(true);
    expect(Object.values(s.routes).map((r) => r.fareFactor)).toEqual([1, 1, 1]);
    // Usual fares again: nothing to do. And never past the highest fare.
    expect(fareChange(s, world, Object.values(s.routes)[0]!, 'market').command).toBeNull();
    expect(fareChange(s, world, { ...Object.values(s.routes)[0]!, fareFactor: 1.48 }, 1.1).command).toMatchObject({ payload: { fareFactor: 1.5 } });
  });

  it('leases: the ones that end too late are named with the reason, the others are extended', { timeout: slow(60_000) }, () => {
    const s = structuredClone(base);
    const items: BulkItem[] = ['T1', 'T2', 'T3'].map((a) => ({ id: a, command: { type: 'ExtendLease', airlineId: id, payload: { aircraftId: a, years: 2 } } }));
    const p = previewBulk(s, world, id, items);
    expect(p.items).toEqual([{ id: 'T1', ok: true }, { id: 'T2', ok: true }, { id: 'T3', ok: false, error: 'extendTooEarly' }]);
    expect(p.rent![0]).toBeGreaterThan(0);
  });

  it('work with the next check is free now and priced for then', { timeout: slow(60_000) }, () => {
    const s = structuredClone(base);
    const item = (a: string): BulkItem => ({ id: a, command: { type: 'RefurbishCabin', airlineId: id, payload: { aircraftId: a, when: 'atCheck' } }, priced: { type: 'RefurbishCabin', airlineId: id, payload: { aircraftId: a, when: 'now' } } });
    const one = previewBulk(s, world, id, [item('T1')]).cost;
    expect(one).toBeGreaterThan(10_000);
    expect(previewBulk(s, world, id, [item('T1'), item('T2')]).cost).toBeCloseTo(2 * one, -2);
    // Now: money that runs out stops the later ones.
    s.airlines[id]!.cash.amount = one * 1.5;
    const now = previewBulk(s, world, id, ['T1', 'T2'].map((a) => ({ id: a, command: item(a).priced! })));
    expect(now.items.map((x) => x.ok)).toEqual([true, false]);
  });
});

describe('pins', () => {
  it('stay in the save, lead somewhere, and there is a limit', () => {
    const s = structuredClone(base);
    const r = Object.keys(s.routes)[0]!;
    setPins(s, [`route:${r}`, 'route:R999', 'plane:T1', 'airline:AUA', 'screen:finance?tab=loans', 'nonsense', `route:${r}`]);
    expect(s.pins).toEqual([`route:${r}`, 'plane:T1', 'airline:AUA', 'screen:finance?tab=loans']);
    delete s.aircraft.T1;
    expect(livePins(s)).toHaveLength(3);
    setPins(s, Array.from({ length: 40 }, (_, i) => `airline:${i}`));
    expect(s.pins).toHaveLength(MAX_PINS);
  });

  it('the page decides what is pinned', () => {
    expect(pinFor('#/route?id=R7')).toBe('route:R7');
    expect(pinFor('#/airlines?id=RYR')).toBe('airline:RYR');
    expect(pinFor('#/airlines')).toBe('screen:airlines');
    expect(pinFor('#/finance?tab=loans&x=1')).toBe('screen:finance?tab=loans');
    expect(pinFor('#/compare?routes=R1,R2')).toBe('screen:compare?routes=R1%2CR2');
    expect(pinFor('#/ops')).toBeNull();
    expect(pinFor('')).toBeNull();
  });
});
