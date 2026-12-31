// Yearly goals and budgets (2026-12-23): in mid-October the heads of department hand in a goal each for the coming year and
// finance a plan of revenue and costs; the CEO sets how ambitious each goal is and approves by mid-December. Through the
// year the goals are measured against the same months of the year before; with the annual report the heads are judged:
// bonus, nothing, or a missed year. In between the CEO can warn a head who is far behind.
import { traitsOf } from './careers';
import { AGAINST_GOAL } from '../data/directions';
import { BUDGET, GOALS, ruleOf, type GoalRule, type Ambition, type GoalKind } from '../data/budget';
import { DEPARTMENTS, type Department } from '../data/managers';
import { book, postMessage } from './core';
import { priceLevelAt } from './era';
import { sumPeriods, type PnlPeriod } from './finance';
import { bookPnl } from './fleet';
import { salaryUsdNow } from './managers';
import { money } from './money';
import { otherRevenue, pnlCosts, type Airline, type Budget, type BudgetGoal, type GameState, type Manager, type PnlLines, type RouteStats } from './state';
import { unit } from './hash';
import { MINUTES_PER_DAY, simTime, toDate, type SimTime } from './time';
import type { EngineWorld } from './world';
import { conditionsOf } from './worldEvents';

const DAY = MINUTES_PER_DAY;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const monthStart = (year: number, month: number): SimTime => simTime(year, month + 1, 1);
const keyOf = (start: SimTime) => toDate(start).toISOString().slice(0, 7);

// ─── Measuring ──────────────────────────────────────────────────────────────────

const sum = (p: PnlPeriod, f: (r: RouteStats) => number | undefined) => Object.values(p.routes).reduce((n, r) => n + (f(r) ?? 0), 0);
const per = (a: number, b: number) => (b > 0 ? a / b : null);

/** Costs without one-offs (aircraft sales, stakes, manufacturers' payments): nobody plans those a year ahead. */
export const runningCosts = (l: PnlLines): number => pnlCosts(l) - l.disposals - (l.investments ?? 0) - (l.manufacturer ?? 0);

/** A goal's figure over some months of the accounts (money in the book currency; null without data). */
export function goalFigure(state: GameState, airline: Airline, kind: GoalKind, months: readonly PnlPeriod[]): number | null {
  if (!months.length) return null;
  const p = sumPeriods(months[0]!.start, months);
  const l = p.lines;
  const ask = () => seatKm(state, months);
  switch (kind) {
    case 'routeMargin': {
      const revenue = sum(p, (r) => r.revenue);
      return per(revenue - sum(p, (r) => r.directCosts), revenue);
    }
    // Per 100 seat-km, so the amounts can be read.
    case 'rask':
      return per((l.revenue - (l.cargo ?? 0) - (l.charter ?? 0) - otherRevenue(l)) * 100, ask());
    case 'aircraftCost':
      return per((l.lease + (l.depreciation ?? 0)) * 100, ask());
    case 'charter':
      return (l.charter ?? 0) > 0 ? l.charter! / months.length : null;
    case 'cargoPerFlight':
      return (l.cargo ?? 0) > 0 ? per(l.cargo!, sum(p, (r) => r.flights)) : null;
    case 'maintPerHour':
      return per(l.maintenance, sum(p, (r) => r.blockHours));
    case 'crewPerHour':
      return per(l.crew, sum(p, (r) => r.blockHours));
    case 'crewShare':
      return per(l.crew, l.revenue);
    case 'safety': {
      const to = months.at(-1)!.start + 32 * DAY;
      const list = (airline.safety?.months ?? []).filter((h) => h.start >= months[0]!.start && h.start < to);
      return list.length ? list.reduce((n, h) => n + h.level, 0) / list.length : (airline.safety?.level ?? null);
    }
    case 'onTime':
      return per(sum(p, (r) => r.onTime), sum(p, (r) => r.opsFlights));
    case 'margin':
      return per(l.revenue - runningCosts(l), l.revenue);
    case 'brand': {
      const to = months.at(-1)!.start + 31 * DAY;
      const list = (state.reputation[airline.id]?.history ?? []).filter((h) => h.start >= months[0]!.start && h.start < to);
      return list.length ? list.reduce((n, h) => n + h.score, 0) / list.length : (state.reputation[airline.id]?.score ?? null);
    }
  }
}

