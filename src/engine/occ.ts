// Ops control (2026-12-08). The timetable plans each aircraft's week; that week is a "rotation" of its subfleet (same
// type, same cabin, same base). Like an airline's operations control centre (OCC), the game decides every morning which
// real aircraft flies each rotation: normally its own, but when that one is in a check, a refit, the paint shop or
// broken, a spare or an aircraft without flights that day takes over. If none is free, ops control cancels the
// rotations that are worth least (a good head of operations even gives a cheap rotation's aircraft to a valuable one)
// or wet-leases an aircraft with crew (ACMI) when that costs less than cancelling. During the day it swaps in a free
// aircraft when one runs very late or breaks down. Revenue, maintenance hours, the map and the flight pages follow the
// aircraft that really flies.
import { getAircraftType } from '../data/aircraft';
import { stationOf } from './bases';
import { cabinCode } from './cabins';
import { acmiContractOf, acmiRefUsd, charterOff } from './charter';
import { postMessage } from './core';
import { bookPnl } from './fleet';
import { grounded, pairBlocks, pairDepartureUtc, pairsOfAircraft } from './schedule';
import type { Aircraft, Airline, FlightPair, GameState, LineDay } from './state';
import { MINUTES_PER_DAY, startOfDay, type SimTime } from './time';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
/** Ops control remembers this many days of rotations (flight pages keep seven). */
const KEEP_DAYS = 9;
/** A wet lease is taken when the rotation's revenue of the day is worth at least this share of its cost (cancelling
 * also costs care, compensation and reputation). */
const WET_VALUE_SHARE = 0.8;

/** The subfleet an aircraft belongs to: type and cabin, at its base. */
export const subfleetOf = (airline: Airline | undefined, a: Aircraft): string => `${stationOf(airline, a)}|${a.typeId}|${cabinCode(a.cabin)}`;

/** Head of operations' skill (0 = no head: a duty team does the basics). */
const opsSkill = (airline: Airline | undefined): number => airline?.mgmt?.heads.operations?.skill ?? 0;

/** Minutes an aircraft must be late before ops control swaps in a free one (a better head acts sooner). */
export const swapThresholdMin = (airline: Airline | undefined): number => {
  const s = opsSkill(airline);
  return s ? 120 - 18 * s : 120;
};

/** The day's record of a rotation, if ops control planned the day. */
export function lineDay(state: GameState, anchorId: string, time: SimTime): LineDay | undefined {
  return state.ops?.lines?.[String(startOfDay(time))]?.[anchorId];
}

/**
 * Who flies a rotation at a time: an aircraft id, "wet" (a wet-leased aircraft) or null (cancelled). Without ops
 * control's plan for the day: the rotation's own aircraft. A failure cover applies from its time on.
 */
export function tailOn(state: GameState, anchorId: string, time: SimTime): string | null {
  const rec = lineDay(state, anchorId, time);
  const tail = rec ? rec.tail : anchorId;
  if (tail === 'none') return null;
  if (tail === 'wet') return 'wet';
  const cover = state.ops?.covers?.find((c) => c.aircraftId === tail && time >= c.from && time < c.until);
  return cover ? cover.by : tail;
}

/** The rotations an aircraft flies on a day (their own aircraft's ids); without a plan, its own. */
export function linesFlownBy(state: GameState, aircraftId: string, day: SimTime): string[] {
  const recs = state.ops?.lines?.[String(startOfDay(day))];
  const out: string[] = [];
  if (!recs) return [aircraftId];
  if (!recs[aircraftId]) out.push(aircraftId);
  for (const [anchor, rec] of Object.entries(recs)) if (rec.tail === aircraftId) out.push(anchor);
  return [...new Set(out)];
}

/** Why an aircraft can't fly at all on a day (null = it can). */
export function unavailable(state: GameState, a: Aircraft, day: SimTime): string | null {
  if (a.status !== 'active') return 'other';
  if (grounded(a, day) || grounded(a, day + DAY - 1)) return 'maintenance';
  // Broken in the morning (a failure later in the day is covered when it happens, see coverFailure).
  const aog = a.maint?.aog;
  const morning = day + 6 * 60;
  if (aog && aog.from <= morning && aog.until > morning) return 'technical';
  const acmi = acmiContractOf(state, a.id);
  if (acmi && acmi.status === 'live') return 'other';
  return null;
}

