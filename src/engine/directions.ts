// Directions for the heads of department (2026-12-24): the CEO says which way a department should lean, the head answers
// from the airline's figures (agrees, has doubts, or objects), and the CEO insists, settles halfway or drops it. A
// direction in force changes how the head decides (the reviews ask `leaning`); after a quarter the head reports whether
// the figure it was about moved.
import { planLean } from './planGoals';
import { TEMPER } from '../data/careers';
import { temper, traitsOf } from './careers';
import { AGAINST_GOAL, DIRECTION, DIRECTIONS, LEAN, WATCH, type Direction, type WatchKind } from '../data/directions';
import { DEPARTMENTS, JUDGEMENT_NOISE, type Department } from '../data/managers';
import { currentGoal } from './budget';
import { crewShortages } from './crews';
import { postMessage } from './core';
import { effectiveModel, setupOf } from './businessModel';
import type { FlightResult } from './economics';
import { unit } from './hash';
import { headsOf } from './managers';
import { headAt } from './posts';
import { pairsOfAircraft } from './schedule';
import { otherRevenue, pnlCosts, type Airline, type DirectionAnswer, type DirectionState, type GameState, type PnlWeek } from './state';
import { MINUTES_PER_DAY, yearOf } from './time';
import { cashMonths } from './treasury';
import { flyingFactor } from './safety';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
const WEEK = 7 * DAY;

// ─── In force ────────────────────────────────────────────────────────────────────

/** How far the department leans this way now (0 = not at all, 1 = convinced). */
export function leaning(airline: Airline | undefined, dept: Department, to: Direction): number {
  const d = airline?.mgmt?.directions?.[dept];
  // Without a direction the head's own temperament shows a little (2026-12-24).
  // … or the CEO's business plan (2026-12-27).
  if (!d || d.status === 'objected') return Math.max(temper(headAt(airline, dept), dept, to), planLean(airline, dept, to));
  return d.to === to ? DIRECTION.strength[d.status] : 0;
}
/** A factor or amount moved from its usual value towards the values of the two directions. */
export const leant = (airline: Airline | undefined, dept: Department, usual: number, values: Partial<Record<Direction, number>>): number =>
  Object.entries(values).reduce((x, [to, v]) => x + (v! - usual) * leaning(airline, dept, to as Direction), usual);

/** A dearer (+) or cheaper (−) fare seen by a head told to fill the aircraft or to protect fares (share of revenue). */
export function fareLean(airline: Airline, dept: 'revenue' | 'cargo', from: number, to: number): number {
  const pct = (to / from - 1) * 100;
  const up = dept === 'revenue' ? leaning(airline, dept, 'yield') : leaning(airline, dept, 'margin');
  const down = dept === 'revenue' ? leaning(airline, dept, 'fill') : leaning(airline, dept, 'volume');
  return pct * (up - down) * (dept === 'revenue' ? LEAN.fare : LEAN.cargoRate);
}

/** The day's maintenance and handling as the departments run them: more care costs more. */
export function directedCosts<W extends { costs: FlightResult['costs']; byFlight?: Map<string, FlightResult> | FlightResult[] | Record<string, FlightResult> }>(airline: Airline | undefined, week: W): W {
  const mt = leant(airline, 'maintenance', 1, { reliable: LEAN.reliableCost, lean: LEAN.leanCost });
  const h = leant(airline, 'operations', 1, { punctual: LEAN.punctualCost, thrifty: LEAN.thriftyCost });
  const fuel = flyingFactor(airline);
  if (mt === 1 && h === 1 && fuel === 1) return week;
  const scaled = (c: FlightResult['costs']) => ({ ...c, maintenance: c.maintenance * mt, handling: c.handling * h, fuel: c.fuel * fuel });
  const one = (f: FlightResult): FlightResult => ({ ...f, costs: scaled(f.costs) });
  const by = week.byFlight;
  const flights = by instanceof Map ? new Map([...by].map(([k, f]) => [k, one(f)])) : Array.isArray(by) ? by.map(one) : by ? Object.fromEntries(Object.entries(by).map(([k, f]) => [k, one(f)])) : undefined;
  return { ...week, costs: scaled(week.costs), ...(flights ? { byFlight: flights } : {}) };
}

