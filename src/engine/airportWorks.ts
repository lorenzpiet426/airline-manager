// Airports' own projects (2026-12-29, step 4 of the own airports): terminals, runways and whole new airports are planned,
// decided (or go to court, or are refused), built (often late and dearer) and opened. Then there is more room, for everybody,
// and higher charges. Airlines have a say until the decision: for it, against it, or paying a part.
// `state.airportRoom` keeps what has been opened, for the slot, gate and charge sums.
import { NEW_WORKS, REAL_WORKS, WORK_RULES, type WorkKind } from '../data/airportProjects';
import { slotAirport } from '../data/slots';
import { stationsOf } from './bases';
import { book, postMessage } from './core';
import { priceLevelAt } from './era';
import { unit } from './hash';
import { convert, money } from './money';
import type { Airline, AirportRoom, AirportWork, GameState, WorkStake } from './state';
import { addMonths, fromDate, MINUTES_PER_DAY, startOfDay, toDate, type SimTime } from './time';
import type { EngineWorld } from './world';
import { REAL_DATA_END, TRAFFIC_GROWTH } from './worldEvents';

const DAY = MINUTES_PER_DAY;
const YEAR = 365.25 * DAY;
export type WorkError = 'workUnknown' | 'workDecided' | 'workNotThere' | 'workNoStation' | 'workPaid' | 'workShare' | 'insufficientCash';
export type Stance = 'support' | 'oppose' | 'pay' | 'none';

const month = (ym: string): SimTime => fromDate(new Date(`${ym}-01T00:00:00Z`));
const between = (r: readonly [number, number] | readonly number[], u: number): number => r[0]! + u * (r[1]! - r[0]!);
export const roomAt = (state: GameState | undefined, airportId: string): AirportRoom | undefined => state?.airportRoom?.[airportId];

/** How much of the airport's room today is used (1 = full), with what was opened and how others fill it. */
export function useWithRoom(room: AirportRoom, use: number, rawUse: number, time: SimTime): number {
  const filled = Math.min(1, WORK_RULES.takenAtOnce + (1 - WORK_RULES.takenAtOnce) * ((time - room.openedAt) / YEAR / WORK_RULES.fillYears));
  return Math.max(use, Math.min(1 + room.before + (room.slots - room.before) * filled, rawUse)) / (1 + room.slots);
}

// ─── The projects ───────────────────────────────────────────────────────────────

const flies = (state: GameState, airlineId: string, airportId: string): boolean =>
  Object.values(state.routes).some((r) => r.airlineId === airlineId && !r.charter && (r.originId === airportId || r.destinationId === airportId));
const players = (state: GameState): Airline[] => Object.values(state.airlines).filter((a) => a.controller === 'human');
export const concerns = (state: GameState, airline: Airline, airportId: string): boolean => stationsOf(airline).includes(airportId) || flies(state, airline.id, airportId);

/** Your share of all flights at the airport, and what your word is worth (added to the chance of approval). */
export function sayAt(state: GameState, world: EngineWorld, airline: Airline, airportId: string): { share: number; weight: number } {
  let mine = 0;
  for (const f of Object.values(state.flights)) {
    const r = state.routes[f.routeId];
    if (r?.airlineId === airline.id && (r.originId === airportId || r.destinationId === airportId)) for (let d = f.days; d; d &= d - 1) mine++;
  }
  let others = 0;
  for (const r of world.realAirlines?.routesAt(airportId) ?? []) if (r.airline !== airline.realId) others += ((r.weeklyAB ?? 5) + (r.weeklyBA ?? 5)) / 2;
  const share = mine / Math.max(1, mine + others);
  return { share, weight: Math.min(WORK_RULES.say.max, WORK_RULES.say.base + WORK_RULES.say.perShare * share) };
}

/** The chance of approval as people judge it, with the airlines' say. */
export function approval(state: GameState, world: EngineWorld, w: AirportWork): number {
  let p = w.chance;
  for (const [id, s] of Object.entries(w.says ?? {})) {
    const a = state.airlines[id];
    if (!a) continue;
    const { weight } = sayAt(state, world, a, w.airportId);
    p += s === 'oppose' ? -weight : weight + (s === 'pay' ? WORK_RULES.say.pay : 0);
  }
  return Math.min(0.97, Math.max(0.05, p));
}

