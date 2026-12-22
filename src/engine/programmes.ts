// Aircraft programmes in a game (2026-12-22): every game draws when each new type is launched, flies, is certified and
// enters service, how late it is and whether it is cancelled (src/data/programmes.ts). The past stays real (nothing before
// 24 Oct 2026 changes). The public only learns of a delay when the maker announces it; orders move with it, and a
// cancelled programme gives the airlines their money back. Stable random numbers from the game's seed: no save change.
import { getAircraftType, isInService, type AircraftType } from '../data/aircraft';
import { orderBlock, type OrderBlock } from '../data/factory';
import { LAUNCH_DISCOUNT, PROGRAMMES, programmeOfType, type Programme } from '../data/programmes';
import { book, postMessage, schedule } from './core';
import { removeAircraft } from './fleet';
import { unit } from './hash';
import { money } from './money';
import type { GameState } from './state';
import { addMonths, MINUTES_PER_DAY, simTime, startOfDay, yearOf, type SimTime } from './time';
import type { EngineWorld } from './world';
import { REAL_DATA_END } from './worldEvents';

export type ProgrammeStage = 'study' | 'launched' | 'flown' | 'certified' | 'inService' | 'cancelled' | 'shelved';

export interface Timeline {
  id: string;
  launch: SimTime;
  firstFlight: SimTime;
  certified: SimTime;
  eis: SimTime;
  /** Entry into service as expected before any delay was announced (after a slipped launch). */
  plannedEis: SimTime;
  /** When it was cancelled (or, never launched, shelved); null = it goes ahead. */
  cancelledAt: SimTime | null;
  neverLaunched: boolean;
  /** Delay announcements: from `at`, entry into service is expected at `eis`. */
  delays: { at: SimTime; eis: SimTime }[];
}

const month = (ym: string): SimTime => {
  const [y, m] = ym.split('-').map(Number);
  return simTime(y!, m!, 1);
};
const plusYears = (t: SimTime, years: number): SimTime => addMonths(t, Math.round(years * 12));

/** A normal random number from two stable ones. */
function normal(key: string): number {
  const u1 = Math.max(1e-9, unit(`${key}|z1`));
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * unit(`${key}|z2`));
}

/** The programme's dates in a game. */
export function drawTimeline(seed: number, p: Programme): Timeline {
  const key = `${seed}|prog|${p.id}`;
  const future = (t: SimTime) => t > REAL_DATA_END;
  // A planned launch may slip (everything after it moves with it).
  const slip = p.status === 'planned' && p.launchSlip && future(month(p.launch)) ? unit(`${key}|slip`) * p.launchSlip : 0;
  const shift = (t: SimTime) => (future(t) ? plusYears(t, slip) : t);
  const launch = shift(month(p.launch));
  const plannedEis = shift(month(p.eis));
  // The delay (years): most programmes are late; a few are on time.
  const d = unit(`${key}|ontime`) < p.delay.onTime ? 0 : Math.min(6, p.delay.median * Math.exp(p.delay.spread * normal(key)));
  const months = Math.round(d * 12);
  const late = (t: SimTime, share: number) => (future(t) ? addMonths(t, Math.round(months * share)) : t);
  const firstFlight = Math.max(late(shift(month(p.firstFlight)), 0.5), addMonths(launch, 12));
  const certified = Math.max(late(shift(month(p.certified)), 0.9), addMonths(firstFlight, 6));
  const eis = Math.max(future(plannedEis) ? addMonths(plannedEis, months) : plannedEis, addMonths(certified, 1));
  // Cancellation: planned ones are shelved instead of launched; launched ones stop before certification.
  let cancelledAt: SimTime | null = null;
  let neverLaunched = false;
  if (unit(`${key}|cancel`) < p.cancel) {
    if (p.status === 'planned' && future(launch)) {
      cancelledAt = launch;
      neverLaunched = true;
    } else {
      const from = Math.max(addMonths(REAL_DATA_END, 3), launch);
      const to = addMonths(certified, -3);
      if (to > from) cancelledAt = startOfDay(from + unit(`${key}|when`) * (to - from));
    }
  }
  // The delay becomes known in one or two announcements before the planned date.
  const delays: Timeline['delays'] = [];
  const realEis = Math.max(eis, plannedEis);
  if (realEis > plannedEis && future(plannedEis)) {
    const steps = realEis - plannedEis > 18 * 30 * MINUTES_PER_DAY ? 2 : 1;
    const w0 = Math.max(addMonths(REAL_DATA_END, 1), addMonths(launch, 3));
    const w1 = Math.max(w0, addMonths(plannedEis, -3));
    for (let i = 1; i <= steps; i++) {
      const at = startOfDay(w0 + ((w1 - w0) * i) / (steps + 1));
      if (cancelledAt !== null && at >= cancelledAt) break;
      const expected = i === steps ? realEis : startOfDay(plannedEis + ((realEis - plannedEis) * i) / steps);
      delays.push({ at, eis: expected });
    }
  }
  return { id: p.id, launch, firstFlight, certified, eis: realEis, plannedEis, cancelledAt, neverLaunched, delays };
}