// ─── Figures ─────────────────────────────────────────────────────────────────────

const lastWeeks = (state: GameState, airline: Airline, n: number, before = 0): PnlWeek[] => {
  const h = state.finance[airline.id]?.history ?? [];
  return h.slice(Math.max(0, h.length - before - n), h.length - before);
};
const per = (a: number, b: number) => (b > 0 ? a / b : null);

/** A watched figure over some weeks of accounts (money in the book currency). */
export function watched(state: GameState, airline: Airline, kind: WatchKind, weeks: readonly PnlWeek[]): number | null {
  if (kind === 'fleetAge') {
    const fleet = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'active');
    return per(fleet.reduce((n, a) => n + Math.max(0, yearOf(state.time) - a.builtYear), 0), fleet.length);
  }
  if (kind === 'cashMonths') return cashMonths(state, airline);
  if (kind === 'brand') return state.reputation[airline.id]?.score ?? null;
  if (kind === 'safety') return airline.safety?.level ?? null;
  // From 0 (angry) over 50 (neutral) to 100 (content).
  if (kind === 'crewMood') { const l = Object.values(airline.labour ?? {}); return per(l.reduce((n, x) => n + 50 + 50 * x.mood, 0), l.length); }
  if (!weeks.length) return null;
  const s = { pax: 0, seats: 0, revenue: 0, direct: 0, ask: 0, transfer: 0, ops: 0, onTime: 0, block: 0, flights: 0, cargoT: 0, cargo: 0 };
  const l = { revenue: 0, charter: 0, cargo: 0, aircraft: 0, maintenance: 0, crew: 0, handling: 0, disruption: 0 };
  for (const w of weeks) {
    for (const [id, r] of Object.entries(w.routes)) {
      s.pax += r.pax; s.seats += r.seats; s.revenue += r.revenue; s.direct += r.directCosts; s.flights += r.flights;
      s.ask += r.ask ?? r.seats * (state.routes[id]?.distanceKm ?? 0);
      s.transfer += r.transfer ?? 0; s.ops += r.opsFlights ?? 0; s.onTime += r.onTime ?? 0; s.block += r.blockHours ?? 0;
      s.cargoT += r.cargoT ?? 0; s.cargo += r.cargoRevenue ?? 0;
    }
    l.revenue += w.lines.revenue - otherRevenue(w.lines); l.charter += w.lines.charter ?? 0; l.cargo += w.lines.cargo ?? 0;
    l.aircraft += w.lines.lease + (w.lines.depreciation ?? 0); l.maintenance += w.lines.maintenance; l.crew += w.lines.crew;
    l.handling += w.lines.handling; l.disruption += w.lines.disruption ?? 0;
  }
  switch (kind) {
    case 'pax': return s.pax / weeks.length;
    case 'routeMargin': return per(s.revenue - s.direct, s.revenue);
    case 'transfer': return per(s.transfer, s.pax);
    case 'load': return per(s.pax, s.seats);
    case 'rask': return per((l.revenue - l.cargo - l.charter) * 100, s.ask);
    case 'charter': return l.charter / weeks.length;
    case 'cargoT': return s.cargoT / weeks.length;
    case 'cargoRate': return per(s.cargo, s.cargoT);
    case 'aircraftCost': return per(l.aircraft * 100, s.ask);
    case 'onTime': return per(s.onTime, s.ops);
    case 'maintPerHour': return per(l.maintenance, s.block);
    case 'crewPerHour': return per(l.crew, s.block);
    case 'handling': return per(l.handling, s.flights);
    case 'disruption': return per(l.disruption, l.revenue);
  }
}

// ─── The head's answer ───────────────────────────────────────────────────────────

interface Reason {
  key: string;
  /** 2 = a reason to object, 1 = a doubt, −1 = speaks for it. */
  weight: number;
  params?: Record<string, number>;
}
const pct = (x: number) => Math.round(x * 100);

