// Planning single dates (2026-12-23): checks and books extra flights, rests regular ones, suggests both for a holiday or
// an event, and keeps the plans possible when aircraft or the timetable change meanwhile.
import { getAircraftType, isFreighter } from '../data/aircraft';
import { ODD_MIN } from '../data/flightTimes';
import { careEur, CLAIM_SHARE, EU261_COUNTRIES, eu261Eur } from '../data/maintenance';
import { EXTRA_CREW_SHARE, EXTRA_PULL, FREE_CANCEL_DAYS, PEAK_FROM, PLAN_AHEAD_DAYS, QUIET_BELOW, RECAPTURE } from '../data/specialDays';
import { stationOf } from './bases';
import { routeForecast } from './bookings';
import { minTurn } from './businessModel';
import { acmiContractOf, charterOff, contractBusy } from './charter';
import { book, nextId, postMessage } from './core';
import { crewCostPerBlockHourUsd } from './crews';
import { dutyProblem } from './duty';
import { priceLevelAt } from './era';
import { bookPnl } from './fleet';
import { goodGround, tripMisfit } from './flightTimes';
import { money } from './money';
import { noiseProblem } from './noise';
import { checkLegs, curfewProblem, datedPairsOfAircraft, extrasOf, freeFlightNumber, grounded, pairBlocks, pairDepartureUtc, pairTimes, pairsOfRoute, restsOn, tripShape } from './schedule';
import { outOfSeason } from './seasons';
import { freeSlots } from './slots';
import { dayFactor, type SpecialPeriod } from './specialDays';
import type { Aircraft, Airline, BookingRecord, CabinClass, ExtraFlight, FlightPair, GameState, Route } from './state';
import { dayBit, hasDay } from './timetable';
import { MINUTES_PER_DAY, startOfDay, startOfWeek, toDate, weekdayOf, type SimTime } from './time';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;

export interface ExtraSpec {
  routeId: string;
  aircraftId: string;
  dep: number;
  groundMin: number;
  /** 00:00 UTC of the departure day. */
  date: SimTime;
}
export interface DateChange {
  extras?: ExtraSpec[];
  /** Regular flights resting on a date. */
  rest?: { pairId: string; date: SimTime }[];
  /** Flights that rest flying again. */
  restore?: { pairId: string; date: SimTime }[];
  /** Extra flights taken back. */
  remove?: string[];
  /** Plans of the head of network: changes that no longer fit are left out (refused only if none fits). */
  lenient?: boolean;
}
export type DateError = 'dateInvalid' | 'extraUnknown' | 'overlap' | 'extraNoSlot' | 'extraAircraft' | 'curfewHub' | 'curfewDestination' | 'dutyTooLong' | 'range' | 'timeInvalid' | 'noiseBanned' | 'routeUnknown' | 'notDetailed';

/** When an aircraft is busy around a date (UTC minutes, turnaround included). */
function busyAround(state: GameState, world: EngineWorld, a: Aircraft, date: SimTime, except?: string): [number, number][] {
  const turn = minTurn(state, a.airlineId, getAircraftType(a.typeId).category);
  const out: [number, number][] = [];
  for (const p of datedPairsOfAircraft(state, a.id)) {
    if (p.id === except) continue;
    const route = state.routes[p.routeId];
    if (!route) continue;
    const { out: o, back } = pairBlocks(world, a.typeId, route);
    for (let d = -3; d <= 2; d++) {
      const day = date + d * DAY;
      if (charterOff(state, route, day)) continue;
      const dep = pairDepartureUtc(world, route, p, day);
      if (dep !== null) out.push([dep, dep + o + p.groundMin + back + turn]);
    }
  }
  const week = startOfWeek(date);
  for (const [x, y] of contractBusy(state, world, a.id, [date, date + 2 * DAY])) for (const s of [-7, 0, 7]) out.push([week + x + s * DAY, week + y + s * DAY]);
  return out;
}

