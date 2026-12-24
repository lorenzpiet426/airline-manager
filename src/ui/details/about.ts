// What the pages of one route and one aircraft gather (2026-12-23): its flights of the last seven days added up, its
// bookings ahead, the managers' proposals and decisions that concern it, and its messages. Pure functions, no screen code.
import { ON_TIME_MIN } from '../../data/delays';
import { flightResult, knownFlights } from '../../engine/delays';
import { dailyDepreciation } from '../../engine/fleet';
import { convert } from '../../engine/money';
import type { Aircraft, Airline, Decision, GameMessage, GameState, OpsFlight, Proposal } from '../../engine/state';
import { MINUTES_PER_WEEK, type SimTime } from '../../engine/time';

export type About = { route: string } | { aircraft: string };

/** Flights of a route, or flown by an aircraft (last seven days and today, oldest first). */
export const flightsOf = (game: GameState, about: About): OpsFlight[] =>
  knownFlights(game).filter((f) => ('route' in about ? f.routeId === about.route : f.aircraftId === about.aircraft && !f.wet));

export interface FlightSum {
  /** Flights flown and settled, and cancelled ones. */
  flown: number;
  cancelled: number;
  onTime: number;
  seats: number;
  pax: number;
  revenue: number;
  /** Cost lines (book currency), delay costs as `disruption`. */
  costs: Record<string, number>;
  result: number;
}

/** Settled flights added up (the running day's flights have no numbers yet). */
export function sumFlights(flights: readonly OpsFlight[]): FlightSum {
  const s: FlightSum = { flown: 0, cancelled: 0, onTime: 0, seats: 0, pax: 0, revenue: 0, costs: {}, result: 0 };
  for (const f of flights) {
    if (f.status === 'cancelled') s.cancelled++;
    if (!f.econ) continue;
    if (f.status !== 'cancelled') {
      s.flown++;
      if (f.status === 'ok' && f.arrDelay <= ON_TIME_MIN) s.onTime++;
    }
    s.seats += f.econ.seats;
    s.pax += f.econ.pax;
    s.revenue += f.econ.revenue;
    for (const [k, v] of Object.entries(f.econ.costs)) s.costs[k] = (s.costs[k] ?? 0) + v;
    if (f.disruption) s.costs.disruption = (s.costs.disruption ?? 0) + f.disruption;
    s.result += flightResult(f) ?? 0;
  }
  return s;
}

/** What having the aircraft costs a week whether it flies or not: its lease rent, or its write-off (book currency). */
export function weeklyAircraftCost(game: GameState, airline: Airline, a: Aircraft): number {
  if (a.lease) return (convert(a.lease.monthlyRent, airline.currency, game.fx).amount * 12) / 52;
  return a.owned ? dailyDepreciation(a.owned, game.time) * 7 : 0;
}

/** Seats sold and offered on a route's flights in each of the next weeks (from now, seven days each). */
export function bookedAhead(game: GameState, routeId: string, weeks = 4): { from: SimTime; sold: number; seats: number }[] {
  const out = Array.from({ length: weeks }, (_, i) => ({ from: game.time + i * MINUTES_PER_WEEK, sold: 0, seats: 0 }));
  for (const b of Object.values(game.bookings ?? {})) {
    if (b.routeId !== routeId || b.dep < game.time) continue;
    const w = out[Math.floor((b.dep - game.time) / MINUTES_PER_WEEK)];
    if (!w) continue;
    w.seats += b.cap.reduce((x, y) => x + y, 0);
    for (const cls of Object.values(b.sold)) for (const n of Object.values(cls ?? {})) w.sold += n;
    w.sold += (b.awards ?? 0) + (b.block ?? 0);
  }
  return out.filter((w) => w.seats > 0);
}

/** Does a proposal concern it? Plans for the whole network or fleet (a season's schedule, Wi-Fi for every A320) aren't
 * about one route or aircraft. */
const A_FEW = 4;
export function concerns(p: Proposal, id: string): boolean {
  if (p.target === id) return true;
  const routes = new Set([...(p.changes ?? []), ...(p.options ?? []).flatMap((o) => o.changes ?? [])].map((c) => c.route));
  if (routes.size > A_FEW) return false;
  const kind = id.replace(/\d+$/, '');
  return [p.command, ...(p.options ?? []).map((o) => o.command)].some((c) => {
    const named = new Set(JSON.stringify(c).match(new RegExp(`"${kind}\\d+"`, 'g')) ?? []);
    return named.has(`"${id}"`) && named.size <= A_FEW;
  });
}

export const proposalsAbout = (airline: Airline, id: string): Proposal[] => (airline.mgmt?.proposals ?? []).filter((p) => !p.held && concerns(p, id));
/** Decisions about it, newest first. */
export const decisionsAbout = (airline: Airline, id: string, limit = 8): Decision[] => (airline.mgmt?.decisions ?? []).filter((p) => concerns(p, id)).slice(-limit).reverse();

/** The airline's messages naming it (a registration, or a route such as "VIE–LHR"), oldest first. */
export const messagesAbout = (game: GameState, airlineId: string, key: 'registration' | 'route', value: string): GameMessage[] =>
  value ? game.messages.filter((m) => m.airlineId === airlineId && m.params[key] === value) : [];