/** What speaks for and against a direction now, from the airline's own figures. */
export function reasonsFor(state: GameState, world: EngineWorld, airline: Airline, dept: Department, to: Direction): Reason[] {
  const out: Reason[] = [];
  const add = (weight: number, key: string, params?: Record<string, number>) => out.push({ key, weight, ...(params ? { params } : {}) });
  const weeks = lastWeeks(state, airline, 8);
  const known = weeks.length >= DIRECTION.minWeeks;
  const fig = (k: WatchKind) => (known ? watched(state, airline, k, weeks) : null);
  const revenue = weeks.reduce((n, w) => n + w.lines.revenue, 0);
  const margin = known && revenue > 0 ? (revenue - weeks.reduce((n, w) => n + pnlCosts(w.lines), 0)) / revenue : null;
  const cash = cashMonths(state, airline);
  const cashLow = airline.board?.owner === 'group' || airline.parentId ? 1 : 3;
  const model = effectiveModel(setupOf(airline).levers, setupOf(airline).model);
  const lowCost = model === 'lowcost' || model === 'ultralowcost';
  const fleet = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'active');
  const age = watched(state, airline, 'fleetAge', []);
  const idle = fleet.filter((a) => !a.spare && !pairsOfAircraft(state, a.id).length).length;
  const load = fig('load');
  const onTime = fig('onTime');
  const brand = state.reputation[airline.id]?.score ?? null;
  const short = airline.crew ? [...crewShortages(state, world, airline.id).values()].filter((x) => x > 0.03).length : 0;
  switch (`${dept}|${to}`) {
    case 'network|grow':
      if (margin !== null && margin < 0) add(2, 'losing', { margin: Math.round(margin * 1000) / 10 });
      if (margin !== null && margin >= 0.04) add(-1, 'earning', { margin: Math.round(margin * 1000) / 10 });
      if (cash !== null && cash < cashLow) add(1, 'cashLow', { months: Math.round(cash * 10) / 10 });
      if (short) add(1, 'crewsShort', { count: short });
      if (idle) add(-1, 'idle', { count: idle });
      break;
    case 'network|profit': {
      const losing = known ? Object.entries(weeks.at(-1)!.routes).filter(([id, r]) => state.routes[id] && !state.routes[id]!.charter && r.revenue < r.directCosts).length : null;
      if (losing === 0) add(1, 'noLosers');
      else if (losing) add(-1, 'losers', { count: losing });
      break;
    }
    case 'network|hub': {
      const share = fig('transfer');
      if (lowCost) add(2, 'pointToPoint');
      else if (share !== null && share < 0.05) add(1, 'fewConnections', { share: pct(share) });
      else if (share !== null && share >= 0.15) add(-1, 'connections', { share: pct(share) });
      break;
    }
    case 'revenue|fill':
      if (load !== null && load >= 0.82) add(2, 'alreadyFull', { load: pct(load) });
      if (load !== null && load < 0.72) add(-1, 'emptySeats', { load: pct(load) });
      break;
    case 'revenue|yield':
      if (load !== null && load < 0.7) add(2, 'emptySeats', { load: pct(load) });
      if (load !== null && load >= 0.82) add(-1, 'alreadyFull', { load: pct(load) });
      if (lowCost) add(1, 'cheapBrand');
      break;
    case 'charter|volume':
      if (idle) add(-1, 'idle', { count: idle });
      else add(1, 'noFreeAircraft');
      break;
    case 'charter|margin':
      if (idle >= 2) add(1, 'idle', { count: idle });
      break;
    case 'cargo|volume':
    case 'cargo|margin': {
      let [t, cap] = [0, 0];
      for (const w of weeks) for (const r of Object.values(w.routes)) { t += r.cargoT ?? 0; cap += r.cargoCap ?? 0; }
      const full = known ? per(t, cap) : null;
      if (full === null) break;
      if (full >= 0.75) add(to === 'volume' ? 2 : -1, 'spaceFull', { load: pct(full) });
      else if (full < 0.45) add(to === 'volume' ? -1 : 2, 'spaceEmpty', { load: pct(full) });
      break;
    }
    case 'fleet|young':
      if (cash !== null && cash < cashLow) add(2, 'cashLow', { months: Math.round(cash * 10) / 10 });
      if (margin !== null && margin < -0.03) add(1, 'losing', { margin: Math.round(margin * 1000) / 10 });
      if (age !== null && age < 8) add(1, 'alreadyYoung', { age: Math.round(age) });
      if (age !== null && age >= 13) add(-1, 'oldFleet', { age: Math.round(age) });
      break;
    case 'fleet|cheap':
      if (age !== null && age >= 15) add(2, 'oldFleet', { age: Math.round(age) });
      if (cash !== null && cash < cashLow) add(-1, 'cashLow', { months: Math.round(cash * 10) / 10 });
      if (age !== null && age < 8) add(-1, 'alreadyYoung', { age: Math.round(age) });
      break;
    case 'product|premium':
      if (lowCost) add(2, 'cheapBrand');
      if (margin !== null && margin < -0.03) add(1, 'losing', { margin: Math.round(margin * 1000) / 10 });
      if (brand !== null && brand < 57) add(-1, 'brandLow', { brand: Math.round(brand) });
      break;
    case 'product|save':
      if (brand !== null && brand < 56) add(2, 'brandLow', { brand: Math.round(brand) });
      else if (lowCost) add(-1, 'cheapBrand');
      else add(1, 'brandSuffers');
      break;
    case 'maintenance|reliable':
      if (onTime !== null && onTime < 0.74) add(-1, 'late', { share: pct(onTime) });
      if (age !== null && age >= 13) add(-1, 'oldFleet', { age: Math.round(age) });
      if (age !== null && age < 6) add(1, 'alreadyYoung', { age: Math.round(age) });
      break;
    case 'maintenance|lean':
      if (age !== null && age >= 13) add(2, 'oldFleet', { age: Math.round(age) });
      if (onTime !== null && onTime < 0.72) add(1, 'late', { share: pct(onTime) });
      if (age !== null && age < 6) add(-1, 'alreadyYoung', { age: Math.round(age) });
      break;
    case 'operations|punctual':
      if (onTime !== null && onTime < 0.74) add(-1, 'late', { share: pct(onTime) });
      if (onTime !== null && onTime >= 0.83) add(1, 'onTimeAlready', { share: pct(onTime) });
      break;
    case 'operations|thrifty':
      if (onTime !== null && onTime < 0.74) add(2, 'late', { share: pct(onTime) });
      if (onTime !== null && onTime >= 0.83) add(-1, 'onTimeAlready', { share: pct(onTime) });
      break;
    case 'hr|generous': {
      const mood = watched(state, airline, 'crewMood', []);
      if (margin !== null && margin < 0) add(2, 'losing', { margin: Math.round(margin * 1000) / 10 });
      if (mood !== null && mood < 45) add(-1, 'crewsUnhappy');
      if (short) add(-1, 'crewsShort', { count: short });
      break;
    }
    case 'hr|firm': {
      const mood = watched(state, airline, 'crewMood', []);
      if (mood !== null && mood < 45) add(2, 'crewsUnhappy');
      else add(1, 'strikeRisk');
      if (margin !== null && margin < 0) add(-1, 'losing', { margin: Math.round(margin * 1000) / 10 });
      break;
    }
    case 'safety|vigilant':
      if (airline.safety && airline.safety.level < 66) add(-1, 'safetyLow', { level: Math.round(airline.safety.level) });
      if (airline.safety && airline.safety.level >= 84) add(1, 'safetyHigh', { level: Math.round(airline.safety.level) });
      break;
    // No head of safety signs off the bare minimum gladly.
    case 'safety|minimum':
      add(2, 'safetyFirst');
      break;
    case 'flightops|reserve':
      if (short) add(-1, 'crewsShort', { count: short });
      if (margin !== null && margin < -0.03) add(1, 'losing', { margin: Math.round(margin * 1000) / 10 });
      break;
    case 'flightops|slim':
      if (short) add(2, 'crewsShort', { count: short });
      else add(1, 'noSlack');
      break;
    case 'finance|safety':
      if (cash !== null && cash < cashLow) add(-1, 'cashLow', { months: Math.round(cash * 10) / 10 });
      if (cash !== null && cash >= 8) add(1, 'cashPlenty', { months: Math.round(cash * 10) / 10 });
      break;
    case 'finance|invest':
      if (cash !== null && cash < cashLow) add(2, 'cashLow', { months: Math.round(cash * 10) / 10 });
      if (margin !== null && margin < -0.03) add(1, 'losing', { margin: Math.round(margin * 1000) / 10 });
      if (cash !== null && cash >= 8) add(-1, 'cashPlenty', { months: Math.round(cash * 10) / 10 });
      break;
  }
  const style = traitsOf(headsOf(state, airline)[dept] ?? { id: '', traits: { style: null, attitude: null } }).style;
  if (style === 'bold' || style === 'careful') {
    if (TEMPER[style][dept] === to) add(-1, 'myWay');
    else if (TEMPER[style === 'bold' ? 'careful' : 'bold'][dept] === to) add(1, style === 'bold' ? 'tooTimid' : 'tooRisky');
  }
  if (AGAINST_GOAL.has(`${dept}|${to}`) && airline.mgmt?.heads[dept] && currentGoal(state, airline, dept)) add(1, 'againstGoal');
  const last = airline.mgmt?.directions?.[dept];
  if (last && last.status !== 'objected' && last.to !== to && state.time - last.since < DIRECTION.settleDays * DAY) add(1, 'tooSoon', { count: Math.max(1, Math.round((state.time - last.since) / WEEK)) });
  return out;
}