/** Tells the airlines it concerns, and the world when it is a big one. Nothing about things long past (older saves). */
function tell(state: GameState, world: EngineWorld, w: AirportWork, kind: 'workPlanned' | 'workApproved' | 'workRefused' | 'workCourt' | 'workLate' | 'workOpened', at: SimTime, extra: Record<string, string | number> = {}): void {
  if (state.time - at > 31 * DAY) return;
  const ap = world.airportById.get(w.airportId);
  const params = { airport: ap?.iata ?? w.airportId, city: ap?.city ?? '', what: w.kind, name: w.name ?? '', at: w.status === 'planned' ? w.decisionAt! : w.opensAt, ...extra };
  const mine = players(state).filter((a) => !a.parentId && concerns(state, a, w.airportId));
  for (const a of mine) postMessage(state, { airlineId: a.id, kind, level: kind === 'workOpened' || kind === 'workApproved' ? 'normal' : kind === 'workPlanned' ? 'info' : 'caution', params });
  if (!mine.length && w.usd >= WORK_RULES.bigBn * 1e9) postMessage(state, { airlineId: null, kind, level: 'info', params });
}

/** Building starts: how late and how much dearer it gets is drawn now, and known half-way. */
function startBuilding(state: GameState, w: AirportWork, at: SimTime): void {
  const u = (k: string) => unit(`work|${state.seed}|${w.id}|${k}`);
  w.status = 'building';
  w.buildFrom = at;
  const left = (w.opensAt - at) / YEAR;
  // Nearly finished ones seldom slip.
  if (u('late') < Math.max(WORK_RULES.onTime, 1 - left / 3)) return;
  const bad = u('how');
  const months = Math.round(between(WORK_RULES.late[w.kind], bad) * Math.min(1, left / 4));
  if (months < 2) return;
  w.slip = { months, dearer: between(WORK_RULES.dearer, bad) * Math.min(1, left / 4), knownAt: startOfDay(at + (w.opensAt - at) * (0.4 + 0.3 * u('when'))) };
}

function addReal(state: GameState): void {
  for (const r of REAL_WORKS) {
    if (state.airportWorks!.some((w) => w.id === r.id)) continue;
    const w: AirportWork = {
      id: r.id, airportId: r.airport, kind: r.kind, name: r.name, status: r.decision ? 'planned' : 'building', usd: r.usdBn * 1e9 * priceLevelAt(REAL_DATA_END),
      slots: r.slots, gates: r.gates, rise: r.rise, chance: r.chance ?? 1, announcedAt: REAL_DATA_END, opensAt: month(r.opens), ...(r.decision ? { decisionAt: month(r.decision) } : {}),
    };
    if (!r.decision) startBuilding(state, w, REAL_DATA_END);
    state.airportWorks!.push(w);
  }
}

/** On the 3rd of a month: do full airports begin to plan something? */
function newPlans(state: GameState, world: EngineWorld, use: (id: string) => number): void {
  if (state.time < month(NEW_WORKS.since)) return;
  for (const ap of world.airportById.values()) {
    if (!slotAirport(ap.id) || use(ap.id) < NEW_WORKS.from) continue;
    const key = `newwork|${state.seed}|${ap.id}|${state.time}`;
    if (unit(key) >= NEW_WORKS.chance) continue;
    if (state.airportWorks!.some((w) => w.airportId === ap.id && (w.status === 'planned' || w.status === 'building' || state.time - (w.endedAt ?? w.opensAt) < NEW_WORKS.pause * YEAR))) continue;
    const kind: WorkKind = unit(`${key}|kind`) < NEW_WORKS.terminals ? 'terminal' : 'runway';
    const n = NEW_WORKS[kind];
    const u = (k: string) => unit(`${key}|${k}`);
    const decisionAt = startOfDay(addMonths(state.time, Math.round(between(n.planMonths, u('plan')))));
    const w: AirportWork = {
      id: `W${state.time}${ap.id}`, airportId: ap.id, kind, status: 'planned', usd: between(n.usdBn, u('usd')) * 1e9 * Math.min(1.5, slotAirport(ap.id)!.capacity / 60) * priceLevelAt(state.time),
      slots: between(n.slots, u('slots')), gates: Math.max(kind === 'terminal' ? 4 : 0, Math.round(slotAirport(ap.id)!.capacity * 0.5 * n.gates)), rise: between(n.rise, u('usd')), chance: n.chance,
      announcedAt: state.time, decisionAt, opensAt: startOfDay(addMonths(decisionAt, Math.round(between(n.buildMonths, u('build'))))),
    };
    state.airportWorks!.push(w);
    tell(state, world, w, 'workPlanned', state.time);
  }
}

