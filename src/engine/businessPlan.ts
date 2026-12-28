// The business plan (2026-12-27): where the CEO wants the airline to be in one to three years, how it goes against that,
// and what holds it back. The heads of department work towards it (planGoals.ts: network, fleet); nothing is given for
// free: the plan changes which of their honest forecasts the heads bring, never the forecasts.
import { AMBITION_FACTOR, BUSINESS_PLAN, GROWTH_GOALS, MARGIN_CAP, normalStep, PLAN_GOALS, type Ambition, type PlanGoalKind } from '../data/businessPlan';
import { FLEET_PLAN } from '../data/fleetPlanning';
import { getAircraftType, isFreighter } from '../data/aircraft';
import { acmiContractOf } from './charter';
import { boardEvent, playerControls } from './board';
import { postMessage } from './core';
import { crisisFreeze } from './crisis';
import { distanceKm } from './geo';
import { headsOf } from './managers';
import { convert } from './money';
import { helpsPlan } from './planGoals';
import { waitingRoutes } from './routeStart';
import { pairsOfAircraft } from './schedule';
import { marketDestinations, seatMarket } from './seatMarket';
import { pnlCosts, type Airline, type BusinessPlan, type GameState, type PlanGoal } from './state';
import { addMonths, MINUTES_PER_DAY as DAY, toDate, type SimTime } from './time';
import type { EngineWorld } from './world';
import { conditionsOf } from './worldEvents';

export type PlanError = 'planGoals' | 'planTarget' | 'planYears' | 'noPlan';
export type PlanStatus = 'reached' | 'ahead' | 'onTrack' | 'behind';

const ownRoutes = (state: GameState, airline: Airline) => Object.values(state.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight);
const activeFleet = (state: GameState, airline: Airline) => Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'active');

/** A goal's figure today; null when it can't be measured yet (margin in the first months). Margin and share in percent. */
export function measurePlan(state: GameState, world: EngineWorld, airline: Airline, kind: PlanGoalKind): number | null {
  switch (kind) {
    case 'fleet':
      return activeFleet(state, airline).length;
    case 'destinations': {
      // Every airport besides the hub: a city stays a destination when it becomes a base.
      const served = new Set<string>();
      for (const r of ownRoutes(state, airline)) for (const id of [r.originId, r.destinationId]) if (id !== airline.hubId) served.add(id);
      return served.size;
    }
    case 'longHaul':
      return ownRoutes(state, airline).filter((r) => {
        const [a, b] = [world.airportById.get(r.originId), world.airportById.get(r.destinationId)];
        return !!a && !!b && distanceKm(a, b) > BUSINESS_PLAN.longHaulKm;
      }).length;
    case 'hubShare': {
      const hub = world.airportById.get(airline.hubId);
      if (!hub) return null;
      const conditions = conditionsOf(state, world);
      let mine = 0;
      let all = 0;
      for (const d of marketDestinations(state, world, hub, { unflown: 0 })) {
        for (const s of seatMarket(state, world, airline.id, hub, d, { conditions }).suppliers) {
          all += s.seats;
          if (s.kind === 'own') mine += s.seats;
        }
      }
      return all > 0 ? Math.round((1000 * mine) / all) / 10 : 0;
    }
    case 'margin': {
      const months = (state.finance[airline.id]?.months ?? []).slice(-12);
      const revenue = months.reduce((n, m) => n + m.lines.revenue, 0);
      if (months.length < 3 || revenue <= 0) return null;
      return Math.round((1000 * months.reduce((n, m) => n + m.lines.revenue - pnlCosts(m.lines), 0)) / revenue) / 10;
    }
    case 'bases':
      return airline.bases?.length ?? 0;
  }
}

const whole = (kind: PlanGoalKind) => kind !== 'margin' && kind !== 'hubShare';

/** A target this ambition would set over some years. */
export function suggestTarget(kind: PlanGoalKind, from: number, years: number, ambition: Ambition): number {
  const raw = from + normalStep(kind, from) * years * AMBITION_FACTOR[ambition];
  if (kind === 'margin') return Math.max(Math.round(from) + 1, Math.min(MARGIN_CAP, Math.round(raw)));
  if (kind === 'hubShare') return Math.max(Math.round(from) + 1, Math.min(90, Math.round(raw)));
  return Math.max(from + 1, Math.round(raw));
}

/** How demanding a target is: 1 = what a well-run airline of this size manages. */
export const demand = (kind: PlanGoalKind, from: number, target: number, years: number): number => (target - from) / Math.max(0.1, normalStep(kind, from) * years);

