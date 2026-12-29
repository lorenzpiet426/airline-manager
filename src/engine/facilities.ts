// What the airline runs itself at its stations (2026-12-29, step 3 of the own airports): own ground handling, a transfer
// team or a baggage sorting system, a cargo centre; each also for others where that is usual. What they change on the
// flights (cheaper handling, bags, quicker connections, freight) is read by the route model through `stationWork`; running
// costs, other customers' money and the write-off are booked here every day.
import { homeCosts } from '../data/homeCosts';
import {
  CARGO_CENTRE, CARGO_SIZES, FACILITY_FIRST_PAYMENT, FACILITY_KINDS, FACILITY_RESALE, HANDLING, HANGAR_OTHERS, OTHERS_RAMP_MONTHS, TRANSFER,
  TRANSFER_MIN_PAX, type CargoSize, type FacilityKind,
} from '../data/facilities';
import { getAircraftType } from '../data/aircraft';
import { HANGARS } from '../data/maintenance';
import { inSingleMarket } from '../data/aviationMarkets';
import { stationsOf } from './bases';
import { airportKt } from './cargo';
import { book, postMessage } from './core';
import { wageFactor } from './economics';
import { priceLevelAt } from './era';
import { hubGatesCached } from './hub';
import { convert, money } from './money';
import type { Airline, Facility, GameState, Hangar } from './state';
import { addMonths, MINUTES_PER_DAY, startOfDay, toDate, type SimTime } from './time';
import type { EngineWorld } from './world';

const YEAR = 365.25 * MINUTES_PER_DAY;
export type FacilityError = 'baseUnknown' | 'facilityInvalid' | 'facilityExists' | 'facilityTooSmall' | 'facilityFreight' | 'handlingRules' | 'facilityUnknown' | 'insufficientCash';
export interface FacilityPlan {
  kind: FacilityKind;
  /** Cargo centre: thousand tonnes a year. */
  size?: CargoSize;
}

export const isReady = (f: Facility, time: SimTime): boolean => f.readyAt <= time;
export const facilitiesAt = (airline: Airline | undefined, airportId: string): Facility[] => (airline?.facilities ?? []).filter((f) => f.airportId === airportId);

/** Aircraft on the ground at once at the busiest moment, and flights leaving a week (normal week). */
export function stationSize(state: GameState, world: EngineWorld, airlineId: string, airportId: string): { peak: number; departures: number } {
  const g = hubGatesCached(state, world, airlineId, airportId);
  return { peak: g.peak, departures: g.visits.reduce((n, v) => n + v.keys.filter((k) => k.endsWith(':0')).length, 0) };
}

/** Passengers changing planes there last week. */
export function connectingPerWeek(state: GameState, airline: Airline, airportId: string): number {
  const week = state.finance[airline.id]?.history.at(-1);
  if (!week) return 0;
  let n = 0;
  // Each of them is counted on two flights.
  for (const [id, r] of Object.entries(week.routes)) if (state.routes[id]?.originId === airportId) n += (r.transfer ?? 0) / 2;
  return n;
}

/** The airline's own freight through a station last week (tonnes). */
export function ownFreightPerWeek(state: GameState, airline: Airline, airportId: string): number {
  const week = state.finance[airline.id]?.history.at(-1);
  if (!week) return 0;
  let n = 0;
  for (const [id, r] of Object.entries(week.routes)) {
    const route = state.routes[id];
    if (route && (route.originId === airportId || route.destinationId === airportId)) n += r.cargoT ?? 0;
  }
  return n;
}

/** What it costs to set up (USD today) and the months until it works. */
export function facilityQuote(state: GameState, world: EngineWorld, airline: Airline, airportId: string, p: FacilityPlan): { usd: number; now: number; months: number; readyAt: SimTime } {
  const level = priceLevelAt(state.time);
  let usd: number;
  let months: number;
  if (p.kind === 'handling') {
    usd = HANDLING.baseUsd + HANDLING.perStandUsd * stationSize(state, world, airline.id, airportId).peak;
    months = HANDLING.months;
  } else if (p.kind === 'cargo') {
    usd = CARGO_CENTRE.usd[p.size ?? 50];
    months = CARGO_CENTRE.months;
  } else {
    const t = TRANSFER[p.kind];
    usd = t.baseUsd + t.perPaxUsd * connectingPerWeek(state, airline, airportId) * 52;
    months = t.months;
  }
  usd *= level;
  return { usd, now: months > 12 ? usd * FACILITY_FIRST_PAYMENT : usd, months, readyAt: startOfDay(addMonths(state.time, months)) };
}

