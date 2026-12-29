// Flights that vary by date (2026-12-23): how busy each day is (holidays, big events), extra flights on single dates and
// regular flights resting on quiet ones. Extra flights live in `state.extraFlights`, apart from the weekly timetable:
// planners of the week never see them; whoever plays or books one day does (schedule.ts `datedPairs…`).
import {
  EVENT_MARGIN_DAYS,
  EVENTS,
  EXTRA_PULL,
  HOLIDAYS,
  RECAPTURE,
  type Curve,
} from '../data/specialDays';
import { extrasOf, pairsOfRoute, restsOn } from './schedule';
import type { FlightPair, GameState, Route } from './state';
import { hasDay } from './timetable';
import { simTime, startOfDay, toDate, weekdayOf, type SimTime } from './time';
import type { EngineWorld } from './world';

type Pair = { leisure: number; business: number };
const dayNumber = (isoDay: string) => Math.round(Date.parse(isoDay) / 86_400_000);
const dayOf = (time: SimTime) => dayNumber(toDate(time).toISOString().slice(0, 10));

const holidayDays = new Map<string, number[]>();
/** Main days (days since 1970) of a holiday around a year. */
function mainDays(i: number, year: number): number[] {
  const key = `${i}|${year}`;
  let v = holidayDays.get(key);
  if (!v) holidayDays.set(key, (v = [year - 1, year, year + 1].flatMap((y) => HOLIDAYS[i]!.dates(y).map(dayNumber))));
  return v;
}
const applies = (h: (typeof HOLIDAYS)[number], country: string, continent: string) => (typeof h.countries === 'function' ? h.countries(country, continent) : h.countries.has(country));

/** Raw factor of a country's holidays on a day. Of overlapping holidays the stronger effect counts. */
function rawHoliday(country: string, continent: string, day: number, year: number, segment: keyof Pair): number {
  let best = 1;
  HOLIDAYS.forEach((h, i) => {
    if (!applies(h, country, continent)) return;
    const curve: Curve = h[segment];
    for (const main of mainDays(i, year)) {
      const f = curve[day - main];
      if (f !== undefined && Math.abs(f - 1) > Math.abs(best - 1)) best = f;
    }
  });
  return best;
}

const countryCache = new Map<string, number[]>();
/** The country's holiday factors for every day of a month, with an average of 1 (the month's demand is in the seasons). */
function monthFactors(country: string, continent: string, year: number, month: number, segment: keyof Pair): number[] {
  const key = `${country}|${year}|${month}|${segment}`;
  let v = countryCache.get(key);
  if (!v) {
    const first = Math.round(Date.UTC(year, month, 1) / 86_400_000);
    const n = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const raw = Array.from({ length: n }, (_, d) => rawHoliday(country, continent, first + d, year, segment));
    const mean = raw.reduce((a, b) => a + b, 0) / n;
    if (countryCache.size > 5000) countryCache.clear();
    countryCache.set(key, (v = raw.map((x) => x / mean)));
  }
  return v;
}

/** How busy a day is between two airports against an ordinary day of the month: holidays at both ends (half each) and
 * big events at either. */
export function dayFactor(world: EngineWorld, originId: string, destinationId: string, time: SimTime): Pair {
  const d = toDate(time);
  const out: Pair = { leisure: 0, business: 0 };
  for (const id of [originId, destinationId]) {
    const country = world.airportById.get(id)?.country ?? '';
    const continent = world.countries[country]?.continent ?? '';
    for (const s of ['leisure', 'business'] as const) out[s] += monthFactors(country, continent, d.getUTCFullYear(), d.getUTCMonth(), s)[d.getUTCDate() - 1]! / 2;
  }
  for (const e of eventsOn(time)) {
    if (!e.airports.includes(originId) && !e.airports.includes(destinationId)) continue;
    out.leisure *= e.leisure;
    out.business *= e.business;
  }
  return out;
}