const cache = new Map<string, Timeline>();
export function timelineOf(seed: number, p: Programme): Timeline {
  const k = `${seed}|${p.id}`;
  let t = cache.get(k);
  if (!t) cache.set(k, (t = drawTimeline(seed, p)));
  return t;
}

export interface ProgrammeView {
  programme: Programme;
  timeline: Timeline;
  stage: ProgrammeStage;
  /** When it is expected to enter service, as the public knows it at the time. */
  expectedEis: SimTime;
  /** Months of delay announced so far. */
  delayMonths: number;
  /** How far the public plan has moved from the dates in the database (minutes): a slipped launch, known once launched. */
  knownShift: number;
}

/** Where a programme stands at a time (null = the type isn't a programme). */
export function programmeView(seed: number, typeId: string, t: SimTime): ProgrammeView | null {
  const programme = programmeOfType.get(typeId);
  if (!programme) return null;
  const tl = timelineOf(seed, programme);
  const stage: ProgrammeStage =
    tl.cancelledAt !== null && t >= tl.cancelledAt
      ? tl.neverLaunched
        ? 'shelved'
        : 'cancelled'
      : t >= tl.eis
        ? 'inService'
        : t >= tl.certified
          ? 'certified'
          : t >= tl.firstFlight
            ? 'flown'
            : t >= tl.launch
              ? 'launched'
              : 'study';
  // Before the launch the public only knows the maker's plan (a slipped launch shows when it happens).
  const knownShift = t >= tl.launch ? tl.plannedEis - month(programme.eis) : 0;
  let expectedEis = month(programme.eis) + knownShift;
  for (const d of tl.delays) if (d.at <= t) expectedEis = d.eis;
  if (stage === 'inService') expectedEis = tl.eis;
  const delayMonths = Math.max(0, Math.round((expectedEis - month(programme.eis) - knownShift) / (30.44 * MINUTES_PER_DAY)));
  return { programme, timeline: tl, stage, expectedEis, delayMonths, knownShift };
}

/** Is the type flying with airlines in this game at this time? */
export function typeInService(seed: number, type: AircraftType, t: SimTime): boolean {
  const v = programmeView(seed, type.id, t);
  return v ? v.stage === 'inService' : isInService(type, yearOf(t));
}

/** First year the type is in service in this game (programmes: the drawn date; others: the database). */
export function serviceYear(seed: number, type: AircraftType): number | null {
  const p = programmeOfType.get(type.id);
  if (!p) return type.eis;
  const tl = timelineOf(seed, p);
  return tl.cancelledAt !== null ? null : yearOf(tl.eis);
}

export type OrderBlockIn = OrderBlock | 'notLaunched' | 'cancelled';

/** Can the airline order the type from the factory now (programmes: once launched, until cancelled)? */
export function orderBlockIn(state: Pick<GameState, 'seed' | 'time'>, type: AircraftType): OrderBlockIn | null {
  const year = yearOf(state.time);
  const v = programmeView(state.seed, type.id, state.time);
  if (!v) return orderBlock(type, year);
  if (v.stage === 'cancelled' || v.stage === 'shelved') return 'cancelled';
  if (v.stage === 'study') return 'notLaunched';
  // Launched: the usual reasons (sanctions, China only…) still count, "not yet in service" doesn't.
  const b = orderBlock(type, year);
  return b === 'notInService' ? null : b;
}

/** Price factor for a launch customer (orders before entry into service pay less). */
export function launchFactor(state: Pick<GameState, 'seed' | 'time'>, typeId: string): number {
  const v = programmeView(state.seed, typeId, state.time);
  if (!v) return 1;
  if (v.stage === 'launched') return 1 - LAUNCH_DISCOUNT.beforeFirstFlight;
  if (v.stage === 'flown' || v.stage === 'certified') return 1 - LAUNCH_DISCOUNT.beforeService;
  return 1;
}

/** Earliest delivery a new order can get: the expected entry into service (others: July of the database year). */
export function earliestDelivery(state: Pick<GameState, 'seed' | 'time'>, type: AircraftType): SimTime {
  const v = programmeView(state.seed, type.id, state.time);
  return v ? v.expectedEis : simTime(type.eis, 7, 1);
}

/** Names for news: maker and the types' names. */
function names(p: Programme): Record<string, string | number> {
  return { programme: p.id, maker: p.maker, name: p.types.map((id) => getAircraftType(id).name).join(' / '), working: p.workingName ? 1 : 0 };
}

