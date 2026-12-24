// The yearly forecast, the market's and the board's reaction on the day of a report, and rivals' figures (2026-12-24).
import { beforeAll, describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import { getAircraftType } from '../data/aircraft';
import { MARKET, OUTLOOK_POINTS, QUARTERS, TRUST } from '../data/outlook';
import type { Airport, Country } from '../data/types';
import { advance } from './advance';
import { restate } from './books';
import { economyCabin } from './cabins';
import { applyCommand } from './commands';
import { createGame } from './game';
import { estimateYear, openOutlook, outlookTrust, reportDay } from './outlook';
import { buildRealAirlines } from './realAirlines';
import { nextReportAt, REPORT_DAYS } from './reportDates';
import { inBlackout } from './shares';
import type { GameState, QuarterReport } from './state';
import { simTime, toDate } from './time';
import { DAYS_ALL } from './timetable';
import { slow } from '../testing/slow';
import { buildEngineWorld } from './world';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const DAY = 24 * 60;
let saved: GameState;
let id: string;

/** A listed startup at Vienna flying to Málaga and Rome since January, played to 30 April (the first quarter's report
 * comes in mid-May). */
beforeAll(() => {
  const state = createGame({ seed: 7, startYear: 2026, startTime: simTime(2025, 12, 30), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
  id = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Word Air', iata: 'W7', icao: 'WRD', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } }) as { id: string }).id;
  const t = getAircraftType('A20N');
  state.aircraft.T1 = {
    id: 'T1', typeId: 'A20N', airlineId: id, registration: 'OE-LW1', builtYear: 2020, seats: 180, cabin: economyCabin(t, 180), status: 'active', deliveryAt: state.time, locationId: 'LOWW',
    lease: { lessor: 'AerCap', monthlyRent: { amount: 380_000, currency: 'USD' }, deposit: { amount: 760_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 5 * 365 * DAY },
  };
  delete state.airlines[id]!.crew;
  for (const [destinationId, dep] of [['LEMG', 7 * 60], ['LIRF', 16 * 60]] as const) {
    expect(applyCommand(state, world, { type: 'OpenRoute', airlineId: id, payload: { destinationId, aircraftId: '', frequency: 0, fareFactor: 1, flights: [{ aircraftId: 'T1', dep, days: DAYS_ALL, groundMin: 45 }] } }).ok).toBe(true);
  }
  advance(state, world, state.time + DAY);
  const e = state.airlines[id]!.equity!;
  e.listed = true;
  e.holders.push({ kind: 'public', name: 'public', shares: 5_000_000 });
  e.shares += 5_000_000;
  advance(state, world, simTime(2026, 4, 30));
  saved = state;
}, slow(120_000));

const game = () => {
  const state = structuredClone(saved);
  return { state, a: state.airlines[id]! };
};
const toReport = (state: GameState) => advance(state, world, nextReportAt(state, state.airlines[id]!) + DAY);

describe('the forecast of the year', () => {
  it('comes with a report; the CEO decides how bold it is, and the price follows', () => {
    const { state, a } = game();
    expect(a.outlooks).toBeUndefined();
    expect(nextReportAt(state, a)).toBe(simTime(2026, 4, 1) + REPORT_DAYS.outside * DAY);
    // The 30 days before a report are closed for insiders.
    expect(inBlackout(state, a)).toBe(true);
    toReport(state);
    expect(inBlackout(state, a)).toBe(false);
    const o = openOutlook(a)!;
    expect(o).toMatchObject({ year: 2026, stance: 'agreed' });
    expect(o.publishedAt).toBeUndefined();
    expect(o.low).toBeLessThan(o.high);
    expect(Math.abs(a.reports![0]!.price!.move)).toBeLessThanOrEqual(MARKET.max);
    // The board met on the same day, on the figures of the quarter.
    expect(a.board!.reviews).toHaveLength(1);

    const outcome = (stance: 'cautious' | 'ambitious') => {
      const s = structuredClone(state);
      const x = s.airlines[id]!;
      const before = { price: x.equity!.price, confidence: x.board!.confidence };
      expect(applyCommand(s, world, { type: 'PublishOutlook', airlineId: id, payload: { stance } }).ok).toBe(true);
      expect(openOutlook(x)).toBeUndefined();
      return { price: x.equity!.price - before.price, confidence: x.board!.confidence - before.confidence, low: x.outlooks![0]!.low };
    };
    const [bold, careful] = [outcome('ambitious'), outcome('cautious')];
    expect(bold.low).toBeGreaterThan(careful.low);
    expect(bold.price).toBeGreaterThan(careful.price);
    expect(bold.confidence).toBe(OUTLOOK_POINTS.ambitious);
    expect(careful.confidence).toBe(OUTLOOK_POINTS.cautious);
    // Without a word from the CEO finance's figures count after two weeks.
    advance(state, world, state.time + 16 * DAY);
    expect(a.outlooks![0]).toMatchObject({ stance: 'agreed', low: o.low });
    expect(a.outlooks![0]!.publishedAt).toBeDefined();
    expect(applyCommand(state, world, { type: 'PublishOutlook', airlineId: id, payload: { stance: 'agreed' } })).toMatchObject({ ok: false, error: 'noOutlook' });
  }, slow(60_000));

  it('a forecast out of reach: warn early, or keep it and lose more', () => {
    const { state, a } = game();
    toReport(state);
    applyCommand(state, world, { type: 'PublishOutlook', airlineId: id, payload: { stance: 'agreed' } });
    const o = a.outlooks![0]!;
    const rev = o.revenue;
    Object.assign(o, { low: o.high + 0.2 * rev, high: o.high + 0.24 * rev });
    toReport(state);
    expect(o.change!.high).toBeLessThan(o.low);
    const settleWith = (follow: boolean) => {
      const s = structuredClone(state);
      const x = s.airlines[id]!;
      const price = x.equity!.price;
      expect(applyCommand(s, world, { type: 'ChangeOutlook', airlineId: id, payload: { follow } }).ok).toBe(true);
      const now = { trust: outlookTrust(x), price: x.equity!.price - price };
      // The year ends exactly as the accounts say: judged with the annual report.
      const months = s.finance[id]!.months;
      for (let i = toDate(months.at(-1)!.start).getUTCMonth() + 1; i < 12; i++) months.push({ ...structuredClone(months.at(-1)!), start: simTime(2026, i + 1, 1) });
      const result = estimateYear(s, x, 2026)!;
      expect(result.months).toBe(12);
      const kept = x.outlooks![0]!;
      if (follow) Object.assign(kept, { low: result.result - 1, high: result.result + 1 });
      s.time = simTime(2027, 3, 1);
      const report: QuarterReport = { ...x.reports![0]!, year: 2026, quarter: 4 };
      reportDay(s, world, x, report);
      return { now, verdict: kept.settled!.verdict, trust: outlookTrust(x), events: x.board!.events.map((e) => e.kind), next: x.outlooks!.at(-1)!.year };
    };
    const [warned, kept] = [settleWith(true), settleWith(false)];
    expect(warned.now.price).toBeLessThan(0);
    expect(warned.now.trust).toBe(TRUST.start + TRUST.lowered);
    expect(kept.now).toEqual({ trust: TRUST.start, price: 0 });
    expect(warned.verdict).toBe('met');
    expect(kept.verdict).toBe('missed');
    expect(kept.trust).toBe(TRUST.start + TRUST.missedKept);
    expect(kept.trust).toBeLessThan(warned.trust);
    expect(warned.events).toEqual(expect.arrayContaining(['forecastLowered', 'forecastMet']));
    expect(kept.events).toContain('forecastMissed');
    expect(warned.next).toBe(2027);
  }, slow(120_000));

  it("compares with listed rivals on the player's routes, in their season", () => {
    const { state, a } = game();
    toReport(state);
    const r = a.reports![0]!.rivals!;
    expect(r).toHaveLength(5);
    // Vienna–Málaga and Vienna–Rome: Ryanair, Wizz or Vueling's group fly them; those come first.
    expect(r[0]!.shared).toBeGreaterThan(0);
    expect(r.map((x) => x.shared)).toEqual([...r.map((x) => x.shared)].sort((x, y) => y - x));
    // Lufthansa's first quarter: about a fifth of the year's revenue and a loss.
    const lh = r.find((x) => x.id === 'LHA');
    if (lh) expect(lh.margin).toBeLessThan(0);
    for (const s of Object.values(QUARTERS)) {
      expect(s.share.reduce<number>((n, x) => n + x, 0)).toBeCloseTo(1, 5);
      // Weighted with the revenue the quarters give about the year's margin.
      expect(Math.abs(s.share.reduce<number>((n, x, i) => n + x * s.margin[i]!, 0))).toBeLessThan(0.006);
    }
  }, slow(60_000));

  it('is converted with everything else when the currency changes', () => {
    const { state, a } = game();
    toReport(state);
    const [o, price, own, rival] = [structuredClone(a.outlooks![0]!), a.equity!.price, a.equity!.playerCash, a.reports![0]!.rivals![0]!.revenue];
    restate(state, id, 'EUR', 0.1);
    expect(a.outlooks![0]!.low).toBeCloseTo(o.low * 0.1, 3);
    expect(a.equity!.price).toBeCloseTo(price * 0.1, 6);
    expect(a.equity!.playerCash).toBeCloseTo(own * 0.1, 3);
    expect(a.reports![0]!.rivals![0]!.revenue).toBeCloseTo(rival * 0.1, 3);
  }, slow(60_000));
});
