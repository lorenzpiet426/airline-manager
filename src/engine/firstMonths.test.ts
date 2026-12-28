// The first months of a new airline (2026-12-28): what the hand-played test game changed.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import { getAircraftType } from '../data/aircraft';
import { marketBlocked } from '../data/factory';
import type { Airport, Country } from '../data/types';
import { actionItems, fleetSummary, readyToGrow } from '../ui/game/opsSummary';
import { applyCommand } from './commands';
import { createGame } from './game';
import { hasFlown, weeksFlown } from './weekReview';
import { economyCabin } from './cabins';
import { refreshMarket } from './market';
import { nextMonday, simTime } from './time';
import { buildEngineWorld } from './world';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);
const DAY = 24 * 60;

function start() {
  const state = createGame({ seed: 4, startYear: 2026, startTime: simTime(2026, 4, 6), timeMode: 'weekly', realism: 'realistic', scheduling: 'simple' });
  const id = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'First Air', iata: 'F7', icao: 'FST', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 75_000_000, controller: 'human' } }) as { id: string }).id;
  state.aircraft.T1 = {
    id: 'T1', typeId: 'A20N', airlineId: id, registration: 'OE-LF1', builtYear: 2020, seats: 186, cabin: economyCabin(getAircraftType('A20N'), 186), status: 'active', deliveryAt: state.time, locationId: 'LOWW',
    lease: { lessor: 'AerCap', monthlyRent: { amount: 380_000, currency: 'USD' }, deposit: { amount: 760_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 3 * 365 * DAY },
  };
  return { state, airline: state.airlines[id]! };
}

describe('the first months of a new airline', () => {
  it('ends a week on Monday, whatever day it starts from', () => {
    const monday = simTime(2026, 3, 2);
    expect(nextMonday(simTime(2026, 3, 1))).toBe(monday);
    expect(nextMonday(monday - 3 * DAY + 90)).toBe(monday);
    expect(nextMonday(monday)).toBe(monday + 7 * DAY);
  });

  it('switches between weekly turns and continuous time, but never back from the real clock', () => {
    const { state, airline } = start();
    const to = (timeMode: 'realtime' | 'weekly') => applyCommand(state, world, { type: 'SetTimeMode', airlineId: airline.id, payload: { timeMode } } as never).ok;
    expect(to('realtime')).toBe(true);
    expect(state.options.timeMode).toBe('realtime');
    expect(to('weekly')).toBe(true);
    expect(state.options.timeMode).toBe('weekly');
    state.options.timeMode = 'realclock';
    to('weekly');
    expect(state.options.timeMode).toBe('realclock');
  });

  it('offers no sanctioned Russian and no Chinese aircraft to airlines elsewhere', () => {
    expect(marketBlocked('AJ27', 2026, 'LPPR')).toBe(true);
    expect(marketBlocked('AJ27', 2026, 'ZBAA')).toBe(false);
    expect(marketBlocked('AJ27', 2026, 'ZMCK')).toBe(true); // Mongolia
    expect(marketBlocked('SU95', 2026, 'LPPR')).toBe(true);
    expect(marketBlocked('SU95', 2015, 'LPPR')).toBe(false);
    expect(marketBlocked('SU95', 2026, 'UUEE')).toBe(false);
    expect(marketBlocked('A20N', 2026, 'LPPR')).toBe(false);
    // On the market itself, month after month, for leases and for sale.
    const { state } = start();
    const seen = new Set<string>();
    for (let m = 0; m < 24; m++) {
      state.time += 30 * DAY;
      refreshMarket(state);
      for (const o of [...state.market.offers, ...state.market.sales!]) seen.add(o.typeId);
    }
    expect(seen.size).toBeGreaterThan(20);
    expect([...seen].filter((id) => marketBlocked(id, 2026, 'LOWW'))).toEqual([]);
  });

  it('says it is time to grow once the aircraft is busy and earns money for eight weeks', () => {
    const { state, airline } = start();
    for (const [destinationId, frequency] of [['LEPA', 14], ['LIRF', 7]] as const)
      expect(applyCommand(state, world, { type: 'OpenRoute', airlineId: airline.id, payload: { destinationId, aircraftId: 'T1', frequency, fareFactor: 1 } })).toMatchObject({ ok: true });
    const f = state.finance[airline.id]!;
    expect(hasFlown(state, airline.id)).toBe(false);
    const routeId = Object.keys(state.routes)[0]!;
    const week = (revenue: number) => {
      const w = structuredClone(f.week);
      w.lines.revenue = revenue;
      w.lines.fuel = 500_000;
      w.routes = { [routeId]: { seats: 1000, pax: 800 } as never };
      return w;
    };
    f.history = Array.from({ length: 7 }, () => week(900_000));
    expect(weeksFlown(state, airline.id)).toBe(7);
    expect(readyToGrow(state, airline)).toBe(false);
    f.history.push(week(900_000));
    expect(readyToGrow(state, airline)).toBe(true);
    expect(actionItems(state, world, airline).some((i) => i.key === 'grow')).toBe(true);
    // Not while it loses money, and not with another aircraft on its way.
    f.history = f.history.map(() => week(400_000));
    expect(readyToGrow(state, airline)).toBe(false);
    f.history = f.history.map(() => week(900_000));
    state.aircraft.T2 = { ...structuredClone(state.aircraft.T1!), id: 'T2', status: 'delivering', deliveryAt: state.time + 20 * DAY };
    expect(readyToGrow(state, airline)).toBe(false);
  });

  it('calls an aircraft with planned routes waiting for crews, not idle', () => {
    const { state, airline } = start();
    expect(fleetSummary(state, airline)).toMatchObject({ idle: 1, waiting: 0 });
    state.aircraft.T1!.plan = { reason: 'startup', destinations: ['LEPA'] } as never;
    expect(fleetSummary(state, airline)).toMatchObject({ idle: 0, waiting: 1 });
  });
});
