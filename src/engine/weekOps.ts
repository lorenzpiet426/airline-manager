// Weekly view for turn-based games (2026-12-19): after "End week" the screens show the last seven days, not
// yesterday, and what is coming in the next seven. Pure: reads the save, changes nothing.
import { BUDGET } from '../data/budget';
import { ON_TIME_MIN, type DelayCause } from '../data/delays';
import { plan } from './committee';
import type { GameState, OpsFlight } from './state';
import { MINUTES_PER_DAY, simTime, startOfDay, toDate, type SimTime } from './time';

const DAY = MINUTES_PER_DAY;

export interface WeekOps {
  /** First day of the seven (00:00 UTC) and the day after the last. */
  from: SimTime;
  until: SimTime;
  /** Days with flights kept (fewer than 7 at the start of a game). */
  days: number;
  planned: number;
  flown: number;
  onTime: number;
  /** Departed more than 15 minutes late. */
  delayed: number;
  diverted: number;
  cancelled: number;
  /** Cancellations by reason, most first. */
  reasons: [string, number][];
  /** Delay minutes at arrival by cause, most first. */
  causes: [DelayCause, number][];
  /** Average arrival delay of the flights that were late. */
  avgLate: number;
  /** Routes with the worst punctuality (at least 3 flights) and the most cancellations. */
  lateRoutes: { routeId: string; flights: number; onTime: number }[];
  cancelRoutes: { routeId: string; cancelled: number }[];
  /** Passengers flown, with the flights' recorded results. */
  pax: number;
}

