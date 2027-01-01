// The to-do list on Ops (2026-12-23): everything that waits for the player in one list — the managers' proposals one by
// one, what other screens need, last week's review and the group's other airlines — sorted into urgent, to decide and
// to check. Pure functions of the game state; what was set aside is kept by todoStore.ts.
import { crewShortages } from '../../engine/crews';
import { RAMP_WEEKS, weeksFlown } from '../../engine/weekReview';
import { groupIds } from '../../engine/group';
import { openNow } from '../../engine/agenda';
import { headsOf } from '../../engine/managers';
import { pnlCosts, type Airline, type GameState, type Proposal, type QuarterReport } from '../../engine/state';
import { MINUTES_PER_DAY } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { actionItems, fleetSummary, lastWeek, type ActionItem } from './opsSummary';

export type TodoGroup = 'urgent' | 'decide' | 'check';
export const TODO_GROUPS: TodoGroup[] = ['urgent', 'decide', 'check'];

export interface TodoItem {
  /** Stable name of the matter, so it can be set aside. */
  id: string;
  group: TodoGroup;
  level: ActionItem['level'];
  /** How much of it there is: set aside, it comes back at once when it grows. */
  amount: number;
  action?: ActionItem;
  proposal?: Proposal;
  /** Another airline of the group with things to do. */
  airlineId?: string;
  /** Last week's review (the week's start). */
  review?: number;
  /** A quarterly report not read yet. */
  report?: QuarterReport;
}

const WEEK = 7 * MINUTES_PER_DAY;
/** The game week a time falls in (weeks counted from the start of the game clock). */
export const weekOf = (time: number): number => Math.floor(time / WEEK);

/** Matters where the other side waits for an answer. */
const DECIDE = new Set(['bid', 'talks', 'allianceInvited', 'charterRequests', 'rivalSales', 'budgetOpen', 'outlookOpen', 'outlookLower', 'outlookRaise', 'objection', 'headRaise', 'headOffer', 'jobCall', 'jobOffer', 'actingHead', 'cargoRequests']);
/** Slow matters rest four weeks when set aside, the others until next week. */
const REST_WEEKS: Record<string, number> = { leasesEnding: 4, seasonDeadline: 4, seasonAnswers: 4, boardDoubts: 4, boardWarning: 4, routesFull: 4, takeoverRunning: 4, budgetOpen: 2, headBehind: 13, headsBehind: 13, headLeaving: 4, postsOutgrown: 8, actingHead: 4, planBehind: 8, planNone: 26, grow: 8, planNext: 8 };
export const restWeeks = (item: TodoItem): number => (item.report ? 4 : item.action ? (REST_WEEKS[item.action.key] ?? 1) : 1);

/** What was set aside: in which game week, for how many weeks, and how much of it there was. */
export type Aside = Record<string, { week: number; rest: number; amount: number }>;

export function isAside(item: TodoItem, aside: Aside, time: number): boolean {
  const a = aside[item.id];
  const now = weekOf(time);
  return !!a && now >= a.week && now < a.week + a.rest && item.amount <= a.amount;
}

const LEVELS = { warning: 0, caution: 1, info: 2 };

