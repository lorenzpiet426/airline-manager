// Ops control (2026-12-08, tail assignment 2026-12-10). The timetable plans each aircraft's week; that week is a "line"
// of its subfleet (same type, same cabin, same base). Like an airline's operations control centre (OCC), the game decides
// every morning which real aircraft flies each line that day (tail assignment): aircraft still away from a night stop
// keep their line; the others are mixed so the hours spread evenly (the least-flown aircraft takes the longest line), an
// aircraft due for its A-check gets the line back at base earliest (the check is done overnight), spares stay free when
// they can. When aircraft are short (checks, refits, the paint shop, failures) the lines worth least are cancelled (a head
// of operations ranks them by value; a duty team only covers the out-of-service aircraft's own lines) or wet-leased with
// crew (ACMI) when that costs less than cancelling. During the day it swaps in a free aircraft when one runs very late or
// breaks down. Revenue, maintenance hours, the map and the flight pages follow the aircraft that really flies.
import { headAt } from "./posts";
import { leant } from "./directions";
import { LEAN } from "../data/directions";
import { getAircraftType } from "../data/aircraft";
import { PROGRAMME } from "../data/maintenance";
import { stationOf } from "./bases";
import { cabinCode } from "./cabins";
import { acmiContractOf, acmiRefUsd, charterOff } from "./charter";
import { postMessage } from "./core";
import { bookPnl } from "./fleet";
import { grounded, pairBlocks, pairDepartureUtc, pairsOfAircraft, datedPairsOfAircraft } from "./schedule";
import type {
  Aircraft,
  Airline,
  FlightPair,
  GameState,
  LineDay,
} from "./state";
import { MINUTES_PER_DAY, startOfDay, type SimTime } from "./time";
import type { EngineWorld } from "./world";

const DAY = MINUTES_PER_DAY;
/** Ops control remembers this many days of rotations (flight pages keep seven). */
const KEEP_DAYS = 9;
/** A wet lease is taken when the rotation's revenue of the day is worth at least this share of its cost (cancelling
 * also costs care, compensation and reputation). */
const WET_VALUE_SHARE = 0.8;

/** The subfleet an aircraft belongs to: type and cabin, at its base. */
export const subfleetOf = (airline: Airline | undefined, a: Aircraft): string =>
  `${stationOf(airline, a)}|${a.typeId}|${cabinCode(a.cabin)}`;

/** Head of operations' skill (0 = no head: a duty team does the basics). */
const opsSkill = (airline: Airline | undefined): number =>
  headAt(airline, "operations")?.skill ?? 0;

/** Minutes an aircraft must be late before ops control swaps in a free one (a better head acts sooner). */
export const swapThresholdMin = (airline: Airline | undefined): number => {
  const s = opsSkill(airline);
  return Math.round((s ? 120 - 18 * s : 120) + ((headAt(airline, "operations")?.team ?? 1) - 1) * 60 + leant(airline, "operations", 0, { punctual: -Math.min(LEAN.swapMin, 6 * s), thrifty: LEAN.swapMin }));
};

/** The day's record of a rotation, if ops control planned the day. */
export function lineDay(
  state: GameState,
  anchorId: string,
  time: SimTime,
): LineDay | undefined {
  return state.ops?.lines?.[String(startOfDay(time))]?.[anchorId];
}

/**
 * Who flies a rotation at a time: an aircraft id, "wet" (a wet-leased aircraft) or null (cancelled). Without ops
 * control's plan for the day: the rotation's own aircraft. A failure cover applies from its time on.
 */
export function tailOn(
  state: GameState,
  anchorId: string,
  time: SimTime,
): string | null {
  const rec = lineDay(state, anchorId, time);
  const tail = rec ? rec.tail : anchorId;
  if (tail === "none") return null;
  if (tail === "wet") return "wet";
  const cover = state.ops?.covers?.find(
    (c) => c.aircraftId === tail && time >= c.from && time < c.until,
  );
  return cover ? cover.by : tail;
}