/** What the market did to a goal between two sets of months: fares follow the fuel price, travellers the economy. */
interface Outside {
  fares: number;
  demand: number;
  prices: number;
  /** Average flight length against last year's: short flights earn (and cost) more per seat-km. */
  stage: number;
  /** Seat-km a month against before: new flights fill at lower fares at first. */
  growth: number;
}
const SAME: Outside = { fares: 1, demand: 1, prices: 1, stage: 1, growth: 1 };
const seatKm = (state: GameState, months: readonly PnlPeriod[]) => months.reduce((n, m) => n + Object.entries(m.routes).reduce((x, [id, r]) => x + (r.ask ?? r.seats * (state.routes[id]?.distanceKm ?? 0)), 0), 0);
const stageKm = (state: GameState, months: readonly PnlPeriod[]) => per(seatKm(state, months), months.reduce((n, m) => n + sum(m, (r) => r.seats), 0));
function outside(state: GameState, airline: Airline, now: readonly PnlPeriod[], before: readonly PnlPeriod[]): Outside {
  const log = airline.mgmt?.market ?? {};
  const mean = (list: readonly PnlPeriod[], i: 0 | 1) => {
    const v = list.map((m) => log[keyOf(m.start)]?.[i]).filter((x): x is number => x !== undefined);
    return v.length === list.length && v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const ratio = (i: 0 | 1) => {
    const [a, b] = [mean(now, i), mean(before, i)];
    return a !== null && b ? a / b : 1;
  };
  return { fares: ratio(0), demand: ratio(1), prices: priceLevelAt(now[0]!.start) / priceLevelAt(before[0]!.start), stage: (stageKm(state, now) ?? 1) / (stageKm(state, before) ?? 1), growth: (seatKm(state, now) / now.length || 1) / (seatKm(state, before) / before.length || 1) };
}
function corrected(kind: GoalKind, base: number, o: Outside): number {
  // Travellers missing in a recession or crisis cost revenue at almost unchanged costs.
  const revenue = o.demand ** 0.6;
  switch (kind) {
    case 'rask':
      // (Airlines compare unit revenue "stage-length adjusted", usually with the square root.)
      return (base * o.fares ** 0.7 * o.prices * revenue) / Math.sqrt(o.stage) / Math.max(1, o.growth) ** 0.1;
    case 'routeMargin':
    case 'margin':
      return base + 0.7 * (revenue - 1);
    case 'crewShare':
      return base / revenue / o.fares ** 0.7 / Math.max(1, o.growth) ** 0.1;
    case 'charter':
      return base * o.prices * o.demand;
    case 'cargoPerFlight':
      return base * o.prices * o.demand * o.stage;
    case 'aircraftCost':
      return (base * o.prices) / revenue / o.stage ** 0.3;
    case 'maintPerHour':
      return base * o.prices;
    // Standby crews, trainers and managers spread over more flying.
    case 'crewPerHour':
      return (base * o.prices) / Math.max(1, o.growth) ** 0.2;
    default:
      return base;
  }
}

/** Notes the month that just ended: the level fares had through the fuel price, and demand on the airline's routes. */
function noteMarket(state: GameState, world: EngineWorld, airline: Airline): void {
  const start = monthStart(toDate(state.time - DAY).getUTCFullYear(), toDate(state.time - DAY).getUTCMonth());
  const c = conditionsOf(state, world);
  const fuel = (state.world?.fuelHistory ?? []).filter(([at]) => at >= start && at < state.time).map(([, x]) => x);
  const spot = (fuel.length ? fuel.reduce((a, b) => a + b, 0) / fuel.length : c.fuelSpot) / c.levels.prices;
  let demand = 0;
  let n = 0;
  for (const r of Object.values(state.routes)) {
    const [a, b] = [world.airportById.get(r.originId), world.airportById.get(r.destinationId)];
    if (r.airlineId !== airline.id || !a || !b) continue;
    demand += 0.4 * c.demand(a, b, 'business') + 0.6 * c.demand(a, b, 'leisure');
    n++;
  }
  const log = (airline.mgmt!.market ??= {});
  log[keyOf(start)] = [Math.round((1 + 0.35 * (spot / 2.2 - 1)) * 1000) / 1000, Math.round((n ? demand / n : 1) * 1000) / 1000];
  for (const k of Object.keys(log).sort().slice(0, -40)) delete log[k];
}

export interface GoalState {
  /** Months of the year counted so far. */
  months: number;
  actual: number;
  /** Last year's figure for the same months (corrected for the market), and the goal. */
  before: number;
  target: number;
  /** 1 = goal met, 0 = far below, up to 1.5. */
  score: number;
}

const shifted = (r: GoalRule, base: number, steps: number): number => {
  const by = steps * r.step * (r.up ? 1 : -1);
  return r.scale === 'abs' ? base + by : base * (1 + by);
};
/** A goal's distance from last year, in steps, with the CEO's ambition. */
export const stepsOf = (g: Pick<BudgetGoal, 'steps' | 'ambition' | 'eased'>): number => g.steps + BUDGET.shift[g.ambition] - (g.eased ? 1 : 0);
/** The goal as first agreed: from the last 12 months before the budget. */
export const goalTarget = (g: BudgetGoal): number => shifted(ruleOf(g), g.base, stepsOf(g));

/** Where a head stands: the year's finished months against the same months of last year. */
export function goalState(state: GameState, airline: Airline, budget: Budget, g: BudgetGoal, until = 12): GoalState | null {
  const all = state.finance[airline.id]?.months ?? [];
  const head = airline.mgmt?.heads[g.dept];
  // A head hired during the year answers for their own months.
  const from = head?.hiredAt && head.id === g.managerId ? Math.max(monthStart(budget.year, 0), head.hiredAt) : monthStart(budget.year, 0);
  const now = all.filter((m) => m.start >= from && m.start < monthStart(budget.year, until));
  if (!now.length) return null;
  const { kind, up, scale, step } = ruleOf(g);
  const actual = goalFigure(state, airline, kind, now);
  if (actual === null) return null;
  const starts = new Set(now.map((m) => { const d = toDate(m.start); return monthStart(d.getUTCFullYear() - 1, d.getUTCMonth()); }));
  const old = all.filter((m) => starts.has(m.start));
  // The brand doesn't change with the seasons; the other figures need the same months.
  // (Nor do months say much in which a young airline was half its size.)
  const [flownNow, flownOld] = [seatKm(state, now), seatKm(state, old)];
  const steady = kind === 'brand' || kind === 'safety';
  const last = !steady && old.length === now.length && flownOld >= 0.5 * flownNow ? goalFigure(state, airline, kind, old) : null;
  const year = all.filter((m) => m.start < budget.proposedAt - 25 * DAY).slice(-12);
  const before = corrected(kind, last ?? g.base, last !== null ? outside(state, airline, now, old) : year.length ? outside(state, airline, now, year) : SAME);
  const target = shifted(ruleOf(g), before, stepsOf(g));
  // An airline that changes a lot is harder to plan: more room either way.
  const size = (scale === 'abs' ? step : Math.abs(before) * step) * (last === null && !steady ? 2.5 : 1 + 2 * Math.min(1, flownOld > 0 ? Math.abs(flownNow / flownOld - 1) : 0));
  // A few months say little yet: until half a year is in, the score stays closer to the goal.
  const sure = Math.min(1, now.length / 6);
  const score = size > 0 ? 1 + (clamp(1 + ((actual - target) * (up ? 1 : -1)) / (size * BUDGET.scoreSteps), 0, BUDGET.scoreMax) - 1) * sure : 1;
  return { months: now.length, actual, before, target, score };
}

// ─── The budget round ───────────────────────────────────────────────────────────

export const budgetOf = (airline: Airline | undefined, year: number): Budget | undefined => airline?.mgmt?.budgets?.find((b) => b.year === year);
/** The budget waiting for the CEO. */
export const openBudget = (airline: Airline): Budget | undefined => airline.mgmt?.budgets?.find((b) => b.approvedAt === undefined);

/** What a head would sign for: about half a normal year's step, some careful, some optimistic. */
function ownGoal(state: GameState, airline: Airline, m: Manager, year: number, base: number): BudgetGoal {
  const seed = `${state.seed}|budget|${airline.id}|${year}|${m.id}`;
  const { style, attitude } = traitsOf(m);
  const drive = (attitude === 'ambitious' ? 0.2 : 0) + (style === 'bold' ? 0.12 : style === 'careful' ? -0.15 : 0);
  const steps = Math.round(clamp(drive + 0.1 + 0.9 * (unit(seed) + unit(`${seed}|b`)) / 2 + (unit(`${seed}|c`) - 0.5) * 0.5, 0, 1.2) * 20) / 20;
  const finance = airline.mgmt!.heads.finance;
  // Finance says how demanding that is; a weak head of finance is sometimes wrong.
  let view: BudgetGoal['view'];
  if (finance && m.dept !== 'finance') {
    const seen = steps + (unit(`${seed}|view`) - 0.5) * (6 - finance.skill) * 0.25;
    view = seen < 0.35 ? 'easy' : seen > 0.75 ? 'hard' : 'fair';
  }
  const to = airline.mgmt!.directions?.[m.dept]?.to;
  return { dept: m.dept, kind: GOALS[m.dept].kind, managerId: m.id, name: m.name, base, steps, ambition: 'agreed', ...(view ? { view } : {}), ...(to && AGAINST_GOAL.has(`${m.dept}|${to}`) ? { eased: true } : {}) };
}

export function proposeBudget(state: GameState, airline: Airline, year: number): Budget | null {
  const mg = airline.mgmt;
  const months = state.finance[airline.id]?.months ?? [];
  if (!mg || months.length < BUDGET.minMonths || budgetOf(airline, year)) return null;
  const last = months.slice(-12);
  const goals: BudgetGoal[] = [];
  for (const dept of DEPARTMENTS) {
    const m = mg.heads[dept];
    const base = m ? goalFigure(state, airline, GOALS[dept].kind, last) : null;
    if (m && base !== null) goals.push(ownGoal(state, airline, m, year, base));
  }
  if (!goals.length) return null;
  const budget: Budget = { year, proposedAt: state.time, goals, plan: companyPlan(state, months) };
  mg.budgets = [...(mg.budgets ?? []), budget].slice(-6);
  return budget;
}

/** Finance's plan: each quarter like the last one of its kind, grown (or shrunk) as the airline does now. */
function companyPlan(state: GameState, months: readonly PnlPeriod[]): Budget['plan'] {
  const ask = (m: PnlPeriod) => seatKm(state, [m]);
  const recent = months.slice(-3);
  const same = recent.map((m) => months.find((x) => { const [a, b] = [toDate(m.start), toDate(x.start)]; return b.getUTCMonth() === a.getUTCMonth() && b.getUTCFullYear() === a.getUTCFullYear() - 1; }));
  const [now, old] = [recent.reduce((n, m) => n + ask(m), 0), same.reduce((n, m) => n + (m ? ask(m) : 0), 0)];
  const growth = same.every(Boolean) && old > 0 ? clamp(1 + (now / old - 1) / 2, 0.85, 1.3) : 1;
  // Months in which a young airline hardly flew say nothing about next year: the mean of the others stands in.
  const flown = now / Math.max(1, recent.length);
  const last = months.slice(-12).filter((m) => ask(m) >= 0.5 * flown);
  const mean = (f: (m: PnlPeriod) => number) => last.reduce((n, m) => n + f(m), 0) / Math.max(1, last.length);
  const month = (i: number, f: (m: PnlPeriod) => number) => {
    const m = last.find((x) => toDate(x.start).getUTCMonth() === i);
    return m ? f(m) : mean(f);
  };
  const quarter = (q: number, f: (m: PnlPeriod) => number) => Math.round([0, 1, 2].reduce((n, i) => n + month(q * 3 + i, f), 0) * growth);
  return { revenue: [0, 1, 2, 3].map((q) => quarter(q, (m) => m.lines.revenue)), costs: [0, 1, 2, 3].map((q) => quarter(q, (m) => runningCosts(m.lines))) };
}

export type BudgetError = 'noBudget' | 'delegationInvalid' | 'noManager' | 'warnedAlready' | 'warnNoReason';

export function setAmbition(airline: Airline, dept: Department, ambition: Ambition): BudgetError | null {
  const g = openBudget(airline)?.goals.find((x) => x.dept === dept);
  if (!g) return 'noBudget';
  if (!(ambition in BUDGET.shift)) return 'delegationInvalid';
  g.ambition = ambition;
  return null;
}

export function approveBudget(state: GameState, airline: Airline): BudgetError | null {
  const b = openBudget(airline);
  if (!b) return 'noBudget';
  b.approvedAt = state.time;
  return null;
}

/** The last score a head's goal was noted with this year (quarterly), and the one before. */
export const lastScores = (g: BudgetGoal): number[] => (g.quarters ?? []).filter((x): x is number => x !== null);

/** The goal a head answers for now (approved, in its year). */
export function currentGoal(state: GameState, airline: Airline, dept: Department): { budget: Budget; goal: BudgetGoal } | null {
  const budget = budgetOf(airline, toDate(state.time).getUTCFullYear());
  const goal = budget?.approvedAt !== undefined ? budget.goals.find((g) => g.dept === dept) : undefined;
  return budget && goal ? { budget, goal } : null;
}

/** Whether a head is far behind: at the last quarter's count, or in last year's review. */
export function farBehind(state: GameState, airline: Airline, dept: Department): boolean {
  const m = airline.mgmt?.heads[dept];
  const list = (airline.mgmt?.budgets ?? []).filter((b) => b.approvedAt !== undefined && b.year >= toDate(state.time).getUTCFullYear() - 1);
  for (const b of [...list].reverse()) {
    const g = b.goals.find((x) => x.dept === dept);
    if (!m || !g || g.managerId !== m.id) continue;
    const score = g.score ?? lastScores(g).at(-1);
    if (score !== undefined) return score < BUDGET.bonusFrom;
  }
  return false;
}

export const isWarned = (m: Manager | undefined, time: SimTime): boolean => m?.warnedAt !== undefined && time - m.warnedAt < BUDGET.warning.days * DAY;

/** A formal warning: they try harder, some leave on their own, and dismissal later costs less if nothing changes. */
export function warnManager(state: GameState, airline: Airline, dept: Department): BudgetError | null {
  const m = airline.mgmt?.heads[dept];
  if (!m) return 'noManager';
  if (isWarned(m, state.time)) return 'warnedAlready';
  if (!farBehind(state, airline, dept)) return 'warnNoReason';
  m.warnedAt = state.time;
  m.focus = BUDGET.warning.focus;
  m.restless = BUDGET.warning.restless;
  return null;
}

/** Months of salary owed on dismissal: fewer for a head who was warned and is still far behind. */
export function severanceMonths(state: GameState, airline: Airline, m: Manager, usual: number): number {
  if (m.acting) return 0;
  if (m.notice) return 0;
  return isWarned(m, state.time) && state.time - m.warnedAt! >= BUDGET.warning.graceDays * DAY && farBehind(state, airline, m.dept) ? BUDGET.warning.severanceMonths : usual;
}

/** The year is over and the annual report is out: scores, bonuses, and what the heads make of it. */
export function settleBudget(state: GameState, world: EngineWorld, airline: Airline, b: Budget): void {
  b.settledAt = state.time;
  let [met, missed, bonus] = [0, 0, 0];
  for (const g of b.goals) {
    const m = airline.mgmt!.heads[g.dept];
    if (!m || m.id !== g.managerId) continue;
    const s = goalState(state, airline, b, g);
    if (!s) continue;
    g.score = Math.round(s.score * 100) / 100;
    g.actual = s.actual;
    g.target = s.target;
    if (s.months < BUDGET.minTenure) continue;
    if (g.score >= BUDGET.bonusFrom) {
      const usd = salaryUsdNow(world, airline, m, state.time) * BUDGET.bonus[g.ambition] * g.score * (s.months / 12);
      g.bonus = -book(state, airline.id, 'management', money(-Math.round(usd), 'USD')).amount;
      bookPnl(state, airline.id, 'overhead', g.bonus);
      bonus += g.bonus;
    }
    if (g.score >= 1) met++;
    if (g.score < BUDGET.missed) missed++;
    m.restless = g.score >= 1 ? BUDGET.restless.good : g.score < BUDGET.missed ? BUDGET.restless.bad : 1;
    if (g.score >= 0.8) delete m.warnedAt;
  }
  postMessage(state, { airlineId: airline.id, kind: 'yearReview', level: missed ? 'caution' : 'info', params: { year: b.year, met, count: b.goals.length, missed, amount: Math.round(bonus), currency: airline.currency } });
}

/** Daily, after the month is filed and the reports are in. */
export function budgetDailyStep(state: GameState, world: EngineWorld): void {
  if (state.dismissed) return;
  const date = toDate(state.time);
  const [year, month, day] = [date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()];
  for (const airline of Object.values(state.airlines)) {
    const mg = airline.mgmt;
    if (airline.controller !== 'human' || !mg) continue;
    if (day === 1) noteMarket(state, world, airline);
    if (month === BUDGET.proposed.month && day === BUDGET.proposed.day) {
      const b = proposeBudget(state, airline, year + 1);
      if (b) postMessage(state, { airlineId: airline.id, kind: 'budgetProposed', level: 'info', params: { year: b.year, count: b.goals.length, at: simTime(year, BUDGET.approved.month + 1, BUDGET.approved.day) } });
    }
    const open = openBudget(airline);
    if (open && state.time >= simTime(open.year - 1, BUDGET.approved.month + 1, BUDGET.approved.day)) {
      open.approvedAt = state.time;
      postMessage(state, { airlineId: airline.id, kind: 'budgetApproved', level: 'info', params: { year: open.year } });
    }
    const now = budgetOf(airline, year);
    // The new year: goals (and any warning) set how hard the heads try.
    if (now && month === 0 && day === 1) {
      for (const g of now.goals) {
        const m = mg.heads[g.dept];
        if (m && m.id === g.managerId && !isWarned(m, state.time)) m.focus = BUDGET.focus[g.ambition];
      }
    }
    // A new head takes over the department's goal.
    for (const g of now?.goals ?? []) {
      const m = mg.heads[g.dept];
      if (!m || m.id === g.managerId) continue;
      Object.assign(g, { managerId: m.id, name: m.name, quarters: [] });
      m.focus = BUDGET.focus[g.ambition];
    }
    // Every quarter's count (the fourth is the year's review).
    if (day === 1 && month % 3 === 0) {
      const counted = budgetOf(airline, month === 0 ? year - 1 : year);
      const q = month === 0 ? 3 : month / 3 - 1;
      for (const g of counted?.approvedAt !== undefined && counted.settledAt === undefined ? counted.goals : []) {
        const s = goalState(state, airline, counted!, g, (q + 1) * 3);
        (g.quarters ??= [])[q] = s && mg.heads[g.dept]?.id === g.managerId ? Math.round(s.score * 100) / 100 : null;
      }
    }
    for (const b of mg.budgets ?? []) {
      if (b.year >= year || b.settledAt !== undefined) continue;
      const report = airline.reports?.find((r) => r.year === b.year && r.quarter === 4);
      if (report?.ready || state.time >= simTime(b.year + 1, 3, 15)) settleBudget(state, world, airline, b);
    }
  }
}
