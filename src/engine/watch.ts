// "Watch the week pass" for turn-based games (2026-12-28): while the week is simulated day by day, a small record of
// each finished day goes to the screen, which plays it back at its own pace. Pure: reads the save, changes nothing.
import { ON_TIME_MIN } from '../data/delays';
import { routineGroup } from '../data/messages';
import type { GameMessage, GameState } from './state';
import type { SimTime } from './time';
import { weekFlights } from './weekOps';

/** Routine in the message log, but they explain the day's cancellations (a storm, a closed airport, a strike). */
const TOLD = new Set<GameMessage['kind']>(['eventCancellations', 'strikeCancellations']);

/** One flight as it was really flown (late, diverted). */
export interface WatchFlight {
  routeId: string;
  fromId: string;
  toId: string;
  dep: SimTime;
  arr: SimTime;
  /** Flight number, as shown on the map. */
  no: number;
}

export interface WatchDay {
  from: SimTime;
  to: SimTime;
  /** Cash at the end of the day (book currency). */
  cash: number;
  flights: WatchFlight[];
  cancelled: number;
  /** The reason most of them were cancelled for. */
  reason?: string;
  onTime: number;
  pax: number;
  /** What a CEO hears that day: the airline's messages and world news, without the daily routine. Oldest first. */
  messages: GameMessage[];
}

export interface WatchMark {
  airlineId: string;
  from: SimTime;
  lastMessageId: number;
}

export const markWatch = (state: GameState, airlineId: string): WatchMark => ({ airlineId, from: state.time, lastMessageId: state.messages.at(-1)?.id ?? 0 });

/** The time played since the mark (at most a day). */
export function watchDay(state: GameState, mark: WatchMark): WatchDay {
  const day: WatchDay = { from: mark.from, to: state.time, cash: state.airlines[mark.airlineId]?.cash.amount ?? 0, flights: [], cancelled: 0, onTime: 0, pax: 0, messages: [] };
  const reasons = new Map<string, number>();
  for (const f of weekFlights(state, mark.airlineId)) {
    if (f.dep < mark.from || f.dep >= state.time) continue;
    if (f.status === 'cancelled') {
      day.cancelled++;
      const r = f.reason ?? 'other';
      reasons.set(r, (reasons.get(r) ?? 0) + 1);
      continue;
    }
    if (f.status === 'ok' && f.arrDelay <= ON_TIME_MIN) day.onTime++;
    day.pax += f.econ?.pax ?? 0;
    const dep = f.dep + f.depDelay;
    day.flights.push({ routeId: f.routeId, fromId: f.fromId, toId: f.divertedTo ?? f.toId, dep, arr: Math.max(dep + 1, f.arr + f.arrDelay), no: f.flightNumber });
  }
  const top = [...reasons].sort((a, b) => b[1] - a[1])[0];
  if (top) day.reason = top[0];
  day.messages = state.messages.filter((m) => m.id > mark.lastMessageId && (m.airlineId === mark.airlineId || m.airlineId === null) && (!routineGroup(m) || TOLD.has(m.kind)));
  return day;
}

/** The news of the days so far, oldest first; the same closed airspace day after day is told once. */
export function newsOf(days: readonly WatchDay[]): GameMessage[] {
  let last: string | undefined;
  return days.flatMap((d) => d.messages).filter((m) => {
    if (m.kind !== 'eventCancellations') return true;
    const known = m.params.events === last;
    last = String(m.params.events);
    return !known;
  });
}