/** The rotations an aircraft flies on a day (their own aircraft's ids); without a plan, its own. */
export function linesFlownBy(
  state: GameState,
  aircraftId: string,
  day: SimTime,
): string[] {
  const recs = state.ops?.lines?.[String(startOfDay(day))];
  const out: string[] = [];
  if (!recs) return [aircraftId];
  if (!recs[aircraftId]) out.push(aircraftId);
  for (const [anchor, rec] of Object.entries(recs))
    if (rec.tail === aircraftId) out.push(anchor);
  return [...new Set(out)];
}

/** Why an aircraft can't fly at all on a day (null = it can). */
export function unavailable(
  state: GameState,
  a: Aircraft,
  day: SimTime,
): string | null {
  if (a.status !== "active") return "other";
  if (grounded(a, day) || grounded(a, day + DAY - 1)) return "maintenance";
  // Broken in the morning (a failure later in the day is covered when it happens, see coverFailure).
  const aog = a.maint?.aog;
  const morning = day + 6 * 60;
  if (aog && aog.from <= morning && aog.until > morning) return "technical";
  const acmi = acmiContractOf(state, a.id);
  if (acmi && acmi.status === "live") return "other";
  return null;
}

/** The flights of a rotation leaving on a day (outbound departures on that UTC day, charter flights on their days). */
function pairsOn(
  state: GameState,
  world: EngineWorld,
  anchorId: string,
  day: SimTime,
): FlightPair[] {
  return datedPairsOfAircraft(state, anchorId).filter((p) => {
    const route = state.routes[p.routeId];
    return (
      route &&
      !charterOff(state, route, day) &&
      pairDepartureUtc(world, route, p, day) !== null
    );
  });
}