/** What a set of goals would need, roughly (shown before deciding): aircraft beyond today's and their monthly rent. */
export function planNeeds(state: GameState, world: EngineWorld, airline: Airline, goals: readonly { kind: PlanGoalKind; from: number; target: number }[]): { aircraft: number; coming: number; pilots: number; rentUsd: number | null; long: number } {
  const fleet = activeFleet(state, airline).filter((a) => !isFreighter(getAircraftType(a.typeId)));
  // Orders for the 2030s don't help a plan of at most three years (2026-12-28).
  const coming = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'delivering' && !a.plan?.replaces && a.deliveryAt - state.time <= 3 * 365 * DAY).length;
  const gap = (k: PlanGoalKind) => Math.max(0, goals.filter((g) => g.kind === k).map((g) => g.target - g.from)[0] ?? 0);
  const perPlane = Math.max(2, Math.min(6, (measurePlan(state, world, airline, 'destinations') ?? 0) / Math.max(1, fleet.length)));
  // A long-haul route flown most days keeps about one aircraft busy; a base starts with one.
  const long = gap('longHaul');
  const aircraft = Math.max(gap('fleet'), Math.ceil(Math.max(0, gap('destinations') - long) / perPlane) + long + gap('bases'));
  const own = new Set(fleet.map((a) => getAircraftType(a.typeId).category));
  const rents = state.market.offers
    .filter((o) => !isFreighter(getAircraftType(o.typeId)) && (!own.size || own.has(getAircraftType(o.typeId).category)))
    .map((o) => convert(o.monthlyRent, 'USD', state.fx).amount)
    .sort((a, b) => a - b);
  return { aircraft, coming, pilots: Math.round((aircraft - long) * 11 + long * 18), rentUsd: rents.length ? rents[Math.floor(rents.length / 2)]! * aircraft : null, long };
}

// ─── Setting it ──────────────────────────────────────────────────────────────

export function setPlan(state: GameState, world: EngineWorld, airline: Airline, wanted: readonly { kind: PlanGoalKind; target: number }[], years: number): PlanError | null {
  if (!(BUSINESS_PLAN.years as readonly number[]).includes(years)) return 'planYears';
  if (!wanted.length || wanted.length > BUSINESS_PLAN.maxGoals || new Set(wanted.map((g) => g.kind)).size !== wanted.length || wanted.some((g) => !PLAN_GOALS.includes(g.kind))) return 'planGoals';
  const goals: PlanGoal[] = [];
  for (const { kind, target } of wanted) {
    const from = measurePlan(state, world, airline, kind) ?? 0;
    if (!Number.isFinite(target) || target <= from || (whole(kind) && !Number.isInteger(target)) || (!whole(kind) && target > 100)) return 'planTarget';
    goals.push({ kind, from, target });
  }
  const strategy = (airline.strategy ??= { past: [] });
  // A more demanding plan with the same goals isn't giving up: no loss of trust (2026-12-28).
  const old = strategy.now;
  const higher = !!old && old.goals.every((g) => (goals.find((x) => x.kind === g.kind)?.target ?? -Infinity) >= g.target);
  if (old) drop(state, airline, higher);
  strategy.now = { startedAt: state.time, until: addMonths(state.time, 12 * years), goals, checks: [{ at: state.time, values: Object.fromEntries(goals.map((g) => [g.kind, g.from])) }] };
  return null;
}

/** Ends the running plan before its time (a new one replaces it, or the CEO drops it). */
function drop(state: GameState, airline: Airline, higher = false): void {
  const now = airline.strategy!.now!;
  // Changed soon after setting it, or everything already reached: nobody minds.
  const free = higher || state.time - now.startedAt <= BUSINESS_PLAN.freeChangeDays * DAY || now.goals.every((g) => g.reachedAt !== undefined);
  if (!free) {
    if (!playerControls(airline)) boardEvent(state, airline, 'planDropped', BUSINESS_PLAN.points.dropped);
    file(airline, { ...now, ended: { at: state.time, met: now.goals.filter((g) => g.reachedAt !== undefined).length, dropped: true } });
  }
  delete airline.strategy!.now;
}

export function dropPlan(state: GameState, airline: Airline): PlanError | null {
  if (!airline.strategy?.now) return 'noPlan';
  drop(state, airline);
  return null;
}

function file(airline: Airline, plan: BusinessPlan): void {
  airline.strategy!.past.push(plan);
  if (airline.strategy!.past.length > 8) airline.strategy!.past.shift();
}

// ─── Progress ────────────────────────────────────────────────────────────────

/** Where the goal should stand at a time on a straight line from the start to the target. */
export function expectedAt(plan: BusinessPlan, goal: PlanGoal, at: SimTime): number {
  return goal.from + (goal.target - goal.from) * Math.min(1, Math.max(0, (at - plan.startedAt) / (plan.until - plan.startedAt)));
}