/** The head's answer. A weak head sometimes misses what speaks against it. */
export function answerTo(state: GameState, world: EngineWorld, airline: Airline, dept: Department, to: Direction): DirectionAnswer {
  const m = headsOf(state, airline)[dept];
  const all = reasonsFor(state, world, airline, dept, to);
  // A top head misses nothing; plain facts (weight 2) are overlooked half as often as the finer points.
  const skill = Math.min(5, Math.max(1, m?.skill ?? 3));
  // Outspoken people say everything they see and object sooner; loyal ones go along unless a lot speaks against it.
  const attitude = m ? traitsOf(m).attitude : null;
  const blind = skill === 5 || attitude === 'outspoken' ? 0 : JUDGEMENT_NOISE[skill - 1]!;
  const seen = all.filter((r, i) => r.weight < 0 || r.key === 'tooSoon' || r.key === 'againstGoal' || unit(`${state.seed}|direct|${m?.id}|${dept}|${to}|${Math.floor(state.time / (28 * DAY))}|${i}`) >= blind / Math.max(1, r.weight));
  const cons = seen.filter((r) => r.weight > 0).sort((a, b) => b.weight - a.weight);
  const pros = seen.filter((r) => r.weight < 0);
  const against = cons.reduce((n, r) => n + r.weight, 0) - pros.length * 0.5;
  const stance = (cons[0]?.weight === 2 && attitude !== 'loyal') || against >= (attitude === 'loyal' ? 3 : attitude === 'outspoken' ? 1.5 : 2) ? 'objects' : cons.length ? 'doubts' : 'agrees';
  // Something better: the department's other direction that has more speaking for it than against.
  const better =
    stance === 'objects'
      ? DIRECTIONS[dept].filter((d) => d !== to).map((d) => ({ d, n: reasonsFor(state, world, airline, dept, d).filter((r) => r.key !== 'againstGoal' && r.key !== 'tooSoon').reduce((n, r) => n - r.weight, 0) })).sort((a, b) => b.n - a.n)[0]
      : undefined;
  return {
    stance,
    name: m?.name ?? '',
    reasons: (stance === 'agrees' ? pros : [...cons, ...pros]).slice(0, 3).map((r) => ({ key: r.key, ...(r.params ? { params: r.params } : {}), pro: r.weight < 0 })),
    ...(better && better.n > 0 ? { suggest: better.d } : {}),
  };
}

