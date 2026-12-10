// Noise rules (Phase 12.3): each aircraft's noise certification, bans of Chapter 2 jets, night limits on marginally
// compliant aircraft in the EU, noise-based landing charges, night quotas (movements and London's Quota Count points)
// and yearly movement caps. Data and sources in src/data/noise.ts.
import { getAircraftType, type AircraftType } from '../data/aircraft';
import {
  CAPS_REFERENCE,
  CHAPTER2_BANS,
  CONCORDE,
  HUSHKIT_MARGIN,
  MARGINAL_RULES,
  MOVEMENT_CAPS,
  NIGHT_QUOTAS,
  NOISE_CERT,
  NOISE_CHARGES,
  QC_BANDS,
  SEASON_WEEKS,
  type NightQuota,
} from '../data/noise';
import { curfewAtTime } from '../data/curfews';
import { priceLevelAt } from './era';
import { book, postMessage, schedule } from './core';
import { money } from './money';
import { groupIds } from './group';
import { iataSeasonAt, periodsOverlap } from './seasons';
import { pairTimes, pairsOfRoute, type FlightSpec } from './schedule';
import type { Aircraft, Airline, GameState, Route } from './state';
import { dayCount } from './timetable';
import { simTime, toDate, yearOf, type SimTime } from './time';
import type { EngineWorld } from './world';

const DAY = 1440;
const isoDay = (time: SimTime) => toDate(time).toISOString().slice(0, 10);
const hhmm = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
const inWindow = (minute: number, [from, until]: readonly [string, string]) => {
  const m = ((minute % DAY) + DAY) % DAY;
  const a = hhmm(from);
  const b = hhmm(until);
  return a < b ? m >= a && m < b : m >= a || m < b;
};

export type NoiseChapter = 2 | 3 | 4 | 14;

export interface NoiseView {
  /** Cumulative margin below the Chapter 3 limits (EPNdB). */
  margin: number;
  /** The chapter it meets (by margin: ≥ 10 Chapter 4 levels, ≥ 17 Chapter 14 levels). */
  chapter: NoiseChapter;
  /** London Quota Count points per arrival and departure. */
  qcArr: number;
  qcDep: number;
  hushkit: boolean;
}

/** Typical margin of a type (hand-entered, else from its generation). */
export function typeMargin(type: AircraftType): number {
  const known = NOISE_CERT[type.id];
  if (known) return known.margin;
  if (type.category === 'turboprop') return type.propulsion === 'piston' ? 0 : 20;
  if (type.eis >= 2016) return 18;
  if (type.eis >= 2004) return 15;
  if (type.eis >= 1983) return 10;
  if (type.eis >= 1975) return 3;
  return -3;
}

const qcOf = (db: number) => {
  let qc = 0;
  for (const [limit, points] of QC_BANDS) if (db >= limit) qc = points;
  return qc;
};

/** The aircraft's noise (a hush kit lifts a Chapter 2 jet to Chapter 3). */
export function noiseOf(type: AircraftType, aircraft?: Pick<Aircraft, 'hushkit'>): NoiseView {
  const hushkit = !!aircraft?.hushkit;
  const margin = hushkit ? Math.max(typeMargin(type), HUSHKIT_MARGIN) : typeMargin(type);
  const chapter: NoiseChapter = margin < 0 ? 2 : margin < 10 ? 3 : margin < 17 ? 4 : 14;
  // Certified departure noise: grows with weight, falls with the margin (fitted to the UK QC list: A320neo QC/0.25,
  // A320ceo 0.5, 777-300ER 2, 747-400 4, A380 2); arrivals about one band lower. Propeller aircraft are quieter.
  const db = 86.5 + 13 * Math.log10(type.mtowKg / 60_000) - 0.35 * (margin - 10) - (type.category === 'turboprop' ? 6 : 0);
  return { margin, chapter, qcArr: qcOf(db - 2.5), qcDep: qcOf(db), hushkit };
}

// ─── Bans ─────────────────────────────────────────────────────────────────────

/** The Chapter 2 rule that keeps this aircraft out of an airport's country on a day, if any. */
export function chapter2Ban(type: AircraftType, aircraft: Pick<Aircraft, 'hushkit'> | undefined, country: string, time: SimTime) {
  if (type.id === CONCORDE || type.category === 'turboprop') return null;
  if (noiseOf(type, aircraft).margin >= 0) return null;
  const day = isoDay(time);
  const mtowT = type.mtowKg / 1000;
  return CHAPTER2_BANS.find((r) => r.countries.includes(country) && day >= r.from && mtowT >= r.minMtowT) ?? null;
}