/** Can this aircraft be planned for an extra flight on a date at all? */
function available(state: GameState, a: Aircraft, date: SimTime): boolean {
  if (a.status !== 'active' || a.spare || grounded(a, date) || isFreighter(getAircraftType(a.typeId))) return false;
  if (a.lease && a.lease.endAt < date + 3 * DAY) return false;
  if (a.winter && a.winter.from < date + 2 * DAY && a.winter.until > date) return false;
  const acmi = acmiContractOf(state, a.id);
  if (acmi && acmi.from < date + 2 * DAY && acmi.until > date) return false;
  const check = a.maint?.plan;
  return !check || date + 2 * DAY <= check.start || date > check.start + 45 * DAY;
}

/** What stops an extra flight (null = it can fly). */
export function extraProblem(state: GameState, world: EngineWorld, airlineId: string, x: ExtraSpec, except?: string): DateError | null {
  const route = state.routes[x.routeId];
  if (!route || route.airlineId !== airlineId || route.charter || route.freight) return 'routeUnknown';
  if (x.date !== startOfDay(x.date) || x.date <= state.time || x.date > state.time + PLAN_AHEAD_DAYS * DAY || outOfSeason(route, x.date)) return 'dateInvalid';
  const a = state.aircraft[x.aircraftId];
  if (!a || a.airlineId !== airlineId || stationOf(state.airlines[airlineId]!, a) !== route.originId || !available(state, a, x.date)) return 'extraAircraft';
  const type = getAircraftType(a.typeId);
  if (!Number.isInteger(x.dep) || x.dep < 0 || x.dep >= DAY || x.dep % 5 || !Number.isInteger(x.groundMin) || x.groundMin < minTurn(state, airlineId, type.category) || x.groundMin > DAY) return 'timeInvalid';
  if (checkLegs(world, type, route)) return 'range';
  const curfew = curfewProblem(world, type.id, route, x, x.date);
  if (curfew) return curfew;
  if (dutyProblem(world, type.id, route, x, x.date)) return 'dutyTooLong';
  if (noiseProblem(world, a, route, x, x.date)) return 'noiseBanned';
  const dep = pairDepartureUtc(world, route, { dep: x.dep, days: dayBit(weekdayOf(x.date)) }, x.date)!;
  const { out, back } = pairBlocks(world, type.id, route);
  const mine: [number, number] = [dep, dep + out + x.groundMin + back + minTurn(state, airlineId, type.category)];
  if (busyAround(state, world, a, x.date, except).some(([s, e]) => mine[0] < e && s < mine[1])) return 'overlap';
  // Slots for one day ("ad hoc"): the coordinator's free ones in those hours.
  const t = pairTimes(world, type.id, route, x, x.date);
  const hour = (min: number) => Math.floor((((weekdayOf(x.date) * DAY + min) % (7 * DAY)) + 7 * DAY) % (7 * DAY) / 60);
  for (const [airport, min] of [[route.originId, t.outDep], [route.destinationId, t.outArr], [route.destinationId, t.backDep], [route.originId, t.backArr]] as const) {
    if (freeSlots(state, world, airport, hour(min)) < 1) return 'extraNoSlot';
  }
  return null;
}

/** Takes a flight's sold tickets away: passengers move to the airline's other flights of the day as far as there is
 * room, the others get their money back, and compensation when told less than two weeks ahead. Returns who was left. */