export function statusOf(plan: BusinessPlan, goal: PlanGoal, value: number | null, at: SimTime): PlanStatus {
  if (value === null) return 'onTrack';
  if (value >= goal.target) return 'reached';
  const time = (at - plan.startedAt) / (plan.until - plan.startedAt);
  const way = (value - goal.from) / (goal.target - goal.from);
  if (way >= time + BUSINESS_PLAN.ahead) return 'ahead';
  return time > BUSINESS_PLAN.grace && way < time - BUSINESS_PLAN.behind ? 'behind' : 'onTrack';
}

/** Goals behind at the last monthly check (cheap: nothing is measured). */
export function behindGoals(airline: Airline): PlanGoalKind[] {
  const plan = airline.strategy?.now;
  const last = plan?.checks.at(-1);
  if (!plan || !last) return [];
  return plan.goals.filter((g) => statusOf(plan, g, last.values[g.kind] ?? null, last.at) === 'behind').map((g) => g.kind);
}

export type BlockerKey = 'crisis' | 'young' | 'losing' | 'noHead' | 'waiting' | 'direction' | 'idle' | 'crews' | 'cash' | 'nothingPays' | 'late' | 'coming' | 'noLongRange' | 'longNoPay' | 'longNoOffer' | 'longNoRoute' | 'fewRoutes' | 'losingRoutes' | 'rating';
export interface Blocker {
  key: BlockerKey;
  /** good: help on its way; else what stands in the way. */
  good?: boolean;
  params: Record<string, string | number>;
  link: 'management' | 'fleet' | 'network' | 'finance' | 'acquire' | 'markets';
  query?: Record<string, string>;
}

/** What stands between the airline and a goal now, from its own books, most important first. */
export function blockersOf(state: GameState, airline: Airline, plan: BusinessPlan, kind: PlanGoalKind): Blocker[] {
  const out: Blocker[] = [];
  const weeks = state.finance[airline.id]?.history ?? [];
  const result = (n: number) => weeks.slice(-n).reduce((s, w) => s + w.lines.revenue - pnlCosts(w.lines), 0);
  if (kind === 'margin') {
    const last = weeks.at(-1);
    const losing = last ? Object.entries(last.routes).filter(([id, r]) => state.routes[id] && !state.routes[id]!.charter && r.revenue > 0 && r.revenue < r.directCosts).length : 0;
    if (losing) out.push({ key: 'losingRoutes', params: { count: losing }, link: 'network', query: { show: 'losing' } });
  }
  if (GROWTH_GOALS.includes(kind)) {
    if (crisisFreeze(airline)) out.push({ key: 'crisis', params: {}, link: 'management', query: { show: 'crisis' } });
    else if (weeks.length < 8) out.push({ key: 'young', params: { count: 8 - weeks.length }, link: 'finance' });
    else if (result(8) <= 0) out.push({ key: 'losing', params: {}, link: 'finance' });
    const heads = headsOf(state, airline);
    for (const dept of ['network', 'fleet'] as const) if (!heads[dept]) out.push({ key: 'noHead', params: { dept }, link: 'management', query: { dept } });
    // Papers held back for the next meeting aren't on the player's desk yet.
    const waiting = (airline.mgmt?.proposals ?? []).filter((p) => !p.advice && !p.held && helpsPlan(airline, p)).length;
    if (waiting) out.push({ key: 'waiting', params: { count: waiting }, link: 'management' });
    const d = airline.mgmt?.directions;
    if (d?.network?.to === 'profit' && d.network.status !== 'objected') out.push({ key: 'direction', params: { dept: 'network' }, link: 'management', query: { dept: 'network' } });
    const idle = activeFleet(state, airline).filter((a) => !a.spare && !a.winter && !a.plan && !isFreighter(getAircraftType(a.typeId)) && !acmiContractOf(state, a.id) && !pairsOfAircraft(state, a.id).length).length;
    if (idle) out.push({ key: 'idle', params: { count: idle }, link: 'fleet', query: { show: 'idle' } });
    const crews = waitingRoutes(state, airline.id).filter((w) => w.waits === 'crews').length;
    if (crews) out.push({ key: 'crews', params: { count: crews }, link: 'network' });
    const week = weeks.at(-1);
    const reserve = (week ? pnlCosts(week.lines) : 0) * (airline.parentRating ? FLEET_PLAN.groupReserveWeeks : FLEET_PLAN.reserveWeeks);
    if (weeks.length >= 8 && airline.cash.amount < reserve) out.push({ key: 'cash', params: { weeks: Math.max(0, Math.floor(airline.cash.amount / Math.max(1, reserve / FLEET_PLAN.reserveWeeks))) }, link: 'finance' });
    const coming = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'delivering' && !a.plan?.replaces);
    const inTime = coming.filter((a) => a.deliveryAt <= plan.until).length;
    const reach = Math.max(0, ...[...activeFleet(state, airline), ...coming].map((a) => getAircraftType(a.typeId).rangeKm * 0.9));
    if (kind === 'longHaul' && reach < 6000) {
      // What the head of fleet's last look at long-range aircraft found.
      const long = airline.mgmt?.fleetReport?.long;
      if (!long || long.at < plan.startedAt) {
        if (reach < BUSINESS_PLAN.someLongHaulKm) out.push({ key: 'noLongRange', params: {}, link: 'acquire' });
      } else if (long.bestUsd === null) out.push({ key: long.noRoute ? 'longNoRoute' : 'longNoOffer', params: { at: long.at }, link: long.noRoute ? 'markets' : 'acquire' });
      else if (!waiting) out.push({ key: 'longNoPay', params: { at: long.at, usd: long.bestUsd }, link: 'acquire' });
    }
    const report = airline.mgmt?.fleetReport;
    if (report && !out.length && !inTime && report.proposed === 0 && report.needs > 0) out.push(report.tooExpensive ? { key: 'rating', params: {}, link: 'finance' } : { key: 'nothingPays', params: {}, link: 'acquire' });
    if (kind === 'fleet' && coming.length > inTime) out.push({ key: 'late', params: { count: coming.length - inTime }, link: 'fleet', query: { show: 'coming' } });
    if (inTime) out.push({ key: 'coming', good: true, params: { count: inTime }, link: 'fleet', query: { show: 'coming' } });
  }
  return out;
}

