// Safety and compliance (2026-12-24): a safety level that follows from who looks after it and how the airline is run, damage
// to aircraft (ground handling, hard landings, birds …) that depends on it, the authority's yearly audit with findings to
// close in time, and measures the head of safety proposes. All chances come from stable hashes, so the game's other
// random events stay as they were.
import { getAircraftType } from '../data/aircraft';
import { REPAIR_USD } from '../data/maintenance';
import { EFFICIENT_FLYING, MEASURES, SAFETY, type SafetyEvent, type SafetyMeasure } from '../data/safety';
import { book, postMessage } from './core';
import { crewShortages } from './crews';
import { leaning } from './directions';
import { priceLevelAt } from './era';
import { bookPnl } from './fleet';
import { unit } from './hash';
import { gauss, noiseOf, propose } from './managers';
import { money } from './money';
import { headAt } from './posts';
import { ratingFamily } from '../data/crews';
import type { Aircraft, Airline, GameState, Manager, SafetyState } from './state';
import { MINUTES_PER_DAY, toDate, type SimTime } from './time';
import { trainedAtHome } from './training';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const fleetOf = (state: GameState, airline: Airline) => Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'active');

export const running = (s: SafetyState | undefined, m: SafetyMeasure, at: SimTime): boolean => (s?.measures[m] ?? 0) > at;

export interface SafetyFactor { key: string; points: number }
/** What the safety level is heading for, factor by factor (shown on the department's page). */
export function safetyFactors(state: GameState, world: EngineWorld, airline: Airline): SafetyFactor[] {
  const out: SafetyFactor[] = [];
  const add = (key: string, points: number) => { if (Math.round(points * 10)) out.push({ key, points }); };
  const m = airline.mgmt?.heads.safety;
  if (m) add('head', (m.skill - 3) * SAFETY.perStar - ((m.team ?? 1) - 1) * 6);
  else add('noHead', SAFETY.noHead - SAFETY.usual);
  if (airline.mgmt?.heads.flightops) add('flightOps', SAFETY.flightOps);
  // Your own simulators: more practice, with your own procedures (2026-12-31).
  if (trainedAtHome(airline) >= 0.5) add('ownSimulators', SAFETY.ownSimulators);
  for (const x of MEASURES) if (running(airline.safety, x, state.time)) add(`measure_${x}`, SAFETY.measures[x].points);
  add('vigilant', leaning(airline, 'safety', 'vigilant') * SAFETY.vigilant.points);
  add('minimum', leaning(airline, 'safety', 'minimum') * SAFETY.minimum.points);
  add('leanMaintenance', leaning(airline, 'maintenance', 'lean') * SAFETY.leanMaintenance);
  add('rushed', leaning(airline, 'operations', 'thrifty') * SAFETY.rushed);
  if (airline.crew && [...crewShortages(state, world, airline.id).values()].some((x) => x > 0.03)) add('crewsShort', SAFETY.crewsShort);
  const flown = (state.ops?.history ?? []).filter((f) => f.airlineId === airline.id && f.status !== 'cancelled');
  if (flown.length >= 50 && flown.filter((f) => f.duty === 'discretion').length / flown.length > SAFETY.tiredFrom) add('tiredCrews', SAFETY.tiredCrews);
  // A pilot family flying here for less than a year.
  const first = new Map<string, number>();
  for (const a of fleetOf(state, airline)) { const f = ratingFamily(a.typeId); first.set(f, Math.min(first.get(f) ?? Infinity, a.deliveryAt)); }
  const oldest = Math.min(...first.values());
  if ([...first.values()].some((t) => t > oldest + 180 * DAY && state.time - t < 365 * DAY)) add('newFamily', SAFETY.newFamily);
  return out;
}
export const safetyTarget = (factors: readonly SafetyFactor[]): number => clamp(SAFETY.usual + factors.reduce((n, f) => n + f.points, 0), 20, 98);

/** How much likelier (or rarer) an event is than at the usual safety level. */
export function eventFactor(airline: Airline | undefined, kind: SafetyEvent, at: SimTime): number {
  if (SAFETY.natural.has(kind)) return 1;
  const s = airline?.safety;
  const cut = MEASURES.reduce((x, m) => x * (running(s, m, at) && SAFETY.measures[m].cuts.includes(kind) ? SAFETY.measures[m].factor : 1), 1);
  return 2 ** ((SAFETY.usual - (s?.level ?? SAFETY.usual)) / SAFETY.doubling) * cut;
}

/** Damage on one of today's flights? Picks the departure; the aircraft is repaired like after a technical failure. */
export function rollDamage(state: GameState, a: Aircraft, departures: readonly SimTime[]): { from: SimTime; hours: number; cause: SafetyEvent } | null {
  const airline = state.airlines[a.airlineId];
  if (!airline?.safety || !departures.length) return null;
  const seed = `${state.seed}|damage|${a.id}|${Math.floor(state.time / DAY)}`;
  let u = unit(seed);
  for (const [kind, e] of Object.entries(SAFETY.events) as [SafetyEvent, (typeof SAFETY.events)[SafetyEvent]][]) {
    const p = SAFETY.perDeparture * e.share * eventFactor(airline, kind, state.time) * departures.length * 2;
    if (u < p) return { from: departures[Math.floor(unit(`${seed}|when`) * departures.length)]!, hours: Math.round(e.hours[0] + unit(`${seed}|h`) * (e.hours[1] - e.hours[0])), cause: kind };
    u -= p;
  }
  return null;
}