function clearBookings(state: GameState, world: EngineWorld, airline: Airline, route: Route, pair: Pick<FlightPair, 'id'>, date: SimTime): number {
  const all = Object.entries(state.bookings ?? {});
  let left = 0;
  for (const dir of [0, 1] as const) {
    for (const [id, rec] of all) {
      if (rec.key !== `${pair.id}:${dir}` || rec.dep < date - DAY || rec.dep >= date + (dir === 0 ? 1.5 : 3) * DAY) continue;
      delete state.bookings![id];
      const others = all.filter(([k, r]) => state.bookings![k] && r.routeId === route.id && r.key.endsWith(`:${dir}`) && Math.abs(r.dep - rec.dep) < DAY).map(([, r]) => r);
      left += moveTickets(rec, others);
    }
  }
  left = Math.round(left);
  const notice = (date - state.time) / DAY;
  if (left > 0 && notice < FREE_CANCEL_DAYS) {
    const eu = [airline.hubId, route.originId].some((id) => EU261_COUNTRIES.has(world.airportById.get(id)?.country ?? ''));
    const eur = left * ((notice < 2 ? careEur(4) : 0) + (eu && toDate(state.time).getUTCFullYear() >= 2005 ? CLAIM_SHARE * eu261Eur(route.distanceKm) : 0)) * priceLevelAt(state.time);
    if (eur > 0) bookPnl(state, airline.id, 'disruption', -book(state, airline.id, 'compensation', money(-Math.round(eur), 'EUR')).amount);
  }
  return left;
}

const sum = (o: Record<string, number> | undefined) => Object.values(o ?? {}).reduce((a, b) => a + b, 0);
/** Moves tickets to other flights with room, class by class; returns the passengers left without a seat. */
export function moveTickets(rec: BookingRecord, others: BookingRecord[]): number {
  let left = 0;
  (['F', 'J', 'W', 'Y'] as CabinClass[]).forEach((cls, i) => {
    const total = sum(rec.sold[cls]);
    let rest = total;
    for (const o of others) {
      if (rest <= 0.01) break;
      const room = Math.max(0, (o.cap[i] ?? 0) - sum(o.sold[cls]));
      const f = Math.min(1, room / rest) * (rest / total);
      if (f <= 0) continue;
      const sold = (o.sold[cls] ??= {});
      for (const [b, n] of Object.entries(rec.sold[cls] ?? {})) sold[b] = (sold[b] ?? 0) + n * f;
      for (const k of ['transfer', 'business', 'businessValue', 'transferValue', 'value'] as const) {
        const v = rec[k]?.[cls];
        if (v) (o[k] ??= {})[cls] = (o[k]![cls] ?? 0) + v * f;
      }
      rest -= total * f;
    }
    left += rest;
  });
  return left;
}