const eventCache = new Map<number, { event: (typeof EVENTS)[number]; from: number; until: number }[]>();
const eventsOfYear = (year: number) => {
  let v = eventCache.get(year);
  if (!v) {
    v = [year - 1, year, year + 1].flatMap((y) =>
      EVENTS.flatMap((event) => {
        const w = event.when(y);
        return w ? [{ event, from: dayNumber(w[0]), until: dayNumber(w[1]) }] : [];
      }),
    );
    eventCache.set(year, v);
  }
  return v;
};
const eventsOn = (time: SimTime) => {
  const day = dayOf(time);
  return eventsOfYear(toDate(time).getUTCFullYear()).filter((e) => day >= e.from - EVENT_MARGIN_DAYS && day <= e.until + EVENT_MARGIN_DAYS).map((e) => e.event);
};

export interface SpecialPeriod {
  /** Holiday or event id (texts `special.<id>`). */
  id: string;
  kind: 'holiday' | 'event';
  /** First and last affected day. */
  from: SimTime;
  until: SimTime;
  /** The holiday itself or the event's first day. */
  main: SimTime;
  /** Your routes it touches. */
  routes: string[];
}

const simDay = (n: number): SimTime => {
  const d = new Date(n * 86_400_000);
  return simTime(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
};

/** Holidays and events of the next `days` days that touch an airline's routes, soonest first. */
export function specialPeriods(state: GameState, world: EngineWorld, airlineId: string, days: number): SpecialPeriod[] {
  const routes = Object.values(state.routes).filter((r) => r.airlineId === airlineId && !r.charter && !r.freight);
  const today = dayOf(state.time);
  const year = toDate(state.time).getUTCFullYear();
  const out: SpecialPeriod[] = [];
  const country = (id: string) => world.airportById.get(id)?.country ?? '';
  HOLIDAYS.forEach((h, i) => {
    const touched = routes.filter((r) => [r.originId, r.destinationId].some((id) => applies(h, country(id), world.countries[country(id)]?.continent ?? ''))).map((r) => r.id);
    if (!touched.length) return;
    const offsets = Object.keys(h.leisure).map(Number);
    for (const main of new Set([...mainDays(i, year), ...mainDays(i, year + 1)])) {
      const from = main + Math.min(...offsets);
      const until = main + Math.max(...offsets);
      if (until >= today && from <= today + days) out.push({ id: h.id, kind: 'holiday', from: simDay(from), until: simDay(until), main: simDay(main), routes: touched });
    }
  });
  const seen = new Set<string>();
  for (const e of [...eventsOfYear(year), ...eventsOfYear(year + 1)]) {
    const key = `${e.event.id}|${e.from}|${e.event.airports[0]}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const touched = routes.filter((r) => e.event.airports.includes(r.originId) || e.event.airports.includes(r.destinationId)).map((r) => r.id);
    if (touched.length && e.until + EVENT_MARGIN_DAYS >= today && e.from <= today + days) {
      out.push({ id: e.event.id, kind: 'event', from: simDay(e.from - EVENT_MARGIN_DAYS), until: simDay(e.until + EVENT_MARGIN_DAYS), main: simDay(e.from), routes: touched });
    }
  }
  return out.sort((a, b) => a.main - b.main);
}

/**
 * How a day's travellers of a route spread over its flights when some rest or extra ones fly (1 = as in the normal
 * week): extra flights take their share of everybody and win a few more; travellers of a resting flight partly move to
 * the others.
 */
export function daySplit(state: GameState, route: Route, day: SimTime, all: readonly FlightPair[] = pairsOfRoute(state, route.id)): number {
  const extras = extrasOf(state, route.id).filter((x) => x.date === day).length;
  if (!extras && !all.some((p) => p.off && restsOn(p, day))) return 1;
  const pairs = all.filter((p) => hasDay(p.days, weekdayOf(day)));
  const resting = pairs.filter((p) => restsOn(p, day)).length;
  if (!extras && !resting) return 1;
  const flying = pairs.length - resting;
  if (flying + extras === 0) return 1;
  // In units of one normal flight's travellers.
  const travellers = flying + RECAPTURE * resting + EXTRA_PULL * extras;
  return Math.max(0.35, travellers / (flying + extras));
}

export const isoDay = (time: SimTime) => toDate(startOfDay(time)).toISOString().slice(0, 10);
