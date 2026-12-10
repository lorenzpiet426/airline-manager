// Goal scenarios (Phase 13.1): progress towards a scenario's goals, the medal at its deadline (the game goes on),
// and the sandbox's endless money. Scenario definitions: src/data/scenarios.ts.
import { goalScenario, SANDBOX, type Goal, type GoalMetric, type GoalScenario } from '../data/scenarios';
import { book, postMessage } from './core';
import { distanceKm } from './geo';
import { convert, money } from './money';
import { pairsOfRoute } from './schedule';
import { pnlCosts, type Airline, type GameState } from './state';
import { dayCount } from './timetable';
import { addMonths, simTime, toDate, yearOf, type SimTime } from './time';
import type { EngineWorld } from './world';

export type Medal = 0 | 1 | 2 | 3;

export const isSandbox = (state: GameState) => !!state.options.sandbox;

/** The player's main airline (the parent, not a subsidiary). */
export const goalAirline = (state: GameState): Airline | undefined =>
  Object.values(state.airlines).find((a) => a.controller === 'human' && !a.parentId);

/** Sets up a scenario on a new game (deadline from the start). */
export function startGoal(state: GameState, id: string): void {
  const s = goalScenario(id);
  if (!s) return;
  state.goal = { id, startedAt: state.time, ...(s.years ? { deadline: addMonths(state.time, 12 * s.years) } : {}) };
  if (s.kind === 'sandbox') state.options.sandbox = true;
}

/** Rescues start on 1 January of their year. */
export const rescueStart = (s: GoalScenario): SimTime => simTime(s.startYear ?? 2026, 1, 1);

// ─── Measuring ────────────────────────────────────────────────────────────────

function margin12(state: GameState, airline: Airline): number | null {
  const months = (state.finance[airline.id]?.months ?? []).slice(-12);
  const revenue = months.reduce((s, m) => s + m.lines.revenue, 0);
  if (revenue <= 0) return null;
  return (100 * months.reduce((s, m) => s + m.lines.revenue - pnlCosts(m.lines), 0)) / revenue;
}

const ownRoutes = (state: GameState, airline: Airline) => Object.values(state.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight);

/** Weekly departures from airports in a country: the player's and the biggest low-cost rival's. */
export function countryDepartures(state: GameState, world: EngineWorld, airline: Airline, country: string): { mine: number; rival: number; rivalName: string } {
  const inCountry = (id: string) => world.airportById.get(id)?.country === country;
  let mine = 0;
  for (const route of ownRoutes(state, airline)) {
    for (const pair of pairsOfRoute(state, route.id)) {
      const d = dayCount(pair.days);
      if (inCountry(route.originId)) mine += d;
      if (inCountry(route.destinationId)) mine += d;
    }
  }
  let rival = 0;
  let rivalName = '';
  const real = world.realAirlines;
  for (const a of real?.byId.values() ?? []) {
    if (a.model !== 'lowcost' || state.ai.airlines[a.id]?.status === 'bankrupt' || state.ai.airlines[a.id]?.status === 'player') continue;
    let n = 0;
    for (const r of real!.routesOf(a.id)) {
      if (r.charter) continue;
      if (inCountry(r.a)) n += r.weeklyAB ?? 3;
      if (inCountry(r.b)) n += r.weeklyBA ?? 3;
    }
    if (n > rival) {
      rival = n;
      rivalName = a.name;
    }
  }
  return { mine, rival, rivalName };
}