export function facilityProblem(state: GameState, world: EngineWorld, airlineId: string, airportId: string, p: FacilityPlan): FacilityError | null {
  const airline = state.airlines[airlineId]!;
  if (!stationsOf(airline).includes(airportId)) return 'baseUnknown';
  if (!FACILITY_KINDS.includes(p.kind) || (p.kind === 'cargo' && !CARGO_SIZES.includes(p.size!))) return 'facilityInvalid';
  const there = facilitiesAt(airline, airportId);
  if (there.some((f) => f.kind === p.kind) || (p.kind === 'transferTeam' && there.some((f) => f.kind === 'transferSystem'))) return 'facilityExists';
  const country = world.airportById.get(airportId)?.country ?? '';
  if (p.kind === 'handling') {
    if (toDate(state.time).getUTCFullYear() < HANDLING.euFrom && inSingleMarket(country, toDate(state.time).toISOString().slice(0, 10))) return 'handlingRules';
    if (!stationSize(state, world, airlineId, airportId).departures) return 'facilityTooSmall';
  }
  if ((p.kind === 'transferTeam' || p.kind === 'transferSystem') && connectingPerWeek(state, airline, airportId) < TRANSFER_MIN_PAX[p.kind]) return 'facilityTooSmall';
  if (p.kind === 'cargo' && ownFreightPerWeek(state, airline, airportId) * 52 < p.size! * 1000 * CARGO_CENTRE.minOwn) return 'facilityFreight';
  return null;
}

export function buildFacility(state: GameState, world: EngineWorld, airlineId: string, airportId: string, p: FacilityPlan): FacilityError | null {
  const problem = facilityProblem(state, world, airlineId, airportId, p);
  if (problem) return problem;
  const airline = state.airlines[airlineId]!;
  const q = facilityQuote(state, world, airline, airportId, p);
  if (airline.cash.amount < convert(money(q.now, 'USD'), airline.currency, state.fx).amount) return 'insufficientCash';
  const f: Facility = {
    id: `X${state.time}${p.kind}${airportId}`,
    airportId,
    kind: p.kind,
    ...(p.kind === 'cargo' ? { size: p.size! } : {}),
    startedAt: state.time,
    readyAt: q.readyAt,
    dueUsd: q.usd - q.now,
    price: -book(state, airlineId, 'facility', money(-q.now, 'USD')).amount,
  };
  (airline.facilities ??= []).push(f);
  postMessage(state, { airlineId, kind: 'facilityStarted', level: 'info', params: { what: p.kind, airport: world.airportById.get(airportId)?.iata ?? airportId, at: q.readyAt } });
  return null;
}

const life = (k: FacilityKind): number => (k === 'handling' ? HANDLING.lifeYears : k === 'cargo' ? CARGO_CENTRE.lifeYears : TRANSFER[k].lifeYears);
/** Value in the books (book currency). */
export const facilityValue = (f: Facility, time: SimTime): number => f.price * Math.max(0, 1 - Math.max(0, time - f.readyAt) / YEAR / life(f.kind));

/** Given up: part of its value comes back, the work goes to a company again. */
export function closeFacility(state: GameState, airlineId: string, id: string): FacilityError | null {
  const airline = state.airlines[airlineId]!;
  const f = airline.facilities?.find((x) => x.id === id);
  if (!f) return 'facilityUnknown';
  const value = facilityValue(f, state.time);
  const got = Math.round(value * FACILITY_RESALE[f.kind]);
  if (got > 0) book(state, airlineId, 'facility', { amount: got, currency: airline.currency });
  const fin = state.finance[airlineId];
  if (fin) for (const x of [fin.week, fin.month]) x.lines.disposals = (x.lines.disposals ?? 0) + (value - got);
  airline.facilities = airline.facilities!.filter((x) => x !== f);
  return null;
}

