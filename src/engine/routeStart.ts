// Routes that start when their crews are there (2026-12-24). A real airline announces a route weeks ahead, hires and
// trains for it and flies it from the day the crews are ready. Before, the head of network waited for crews before
// planning a route, and HR waited for a planned route before hiring: aircraft stood idle for weeks.
import type { OpenRoute } from './commands';
import { agencyQuota, crewGaps, crewShortages } from './crews';
import type { EngineWorld } from './world';
import type { Aircraft, Airline, GameState } from './state';
import { addMonths, MINUTES_PER_DAY, startOfMonth, type SimTime } from './time';

const DAY = MINUTES_PER_DAY;
/** Contract crews from an agency are there after two weeks; own pilots need about ten (hiring, some type ratings). */
const AGENCY_DAYS = 15;
const HIRE_DAYS = 70;

export type PlannedRoute = Omit<OpenRoute['payload'], 'whenCrewed'>;

/** Would the game after a change fly without more flights cancelled for want of crews than today? */
export function crewsFit(state: GameState, after: GameState, world: EngineWorld, airlineId: string): boolean {
  const before = crewShortages(state, world, airlineId);
  return [...crewShortages(after, world, airlineId)].every(([key, share]) => share <= (before.get(key) ?? 0) + 1e-6);
}

/** How many people are missing for a change (tried on `after`), and about when they can be there. */
export function crewsReady(state: GameState, after: GameState, world: EngineWorld, airline: Airline): { missing: number; at: SimTime } {
  const first = missingWithin(state, after, world, airline, 2, () => false);
  if (!first.missing) return { missing: 0, at: state.time + DAY };
  // The first day on which those in training by then, and contract crews within what the agencies supply each month, are
  // enough (2026-12-25: "about 19 April" was told for crews who finished training in February).
  for (let days = AGENCY_DAYS; days < HIRE_DAYS; days += 5) {
    const booked = state.time + (days - AGENCY_DAYS) * DAY;
    if (missingWithin(state, after, world, airline, days, (station, gap) => covered(airline, station, gap, state.time, booked)).missing === 0) return { missing: first.missing, at: state.time + days * DAY };
  }
  return { missing: first.missing, at: state.time + HIRE_DAYS * DAY };
}

type Gap = { captains: number; pilots: number; cabin: number };

/** Can the agencies supply this many people, booked between now and `until`? */
function covered(airline: Airline, station: string, gap: Gap, now: SimTime, until: SimTime): boolean {
  const sum = { ...agencyQuota(airline, station, now) };
  for (let t = startOfMonth(addMonths(now, 1)); t <= until; t = startOfMonth(addMonths(t, 1))) {
    const q = agencyQuota(airline, station, t);
    sum.pilots += q.pilots;
    sum.captains += q.captains;
    sum.cabin += q.cabin;
  }
  return gap.cabin <= sum.cabin && gap.pilots <= sum.pilots && gap.captains <= sum.captains;
}

/** People a change still misses in `days` days, leaving out stations where `ok` says the rest can be had. */
function missingWithin(state: GameState, after: GameState, world: EngineWorld, airline: Airline, days: number, ok: (station: string, gap: Gap) => boolean): { missing: number } {
  let missing = 0;
  const now = crewGaps(state, world, airline.id, days * DAY);
  for (const [station, gap] of crewGaps(after, world, airline.id, days * DAY)) {
    const was = now.get(station);
    const cabin = Math.max(0, gap.cabin - (was?.cabin ?? 0));
    let captains = 0;
    let pilots = 0;
    for (const [family, g] of gap.pilots) {
      const w = was?.pilots.get(family);
      captains += Math.max(0, g.captains - (w?.captains ?? 0));
      pilots += Math.max(0, g.captains + g.firstOfficers - (w?.captains ?? 0) - (w?.firstOfficers ?? 0));
    }
    if (!ok(station, { cabin, pilots, captains })) missing += cabin + pilots;
  }
  return { missing };
}

/** Puts a route on an aircraft's plan: it opens when the aircraft and its crews are there. */
export function planRoute(airline: Airline, a: Aircraft, route: PlannedRoute, retryAt: SimTime | undefined): void {
  const station = route.originId ?? airline.hubId;
  const old = a.plan?.destinations?.length ? a.plan : undefined;
  const n = old?.destinations!.length ?? 0;
  // The lists stay parallel (a plan made by the founders or the head of fleet has no exact timetable: null).
  const open = [...(old?.open ?? Array.from({ length: n }, () => null)), route];
  a.plan = {
    reason: old?.reason ?? 'newRoute',
    station,
    ...(old ?? {}),
    destinations: [...(old?.destinations ?? []), route.destinationId],
    frequencies: [...(old?.frequencies ?? Array.from({ length: n }, () => 14)), route.frequency],
    fares: [...(old?.fares ?? Array.from({ length: n }, () => 1)), route.fareFactor],
    seasons: [...(old?.seasons ?? Array.from({ length: n }, () => null)), route.season?.kind ?? null],
    open,
  };
  if (retryAt !== undefined) a.plan.retryAt = Math.min(retryAt, a.plan.retryAt ?? Infinity);
}

/** Leaves only some of a plan's routes (by position). */
export function keepRoutes(a: Aircraft, keep: readonly number[]): void {
  const p = a.plan;
  if (!p?.destinations) return;
  if (!keep.length) {
    delete a.plan;
    return;
  }
  const pick = <T>(xs: T[] | undefined): T[] | undefined => xs && keep.map((i) => xs[i]!);
  p.destinations = pick(p.destinations)!;
  for (const k of ['frequencies', 'fares', 'seasons', 'open'] as const) if (p[k]) (p as unknown as Record<string, unknown>)[k] = pick(p[k] as unknown[]);
}

/** Routes waiting for an aircraft or its crews, soonest first, for the screens. */
export function waitingRoutes(state: GameState, airlineId: string): { aircraft: Aircraft; station: string; destinationId: string; at: SimTime; waits: 'aircraft' | 'crews' }[] {
  return Object.values(state.aircraft)
    .filter((a) => a.airlineId === airlineId && a.plan?.destinations?.length && !a.plan.replaces)
    .flatMap((a) =>
      a.plan!.destinations!.map((destinationId) => ({
        aircraft: a,
        station: a.plan!.station,
        destinationId,
        at: a.status === 'delivering' ? a.deliveryAt : (a.plan!.retryAt ?? state.time),
        waits: a.status === 'delivering' ? ('aircraft' as const) : ('crews' as const),
      })),
    )
    .sort((x, y) => x.at - y.at);
}