/** Applies date changes: all of them, or none with the reason. */
export function applyDates(state: GameState, world: EngineWorld, airlineId: string, change: DateChange): DateError | null {
  const airline = state.airlines[airlineId];
  if (!airline) return 'routeUnknown';
  if (state.options.scheduling !== 'detailed') return 'notDetailed';
  if (change.lenient) {
    let error: DateError | null = null;
    let done = 0;
    for (const one of [...(change.rest ?? []).map((r) => ({ rest: [r] })), ...(change.extras ?? []).map((x) => ({ extras: [x] }))]) {
      const e = applyDates(state, world, airlineId, one);
      if (e) error ??= e;
      else done++;
    }
    return done ? null : error;
  }
  const future = (d: SimTime) => d === startOfDay(d) && d > state.time && d <= state.time + PLAN_AHEAD_DAYS * DAY;
  const pairOf = (id: string) => (state.flights[id]?.airlineId === airlineId && !state.routes[state.flights[id]!.routeId]?.charter ? state.flights[id] : undefined);
  for (const r of [...(change.rest ?? []), ...(change.restore ?? [])]) {
    const p = pairOf(r.pairId);
    if (!p) return 'routeUnknown';
    if (!future(r.date) || !hasDay(p.days, weekdayOf(r.date))) return 'dateInvalid';
  }
  for (const id of change.remove ?? []) if (state.extraFlights?.[id]?.airlineId !== airlineId) return 'extraUnknown';
  // Tried first with the rests in place (they free aircraft), then undone if an extra flight doesn't fit.
  const oldOff = new Map<string, SimTime[] | undefined>();
  const setOff = (p: FlightPair, off: SimTime[]) => {
    if (!oldOff.has(p.id)) oldOff.set(p.id, p.off);
    if (off.length) p.off = off;
    else delete p.off;
  };
  const taken = (change.remove ?? []).map((id) => state.extraFlights![id]!);
  for (const x of taken) delete state.extraFlights![x.id];
  for (const r of change.rest ?? []) {
    const p = pairOf(r.pairId)!;
    if (!restsOn(p, r.date)) setOff(p, [...(p.off ?? []), r.date].sort((a, b) => a - b));
  }
  const added: string[] = [];
  let error: DateError | null = null;
  for (const x of change.extras ?? []) {
    error = extraProblem(state, world, airlineId, x);
    if (error) break;
    const id = nextId(state, 'X');
    (state.extraFlights ??= {})[id] = { id, airlineId, routeId: x.routeId, aircraftId: x.aircraftId, flightNumber: extraNumber(state, airlineId), dep: x.dep, days: dayBit(weekdayOf(x.date)), groundMin: x.groundMin, date: x.date };
    added.push(id);
  }
  // A flight that rests can fly again only if its aircraft hasn't been given something else that day.
  if (!error) {
    for (const r of change.restore ?? []) {
      const p = pairOf(r.pairId)!;
      const a = state.aircraft[p.aircraftId];
      const route = state.routes[p.routeId]!;
      if (!a || !restsOn(p, r.date)) continue;
      const busy = busyAround(state, world, a, r.date, p.id);
      const dep = pairDepartureUtc(world, route, { dep: p.dep, days: p.days }, r.date)!;
      const { out, back } = pairBlocks(world, a.typeId, route);
      if (busy.some(([s, e]) => dep < e && s < dep + out + p.groundMin + back)) {
        error = 'overlap';
        break;
      }
      setOff(p, (p.off ?? []).filter((d) => d !== r.date));
    }
  }
  if (error) {
    for (const id of added) delete state.extraFlights![id];
    for (const x of taken) state.extraFlights![x.id] = x;
    for (const [id, off] of oldOff) {
      if (off) state.flights[id]!.off = off;
      else delete state.flights[id]!.off;
    }
    return error;
  }
  for (const r of change.rest ?? []) clearBookings(state, world, airline, state.routes[pairOf(r.pairId)!.routeId]!, { id: r.pairId }, r.date);
  for (const x of taken) if (state.routes[x.routeId]) clearBookings(state, world, airline, state.routes[x.routeId]!, x, x.date);
  return null;
}

/** Extra flights have numbers of their own, from 9001 (as airlines number their extra sections). */
function extraNumber(state: GameState, airlineId: string): number {
  const used = new Set(Object.values(state.extraFlights ?? {}).filter((x) => x.airlineId === airlineId).map((x) => x.flightNumber));
  let n = 9001;
  while (used.has(n)) n += 2;
  return n < 9999 ? n : freeFlightNumber(state, airlineId, 7001);
}

/** Every morning, before the day is planned: past dates are forgotten; extra flights of the next two weeks whose aircraft
 * has gone or is busy now get another one, or are cancelled with a message. */
export function datesDailyStep(state: GameState, world: EngineWorld): void {
  for (const p of Object.values(state.flights)) {
    if (!p.off) continue;
    p.off = p.off.filter((d) => d >= state.time - 3 * DAY);
    if (!p.off.length) delete p.off;
  }
  for (const x of Object.values(state.extraFlights ?? {})) {
    const route = state.routes[x.routeId];
    const airline = state.airlines[x.airlineId];
    if (!route || !airline || x.date < state.time - 3 * DAY) {
      delete state.extraFlights![x.id];
      continue;
    }
    if (x.date <= state.time || x.date > state.time + 14 * DAY) continue;
    const ok = (aircraftId: string) => {
      const e = extraProblem(state, world, x.airlineId, { ...x, aircraftId }, x.id);
      // (Its slots were given when it was planned.)
      return e === null || e === 'extraNoSlot';
    };
    if (ok(x.aircraftId)) continue;
    const seats = state.aircraft[x.aircraftId]?.seats ?? 180;
    const other = Object.values(state.aircraft)
      .filter((a) => a.airlineId === x.airlineId && a.id !== x.aircraftId)
      .sort((a, b) => Math.abs(a.seats - seats) - Math.abs(b.seats - seats) || a.id.localeCompare(b.id))
      .find((a) => ok(a.id));
    if (other) {
      x.aircraftId = other.id;
      continue;
    }
    delete state.extraFlights![x.id];
    clearBookings(state, world, airline, route, x, x.date);
    postMessage(state, { airlineId: x.airlineId, kind: 'extraCancelled', level: 'caution', params: { flight: `${airline.iata} ${x.flightNumber}`, route: name(world, route), at: x.date } });
  }
}