/** Work for other airlines, on or off: a facility's or a hangar's. */
export function serveOthers(state: GameState, airlineId: string, id: string, on: boolean): FacilityError | null {
  const target: Facility | Hangar | undefined = state.airlines[airlineId]?.facilities?.find((x) => x.id === id && (x.kind === 'handling' || x.kind === 'cargo')) ?? (state.hangars[id]?.airlineId === airlineId ? state.hangars[id] : undefined);
  if (!target) return 'facilityUnknown';
  if (on) target.othersSince ??= state.time;
  else delete target.othersSince;
  return null;
}

/** How far the business with others has grown (0 … 1). */
export const othersRamp = (since: SimTime | undefined, from: SimTime, time: SimTime): number =>
  since === undefined ? 0 : Math.min(1, Math.max(0, (time - Math.max(since, from)) / ((OTHERS_RAMP_MONTHS / 12) * YEAR)));

/** Other airlines' flights leaving an airport a week (the real airlines there). */
export function othersDepartures(world: EngineWorld, airline: Airline, airportId: string): number {
  let n = 0;
  for (const r of world.realAirlines?.routesAt(airportId) ?? []) if (r.airline !== airline.realId) n += ((r.weeklyAB ?? 5) + (r.weeklyBA ?? 5)) / 2;
  return n;
}

export interface FacilityYear {
  /** Running costs that don't depend on a single flight (USD a year). */
  run: number;
  /** Earned with other airlines, after its costs, and how much work that is a week (flights or tonnes). */
  others: number;
  othersWeek: number;
}

/** Yearly money of a facility besides what it changes on the flights; `ramp` 1 = the business with others grown up. */
export function facilityYear(state: GameState, world: EngineWorld, airline: Airline, f: Pick<Facility, 'kind' | 'airportId' | 'size' | 'readyAt' | 'othersSince'>, ramp = othersRamp(f.othersSince, f.readyAt, state.time)): FacilityYear {
  const level = priceLevelAt(state.time);
  if (f.kind === 'handling') {
    const s = stationSize(state, world, airline.id, f.airportId);
    const country = world.airportById.get(f.airportId)?.country ?? '';
    const wage = wageFactor(world, country) * homeCosts(country).ground;
    const week = Math.min(s.departures * HANDLING.othersOfOwn, othersDepartures(world, airline, f.airportId) * HANDLING.othersOfTheirs) * ramp;
    return { run: (HANDLING.fixedYear + s.peak * HANDLING.fixedPerStandYear) * wage * level, others: week * 52 * HANDLING.priceUsd * HANDLING.othersMargin * wage * level, othersWeek: week };
  }
  if (f.kind === 'cargo') {
    const size = f.size ?? 50;
    const own = ownFreightPerWeek(state, airline, f.airportId) * 52;
    const free = Math.max(0, size * 1000 - own);
    const year = Math.min(free, Math.max(0, airportKt(world, f.airportId) * 1000 - own) * CARGO_CENTRE.othersShare) * ramp;
    return { run: size * CARGO_CENTRE.runPerKt * level, others: year * CARGO_CENTRE.othersPerTonne * level, othersWeek: year / 52 };
  }
  return { run: connectingPerWeek(state, airline, f.airportId) * 52 * TRANSFER[f.kind].runPerPax * level, others: 0, othersWeek: 0 };
}