function decide(state: GameState, world: EngineWorld, w: AirportWork): void {
  const at = w.decisionAt!;
  const u = unit(`work|${state.seed}|${w.id}|decision|${w.courts ?? 0}`);
  const p = approval(state, world, w);
  if (u < p) {
    // Who spoke against it made the airport defend its costs.
    for (const [id, s] of Object.entries(w.says ?? {})) if (s === 'oppose' && state.airlines[id]) w.rise *= 1 - WORK_RULES.opposeRise * Math.min(1, 2 * sayAt(state, world, state.airlines[id]!, w.airportId).share);
    startBuilding(state, w, at);
    tell(state, world, w, 'workApproved', at);
  } else if (!w.courts && u < p + (1 - p) * WORK_RULES.court) {
    const months = Math.round(between(WORK_RULES.courtMonths, unit(`work|${state.seed}|${w.id}|court`)));
    w.courts = 1;
    w.decisionAt = startOfDay(addMonths(at, months));
    w.opensAt = startOfDay(addMonths(w.opensAt, months));
    tell(state, world, w, 'workCourt', at);
  } else {
    w.status = 'refused';
    w.endedAt = at;
    for (const a of players(state)) refund(state, a, w);
    tell(state, world, w, 'workRefused', at);
  }
}

function open(state: GameState, world: EngineWorld, w: AirportWork): void {
  w.status = 'open';
  w.endedAt = w.opensAt;
  const rooms = (state.airportRoom ??= {});
  const old = rooms[w.airportId];
  // (A second project adds to the first.)
  rooms[w.airportId] = { slots: (old?.slots ?? 0) + w.slots, gates: (old?.gates ?? 0) + w.gates, charges: (1 + (old?.charges ?? 0)) * (1 + w.rise) - 1, openedAt: w.opensAt, before: old?.slots ?? 0 };
  tell(state, world, w, 'workOpened', w.opensAt, { slots: Math.round(w.slots * 100), gates: w.gates, rise: Math.round(w.rise * 100) });
}

/** 00:00 UTC. `use` = how full an airport is. */
export function airportWorksDailyStep(state: GameState, world: EngineWorld, use: (id: string) => number): void {
  if (state.time < REAL_DATA_END) return;
  if (!state.airportWorks) state.airportWorks = [];
  const day = toDate(state.time).getUTCDate();
  if (day === 1 || !state.airportWorks.length) addReal(state);
  if (day === 3) newPlans(state, world, use);
  for (const w of state.airportWorks) {
    // (Old saves run through several stages on their first day.)
    if (w.status === 'planned') while (w.status === 'planned' && w.decisionAt! <= state.time) decide(state, world, w);
    if (w.status !== 'building') continue;
    if (w.slip && !w.slip.known && w.slip.knownAt <= state.time) {
      w.slip.known = true;
      w.opensAt = startOfDay(addMonths(w.opensAt, w.slip.months));
      w.usd *= 1 + w.slip.dearer;
      w.rise *= 1 + w.slip.dearer / 2;
      tell(state, world, w, 'workLate', w.slip.knownAt, { months: w.slip.months, percent: Math.round(w.slip.dearer * 100) });
    }
    if (w.opensAt <= state.time) open(state, world, w);
  }
  if (day === 1) for (const a of players(state)) payStakes(state, a);
}

// ─── Your say ───────────────────────────────────────────────────────────────────

const stakeOf = (a: Airline, id: string): WorkStake | undefined => a.workStakes?.find((s) => s.workId === id);

export function stanceProblem(state: GameState, airline: Airline, workId: string, stance: Stance, share?: number): WorkError | null {
  const w = state.airportWorks?.find((x) => x.id === workId);
  if (!w) return 'workUnknown';
  if (w.status !== 'planned') return 'workDecided';
  if (!concerns(state, airline, w.airportId)) return 'workNotThere';
  if (stakeOf(airline, workId)) return 'workPaid';
  if (stance !== 'pay') return null;
  if (!stationsOf(airline).includes(w.airportId)) return 'workNoStation';
  if (!WORK_RULES.payShares.includes(share as never)) return 'workShare';
  if (airline.cash.amount < convert(money(w.usd * share! * WORK_RULES.payFirst, 'USD'), airline.currency, state.fx).amount) return 'insufficientCash';
  return null;
}