const name = (world: EngineWorld, r: Route) => `${world.airportById.get(r.originId)?.iata ?? r.originId}–${world.airportById.get(r.destinationId)?.iata ?? r.destinationId}`;

/** Overtime of the crews on a day's extra flights (USD), by airline: they fly on their days off. */
export function extraCrewUsd(state: GameState, world: EngineWorld, day: SimTime): Map<string, number> {
  const out = new Map<string, number>();
  for (const x of Object.values(state.extraFlights ?? {})) {
    if (x.date !== day) continue;
    const cost = overtimeUsd(state, world, x);
    if (cost) out.set(x.airlineId, (out.get(x.airlineId) ?? 0) + cost);
  }
  return out;
}
function overtimeUsd(state: GameState, world: EngineWorld, x: Pick<ExtraFlight, 'airlineId' | 'aircraftId' | 'routeId'>): number {
  const a = state.aircraft[x.aircraftId];
  const route = state.routes[x.routeId];
  const airline = state.airlines[x.airlineId];
  if (!a || !route || !airline) return 0;
  const { out, back } = pairBlocks(world, a.typeId, route);
  return EXTRA_CREW_SHARE * crewCostPerBlockHourUsd(world, airline, getAircraftType(a.typeId), a.seats, a.cabin, route.originId) * ((out + back) / 60);
}

// ─── Suggestions ────────────────────────────────────────────────────────────────

export interface DateIdea {
  /** Estimated effect on the result (USD, once). */
  gain: number;
  routeId: string;
  date: SimTime;
  /** How busy the day is on the route (1 = ordinary). */
  factor: number;
  extra?: ExtraSpec;
  rest?: { pairId: string; date: SimTime; dep: number };
}

/** Expected travellers and seats per flight of a route's normal day, and its money per passenger and per flight (USD). */
function routeFacts(state: GameState, world: EngineWorld, route: Route) {
  const k = (state.fx[state.airlines[route.airlineId]?.currency ?? 'USD'] ?? 1) / (state.fx.USD ?? 1);
  const weeks = (state.finance[route.airlineId]?.history ?? []).slice(-4).map((w) => w.routes[route.id]).filter((s) => s && s.flights > 0 && s.pax > 0);
  if (!weeks.length) return null;
  const total = (f: (s: NonNullable<(typeof weeks)[number]>) => number) => weeks.reduce((n, s) => n + f(s!), 0);
  const demand = routeForecast(state, world, route);
  let business = 0;
  let leisure = 0;
  let transfer = 0;
  let n = 0;
  for (const d of demand.values()) {
    n++;
    for (const c of Object.values(d.classes)) {
      business += c.business;
      leisure += c.leisure;
      transfer += c.transfer;
    }
  }
  if (!n) return null;
  return { fare: total((s) => s.revenue) / total((s) => s.pax) / k, cost: total((s) => s.directCosts) / total((s) => s.flights) / k, business: business / n, leisure: leisure / n, transfer: transfer / n };
}

