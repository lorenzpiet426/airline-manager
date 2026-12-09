// Phase 11.4: charter flying for tour operators (series, seat blocks, ad-hoc) and ACMI wet leases.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import { getAircraftType } from '../data/aircraft';
import { CHARTER } from '../data/charter';
import type { Airport, Country } from '../data/types';
import { advance } from './advance';
import { economyCabin } from './cabins';
import { acmiRefUsd, ensureCharter, operatingDays, seriesRefUsd, trustOf } from './charter';
import { applyCommand } from './commands';
import { createGame } from './game';
import { buildRealAirlines } from './realAirlines';
import type { CharterTender, GameState } from './state';
import { simTime, weekdayOf } from './time';
import { dayBit, DAYS_ALL } from './timetable';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const DAY = 1440;
const B738 = getAircraftType('B738');
const ap = (id: string) => world.airportById.get(id)!;

function startup(time = simTime(2027, 3, 1)) {
  const state = createGame({ seed: 4, startYear: 2026, startTime: time, timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
  const founded = applyCommand(state, world, {
    type: 'FoundAirline',
    payload: { name: 'Alpine Sun', iata: 'A7', icao: 'ASU', primary: '#0055a4', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 75_000_000, controller: 'human' },
  });
  const airlineId = (founded as { id: string }).id;
  // Crews aren't the subject here: the test airline flies without the crew model.
  delete state.airlines[airlineId]!.crew;
  for (const id of ['T1', 'T2']) {
    state.aircraft[id] = {
      id, typeId: 'B738', airlineId, registration: `OE-I${id}`, builtYear: 2015, seats: 189, cabin: economyCabin(B738, 189), status: 'active', deliveryAt: state.time, locationId: 'LOWW',
      lease: { lessor: 'AerCap', monthlyRent: { amount: 300_000, currency: 'USD' }, deposit: { amount: 600_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 1e7 },
    };
  }
  return { state, airlineId };
}

/** A tender made by hand (the generated ones are random). */
function tender(state: GameState, airlineId: string, t: Partial<CharterTender> & Pick<CharterTender, 'kind'>): CharterTender {
  const ch = ensureCharter(state);
  const full: CharterTender = {
    id: `CTX${Object.keys(ch.tenders).length}`, client: 'tui-at', airlineId, originId: 'LOWW', destinationId: 'LTAI', days: dayBit(5),
    from: saturday(state, 20), until: saturday(state, 20) + 8 * 7 * DAY, seats: 180, refUsd: 60_000, closesAt: state.time + 3 * DAY, ...t,
  };
  ch.tenders[full.id] = full;
  return full;
}
/** A bid in US dollars (the command takes the airline's book currency). */
const bid = (state: GameState, airlineId: string, tenderId: string, priceUsd: number, aircraftId?: string, dep?: number) =>
  applyCommand(state, world, { type: 'BidCharter', airlineId, payload: { tenderId, price: (priceUsd * state.fx[state.airlines[airlineId]!.currency]!) / state.fx.USD!, ...(aircraftId ? { aircraftId } : {}), ...(dep !== undefined ? { dep } : {}) } });
/** The first Saturday at least `days` days ahead. */
const saturday = (state: GameState, days: number) => {
  let t = Math.floor(state.time / DAY) * DAY + days * DAY;
  while (weekdayOf(t) !== 5) t += DAY;
  return t;
};

describe('charter (11.4)', () => {
  it('prices: a 737 round trip Vienna–Antalya and an A320-size ACMI hour cost what the market pays', () => {
    const { state, airlineId } = startup();
    const airline = state.airlines[airlineId]!;
    // Real 2024–26 prices: a 737/A320 to Antalya about US$ 40–70 k per round trip, ACMI about US$ 2,500–4,500 per block hour.
    const trip = seriesRefUsd(state, world, airline, ap('LOWW'), ap('LTAI'), 186, state.time);
    expect(trip).toBeGreaterThan(35_000);
    expect(trip).toBeLessThan(75_000);
    const acmi = acmiRefUsd(state, world, airline, false, ap('EDDF'), state.time);
    expect(acmi).toBeGreaterThan(2_300);
    expect(acmi).toBeLessThan(4_800);
    const wide = acmiRefUsd(state, world, airline, true, ap('EDDF'), state.time);
    expect(wide).toBeGreaterThan(1.6 * acmi);
  });

  it('tour operators tender next season, groups and airlines ask for single trips and aircraft', () => {
    const { state } = startup(simTime(2026, 12, 1));
    advance(state, world, state.time + 10 * DAY);
    const all = [...Object.values(state.charter!.tenders), ...state.charter!.results];
    const series = Object.values(state.charter!.tenders).filter((t) => t.kind === 'series');
    expect(series.length).toBeGreaterThan(2);
    for (const t of series) {
      // Summer 2027 at Vienna: holiday airports, a real Austrian tour operator, weekly flights in the season.
      expect(t.from).toBeGreaterThanOrEqual(simTime(2027, 3, 28));
      expect(t.until).toBeLessThanOrEqual(simTime(2027, 10, 31));
      expect(['tui-at', 'ruefa', 'gruber', 'dertour-at']).toContain(t.client);
      expect(t.refUsd).toBeGreaterThan(10_000);
      expect(t.depWindow).toBeDefined();
    }
    // Single trips and aircraft requests come at short notice and close within days: look every two days.
    const seen = new Set(all.map((t) => t.kind));
    for (let d = 0; d < 50 && !seen.has('adhoc'); d += 2) {
      advance(state, world, state.time + 2 * DAY);
      for (const t of Object.values(state.charter!.tenders)) seen.add(t.kind);
    }
    expect(seen.has('adhoc')).toBe(true);
  }, slow(60_000));

  it('a won series flies for the season: revenue without ticket sales, crews and maintenance like other flights', () => {
    const { state, airlineId } = startup();
    const t = tender(state, airlineId, { kind: 'series', depWindow: [360, 720] });
    expect(bid(state, airlineId, t.id, 50_000, 'T1', 1500)).toMatchObject({ ok: false, error: 'timeInvalid' });
    expect(bid(state, airlineId, t.id, 50_000, 'T1', 1200)).toMatchObject({ ok: false, error: 'outsideWindow' });
    expect(bid(state, airlineId, t.id, 50_000, 'T1', 480).ok).toBe(true);
    advance(state, world, state.time + 4 * DAY);
    const contract = Object.values(state.charter!.contracts)[0]!;
    expect(contract).toMatchObject({ kind: 'series', status: 'upcoming', aircraftId: 'T1' });
    // The aircraft keeps Saturday morning free for it: a scheduled flight at that time is refused.
    const clash = applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: 'LGAV', aircraftId: '', frequency: 0, fareFactor: 1, flights: [{ aircraftId: 'T1', dep: 9 * 60, days: DAYS_ALL, groundMin: 45 }] } });
    expect(clash).toMatchObject({ ok: false, error: 'overlap' });
    // The season: 8 Saturdays.
    advance(state, world, t.until + 2 * DAY);
    expect(contract.status).toBe('ended');
    expect(contract.flown).toBe(operatingDays(t.from, t.until, t.days));
    expect(contract.cancelled).toBe(0);
    expect(Object.values(state.routes).some((r) => r.charter)).toBe(false);
    const months = [...state.finance[airlineId]!.months, state.finance[airlineId]!.month];
    const charter = months.reduce((s, m) => s + (m.lines.charter ?? 0), 0);
    const k = state.fx[state.airlines[airlineId]!.currency]! / state.fx.USD!;
    expect(charter).toBeGreaterThan(0.95 * contract.flown * 50_000 * k);
    expect(charter).toBeLessThan(1.05 * contract.flown * 50_000 * k);
    // The passengers were the tour operator's (≈ 92 % of the seats), counted on the route.
    const stats = months.flatMap((m) => Object.values(m.routes));
    const pax = stats.reduce((s, r) => s + r.pax, 0);
    expect(pax / stats.reduce((s, r) => s + r.seats, 0)).toBeCloseTo(CHARTER.loadFactor, 2);
    expect(trustOf(state, airlineId, 'tui-at')).toBeGreaterThan(CHARTER.trustStart);
  }, slow(60_000));

  it('the cheapest offer after trust wins; a flight the airline cannot fly costs a sub-charter and trust', () => {
    const { state, airlineId } = startup();
    const t = tender(state, airlineId, { kind: 'series', depWindow: [360, 720] });
    expect(bid(state, airlineId, t.id, 90_000, 'T1', 480).ok).toBe(true);
    advance(state, world, state.time + 4 * DAY);
    expect(state.charter!.results.at(-1)).toMatchObject({ won: false });
    expect(state.charter!.results.at(-1)!.winnerPriceUsd).toBeLessThan(90_000);

    const t2 = tender(state, airlineId, { kind: 'series', depWindow: [360, 720] });
    expect(bid(state, airlineId, t2.id, 45_000, 'T2', 480).ok).toBe(true);
    advance(state, world, t2.from - DAY);
    // The aircraft goes into the hangar over the first two Saturdays (and so does the other one, which could cover).
    state.aircraft.T2!.refitUntil = t2.from + 8 * DAY;
    state.aircraft.T1!.refitUntil = t2.from + 8 * DAY;
    state.airlines[airlineId]!.occ = { wetLease: 'off' };
    const cash = state.airlines[airlineId]!.cash.amount;
    advance(state, world, t2.from + 10 * DAY);
    const contract = Object.values(state.charter!.contracts).find((c) => c.aircraftId === 'T2')!;
    expect(contract.cancelled).toBe(2);
    expect(contract.penalties).toBeGreaterThan(2 * 45_000 * CHARTER.subCharter * 0.8);
    expect(state.airlines[airlineId]!.cash.amount).toBeLessThan(cash);
    expect(trustOf(state, airlineId, 'tui-at')).toBeLessThan(CHARTER.trustStart);
    expect(state.messages.some((m) => m.kind === 'charterCancelled')).toBe(true);
  }, slow(60_000));

  it('a seat block on a scheduled route: seats out of sale, paid in full by the tour operator', () => {
    const { state, airlineId } = startup();
    const opened = applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: 'LEPA', aircraftId: '', frequency: 0, fareFactor: 1, flights: [{ aircraftId: 'T1', dep: 7 * 60, days: DAYS_ALL, groundMin: 50 }] } });
    expect(opened.ok).toBe(true);
    const routeId = (opened as { id: string }).id;
    const from = state.time + 10 * DAY;
    const t = tender(state, airlineId, { kind: 'block', destinationId: 'LEPA', routeId, seats: 40, refUsd: 200, days: dayBit(weekdayOf(from)), from, until: from + 28 * DAY });
    expect(bid(state, airlineId, t.id, 120, undefined).ok).toBe(true);
    advance(state, world, state.time + 4 * DAY);
    const contract = Object.values(state.charter!.contracts)[0]!;
    expect(contract.kind).toBe('block');
    const recs = Object.values(state.bookings ?? {}).filter((r) => r.blockContract === contract.id);
    expect(recs.length).toBeGreaterThan(0);
    for (const r of recs) expect(r.block).toBe(40);
    advance(state, world, t.until + 3 * DAY);
    expect(contract.status).toBe('ended');
    expect(contract.flown).toBe(4);
    const k = state.fx[state.airlines[airlineId]!.currency]! / state.fx.USD!;
    expect(contract.revenue / (4 * 40 * 120 * k)).toBeCloseTo(1, 1);
  }, slow(60_000));

  it('ACMI: the aircraft flies for another airline, paid per guaranteed hour; it can\'t be scheduled meanwhile', () => {
    const { state, airlineId } = startup();
    const from = state.time + 10 * DAY;
    const t = tender(state, airlineId, { kind: 'acmi', client: 'DLH', originId: 'EDDF', destinationId: undefined, days: DAYS_ALL, from, until: from + 30 * DAY, seats: 150, hoursPerMonth: 300, wide: true, refUsd: 3_500 });
    expect(bid(state, airlineId, t.id, 3_000, 'T2')).toMatchObject({ ok: false, error: 'aircraftWrongSize' });
    t.wide = false;
    expect(bid(state, airlineId, t.id, 3_000, 'T2').ok).toBe(true);
    advance(state, world, state.time + 4 * DAY);
    const contract = Object.values(state.charter!.contracts)[0]!;
    expect(contract.kind).toBe('acmi');
    const sched = applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: 'LGAV', aircraftId: '', frequency: 0, fareFactor: 1, flights: [{ aircraftId: 'T2', dep: 9 * 60, days: dayBit(0), groundMin: 45 }] } });
    expect(sched).toMatchObject({ ok: false, error: 'aircraftOnAcmi' });
    const fh = state.aircraft.T2!.maint?.fh ?? 0;
    advance(state, world, t.until + DAY);
    expect(contract.status).toBe('ended');
    expect(contract.flown).toBe(30);
    const k = state.fx[state.airlines[airlineId]!.currency]! / state.fx.USD!;
    // (the euro moves a little during the month)
    expect(contract.revenue / (((30 * 300 * 12) / 365) * 3_000 * k)).toBeCloseTo(1, 1);
    // The hours flown for the other airline count towards the checks.
    expect((state.aircraft.T2!.maint?.fh ?? 0) - fh).toBeGreaterThan(250);
  }, slow(60_000));

  it('breaking a contract costs part of what is left and most of the trust', () => {
    const { state, airlineId } = startup();
    const t = tender(state, airlineId, { kind: 'series', depWindow: [360, 720] });
    bid(state, airlineId, t.id, 50_000, 'T1', 480);
    advance(state, world, state.time + 4 * DAY);
    const contract = Object.values(state.charter!.contracts)[0]!;
    const cash = state.airlines[airlineId]!.cash.amount;
    expect(applyCommand(state, world, { type: 'BreakCharter', airlineId, payload: { contractId: contract.id } }).ok).toBe(true);
    const k = state.fx[state.airlines[airlineId]!.currency]! / state.fx.USD!;
    expect(cash - state.airlines[airlineId]!.cash.amount).toBeCloseTo(8 * 50_000 * CHARTER.breakFee * k, -2);
    expect(contract.status).toBe('broken');
    expect(trustOf(state, airlineId, 'tui-at')).toBeCloseTo(CHARTER.trustStart - CHARTER.trustBreak, 5);
    // The aircraft is free again.
    const sched = applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: 'LGAV', aircraftId: '', frequency: 0, fareFactor: 1, flights: [{ aircraftId: 'T1', dep: 9 * 60, days: DAYS_ALL, groundMin: 45 }] } });
    expect(sched.ok).toBe(true);
  });
});