export const fixCostUsd = (state: GameState, airline: Airline, count: number): number => Math.round((count * (SAFETY.audit.fixUsd + SAFETY.audit.fixPerAircraftUsd * fleetOf(state, airline).length) * priceLevelAt(state.time)) / 1000) * 1000;
/** Two years of a measure. */
export const measureCostUsd = (state: GameState, airline: Airline, m: SafetyMeasure): number => Math.round((SAFETY.measures[m].usd * (SAFETY.measureDays / 365) * Math.max(2, fleetOf(state, airline).length) * priceLevelAt(state.time)) / 1000) * 1000;
export const flyingCostUsd = (state: GameState, airline: Airline): number => Math.round(((EFFICIENT_FLYING.usdBase + EFFICIENT_FLYING.usdPerAircraft * fleetOf(state, airline).length) * priceLevelAt(state.time)) / 1000) * 1000;
/** The share of the fuel bill still paid with the fuel-saving way of flying. */
export function flyingFactor(airline: Airline | undefined): number {
  if (!airline?.efficientFlying) return 1;
  // It lasts only while someone keeps at it.
  const m = headAt(airline, 'flightops');
  return 1 - (m ? EFFICIENT_FLYING.saving + EFFICIENT_FLYING.perStar * m.skill : EFFICIENT_FLYING.saving / 2);
}

function pay(state: GameState, airline: Airline, usd: number): void {
  bookPnl(state, airline.id, 'overhead', -book(state, airline.id, 'management', money(-usd, 'USD')).amount);
}

export type SafetyError = 'measureInvalid' | 'measureRunning' | 'noFindings';
export function startMeasure(state: GameState, airline: Airline, m: SafetyMeasure): SafetyError | null {
  if (!MEASURES.includes(m)) return 'measureInvalid';
  if (running(ensureSafety(state, airline), m, state.time + 60 * DAY)) return 'measureRunning';
  pay(state, airline, measureCostUsd(state, airline, m));
  airline.safety!.measures[m] = Math.max(state.time, airline.safety!.measures[m] ?? 0) + SAFETY.measureDays * DAY;
  return null;
}
export function closeFindings(state: GameState, airline: Airline): SafetyError | null {
  const f = airline.safety?.findings;
  if (!f) return 'noFindings';
  pay(state, airline, fixCostUsd(state, airline, f.count));
  delete airline.safety!.findings;
  return null;
}
export function startEfficientFlying(state: GameState, airline: Airline): SafetyError | null {
  if (airline.efficientFlying) return 'measureRunning';
  pay(state, airline, flyingCostUsd(state, airline));
  airline.efficientFlying = state.time;
  return null;
}

function ensureSafety(state: GameState, airline: Airline): SafetyState {
  if (airline.safety) return airline.safety;
  // The first audit comes about a year after the airline (or an older game) starts to be watched.
  const wait = 240 + Math.floor(unit(`${state.seed}|audit|${airline.id}`) * 150);
  return (airline.safety = { level: airline.mgmt?.heads.safety ? SAFETY.usual : SAFETY.noHead + 3, measures: {}, nextAudit: state.time + wait * DAY, log: [], months: [] });
}

/** Daily: the level moves, audits come, dates for findings pass. */
export function safetyDailyStep(state: GameState, world: EngineWorld): void {
  const date = toDate(state.time);
  for (const airline of Object.values(state.airlines)) {
    if (airline.controller !== 'human') continue;
    const s = ensureSafety(state, airline);
    const fleet = fleetOf(state, airline).length;
    if (date.getUTCDay() === 1) s.level = Math.round((s.level + (safetyTarget(safetyFactors(state, world, airline)) - s.level) * SAFETY.speed) * 100) / 100;
    if (date.getUTCDate() === 1) {
      s.months = [...s.months, { start: state.time, level: s.level }].slice(-40);
      const extra = leaning(airline, 'safety', 'vigilant') * SAFETY.vigilant.usd + leaning(airline, 'safety', 'minimum') * SAFETY.minimum.usd;
      if (extra && fleet) pay(state, airline, Math.round((extra * fleet * priceLevelAt(state.time)) / 12));
    }
    if (s.findings && state.time >= s.findings.due) {
      // Late: the authority orders it, with outside experts and closer checks.
      const usd = Math.round(fixCostUsd(state, airline, s.findings.count) * SAFETY.audit.lateFactor);
      pay(state, airline, usd);
      s.level = clamp(s.level + SAFETY.audit.latePoints, 20, 98);
      postMessage(state, { airlineId: airline.id, kind: 'auditLate', level: 'warning', params: { count: s.findings.count, usd } });
      delete s.findings;
    }
    if (state.time >= s.nextAudit) {
      s.nextAudit = state.time + 365 * DAY;
      if (!fleet) continue;
      const mean = Math.max(0.2, (SAFETY.audit.from - s.level) / SAFETY.audit.per);
      const count = clamp(Math.round(mean + (unit(`${state.seed}|findings|${airline.id}|${state.time}`) - 0.5) * 2.4), 0, SAFETY.audit.max);
      s.lastAudit = { at: state.time, count };
      if (count) s.findings = { count, due: state.time + SAFETY.audit.days * DAY };
      postMessage(state, { airlineId: airline.id, kind: 'safetyAudit', level: count > 4 ? 'warning' : count ? 'caution' : 'info', params: { count, due: state.time + SAFETY.audit.days * DAY } });
    }
  }
}