/** The flights of a rotation leaving on a day (outbound departures on that UTC day, charter flights on their days). */
function pairsOn(state: GameState, world: EngineWorld, anchorId: string, day: SimTime): FlightPair[] {
  return pairsOfAircraft(state, anchorId).filter((p) => {
    const route = state.routes[p.routeId];
    return route && !charterOff(state, route, day) && pairDepartureUtc(world, route, p, day) !== null;
  });
}

/** Is a rotation's aircraft still away from yesterday (a night stop returning today)? */
function awayFromYesterday(state: GameState, world: EngineWorld, anchorId: string, day: SimTime): boolean {
  const a = state.aircraft[anchorId];
  if (!a) return false;
  return pairsOn(state, world, anchorId, day - DAY).some((p) => {
    const route = state.routes[p.routeId]!;
    const dep = pairDepartureUtc(world, route, p, day - DAY)!;
    const { out, back } = pairBlocks(world, a.typeId, route);
    return dep + out + p.groundMin + back > day;
  });
}

/** What a rotation's day is worth (USD): last week's revenue per flight of its routes; charters their price. */
function lineValueUsd(state: GameState, airline: Airline, pairs: FlightPair[]): number {
  const last = state.finance[airline.id]?.history.at(-1);
  const toUsd = (state.fx.USD ?? 1) / (state.fx[airline.currency] ?? 1);
  let v = 0;
  for (const p of pairs) {
    const route = state.routes[p.routeId];
    const c = route?.charter ? state.charter?.contracts[route.charter] : undefined;
    if (c) {
      v += c.priceUsd * 1.6;
      continue;
    }
    const s = last?.routes[p.routeId];
    v += s && s.flights > 0 ? (2 * s.revenue * toUsd) / s.flights : 2 * 100 * (state.aircraft[p.aircraftId]?.seats ?? 150) * 0.7;
  }
  return v;
}

function blockHoursOf(state: GameState, world: EngineWorld, a: Aircraft, pairs: FlightPair[]): number {
  return pairs.reduce((h, p) => {
    const route = state.routes[p.routeId];
    if (!route) return h;
    const { out, back } = pairBlocks(world, a.typeId, route);
    return h + (out + back) / 60;
  }, 0);
}

/** Every morning: which aircraft flies each rotation today. */
export function planTails(state: GameState, world: EngineWorld): void {
  if (!state.ops) return;
  const day = startOfDay(state.time);
  const key = String(day);
  const lines = (state.ops.lines ??= {});
  for (const k of Object.keys(lines)) if (Number(k) < day - KEEP_DAYS * DAY) delete lines[k];
  if (state.ops.covers) state.ops.covers = state.ops.covers.filter((c) => c.until > day);
  if (lines[key]) return;
  const today: Record<string, LineDay> = {};
  for (const airline of Object.values(state.airlines)) {
    if (airline.controller !== 'human') continue;
    planAirline(state, world, airline, day, today);
  }
  lines[key] = today;
}

