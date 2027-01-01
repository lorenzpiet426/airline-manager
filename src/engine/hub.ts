// The player's hub on the ground (Phase 7.3): gates and lounges.
//
// Gates: the player rents contact gates (jet bridge at the terminal) and remote stands (passengers go by bus) at the
// hub. Every aircraft on the ground needs one: from landing until 30 minutes later and from 60 minutes before take-off
// (one gate for a quick turnaround; aircraft staying longer are towed to a parking position in between). Flights take
// the contact gates in order of time, the rest stand remote. A remote stand means a bus (costs, a worse experience) and
// connections take 10 minutes longer. How many gates are still free depends on the airport's size and how busy it is.
//
// Lounges: an own lounge at the hub (size and quality chosen by the player) replaces the contract lounge the airline
// otherwise pays per business and first class passenger; it costs building and running, and premium passengers rate it
// (too small: crowded). At outstations where a partner has its hub, the partner's lounge is used.
import { outOfSeason } from './seasons';
import { groupIds } from './group';
import type { Airport } from '../data/types';
import type { GroundContext } from './economics';
import { layoutCounts } from '../data/layoutCounts';
import { slotAirport } from '../data/slots';
import { book, postMessage, schedule } from './core';
import { priceLevelAt } from './era';
import { convert, money } from './money';
import { pairTimes } from './schedule';
import { slotUse } from './slots';
import { stationsOf } from './bases';
import { PIER } from '../data/gates';
import { gatesKept, roomAt, waivedCharges } from './airportWorks';
import { stationWork } from './facilities';
import type { Airline, GameState, GateDeal, Lounge, LoungeQuality, Pier } from './state';
import { addMonths, MINUTES_PER_DAY, type SimTime } from './time';
import { LOUNGE_AGE, LOUNGE_AWAY_MIN, LOUNGE_FEATURE, LOUNGE_FEATURES, LOUNGE_REBUILD, type LoungeFeature } from '../data/lounges';
import { hasDay } from './timetable';
import type { EngineWorld } from './world';

const WEEK = 7 * 1440;
const STEP = 5;
/** Minutes an aircraft occupies its gate after landing and before take-off. */
const AFTER_LANDING = 30;
const BEFORE_TAKEOFF = 60;
/** A turnaround longer than this frees the gate in between (the aircraft is towed to a parking position). */
const TOW_AFTER_MIN = 180;
/** Rent per gate and year (2025 USD; modelled: European airports charge boarding bridges and stands mostly per use —
 * these stand for those charges over a year of use). */
export const CONTACT_GATE_USD_YEAR = 350_000;
export const REMOTE_STAND_USD_YEAR = 60_000;
/** Buses to and from a remote stand, per flight (both directions' passengers), USD. */
export const BUS_USD_PER_FLIGHT = 140;
/** Experience points for a remote stand (the bus) per passenger, and extra connecting time. */
export const REMOTE_EXPERIENCE = -3;
export const REMOTE_MCT_EXTRA = 10;

/** Gates at an airport: contact gates and remote stands. Airports with a real layout (2027-01-01): counted there; else
 * modelled (slot-coordinated airports from their capacity per hour). */
export function gatesAt(airport: Airport, state?: GameState): { contact: number; remote: number } {
  const real = state && layoutCounts(airport.id, state.time);
  if (real) return { contact: real.contact + (roomAt(state, airport.id)?.gates ?? 0), remote: real.remote };
  const capacity = slotAirport(airport.id)?.capacity ?? (airport.size === 'large' ? 50 : airport.size === 'medium' ? 18 : 6);
  return { contact: (airport.size === 'small' ? 0 : Math.round(capacity * 0.5)) + (roomAt(state, airport.id)?.gates ?? 0), remote: Math.round(capacity * 0.9) };
}

/** The gates the airline rents at one of its stations (the hub, or a base: Phase 7.4). */
export function gatesOf(airline: Airline | undefined, airportId: string): { contact: number; remote: number } | undefined {
  if (!airline) return undefined;
  return airportId === airline.hubId ? airline.gates : airline.bases?.find((b) => b.airportId === airportId)?.gates;
}

