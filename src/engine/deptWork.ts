// Regular work of the operations, HR, maintenance and finance heads (2026-12-24) — the departments that had few tasks:
//  - operations: spare aircraft (airlines keep about one per 15 of a subfleet) and more ground time for flights that are
//    late again and again because the aircraft came in late;
//  - HR: standby crews where flights were cancelled for duty limits, extra pay where hiring can't keep up, seasonal
//    contracts for airlines flying much less in winter;
//  - maintenance: hush kits before a noise ban;
//  - finance: the monthly cost report and going public once the airline is ready.
import { DELAY_COST_EUR_MIN } from '../data/delays';
import { getAircraftType, isFreighter } from '../data/aircraft';
import { ratingFamily } from '../data/crews';
import { DEPT_TASKS, type DeptTask } from '../data/tasks';
import { SEASONAL_CREW_MAX } from '../data/winter';
import { acmiContractOf } from './charter';
import { stationOf } from './bases';
import { crewPayPerDayUsd, crewShortfall } from './crews';
import { standbyCrews } from './duty';
import { gauss, noiseOf, propose, protectedRoute } from './managers';
import { specsOf, tryPackage } from './networkPlanning';
import { hushkitQuote } from './noise';
import { subfleetOf } from './occ';
import { aircraftHours, pairsOfAircraft } from './schedule';
import { IPO_DISCOUNT } from '../data/shares';
import { ipoReady } from './shares';
import { looks } from './teams';
import type { Airline, GameState, Manager, PnlLines } from './state';
import { MINUTES_PER_DAY, toDate, type SimTime } from './time';
import { seasonalShare } from './winter';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
const usdOf = (state: GameState, currency: string) => (state.fx.USD ?? 1) / (state.fx[currency] ?? 1);

/** One spare per this many flying aircraft of a subfleet; below the smaller number a spare isn't worth its cost. */
const SPARE_PER = 15;
const SPARE_FROM = 10;

export function spareReview(state: GameState, world: EngineWorld, airline: Airline): void {
  const usd = usdOf(state, airline.currency);
  const groups = new Map<string, { flying: number; spares: string[]; idle: string[] }>();
  for (const a of Object.values(state.aircraft)) {
    if (a.airlineId !== airline.id || a.status !== 'active' || isFreighter(getAircraftType(a.typeId))) continue;
    const g = groups.get(subfleetOf(airline, a)) ?? { flying: 0, spares: [], idle: [] };
    groups.set(subfleetOf(airline, a), g);
    if (a.spare) g.spares.push(a.id);
    else if (pairsOfAircraft(state, a.id).length) g.flying++;
    else if (!acmiContractOf(state, a.id) && !a.plan && !a.winter) g.idle.push(a.id);
  }
  for (const [key, g] of groups) {
    const want = g.flying >= SPARE_FROM ? Math.max(1, Math.floor(g.flying / SPARE_PER)) : 0;
    const give = g.spares.length > want ? g.spares[0] : undefined;
    const take = g.spares.length < want ? g.idle[0] : undefined;
    const id = give ?? take;
    if (!id) continue;
    const a = state.aircraft[id]!;
    // What technical trouble and late aircraft cost this subfleet in the last week; a spare saves about 40 % of it.
    const cost = (state.ops?.history ?? [])
      .filter((f) => f.airlineId === airline.id && state.aircraft[f.aircraftId] && subfleetOf(airline, state.aircraft[f.aircraftId]!) === key && (f.cause === 'airline' || f.cause === 'reactionary' || f.reason === 'technical' || f.reason === 'noAircraft'))
      .reduce((n, f) => n + (f.disruption ?? 0), 0);
    const value = take ? Math.round(cost * 0.4 * usd) : null;
    propose(state, world, airline, 'operations', {
      kind: take ? 'spareSet' : 'spareRelease',
      target: `spare|${key}`,
      params: { registration: a.registration, type: getAircraftType(a.typeId).name, flying: g.flying },
      command: { type: 'SetSpare', airlineId: airline.id, payload: { aircraftId: id, spare: !!take } },
      forecastUsd: value,
      actualUsd: value,
    });
  }
}