/** The value of a goal's measure now. */
export function measureGoal(state: GameState, world: EngineWorld, airline: Airline, metric: GoalMetric): number | null {
  const hub = world.airportById.get(airline.hubId);
  switch (metric) {
    case 'survive':
      return airline.bankruptAt || state.dismissed ? 0 : 1;
    case 'margin':
      return margin12(state, airline);
    case 'longHaul':
      return ownRoutes(state, airline).filter((r) => {
        const a = world.airportById.get(r.originId);
        const b = world.airportById.get(r.destinationId);
        return r.originId === airline.hubId && a && b && distanceKm(a, b) > 4000;
      }).length;
    case 'transfers': {
      const week = state.finance[airline.id]?.history.at(-1);
      return week ? Math.round(Object.values(week.routes).reduce((s, r) => s + (r.transfer ?? 0), 0)) : 0;
    }
    case 'fleet':
      return Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'active').length;
    case 'routes':
      return ownRoutes(state, airline).length;
    case 'countryShare': {
      if (!hub) return null;
      const d = countryDepartures(state, world, airline, hub.country);
      return d.rival ? Math.round((100 * d.mine) / d.rival) : d.mine ? 100 : 0;
    }
  }
}

/** The level a value reaches: 0 none, 1 bronze, 2 silver, 3 gold. */
export function levelOf(goal: Goal, value: number | null): Medal {
  if (goal.metric === 'survive') return value ? 3 : 0;
  if (value === null) return 0;
  return (goal.levels.filter((l) => value >= l).length as Medal);
}

export interface GoalView {
  scenario: GoalScenario;
  deadline?: SimTime;
  goals: { goal: Goal; value: number | null; level: Medal }[];
  /** Medal if the deadline were today (the lowest level of all goals). */
  medal: Medal;
  result?: { medal: Medal; at: SimTime };
}

export function goalView(state: GameState, world: EngineWorld): GoalView | null {
  const g = state.goal;
  const s = g && goalScenario(g.id);
  const airline = goalAirline(state);
  if (!g || !s || !airline) return null;
  const goals = s.goals.map((goal) => {
    const value = measureGoal(state, world, airline, goal.metric);
    return { goal, value, level: levelOf(goal, value) };
  });
  const medal = (goals.length ? Math.min(...goals.map((x) => x.level)) : 0) as Medal;
  return { scenario: s, ...(g.deadline ? { deadline: g.deadline } : {}), goals, medal, ...(g.result ? { result: g.result } : {}) };
}

// ─── Daily ────────────────────────────────────────────────────────────────────

/** Daily: the sandbox's owners top up the cash; at the deadline (or bankruptcy) the medal is awarded. */
export function goalDailyStep(state: GameState, world: EngineWorld): void {
  const g = state.goal;
  if (!g) return;
  const airline = goalAirline(state);
  if (!airline) return;
  if (state.options.sandbox) {
    const floor = convert(money(SANDBOX.floorEur, 'EUR'), airline.currency, state.fx).amount;
    if (airline.cash.amount < floor) book(state, airline.id, 'capital', money(2 * floor - airline.cash.amount, airline.currency));
    return;
  }
  if (g.result) return;
  const failed = !!airline.bankruptAt;
  if (!failed && (!g.deadline || state.time < g.deadline)) return;
  const view = goalView(state, world);
  if (!view) return;
  const medal = failed ? 0 : view.medal;
  g.result = { medal, at: state.time };
  const career = (state.career ??= { jobs: [], wealthEur: 0 });
  (career.medals ??= []).push({ scenario: g.id, medal, at: state.time, airline: airline.name });
  postMessage(state, { airlineId: airline.id, kind: 'scenarioResult', level: medal ? 'info' : 'warning', params: { scenario: g.id, medal, year: yearOf(state.time) } });
}

/** A dismissed CEO's scenario ends without a medal (the game stands still then). */
export function goalOnDismissal(state: GameState): void {
  const g = state.goal;
  const airline = goalAirline(state);
  if (!g || g.result || !airline || state.options.sandbox) return;
  g.result = { medal: 0, at: state.time };
  const career = (state.career ??= { jobs: [], wealthEur: 0 });
  (career.medals ??= []).push({ scenario: g.id, medal: 0, at: state.time, airline: airline.name });
}

export const deadlineDate = (g: { deadline?: SimTime }) => (g.deadline ? toDate(g.deadline) : null);