/** Own piers there that are open (2026-12-29, gates.ts), and the gates they have. */
export const isPierOpen = (p: Pier): boolean => !!p.open;
export const openPiers = (airline: Airline | undefined, airportId: string): Pier[] => (airline?.piers ?? []).filter((p) => p.airportId === airportId && isPierOpen(p));
export const pierGates = (airline: Airline | undefined, airportId: string): number => openPiers(airline, airportId).reduce((n, p) => n + p.gates, 0);
export const gateDealOf = (airline: Airline | undefined, airportId: string): GateDeal | undefined => airline?.gateDeals?.find((d) => d.airportId === airportId);

export function setGatesOf(airline: Airline, airportId: string, gates: { contact: number; remote: number }): void {
  if (airportId === airline.hubId) airline.gates = gates;
  else {
    const base = airline.bases?.find((b) => b.airportId === airportId);
    if (base) base.gates = gates;
  }
}

/** Gates still free for the player (the other airlines use their share; busy airports have few left). */
export function freeGates(state: GameState, world: EngineWorld, airlineId: string, airportId: string): { contact: number; remote: number } {
  const airport = world.airportById.get(airportId);
  if (!airport) return { contact: 0, remote: 0 };
  const total = gatesAt(airport, state);
  const kept = gatesKept(state, state.airlines[airlineId], airportId);
  const use = slotAirport(airportId) ? slotUse(world, airportId, state.time, state) : airport.size === 'large' ? 0.75 : airport.size === 'medium' ? 0.55 : 0.4;
  const rented = gatesOf(state.airlines[airlineId], airportId) ?? { contact: 0, remote: 0 };
  return {
    contact: Math.max(0, Math.floor((total.contact - kept) * (1 - use)) + kept - rented.contact),
    remote: Math.max(0, Math.floor(total.remote * (1 - 0.6 * use)) - rented.remote),
  };
}

/** One gate visit at the hub: [from, to) in minutes of the week (hub local), and the flights it serves. */
export interface Visit {
  aircraftId: string;
  from: number;
  to: number;
  keys: string[];
  /** Where it stands (null: no gate was left). */
  kind?: 'contact' | 'remote' | null;
  /** The own pier its gate belongs to. */
  pier?: Pier;
}

export interface HubGates {
  /** Most aircraft on the ground at the same time, and when (minute of the week). */
  peak: number;
  peakAt: number;
  /** Gate need per 5 minutes of the week. */
  load: number[];
  /** Each hub flight ("pairId:dir") on a contact gate or a remote stand. */
  gateOf: Map<string, 'contact' | 'remote'>;
  /** Flights at the airline's own piers. */
  pierOf: Map<string, Pier>;
  /** Visits that found no gate at all (more aircraft than gates rented). */
  short: number;
  visits: Visit[];
  /** From every landing to the aircraft's next take-off (gate visits and the time parked in between). */
  stays: { aircraftId: string; from: number; to: number }[];
}

