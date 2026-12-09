// Seasonal routes (2026-12-10): a route can fly all year, only in the IATA summer or only in the IATA winter, and
// optionally only part of that season (a ski route 20 Dec – 31 Mar). Its flights stay in the timetable all year but
// use their aircraft only in their period, so one aircraft can fly a summer route and a winter route at the same times.
import { seasonStarts } from './slots';
import type { Route, RouteSeason } from './state';
import { MINUTES_PER_DAY, simTime, toDate, type SimTime } from './time';

export type { RouteSeason };

const DATE = /^(\d\d)-(\d\d)$/;
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/** A period inside a season must be at least this long. */
export const MIN_PERIOD_DAYS = 14;

const parse = (s: string): [number, number] | null => {
  const m = DATE.exec(s);
  if (!m) return null;
  const month = Number(m[1]);
  const day = Number(m[2]);
  return month >= 1 && month <= 12 && day >= 1 && day <= DAYS_IN_MONTH[month - 1]! ? [month, day] : null;
};

/** Months each season can contain (IATA summer: end of March to end of October; winter: end of October to end of March). */
const inKind = (kind: RouteSeason['kind'], month: number) => (kind === 'summer' ? month >= 3 && month <= 10 : month >= 10 || month <= 3);
/** Position of a date in its season (winter dates of January–March come after those of October–December). */
const order = (kind: RouteSeason['kind'], [month, day]: [number, number]) => (kind === 'winter' && month <= 6 ? month + 12 : month) * 32 + day;

/** Checks a season setting; null when it is valid. */
export function seasonProblem(season: RouteSeason | undefined): 'seasonInvalid' | null {
  if (!season) return null;
  if (season.kind !== 'summer' && season.kind !== 'winter') return 'seasonInvalid';
  const from = season.from !== undefined ? parse(season.from) : null;
  const until = season.until !== undefined ? parse(season.until) : null;
  if ((season.from !== undefined && !from) || (season.until !== undefined && !until)) return 'seasonInvalid';
  if ((from && !inKind(season.kind, from[0])) || (until && !inKind(season.kind, until[0]))) return 'seasonInvalid';
  if (from && until && order(season.kind, until) - order(season.kind, from) < MIN_PERIOD_DAYS) return 'seasonInvalid';
  return null;
}

/** The IATA season containing `time`: kind, start and end (start of the next season). */
export function iataSeasonAt(time: SimTime): { kind: RouteSeason['kind']; start: SimTime; end: SimTime } {
  const y = toDate(time).getUTCFullYear();
  const [sPrev, wPrev] = seasonStarts(y - 1);
  const [s, w] = seasonStarts(y);
  const [sNext] = seasonStarts(y + 1);
  if (time < s) return { kind: 'winter', start: wPrev!, end: s! };
  if (time < w) return { kind: 'summer', start: s!, end: w! };
  void sPrev;
  return { kind: 'winter', start: w!, end: sNext! };
}

/** The route's flying period in the IATA season starting at `start` (null if the season isn't its kind). */
function periodIn(season: RouteSeason, kind: RouteSeason['kind'], start: SimTime, end: SimTime): [SimTime, SimTime] | null {
  if (kind !== season.kind) return null;
  const y = toDate(start).getUTCFullYear();
  const at = (s: string | undefined, fallback: SimTime, extraDay: boolean) => {
    const d = s ? parse(s) : null;
    if (!d) return fallback;
    // Winter dates in January–March belong to the next calendar year.
    const year = kind === 'winter' && d[0] <= 6 ? y + 1 : y;
    return simTime(year, d[0], d[1]) + (extraDay ? MINUTES_PER_DAY : 0);
  };
  const from = Math.max(start, at(season.from, start, false));
  const until = Math.min(end, at(season.until, end, true));
  return until > from ? [from, until] : null;
}

/** Does a route with this season fly at `time`? */
export function inSeason(season: RouteSeason | undefined, time: SimTime): boolean {
  if (!season) return true;
  const s = iataSeasonAt(time);
  const p = periodIn(season, s.kind, s.start, s.end);
  return !!p && time >= p[0] && time < p[1];
}

/** Is the route resting at `time` (out of its season)? */
export const outOfSeason = (route: Pick<Route, 'season'>, time: SimTime): boolean => !inSeason(route.season, time);

/** The current or next flying period of a season setting at or after `time`. */
export function nextPeriod(season: RouteSeason | undefined, time: SimTime): [SimTime, SimTime] | null {
  if (!season) return null;
  let s = iataSeasonAt(time);
  for (let i = 0; i < 4; i++) {
    const p = periodIn(season, s.kind, s.start, s.end);
    if (p && p[1] > time) return p;
    s = iataSeasonAt(s.end);
  }
  return null;
}

/** Does the route fly at any time in [from, until)? */
export function fliesWithin(season: RouteSeason | undefined, from: SimTime, until: SimTime): boolean {
  if (!season) return true;
  const p = nextPeriod(season, from);
  return !!p && p[0] < until;
}

/** Can two routes' flying periods overlap (then they can't share an aircraft at the same times)? */
export function periodsOverlap(a: RouteSeason | undefined, b: RouteSeason | undefined): boolean {
  if (!a || !b) return true;
  if (a.kind !== b.kind) return false;
  const lo = (s: RouteSeason) => (s.from ? order(s.kind, parse(s.from)!) : -Infinity);
  const hi = (s: RouteSeason) => (s.until ? order(s.kind, parse(s.until)!) : Infinity);
  return lo(a) <= hi(b) && lo(b) <= hi(a);
}

/** Share of the year a season setting flies (for planners' yearly values; summer ≈ 7 months, winter ≈ 5). */
export function yearShare(season: RouteSeason | undefined): number {
  if (!season) return 1;
  const base = season.kind === 'summer' ? 214 : 151;
  if (!season.from && !season.until) return base / 365;
  const start = season.from ? order(season.kind, parse(season.from)!) : season.kind === 'summer' ? 3 * 32 + 29 : 10 * 32 + 26;
  const end = season.until ? order(season.kind, parse(season.until)!) : season.kind === 'summer' ? 10 * 32 + 25 : 15 * 32 + 28;
  // order() counts 32 days a month: back to calendar days.
  return Math.max(MIN_PERIOD_DAYS, Math.min(base, ((end - start) * 30.4) / 32)) / 365;
}