/** What events people cause cost a year on average at this level: repairs, and cancelled flights roughly as much again. */
function preventableUsdYear(state: GameState, airline: Airline, kinds?: readonly SafetyEvent[]): number {
  let usd = 0;
  const months = state.finance[airline.id]?.history.slice(-8) ?? [];
  const flights = months.length ? (months.reduce((n, w) => n + Object.values(w.routes).reduce((k, r) => k + r.flights, 0), 0) / months.length) * 52 : 0;
  const fleet = fleetOf(state, airline);
  if (!fleet.length) return 0;
  const repair = fleet.reduce((n, a) => n + REPAIR_USD[getAircraftType(a.typeId).category], 0) / fleet.length;
  for (const [kind, e] of Object.entries(SAFETY.events) as [SafetyEvent, (typeof SAFETY.events)[SafetyEvent]][]) {
    if (SAFETY.natural.has(kind) || (kinds && !kinds.includes(kind))) continue;
    const hours = (e.hours[0] + e.hours[1]) / 2;
    usd += flights * SAFETY.perDeparture * e.share * eventFactor(airline, kind, state.time) * repair * e.repair * (1 + hours / 24) * 2.5;
  }
  return usd * priceLevelAt(state.time);
}

/** The head of safety, on the 16th: open findings first, else (each quarter) the measure that helps most. */
export function auditReview(state: GameState, world: EngineWorld, airline: Airline): void {
  const f = airline.safety?.findings;
  if (!f) return;
  propose(state, world, airline, 'safety', {
    kind: 'closeFindings', target: 'closeFindings', params: { count: f.count, usd: fixCostUsd(state, airline, f.count), due: f.due },
    command: { type: 'CloseFindings', airlineId: airline.id, payload: {} }, forecastUsd: null, actualUsd: null,
  });
}
export function measureReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const s = airline.safety;
  if (!s || fleetOf(state, airline).length < 2) return;
  // Worth it when it pays, or when the level is low enough that the next audit will hurt.
  const ideas = MEASURES.filter((x) => !running(s, x, state.time + 60 * DAY)).map((x) => {
    const def = SAFETY.measures[x];
    const saved = preventableUsdYear(state, airline, def.cuts) * (1 - def.factor) + preventableUsdYear(state, airline) * (1 - 2 ** (-def.points / SAFETY.doubling));
    const usd = measureCostUsd(state, airline, x);
    return { x, usd, week: (saved - usd / (SAFETY.measureDays / 365)) / 52, points: def.points };
  }).sort((a, b) => b.week - a.week);
  const best = ideas[0];
  if (!best || (best.week <= 0 && s.level >= SAFETY.usual)) return;
  const est = best.week + gauss(`safety|${airline.id}|${state.time}`) * noiseOf(m) * 0.2 * Math.abs(best.week);
  propose(state, world, airline, 'safety', {
    kind: 'safetyMeasure', target: 'safetyMeasure', params: { measure: best.x, usd: best.usd, points: best.points, level: Math.round(s.level) },
    command: { type: 'SafetyMeasure', airlineId: airline.id, payload: { measure: best.x } }, forecastUsd: Math.round(est), actualUsd: Math.round(best.week),
  });
}

/** The head of flight operations, once a quarter: the fuel-saving way of flying, when it pays back within two years. */
export function flyingReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  if (airline.efficientFlying) return;
  const weeks = state.finance[airline.id]?.history.slice(-8) ?? [];
  if (weeks.length < 4) return;
  const usdRate = (state.fx.USD ?? 1) / (state.fx[airline.currency] ?? 1);
  const fuel = (weeks.reduce((n, w) => n + w.lines.fuel, 0) / weeks.length) * usdRate;
  const saved = fuel * (EFFICIENT_FLYING.saving + EFFICIENT_FLYING.perStar * m.skill);
  const usd = flyingCostUsd(state, airline);
  if (saved * 104 < usd) return;
  const est = saved * (1 + gauss(`flying|${airline.id}|${state.time}`) * noiseOf(m) * 0.3);
  propose(state, world, airline, 'flightops', {
    kind: 'efficientFlying', target: 'efficientFlying', params: { usd, pct: Math.round((saved / fuel) * 1000) / 10 },
    command: { type: 'EfficientFlying', airlineId: airline.id, payload: {} }, forecastUsd: Math.round(est), actualUsd: Math.round(saved),
  });
}