/** The airline's gate visits at its hub (or a base) in a week, and the contact gates or remote stands they get. */
export function hubGates(state: GameState, world: EngineWorld, airlineId: string, airportId?: string): HubGates {
  const airline = state.airlines[airlineId];
  const hubId = airportId ?? airline?.hubId ?? '';
  // Landings and take-offs at the hub per aircraft, in time order.
  const moves = new Map<string, { at: number; key: string; landing: boolean }[]>();
  for (const pair of Object.values(state.flights)) {
    const route = state.routes[pair.routeId];
    const aircraft = state.aircraft[pair.aircraftId];
    if (!route || !aircraft || pair.airlineId !== airlineId || route.originId !== hubId || outOfSeason(route, state.time)) continue;
    const t = pairTimes(world, aircraft.typeId, route, pair, state.time);
    const list = moves.get(aircraft.id) ?? moves.set(aircraft.id, []).get(aircraft.id)!;
    for (let d = 0; d < 7; d++) {
      if (!hasDay(pair.days, d)) continue;
      list.push({ at: (d * 1440 + t.outDep) % WEEK, key: `${pair.id}:0`, landing: false });
      list.push({ at: (d * 1440 + t.backArr) % WEEK, key: `${pair.id}:1`, landing: true });
    }
  }
  const visits: Visit[] = [];
  const stays: HubGates['stays'] = [];
  for (const [aircraftId, list] of moves) {
    list.sort((a, b) => a.at - b.at);
    // Each landing is followed by the aircraft's next take-off (around the week).
    list.forEach((m, i) => {
      if (m.landing) {
        const next = list.slice(i + 1).find((x) => !x.landing) ?? list.find((x) => !x.landing);
        if (!next) {
          visits.push({ aircraftId, from: m.at, to: m.at + AFTER_LANDING, keys: [m.key] });
          return;
        }
        const ground = (((next.at - m.at) % WEEK) + WEEK) % WEEK;
        stays.push({ aircraftId, from: m.at, to: m.at + ground });
        if (ground <= TOW_AFTER_MIN) visits.push({ aircraftId, from: m.at, to: m.at + ground, keys: [m.key, next.key] });
        else {
          visits.push({ aircraftId, from: m.at, to: m.at + AFTER_LANDING, keys: [m.key] });
          visits.push({ aircraftId, from: m.at + ground - BEFORE_TAKEOFF, to: m.at + ground, keys: [next.key] });
        }
      } else {
        const prev = [...list.slice(0, i)].reverse().find((x) => x.landing) ?? [...list].reverse().find((x) => x.landing);
        // A take-off whose landing is far before it gets its own boarding visit (added from the landing's side when
        // the ground time is long; here only when there is no landing at all, e.g. an aircraft's first flight).
        if (!prev) visits.push({ aircraftId, from: m.at - BEFORE_TAKEOFF, to: m.at, keys: [m.key] });
      }
    });
  }
  const slots = WEEK / STEP;
  const load = new Array<number>(slots).fill(0);
  const cell = (minute: number) => ((Math.floor(minute / STEP) % slots) + slots) % slots;
  for (const v of visits) for (let m = v.from; m < v.to; m += STEP) load[cell(m)]!++;
  let peak = 0;
  let peakAt = 0;
  load.forEach((n, i) => {
    if (n > peak) [peak, peakAt] = [n, i * STEP];
  });
  // Contact gates first come, first served, the own piers' first; the others stand remote.
  const rented = gatesOf(airline, hubId) ?? { contact: 0, remote: 0 };
  const contactUse = new Array<number>(slots).fill(0);
  const piers = openPiers(airline, hubId)
    .sort((a, b) => PIER[b.style].points - PIER[a.style].points)
    .map((pier) => ({ pier, use: new Array<number>(slots).fill(0) }));
  const pierOf = new Map<string, Pier>();
  const remoteUse = new Array<number>(slots).fill(0);
  const gateOf = new Map<string, 'contact' | 'remote'>();
  let short = 0;
  for (const v of [...visits].sort((a, b) => a.from - b.from)) {
    const cells: number[] = [];
    for (let m = v.from; m < v.to; m += STEP) cells.push(cell(m));
    const fits = (use: number[], max: number) => cells.every((c) => use[c]! < max);
    const own = piers.find((x) => fits(x.use, x.pier.gates));
    const kind = own || fits(contactUse, rented.contact) ? 'contact' : fits(remoteUse, rented.remote) ? 'remote' : null;
    if (!kind) short++;
    v.kind = kind;
    if (own) v.pier = own.pier;
    for (const c of cells) (own?.use ?? (kind === 'contact' ? contactUse : remoteUse))[c]!++;
    for (const k of v.keys) {
      gateOf.set(k, kind ?? 'remote');
      if (own) pierOf.set(k, own.pier);
      else pierOf.delete(k);
    }
  }
  return { peak, peakAt, load, gateOf, pierOf, short, visits, stays };
}

const hubCache = new WeakMap<GameState, Map<string, { key: string; gates: HubGates }>>();
/** hubGates, cached until the timetable or the gates rented change. */
export function hubGatesCached(state: GameState, world: EngineWorld, airlineId: string, airportId?: string): HubGates {
  const at = airportId ?? state.airlines[airlineId]?.hubId ?? '';
  const g = gatesOf(state.airlines[airlineId], at);
  const key = `${airlineId}|${at}|${g?.contact ?? 0}|${g?.remote ?? 0}|${openPiers(state.airlines[airlineId], at).map((p) => p.id).join(',')}|${Object.values(state.flights)
    .filter((p) => p.airlineId === airlineId)
    .map((p) => `${p.id}${p.dep}${p.days}${p.groundMin}${p.aircraftId}${state.routes[p.routeId] && outOfSeason(state.routes[p.routeId]!, state.time) ? 'r' : ''}`)
    .join('')}`;
  let byAirport = hubCache.get(state);
  if (!byAirport) hubCache.set(state, (byAirport = new Map()));
  const hit = byAirport.get(at);
  if (hit?.key === key) return hit.gates;
  const gates = hubGates(state, world, airlineId, at);
  byAirport.set(at, { key, gates });
  return gates;
}

