// The next season's timetable planned ahead, and changes to flights already on sale (2026-12-23).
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
import { buildRealAirlines } from './realAirlines';
import { specsOf } from './networkPlanning';
import { pairsOfRoute } from './schedule';
import { pairsOnSale, seasonCode, seasonDates, seasonsOpen } from './seasonPlan';
import { slotHolding } from './slots';
import { simTime } from './time';
import { DAYS_ALL } from './timetable';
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

const sold = (state: ReturnType<typeof airline>['state'], routeId: string, from: number, until = Infinity) =>
  Object.values(state.bookings ?? {})
    .filter((b) => b.routeId === routeId && b.dep >= from && b.dep < until)
    .reduce((n, b) => n + Object.values(b.sold).reduce((x, c) => x + Object.values(c ?? {}).reduce((y, z) => y + z, 0), 0), 0);

describe('season planning', () => {
  it('knows the calendar', () => {
    expect(seasonsOpen(simTime(2026, 9, 21))).toEqual([simTime(2026, 10, 25), simTime(2027, 3, 28)]);
    expect(seasonsOpen(simTime(2026, 11, 2))).toEqual([simTime(2027, 3, 28)]);
    const d = seasonDates(simTime(2027, 3, 28));
    expect(d.start).toBe(simTime(2027, 3, 28));
    expect(seasonCode(d.start)).toBe('S27');
    expect(d.kind).toBe('summer');
    expect(d.deadline).toBe(simTime(2026, 10, 9));
    expect(d.tickets).toBe(simTime(2026, 11, 28));
  });

  it('a draft is handed in, answered, sold and flown', { timeout: slow(120_000) }, () => {
    const { state, airlineId, a, malaga, athens } = airline(simTime(2026, 9, 21));
    const send = (flights: ReturnType<typeof specsOf>, routeId = malaga.id) => applyCommand(state, world, { type: 'PlanSeason', airlineId, payload: { routes: [{ routeId, flights }] } });
    // Not on top of the aircraft's other flight; nothing is planned then.
    expect(send(specsOf(state, malaga.id).map((s) => ({ ...s, dep: 15 * 60 }))).ok).toBe(false);
    expect(a().seasonPlans).toBeUndefined();
    const first = specsOf(state, malaga.id)[0]!;
    expect(send([{ ...first, dep: 6 * 60 + 30 }, { aircraftId: 'T2', dep: 14 * 60, days: DAYS_ALL, groundMin: 45 }]).ok).toBe(true);
    expect(pairsOfRoute(state, malaga.id)).toHaveLength(1);
    const plan = () => a().seasonPlans!.at(-1)!;
    const ids = plan().routes[malaga.id]!.map((p) => p.id);
    expect(ids[0]).toBe(first.id);
    advance(state, world, simTime(2026, 10, 10));
    expect(plan().submittedAt).toBeDefined();
    advance(state, world, simTime(2026, 11, 3));
    expect(plan().answeredAt).toBeDefined();
    advance(state, world, simTime(2026, 12, 1));
    expect(plan().publishedAt).toBeDefined();
    expect(pairsOnSale(state, malaga, plan().start - DAY)).toHaveLength(1);
    expect(pairsOnSale(state, malaga, plan().start)).toHaveLength(2);
    advance(state, world, simTime(2027, 3, 20));
    // Tickets for the summer are sold on the summer's flights, and stay valid when the season starts.
    const start = plan().start;
    const summer = Object.values(state.bookings!).filter((b) => b.routeId === malaga.id && b.dep >= start + DAY);
    expect(new Set(summer.map((b) => b.key.split(':')[0]))).toEqual(new Set(ids));
    const before = sold(state, malaga.id, start + 2 * DAY, start + 20 * DAY);
    expect(before).toBeGreaterThan(0);
    advance(state, world, start + 60);
    expect(a().seasonPlans).toBeUndefined();
    expect(pairsOfRoute(state, malaga.id).map((p) => p.id).sort()).toEqual([...ids].sort());
    expect(sold(state, malaga.id, start + 2 * DAY, start + 20 * DAY)).toBeGreaterThanOrEqual(before);
    expect(state.messages.some((m) => m.kind === 'scheduleChanged')).toBe(false);
    expect(pairsOfRoute(state, athens.id)).toHaveLength(1);
  });

  it('late changes move, refund and annoy passengers; announced ones cost far less', { timeout: slow(60_000) }, () => {
    const { state, airlineId, malaga } = airline();
    advance(state, world, simTime(2026, 11, 30));
    const change = (dep: number, effectiveAt?: number) => {
      const s = structuredClone(state);
      const cash = s.airlines[airlineId]!.cash.amount;
      const booked = sold(s, malaga.id, s.time);
      const r = applyCommand(s, world, { type: 'UpdateTimetable', airlineId, payload: { routes: [{ routeId: malaga.id, flights: specsOf(s, malaga.id).map((x) => ({ ...x, aircraftId: 'T2', dep })) }], ...(effectiveAt ? { effectiveAt, label: 'x' } : {}) } });
      expect(r.ok).toBe(true);
      return { cost: cash - s.airlines[airlineId]!.cash.amount, lost: booked - sold(s, malaga.id, s.time), booked, s };
    };
    const small = change(7 * 60 + 10);
    expect(small.cost).toBe(0);
    expect(small.lost).toBeCloseTo(0, 5);
    const hours = change(10 * 60);
    expect(hours.cost).toBeGreaterThan(0);
    expect(hours.lost / hours.booked).toBeGreaterThan(0.25);
    expect(hours.lost / hours.booked).toBeLessThan(0.4);
    // Earlier at two weeks' notice: no compensation, and the next two weeks fly as sold.
    const now = change(5 * 60 + 30);
    const later = change(5 * 60 + 30, state.time + 15 * DAY);
    expect(later.cost).toBeLessThan(now.cost / 2);
    expect(pairsOfRoute(later.s, malaga.id)[0]!.dep).toBe(7 * 60);
    // A route made summer-only gives the winter's tickets back at once, not on the season's first day.
    const seasonal = structuredClone(state);
    const m = seasonal.routes[malaga.id]!;
    expect(sold(seasonal, malaga.id, state.time)).toBeGreaterThan(0);
    expect(applyCommand(seasonal, world, { type: 'UpdateRoute', airlineId, payload: { routeId: malaga.id, aircraftId: '', frequency: 0, fareFactor: m.fareFactor, season: { kind: 'summer' }, flights: specsOf(seasonal, malaga.id) } }).ok).toBe(true);
    expect(sold(seasonal, malaga.id, state.time)).toBe(0);
    // Closing a route: at once or announced.
    const close = (at?: number) => {
      const s = structuredClone(state);
      const cash = s.airlines[airlineId]!.cash.amount;
      expect(applyCommand(s, world, { type: 'CloseRoute', airlineId, payload: { routeId: malaga.id, ...(at ? { at } : {}) } }).ok).toBe(true);
      return { cost: cash - s.airlines[airlineId]!.cash.amount, s };
    };
    const announced = close(state.time + 15 * DAY);
    expect(announced.cost).toBeLessThan(close().cost / 3);
    expect(sold(announced.s, malaga.id, state.time + 16 * DAY)).toBe(0);
    advance(announced.s, world, state.time + 16 * DAY);
    expect(announced.s.routes[malaga.id]).toBeUndefined();
  });

  it('a full airport offers other times', () => {
    const { state, airlineId, a } = airline(simTime(2026, 9, 21));
    state.slots = { EGLL: slotHolding(0), LOWW: slotHolding(20) };
    state.slots.EGLL!.held.fill(1);
    const r = applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: 'EGLL', aircraftId: '', frequency: 0, fareFactor: 1, flights: [{ aircraftId: 'T2', dep: 7 * 60, days: DAYS_ALL, groundMin: 65 }] } }) as { ok: boolean; id: string };
    expect(r.ok).toBe(true);
    // Heathrow is full: a second flight has only the hours the airline holds itself.
    const two = [...specsOf(state, r.id), { aircraftId: 'T2', dep: 7 * 60 + 420, days: DAYS_ALL, groundMin: 65 }];
    state.slots.EGLL!.held.forEach((_, h) => (state.slots!.EGLL!.held[h] = [9, 10, 8].includes(h % 24) ? 1 : [17, 18, 19].includes(h % 24) ? 1 : 0));
    expect(applyCommand(state, world, { type: 'PlanSeason', airlineId, payload: { routes: [{ routeId: r.id, flights: two }] } }).ok).toBe(true);
    advance(state, world, simTime(2026, 11, 3));
    const answers = a().seasonPlans?.[0]?.answers ?? [];
    expect(state.messages.some((m) => m.kind === 'seasonAnswers')).toBe(true);
    expect(answers.length).toBeGreaterThan(0);
  });
});
