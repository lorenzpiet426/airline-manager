// The guided game (2026-12-12): first steps for a new airline, then a weekly routine of what to check.
// Pure functions of the game state, so they can be tested; the panel is GuidePanel.tsx, progress lives in guideStore.ts.
import { crewShortages } from '../../engine/crews';
import { MINUTES_PER_DAY } from '../../engine/time';
import { pnlCosts, type Airline, type GameState } from '../../engine/state';
import type { EngineWorld } from '../../engine/world';
import type { Route } from '../navigation';
import { fleetSummary, lastWeek, moneySummary } from '../game/opsSummary';

const WEEK = 7 * MINUTES_PER_DAY;

export interface GuideLink {
  route: Route;
  query?: Record<string, string>;
  /** `data-guide` name of the element "Show me" highlights on that screen. */
  target?: string;
}

export interface FirstStep extends GuideLink {
  id: 'plans' | 'aircraft' | 'crews' | 'route' | 'arrive' | 'week' | 'result';
  done: boolean;
}

/** When the player last opened each screen (game time), recorded by the guide. */
export type Seen = Partial<Record<Route, number>>;

const own = (game: GameState, airline: Airline) => Object.values(game.aircraft).filter((a) => a.airlineId === airline.id);

/** The week (start time) of the airline's first week with passengers, if there was one. */
function firstFlownWeek(game: GameState, airline: Airline): number | null {
  const week = (game.finance[airline.id]?.history ?? []).find((w) => Object.values(w.routes).some((r) => r.pax > 0));
  return week ? week.start : null;
}

/** The first steps of a new airline, in order; each ticks itself off from the game state. */
export function firstSteps(game: GameState, airline: Airline, seen: Seen): FirstStep[] {
  const fleet = own(game, airline);
  const f = fleetSummary(game, airline);
  const routes = Object.values(game.routes).filter((r) => r.airlineId === airline.id);
  const planned = fleet.some((a) => (a.plan?.destinations?.length ?? 0) > 0);
  const flown = firstFlownWeek(game, airline);
  return [
    { id: 'plans', route: 'management', target: 'inbox', done: seen.management !== undefined || fleet.length > 0 },
    { id: 'aircraft', route: 'fleet', query: { tab: 'market' }, target: 'lease', done: fleet.length > 0 },
    { id: 'crews', route: 'fleet', query: { tab: 'crew' }, target: 'crews', done: f.pilots + f.training > 0 },
    { id: 'route', route: 'network', query: { tab: 'routes' }, target: 'openRoute', done: routes.length > 0 || planned },
    { id: 'arrive', route: 'ops', target: 'time', done: f.active > 0 && routes.length > 0 },
    { id: 'week', route: 'ops', target: 'time', done: flown !== null },
    { id: 'result', route: 'finance', target: 'pnl', done: flown !== null && (seen.finance ?? -Infinity) >= flown + WEEK },
  ];
}

export const firstStepsDone = (steps: FirstStep[]): boolean => steps.every((s) => s.done);

export interface RoutineItem extends GuideLink {
  id: 'result' | 'losing' | 'full' | 'idle' | 'crews' | 'proposals' | 'cash';
  /** True when it needs the player this week. */
  needs: boolean;
  params: Record<string, string | number>;
}

/** The weekly routine: what to look at each week, and whether it needs you now. */
export function weeklyRoutine(game: GameState, world: EngineWorld | null, airline: Airline): RoutineItem[] {
  const week = lastWeek(game, airline);
  const result = week ? week.lines.revenue - pnlCosts(week.lines) : null;
  const stats = Object.values(week?.routes ?? {}).filter((r) => r.seats > 0);
  const losing = stats.filter((r) => r.revenue - r.directCosts < 0).length;
  const full = stats.filter((r) => r.pax / r.seats >= 0.85).length;
  const f = fleetSummary(game, airline);
  const short = world ? [...crewShortages(game, world, airline.id).values()].filter((x) => x > 0).length : 0;
  const proposals = (airline.mgmt?.proposals ?? []).filter((p) => !p.advice).length;
  const m = moneySummary(game, airline);
  const runway = result !== null && result < 0 ? Math.floor(m.cash.amount / -result) : null;
  return [
    { id: 'result', route: 'finance', target: 'pnl', needs: result !== null && result < 0, params: { value: Math.abs(Math.round(result ?? 0)) } },
    { id: 'losing', route: 'network', query: { tab: 'routes' }, needs: losing > 0, params: { count: losing } },
    { id: 'full', route: 'network', query: { tab: 'fares' }, needs: full > 0, params: { count: full } },
    { id: 'idle', route: 'fleet', query: { tab: 'fleet' }, needs: f.idle > 0, params: { count: f.idle } },
    { id: 'crews', route: 'fleet', query: { tab: 'crew' }, target: 'crews', needs: short > 0, params: { count: short } },
    { id: 'proposals', route: 'management', target: 'inbox', needs: proposals > 0, params: { count: proposals } },
    { id: 'cash', route: 'finance', needs: m.cash.amount < 0 || (runway !== null && runway < 12), params: { weeks: Math.max(0, runway ?? 0) } },
  ];
}

/** The game week a time falls in (weeks counted from the start of the game clock). */
export const weekOf = (time: number): number => Math.floor(time / WEEK);

/** Whether the guide is on by default: new start-ups yes, takeovers and goal scenarios no. */
export const guideByDefault = (game: GameState, airline: Airline): boolean => !airline.realId && !game.goal;
