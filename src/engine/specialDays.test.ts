// Holidays, events and flights on single dates (2026-12-23).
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
import { createGame } from './game';
import { applyDates, findExtra, suggestDates } from './dateFlights';
import { addCandidate, ensureMgmt } from './managers';
import { dayFactor, daySplit, isoDay, specialPeriods } from './specialDays';
import { dayPatterns } from './takeover';
import { easter, HOLIDAYS } from '../data/specialDays';
import { buildRealAirlines } from './realAirlines';
import { extrasOf, pairDepartureUtc, pairsOfRoute, plannedFlights } from './schedule';
import { simTime } from './time';
import { DAYS_ALL, hasDay } from './timetable';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const A320 = getAircraftType('A20N');
const DAY = 24 * 60;

function airline(start = simTime(2026, 11, 2)) {
  const state = createGame({ seed: 5, startYear: 2026, startTime: start, timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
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
  const open = (dest: string, aircraftId: string, dep: number) => {
    const r = applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: dest, aircraftId: '', frequency: 0, fareFactor: 1, flights: [{ aircraftId, dep, days: DAYS_ALL, groundMin: 45 }] } });
    expect(r.ok).toBe(true);
    return state.routes[(r as { id: string }).id]!;
  };
  const malaga = open('LEMG', 'T1', 7 * 60);
  const athens = open('LGAV', 'T1', 15 * 60);
  return { state, airlineId, a: () => state.airlines[airlineId]!, malaga, athens };
}

describe('special days', () => {
  it('knows the dates', () => {
    expect([2024, 2025, 2026, 2027].map(easter)).toEqual(['2024-03-31', '2025-04-20', '2026-04-05', '2027-03-28']);
    const main = (id: string, y: number) => HOLIDAYS.find((h) => h.id === id)!.dates(y)[0];
    expect(main('thanksgiving', 2026)).toBe('2026-11-26');
    expect(main('lunarNewYear', 2027)).toBe('2027-02-07');
    expect(main('ascension', 2026)).toBe('2026-05-14');
  });

  it('moves travellers between days, not between months', () => {
    const days = Array.from({ length: 31 }, (_, d) => dayFactor(world, 'LOWW', 'LEMG', simTime(2026, 12, d + 1)));
    expect(days.reduce((n, f) => n + f.leisure, 0) / 31).toBeCloseTo(1, 5);
    expect(days.reduce((n, f) => n + f.business, 0) / 31).toBeCloseTo(1, 5);
    expect(days[24]!.leisure).toBeLessThan(0.6);
    expect(days[21]!.leisure).toBeGreaterThan(1.2);
    // Events come on top, only where they are.
    expect(dayFactor(world, 'LOWW', 'EDDV', simTime(2026, 4, 20)).business).toBeGreaterThan(1.5);
    expect(dayFactor(world, 'LOWW', 'LEMG', simTime(2026, 4, 22)).business).toBeLessThan(1.3);
  });

  it('gives business routes weekdays and holiday routes the weekend', () => {
    const none = [0, 0, 0, 0, 0, 0, 0];
    expect(dayPatterns(5, 0.3, none)[0]).toBe(0b0011111);
    expect(hasDay(dayPatterns(6, 0.3, none)[0]!, 5)).toBe(false);
    const sun = dayPatterns(3, 0.03, none)[0]!;
    expect(hasDay(sun, 5) || hasDay(sun, 6)).toBe(true);
    // Many Monday flights already: other days first.
    expect(hasDay(dayPatterns(1, 0.12, [40, 5, 5, 5, 5, 5, 5])[0]!, 0)).toBe(false);
  });

  it('an extra flight and a resting one happen on their date only', { timeout: slow(60_000) }, () => {
    const { state, airlineId, malaga } = airline();
    const pair = pairsOfRoute(state, malaga.id)[0]!;
    const date = simTime(2026, 11, 14);
    const extra = findExtra(state, world, state.airlines[airlineId]!, malaga, date)!;
    expect(extra.date).toBe(date);
    // On an aircraft that already flies then: refused, and nothing changes.
    const send = (payload: object) => applyCommand(state, world, { type: 'SetDates', airlineId, payload });
    expect(send({ rest: [{ pairId: pair.id, date: date + DAY }], extras: [{ ...extra, aircraftId: 'T1', dep: 7 * 60 }] })).toMatchObject({ ok: false, error: 'overlap' });
    expect(pair.off).toBeUndefined();
    expect(send({ extras: [extra], rest: [{ pairId: pair.id, date: date + DAY }] }).ok).toBe(true);
    expect(pairDepartureUtc(world, malaga, pair, date + DAY)).toBeNull();
    expect(plannedFlights(state, world, malaga, date + 600, false)).toHaveLength(4);
    expect(daySplit(state, malaga, date)).toBeLessThan(1);
    // The aircraft can't be given to something else that day.
    expect(send({ extras: [extra] })).toMatchObject({ ok: false, error: 'overlap' });
    advance(state, world, date + 2 * DAY);
    const flown = state.ops!.history!.filter((f) => f.routeId === malaga.id);
    const on = (d: number) => flown.filter((f) => isoDay(f.dep) === isoDay(d));
    expect(on(date)).toHaveLength(4);
    expect(on(date).filter((f) => f.flightNumber > 9000 && (f.econ?.pax ?? 0) > 0).length).toBeGreaterThan(0);
    expect(on(date + DAY)).toHaveLength(0);
    advance(state, world, date + 8 * DAY);
    expect(extrasOf(state, malaga.id)).toHaveLength(0);
    expect(pair.off).toBeUndefined();
  });

  it('suggests and proposes a plan for Christmas', { timeout: slow(120_000) }, () => {
    const { state, airlineId, malaga } = airline();
    advance(state, world, simTime(2026, 11, 13));
    const a = state.airlines[airlineId]!;
    const period = specialPeriods(state, world, airlineId, 75).find((p) => p.id === 'christmas')!;
    expect(period.routes).toContain(malaga.id);
    const before = JSON.stringify([state.flights, state.extraFlights]);
    const ideas = suggestDates(state, world, a, period);
    expect(JSON.stringify([state.flights, state.extraFlights])).toBe(before);
    for (const i of ideas) expect(i.gain).toBeGreaterThan(0);
    // Whatever is suggested can be planned.
    if (ideas.length) expect(applyDates(structuredClone(state), world, airlineId, { extras: ideas.flatMap((i) => (i.extra ? [i.extra] : [])), rest: ideas.flatMap((i) => (i.rest ? [{ pairId: i.rest.pairId, date: i.rest.date }] : [])) })).toBeNull();
    ensureMgmt(state, world);
    const head = addCandidate(state, world, a, 'network');
    head.skill = 5;
    a.mgmt!.heads.network = head;
    advance(state, world, simTime(2026, 11, 17));
    expect(Object.keys(a.mgmt!.reviewed).some((k) => k.startsWith('special|christmas'))).toBe(true);
  });
});