/** Late when fewer than this share of arrivals are on time over four weeks. */
const LATE_BELOW = 0.6;
const BUFFER_MIN = 10;

export function bufferReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  if (state.options.scheduling !== 'detailed') return;
  const weeks = state.finance[airline.id]?.history.slice(-4) ?? [];
  const late: { id: string; share: number; knock: number; flights: number }[] = [];
  for (const r of Object.values(state.routes)) {
    if (r.airlineId !== airline.id || r.charter || r.freight || protectedRoute(state, airline, r, 'timetable')) continue;
    if (state.time - (airline.mgmt!.reviewed[`buffer|${r.id}`] ?? -Infinity) < 182 * DAY) continue;
    let flights = 0, onTime = 0, all = 0, own = 0;
    for (const w of weeks) {
      const x = w.routes[r.id];
      if (!x?.opsFlights) continue;
      flights += x.opsFlights;
      onTime += x.onTime ?? 0;
      for (const [cause, min] of Object.entries(x.causes ?? {})) {
        all += min;
        if (cause === 'reactionary' || cause === 'airline') own += min;
      }
    }
    if (flights >= 20 && onTime / flights < LATE_BELOW && own >= 0.5 * all) late.push({ id: r.id, share: onTime / flights, knock: own / flights, flights: flights / weeks.length });
  }
  for (const l of late.sort((x, y) => x.share - y.share).slice(0, looks(m, 1 + Math.floor(m.skill / 2)))) {
    airline.mgmt!.reviewed[`buffer|${l.id}`] = state.time;
    const flights = specsOf(state, l.id).map((s) => ({ ...s, groundMin: s.groundMin + BUFFER_MIN }));
    const gain = tryPackage(state, world, airline, new Map([[l.id, flights]]));
    if (gain === null) continue;
    // Minutes the buffer takes off the average delay, at what a minute of delay costs.
    const saved = l.flights * Math.min(BUFFER_MIN * 0.6, l.knock) * DELAY_COST_EUR_MIN * ((state.fx.USD ?? 1) / (state.fx.EUR ?? 1));
    const truth = gain + saved;
    const est = truth + gauss(`buffer|${l.id}|${state.time}`) * noiseOf(m) * 0.2 * saved;
    if (est <= 0) continue;
    const r = state.routes[l.id]!;
    const code = (id: string) => world.airportById.get(id)?.iata ?? id;
    propose(state, world, airline, 'operations', {
      kind: 'bufferTime',
      target: `tt|${l.id}`,
      params: { route: `${code(r.originId)}–${code(r.destinationId)}`, minutes: BUFFER_MIN, onTime: Math.round(l.share * 100) },
      command: { type: 'UpdateTimetable', airlineId: airline.id, payload: { routes: [{ routeId: l.id, flights }] } },
      forecastUsd: Math.round(est),
      actualUsd: Math.round(truth),
    });
  }
}

/** Standby crews: one more where the last week lost flights to crew duty limits. */
export function standbyReview(state: GameState, world: EngineWorld, airline: Airline): void {
  if (!airline.crew) return;
  const lost = new Map<string, number>();
  for (const f of state.ops?.history ?? []) {
    const a = state.aircraft[f.aircraftId];
    if (f.airlineId !== airline.id || f.reason !== 'crewDuty' || !a) continue;
    const key = `${stationOf(airline, a)}|${ratingFamily(a.typeId)}`;
    lost.set(key, (lost.get(key) ?? 0) + 1);
  }
  for (const [key, have] of standbyCrews(state, airline)) {
    const n = lost.get(key) ?? 0;
    const seen = airline.mgmt!.reviewed;
    if (n < 2 || state.time - (seen[`standby|${key}`] ?? -Infinity) < 56 * DAY) continue;
    seen[`standby|${key}`] = state.time;
    const [station, family] = key.split('|') as [string, string];
    propose(state, world, airline, 'flightops', {
      kind: 'standby',
      target: `standby|${key}`,
      params: { airport: world.airportById.get(station)?.iata ?? station, family, from: have, to: have + 1, lost: n },
      command: { type: 'SetStandby', airlineId: airline.id, payload: { station, family, count: have + 1 } },
      forecastUsd: null,
      actualUsd: null,
    });
  }
}