function planAirline(state: GameState, world: EngineWorld, airline: Airline, day: SimTime, out: Record<string, LineDay>): void {
  const fleet = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id);
  // Aircraft busy covering a failure today.
  const covering = new Set((state.ops?.covers ?? []).filter((c) => c.from < day + DAY && c.until > day).map((c) => c.by));
  const groups = new Map<string, { needs: { a: Aircraft; pairs: FlightPair[]; value: number; reason: string }[]; covered: { a: Aircraft; tail: string; value: number; own: boolean }[]; free: Aircraft[] }>();
  const group = (a: Aircraft) => {
    const g = subfleetOf(airline, a);
    return groups.get(g) ?? groups.set(g, { needs: [], covered: [], free: [] }).get(g)!;
  };
  for (const a of fleet) {
    if (a.status !== 'active') continue;
    const pairs = pairsOn(state, world, a.id, day);
    const reason = unavailable(state, a, day);
    const g = group(a);
    // A failure already covered by another aircraft: the cover goes on (see tailOn).
    if (pairs.length && reason && state.ops?.covers?.some((c) => c.aircraftId === a.id && c.from < day + DAY && c.until > day)) {
      out[a.id] = { tail: a.id, reason };
      continue;
    }
    if (pairs.length) {
      const value = lineValueUsd(state, airline, pairs);
      if (reason) g.needs.push({ a, pairs, value, reason });
      else g.covered.push({ a, tail: a.id, value, own: true });
    } else if (!reason && !covering.has(a.id) && !awayFromYesterday(state, world, a.id, day)) {
      g.free.push(a);
    }
  }
  const skill = opsSkill(airline);
  const policy = airline.occ?.wetLease ?? 'planned';
  let moved = 0;
  let wet = 0;
  let cancelled = 0;
  let wetUsd = 0;
  for (const g of groups.values()) {
    if (!g.needs.length) continue;
    // Spares first, then aircraft without flights of their own today.
    g.free.sort((x, y) => Number(!!y.spare) - Number(!!x.spare));
    g.needs.sort((x, y) => y.value - x.value);
    const left: typeof g.needs = [];
    for (const n of g.needs) {
      const tail = g.free.shift();
      if (tail) {
        out[n.a.id] = { tail: tail.id, reason: n.reason };
        g.covered.push({ a: n.a, tail: tail.id, value: n.value, own: false });
        moved++;
      } else left.push(n);
    }
    // A head of operations gives the aircraft of the cheapest rotation to a much more valuable one (that one is
    // cancelled instead). Only rotations starting at home today can give up their aircraft.
    if (skill >= 2) {
      for (const n of [...left]) {
        const cheapest = g.covered.filter((c) => c.own && !awayFromYesterday(state, world, c.a.id, day)).sort((x, y) => x.value - y.value)[0];
        if (!cheapest || n.value < (1.6 - 0.1 * skill) * cheapest.value) continue;
        out[n.a.id] = { tail: cheapest.tail, reason: n.reason };
        out[cheapest.a.id] = { tail: 'none', reason: 'noAircraft' };
        cheapest.own = false;
        g.covered.push({ a: n.a, tail: cheapest.tail, value: n.value, own: false });
        left.splice(left.indexOf(n), 1);
        moved++;
        cancelled++;
      }
    }
    for (const n of left) {
      const allowed = policy === 'all' || (policy === 'planned' && n.reason === 'maintenance');
      const costUsd = acmiRefUsd(state, world, airline, getAircraftType(n.a.typeId).category === 'widebody', world.airportById.get(stationOf(airline, n.a))!, state.time) * blockHoursOf(state, world, n.a, n.pairs);
      if (allowed && n.value >= WET_VALUE_SHARE * costUsd) {
        out[n.a.id] = { tail: 'wet', reason: n.reason };
        wet++;
        wetUsd += costUsd;
      } else {
        out[n.a.id] = { tail: 'none', reason: n.reason };
        cancelled++;
      }
    }
  }
  if (wetUsd > 0) {
    const amount = Math.round((wetUsd * (state.fx[airline.currency] ?? 1)) / (state.fx.USD ?? 1));
    bookPnl(state, airline.id, 'lease', amount);
    const wasPositive = airline.cash.amount >= 0;
    airline.cash = { amount: airline.cash.amount - amount, currency: airline.currency };
    if (wasPositive && airline.cash.amount < 0) postMessage(state, { airlineId: airline.id, kind: 'cashNegative', level: 'warning', params: {} });
  }
  if (moved || wet || cancelled) {
    postMessage(state, {
      airlineId: airline.id,
      kind: 'occDay',
      level: cancelled ? 'caution' : 'info',
      params: { moved, wet, cancelled, amount: Math.round((wetUsd * (state.fx[airline.currency] ?? 1)) / (state.fx.USD ?? 1)), currency: airline.currency },
    });
  }
}

/**
 * A technical failure: ops control looks for a free aircraft of the same subfleet at the base for the rest of the
 * repair (a spare for longer repairs, an aircraft without flights today for one that ends today). Returns the cover.
 */
