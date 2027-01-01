// The airline's own holiday company (2026-12-31).
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import { HOLIDAYS, holidayKind } from '../data/holidays';
import type { Airport, Country } from '../data/types';
import { applyCommand } from './commands';
import { createGame } from './game';
import { bedSeasons, bedsOutlook, bestBeds, closeCost, customersOf, holidayOutlook, holidayPlaces, holidaysDailyStep, holidayWorth, noteFlown, packageShare, withPackages } from './holidays';
import { holidayReview } from './holidayReview';
import type { GameState } from './state';
import { MINUTES_PER_DAY, simTime } from './time';
import { buildEngineWorld } from './world';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);

function game() {
  const state = createGame({ seed: 5, startYear: 2026, timeMode: 'turns', realism: 'realistic' } as never, world);
  const id = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Test', iata: 'TT', icao: 'TTT', primary: '#cc0000', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200e6, controller: 'human', model: 'lowcost' } } as never) as { id: string }).id;
  state.aircraft.A1 = { id: 'A1', airlineId: id, status: 'active', builtYear: 2024, typeId: 'A320', registration: 'A1', cabin: [{ cls: 'Y', product: 'economy', pitch: 30, seats: 180 }], seats: 180 } as never;
  const route = (rid: string, to: string, km: number, dep: number) => {
    state.routes[rid] = { id: rid, airlineId: id, originId: 'LOWW', destinationId: to, distanceKm: km, fareFactor: 1, openedAt: state.time, status: 'open' } as never;
    state.flights[`P${rid}`] = { id: `P${rid}`, airlineId: id, routeId: rid, aircraftId: 'A1', days: 127, dep, groundMin: 60 } as never;
  };
  route('R1', 'EDDF', 620, 360);
  route('R2', 'LEPA', 1360, 800);
  const airline = state.airlines[id]!;
  return { state, id, airline, found: () => applyCommand(state, world, { type: 'FoundHolidays', airlineId: id, payload: { name: 'Sun Trips' } }) };
}
const days = (state: GameState, n: number) => {
  for (let i = 0; i < n; i++) {
    state.time += MINUTES_PER_DAY;
    holidaysDailyStep(state, world);
  }
};
const usd = (state: GameState, currency: string) => (state.fx.USD ?? 1) / (state.fx[currency] ?? 1);