/** The first day a Chapter 2 ban hits this aircraft at a country (for warnings). */
export function chapter2BanFrom(type: AircraftType, aircraft: Pick<Aircraft, 'hushkit'> | undefined, country: string): string | null {
  if (type.id === CONCORDE || type.category === 'turboprop' || noiseOf(type, aircraft).margin >= 0) return null;
  const mtowT = type.mtowKg / 1000;
  const days = CHAPTER2_BANS.filter((r) => r.countries.includes(country) && mtowT >= r.minMtowT).map((r) => r.from);
  return days.length ? days.sort()[0]! : null;
}

const EU_NIGHT = new Set(CHAPTER2_BANS.find((r) => r.countries.includes('AT'))!.countries);

/** Margin below which an aircraft may not fly at night at EU airports with night rules (0 = no such rule yet). */
export function marginalBelow(time: SimTime): number {
  const day = isoDay(time);
  let below = 0;
  for (const r of MARGINAL_RULES) if (day >= r.from) below = r.below;
  return below;
}

/** Is a local minute in an airport's night period (quota period of its curfew rules or its night quota)? */
export function nightAt(airportId: string, minute: number, time: SimTime): boolean {
  if (curfewAtTime(airportId, minute, yearOf(time))?.kind === 'quota') return true;
  const q = quotaAt(airportId, time);
  return !!q && q.windows.some((w) => inWindow(minute, w));
}

/**
 * A pair the aircraft can't fly because of noise rules: banned at an airport (Chapter 2), or a marginally compliant
 * aircraft taking off or landing at night at an EU airport with night rules.
 */
export function noiseProblem(world: EngineWorld, aircraft: Aircraft, route: Route, spec: Pick<FlightSpec, 'dep' | 'groundMin'>, time: SimTime): 'noiseBanned' | 'noiseNight' | null {
  const type = getAircraftType(aircraft.typeId);
  const ends = [route.originId, route.destinationId, ...(route.freight?.viaId ? [route.freight.viaId] : [])];
  for (const id of ends) {
    const a = world.airportById.get(id);
    if (a && chapter2Ban(type, aircraft, a.country, time)) return 'noiseBanned';
  }
  const below = marginalBelow(time);
  if (!below || noiseOf(type, aircraft).margin >= below) return null;
  const origin = world.airportById.get(route.originId);
  const dest = world.airportById.get(route.destinationId);
  if (!origin || !dest || (!EU_NIGHT.has(origin.country) && !EU_NIGHT.has(dest.country))) return null;
  const t = pairTimes(world, aircraft.typeId, route, spec, time);
  const night = (a: typeof origin, minute: number) => EU_NIGHT.has(a.country) && nightAt(a.id, minute, time);
  return night(origin, t.outDep) || night(origin, t.backArr) || night(dest, t.outArr) || night(dest, t.backDep) ? 'noiseNight' : null;
}

/** On the day: the aircraft (the tail flying the line) is banned from one of the route's airports. */
export function noiseCancels(world: EngineWorld, flier: Aircraft | undefined, route: Route, time: SimTime): boolean {
  if (!flier) return false;
  const type = getAircraftType(flier.typeId);
  if (type.id === CONCORDE || type.category === 'turboprop' || noiseOf(type, flier).margin >= 0) return false;
  for (const id of [route.originId, route.destinationId]) {
    const a = world.airportById.get(id);
    if (a && chapter2Ban(type, flier, a.country, time)) return true;
  }
  return false;
}

// ─── Charges ──────────────────────────────────────────────────────────────────

/** Landing-charge factor for a movement at an airport: noise class, and the night surcharge (local minute). */
export function noiseChargeFactor(airportId: string, margin: number, localMinute: number, time: SimTime): number | null {
  const year = yearOf(time);
  const c = NOISE_CHARGES.find((x) => x.id === airportId && year >= x.since);
  if (!c) return null;
  const k = margin >= 20 ? 0 : margin >= 15 ? 1 : margin >= 10 ? 2 : margin >= 5 ? 3 : 4;
  return c.factors[k]! * (inWindow(localMinute, [c.night.from, c.night.until]) ? c.night.mult : 1);
}

export const noiseChargesAt = (airportId: string, time: SimTime) => NOISE_CHARGES.find((x) => x.id === airportId && yearOf(time) >= x.since) ?? null;

// ─── Night quotas ─────────────────────────────────────────────────────────────

export function quotaAt(airportId: string, time: SimTime): NightQuota | null {
  const day = isoDay(time);
  const year = yearOf(time);
  return NIGHT_QUOTAS.filter((q) => q.id === airportId && year >= q.since && (!q.from || day >= q.from) && (!q.until || day < q.until)).at(-1) ?? null;
}