// ─── Giving directions ───────────────────────────────────────────────────────────

export type DirectionError = 'noManager' | 'directionInvalid';

/** Asks a head to lean one way (null: back to their own judgement). */
export function giveDirection(state: GameState, world: EngineWorld, airline: Airline, dept: Department, to: Direction | null): DirectionError | null {
  const mg = airline.mgmt;
  if (!mg || !DEPARTMENTS.includes(dept)) return 'directionInvalid';
  if (to === null) {
    drop(state, airline, dept);
    return null;
  }
  if (!DIRECTIONS[dept].includes(to)) return 'directionInvalid';
  if (!headsOf(state, airline)[dept]) return 'noManager';
  const now = mg.directions?.[dept];
  if (now && now.to === to) return null;
  const answer = answerTo(state, world, airline, dept, to);
  if (answer.stance === 'objects') {
    // Nothing changes until the CEO decides; what was in force stays in force.
    (mg.objections ??= {})[dept] = { to, since: state.time, status: 'objected', answer };
    return null;
  }
  start(state, airline, dept, { to, since: state.time, status: 'agreed', answer });
  return null;
}

/** The CEO's word after an objection: do it anyway, go halfway, or forget it. */
export function settleObjection(state: GameState, airline: Airline, dept: Department, how: 'insist' | 'halfway' | 'drop'): DirectionError | null {
  const o = airline.mgmt?.objections?.[dept];
  if (!o) return 'directionInvalid';
  delete airline.mgmt!.objections![dept];
  if (how === 'drop') return null;
  if (how !== 'insist' && how !== 'halfway') return 'directionInvalid';
  start(state, airline, dept, { ...o, since: state.time, status: how === 'insist' ? 'insisted' : 'halfway' });
  const m = headsOf(state, airline)[dept];
  // Outspoken people have said their piece and get on with it.
  if (m && how === 'insist' && traitsOf(m).attitude !== 'outspoken') m.grudge = true;
  return null;
}