/**
 * After a timetable change: rents the remote stands the new peak needs (if the airport has them free). Returns false
 * when there aren't enough gates (the change is then refused).
 */
export function ensureGates(state: GameState, world: EngineWorld, airlineId: string): boolean {
  const airline = state.airlines[airlineId];
  if (!airline) return true;
  // At the hub and at every base (Phase 7.4).
  for (const airportId of stationsOf(airline)) {
    const gates = gatesOf(airline, airportId) ?? { contact: 0, remote: 0 };
    setGatesOf(airline, airportId, gates);
    const need = hubGates(state, world, airlineId, airportId).peak;
    const missing = need - gates.contact - gates.remote - pierGates(airline, airportId);
    if (missing <= 0) continue;
    const free = freeGates(state, world, airlineId, airportId);
    if (free.remote < missing) return false;
    gates.remote += missing;
    postMessage(state, {
      airlineId,
      kind: 'gatesRented',
      level: 'info',
      params: { remote: missing, total: gates.contact + gates.remote, airport: world.airportById.get(airportId)?.iata ?? airportId },
    });
  }
  return true;
}

/** First use (old saves, takeovers): the airline keeps the gates its timetable uses — at its hub mostly contact gates. */
export function grantHistoricGates(state: GameState, world: EngineWorld, airlineId: string): void {
  const airline = state.airlines[airlineId];
  const hub = airline && world.airportById.get(airline.hubId);
  if (!airline || !hub) return;
  const need = hubGates(state, world, airlineId).peak;
  const contact = Math.min(need, Math.round(gatesAt(hub, state).contact * 0.8));
  airline.gates = { contact, remote: Math.max(0, need - contact) };
}

export function ensureHubFacilities(state: GameState, world: EngineWorld): void {
  for (const airline of Object.values(state.airlines)) if (airline.controller === 'human' && !airline.gates) grantHistoricGates(state, world, airline.id);
}

/** Renting or giving back gates (totals); fewer than the timetable needs at its peak is refused. */
export function setGates(state: GameState, world: EngineWorld, airlineId: string, contact: number, remote: number, airportId?: string): 'gatesUnavailable' | 'gatesNeeded' | 'gateDeal' | 'baseUnknown' | null {
  const airline = state.airlines[airlineId]!;
  const at = airportId ?? airline.hubId;
  if (!stationsOf(airline).includes(at)) return 'baseUnknown';
  const now = gatesOf(airline, at) ?? { contact: 0, remote: 0 };
  const free = freeGates(state, world, airlineId, at);
  if (!Number.isInteger(contact) || !Number.isInteger(remote) || contact < 0 || remote < 0) return 'gatesUnavailable';
  if (contact - now.contact > free.contact || remote - now.remote > free.remote) return 'gatesUnavailable';
  if (contact < Math.min(now.contact, gateDealOf(airline, at)?.contact ?? 0)) return 'gateDeal';
  if (contact + remote + pierGates(airline, at) < hubGates(state, world, airlineId, at).peak) return 'gatesNeeded';
  setGatesOf(airline, at, { contact, remote });
  return null;
}

/** Yearly gate costs at one station (USD): rented gates (contracted ones at their fixed rent), stands, and running the own
 * piers (built with the airport: its part of the gates is rented). */
export function gateCostUsdYear(airline: Airline, airportId: string, time: SimTime): { rent: number; piers: number } {
  const g = gatesOf(airline, airportId) ?? { contact: 0, remote: 0 };
  const deal = gateDealOf(airline, airportId);
  const level = priceLevelAt(time);
  const fixed = Math.min(g.contact, deal?.contact ?? 0);
  return {
    rent: ((g.contact - fixed) * CONTACT_GATE_USD_YEAR + g.remote * REMOTE_STAND_USD_YEAR) * level + fixed * (deal?.rentUsd ?? 0),
    piers: openPiers(airline, airportId).reduce((n, p) => n + p.gates * (p.share * PIER[p.style].runPerGateYear + (1 - p.share) * CONTACT_GATE_USD_YEAR), 0) * level,
  };
}