export interface QuotaUse {
  movements: number;
  qc: number;
}

/** The quota's weekly limits in the season of `time` (and what is free for a newcomer). */
export function quotaLimits(q: NightQuota, time: SimTime): { movements: number; qc: number; freeMovements: number; freeQc: number } {
  const winter = iataSeasonAt(time).kind === 'winter' ? 1 : 0;
  const weeks = q.perWeek ? 1 : SEASON_WEEKS[winter]!;
  const movements = q.movements[winter]! / weeks;
  const qc = q.qc ? q.qc[winter]! / SEASON_WEEKS[winter]! : Infinity;
  return { movements, qc, freeMovements: movements * (1 - q.use), freeQc: qc * (1 - q.use) };
}

/** Weekly night movements and QC points of an airline's group at a quota airport in the season of `time`. */
export function quotaUse(state: GameState, world: EngineWorld, airlineId: string, airportId: string, time: SimTime = state.time): QuotaUse {
  const q = quotaAt(airportId, time);
  const use: QuotaUse = { movements: 0, qc: 0 };
  if (!q) return use;
  const ids = new Set(groupIds(state, airlineId));
  const season = iataSeasonAt(time);
  const seasonRoute = { kind: season.kind } as const;
  for (const route of Object.values(state.routes)) {
    if (!ids.has(route.airlineId) || (route.originId !== airportId && route.destinationId !== airportId)) continue;
    if (route.season && !periodsOverlap(route.season, seasonRoute)) continue;
    for (const pair of pairsOfRoute(state, route.id)) {
      const aircraft = state.aircraft[pair.aircraftId];
      if (!aircraft) continue;
      const nv = noiseOf(getAircraftType(aircraft.typeId), aircraft);
      const t = pairTimes(world, aircraft.typeId, route, pair, time);
      const days = dayCount(pair.days);
      const moves: [number, 'arr' | 'dep'][] =
        route.originId === airportId ? [[t.outDep, 'dep'], [t.backArr, 'arr']] : [[t.outArr, 'arr'], [t.backDep, 'dep']];
      for (const [minute, kind] of moves) {
        if (!q.windows.some((w) => inWindow(minute, w))) continue;
        use.movements += days;
        use.qc += days * (kind === 'arr' ? nv.qcArr : nv.qcDep);
      }
    }
  }
  return use;
}

/** Night use at every quota airport (before a change). */
export function quotaUsage(state: GameState, world: EngineWorld, airline: Airline): Map<string, QuotaUse> {
  const out = new Map<string, QuotaUse>();
  for (const q of new Set(NIGHT_QUOTAS.map((x) => x.id))) {
    if (!quotaAt(q, state.time)) continue;
    const u = quotaUse(state, world, airline.id, q);
    if (u.movements) out.set(q, u);
  }
  return out;
}

/**
 * After a timetable change: more night movements or points than the airline holds plus what the airport has free →
 * refused. What it uses within that becomes its share.
 */
export function quotaExceeded(state: GameState, world: EngineWorld, airline: Airline, before: Map<string, QuotaUse>): { airport: string; movements: number; allowedMovements: number; qc: number; allowedQc: number } | null {
  const held = (airline.nightQuota ??= {});
  for (const id of new Set(NIGHT_QUOTAS.map((x) => x.id))) {
    const q = quotaAt(id, state.time);
    if (!q) continue;
    const now = quotaUse(state, world, airline.id, id);
    const was = before.get(id) ?? { movements: 0, qc: 0 };
    if (now.movements <= was.movements && now.qc <= was.qc + 1e-9) continue;
    const lim = quotaLimits(q, state.time);
    const h = held[id] ?? { movements: was.movements, qc: was.qc };
    const allowedMovements = Math.max(h.movements, was.movements) + lim.freeMovements;
    const allowedQc = Math.max(h.qc, was.qc) + lim.freeQc;
    if (now.movements > allowedMovements + 1e-9 || now.qc > allowedQc + 1e-9) {
      return { airport: id, movements: now.movements, allowedMovements: Math.floor(allowedMovements), qc: Math.round(now.qc * 100) / 100, allowedQc: Math.round(allowedQc * 100) / 100 };
    }
    held[id] = { movements: Math.max(h.movements, now.movements), qc: Math.max(h.qc, now.qc) };
  }
  return null;
}

/** Flights flying at night when the game reaches a quota keep their share (like historic slots). */
export function ensureNightQuota(state: GameState, world: EngineWorld): void {
  for (const airline of Object.values(state.airlines)) {
    if (airline.controller !== 'human') continue;
    const held = (airline.nightQuota ??= {});
    for (const id of new Set(NIGHT_QUOTAS.map((x) => x.id))) {
      if (held[id] || !quotaAt(id, state.time)) continue;
      const u = quotaUse(state, world, airline.id, id);
      held[id] = u;
    }
  }
}