function drop(state: GameState, airline: Airline, dept: Department): void {
  const mg = airline.mgmt!;
  delete mg.directions?.[dept];
  delete mg.objections?.[dept];
  const m = headsOf(state, airline)[dept];
  if (m) delete m.grudge;
}

function start(state: GameState, airline: Airline, dept: Department, d: DirectionState): void {
  const mg = airline.mgmt!;
  drop(state, airline, dept);
  const key = `${dept}|${d.to}`;
  const before = watched(state, airline, WATCH[key]!.kind, lastWeeks(state, airline, DIRECTION.reportWeeks));
  (mg.directions ??= {})[dept] = { ...d, ...(before !== null ? { before } : {}) };
  // A goal agreed before can't be expected with the opposite course: a step easier, once.
  const goal = AGAINST_GOAL.has(key) ? currentGoal(state, airline, dept)?.goal : undefined;
  if (goal && mg.heads[dept]?.id === goal.managerId) goal.eased = true;
}

/** Daily: after a quarter each head says how the direction worked out. */
export function directionsDailyStep(state: GameState): void {
  for (const airline of Object.values(state.airlines)) {
    const list = airline.controller === 'human' ? airline.mgmt?.directions : undefined;
    if (!list) continue;
    for (const [dept, d] of Object.entries(list) as [Department, DirectionState][]) {
      if (d.report || d.before === undefined || state.time - d.since < DIRECTION.reportWeeks * WEEK) continue;
      const { kind, up } = WATCH[`${dept}|${d.to}`]!;
      const n = DIRECTION.reportWeeks;
      const after = watched(state, airline, kind, lastWeeks(state, airline, n));
      if (after === null) continue;
      // The same two quarters a year earlier show what the season alone does.
      const snapshot = kind === 'safety' || kind === 'crewMood' || kind === 'brand' || kind === 'fleetAge' || kind === 'cashMonths';
      const hist = state.finance[airline.id]?.history.length ?? 0;
      const [yearAgo, yearBefore] = !snapshot && hist >= 52 + 2 * n ? [watched(state, airline, kind, lastWeeks(state, airline, n, 52)), watched(state, airline, kind, lastWeeks(state, airline, n, 52 + n))] : [null, null];
      const season = yearAgo !== null && yearBefore ? yearAgo / yearBefore : 1;
      const expected = d.before * season;
      const change = expected ? (after - expected) / Math.abs(expected) : 0;
      const good = up ? change : -change;
      const verdict = good > 0.015 ? 'helped' : good < -0.015 ? 'hurt' : 'little';
      d.report = { at: state.time, after, expected, seasonal: season !== 1, verdict };
      const m = headsOf(state, airline)[dept];
      // The proof is in the figures: a head who was overruled comes round, or was right all along.
      if (m && verdict === 'helped') delete m.grudge;
      postMessage(state, { airlineId: airline.id, kind: 'directionReport', level: verdict === 'hurt' ? 'caution' : 'info', params: { dept, to: d.to, verdict } });
    }
  }
}