/** Other airlines' aircraft in the free bays of a hangar: how many bays, and the margin a day (USD). */
export function hangarOthers(state: GameState, h: Hangar, ramp = othersRamp(h.othersSince, h.readyAt, state.time)): { bays: number; usdDay: number } {
  if (!h.ready) return { bays: 0, usdDay: 0 };
  // Own checks go first: wide-bodies in the wide hangars, narrow-bodies in the narrow ones, what doesn't fit there in the wide ones.
  const mine = Object.values(state.hangars).filter((x) => x.airlineId === h.airlineId && x.ready);
  const baysOf = (size: Hangar['size']) => mine.filter((x) => x.size === size).reduce((n, x) => n + HANGARS[x.size].bays, 0);
  const inside = Object.values(state.aircraft).filter((a) => a.airlineId === h.airlineId && a.maint?.inCheck?.where === 'hangar' && a.maint.inCheck.kind !== 'A' && a.maint.inCheck.until > state.time);
  const wide = inside.filter((a) => getAircraftType(a.typeId).category === 'widebody').length;
  const narrow = inside.length - wide;
  const used = h.size === 'wide' ? wide + Math.max(0, narrow - baysOf('narrow')) : Math.min(narrow, baysOf('narrow'));
  const own = used / Math.max(1, mine.filter((x) => x.size === h.size).length);
  const month = toDate(state.time).getUTCMonth();
  const bays = Math.max(0, HANGARS[h.size].bays - own) * (month >= 10 || month <= 2 ? HANGAR_OTHERS.winter : HANGAR_OTHERS.summer) * ramp;
  return { bays, usdDay: bays * HANGAR_OTHERS.perBayDay[h.size] * priceLevelAt(state.time) };
}

/** What the route model needs to know, per station. */
export interface StationWork {
  handling?: boolean;
  /** Saved bag costs per connecting passenger (USD 2025). */
  bags?: number;
  fasterMin?: number;
  missed?: number;
  cargo?: boolean;
}
export function stationWork(airline: Airline | undefined, time: SimTime): Map<string, StationWork> {
  const out = new Map<string, StationWork>();
  for (const f of airline?.facilities ?? []) {
    if (!isReady(f, time)) continue;
    const w = out.get(f.airportId) ?? out.set(f.airportId, {}).get(f.airportId)!;
    if (f.kind === 'handling') w.handling = true;
    else if (f.kind === 'cargo') w.cargo = true;
    else if (TRANSFER[f.kind].bagsPerPax > (w.bags ?? 0)) Object.assign(w, { bags: TRANSFER[f.kind].bagsPerPax, fasterMin: TRANSFER[f.kind].fasterMin, missed: TRANSFER[f.kind].missed });
  }
  return out;
}

/** Share of the airline's own freight at a station that a cargo centre can take. */
export const cargoFits = (state: GameState, airline: Airline, airportId: string, size: number): number =>
  Math.min(1, (size * 1000) / Math.max(1, ownFreightPerWeek(state, airline, airportId) * 52));

/** 00:00 UTC: openings, with the rest of the price. */
export function facilitiesDailyStep(state: GameState, world: EngineWorld): void {
  for (const airline of Object.values(state.airlines)) {
    for (const f of airline.facilities ?? []) {
      // How much of your own freight fits into the cargo centre.
      if (f.kind === 'cargo') f.fits = cargoFits(state, airline, f.airportId, f.size ?? 50);
      if (f.open || !isReady(f, state.time)) continue;
      f.open = true;
      if (f.dueUsd > 0) f.price += -book(state, airline.id, 'facility', money(-f.dueUsd, 'USD')).amount;
      f.dueUsd = 0;
      // The sorting system takes over from the team.
      if (f.kind === 'transferSystem') airline.facilities = airline.facilities!.filter((x) => !(x.kind === 'transferTeam' && x.airportId === f.airportId));
      postMessage(state, { airlineId: airline.id, kind: 'facilityOpened', level: 'normal', params: { what: f.kind, airport: world.airportById.get(f.airportId)?.iata ?? f.airportId } });
    }
  }
}

/** A day's money of the open facilities: running them less what others pay (USD), and the write-off (books' currency). */
export function facilitiesPerDay(state: GameState, world: EngineWorld, airline: Airline): { handlingUsd: number; writeOff: number } {
  let handlingUsd = 0;
  let writeOff = 0;
  for (const f of airline.facilities ?? []) {
    if (!f.open) continue;
    const y = facilityYear(state, world, airline, f);
    handlingUsd += (y.run - y.others) / 365;
    if (state.time - f.readyAt < life(f.kind) * YEAR) writeOff += f.price / (life(f.kind) * 365.25);
  }
  return { handlingUsd, writeOff };
}