export interface PlanView {
  plan: BusinessPlan;
  goals: { goal: PlanGoal; value: number | null; expected: number; status: PlanStatus; blockers: Blocker[] }[];
}

export function planView(state: GameState, world: EngineWorld, airline: Airline): PlanView | null {
  const plan = airline.strategy?.now;
  if (!plan) return null;
  return {
    plan,
    goals: plan.goals.map((goal) => {
      const value = measurePlan(state, world, airline, goal.kind);
      const status = statusOf(plan, goal, value, state.time);
      const blockers = status === 'reached' ? [] : blockersOf(state, airline, plan, goal.kind);
      // Behind although nothing in the airline is in the way: not enough routes that pay were found.
      if (status === 'behind' && goal.kind !== 'margin' && !blockers.some((b) => !b.good)) blockers.unshift({ key: 'fewRoutes', params: {}, link: 'markets' });
      return { goal, value, expected: expectedAt(plan, goal, state.time), status, blockers };
    }),
  };
}

// ─── Daily ───────────────────────────────────────────────────────────────────

/** On the first of each month the goals are measured; on the plan's last day it is settled with the board. */
export function businessPlanDailyStep(state: GameState, world: EngineWorld): void {
  for (const airline of Object.values(state.airlines)) {
    const plan = airline.strategy?.now;
    if (!plan || airline.bankruptAt !== undefined) continue;
    const over = state.time >= plan.until;
    if (!over && toDate(state.time).getUTCDate() !== 1) continue;
    const values: Partial<Record<PlanGoalKind, number>> = {};
    for (const g of plan.goals) {
      const v = measurePlan(state, world, airline, g.kind);
      if (v !== null) values[g.kind] = v;
      if (v !== null && v >= g.target) {
        if (g.reachedAt === undefined) {
          g.reachedAt = state.time;
          if (!g.told) postMessage(state, { airlineId: airline.id, kind: 'planGoalReached', level: 'info', params: { goal: g.kind, target: g.target } });
          g.told = true;
        }
      } else delete g.reachedAt;
    }
    plan.checks.push({ at: state.time, values });
    if (!over) continue;
    const met = plan.goals.filter((g) => g.reachedAt !== undefined).length;
    file(airline, { ...plan, ended: { at: state.time, met } });
    delete airline.strategy!.now;
    const P = BUSINESS_PLAN.points;
    if (!airline.parentId) boardEvent(state, airline, met === plan.goals.length ? 'planMet' : 2 * met >= plan.goals.length ? 'planPartly' : 'planMissed', met === plan.goals.length ? P.all : 2 * met >= plan.goals.length ? P.half : P.missed);
    postMessage(state, { airlineId: airline.id, kind: 'planEnded', level: met ? 'info' : 'caution', params: { met, count: plan.goals.length } });
  }
}
