// Quarterly and annual reports (2026-12-23): figures against the same quarter last year, the day the report is ready,
// and the heads' comments.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import type { Department } from '../data/managers';
import { getAircraftType } from '../data/aircraft';
import type { Airport, Country } from '../data/types';
import en from '../i18n/en.json';
import { advance } from './advance';
import { restate } from './books';
import { economyCabin } from './cabins';
import { applyCommand } from './commands';
import { createGame } from './game';
import { addCandidate, hireManager } from './managers';
import { parsePeriod, reportView } from './quarterReport';
import { REPORT_DAYS } from './reportDates';
import { pnlCosts, type QuarterNote } from './state';
import { simTime } from './time';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);
const DAY = 24 * 60;

function startup() {
  const state = createGame({ seed: 4, startYear: 2026, startTime: simTime(2025, 12, 29), timeMode: 'weekly', realism: 'realistic', scheduling: 'simple' });
  const airlineId = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Report Air', iata: 'R7', icao: 'RPT', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } }) as { id: string }).id;
  const airline = state.airlines[airlineId]!;
  delete airline.crew;
  const t = getAircraftType('A20N');
  state.aircraft.T1 = {
    id: 'T1', typeId: 'A20N', airlineId, registration: 'OE-LR1', builtYear: 2020, seats: 186, cabin: economyCabin(t, 186), status: 'active', deliveryAt: state.time, locationId: 'LOWW',
    lease: { lessor: 'AerCap', monthlyRent: { amount: 380_000, currency: 'USD' }, deposit: { amount: 760_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 5 * 365 * DAY },
  };
  expect(applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: 'LEPA', aircraftId: 'T1', frequency: 7, fareFactor: 1 } }).ok).toBe(true);
  expect(applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: 'LIRF', aircraftId: 'T1', frequency: 7, fareFactor: 0.8 } }).ok).toBe(true);
  const hire = (dept: Department, skill: number) => {
    const c = addCandidate(state, world, airline, dept);
    c.skill = skill;
    hireManager(state, world, airlineId, c.id);
    return c;
  };
  return { state, airline, hire };
}

/** Every sentence of a comment exists in the texts. */
function said(n: QuarterNote) {
  const texts = (en.report.note as Record<string, Record<string, unknown>>)[n.dept]!;
  expect(typeof texts[n.key], `${n.dept}.${n.key}`).toBe('string');
  if (n.cause) expect(typeof (texts.cause as Record<string, string>)[n.cause.key], `${n.dept}.cause.${n.cause.key}`).toBe('string');
  if (n.next) expect(typeof (texts.next as Record<string, string>)[n.next.key], `${n.dept}.next.${n.next.key}`).toBe('string');
}

describe('quarterly reports', () => {
  it(
    'is ready some weeks after the quarter, compares with last year and lets the heads explain',
    () => {
      const { state, airline, hire } = startup();
      // The first quarter without a head of finance: an outside accountant, no comments.
      advance(state, world, simTime(2026, 4, 2));
      expect(airline.reports).toHaveLength(1);
      expect(airline.reports![0]!.readyAt).toBe(simTime(2026, 4, 1) + REPORT_DAYS.outside * DAY);
      advance(state, world, airline.reports![0]!.readyAt + DAY);
      expect(airline.reports![0]).toMatchObject({ ready: true, notes: [], year: 2026, quarter: 1 });
      expect(airline.reports![0]!.by).toBeUndefined();
      expect(state.messages.filter((m) => m.kind === 'quarterReport')).toHaveLength(1);

      const finance = hire('finance', 4);
      const revenue = hire('revenue', 2);
      hire('network', 5);
      hire('operations', 3);
      for (const d of ['network', 'revenue', 'finance'] as Department[]) airline.mgmt!.delegation[d] = 'advise';
      advance(state, world, simTime(2026, 7, 1) + (REPORT_DAYS.base - 4 * REPORT_DAYS.perStar) * DAY + DAY);
      const q2 = airline.reports!.at(-1)!;
      expect(q2).toMatchObject({ year: 2026, quarter: 2, ready: true, by: finance.name });
      expect(q2.notes[0]!.dept).toBe('finance');
      expect(q2.notes.map((n) => n.dept)).toEqual(expect.arrayContaining(['finance', 'network', 'revenue', 'operations']));
      // A 2-star head gives the figure only.
      const r = q2.notes.find((n) => n.dept === 'revenue')!;
      expect(r.name).toBe(revenue.name);
      expect(r.cause ?? r.next).toBeUndefined();
      expect(reportView(state, airline, { year: 2026, quarter: 2 })!.baseKind).toBe('before');

      // A year on: against the same quarter last year; the causes add up to the change.
      advance(state, world, simTime(2027, 5, 1));
      const v = reportView(state, airline, { year: 2027, quarter: 1 })!;
      expect(v.baseKind).toBe('lastYear');
      expect(v.basePeriod).toEqual({ year: 2026, quarter: 1 });
      const months = state.finance[airline.id]!.months;
      const result = (list: typeof months) => list.reduce((n, m) => n + m.lines.revenue - pnlCosts(m.lines), 0);
      const inQ = (year: number) => months.filter((m) => m.start >= simTime(year, 1, 1) && m.start < simTime(year, 4, 1));
      expect(v.kpis.result).toBeCloseTo(result(inQ(2027)), 0);
      expect(v.causes.reduce((n, c) => n + c.amount, 0)).toBeCloseTo(result(inQ(2027)) - result(inQ(2026)), -1);

      // The annual report comes with the fourth quarter's, later than the others.
      const q4 = airline.reports!.find((x) => x.quarter === 4)!;
      expect(q4.readyAt - q4.closedAt).toBeGreaterThan(q2.readyAt - q2.closedAt);
      expect(q4.annualNotes!.length).toBeGreaterThan(0);
      const year = reportView(state, airline, { year: 2026, quarter: 0 })!;
      expect(year.figures.complete).toBe(true);
      expect(year.kpis.result).toBeCloseTo(result(months.filter((m) => m.start >= simTime(2026, 1, 1) && m.start < simTime(2027, 1, 1))), 0);
      for (const x of airline.reports!) [...x.notes, ...(x.annualNotes ?? [])].forEach(said);

      // A new book currency restates the reports too.
      const cash = q2.facts.cash;
      const fare = Number(r.params.fare);
      restate(state, airline.id, 'USD', 2);
      expect(q2.facts.cash).toBeCloseTo(cash * 2, 0);
      expect(r.params.fare).toBe(fare * 2);
    },
    slow(60_000),
  );

  it('reads periods from links', () => {
    expect(parsePeriod('2027-Q3')).toEqual({ year: 2027, quarter: 3 });
    expect(parsePeriod('2027')).toEqual({ year: 2027, quarter: 0 });
    expect(parsePeriod('2027-Q5')).toBeNull();
    expect(parsePeriod(null)).toBeNull();
  });
});