/** Daily gate costs (USD, prices of the year) for the accounts. */
export const gateRentPerDayUsd = (airline: Airline, time: SimTime): number =>
  stationsOf(airline).reduce((sum, id) => {
    const c = gateCostUsdYear(airline, id, time);
    return sum + (c.rent + c.piers) / 365;
  }, 0);

// ─── Lounges ─────────────────────────────────────────────────────────────────────

export const LOUNGE_QUALITIES: readonly LoungeQuality[] = ['standard', 'premium', 'flagship'];
/** Per seat (2025 USD; modelled from published lounge projects: a 300-seat flagship lounge ≈ $15–20 m). */
export const LOUNGE_BUILD_USD_PER_SEAT: Record<LoungeQuality, number> = { standard: 15_000, premium: 30_000, flagship: 55_000 };
/** Rent, staff and upkeep per seat and year. */
export const LOUNGE_RUN_USD_PER_SEAT_YEAR: Record<LoungeQuality, number> = { standard: 4_000, premium: 7_000, flagship: 12_000 };
/** Food and drinks per visitor (an own lounge replaces the contract lounge's fee). */
export const LOUNGE_VISITOR_USD: Record<LoungeQuality, number> = { standard: 10, premium: 18, flagship: 32 };
/** What premium passengers think of the lounge (experience points; contract lounge = 0, partner lounge = 2). */
export const LOUNGE_EXPERIENCE: Record<LoungeQuality, number> = { standard: 3, premium: 6, flagship: 9 };
export const PARTNER_LOUNGE_EXPERIENCE = 2;
/** Share of these points that counts when premium passengers choose a flight (2026-12-26). */
export const LOUNGE_CHOICE = 0.35;
/** The contract lounge's fee per business / first class passenger (part of the service cost). */
export const CONTRACT_LOUNGE_USD = { J: 30, F: 55 } as const;
export const LOUNGE_BUILD_MONTHS = 6;
export const LOUNGE_SEATS = [50, 800] as const;
/** Premium passengers in the lounge at once: about this share of a day's departing business/first passengers. */
const PEAK_SHARE = 0.18;

export const loungeAt = (airline: Airline | undefined, airportId: string, time: SimTime): Lounge | undefined =>
  airline?.lounges?.find((l) => l.airportId === airportId && l.readyAt <= time);

export interface LoungePlan {
  seats: number;
  quality: LoungeQuality;
  features?: readonly LoungeFeature[];
}
const featureUsd = (fs: readonly LoungeFeature[], seats: number) => fs.reduce((n, f) => n + LOUNGE_FEATURE[f].baseUsd + LOUNGE_FEATURE[f].perSeatUsd * seats, 0);
/** Building a new lounge (USD, 2025). */
export const loungeBuildUsd = (p: LoungePlan): number => p.seats * LOUNGE_BUILD_USD_PER_SEAT[p.quality] + featureUsd(p.features ?? [], p.seats);
/** Running it a year (USD, 2025), and food, drinks and towels per visitor. */
export const loungeRunUsdYear = (p: LoungePlan): number => p.seats * (LOUNGE_RUN_USD_PER_SEAT_YEAR[p.quality] + (p.features ?? []).reduce((n, f) => n + LOUNGE_FEATURE[f].runPerSeat, 0));
export const loungeVisitorUsd = (p: LoungePlan): number => LOUNGE_VISITOR_USD[p.quality] + (p.features ?? []).reduce((n, f) => n + LOUNGE_FEATURE[f].visitorUsd, 0);
/** Rebuilding an open lounge (USD, 2025): new seats, a better standard and new rooms in full, everything else refreshed. */
export function loungeRebuildUsd(old: LoungePlan, p: LoungePlan): number {
  const kept = Math.min(old.seats, p.seats);
  const better = Math.max(0, LOUNGE_BUILD_USD_PER_SEAT[p.quality] - LOUNGE_BUILD_USD_PER_SEAT[old.quality]) * kept;
  const fresh = (p.features ?? []).filter((f) => !old.features?.includes(f));
  return (Math.max(0, p.seats - old.seats) * LOUNGE_BUILD_USD_PER_SEAT[p.quality] + better + featureUsd(fresh, p.seats)) * LOUNGE_REBUILD.extra + kept * LOUNGE_BUILD_USD_PER_SEAT[p.quality] * LOUNGE_REBUILD.refreshShare;
}
const planOk = (p: LoungePlan) =>
  Number.isInteger(p.seats) && p.seats >= LOUNGE_SEATS[0] && p.seats <= LOUNGE_SEATS[1] && LOUNGE_QUALITIES.includes(p.quality) && (p.features ?? []).every((f) => LOUNGE_FEATURES.includes(f));