/** The matters of one airline of the group. */
function ownItems(game: GameState, world: EngineWorld | null, airline: Airline): TodoItem[] {
  const items: TodoItem[] = [];
  const weekly = game.options.timeMode === 'weekly';
  const actions = actionItems(game, world, airline).filter((a) => a.key !== 'proposals' && !(weekly && a.key.startsWith('weather')));

  const week = lastWeek(game, airline);
  if (week) {
    const loss = pnlCosts(week.lines) - week.lines.revenue;
    // Losses in a new airline's first weeks are normal while its routes fill up (2026-12-28).
    // One bad week is in the week in review; here only when the last four together lost money too (2026-12-24).
    const month = game.finance[airline.id]!.history.slice(-4).reduce((n, w) => n + pnlCosts(w.lines) - w.lines.revenue, 0);
    if (loss > 0 && month > 0 && weeksFlown(game, airline.id) > RAMP_WEEKS && !actions.some((a) => a.key === 'cashNegative' || a.key === 'cashRunway')) actions.push({ level: 'caution', key: 'weekLoss', params: { loss: Math.round(loss) }, route: 'finance' });
    // Full routes are the head of revenue's job; without one, yours.
    const full = Object.entries(week.routes).filter(([id, r]) => game.routes[id] && !game.routes[id]!.charter && r.seats > 0 && r.pax / r.seats >= 0.85).length;
    if (full && !headsOf(game, airline).revenue) actions.push({ level: 'info', key: 'routesFull', params: { count: full }, route: 'fares' });
  }
  const advice = (airline.mgmt?.proposals ?? []).filter((p) => p.advice && !p.held).length;
  if (advice) actions.push({ level: 'info', key: 'advice', params: { count: advice }, route: 'management' });

  for (const a of actions) {
    const who = [a.params.country, a.params.group, a.params.airport, a.params.dept, a.query?.dept].filter((x) => x !== undefined);
    items.push({
      id: [airline.id, a.key, ...who].join('|'),
      group: a.level === 'warning' ? 'urgent' : DECIDE.has(a.key) ? 'decide' : 'check',
      level: a.level,
      amount: Number(a.params.count ?? 0),
      action: a,
    });
  }
  // A meeting's decisions are one matter (its agenda is in Management); what couldn't wait stands on its own.
  const table = openNow(airline).filter((p) => !p.advice);
  const agenda = table.filter((p) => p.meeting);
  if (agenda.length) {
    const last = agenda.reduce((a, b) => (b.meeting!.at > a.meeting!.at ? b : a)).meeting!;
    items.push({ id: `${airline.id}|agenda`, group: 'decide', level: 'info', amount: agenda.length, action: { level: 'info', key: `agenda_${last.kind}`, params: { count: agenda.length, at: last.at }, route: 'management' } });
  }
  for (const p of table) if (!p.meeting) items.push({ id: `${airline.id}|proposal|${p.id}`, group: 'decide', level: 'info', amount: 0, proposal: p });
  return items;
}

/** Everything waiting for the player: urgent first, then decisions (the soonest to expire first), then what to check. */
export function todoItems(game: GameState, world: EngineWorld | null, airline: Airline, aside: Aside = {}, unseenReview?: number, unseenReport?: QuarterReport): { open: TodoItem[]; aside: TodoItem[] } {
  const items = ownItems(game, world, airline);
  if (unseenReview !== undefined) items.push({ id: `${airline.id}|review|${unseenReview}`, group: 'check', level: 'info', amount: 0, review: unseenReview });
  if (unseenReport) items.push({ id: `${airline.id}|report|${unseenReport.closedAt}`, group: 'check', level: 'info', amount: 0, report: unseenReport });
  for (const id of groupIds(game, airline.id)) {
    const other = game.airlines[id];
    if (!other || id === airline.id) continue;
    const count = ownItems(game, world, other).filter((it) => !isAside(it, aside, game.time)).length;
    if (count) items.push({ id: `${airline.id}|airline|${id}`, group: 'check', level: 'info', amount: count, airlineId: id });
  }
  const rank = (it: TodoItem) => TODO_GROUPS.indexOf(it.group) * 10 + LEVELS[it.level];
  items.sort((a, b) => rank(a) - rank(b) || (a.proposal?.expiresAt ?? 0) - (b.proposal?.expiresAt ?? 0));
  return { open: items.filter((it) => !isAside(it, aside, game.time)), aside: items.filter((it) => isAside(it, aside, game.time)) };
}

export type FineKey = 'result' | 'losing' | 'idle' | 'crews' | 'cash';

/** The weekly checks that are fine, so you needn't look: named in one line under the list. */
export function fineChecks(game: GameState, world: EngineWorld | null, airline: Airline): FineKey[] {
  const week = lastWeek(game, airline);
  if (!week) return [];
  const result = week.lines.revenue - pnlCosts(week.lines);
  const fine: FineKey[] = [];
  if (result >= 0) fine.push('result');
  if (Object.keys(week.routes).length && !Object.entries(week.routes).some(([id, r]) => game.routes[id] && !game.routes[id]!.charter && r.revenue < r.directCosts)) fine.push('losing');
  const fleet = fleetSummary(game, airline);
  if (fleet.active > 0 && fleet.idle === 0) fine.push('idle');
  if (world && fleet.active > 0 && ![...crewShortages(game, world, airline.id).values()].some((x) => x > 0)) fine.push('crews');
  if (airline.cash.amount >= 0 && (result >= 0 || airline.cash.amount / -result >= 12)) fine.push('cash');
  return fine;
}