export function coverFailure(state: GameState, world: EngineWorld, a: Aircraft): string | null {
  const aog = a.maint?.aog;
  const airline = state.airlines[a.airlineId];
  if (!aog || !airline || !state.ops) return null;
  const day = startOfDay(aog.from);
  const group = subfleetOf(airline, a);
  const recs = state.ops.lines?.[String(day)] ?? {};
  const busy = new Set([...Object.values(recs).map((r) => r.tail), ...(state.ops.covers ?? []).filter((c) => c.until > aog.from).map((c) => c.by)]);
  const sameDay = aog.until <= day + DAY;
  const candidates = Object.values(state.aircraft).filter(
    (b) =>
      b.id !== a.id && b.airlineId === a.airlineId && subfleetOf(airline, b) === group && !busy.has(b.id) && !unavailable(state, b, day) && (b.spare || (sameDay && !pairsOn(state, world, b.id, day).length)),
  );
  candidates.sort((x, y) => Number(!!y.spare) - Number(!!x.spare));
  const by = candidates[0];
  if (!by) return null;
  (state.ops.covers ??= []).push({ aircraftId: a.id, by: by.id, from: aog.from, until: aog.until });
  return by.id;
}

/** Aircraft of a subfleet free for a swap during the day (spares and aircraft without flights, not used today). */
export function freeForSwap(state: GameState, world: EngineWorld, airline: Airline, group: string, day: SimTime): Aircraft[] {
  const recs = state.ops?.lines?.[String(day)] ?? {};
  const used = new Set([...Object.values(recs).map((r) => r.tail), ...(state.ops?.covers ?? []).filter((c) => c.from < day + DAY && c.until > day).map((c) => c.by)]);
  return Object.values(state.aircraft)
    .filter((b) => b.airlineId === airline.id && subfleetOf(airline, b) === group && !used.has(b.id) && !unavailable(state, b, day) && !pairsOn(state, world, b.id, day).length && !awayFromYesterday(state, world, b.id, day))
    .sort((x, y) => Number(!!y.spare) - Number(!!x.spare));
}

/** Rotations and aircraft per subfleet, for the screens. */
export function subfleetSummary(state: GameState, world: EngineWorld, airline: Airline): { group: string; station: string; typeId: string; cabin: string; rotations: number; aircraft: number; spares: number; shortDays: number }[] {
  const map = new Map<string, { group: string; station: string; typeId: string; cabin: string; rotations: number; aircraft: number; spares: number; shortDays: number; members: Aircraft[] }>();
  for (const a of Object.values(state.aircraft)) {
    if (a.airlineId !== airline.id || a.status !== 'active') continue;
    const group = subfleetOf(airline, a);
    const g = map.get(group) ?? map.set(group, { group, station: stationOf(airline, a), typeId: a.typeId, cabin: cabinCode(a.cabin), rotations: 0, aircraft: 0, spares: 0, shortDays: 0, members: [] }).get(group)!;
    g.aircraft++;
    if (a.spare) g.spares++;
    if (pairsOfAircraft(state, a.id).length) g.rotations++;
    g.members.push(a);
  }
  // Days in the next four weeks when checks leave a subfleet with fewer aircraft than rotations flying.
  for (const g of map.values()) {
    for (let d = 0; d < 28; d++) {
      const day = startOfDay(state.time) + d * DAY;
      const flying = g.members.filter((a) => pairsOn(state, world, a.id, day).length).length;
      const ready = g.members.filter((a) => !plannedOut(a, day)).length;
      if (ready < flying) g.shortDays++;
    }
  }
  return [...map.values()].map(({ members: _members, ...rest }) => rest).sort((x, y) => y.aircraft - x.aircraft);
}

/** Out for a check, refit or repaint on a day (also checks planned but not started). */
function plannedOut(a: Aircraft, day: SimTime): boolean {
  if (grounded(a, day)) return true;
  const plan = a.maint?.plan;
  if (plan && day >= plan.start) {
    const days = plan.kind === 'D' ? 30 : 10;
    return day < plan.start + days * DAY;
  }
  return false;
}