const PAY_STEP = 0.05;
const PAY_MAX = 1.15;

/** Extra pay on top of the agreement where hiring can't keep up for two months, and back down once nobody is missing. */
export function extraPayReview(state: GameState, world: EngineWorld, airline: Airline): void {
  const crew = airline.crew;
  if (!crew) return;
  const seen = airline.mgmt!.reviewed;
  const pilots = Object.values(crew.stations).reduce((n, s) => n + Object.values(s.pilots).reduce((k, p) => k + p.captains + p.firstOfficers, 0), 0);
  const short = crewShortfall(state, world, airline.id);
  const bad = pilots >= 20 && short.pilots >= Math.max(6, 0.08 * pilots);
  if (!bad) delete seen['payShort'];
  else seen['payShort'] ??= state.time;
  const hub = crew.stations[airline.hubId];
  if (!hub) return;
  const pay = hub.pay ?? 1;
  const up = bad && state.time - seen['payShort']! >= 28 * DAY && pay < PAY_MAX;
  const down = !bad && short.pilots === 0 && pay > 1;
  if (!up && !down) return;
  const to = Math.round(Math.min(PAY_MAX, Math.max(1, pay + (up ? PAY_STEP : -PAY_STEP))) * 100) / 100;
  const cost = Math.round((crewPayPerDayUsd(state, world, airline) * 7 * (to - pay)) / pay);
  propose(state, world, airline, 'hr', {
    kind: up ? 'payUp' : 'payDown',
    target: 'extraPay',
    params: { airport: world.airportById.get(airline.hubId)?.iata ?? airline.hubId, from: Math.round(pay * 100), to: Math.round(to * 100), pilots: short.pilots },
    command: { type: 'SetCrewPay', airlineId: airline.id, payload: { station: airline.hubId, pay: to } },
    forecastUsd: -cost,
    actualUsd: -cost,
  });
}

/** Each September: airlines flying much less in winter hire part of their crews on summer contracts. */
export function seasonalCrewReview(state: GameState, world: EngineWorld, airline: Airline): void {
  if (!airline.crew) return;
  const hours = (kind: 'summer' | 'winter') => Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'active').reduce((n, a) => n + aircraftHours(state, a.id, undefined, { kind }), 0);
  const summer = hours('summer');
  const winter = hours('winter');
  if (summer < 150) return;
  const drop = 1 - winter / summer;
  const now = seasonalShare(airline);
  const to = Math.min(SEASONAL_CREW_MAX, Math.floor(drop * 20) / 20);
  if (drop < 0.1 || to <= now + 0.04) return;
  // Paid half the year less: about five winter months of twelve.
  const saved = Math.round(crewPayPerDayUsd(state, world, airline) * 7 * (to - now) * (5 / 12));
  propose(state, world, airline, 'hr', {
    kind: 'seasonalCrew',
    target: 'seasonalCrew',
    params: { from: Math.round(now * 100), to: Math.round(to * 100), drop: Math.round(drop * 100) },
    command: { type: 'SetSeasonalCrew', airlineId: airline.id, payload: { share: to } },
    forecastUsd: saved,
    actualUsd: saved,
  });
}

/** Aircraft a noise ban will hit within a year (noise.ts warned) that can get a hush kit. */
export function hushkitReview(state: GameState, world: EngineWorld, airline: Airline): void {
  let left = 2;
  for (const a of Object.values(state.aircraft)) {
    if (left <= 0) return;
    if (a.airlineId !== airline.id || a.status !== 'active' || !a.noiseWarned) continue;
    const q = hushkitQuote(state, a);
    if (!q) continue;
    left--;
    propose(state, world, airline, 'maintenance', {
      kind: 'hushkit',
      target: `hushkit|${a.id}`,
      params: { registration: a.registration, type: getAircraftType(a.typeId).name, usd: q.priceUsd, days: q.days },
      command: { type: 'FitHushkit', airlineId: airline.id, payload: { aircraftId: a.id } },
      forecastUsd: null,
      actualUsd: null,
    });
  }
}