/** Travellers a day brings against an ordinary one, all kinds together. */
export function busyness(world: EngineWorld, route: Route, mix: { business: number; leisure: number; transfer: number }, day: SimTime): number {
  const f = dayFactor(world, route.originId, route.destinationId, day);
  const all = mix.business + mix.leisure + mix.transfer || 1;
  return (mix.business * f.business + mix.leisure * f.leisure + mix.transfer * (0.3 * f.business + 0.7 * f.leisure)) / all;
}

/**
 * Suggestions for a holiday or event: regular flights to rest on its quiet days (another flight goes that day, or hardly
 * anybody travels), then extra flights on its full days with aircraft that are free, the most valuable first.
 */
export function suggestDates(state: GameState, world: EngineWorld, airline: Airline, period: Pick<SpecialPeriod, 'from' | 'until' | 'routes'>, max = 40): DateIdea[] {
  const first = Math.max(startOfDay(state.time) + 3 * DAY, period.from);
  const last = Math.min(period.until, startOfDay(state.time) + PLAN_AHEAD_DAYS * DAY);
  const ideas: DateIdea[] = [];
  const wanted: (DateIdea & { route: Route })[] = [];
  const undo: (() => void)[] = [];
  try {
    for (const routeId of period.routes) {
      const route = state.routes[routeId];
      const facts = route && routeFacts(state, world, route);
      if (!route || !facts) continue;
      const travellers = facts.business + facts.leisure + facts.transfer;
      const extras = extrasOf(state, route.id);
      for (let day = first; day <= last; day += DAY) {
        if (outOfSeason(route, day)) continue;
        const flying = pairsOfRoute(state, route.id).filter((p) => hasDay(p.days, weekdayOf(day)) && !restsOn(p, day));
        const now = flying.length + extras.filter((x) => x.date === day).length;
        if (!flying.length) continue;
        const seats = flying.reduce((n, p) => n + (state.aircraft[p.aircraftId]?.seats ?? 0), 0) / flying.length;
        const f = busyness(world, route, facts, day);
        // Passengers a day carries with n flights sharing `units` normal flights' travellers.
        const carried = (n: number, units: number) => (n > 0 ? 2 * n * Math.min(seats * 0.97, (travellers * f * units) / n) : 0);
        const base = carried(now, now);
        if (f < QUIET_BELOW && day >= startOfDay(state.time) + FREE_CANCEL_DAYS * DAY && (flying.length > 1 || f < 0.6)) {
          const gain = 2 * facts.cost - (base - carried(now - 1, now - 1 + RECAPTURE)) * facts.fare;
          // The one leaving latest rests: Christmas Eve's evening flights, New Year's Eve's.
          const p = [...flying].sort((a, b) => b.dep - a.dep)[0]!;
          if (gain > 500) {
            ideas.push({ gain, routeId, date: day, factor: f, rest: { pairId: p.id, date: day, dep: p.dep } });
            const off = p.off;
            p.off = [...(off ?? []), day];
            undo.push(() => {
              if (off) p.off = off;
              else delete p.off;
            });
          }
        } else if (f >= PEAK_FROM && now === flying.length) {
          const more = (carried(now + 1, now + EXTRA_PULL) - base) * facts.fare - 2 * facts.cost;
          if (more > 500) wanted.push({ gain: more, routeId, date: day, factor: f, route });
        }
      }
    }
    for (const w of wanted.sort((a, b) => b.gain - a.gain)) {
      if (ideas.filter((x) => x.extra).length >= max) break;
      const x = findExtra(state, world, airline, w.route, w.date);
      if (!x) continue;
      const gain = w.gain - overtimeUsd(state, world, { airlineId: airline.id, aircraftId: x.aircraftId, routeId: x.routeId });
      if (gain < 500) continue;
      ideas.push({ gain, routeId: w.routeId, date: w.date, factor: w.factor, extra: x });
      const id = `try${ideas.length}`;
      (state.extraFlights ??= {})[id] = { ...x, id, airlineId: airline.id, flightNumber: 0, days: dayBit(weekdayOf(x.date)) };
      undo.push(() => delete state.extraFlights![id]);
    }
  } finally {
    undo.reverse().forEach((u) => u());
  }
  return ideas.sort((a, b) => a.date - b.date || b.gain - a.gain);
}

