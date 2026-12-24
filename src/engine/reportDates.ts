// When quarterly reports come out: some weeks after the quarter ends. A good head of finance is faster; without one an
// outside accountant does it. The annual report takes longer (real airlines: about 4–5 weeks, the annual one until March).
import { headsOf } from './managers';
import type { Airline, GameState } from './state';
import { MINUTES_PER_DAY, simTime, toDate, type SimTime } from './time';

export const REPORT_DAYS = { base: 32, perStar: 2, outside: 45, annualExtra: 25 } as const;

/** Days after the end of a quarter until its report is ready. */
export function reportDays(state: GameState, airline: Airline, quarter: number): number {
  const head = headsOf(state, airline).finance;
  return (head ? REPORT_DAYS.base - REPORT_DAYS.perStar * head.skill : REPORT_DAYS.outside) + (quarter === 4 ? REPORT_DAYS.annualExtra : 0);
}

/** The day of the next report (the one in work, else the running quarter's); the board meets on it too. */
export function nextReportAt(state: GameState, airline: Airline): SimTime {
  const pending = airline.reports?.find((r) => !r.ready);
  if (pending) return pending.readyAt;
  const d = toDate(state.time);
  const quarter = Math.floor(d.getUTCMonth() / 3) + 1;
  const end = quarter === 4 ? simTime(d.getUTCFullYear() + 1, 1, 1) : simTime(d.getUTCFullYear(), quarter * 3 + 1, 1);
  return end + reportDays(state, airline, quarter) * MINUTES_PER_DAY;
}