// ─── Movement caps ────────────────────────────────────────────────────────────

const capOn = (id: string, day: string) => MOVEMENT_CAPS.filter((c) => c.id === id && day >= c.from).at(-1)?.cap ?? null;

/** Slot capacity factor from a yearly movement cap in force at `time` compared with the one the capacities describe. */
export function capFactor(airportId: string, time: SimTime): number {
  const now = capOn(airportId, isoDay(time));
  const ref = capOn(airportId, CAPS_REFERENCE);
  if (!now || !ref) return 1;
  return now / ref;
}

export const movementCap = (airportId: string, time: SimTime): number | null => capOn(airportId, isoDay(time));

// ─── Hush kits ────────────────────────────────────────────────────────────────

/** A hush kit for one of the airline's Chapter 2 jets (price in USD of the day, days in the shop). */
export function hushkitQuote(state: GameState, aircraft: Aircraft): { priceUsd: number; days: number } | null {
  const cert = NOISE_CERT[aircraft.typeId];
  if (!cert?.hushkit || aircraft.hushkit) return null;
  if (yearOf(state.time) < cert.hushkit.year - 6) return null;
  const level = priceLevelAt(state.time) / priceLevelAt(simTime(cert.hushkit.year, 7, 1));
  return { priceUsd: Math.round(cert.hushkit.priceUsd * level), days: cert.hushkit.days };
}

export function fitHushkit(state: GameState, airlineId: string, aircraftId: string): 'aircraftUnknown' | 'noHushkit' | 'insufficientCash' | 'aircraftBusy' | null {
  const aircraft = state.aircraft[aircraftId];
  if (!aircraft || aircraft.airlineId !== airlineId) return 'aircraftUnknown';
  const quote = hushkitQuote(state, aircraft);
  if (!quote) return 'noHushkit';
  if ((aircraft.paintUntil ?? 0) > state.time || (aircraft.refitUntil ?? 0) > state.time) return 'aircraftBusy';
  const airline = state.airlines[airlineId]!;
  const cost = money(-quote.priceUsd, 'USD');
  const before = airline.cash.amount;
  const paid = book(state, airlineId, 'hushkit', cost);
  if (before + paid.amount < 0 && before >= 0) {
    airline.cash = { amount: before, currency: airline.cash.currency };
    state.ledger.pop();
    return 'insufficientCash';
  }
  // In the shop (its flights are cancelled, like a cabin refit); written off as part of the aircraft.
  aircraft.refitUntil = Math.max(aircraft.refitUntil ?? 0, state.time + quote.days * DAY);
  aircraft.hushkit = true;
  schedule(state, { at: aircraft.refitUntil, kind: 'refitDone', aircraftId });
  postMessage(state, { airlineId, kind: 'hushkitFitted', level: 'info', params: { registration: aircraft.registration, until: aircraft.refitUntil } });
  return null;
}

/** Daily: warnings a year before a Chapter 2 ban hits an aircraft's routes; night quota shares for old games. */
export function noiseDailyStep(state: GameState, world: EngineWorld): void {
  if (Math.floor(state.time / DAY) % 7 !== 2) return;
  ensureNightQuota(state, world);
  const soon = isoDay(state.time + 365 * DAY);
  const today = isoDay(state.time);
  for (const aircraft of Object.values(state.aircraft)) {
    const airline = state.airlines[aircraft.airlineId];
    if (!airline || airline.controller !== 'human' || aircraft.noiseWarned) continue;
    const type = getAircraftType(aircraft.typeId);
    const routes = pairsOfAircraftRoutes(state, aircraft.id);
    for (const route of routes) {
      for (const id of [route.originId, route.destinationId]) {
        const a = world.airportById.get(id);
        const from = a && chapter2BanFrom(type, aircraft, a.country);
        if (!from || from > soon || from < today) continue;
        aircraft.noiseWarned = true;
        postMessage(state, { airlineId: airline.id, kind: 'noiseBanSoon', level: 'caution', params: { registration: aircraft.registration, airport: a!.iata ?? a!.id, from, hushkit: hushkitQuote(state, aircraft) ? 1 : 0 } });
        break;
      }
      if (aircraft.noiseWarned) break;
    }
  }
}

function pairsOfAircraftRoutes(state: GameState, aircraftId: string): Route[] {
  const ids = new Set(Object.values(state.flights).filter((p) => p.aircraftId === aircraftId).map((p) => p.routeId));
  return [...ids].map((id) => state.routes[id]).filter((r): r is Route => !!r);
}