/** Everyone's orders (and purchase options) of the types move by `by` minutes; payments not yet made move with them. */
function moveOrders(state: GameState, p: Programme, by: number, until: SimTime): void {
  const types = new Set(p.types);
  const moved = new Map<string, { count: number; first: SimTime; type: string }>();
  for (const a of Object.values(state.aircraft)) {
    if (!a.order || a.status !== 'delivering' || !types.has(a.typeId)) continue;
    a.deliveryAt = Math.max(a.deliveryAt + by, until);
    a.builtYear = yearOf(a.deliveryAt);
    for (const pay of a.order.payments) if (pay.paid === undefined) pay.due = pay.kind === 'balance' ? a.deliveryAt : pay.due + by;
    schedule(state, { at: a.deliveryAt, kind: 'delivery', aircraftId: a.id });
    const m = moved.get(a.airlineId) ?? { count: 0, first: a.deliveryAt, type: getAircraftType(a.typeId).name };
    m.count++;
    m.first = Math.min(m.first, a.deliveryAt);
    moved.set(a.airlineId, m);
  }
  for (const airline of Object.values(state.airlines)) {
    for (const o of airline.purchaseOptions ?? []) {
      if (!types.has(o.typeId)) continue;
      o.slotAt += by;
      o.deadline += by;
    }
  }
  for (const [airlineId, m] of moved) {
    postMessage(state, { airlineId, kind: 'ordersDelayed', level: 'caution', params: { type: m.type, count: m.count, first: m.first } });
  }
}

/** A cancelled programme: orders are gone and every payment (and option fee) comes back. */
function cancelOrders(state: GameState, world: EngineWorld, p: Programme): void {
  const types = new Set(p.types);
  const back = new Map<string, { count: number; usd: number }>();
  for (const a of Object.values(state.aircraft)) {
    if (!a.order || !types.has(a.typeId)) continue;
    const paid = a.order.payments.reduce((s, x) => s + (x.paid ?? 0), 0);
    const r = back.get(a.airlineId) ?? { count: 0, usd: 0 };
    r.count++;
    // Payments were booked in the airline's money; give back the same amount.
    if (paid > 0) book(state, a.airlineId, 'orderPayment', money(paid, state.airlines[a.airlineId]!.currency), a.id);
    r.usd += paid;
    back.set(a.airlineId, r);
    removeAircraft(state, world, a.id);
  }
  for (const airline of Object.values(state.airlines)) {
    const gone = airline.purchaseOptions?.filter((o) => types.has(o.typeId)) ?? [];
    if (!gone.length) continue;
    airline.purchaseOptions = airline.purchaseOptions!.filter((o) => !types.has(o.typeId));
    const fees = gone.reduce((s, o) => s + o.feeUsd, 0);
    book(state, airline.id, 'orderPayment', money(fees, 'USD'));
  }
  for (const [airlineId, r] of back) {
    const airline = state.airlines[airlineId]!;
    postMessage(state, { airlineId, kind: 'ordersCancelledByMaker', level: 'warning', params: { ...names(p), count: r.count, amount: Math.round(r.usd), currency: airline.currency } });
  }
}

/** Every day: news on the day a programme reaches a stage; delays move orders, cancellations refund them. */
export function programmesDailyStep(state: GameState, world: EngineWorld): void {
  const today = startOfDay(state.time);
  for (const p of PROGRAMMES) {
    const tl = timelineOf(state.seed, p);
    const cancelled = tl.cancelledAt !== null && tl.cancelledAt <= today;
    if (tl.cancelledAt === today) {
      postMessage(state, { airlineId: null, kind: tl.neverLaunched ? 'programmeShelved' : 'programmeCancelled', level: 'caution', params: names(p) });
      cancelOrders(state, world, p);
      continue;
    }
    if (cancelled) continue;
    const stages: [SimTime, string][] = [
      [tl.launch, 'programmeLaunched'],
      [tl.firstFlight, 'programmeFirstFlight'],
      [tl.certified, 'programmeCertified'],
      [tl.eis, 'programmeInService'],
    ];
    for (const [at, kind] of stages) {
      if (at !== today) continue;
      postMessage(state, { airlineId: null, kind: kind as 'programmeLaunched', level: 'info', params: { ...names(p), eis: programmeView(state.seed, p.types[0]!, today)!.expectedEis } });
    }
    let before = tl.plannedEis;
    for (const d of tl.delays) {
      if (d.at === today) {
        postMessage(state, { airlineId: null, kind: 'programmeDelayed', level: 'caution', params: { ...names(p), eis: d.eis, months: Math.round((d.eis - before) / (30.44 * MINUTES_PER_DAY)) } });
        moveOrders(state, p, d.eis - before, d.eis);
      }
      before = d.eis;
    }
  }
}

/** A factory delivery of a type not yet in service waits for it (safety net; delays normally move orders first). */
export function holdForProgramme(state: GameState, typeId: string): SimTime | null {
  const v = programmeView(state.seed, typeId, state.time);
  if (!v || v.stage === 'inService' || v.stage === 'cancelled' || v.stage === 'shelved') return null;
  return Math.max(v.timeline.eis, state.time + MINUTES_PER_DAY);
}