/** How busy each day of a period is for the airline's routes it touches (1 = an ordinary day; weighted by travellers). */
export function periodDays(state: GameState, world: EngineWorld, period: Pick<SpecialPeriod, 'from' | 'until' | 'routes'>): { day: SimTime; factor: number }[] {
  const routes = period.routes.flatMap((id) => {
    const route = state.routes[id];
    const facts = route && routeFacts(state, world, route);
    return route && facts ? [{ route, facts, weight: (facts.business + facts.leisure + facts.transfer) * Math.max(1, route.frequency) }] : [];
  });
  const all = routes.reduce((n, r) => n + r.weight, 0);
  const out: { day: SimTime; factor: number }[] = [];
  if (!all) return out;
  for (let day = period.from; day <= period.until; day += DAY) out.push({ day, factor: routes.reduce((n, r) => n + r.weight * busyness(world, r.route, r.facts, day), 0) / all });
  return out;
}

/** A free aircraft and a usual time for an extra flight on a date, away from the route's other flights (null = none). */
export function findExtra(state: GameState, world: EngineWorld, airline: Airline, route: Route, date: SimTime): ExtraSpec | null {
  const own = pairsOfRoute(state, route.id);
  const model = state.aircraft[own[0]?.aircraftId ?? ''] ?? state.aircraft[route.aircraftId];
  if (!model) return null;
  const others = [...own.filter((p) => hasDay(p.days, weekdayOf(date)) && !restsOn(p, date)), ...extrasOf(state, route.id).filter((x) => x.date === date)].map((p) => p.dep);
  const wide = getAircraftType(model.typeId).category === 'widebody';
  const fleet = Object.values(state.aircraft)
    .filter((a) => a.airlineId === airline.id && stationOf(airline, a) === route.originId && available(state, a, date) && (getAircraftType(a.typeId).category === 'widebody') === wide)
    .sort((a, b) => Math.abs(a.seats - model.seats) - Math.abs(b.seats - model.seats) || a.id.localeCompare(b.id));
  const busy = new Map(fleet.map((a) => [a.id, busyAround(state, world, a, date)]));
  const deps = Array.from({ length: 33 }, (_, i) => 6 * 60 + i * 30);
  let best: { x: ExtraSpec; score: number } | null = null;
  for (const [i, a] of fleet.entries()) {
    const turn = minTurn(state, airline.id, getAircraftType(a.typeId).category);
    const shape = tripShape(world, a.typeId, route, date);
    for (const dep of deps) {
      const groundMin = goodGround(shape, dep, turn);
      const odd = Math.max(...tripMisfit(shape, dep, groundMin));
      if (odd >= ODD_MIN) continue;
      const gap = Math.min(DAY, ...others.map((o) => Math.abs(o - dep)));
      const score = odd + Math.max(0, 150 - gap) + i * 4;
      if (best && score >= best.score) continue;
      const start = pairDepartureUtc(world, route, { dep, days: dayBit(weekdayOf(date)) }, date)!;
      const end = start + shape.out + groundMin + shape.back + turn;
      if (busy.get(a.id)!.some(([s, e]) => start < e && s < end)) continue;
      const x: ExtraSpec = { routeId: route.id, aircraftId: a.id, dep, groundMin, date };
      if (!extraProblem(state, world, airline.id, x)) best = { x, score };
    }
  }
  return best?.x ?? null;
}

/** The change a list of suggestions makes. */
export const changeOf = (ideas: readonly DateIdea[]): DateChange => ({
  extras: ideas.flatMap((i) => (i.extra ? [i.extra] : [])),
  rest: ideas.flatMap((i) => (i.rest ? [{ pairId: i.rest.pairId, date: i.rest.date }] : [])),
});