/** Is a rotation's aircraft still away from yesterday (a night stop returning today)? */
function awayFromYesterday(
  state: GameState,
  world: EngineWorld,
  anchorId: string,
  day: SimTime,
): boolean {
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
function lineValueUsd(
  state: GameState,
  airline: Airline,
  pairs: FlightPair[],
): number {
  const last = state.finance[airline.id]?.history.at(-1);
  const toUsd = (state.fx.USD ?? 1) / (state.fx[airline.currency] ?? 1);
  let v = 0;
  for (const p of pairs) {
    const route = state.routes[p.routeId];
    const c = route?.charter
      ? state.charter?.contracts[route.charter]
      : undefined;
    if (c) {
      v += c.priceUsd * 1.6;
      continue;
    }
    const s = last?.routes[p.routeId];
    v +=
      s && s.flights > 0
        ? (2 * s.revenue * toUsd) / s.flights
        : 2 * 100 * (state.aircraft[p.aircraftId]?.seats ?? 150) * 0.7;
  }
  return v;
}

function blockHoursOf(
  state: GameState,
  world: EngineWorld,
  a: Aircraft,
  pairs: FlightPair[],
): number {
  return pairs.reduce((h, p) => {
    const route = state.routes[p.routeId];
    if (!route) return h;
    const { out, back } = pairBlocks(world, a.typeId, route);
    return h + (out + back) / 60;
  }, 0);
}

/** Every morning: which aircraft flies each line today. */
export function planTails(state: GameState, world: EngineWorld): void {
  if (!state.ops) return;
  const day = startOfDay(state.time);
  const key = String(day);
  const lines = (state.ops.lines ??= {});
  for (const k of Object.keys(lines))
    if (Number(k) < day - KEEP_DAYS * DAY) delete lines[k];
  // Failure covers last for the day they start: the next morning the broken aircraft's line gets a tail like any other.
  if (state.ops.covers)
    state.ops.covers = state.ops.covers.filter((c) => c.from >= day);
  if (lines[key]) return;
  const today: Record<string, LineDay> = {};
  for (const airline of Object.values(state.airlines)) {
    if (airline.controller !== "human") continue;
    planAirline(state, world, airline, day, today);
  }
  lines[key] = today;
}

/** A line's day: its flights, what it earns, block hours, first departure and when it is back at base. */
interface LineToday {
  anchor: Aircraft;
  pairs: FlightPair[];
  value: number;
  hours: number;
  firstDep: SimTime;
  lastArr: SimTime;
}

function lineToday(
  state: GameState,
  world: EngineWorld,
  airline: Airline,
  anchor: Aircraft,
  day: SimTime,
): LineToday | null {
  const pairs = pairsOn(state, world, anchor.id, day);
  if (!pairs.length) return null;
  let firstDep = Infinity;
  let lastArr = 0;
  let hours = 0;
  for (const p of pairs) {
    const route = state.routes[p.routeId]!;
    const dep = pairDepartureUtc(world, route, p, day)!;
    const { out, back } = pairBlocks(world, anchor.typeId, route);
    firstDep = Math.min(firstDep, dep);
    lastArr = Math.max(lastArr, dep + out + p.groundMin + back);
    hours += (out + back) / 60;
  }
  return {
    anchor,
    pairs,
    value: lineValueUsd(state, airline, pairs),
    hours,
    firstDep,
    lastArr,
  };
}

/** Aircraft still away from a night stop this morning: the tails of yesterday's lines that end today. */
export function awayTails(
  state: GameState,
  world: EngineWorld,
  airline: Airline,
  day: SimTime,
): Map<string, string> {
  const yesterday = state.ops?.lines?.[String(day - DAY)] ?? {};
  const out = new Map<string, string>();
  for (const a of Object.values(state.aircraft)) {
    if (
      a.airlineId !== airline.id ||
      a.status !== "active" ||
      !awayFromYesterday(state, world, a.id, day)
    )
      continue;
    const tail = yesterday[a.id]?.tail ?? a.id;
    if (state.aircraft[tail]) out.set(a.id, tail);
  }
  return out;
}

/** Block minutes each aircraft flew in the last seven days (from the flight records). */
function recentMinutes(
  state: GameState,
  airlineId: string,
): Map<string, number> {
  const m = new Map<string, number>();
  for (const f of state.ops?.history ?? []) {
    if (f.airlineId !== airlineId || f.status === "cancelled" || f.wet)
      continue;
    m.set(f.aircraftId, (m.get(f.aircraftId) ?? 0) + (f.arr - f.dep));
  }
  return m;
}

/** A-checks are done overnight once an aircraft is within this many flight hours or days of its limit (maintenance.ts);
 * ops control prepares it a little earlier with a line back at base early (2026-12-10). */
export const A_CHECK_EARLY = { hours: 14, days: 1 } as const;
const A_CHECK_PREP = { hours: 30, days: 2 } as const;

/** An A-check coming within about two days (by flight hours or calendar days). */
function aCheckSoon(state: GameState, a: Aircraft): boolean {
  const m = a.maint;
  if (!m) return false;
  const p = PROGRAMME[getAircraftType(a.typeId).category];
  return (
    m.fh - m.a.fh >= p.aFh - A_CHECK_PREP.hours ||
    state.time - m.a.at >= (p.aDays - A_CHECK_PREP.days) * DAY
  );
}

/** A small stable number per aircraft and day, so equal aircraft don't always get the same line. */
function jitter(id: string, day: SimTime): number {
  let h = day | 0;
  for (let i = 0; i < id.length; i++)
    h = (Math.imul(h ^ id.charCodeAt(i), 2654435761) >>> 0) % 1_000_003;
  return h / 1_000_003;
}

/**
 * Tail assignment for one subfleet's lines (2026-12-10): which aircraft of `pool` flies which line. Aircraft after an
 * overnight A-check only take lines leaving after it; an aircraft due for its A-check takes the line back earliest; the
 * rest share the lines so the least-flown aircraft take the longest ones. Spares and aircraft due for a check stay free
 * when there are more aircraft than lines.
 */
function assignTails(
  state: GameState,
  lines: LineToday[],
  pool: Aircraft[],
  recent: Map<string, number>,
  day: SimTime,
): Map<string, string> {
  const res = new Map<string, string>();
  const used = (recent: Map<string, number>, a: Aircraft) =>
    (recent.get(a.id) ?? 0) + jitter(a.id, day) * 30;
  const free = (a: Aircraft) =>
    (a.spare ? 2 : 0) + (aCheckSoon(state, a) ? 1 : 0);
  const order = [...pool].sort(
    (x, y) => free(x) - free(y) || used(recent, x) - used(recent, y),
  );
  const chosen = order.slice(0, lines.length);
  const rest = order.slice(lines.length);
  let left = [...lines];
  const give = (a: Aircraft, l: LineToday) => {
    res.set(l.anchor.id, a.id);
    left = left.filter((x) => x !== l);
  };
  const waiting: Aircraft[] = [];
  // After an overnight A-check: only lines leaving once it is done.
  for (const a of chosen) {
    const until = a.maint?.nightCheck ?? 0;
    if (until <= day) continue;
    const fits = left
      .filter((l) => l.firstDep >= until)
      .sort((x, y) => y.hours - x.hours);
    if (fits[0]) give(a, fits[0]);
  }
  // Due for its A-check: the line back at base earliest, so the check fits into a long night.
  for (const a of chosen) {
    if ((a.maint?.nightCheck ?? 0) > day || !aCheckSoon(state, a)) continue;
    const early = [...left].sort((x, y) => x.lastArr - y.lastArr)[0];
    if (early) give(a, early);
  }
  for (const a of chosen)
    if (
      ![...res.values()].includes(a.id) &&
      (a.maint?.nightCheck ?? 0) <= day &&
      !aCheckSoon(state, a)
    )
      waiting.push(a);
  // The rest: the longest lines to the aircraft that flew least this week.
  waiting.sort((x, y) => used(recent, x) - used(recent, y));
  left.sort((x, y) => y.hours - x.hours);
  for (const a of waiting) if (left[0]) give(a, left[0]);
  // Lines still open (an aircraft after its check had no line late enough): the aircraft left over.
  for (const a of rest) {
    const fits = left.find((l) => l.firstDep >= (a.maint?.nightCheck ?? 0));
    if (fits) give(a, fits);
  }
  return res;
}

function planAirline(
  state: GameState,
  world: EngineWorld,
  airline: Airline,
  day: SimTime,
  out: Record<string, LineDay>,
): void {
  const fleet = Object.values(state.aircraft).filter(
    (a) => a.airlineId === airline.id && a.status === "active",
  );
  for (const a of fleet)
    if (a.maint?.nightCheck !== undefined && a.maint.nightCheck < day)
      delete a.maint.nightCheck;
  const groups = new Map<string, { lines: LineToday[]; members: Aircraft[] }>();
  for (const a of fleet) {
    const g = subfleetOf(airline, a);
    const group =
      groups.get(g) ?? groups.set(g, { lines: [], members: [] }).get(g)!;
    group.members.push(a);
    const l = lineToday(state, world, airline, a, day);
    if (l) group.lines.push(l);
  }
  const away = awayTails(state, world, airline, day);
  const awaySet = new Set(away.values());
  const recent = recentMinutes(state, airline.id);
  const skill = opsSkill(airline);
  const policy = airline.occ?.wetLease ?? "planned";
  let moved = 0;
  let wet = 0;
  let cancelled = 0;
  let wetUsd = 0;
  for (const g of groups.values()) {
    if (!g.lines.length) continue;
    const taken = new Set<string>();
    const open: LineToday[] = [];
    // Lines still away from a night stop keep yesterday's aircraft (it is out there).
    for (const l of g.lines) {
      const tail = away.get(l.anchor.id);
      const t = tail ? state.aircraft[tail] : undefined;
      if (t && !unavailable(state, t, day)) {
        out[l.anchor.id] = { tail: t.id };
        taken.add(t.id);
      } else open.push(l);
    }
    // Out of service today (checks, refits, the paint shop, broken in the morning): their reasons for short lines.
    const outReasons = g.members
      .map((m) => unavailable(state, m, day))
      .filter((r): r is string => !!r);
    const pool = g.members.filter(
      (m) =>
        !taken.has(m.id) && !awaySet.has(m.id) && !unavailable(state, m, day),
    );
    // Too few aircraft: which lines fly. A head of operations ranks all lines by value; a duty team keeps the lines of
    // the aircraft in service and covers the others as far as it can (most valuable first).
    let flying = open;
    let short: LineToday[] = [];
    if (pool.length < open.length) {
      const outFirst = (l: LineToday) =>
        skill >= 2 ? 0 : Number(!!unavailable(state, l.anchor, day));
      const ranked = [...open].sort(
        (x, y) => outFirst(x) - outFirst(y) || y.value - x.value,
      );
      flying = ranked.slice(0, pool.length);
      short = ranked.slice(pool.length);
    }
    const tails = assignTails(state, flying, pool, recent, day);
    for (const l of flying) {
      const tail = tails.get(l.anchor.id);
      if (tail) {
        out[l.anchor.id] = { tail };
        if (unavailable(state, l.anchor, day)) moved++;
      } else short.push(l);
    }
    for (const l of short) {
      const reason = outReasons.shift() ?? "noAircraft";
      const allowed =
        policy === "all" || (policy === "planned" && reason === "maintenance");
      const costUsd =
        acmiRefUsd(
          state,
          world,
          airline,
          getAircraftType(l.anchor.typeId).category === "widebody",
          world.airportById.get(stationOf(airline, l.anchor))!,
          state.time,
        ) * blockHoursOf(state, world, l.anchor, l.pairs);
      if (allowed && l.value >= WET_VALUE_SHARE * costUsd) {
        out[l.anchor.id] = { tail: "wet", reason };
        wet++;
        wetUsd += costUsd;
      } else {
        out[l.anchor.id] = { tail: "none", reason };
        cancelled++;
      }
    }
  }
  if (wetUsd > 0) {
    const amount = Math.round(
      (wetUsd * (state.fx[airline.currency] ?? 1)) / (state.fx.USD ?? 1),
    );
    bookPnl(state, airline.id, "lease", amount);
    const wasPositive = airline.cash.amount >= 0;
    airline.cash = {
      amount: airline.cash.amount - amount,
      currency: airline.currency,
    };
    if (wasPositive && airline.cash.amount < 0)
      postMessage(state, {
        airlineId: airline.id,
        kind: "cashNegative",
        level: "warning",
        params: {},
      });
  }
  if (wet || cancelled) {
    postMessage(state, {
      airlineId: airline.id,
      kind: "occDay",
      level: cancelled ? "caution" : "info",
      params: {
        moved,
        wet,
        cancelled,
        amount: Math.round(
          (wetUsd * (state.fx[airline.currency] ?? 1)) / (state.fx.USD ?? 1),
        ),
        currency: airline.currency,
      },
    });
  }
}

/**
 * Can an A-check due this morning be done overnight at the base (2026-12-10)? From the aircraft's last arrival
 * yesterday, the check's hours must leave a line of its subfleet leaving later today, or an aircraft to spare. Returns
 * when the aircraft is free again, null when it can't (it is grounded for the day), undefined without ops records.
 */
export function nightCheckUntil(
  state: GameState,
  world: EngineWorld,
  a: Aircraft,
  hours: number,
): SimTime | null | undefined {
  const airline = state.airlines[a.airlineId];
  const day = startOfDay(state.time);
  if (!state.ops || !airline || state.ops.day !== day - DAY) return undefined;
  const flown = state.ops.flights
    .filter((f) => f.aircraftId === a.id && !f.wet && f.status !== "cancelled")
    .sort((x, y) => x.arr - y.arr);
  const last = flown.at(-1);
  if (last && last.toId !== stationOf(airline, a)) return null;
  const back = last ? last.arr + last.arrDelay : day - 6 * 60;
  const until = Math.max(day, back + hours * 60);
  const group = subfleetOf(airline, a);
  const members = Object.values(state.aircraft).filter(
    (m) =>
      m.airlineId === a.airlineId &&
      m.status === "active" &&
      subfleetOf(airline, m) === group,
  );
  const lines = members
    .map((m) => lineToday(state, world, airline, m, day))
    .filter((l): l is LineToday => !!l);
  const others = members.filter(
    (m) => m.id !== a.id && !unavailable(state, m, day),
  ).length;
  return others >= lines.length || lines.some((l) => l.firstDep >= until)
    ? until
    : null;
}

/** A line's number in its subfleet (1, 2, …; by the registration of the aircraft it was planned on), 0 if none. */
export function lineNumber(
  state: GameState,
  airline: Airline | undefined,
  anchorId: string,
): number {
  const anchor = state.aircraft[anchorId];
  if (!anchor || !airline) return 0;
  const group = subfleetOf(airline, anchor);
  const keys = Object.values(state.aircraft)
    .filter(
      (a) =>
        a.airlineId === anchor.airlineId &&
        subfleetOf(airline, a) === group &&
        pairsOfAircraft(state, a.id).length,
    )
    .map((a) => `${a.registration}|${a.id}`)
    .sort();
  return keys.indexOf(`${anchor.registration}|${anchor.id}`) + 1;
}

/** The lines an aircraft flies on a day according to ops control's plan (empty without a plan or a line). */
export function linesOf(
  state: GameState,
  aircraftId: string,
  day: SimTime,
): string[] {
  const recs = state.ops?.lines?.[String(startOfDay(day))];
  if (!recs) return [];
  return Object.entries(recs)
    .filter(([, r]) => r.tail === aircraftId)
    .map(([anchor]) => anchor);
}

/**
 * A technical failure: ops control looks for a free aircraft of the same subfleet at the base for the rest of the
 * repair (a spare for longer repairs, an aircraft without flights today for one that ends today). Returns the cover.
 */
export function coverFailure(
  state: GameState,
  world: EngineWorld,
  a: Aircraft,
): string | null {
  const aog = a.maint?.aog;
  const airline = state.airlines[a.airlineId];
  if (!aog || !airline || !state.ops) return null;
  const day = startOfDay(aog.from);
  const group = subfleetOf(airline, a);
  const recs = state.ops.lines?.[String(day)] ?? {};
  const busy = new Set([
    ...Object.values(recs).map((r) => r.tail),
    ...(state.ops.covers ?? [])
      .filter((c) => c.until > aog.from)
      .map((c) => c.by),
  ]);
  const sameDay = aog.until <= day + DAY;
  const away = new Set(awayTails(state, world, airline, day).values());
  const candidates = Object.values(state.aircraft).filter(
    (b) =>
      b.id !== a.id &&
      b.airlineId === a.airlineId &&
      subfleetOf(airline, b) === group &&
      !busy.has(b.id) &&
      !away.has(b.id) &&
      !unavailable(state, b, day) &&
      (b.spare || sameDay),
  );
  candidates.sort((x, y) => Number(!!y.spare) - Number(!!x.spare));
  const by = candidates[0];
  if (!by) return null;
  (state.ops.covers ??= []).push({
    aircraftId: a.id,
    by: by.id,
    from: aog.from,
    until: aog.until,
  });
  return by.id;
}

/** Aircraft of a subfleet free for a swap during the day (spares and aircraft without flights, not used today). */
export function freeForSwap(
  state: GameState,
  world: EngineWorld,
  airline: Airline,
  group: string,
  day: SimTime,
): Aircraft[] {
  const recs = state.ops?.lines?.[String(day)] ?? {};
  const used = new Set([
    ...Object.values(recs).map((r) => r.tail),
    ...(state.ops?.covers ?? [])
      .filter((c) => c.from < day + DAY && c.until > day)
      .map((c) => c.by),
  ]);
  // Without a plan for the day every line flies on its own aircraft.
  if (!state.ops?.lines?.[String(day)])
    for (const b of Object.values(state.aircraft))
      if (b.airlineId === airline.id && pairsOn(state, world, b.id, day).length)
        used.add(b.id);
  const away = new Set(awayTails(state, world, airline, day).values());
  return Object.values(state.aircraft)
    .filter(
      (b) =>
        b.airlineId === airline.id &&
        subfleetOf(airline, b) === group &&
        !used.has(b.id) &&
        !away.has(b.id) &&
        !unavailable(state, b, day),
    )
    .sort((x, y) => Number(!!y.spare) - Number(!!x.spare));
}

/** Rotations and aircraft per subfleet, for the screens. */
export function subfleetSummary(
  state: GameState,
  world: EngineWorld,
  airline: Airline,
): {
  group: string;
  station: string;
  typeId: string;
  cabin: string;
  rotations: number;
  aircraft: number;
  spares: number;
  shortDays: number;
}[] {
  const map = new Map<
    string,
    {
      group: string;
      station: string;
      typeId: string;
      cabin: string;
      rotations: number;
      aircraft: number;
      spares: number;
      shortDays: number;
      members: Aircraft[];
    }
  >();
  for (const a of Object.values(state.aircraft)) {
    if (a.airlineId !== airline.id || a.status !== "active") continue;
    const group = subfleetOf(airline, a);
    const g =
      map.get(group) ??
      map
        .set(group, {
          group,
          station: stationOf(airline, a),
          typeId: a.typeId,
          cabin: cabinCode(a.cabin),
          rotations: 0,
          aircraft: 0,
          spares: 0,
          shortDays: 0,
          members: [],
        })
        .get(group)!;
    g.aircraft++;
    if (a.spare) g.spares++;
    if (pairsOfAircraft(state, a.id).length) g.rotations++;
    g.members.push(a);
  }
  // Days in the next four weeks when checks leave a subfleet with fewer aircraft than rotations flying.
  for (const g of map.values()) {
    for (let d = 0; d < 28; d++) {
      const day = startOfDay(state.time) + d * DAY;
      const flying = g.members.filter(
        (a) => pairsOn(state, world, a.id, day).length,
      ).length;
      const ready = g.members.filter((a) => !plannedOut(a, day)).length;
      if (ready < flying) g.shortDays++;
    }
  }
  return [...map.values()]
    .map(({ members: _members, ...rest }) => rest)
    .sort((x, y) => y.aircraft - x.aircraft);
}

/** Out for a check, refit or repaint on a day (also checks planned but not started). */
function plannedOut(a: Aircraft, day: SimTime): boolean {
  if (grounded(a, day)) return true;
  const plan = a.maint?.plan;
  if (plan && day >= plan.start) {
    const days = plan.kind === "D" ? 30 : 10;
    return day < plan.start + days * DAY;
  }
  return false;
}

/** One row of the day's tail plan (for the screens). */
export interface TailRow {
  line: string;
  number: number;
  /** Aircraft id, "wet" or "none". */
  tail: string;
  reason?: string;
  flights: number[];
  hours: number;
  firstDep: SimTime;
}

/** Today's tail plan per subfleet: which aircraft flies which line (2026-12-10). */
export interface TailGroup {
  group: string;
  station: string;
  typeId: string;
  cabin: string;
  rows: TailRow[];
  /** Aircraft still on a line that began yesterday (away on a night stop or a long-haul trip): [line, tail]. */
  away: [string, string][];
  /** Aircraft flying no line today (spares, out of service, free). */
  free: string[];
}

export function tailPlan(
  state: GameState,
  world: EngineWorld,
  airline: Airline,
  time: SimTime,
): TailGroup[] {
  const day = startOfDay(time);
  const recs = state.ops?.lines?.[String(day)];
  const away = awayTails(state, world, airline, day);
  const groups = new Map<string, TailGroup>();
  for (const a of Object.values(state.aircraft)) {
    if (a.airlineId !== airline.id || a.status !== "active") continue;
    const group = subfleetOf(airline, a);
    const g =
      groups.get(group) ??
      groups
        .set(group, {
          group,
          station: stationOf(airline, a),
          typeId: a.typeId,
          cabin: cabinCode(a.cabin),
          rows: [],
          away: [],
          free: [],
        })
        .get(group)!;
    const l = lineToday(state, world, airline, a, day);
    const awayTail = away.get(a.id);
    if (!l && awayTail) g.away.push([a.id, awayTail]);
    if (!l) continue;
    const rec = recs?.[a.id];
    g.rows.push({
      line: a.id,
      number: lineNumber(state, airline, a.id),
      tail: rec?.tail ?? a.id,
      ...(rec?.reason ? { reason: rec.reason } : {}),
      flights: l.pairs.map((p) => p.flightNumber).sort((x, y) => x - y),
      hours: l.hours,
      firstDep: l.firstDep,
    });
  }
  for (const g of groups.values()) {
    const used = new Set([
      ...g.rows.map((r) => r.tail),
      ...g.away.map(([, t]) => t),
    ]);
    g.free = Object.values(state.aircraft)
      .filter(
        (a) =>
          a.airlineId === airline.id &&
          a.status === "active" &&
          subfleetOf(airline, a) === g.group &&
          !used.has(a.id),
      )
      .map((a) => a.id);
    g.rows.sort((x, y) => x.number - y.number);
  }
  return [...groups.values()]
    .filter((g) => g.rows.length || g.away.length)
    .sort(
      (x, y) => y.rows.length + y.away.length - x.rows.length - x.away.length,
    );
}