describe('own holiday company', () => {
  it('sells where people go on holiday, opens after ten weeks and is little known at first', () => {
    const { state, airline, found } = game();
    expect(holidayKind('LEPA', 1360)).toBe('sun');
    expect(holidayKind('EDDF', 620)).toBeNull();
    expect([...holidayPlaces(state, airline).keys()]).toEqual(['LEPA']);
    const route = state.routes.R2!;
    const before = airline.cash.amount;
    expect(found().ok).toBe(true);
    expect(found()).toMatchObject({ ok: false, error: 'holidaysHave' });
    expect((before - airline.cash.amount) * usd(state, airline.currency)).toBeCloseTo(HOLIDAYS.setupUsd, -4);
    expect(packageShare(state, world, airline, route, state.time, 10)).toBe(0);
    days(state, HOLIDAYS.setupWeeks * 7);
    const april = simTime(2027, 4, 20);
    const early = packageShare(state, world, airline, route, april, 10);
    airline.holidays!.trust = 0.7;
    const known = packageShare(state, world, airline, route, april, 10);
    expect(early).toBeGreaterThan(0);
    expect(known).toBeGreaterThan(early * 2);
    expect(known).toBeLessThan(0.3);
    // Dearer packages: fewer customers; in August rooms on request run short; a frankfurt flight sells none.
    airline.holidays!.price = 1.15;
    expect(packageShare(state, world, airline, route, april, 10)).toBeLessThan(known * 0.65);
    airline.holidays!.price = 1;
    expect(packageShare(state, world, airline, route, simTime(2027, 8, 10), 10)).toBeCloseTo(known * 0.6, 3);
    expect(packageShare(state, world, airline, state.routes.R1!, april, 10)).toBe(0);
    // Of the tickets, the customers' are those who take the package anyway and those who come for it.
    expect(customersOf(100 * withPackages(0.2), 0.2)).toBeCloseTo(100 * 0.2 * (1 + HOLIDAYS.extra), 6);
  });

  it('a customer brings about as much as at easyJet holidays, in the accounts and in the cash', () => {
    const { state, airline, found } = game();
    found();
    days(state, HOLIDAYS.setupWeeks * 7);
    const h = airline.holidays!;
    const lines = state.finance[airline.id]!.month.lines;
    const from = { revenue: lines.revenue, holidays: lines.holidays ?? 0, costs: lines.holidayCosts ?? 0, cash: airline.cash.amount };
    for (let i = 0; i < 60; i++) {
      if (i < 20) noteFlown(airline, 'LEPA', 40);
      days(state, 1);
    }
    const k = usd(state, airline.currency);
    const got = (lines.holidays! - from.holidays) * k;
    const cost = (lines.holidayCosts! - from.costs) * k - (HOLIDAYS.officeUsdYear * 60) / 365;
    expect(got / 800).toBeGreaterThan(500);
    expect(got / 800).toBeLessThan(900);
    expect((got - cost) / 800).toBeGreaterThan(70);
    expect((got - cost) / 800).toBeLessThan(140);
    expect(lines.revenue - from.revenue).toBeCloseTo(lines.holidays! - from.holidays, 0);
    expect(airline.cash.amount - from.cash).toBeCloseTo(lines.holidays! - from.holidays - (lines.holidayCosts! - from.costs), -3);
    expect(h.places.LEPA!.customers).toBe(800);
    expect(holidayWorth(state, airline, state.routes.R2!)).toBeGreaterThan(0);
  });

  it('guaranteed beds are cheaper the earlier they are signed, and paid even when empty', () => {
    const { state, id, airline, found } = game();
    found();
    airline.holidays!.trust = 0.7;
    state.time = simTime(2026, 11, 2);
    const next = bedSeasons(state.time).find((s) => s.start > state.time)!;
    expect(next).toMatchObject({ kind: 'summer', discount: 0.14 });
    expect(bedSeasons(next.start - 60 * MINUTES_PER_DAY).find((s) => s.start === next.start)!.discount).toBe(0.1);
    const p = holidayOutlook(state, world, airline).find((x) => x.airportId === 'LEPA')!;
    expect(p.customers).toBeGreaterThan(300);
    const best = bestBeds(state, world, airline.holidays!, p, next);
    expect(best.beds).toBeGreaterThan(0);
    // Far too many beds lose money.
    expect(bedsOutlook(state, world, airline.holidays!, p, next, best.beds * 6).worthUsd).toBeLessThan(0);
    expect(applyCommand(state, world, { type: 'SignBeds', airlineId: id, payload: { airportId: 'EDDF', season: next.start, beds: 10 } })).toMatchObject({ ok: false, error: 'holidaysPlace' });
    expect(applyCommand(state, world, { type: 'SignBeds', airlineId: id, payload: { airportId: 'LEPA', season: next.start, beds: 50 } }).ok).toBe(true);
    const bed = airline.holidays!.beds[0]!;
    expect(closeCost(state, airline.holidays!)).toBeCloseTo((bed.beds * bed.perNight * ((bed.until - bed.from) / MINUTES_PER_DAY)) * HOLIDAYS.bedsExit, 0);
    state.time = next.start;
    const cash = airline.cash.amount;
    days(state, 10);
    const paid = (cash - airline.cash.amount) * usd(state, airline.currency);
    expect(paid).toBeCloseTo(50 * bed.perNight * 10 + (HOLIDAYS.officeUsdYear * 10) / 365, -3);
    expect(airline.holidays!.weeks.concat(airline.holidays!.week).reduce((n, w) => n + w.empty, 0)).toBeCloseTo(50 * bed.perNight * 10, 0);
    // With beds of its own, August is no longer short of rooms.
    const route = state.routes.R2!;
    expect(packageShare(state, world, airline, route, simTime(2027, 8, 10), 10)).toBeGreaterThan(0.15);
    expect(applyCommand(state, world, { type: 'CloseHolidays', airlineId: id, payload: {} }).ok).toBe(true);
    expect(airline.holidays).toBeUndefined();
  });
});

describe('the head closes a holiday company that never pays (2027-01-01)', () => {
  it('proposes closing it after a year and a half of losses, and closing works', () => {
    const { state, id, airline, found } = game();
    found();
    days(state, HOLIDAYS.setupWeeks * 7);
    airline.mgmt!.heads.charter = { id: 'M1', name: 'Head', dept: 'charter', skill: 5, salaryUsd: 1, experience: 10, specialty: 'operators' } as never;
    const h = airline.holidays!;
    h.trust = 0.7;
    h.off = ['LEPA'];
    state.time = simTime(2028, 1, 15);
    h.weeks = Array.from({ length: 52 }, (_, i) => ({ at: state.time - i, customers: 5, revenue: 2_000, costs: 30_000, empty: 0 }));
    holidayReview(state, world, airline);
    const p = airline.mgmt!.proposals.find((x) => x.kind === 'closeHolidays')!;
    expect(p).toBeTruthy();
    expect(p.forecastUsd).toBeGreaterThan(0);
    expect(applyCommand(state, world, p.command).ok).toBe(true);
    expect(state.airlines[id]!.holidays).toBeUndefined();
  });
});