/** Years since a lounge was new or renewed, and the points it lost by it. */
export const loungeYears = (l: Lounge, time: SimTime): number => Math.max(0, (time - (l.renewedAt ?? l.readyAt)) / (365 * MINUTES_PER_DAY));
export const loungeWear = (l: Lounge, time: SimTime): number => Math.min(LOUNGE_AGE.max, Math.max(0, loungeYears(l, time) - LOUNGE_AGE.freshYears) * LOUNGE_AGE.perYear);

/** Where an own lounge is possible: the hub, the bases, and airports many premium guests leave from. */
export function loungeSites(state: GameState, airline: Airline): string[] {
  const out = new Set([...stationsOf(airline), ...(airline.lounges ?? []).map((l) => l.airportId)]);
  for (const r of Object.values(state.routes)) if (r.airlineId === airline.id && !r.freight && !r.charter && !out.has(r.destinationId) && premiumDeparturesPerWeek(state, airline.id, r.destinationId) >= LOUNGE_AWAY_MIN) out.add(r.destinationId);
  return [...out];
}

/** Another size, standard or other rooms, or just renewed: closed for some months (guests use a contract lounge). */
export function rebuildLounge(state: GameState, world: EngineWorld, airlineId: string, airportId: string, p: LoungePlan): 'loungeInvalid' | 'loungeUnknown' | 'loungeClosed' | 'insufficientCash' | null {
  const airline = state.airlines[airlineId]!;
  const l = airline.lounges?.find((x) => x.airportId === airportId);
  if (!l) return 'loungeUnknown';
  if (!planOk(p)) return 'loungeInvalid';
  if (l.readyAt > state.time) return 'loungeClosed';
  const usd = loungeRebuildUsd(l, p) * priceLevelAt(state.time);
  if (airline.cash.amount < convert(money(usd, 'USD'), airline.currency, state.fx).amount) return 'insufficientCash';
  book(state, airlineId, 'lounge', money(-usd, 'USD'));
  const readyAt = addMonths(state.time, LOUNGE_REBUILD.months);
  Object.assign(l, { seats: p.seats, quality: p.quality, features: [...(p.features ?? [])], readyAt, renewedAt: readyAt });
  schedule(state, { at: readyAt, kind: 'loungeReady', airlineId, airportId });
  postMessage(state, { airlineId, kind: 'loungeRebuild', level: 'info', params: { airport: world.airportById.get(airportId)?.iata ?? airportId, at: readyAt } });
  return null;
}

/** Building a lounge at the hub: cash now, open after LOUNGE_BUILD_MONTHS. */
export function buildLounge(
  state: GameState,
  world: EngineWorld,
  airlineId: string,
  seats: number,
  quality: LoungeQuality,
  airportId?: string,
  features: readonly LoungeFeature[] = [],
): 'loungeInvalid' | 'loungeExists' | 'insufficientCash' | 'baseUnknown' | null {
  const airline = state.airlines[airlineId]!;
  const at = airportId ?? airline.hubId;
  if (!loungeSites(state, airline).includes(at)) return 'baseUnknown';
  if (!planOk({ seats, quality, features })) return 'loungeInvalid';
  if (airline.lounges?.some((l) => l.airportId === at)) return 'loungeExists';
  const usd = loungeBuildUsd({ seats, quality, features }) * priceLevelAt(state.time);
  if (airline.cash.amount < convert(money(usd, 'USD'), airline.currency, state.fx).amount) return 'insufficientCash';
  book(state, airlineId, 'lounge', money(-usd, 'USD'));
  const readyAt = addMonths(state.time, LOUNGE_BUILD_MONTHS);
  (airline.lounges ??= []).push({ airportId: at, seats, quality, readyAt, builtUsd: usd, ...(features.length ? { features: [...features] } : {}) });
  schedule(state, { at: readyAt, kind: 'loungeReady', airlineId, airportId: at });
  postMessage(state, { airlineId, kind: 'loungeOrdered', level: 'info', params: { airport: world.airportById.get(at)?.iata ?? at, seats } });
  return null;
}