/** For it, against it, a part of the money (a tenth at once, the rest while it is built), or nothing. */
export function setStance(state: GameState, airlineId: string, workId: string, stance: Stance, share?: number): WorkError | null {
  const airline = state.airlines[airlineId]!;
  const problem = stanceProblem(state, airline, workId, stance, share);
  if (problem) return problem;
  const w = state.airportWorks!.find((x) => x.id === workId)!;
  const says = (w.says ??= {});
  if (stance === 'none') delete says[airlineId];
  else says[airlineId] = stance;
  if (stance === 'pay') {
    const usd = w.usd * share!;
    const paid = usd * WORK_RULES.payFirst;
    (airline.workStakes ??= []).push({ workId, airportId: w.airportId, share: share!, usd, paidUsd: paid, price: -book(state, airlineId, 'airportWork', money(-paid, 'USD')).amount });
  }
  return null;
}

/** The 1st of the month: the next part of what was promised, all of it when it opens. */
function payStakes(state: GameState, airline: Airline): void {
  for (const s of airline.workStakes ?? []) {
    const w = state.airportWorks!.find((x) => x.id === s.workId);
    if (!w || s.paidUsd >= s.usd - 1 || (w.status !== 'building' && w.status !== 'open')) continue;
    const months = w.status === 'open' ? 1 : Math.max(1, Math.round((w.opensAt - state.time) / (30.44 * DAY)));
    const part = (s.usd - s.paidUsd) / months;
    s.price += -book(state, airline.id, 'airportWork', money(-part, 'USD')).amount;
    s.paidUsd += part;
  }
}

function writeOff(state: GameState, airline: Airline, amount: number): void {
  const fin = state.finance[airline.id];
  if (fin) for (const p of [fin.week, fin.month]) p.lines.disposals = (p.lines.disposals ?? 0) + amount;
}

function refund(state: GameState, airline: Airline, w: AirportWork): void {
  const s = stakeOf(airline, w.id);
  if (!s) return;
  const back = Math.round(s.price * WORK_RULES.refund);
  if (back > 0) book(state, airline.id, 'airportWork', { amount: back, currency: airline.currency });
  writeOff(state, airline, s.price - back);
  airline.workStakes = airline.workStakes!.filter((x) => x !== s);
}

const openedAt = (state: GameState, s: WorkStake): SimTime | null => {
  const w = state.airportWorks?.find((x) => x.id === s.workId);
  return w?.status === 'open' ? w.opensAt : null;
};

/** Value in the books: written off over the years without higher charges. */
export function stakeValue(state: GameState, s: WorkStake, time = state.time): number {
  const at = openedAt(state, s);
  return at === null ? s.price : s.price * Math.max(0, 1 - (time - at) / YEAR / WORK_RULES.waiverYears);
}
export const stakesPerDay = (state: GameState, airline: Airline): number =>
  (airline.workStakes ?? []).reduce((n, s) => {
    const at = openedAt(state, s);
    return at !== null && state.time - at < WORK_RULES.waiverYears * YEAR ? n + s.price / (WORK_RULES.waiverYears * 365.25) : n;
  }, 0);

/** Who paid is spared the rise: part of the airport's charges that falls away, per airport. */
export function waivedCharges(state: GameState, airline: Airline): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of airline.workStakes ?? []) {
    const w = state.airportWorks?.find((x) => x.id === s.workId);
    if (w?.status !== 'open' || state.time - w.opensAt >= WORK_RULES.waiverYears * YEAR) continue;
    out.set(s.airportId, (out.get(s.airportId) ?? 0) + w.rise);
  }
  return out;
}

/** New contact gates kept free for an airline that paid. */
export const gatesKept = (state: GameState, airline: Airline | undefined, airportId: string): number =>
  (airline?.workStakes ?? []).reduce((n, s) => {
    const w = s.airportId === airportId ? state.airportWorks?.find((x) => x.id === s.workId) : undefined;
    return w?.status === 'open' && state.time - w.opensAt < WORK_RULES.waiverYears * YEAR ? n + Math.round(w.gates * Math.min(1, s.share * WORK_RULES.gatesKept)) : n;
  }, 0);

/** Travellers' growth after the real data, not held back by a full airport (slotUse). */
export const growthSince = (time: SimTime): number => (1 + TRAFFIC_GROWTH) ** ((time - REAL_DATA_END) / (365 * DAY));