const COST_LINES: (keyof PnlLines)[] = ['fuel', 'crew', 'maintenance', 'airport', 'handling', 'navigation', 'distribution', 'service', 'lease', 'overhead', 'disruption'];
export interface TaskNote { key: string; pct: number }

/** The monthly cost report: the big cost line that rose most per seat-km against the three months before. */
export function costReport(state: GameState, airline: Airline): TaskNote | null {
  const months = state.finance[airline.id]?.months ?? [];
  if (months.length < 6) return null;
  const per = (list: typeof months, k: keyof PnlLines) => {
    const ask = list.reduce((n, x) => n + Object.values(x.routes).reduce((s, r) => s + (r.ask ?? 0), 0), 0);
    return ask > 0 ? list.reduce((n, x) => n + ((x.lines[k] as number | undefined) ?? 0), 0) / ask : 0;
  };
  const now = months.slice(-3);
  const before = months.slice(-6, -3);
  const total = COST_LINES.reduce((n, k) => n + per(before, k), 0);
  let best: { key: string; pct: number; add: number } | null = null;
  for (const k of COST_LINES) {
    const [a, b] = [per(before, k), per(now, k)];
    if (a <= 0.02 * total || b <= a) continue;
    if (!best || b - a > best.add) best = { key: k, pct: Math.round((b / a - 1) * 100), add: b - a };
  }
  return best && best.pct >= 3 ? { key: best.key, pct: best.pct } : { key: 'steady', pct: 0 };
}

const IPO_SHARE = 0.25;
/** Going public, twice a year, once the airline is big and profitable enough. */
export function ipoReview(state: GameState, world: EngineWorld, airline: Airline): void {
  const e = airline.equity;
  if (!e || airline.parentId || ipoReady(state, airline)) return;
  const raised = (e.price * (1 - IPO_DISCOUNT) * e.shares * IPO_SHARE) / (1 - IPO_SHARE);
  propose(state, world, airline, 'finance', {
    kind: 'financeIpo',
    target: 'finance|ipo',
    params: { share: Math.round(IPO_SHARE * 100), usd: Math.round(raised * usdOf(state, airline.currency)) },
    command: { type: 'GoPublic', airlineId: airline.id, payload: { share: IPO_SHARE } },
    forecastUsd: null,
    actualUsd: null,
  });
}

// ─── The task list ──────────────────────────────────────────────────────────────

/** When a task is due next (null: it goes on every day). */
export function nextDue(task: DeptTask, now: SimTime): SimTime | null {
  if (task.every === 'day') return null;
  for (let d = 1; d <= 370; d++) {
    const at = (Math.floor(now / DAY) + d) * DAY;
    const date = toDate(at);
    if (task.every === 'week' ? date.getUTCDay() === task.on : date.getUTCDate() === task.on && (task.every === 'month' || task.months.includes(date.getUTCMonth()))) return at;
  }
  return null;
}

export const tasksOf = (dept: keyof typeof DEPT_TASKS) => DEPT_TASKS[dept];

/** What the automatic daily work amounts to right now, for the department's page. */
export function dailyWork(state: GameState, world: EngineWorld, airline: Airline, id: string): number | null {
  void world;
  const fleet = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id);
  switch (id) {
    case 'tails': return new Set((state.ops?.flights ?? []).filter((f) => f.airlineId === airline.id).map((f) => f.line ?? f.aircraftId)).size;
    case 'checks': return fleet.filter((a) => a.maint?.plan).length;
    case 'arrivalCabin': return fleet.filter((a) => a.status === 'delivering').length;
    case 'aircraftAsked': return fleet.filter((a) => a.status === 'delivering' && a.plan).length;
    case 'reports': return (airline.safety?.log ?? []).filter((x) => state.time - x.at < 365 * DAY).length;
    case 'crewPlan': return Object.values(airline.crew?.stations ?? {}).reduce((n, s) => n + s.pipeline.reduce((k, b) => k + b.count, 0), 0);
    case 'wages': return Object.values(airline.labour ?? {}).filter((a) => a.talks).length;
    default: return null;
  }
}