export function closeLounge(state: GameState, airlineId: string, airportId: string): 'loungeUnknown' | null {
  const airline = state.airlines[airlineId]!;
  if (!airline.lounges?.some((l) => l.airportId === airportId)) return 'loungeUnknown';
  airline.lounges = airline.lounges.filter((l) => l.airportId !== airportId);
  return null;
}

/** Daily running cost of the airline's open lounges (USD, prices of the year). */
export const loungeRunPerDayUsd = (airline: Airline, time: SimTime): number =>
  (airline.lounges ?? []).filter((l) => l.readyAt <= time).reduce((s, l) => s + loungeRunUsdYear(l) / 365, 0) * priceLevelAt(time);

/** Business and first class passengers departing an airport of the airline last week (from the route statistics). */
export function premiumDeparturesPerWeek(state: GameState, airlineId: string, airportId?: string): number {
  const week = state.finance[airlineId]?.history.at(-1);
  if (!week) return 0;
  const at = airportId ?? state.airlines[airlineId]?.hubId;
  let n = 0;
  for (const [routeId, r] of Object.entries(week.routes)) {
    const route = state.routes[routeId];
    if (route?.airlineId !== airlineId || (route.originId !== at && route.destinationId !== at)) continue;
    // Half of a route's passengers leave from the hub.
    n += ((r.classes?.J?.pax ?? 0) + (r.classes?.F?.pax ?? 0)) / 2;
  }
  return n;
}

/** Premium passengers in the lounge at the busiest time, and how crowded it is (1 = full; above = overcrowded). */
export function loungeCrowding(state: GameState, airlineId: string, lounge: Lounge): { peak: number; load: number } {
  const peak = (premiumDeparturesPerWeek(state, airlineId, lounge.airportId) / 7) * PEAK_SHARE;
  return { peak, load: peak / lounge.seats };
}

/** What an own lounge adds to a premium passenger's experience (crowding takes it away again). */
export function loungeExperience(lounge: Lounge, load: number, time?: SimTime): number {
  const rooms = (lounge.features ?? []).reduce((n, f) => n + LOUNGE_FEATURE[f].points, 0);
  return LOUNGE_EXPERIENCE[lounge.quality] + rooms - (time === undefined ? 0 : loungeWear(lounge, time)) - Math.max(0, load - 1) * 12;
}

/** What the weekly calculation needs to know about the airline on the ground (gates, own lounge, partners' lounges). */
export function groundContext(state: GameState, world: EngineWorld, airlineId: string): GroundContext | undefined {
  const airline = state.airlines[airlineId];
  if (!airline || airline.controller !== 'human') return undefined;
  const lounges = new Map<string, { experience: number; visitorUsd: number }>();
  // Own lounges and the group's (an own subsidiary's passengers use the parent's lounges and the other way round).
  for (const id of groupIds(state, airlineId)) {
    for (const l of state.airlines[id]?.lounges ?? []) {
      if (l.readyAt > state.time || (id !== airlineId && lounges.has(l.airportId))) continue;
      lounges.set(l.airportId, { experience: loungeExperience(l, loungeCrowding(state, id, l).load, state.time), visitorUsd: loungeVisitorUsd(l) });
    }
  }
  const partnerLounges = new Set<string>();
  for (const id of airline.partners ?? []) for (const h of world.realAirlines?.byId.get(id)?.hubs ?? []) partnerLounges.add(h);
  // Gates at the hub and every base (flight keys are unique, so one map serves all).
  const gateOf = new Map<string, 'contact' | 'remote'>();
  const waived = waivedCharges(state, airline);
  const work = stationWork(airline, state.time);
  const piers = new Map<string, { points: number; share: number; shops: number }>();
  for (const at of stationsOf(airline)) {
    if (!gatesOf(airline, at)) continue;
    const g = hubGatesCached(state, world, airlineId, at);
    for (const [k, v] of g.gateOf) gateOf.set(k, v);
    for (const [k, p] of g.pierOf) piers.set(k, { points: PIER[p.style].points, share: p.share, shops: PIER[p.style].shopsPerPax });
  }
  return {
    ...(gateOf.size ? { gateOf } : {}),
    ...(piers.size ? { piers } : {}),
    ...(work.size ? { work } : {}),
    ...(waived.size ? { waived } : {}),
    ...(lounges.size ? { lounges } : {}),
    ...(partnerLounges.size ? { partnerLounges } : {}),
  };
}
