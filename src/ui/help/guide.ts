// The guided game (2026-12-12): first steps for a new airline; afterwards the to-do list on Ops adds hints.
// Pure functions of the game state, so they can be tested; the panel is GuidePanel.tsx, progress lives in guideStore.ts.
import { MINUTES_PER_DAY } from '../../engine/time';
import type { Airline, GameState } from '../../engine/state';
import type { Route } from '../navigation';
import { fleetSummary } from '../game/opsSummary';

const WEEK = 7 * MINUTES_PER_DAY;
/** After this long in the air nobody needs first steps any more, whatever was never opened (2026-12-28). */
const GUIDE_WEEKS = 26;

export interface GuideLink {
  route: Route;
  query?: Record<string, string>;
  /** `data-guide` name of the element "Show me" highlights on that screen. */
  target?: string;
}

export interface FirstStep extends GuideLink {
  id: 'plans' | 'aircraft' | 'crews' | 'route' | 'arrive' | 'week' | 'result' | 'heads';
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
  const steps: FirstStep[] = [
    { id: 'plans', route: 'management', target: 'inbox', done: seen.management !== undefined || fleet.length > 0 },
    { id: 'aircraft', route: 'acquire', target: 'lease', done: fleet.length > 0 },
    { id: 'crews', route: 'crews', target: 'crews', done: f.pilots + f.training > 0 },
    { id: 'route', route: 'network', target: 'openRoute', done: routes.length > 0 || planned },
    { id: 'arrive', route: 'ops', target: 'time', done: f.active > 0 && routes.length > 0 },
    { id: 'week', route: 'ops', target: 'time', done: flown !== null },
    { id: 'result', route: 'finance', target: 'pnl', done: flown !== null && (seen.finance ?? -Infinity) >= flown + WEEK },
    // Without heads of department nobody proposes anything (2026-12-25: the guide ended before saying so).
    { id: 'heads', route: 'management', query: { tab: 'departments' }, target: 'departments', done: Object.values(airline.mgmt?.heads ?? {}).some(Boolean) },
  ];
  return flown !== null && game.time >= flown + GUIDE_WEEKS * WEEK ? steps.map((s) => ({ ...s, done: true })) : steps;
}

export const firstStepsDone = (steps: FirstStep[]): boolean => steps.every((s) => s.done);

/** Whether the guide is on by default: new start-ups yes, takeovers and goal scenarios no. */
export const guideByDefault = (game: GameState, airline: Airline): boolean => !airline.realId && !game.goal;