/** The last seven days' flights of an airline (the flight history the game keeps). */
export function weekFlights(state: GameState, airlineId: string): OpsFlight[] {
  const ops = state.ops;
  if (!ops) return [];
  const end = startOfDay(state.time);
  const seen = new Set<string>();
  const out: OpsFlight[] = [];
  for (const f of [...(ops.history ?? []), ...ops.prev]) {
    if (f.airlineId !== airlineId || f.dep < end - 7 * DAY || f.dep >= end) continue;
    const key = `${f.pairId}|${f.dir}|${f.dep}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(f);
  }
  return out;
}

export function weekOps(state: GameState, airlineId: string): WeekOps | null {
  const flights = weekFlights(state, airlineId);
  if (!flights.length) return null;
  const until = startOfDay(state.time);
  const from = until - 7 * DAY;
  const days = new Set(flights.map((f) => startOfDay(f.dep))).size;
  const flown = flights.filter((f) => f.status !== 'cancelled');
  const reasons = new Map<string, number>();
  const causes = new Map<DelayCause, number>();
  const byRoute = new Map<string, { flights: number; onTime: number; cancelled: number }>();
  let lateMin = 0;
  let late = 0;
  let pax = 0;
  for (const f of flights) {
    const r = byRoute.get(f.routeId) ?? { flights: 0, onTime: 0, cancelled: 0 };
    byRoute.set(f.routeId, r);
    if (f.status === 'cancelled') {
      reasons.set(f.reason ?? 'other', (reasons.get(f.reason ?? 'other') ?? 0) + 1);
      r.cancelled++;
      continue;
    }
    r.flights++;
    pax += f.econ?.pax ?? 0;
    if (f.status === 'ok' && f.arrDelay <= ON_TIME_MIN) r.onTime++;
    if (f.arrDelay > ON_TIME_MIN) {
      late++;
      lateMin += f.arrDelay;
      if (f.cause) causes.set(f.cause, (causes.get(f.cause) ?? 0) + f.arrDelay);
    }
  }
  const sorted = <K>(m: Map<K, number>) => [...m.entries()].sort((a, b) => b[1] - a[1]);
  const routes = [...byRoute.entries()];
  return {
    from,
    until,
    days,
    planned: flights.length,
    flown: flown.length,
    onTime: flown.filter((f) => f.status === 'ok' && f.arrDelay <= ON_TIME_MIN).length,
    delayed: flown.filter((f) => f.depDelay > ON_TIME_MIN).length,
    diverted: flown.filter((f) => f.status === 'diverted').length,
    cancelled: flights.length - flown.length,
    reasons: sorted(reasons),
    causes: sorted(causes),
    avgLate: late ? lateMin / late : 0,
    lateRoutes: routes
      .filter(([, r]) => r.flights >= 3 && r.onTime < r.flights)
      .map(([routeId, r]) => ({ routeId, flights: r.flights, onTime: r.onTime }))
      .sort((a, b) => a.onTime / a.flights - b.onTime / b.flights)
      .slice(0, 3),
    cancelRoutes: routes
      .filter(([, r]) => r.cancelled > 0)
      .map(([routeId, r]) => ({ routeId, cancelled: r.cancelled }))
      .sort((a, b) => b.cancelled - a.cancelled)
      .slice(0, 3),
    pax,
  };
}

/** The day the next monthly management meeting is held (the 2nd of a month, 00:00 UTC), after `time`. */
export function nextMeetingAt(time: SimTime): SimTime {
  const d = toDate(time);
  const thisMonth = simTime(d.getUTCFullYear(), d.getUTCMonth() + 1, 2);
  if (thisMonth > time) return thisMonth;
  return simTime(d.getUTCFullYear() + (d.getUTCMonth() === 11 ? 1 : 0), ((d.getUTCMonth() + 1) % 12) + 1, 2);
}

export interface AheadItem {
  at: SimTime;
  key: string;
  params: Record<string, string | number>;
}

/** What is coming in the next `days` days: aircraft arriving, heavy checks, leases ending, new timetables, charter
 * contracts starting, tenders and wage talks to answer, strikes, the management meeting and the board's review. */
export function weekAhead(state: GameState, airlineId: string, days = 7): AheadItem[] {
  const airline = state.airlines[airlineId];
  if (!airline) return [];
  const until = state.time + days * DAY;
  const out: AheadItem[] = plan(state, airline, days).filter((x) => x.at >= state.time);
  for (const t of Object.values(state.charter?.tenders ?? {})) {
    if (t.airlineId === airlineId && !t.bid && t.closesAt >= state.time && t.closesAt < until) out.push({ at: t.closesAt, key: 'tender', params: { kind: t.kind } });
  }
  for (const a of Object.values(airline.labour ?? {})) {
    if (a.until >= state.time && a.until < until && !a.talks) out.push({ at: a.until, key: 'agreementEnds', params: { group: a.group, country: a.country } });
    for (const s of a.strikes) if (s.from >= state.time && s.from < until) out.push({ at: s.from, key: 'strike', params: { group: a.group, country: a.country } });
  }
  // Holidays, events, extra and resting flights (2026-12-23).
  for (const date of new Set(Object.values(state.extraFlights ?? {}).filter((x) => x.airlineId === airlineId).map((x) => x.date).concat(Object.values(state.flights).filter((p) => p.airlineId === airlineId).flatMap((p) => p.off ?? [])))) {
    if (date < state.time || date >= until) continue;
    const extras = Object.values(state.extraFlights ?? {}).filter((x) => x.airlineId === airlineId && x.date === date).length;
    const rests = Object.values(state.flights).filter((p) => p.airlineId === airlineId && p.off?.includes(date)).length;
    out.push({ at: date, key: 'dates', params: { extras, rests } });
  }
  const meeting = nextMeetingAt(state.time);
  const heads = airline.mgmt && Object.values(airline.mgmt.heads ?? {}).some(Boolean);
  if (heads && meeting < until) out.push({ at: meeting, key: 'meeting', params: {} });
  for (const r of airline.reports ?? []) if (!r.ready && r.readyAt >= state.time && r.readyAt < until) out.push({ at: r.readyAt, key: 'report', params: {} });
  const budget = airline.mgmt?.budgets?.find((b) => b.approvedAt === undefined);
  const due = budget && simTime(budget.year - 1, BUDGET.approved.month + 1, BUDGET.approved.day);
  if (due && due >= state.time && due < until) out.push({ at: due, key: 'budget', params: { year: budget.year } });
  // The board reviews on the first day of each quarter (no board in the sandbox).
  if (airline.board && !state.options.sandbox) {
    const d = toDate(state.time);
    const q = Math.floor(d.getUTCMonth() / 3) * 3 + 3;
    const review = simTime(d.getUTCFullYear() + (q >= 12 ? 1 : 0), (q % 12) + 1, 1);
    if (review < until) out.push({ at: review, key: 'boardReview', params: {} });
  }
  return out.sort((a, b) => a.at - b.at).slice(0, 15);
}
