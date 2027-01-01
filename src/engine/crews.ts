// Pilots and cabin crew (Phase 8.1). The player employs captains and first officers per base and licence family, and
// cabin crew per base. The timetable decides how many are needed (block hours × crew per flight ÷ hours a crew member
// flies a year, plus reserves); with too few, a share of the flights is cancelled (with EU 261 compensation — a crew
// shortage is the airline's own fault). Hiring takes weeks and the job market limits how many can be found each month
// (shortages and surpluses over the years); pilots without the rating for the family need a type rating, first
// officers can be upgraded to captain, pilots retrained to another family. Pay above the market hires faster and keeps
// people; below it they leave. The HR department can plan all this automatically.
import { homeCosts } from '../data/homeCosts';
import { distanceKm } from './geo';
import { leant } from './directions';
import { LEAN } from '../data/directions';
import { cmiCrewHours } from './cargoContracts';
import { isAcmi } from './charter';
import { fliesWithin, iataSeasonAt } from './seasons';
import { seasonalShare } from './winter';
import { inSingleMarket } from '../data/aviationMarkets';
import { crewHoursFactor } from './businessModel';
import { getAircraftType, type AircraftType } from '../data/aircraft';
import {
  CABIN_HOURS_YEAR,
  CABIN_PER_PILOT,
  CABIN_TRAINING_USD,
  CABIN_TRAINING_WEEKS,
  CAPTAIN_PAY,
  CAPTAIN_SHARE,
  CREW_RESERVE,
  FIRST_OFFICER_PAY,
  HIRE_WEEKS,
  MONTHLY_ATTRITION,
  PILOT_HOURS_YEAR,
  pilotMarket,
  pilotsPerFlight,
  pilotsPerMonth,
  EMPLOYER_PULL,
  AGENCY_CABIN_PER_MONTH,
  AGENCY_CAPTAIN_SHARE,
  AGENCY_SHARE_PER_MONTH,
  AGENCY_PILOTS_PER_MONTH,
  AGENCY_PREMIUM,
  AGENCY_WEEKS,
  BIG_DOMESTIC_MARKETS,
  POOL_BIG_COUNTRY,
  POOL_OTHER,
  POOL_SINGLE_MARKET,
  RATED_SHARE,
  ratingFamily,
  SEVERANCE_MONTHS,
  TYPE_RATING_USD,
  TYPE_RATING_WEEKS,
  UPGRADE_WEEKS,
} from '../data/crews';
import { CLAIM_SHARE, careEur, EU261_COUNTRIES, eu261Eur } from '../data/maintenance';
import { stationOf, stationsOf } from './bases';
import { premiumCrew } from './cabins';
import { book, postMessage } from './core';
import { bookPnl } from './fleet';
import { addExperience } from './reputation';
import { CABIN_CREW_COST_USD, PILOT_COST_USD, roundTripHours, WEEKLY_AVAILABLE_HOURS, wageFactor } from './economics';
import { priceLevelAt } from './era';
import { money } from './money';
import { random } from './rng';
import { datedPairs, futureTimetables, pairBlocks, pairDepartureUtc } from './schedule';
import { crewPlan, hotelNightsPerWeek, standbyCrews } from './duty';
import { HOTEL_NIGHT_USD, STANDBY_DAY_HOURS } from '../data/ftl';
import type { Aircraft, Airline, AirlineCrew, CrewBatch, CrewRole, FlightPair, GameState, Route, StationCrew } from './state';
import { MINUTES_PER_DAY, startOfDay, toDate, type SimTime } from './time';
import { dayCount, hasDay } from './timetable';
import { agreementKey, groupMood, groupPay } from './unions';
import { rosterHours } from './payTalks';
import { recruitingFactor } from './managers';
import { bondedAt, courseTerms } from './training';
import { crisisCrewSaving, crisisFreeze } from './crisis';
import type { EngineWorld } from './world';
import { careChange, careOf, usualCrew, type Care } from './crewService';
import { bandOf } from '../data/onboard';

const WEEK = 7 * MINUTES_PER_DAY;
/** Planned above the need for people leaving while new ones are hired and trained (a few months of turnover). */
const PLANNING_BUFFER = 0.04;
const planned = (n: number) => (n > 0 ? Math.ceil(n * (1 + PLANNING_BUFFER)) : 0);
const EU261_FROM_DAY = '2005-02-17';

/** Cabin crew on one flight (EU: one per 50 seats; long-haul service and premium cabins need more). */
export function cabinCrewPerFlight(type: AircraftType, seats: number, cabin?: Parameters<typeof premiumCrew>[1], care?: Care): number {
  // Freighters (Phase 11.5b) fly with pilots only.
  if (type.payloadT !== undefined) return 0;
  // More or fewer look after the guests where a product says so (2026-12-26).
  return usualCrew(type, seats, cabin) + (care && cabin ? careChange(type, cabin, care).crew : 0);
}

export interface PilotNeed {
  captains: number;
  firstOfficers: number;
  /** Long-haul family (pay and hours of long-haul pilots). */
  long: boolean;
}
export interface StationNeed {
  pilots: Map<string, PilotNeed>;
  cabin: number;
}

/** How far ahead crews are planned: the longest way into the cockpit (hiring + a type rating), so pilots are ready when
 * an aircraft arrives, as airlines recruit for their deliveries. */
export const PLAN_AHEAD_DAYS = (HIRE_WEEKS + TYPE_RATING_WEEKS) * 7;
/** Aircraft without a timetable yet are planned at this share of their category's weekly hours. */
const IDLE_PLAN_UTILISATION = 0.75;

/**
 * Crew needed at each station per licence family. Without `ahead`: what today's timetable needs (aircraft in service).
 * With `ahead` (planning): also aircraft arriving within PLAN_AHEAD_DAYS, and aircraft without flights yet at a typical
 * utilisation, so crews can be hired and trained before the aircraft flies.
 */
export function crewNeeds(state: GameState, airlineId: string, world: EngineWorld, ahead = false, idle: boolean | { until: SimTime } = ahead, plansUntil?: SimTime, extras = true): Map<string, StationNeed> {
  const airline = state.airlines[airlineId];
  // Extra crew for the service (2026-12-26) are hired like everybody else, but no flight waits for them (`extras` false).
  const care = (route: Pick<Route, 'products' | 'distanceKm'>): Care | undefined => {
    const c = careOf(airline, route, bandOf(route.distanceKm) === 'long');
    return c && !extras ? (cls) => (c(cls) === 'more' ? 'usual' : c(cls)) : c;
  };
  const needs = new Map<string, StationNeed>();
  if (!airline) return needs;
  const hours = new Map<string, { capt: number; fo: number; cabin: number; long: boolean }>();
  const horizon = state.time + PLAN_AHEAD_DAYS * MINUTES_PER_DAY;
  const soon = (a: Aircraft) => a.status === 'delivering' && a.deliveryAt <= horizon;
  const scheduled = new Set<string>();
  for (const pair of Object.values(state.flights)) {
    if (pair.airlineId !== airlineId) continue;
    const route = state.routes[pair.routeId];
    const aircraft = state.aircraft[pair.aircraftId];
    if (!route || !aircraft || (aircraft.status !== 'active' && !(ahead && soon(aircraft)))) continue;
    scheduled.add(aircraft.id);
    // Seasonal routes (2026-12-10) need crews only in their period (when planning: if it starts within the horizon).
    if (route.season && !fliesWithin(route.season, state.time, ahead ? horizon : state.time + MINUTES_PER_DAY)) continue;
    const type = getAircraftType(aircraft.typeId);
    const { out, back } = pairBlocks(world, aircraft.typeId, route);
    const days = [0, 1, 2, 3, 4, 5, 6].filter((d) => hasDay(pair.days, d)).length;
    const key = `${stationOf(airline, aircraft)}|${ratingFamily(aircraft.typeId)}`;
    const h = hours.get(key) ?? hours.set(key, { capt: 0, fo: 0, cabin: 0, long: false }).get(key)!;
    // Pilots per flight from the crew duty plan (2026-12-12): a relief crew where the duty needs it.
    const plan = crewPlan(world, aircraft.typeId, route, pair, state.time);
    for (const [i, block] of [out, back].entries()) {
      const p = plan.pilots[i as 0 | 1];
      // One captain and a first officer; a relief crew of three adds a first officer, four a second captain.
      const captains = Math.floor(p / 2);
      h.capt += (block / 60) * captains * days;
      h.fo += (block / 60) * (p - captains) * days;
      h.cabin += (block / 60) * cabinCrewPerFlight(type, aircraft.seats, aircraft.cabin, care(route)) * days;
    }
    if (type.category === 'widebody') h.long = true;
  }
  // Routes waiting for their crews on aircraft that already fly others (2026-12-24): their planned flights. Aircraft
  // without any flights are counted at a typical week below.
  if (ahead) {
    for (const a of Object.values(state.aircraft)) {
      if (a.airlineId !== airlineId || a.status !== 'active' || !scheduled.has(a.id)) continue;
      for (const r of a.plan?.open ?? []) {
        const from = world.airportById.get(r?.originId ?? airline.hubId);
        const to = r && world.airportById.get(r.destinationId);
        if (!r || !from || !to) continue;
        const type = getAircraftType(a.typeId);
        const block = (roundTripHours(type, distanceKm(from, to)) * 60) / 2;
        const p = pilotsPerFlight(block);
        const captains = Math.floor(p / 2);
        const weekly = (2 * block * r.frequency) / 60;
        const key = `${stationOf(airline, a)}|${ratingFamily(a.typeId)}`;
        const h = hours.get(key) ?? hours.set(key, { capt: 0, fo: 0, cabin: 0, long: type.category === 'widebody' }).get(key)!;
        h.capt += weekly * captains;
        h.fo += weekly * (p - captains);
        h.cabin += weekly * cabinCrewPerFlight(type, a.seats, a.cabin);
      }
    }
  }
  // Timetables approved for a later day within the horizon (a season's schedule, 2026-12-20: Austrian's summer schedule
  // was approved in winter, but HR planned only today's flights, so crews were short for weeks from the season's start):
  // the routes' extra hours over their flights today.
  if (ahead) {
    for (const pkg of futureTimetables(airline)) {
      if (pkg.at > (plansUntil ?? horizon)) continue;
      for (const r of pkg.routes) {
        const route = state.routes[r.routeId];
        if (!route) continue;
        const add = new Map<string, { capt: number; fo: number; cabin: number; long: boolean }>();
        const count = (pair: Pick<FlightPair, 'aircraftId' | 'dep' | 'days' | 'groundMin'>, sign: number) => {
          const aircraft = state.aircraft[pair.aircraftId];
          if (!aircraft || (aircraft.status !== 'active' && !soon(aircraft))) return;
          const type = getAircraftType(aircraft.typeId);
          const { out, back } = pairBlocks(world, aircraft.typeId, route);
          const days = [0, 1, 2, 3, 4, 5, 6].filter((d) => hasDay(pair.days, d)).length;
          const key = `${stationOf(airline, aircraft)}|${ratingFamily(aircraft.typeId)}`;
          const h = add.get(key) ?? add.set(key, { capt: 0, fo: 0, cabin: 0, long: type.category === 'widebody' }).get(key)!;
          const plan = crewPlan(world, aircraft.typeId, route, pair as FlightPair, state.time);
          for (const [i, block] of [out, back].entries()) {
            const pilots = plan.pilots[i as 0 | 1];
            const captains = Math.floor(pilots / 2);
            h.capt += sign * (block / 60) * captains * days;
            h.fo += sign * (block / 60) * (pilots - captains) * days;
            h.cabin += sign * (block / 60) * cabinCrewPerFlight(type, aircraft.seats, aircraft.cabin, care(route)) * days;
          }
        };
        for (const spec of r.flights) count(spec, 1);
        for (const pair of Object.values(state.flights)) if (pair.routeId === route.id) count(pair, -1);
        for (const [key, x] of add) {
          if (x.capt <= 0 && x.fo <= 0 && x.cabin <= 0) continue;
          const h = hours.get(key) ?? hours.set(key, { capt: 0, fo: 0, cabin: 0, long: false }).get(key)!;
          h.capt += Math.max(0, x.capt);
          h.fo += Math.max(0, x.fo);
          h.cabin += Math.max(0, x.cabin);
          if (x.long) h.long = true;
        }
      }
    }
  }
  // Charter contracts (Phase 11.4): flights signed for the coming weeks (planning), aircraft flying for another airline.
  for (const c of Object.values(state.charter?.contracts ?? {})) {
    if (c.airlineId !== airlineId || !c.aircraftId || (c.status !== 'upcoming' && c.status !== 'live')) continue;
    const aircraft = state.aircraft[c.aircraftId];
    if (!aircraft) continue;
    const acmiNow = isAcmi(c.kind) && c.status === 'live';
    const soonContract = ahead && c.status === 'upcoming' && c.from <= horizon;
    if (!acmiNow && !soonContract) continue;
    if (!isAcmi(c.kind) && !c.km) continue;
    const type = getAircraftType(aircraft.typeId);
    const blockMin = isAcmi(c.kind) ? (type.category === 'widebody' ? 9.5 * 60 : 2 * 60) : (roundTripHours(type, c.km!) * 60) / 2;
    const weekly = isAcmi(c.kind) ? ((c.hoursPerMonth ?? 0) * 12) / 52 : (2 * blockMin * dayCount(c.days)) / 60;
    const p = pilotsPerFlight(blockMin);
    const captains = Math.floor(p / 2);
    const key = `${stationOf(airline, aircraft)}|${ratingFamily(aircraft.typeId)}`;
    const h = hours.get(key) ?? hours.set(key, { capt: 0, fo: 0, cabin: 0, long: false }).get(key)!;
    h.capt += weekly * captains;
    h.fo += weekly * (p - captains);
    h.cabin += weekly * cabinCrewPerFlight(type, aircraft.seats, aircraft.cabin);
    if (type.category === 'widebody') h.long = true;
    scheduled.add(aircraft.id);
  }
  // CMI contracts (Phase 11.5c): pilots of the family at the hub fly the integrator's freighter.
  for (const x of cmiCrewHours(state, airlineId, ahead ? horizon : state.time)) {
    if (!x.live && !ahead) continue;
    const p = pilotsPerFlight(x.wide ? 9.5 * 60 : 2 * 60);
    const captains = Math.floor(p / 2);
    const key = `${airline.hubId}|${x.family}`;
    const h = hours.get(key) ?? hours.set(key, { capt: 0, fo: 0, cabin: 0, long: false }).get(key)!;
    h.capt += x.weekly * captains;
    h.fo += x.weekly * (p - captains);
    if (x.wide) h.long = true;
  }
  if (idle) {
    // Aircraft without flights yet (in service, or arriving soon): planned at a typical week.
    for (const aircraft of Object.values(state.aircraft)) {
      if (aircraft.airlineId !== airlineId || scheduled.has(aircraft.id) || !(aircraft.status === 'active' || soon(aircraft))) continue;
      // Only aircraft arriving by then, or in service with routes planned for them.
      if (typeof idle === 'object' && !(aircraft.status === 'delivering' ? aircraft.deliveryAt <= idle.until : !!aircraft.plan?.destinations?.length || !!aircraft.plan?.replaces)) continue;
      const type = getAircraftType(aircraft.typeId);
      const weekly = WEEKLY_AVAILABLE_HOURS[type.category] * IDLE_PLAN_UTILISATION;
      const long = type.category === 'widebody';
      const p = pilotsPerFlight(long ? 9.5 * 60 : 2 * 60);
      const captains = Math.floor(p / 2);
      const key = `${stationOf(airline, aircraft)}|${ratingFamily(aircraft.typeId)}`;
      const h = hours.get(key) ?? hours.set(key, { capt: 0, fo: 0, cabin: 0, long: false }).get(key)!;
      h.capt += weekly * captains;
      h.fo += weekly * (p - captains);
      h.cabin += weekly * cabinCrewPerFlight(type, aircraft.seats, aircraft.cabin);
      if (long) h.long = true;
    }
  }
  // Standby crews (crew duty limits, 2026-12-12): each standby day costs about a working day of the crew.
  for (const [key, count] of standbyCrews(state, airline)) {
    const h = hours.get(key);
    if (!h || count <= 0 || h.capt <= 0) continue;
    const add = count * 7 * STANDBY_DAY_HOURS;
    h.cabin += add * (h.cabin / h.capt);
    h.capt += add;
    h.fo += add;
  }
  for (const [key, h] of hours) {
    const [station, family] = key.split('|') as [string, string];
    const n = needs.get(station) ?? needs.set(station, { pilots: new Map(), cabin: 0 }).get(station)!;
    // More block hours a year per crew member at low-cost airlines (business model, Phase 11.2).
    const perYear = (h.long ? PILOT_HOURS_YEAR.long : PILOT_HOURS_YEAR.short) * crewHoursFactor(airline) * rosterHours(world, airline, station, 'pilots');
    const crew = (weekly: number, yearly: number) => Math.ceil(((weekly * 52) / yearly) * (1 + reserveOf(airline)));
    n.pilots.set(family, { captains: crew(h.capt, perYear), firstOfficers: crew(h.fo, perYear), long: h.long });
    n.cabin += (h.cabin * 52) / (CABIN_HOURS_YEAR * crewHoursFactor(airline) * rosterHours(world, airline, station, 'cabin'));
  }
  for (const n of needs.values()) n.cabin = Math.ceil(n.cabin * (1 + reserveOf(airline)));
  return needs;
}

const emptyStation = (): StationCrew => ({ pilots: {}, cabin: 0, pay: 1, pipeline: [] });

/** The airline's crew at a station (created when first needed). */
function stationCrew(crew: AirlineCrew, station: string): StationCrew {
  return (crew.stations[station] ??= emptyStation());
}

/** Old games, takeovers: the airline employs exactly the crews its timetable needs today (and plans automatically). */
export function ensureCrew(state: GameState, world: EngineWorld): void {
  for (const airline of Object.values(state.airlines)) {
    if (airline.controller !== 'human' || airline.crew) continue;
    airline.crew = { stations: {}, auto: true, hired: {} };
    // Crews for the busier season (2026-12-20: a winter takeover had crews for its winter only and cancelled A320 flights
    // for months in summer; real airlines keep their summer crews all year).
    const t = state.time;
    let later: Map<string, StationNeed>;
    state.time = t + 182 * MINUTES_PER_DAY;
    try {
      later = crewNeeds(state, airline.id, world);
    } finally {
      state.time = t;
    }
    const now = crewNeeds(state, airline.id, world);
    for (const station of new Set([...now.keys(), ...later.keys()])) {
      const s = stationCrew(airline.crew, station);
      const a = now.get(station);
      const b = later.get(station);
      for (const family of new Set([...(a?.pilots.keys() ?? []), ...(b?.pilots.keys() ?? [])])) {
        const pa = a?.pilots.get(family);
        const pb = b?.pilots.get(family);
        s.pilots[family] = { captains: planned(Math.max(pa?.captains ?? 0, pb?.captains ?? 0)), firstOfficers: planned(Math.max(pa?.firstOfficers ?? 0, pb?.firstOfficers ?? 0)) };
      }
      s.cabin = planned(Math.max(a?.cabin ?? 0, b?.cabin ?? 0));
    }
  }
}

/** Staff that come with flights taken over (a subsidiary joining): crews up to what the timetable needs, at once. */
export function grantCrewForNeeds(state: GameState, world: EngineWorld, airlineId: string): void {
  const airline = state.airlines[airlineId];
  if (!airline?.crew) return;
  for (const [station, need] of crewNeeds(state, airlineId, world)) {
    const s = stationCrew(airline.crew, station);
    for (const [family, p] of need.pilots) {
      const have = (s.pilots[family] ??= { captains: 0, firstOfficers: 0 });
      have.captains = Math.max(have.captains, planned(p.captains));
      have.firstOfficers = Math.max(have.firstOfficers, planned(p.firstOfficers));
    }
    s.cabin = Math.max(s.cabin, planned(need.cabin));
  }
}

/** Crews kept for sickness and leave on top of the timetable's need (more or fewer when HR was told so). */
const reserveOf = (airline: Airline | undefined): number => leant(airline, 'flightops', CREW_RESERVE, { reserve: CREW_RESERVE + LEAN.reserve, slim: CREW_RESERVE + LEAN.slim });

/** How many of the flights of a station and family can't be crewed (0 = all can, 1 = none). */
export function crewShortages(state: GameState, world: EngineWorld, airlineId: string): Map<string, number> {
  const airline = state.airlines[airlineId];
  const result = new Map<string, number>();
  if (!airline?.crew) return result;
  for (const [station, need] of crewNeeds(state, airlineId, world, false, false, undefined, false)) {
    const s = airline.crew.stations[station] ?? emptyStation();
    // The needs include the reserve for sickness and leave (CREW_RESERVE); a station short by no more than that flies
    // its timetable with less slack, as real reserve crews do (2026-12-20: Austrian cancelled flights for weeks at 94 %).
    const r = 1 + reserveOf(airline);
    const cabinRatio = need.cabin > 0 ? Math.min(1, (s.cabin * r) / need.cabin) : 1;
    for (const [family, p0] of need.pilots) {
      const p = { captains: p0.captains / r, firstOfficers: p0.firstOfficers / r };
      const have = s.pilots[family] ?? { captains: 0, firstOfficers: 0 };
      // Captains can fly as first officers, not the other way round.
      const capt = p.captains > 0 ? have.captains / p.captains : 1;
      const all = p.captains + p.firstOfficers > 0 ? (have.captains + have.firstOfficers) / (p.captains + p.firstOfficers) : 1;
      const ratio = Math.min(1, capt, all, cabinRatio);
      if (ratio < 1) result.set(`${station}|${family}`, 1 - ratio);
    }
  }
  return result;
}

const shortageCache = new WeakMap<GameState, { key: string; shortages: Map<string, number> }>();
function shortagesToday(state: GameState, world: EngineWorld, airlineId: string): Map<string, number> {
  const crew = state.airlines[airlineId]?.crew;
  const key = `${airlineId}#${Math.floor(state.time / MINUTES_PER_DAY)}#${Object.keys(state.flights).length}#${JSON.stringify(crew?.stations ?? {}).length}`;
  const hit = shortageCache.get(state);
  if (hit?.key === key) return hit.shortages;
  const shortages = crewShortages(state, world, airlineId);
  shortageCache.set(state, { key, shortages });
  return shortages;
}

/** Is this pair cancelled on the day of `time` for want of crew? (a stable share of the station's flights of that family) */
export function crewCancelsPair(state: GameState, world: EngineWorld, route: Route, pair: FlightPair, time: SimTime): boolean {
  const airline = state.airlines[route.airlineId];
  const aircraft = state.aircraft[pair.aircraftId];
  if (!airline?.crew || !aircraft) return false;
  const share = shortagesToday(state, world, airline.id).get(`${stationOf(airline, aircraft)}|${ratingFamily(aircraft.typeId)}`) ?? 0;
  if (share <= 0) return false;
  let h = 2166136261;
  for (const ch of `${pair.id}|${startOfDay(time)}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296 < share;
}

// ─── Pay ───────────────────────────────────────────────────────────────────────

const familyIsLong = (state: GameState, airlineId: string, family: string): boolean =>
  Object.values(state.aircraft).some((a) => a.airlineId === airlineId && ratingFamily(a.typeId) === family && getAircraftType(a.typeId).category === 'widebody');

/** Pay level of a country's pilots or cabin crew: its wage level, corrected where the real pay is known (2026-12-30). */
const crewWages = (world: EngineWorld, country: string, group: 'pilots' | 'cabin'): number => wageFactor(world, country) * homeCosts(country)[group];

/** Yearly pay of one crew member (USD of 2025, before the base country's wage level and the base's pay level). */
function yearlyPayUsd(role: CrewRole, long: boolean): number {
  const pilot = long ? PILOT_COST_USD.long : PILOT_COST_USD.short;
  return role === 'captain' ? pilot * CAPTAIN_PAY : role === 'firstOfficer' ? pilot * FIRST_OFFICER_PAY : CABIN_CREW_COST_USD;
}

/** New crews' training paid before they fly (about 13 weeks of pay and the type rating), spread over this many years of
 * flying in planners' sums. */
const TRAINING_YEARS = 3;

/**
 * What crews cost per block hour flown (USD, × the year's cost level by the caller), the way the accounts pay them
 * (2026-12-08): pilots and cabin crew sized by the hours they may fly a year plus the reserve (as `crewNeeds`), at the
 * airline's agreed pay and business model, and — for crews still to be hired — their training spread over three years.
 * Planners used a per-aircraft crew estimate that came to about half of this.
 */
export function crewCostPerBlockHourUsd(world: EngineWorld, airline: Airline, type: AircraftType, seats: number, cabin: Aircraft['cabin'] | undefined, station: string, blockMin = type.category === 'widebody' ? 9.5 * 60 : 2 * 60, hiring = true): number {
  const long = type.category === 'widebody';
  const p = pilotsPerFlight(blockMin);
  const captains = Math.floor(p / 2);
  const hours = crewHoursFactor(airline) * rosterHours(world, airline, station, 'pilots');
  const cabinHours = crewHoursFactor(airline) * rosterHours(world, airline, station, 'cabin');
  const reserve = 1 + reserveOf(airline);
  const care = careOf(airline, null, blockMin > 330);
  const country = world.airportById.get(station)?.country ?? world.airportById.get(airline.hubId)?.country ?? 'AT';
  const wages = crewWages(world, country, 'pilots');
  const cabinWages = crewWages(world, country, 'cabin');
  const pilotYear = captains * yearlyPayUsd('captain', long) + (p - captains) * yearlyPayUsd('firstOfficer', long);
  const pilots = ((pilotYear * groupPay(world, airline, station, 'pilots')) / ((long ? PILOT_HOURS_YEAR.long : PILOT_HOURS_YEAR.short) * hours)) * reserve;
  const cabinCrew = ((cabinCrewPerFlight(type, seats, cabin, care) * yearlyPayUsd('cabin', false) * groupPay(world, airline, station, 'cabin')) / (CABIN_HOURS_YEAR * cabinHours)) * reserve;
  // Training of new pilots (paid weeks and the rating) and cabin crew, per block hour over three years of flying.
  const pilotTraining = hiring ? ((p * reserve) / ((long ? PILOT_HOURS_YEAR.long : PILOT_HOURS_YEAR.short) * hours)) * (((pilotYear / p) * (HIRE_WEEKS + TYPE_RATING_WEEKS)) / 52 + TYPE_RATING_USD) / TRAINING_YEARS : 0;
  const cabinTraining = hiring ? ((cabinCrewPerFlight(type, seats, cabin, care) * reserve) / (CABIN_HOURS_YEAR * cabinHours)) * ((yearlyPayUsd('cabin', false) * CABIN_TRAINING_WEEKS) / 52 + CABIN_TRAINING_USD) / TRAINING_YEARS : 0;
  return (pilots + pilotTraining) * wages + (cabinCrew + cabinTraining) * cabinWages;
}

/** What a cabin crew member's year costs at the hub, and an hour of their flying with the reserve (USD, 2025 level). */
export function cabinYearUsd(world: EngineWorld, airline: Airline): number {
  return yearlyPayUsd('cabin', false) * groupPay(world, airline, airline.hubId, 'cabin') * crewWages(world, world.airportById.get(airline.hubId)?.country ?? 'AT', 'cabin');
}
export const cabinHourUsd = (world: EngineWorld, airline: Airline): number => (cabinYearUsd(world, airline) * (1 + reserveOf(airline))) / (CABIN_HOURS_YEAR * crewHoursFactor(airline) * rosterHours(world, airline, airline.hubId, 'cabin'));
/** Cabin crew the timetable needs at all stations, with or without the extra ones for the service. */
export const cabinNeeded = (state: GameState, world: EngineWorld, airlineId: string, extras: boolean): number =>
  [...crewNeeds(state, airlineId, world, false, false, undefined, extras).values()].reduce((n, x) => n + x.cabin, 0);

/** A year's pay of the airline's own pilots or cabin crew in a country (USD at 2025 prices). */
export function groupPayYearUsd(state: GameState, world: EngineWorld, airline: Airline, country: string, group: 'pilots' | 'cabin'): number {
  let yearly = 0;
  for (const [station, s] of Object.entries(airline.crew?.stations ?? {})) {
    if (world.airportById.get(station)?.country !== country) continue;
    let own = 0;
    if (group === 'cabin') own = s.cabin * yearlyPayUsd('cabin', false);
    else
      for (const [family, p] of Object.entries(s.pilots)) {
        const long = familyIsLong(state, airline.id, family);
        own += p.captains * yearlyPayUsd('captain', long) + p.firstOfficers * yearlyPayUsd('firstOfficer', long);
      }
    yearly += own * groupPay(world, airline, station, group);
  }
  return yearly * crewWages(world, country, group);
}

/** Salaries of all crews per day (USD; × the cost level of the year by the caller), incl. those still in training. */
export function crewPayPerDayUsd(state: GameState, world: EngineWorld, airline: Airline): number {
  let total = 0;
  const seasonal = seasonalSaving(state, world, airline);
  // Short-time work or unpaid leave under a crisis plan (2026-12-25).
  const crisis = crisisCrewSaving(state, world, airline);
  for (const [station, s] of Object.entries(airline.crew?.stations ?? {})) {
    const country = world.airportById.get(station)?.country ?? world.airportById.get(airline.hubId)?.country ?? 'AT';
    const pilotPay = groupPay(world, airline, station, 'pilots') * crewWages(world, country, 'pilots');
    const cabinPay = groupPay(world, airline, station, 'cabin') * crewWages(world, country, 'cabin');
    let yearly = s.cabin * yearlyPayUsd('cabin', false) * cabinPay;
    for (const [family, p] of Object.entries(s.pilots)) {
      const long = familyIsLong(state, airline.id, family);
      yearly += (p.captains * yearlyPayUsd('captain', long) + p.firstOfficers * yearlyPayUsd('firstOfficer', long)) * pilotPay;
    }
    // People in training are paid; agency crews only once they work (then with the agency's premium).
    for (const b of s.pipeline) if (b.source !== 'agency') yearly += b.count * yearlyPayUsd(b.role, b.family ? familyIsLong(state, airline.id, b.family) : false) * (b.role === 'cabin' ? cabinPay : pilotPay);
    if (s.contract) {
      yearly += s.contract.cabin * yearlyPayUsd('cabin', false) * cabinPay * AGENCY_PREMIUM;
      for (const [family, p] of Object.entries(s.contract.pilots)) {
        const long = familyIsLong(state, airline.id, family);
        yearly += (p.captains * yearlyPayUsd('captain', long) + p.firstOfficers * yearlyPayUsd('firstOfficer', long)) * pilotPay * AGENCY_PREMIUM;
      }
    }
    // Crews on seasonal contracts aren't paid while the timetable doesn't need them (winter, 2026-12-12).
    total += (yearly * (1 - Math.max(seasonal.get(station) ?? 0, crisis.get(station) ?? 0))) / 365;
  }
  // Hotel nights of crews away from base: night stops and slip crews (crew duty limits, 2026-12-12).
  if (airline.crew) {
    const cabin = (id: string) => {
      const a = state.aircraft[id];
      return a ? cabinCrewPerFlight(getAircraftType(a.typeId), a.seats, a.cabin) : 0;
    };
    total += (hotelNightsPerWeek(state, world, airline, cabin) * HOTEL_NIGHT_USD) / 7;
  }
  return total;
}

/**
 * Seasonal contracts (2026-12-12): per station, the share of its own crews not paid today: the seasonal share of the
 * crews, at most the share the timetable doesn't need now (only out of the IATA summer; cached per day).
 */
const seasonalCache = new WeakMap<GameState, Map<string, { day: number; map: Map<string, number> }>>();
export function seasonalSaving(state: GameState, world: EngineWorld, airline: Airline): Map<string, number> {
  const share = seasonalShare(airline);
  const empty = new Map<string, number>();
  if (!(share > 0) || !airline.crew || iataSeasonAt(state.time).kind !== 'winter') return empty;
  const day = Math.floor(state.time / MINUTES_PER_DAY);
  const cache = seasonalCache.get(state) ?? seasonalCache.set(state, new Map()).get(state)!;
  const hit = cache.get(airline.id);
  if (hit && hit.day === day) return hit.map;
  const needs = crewNeeds(state, airline.id, world);
  const map = new Map<string, number>();
  for (const [station, s] of Object.entries(airline.crew.stations)) {
    let have = s.cabin;
    for (const p of Object.values(s.pilots)) have += p.captains + p.firstOfficers;
    const n = needs.get(station);
    let need = n?.cabin ?? 0;
    for (const p of n?.pilots.values() ?? []) need += p.captains + p.firstOfficers;
    if (have > 0) map.set(station, Math.min(share, Math.max(0, 1 - need / have)));
  }
  cache.set(airline.id, { day, map });
  return map;
}

// ─── The job market ──────────────────────────────────────────────────────────────

const monthKey = (time: SimTime) => toDate(time).toISOString().slice(0, 7);

/** Hires still possible this month at a station: pilots (of them captains) and cabin crew. */
export function hiringQuota(state: GameState, world: EngineWorld, airline: Airline, station: string): { pilots: number; captains: number; rated: number; cabin: number } {
  const s = airline.crew?.stations[station];
  const pay = groupPay(world, airline, station, 'pilots');
  const cabinPay = groupPay(world, airline, station, 'cabin');
  const airport = world.airportById.get(station);
  // Big employers attract more applicants and train their own (cadet programmes): about 1 % of their pilots a month more.
  const employed = Object.values(s?.pilots ?? {}).reduce((n, p) => n + p.captains + p.firstOfficers, 0);
  // Local applicants, the wider pool (EU single market, big domestic markets) and the airline's own pull.
  const market = (pilotsPerMonth(airport?.marketPop ?? 1_000_000) + regionalPool(airport?.country ?? '', state.time) + employed * EMPLOYER_PULL) * pilotMarket(toDate(state.time).getUTCFullYear());
  // A good head of HR finds more candidates (Phase 8.3).
  const base = market * pay ** 2 * recruitingFactor(airline);
  const done = airline.crew?.hired[station];
  const used = done && done.month === monthKey(state.time) ? done : { pilots: 0, cabin: 0, captains: 0, rated: 0 };
  return {
    pilots: Math.max(0, Math.floor(base) - used.pilots),
    captains: Math.max(0, Math.floor(base * CAPTAIN_SHARE) - (used.captains ?? 0)),
    rated: Math.max(0, Math.floor(base * RATED_SHARE) - (used.rated ?? 0)),
    cabin: Math.max(0, Math.floor(market * cabinPay ** 2 * CABIN_PER_PILOT * recruitingFactor(airline)) - used.cabin),
  };
}

export type CrewError = 'crewInvalid' | 'noCandidates' | 'notEnoughCrew' | 'insufficientCash' | 'baseUnknown';

/** Pilots a month from beyond the base's own region: the EU single market, a big country's national market, else few. */
export function regionalPool(country: string, time: SimTime): number {
  if (inSingleMarket(country, toDate(time).toISOString().slice(0, 10))) return POOL_SINGLE_MARKET;
  return BIG_DOMESTIC_MARKETS.has(country) ? POOL_BIG_COUNTRY : POOL_OTHER;
}

/** Contract crews an agency can still supply this month at a station. */
export function agencyQuota(airline: Airline, station: string, time: SimTime): { pilots: number; captains: number; cabin: number } {
  const done = airline.crew?.hired[station];
  const used = done && done.month === monthKey(time) ? done : undefined;
  // Agencies supply big airlines more (2026-12-20: Austrian's 757/767 crews stayed 30 % short for months on 12 a month).
  const s = airline.crew?.stations[station];
  const employed = Object.values(s?.pilots ?? {}).reduce((n, p) => n + p.captains + p.firstOfficers, 0);
  const pilotCap = Math.max(AGENCY_PILOTS_PER_MONTH, Math.round(employed * AGENCY_SHARE_PER_MONTH));
  const cabinCap = Math.max(AGENCY_CABIN_PER_MONTH, Math.round((s?.cabin ?? 0) * AGENCY_SHARE_PER_MONTH));
  const pilots = Math.max(0, pilotCap - (used?.agencyPilots ?? 0));
  return { pilots, captains: Math.min(pilots, Math.max(0, Math.floor(pilotCap * AGENCY_CAPTAIN_SHARE) - (used?.agencyCaptains ?? 0))), cabin: Math.max(0, cabinCap - (used?.agencyCabin ?? 0)) };
}

/** Contract crews from an agency: type-rated, ready in two weeks, paid 40 % more while they work for the airline. */
export function hireAgency(state: GameState, airlineId: string, station: string, role: CrewRole, family: string | null, count: number): CrewError | null {
  const airline = state.airlines[airlineId]!;
  if (!stationsOf(airline).includes(station)) return 'baseUnknown';
  if (!Number.isInteger(count) || count < 1 || (role !== 'cabin' && !family)) return 'crewInvalid';
  airline.crew ??= { stations: {}, auto: true, hired: {} };
  const q = agencyQuota(airline, station, state.time);
  if (count > (role === 'cabin' ? q.cabin : role === 'captain' ? q.captains : q.pilots)) return 'noCandidates';
  const st = stationCrew(airline.crew, station);
  const month = monthKey(state.time);
  const done = (airline.crew.hired[station] = airline.crew.hired[station]?.month === month ? airline.crew.hired[station]! : { month, pilots: 0, cabin: 0, captains: 0, rated: 0 });
  if (role === 'cabin') done.agencyCabin = (done.agencyCabin ?? 0) + count;
  else {
    done.agencyPilots = (done.agencyPilots ?? 0) + count;
    if (role === 'captain') done.agencyCaptains = (done.agencyCaptains ?? 0) + count;
  }
  st.pipeline.push({ role, family, count, readyAt: state.time + AGENCY_WEEKS * WEEK, source: 'agency' });
  return null;
}

/** Books agency crews for crew gaps (as far as the agencies can supply this month); returns when they are ready, or 0. */
export function bookAgency(state: GameState, gaps: ReturnType<typeof crewGaps>, airlineId: string): number {
  const airline = state.airlines[airlineId]!;
  let booked = false;
  for (const [station, gap] of gaps) {
    const q = () => agencyQuota(airline, station, state.time);
    const hire = (role: CrewRole, family: string | null, n: number) => {
      if (n > 0 && !hireAgency(state, airlineId, station, role, family, n)) booked = true;
    };
    hire('cabin', null, Math.min(gap.cabin, q().cabin));
    for (const [family, g] of [...gap.pilots].sort((x, y) => (y[1].share ?? 0) - (x[1].share ?? 0))) {
      hire('captain', family, Math.min(g.captains, q().captains, q().pilots));
      hire('firstOfficer', family, Math.min(g.firstOfficers, q().pilots));
    }
  }
  return booked ? state.time + AGENCY_WEEKS * WEEK : 0;
}

/** Contract crews no longer needed go back to the agency (no severance): own staff took their place. */
function endContracts(state: GameState, world: EngineWorld, airlineId: string): void {
  const airline = state.airlines[airlineId]!;
  const needs = crewNeeds(state, airlineId, world, true, true, undefined, false);
  for (const [station, st] of Object.entries(airline.crew?.stations ?? {})) {
    const c = st.contract;
    if (!c) continue;
    const need = needs.get(station);
    const cabinSpare = Math.min(c.cabin, Math.max(0, st.cabin - planned(need?.cabin ?? 0)));
    c.cabin -= cabinSpare;
    st.cabin -= cabinSpare;
    for (const [family, cp] of Object.entries(c.pilots)) {
      const have = st.pilots[family];
      if (!have) continue;
      const n = need?.pilots.get(family);
      const capt = Math.min(cp.captains, Math.max(0, have.captains - planned(n?.captains ?? 0)));
      const fo = Math.min(cp.firstOfficers, Math.max(0, have.firstOfficers - planned(n?.firstOfficers ?? 0)));
      cp.captains -= capt;
      cp.firstOfficers -= fo;
      have.captains -= capt;
      have.firstOfficers -= fo;
    }
  }
}

/** Training and severance: paid now, part of the crew costs of the period. */
const trainingCost = (state: GameState, airline: Airline, usd: number) => {
  if (usd <= 0) return;
  const paid = -book(state, airline.id, 'training', money(-Math.round(usd * priceLevelAt(state.time)), 'USD')).amount;
  bookPnl(state, airline.id, 'crew', paid);
};

/** Hiring from the job market (rated pilots start sooner; the others need a type rating first). */
export function hireCrew(state: GameState, world: EngineWorld, airlineId: string, station: string, role: CrewRole, family: string | null, count: number): CrewError | null {
  const airline = state.airlines[airlineId]!;
  if (!stationsOf(airline).includes(station)) return 'baseUnknown';
  if (!Number.isInteger(count) || count < 1 || (role !== 'cabin' && !family)) return 'crewInvalid';
  airline.crew ??= { stations: {}, auto: true, hired: {} };
  const quota = hiringQuota(state, world, airline, station);
  const limit = role === 'cabin' ? quota.cabin : role === 'captain' ? Math.min(quota.pilots, quota.captains) : quota.pilots;
  if (count > limit) return 'noCandidates';
  const s = stationCrew(airline.crew, station);
  const month = monthKey(state.time);
  const done = (airline.crew.hired[station] = airline.crew.hired[station]?.month === month ? airline.crew.hired[station]! : { month, pilots: 0, cabin: 0, captains: 0, rated: 0 });
  if (role === 'cabin') {
    s.pipeline.push({ role, family: null, count, readyAt: state.time + (HIRE_WEEKS + CABIN_TRAINING_WEEKS) * WEEK, source: 'hire' });
    done.cabin += count;
    trainingCost(state, airline, count * CABIN_TRAINING_USD);
    return null;
  }
  const rated = Math.min(count, quota.rated);
  if (rated) s.pipeline.push({ role, family, count: rated, readyAt: state.time + HIRE_WEEKS * WEEK, source: 'hire' });
  if (count > rated) s.pipeline.push({ role, family, count: count - rated, readyAt: state.time + (HIRE_WEEKS + courseTerms(airline, family!).ratingWeeks) * WEEK, source: 'rating' });
  done.pilots += count;
  done.rated += rated;
  if (role === 'captain') done.captains += count;
  trainingCost(state, airline, (count - rated) * courseTerms(airline, family!).ratingUsd);
  return null;
}

/** Command upgrade (first officers → captains) or a type rating for another family (pilots move to it). */
export function trainCrew(
  state: GameState,
  airlineId: string,
  station: string,
  kind: 'upgrade' | 'rating',
  family: string,
  count: number,
  from?: { family: string; role: 'captain' | 'firstOfficer' },
): CrewError | null {
  const airline = state.airlines[airlineId]!;
  const s = airline.crew?.stations[station];
  if (!s || !Number.isInteger(count) || count < 1) return 'crewInvalid';
  if (kind === 'upgrade') {
    const p = s.pilots[family];
    if (!p || p.firstOfficers < count) return 'notEnoughCrew';
    p.firstOfficers -= count;
    s.pipeline.push({ role: 'captain', family, count, readyAt: state.time + UPGRADE_WEEKS * WEEK, source: 'upgrade' });
    trainingCost(state, airline, count * courseTerms(airline, family).upgradeUsd);
    return null;
  }
  if (!from || from.family === family) return 'crewInvalid';
  const p = s.pilots[from.family];
  const have = p ? (from.role === 'captain' ? p.captains : p.firstOfficers) : 0;
  if (!p || have < count) return 'notEnoughCrew';
  if (from.role === 'captain') p.captains -= count;
  else p.firstOfficers -= count;
  s.pipeline.push({ role: from.role, family, count, readyAt: state.time + courseTerms(airline, family).ratingWeeks * WEEK, source: 'rating' });
  trainingCost(state, airline, count * courseTerms(airline, family).ratingUsd);
  return null;
}

/** Letting crew go (about three months' pay). */
export function releaseCrew(state: GameState, world: EngineWorld, airlineId: string, station: string, role: CrewRole, family: string | null, count: number): CrewError | null {
  const airline = state.airlines[airlineId]!;
  const s = airline.crew?.stations[station];
  if (!s || !Number.isInteger(count) || count < 1) return 'crewInvalid';
  const country = world.airportById.get(station)?.country ?? 'AT';
  if (role === 'cabin') {
    if (s.cabin < count) return 'notEnoughCrew';
    s.cabin -= count;
  } else {
    const p = family ? s.pilots[family] : undefined;
    const have = p ? (role === 'captain' ? p.captains : p.firstOfficers) : 0;
    if (!p || have < count) return 'notEnoughCrew';
    if (role === 'captain') p.captains -= count;
    else p.firstOfficers -= count;
  }
  const long = family ? familyIsLong(state, airlineId, family) : false;
  const pay = groupPay(world, airline, station, role === 'cabin' ? 'cabin' : 'pilots');
  trainingCost(state, airline, ((count * yearlyPayUsd(role, long) * crewWages(world, country, role === 'cabin' ? 'cabin' : 'pilots') * pay) / 12) * SEVERANCE_MONTHS);
  // Job cuts sour the union's mood (2026-12-19), the more the bigger the share of its members.
  const group = role === 'cabin' ? 'cabin' : 'pilots';
  const g = airline.labour?.[agreementKey(country, group)];
  if (g) {
    const members = role === 'cabin' ? s.cabin + count : Object.values(s.pilots).reduce((n, p) => n + p.captains + p.firstOfficers, 0) + count;
    g.mood = Math.max(-1, g.mood - Math.min(0.3, (2 * count) / Math.max(1, members)));
  }
  return null;
}

/** Crews kept on top of what is needed before the head of HR proposes reductions (sickness, holidays, growth). */
const SURPLUS_MARGIN = 0.1;

export interface CrewSurplus {
  station: string;
  family: string | null;
  role: CrewRole;
  count: number;
  /** Yearly pay of these people (USD) and what letting them go costs once. */
  payYearUsd: number;
  severanceUsd: number;
}

/**
 * Own crews beyond what the timetable needs now and in half a year (the other season), the aircraft arriving within
 * 13 weeks and idle aircraft, plus a margin (2026-12-19). Agency crews aren't counted: they leave by themselves.
 */
export function crewSurplus(state: GameState, world: EngineWorld, airlineId: string): CrewSurplus[] {
  const airline = state.airlines[airlineId];
  if (!airline?.crew) return [];
  const ahead = { until: state.time + PLAN_AHEAD_DAYS * MINUTES_PER_DAY };
  const now = crewNeeds(state, airlineId, world, true, ahead);
  const t = state.time;
  let later: Map<string, StationNeed>;
  state.time = t + 182 * MINUTES_PER_DAY;
  try {
    later = crewNeeds(state, airlineId, world, true, { until: ahead.until + 182 * MINUTES_PER_DAY });
  } finally {
    state.time = t;
  }
  const out: CrewSurplus[] = [];
  for (const [station, s] of Object.entries(airline.crew.stations)) {
    const country = world.airportById.get(station)?.country ?? 'AT';
    const coming = (role: CrewRole, family: string | null) => s.pipeline.filter((b) => b.role === role && b.family === family).reduce((n, b) => n + b.count, 0);
    const add = (role: CrewRole, family: string | null, have: number, need: number) => {
      // Nobody lets people go while still hiring, training or renting crews of the same kind (2026-12-20: Berlin's
      // ultra-low-cost start-up let all 14 first officers go while 26 more were being hired and trained).
      if (coming(role, family) > 0) return;
      // … nor pilots whose successors are already in class (2027-01-01).
      if (family && airline.training?.classes?.some((c) => c.family === family)) return;
      if (family ? (s.contract?.pilots[family]?.captains ?? 0) + (s.contract?.pilots[family]?.firstOfficers ?? 0) > 0 : (s.contract?.cabin ?? 0) > 0) return;
      const count = Math.floor(have - Math.ceil(planned(need) * (1 + SURPLUS_MARGIN)));
      if (count < Math.max(2, 0.05 * have)) return;
      const n = Math.min(count, have);
      const long = family ? familyIsLong(state, airlineId, family) : false;
      const payYearUsd = n * yearlyPayUsd(role, long) * crewWages(world, country, role === 'cabin' ? 'cabin' : 'pilots') * groupPay(world, airline, station, role === 'cabin' ? 'cabin' : 'pilots') * priceLevelAt(state.time);
      out.push({ station, family, role, count: n, payYearUsd, severanceUsd: (payYearUsd / 12) * SEVERANCE_MONTHS });
    };
    const needCabin = Math.max(now.get(station)?.cabin ?? 0, later.get(station)?.cabin ?? 0);
    add('cabin', null, s.cabin - (s.contract?.cabin ?? 0), needCabin);
    for (const [family, p] of Object.entries(s.pilots)) {
      const a = now.get(station)?.pilots.get(family);
      const b = later.get(station)?.pilots.get(family);
      const c = s.contract?.pilots[family];
      add('captain', family, p.captains - (c?.captains ?? 0), Math.max(a?.captains ?? 0, b?.captains ?? 0));
      add('firstOfficer', family, p.firstOfficers - (c?.firstOfficers ?? 0), Math.max(a?.firstOfficers ?? 0, b?.firstOfficers ?? 0));
    }
  }
  return out;
}

export function setCrewPay(state: GameState, airlineId: string, station: string, pay: number): CrewError | null {
  const airline = state.airlines[airlineId]!;
  // Extra pay on top of the collective agreement (Phase 8.2: never below it).
  if (!Number.isFinite(pay) || pay < 1 || pay > 1.3) return 'crewInvalid';
  if (!stationsOf(airline).includes(station)) return 'baseUnknown';
  airline.crew ??= { stations: {}, auto: true, hired: {} };
  stationCrew(airline.crew, station).pay = Math.round(pay * 100) / 100;
  return null;
}

/** People still to hire or train for today's timetable and the aircraft about to arrive (for the head of HR). */
export function crewShortfall(state: GameState, world: EngineWorld, airlineId: string): { pilots: number; cabin: number } {
  const airline = state.airlines[airlineId];
  let pilots = 0;
  let cabin = 0;
  if (!airline?.crew) return { pilots, cabin };
  for (const [station, need] of crewNeeds(state, airlineId, world, true, true, undefined, false)) {
    const s = airline.crew.stations[station] ?? emptyStation();
    const coming = (role: CrewRole, family: string | null) => s.pipeline.filter((b) => b.role === role && b.family === family).reduce((n, b) => n + b.count, 0);
    cabin += Math.max(0, planned(need.cabin) - s.cabin - coming('cabin', null));
    for (const [family, p] of need.pilots) {
      const have = s.pilots[family] ?? { captains: 0, firstOfficers: 0 };
      pilots += Math.max(0, planned(p.captains) - have.captains - coming('captain', family));
      pilots += Math.max(0, planned(p.firstOfficers) - have.firstOfficers - coming('firstOfficer', family));
    }
  }
  return { pilots, cabin };
}

/**
 * Crew still missing for the timetable (flights and aircraft arriving soon) after counting the people who are there and
 * those ready within `within` minutes, per station: pilots per family (captains, first officers) and cabin crew.
 */
export function crewGaps(state: GameState, world: EngineWorld, airlineId: string, within: number, arriving = false): Map<string, { pilots: Map<string, { captains: number; firstOfficers: number; share?: number }>; cabin: number }> {
  const airline = state.airlines[airlineId];
  const out = new Map<string, { pilots: Map<string, { captains: number; firstOfficers: number; share?: number }>; cabin: number }>();
  // Airlines without crew records (old games' AI-like airlines) aren't limited by crews.
  if (!airline?.crew) return out;
  // With `arriving`: also aircraft arriving within `within` (and in service with a plan of routes waiting for crews), at a
  // typical week, so contract crews are there on the first day instead of two weeks later (2026-12-20).
  for (const [station, need] of crewNeeds(state, airlineId, world, true, arriving ? { until: state.time + within } : false, state.time + within, false)) {
    const s = airline.crew?.stations[station] ?? emptyStation();
    const soon = (role: CrewRole, family: string | null) => s.pipeline.filter((b) => b.role === role && b.family === family && b.readyAt <= state.time + within).reduce((n, b) => n + b.count, 0);
    const gap = { pilots: new Map<string, { captains: number; firstOfficers: number; share?: number }>(), cabin: Math.max(0, Math.ceil(need.cabin) - s.cabin - soon('cabin', null)) };
    for (const [family, p] of need.pilots) {
      const have = s.pilots[family] ?? { captains: 0, firstOfficers: 0 };
      const capt = Math.max(0, p.captains - have.captains - soon('captain', family));
      // Spare captains can fly as first officers.
      const spareCapt = Math.max(0, have.captains + soon('captain', family) - p.captains);
      const fo = Math.max(0, p.firstOfficers - have.firstOfficers - soon('firstOfficer', family) - spareCapt);
      if (capt || fo) gap.pilots.set(family, { captains: capt, firstOfficers: fo, share: (capt + fo) / Math.max(1, p.captains + p.firstOfficers) });
    }
    if (gap.cabin || gap.pilots.size) out.set(station, gap);
  }
  return out;
}

/** People missing for the timetable after `within` minutes (all stations and families together). */
export function crewShortWithin(state: GameState, world: EngineWorld, airlineId: string, within: number): number {
  let n = 0;
  for (const g of crewGaps(state, world, airlineId, within).values()) {
    n += g.cabin;
    for (const p of g.pilots.values()) n += p.captains + p.firstOfficers;
  }
  return n;
}

// ─── Automatic planning (the HR department) ─────────────────────────────────────

/**
 * Plans crews for today's timetable and the aircraft about to arrive: retrains pilots of families with too many,
 * upgrades first officers where captains are missing, and hires the rest as far as the market allows.
 */
export function planCrew(state: GameState, world: EngineWorld, airlineId: string): void {
  const airline = state.airlines[airlineId];
  if (!airline?.crew) return;
  // Hiring freeze under a crisis plan, as long as the smaller timetable has its crews.
  if (crisisFreeze(airline) && crewShortWithin(state, world, airlineId, PLAN_AHEAD_DAYS * MINUTES_PER_DAY) <= 0) return;
  // First the timetable (with upgrades and retraining of the crews there are).
  for (const [station, need] of crewNeeds(state, airlineId, world, true, false)) {
    const s = stationCrew(airline.crew, station);
    const coming = (role: CrewRole, family: string | null) => s.pipeline.filter((b) => b.role === role && b.family === family).reduce((n, b) => n + b.count, 0);
    // Contract crews from an agency are a stopgap: HR plans its own crews as if they weren't there (2026-12-20).
    const ownOf = (family: string) => {
      const h = s.pilots[family] ?? { captains: 0, firstOfficers: 0 };
      const c = s.contract?.pilots[family];
      return { captains: h.captains - (c?.captains ?? 0), firstOfficers: h.firstOfficers - (c?.firstOfficers ?? 0) };
    };
    // Cabin crew.
    const cabinShort = planned(need.cabin) - (s.cabin - (s.contract?.cabin ?? 0)) - coming('cabin', null);
    if (cabinShort > 0) {
      const q = hiringQuota(state, world, airline, station).cabin;
      if (q > 0) hireCrew(state, world, airlineId, station, 'cabin', null, Math.min(cabinShort, q));
    }
    // The family shortest of crews first (hiring is limited each month).
    const shortness = ([family, p]: [string, PilotNeed]) => {
      const h = s.pilots[family];
      return ((h?.captains ?? 0) + (h?.firstOfficers ?? 0)) / Math.max(1, p.captains + p.firstOfficers);
    };
    for (const [family, p] of [...need.pilots].sort((x, y) => shortness(x) - shortness(y))) {
      const have = (s.pilots[family] ??= { captains: 0, firstOfficers: 0 });
      const own = ownOf(family);
      let captShort = planned(p.captains) - own.captains - coming('captain', family);
      let foShort = planned(p.firstOfficers) - own.firstOfficers - coming('firstOfficer', family);
      // Pilots of families the station no longer needs as many of: retrain them.
      for (const [other, op] of Object.entries(s.pilots)) {
        if (other === family) continue;
        const otherNeed = need.pilots.get(other) ?? { captains: 0, firstOfficers: 0 };
        const spareCapt = Math.max(0, op.captains - planned(otherNeed.captains));
        const spareFo = Math.max(0, op.firstOfficers - planned(otherNeed.firstOfficers));
        const c = Math.min(spareCapt, Math.max(0, captShort));
        if (c > 0 && !trainCrew(state, airlineId, station, 'rating', family, c, { family: other, role: 'captain' })) captShort -= c;
        const f = Math.min(spareFo, Math.max(0, foShort));
        if (f > 0 && !trainCrew(state, airlineId, station, 'rating', family, f, { family: other, role: 'firstOfficer' })) foShort -= f;
      }
      // Captains from the market are scarce: upgrade first officers and hire first officers instead.
      if (captShort > 0) {
        const q = hiringQuota(state, world, airline, station);
        const direct = Math.min(captShort, q.captains, q.pilots);
        if (direct > 0 && !hireCrew(state, world, airlineId, station, 'captain', family, direct)) captShort -= direct;
        // Only first officers the timetable can spare go on the six-week upgrade course (the rest keep flying).
        const up = Math.min(captShort, Math.max(0, have.firstOfficers - p.firstOfficers), own.firstOfficers);
        if (up > 0 && !trainCrew(state, airlineId, station, 'upgrade', family, up)) {
          captShort -= up;
          foShort += up;
        }
      }
      if (foShort > 0) {
        const q = hiringQuota(state, world, airline, station).pilots;
        const n = Math.min(foShort, q);
        if (n > 0) hireCrew(state, world, airlineId, station, 'firstOfficer', family, n);
      }
    }
  }
  // Gaps in the timetable that own hires don't close within five weeks (three until 2026-12-24: agencies supply only so
  // many a month, so aircraft waited two more weeks on arrival): contract crews from an agency (Phase 8.1
  // follow-up), so flights aren't cancelled while own staff are being hired and trained.
  bookAgency(state, crewGaps(state, world, airlineId, 35 * MINUTES_PER_DAY, true), airlineId);
  // Then aircraft without flights yet and those arriving soon: hired from the market only, so the crews flying today
  // aren't taken off the line for them.
  // Aircraft in service without flights or planned routes aren't crewed ahead (2026-12-20: HR hired for every idle
  // aircraft at a typical week, so Austrian's pilots grew from 575 to 1,072 while its routes were being closed).
  for (const [station, need] of crewNeeds(state, airlineId, world, true, { until: state.time + PLAN_AHEAD_DAYS * MINUTES_PER_DAY })) {
    const s = stationCrew(airline.crew, station);
    const coming = (role: CrewRole, family: string | null) => s.pipeline.filter((b) => b.role === role && b.family === family).reduce((n, b) => n + b.count, 0);
    const cabinShort = planned(need.cabin) - (s.cabin - (s.contract?.cabin ?? 0)) - coming('cabin', null);
    if (cabinShort > 0) {
      const q = hiringQuota(state, world, airline, station).cabin;
      if (q > 0) hireCrew(state, world, airlineId, station, 'cabin', null, Math.min(cabinShort, q));
    }
    for (const [family, p] of need.pilots) {
      const h = s.pilots[family] ?? { captains: 0, firstOfficers: 0 };
      const c = s.contract?.pilots[family];
      const have = { captains: h.captains - (c?.captains ?? 0), firstOfficers: h.firstOfficers - (c?.firstOfficers ?? 0) };
      const captShort = planned(p.captains) - have.captains - coming('captain', family);
      const foShort = planned(p.firstOfficers) - have.firstOfficers - coming('firstOfficer', family);
      const q = hiringQuota(state, world, airline, station);
      const capt = Math.min(Math.max(0, captShort), q.captains, q.pilots);
      if (capt > 0) hireCrew(state, world, airlineId, station, 'captain', family, capt);
      // Captains the market doesn't have come as first officers (upgraded later, once they fly).
      const fo = Math.min(Math.max(0, foShort) + Math.max(0, captShort - capt), hiringQuota(state, world, airline, station).pilots);
      if (fo > 0) hireCrew(state, world, airlineId, station, 'firstOfficer', family, fo);
    }
  }
}

// ─── Daily step ──────────────────────────────────────────────────────────────────

/** 00:00 UTC: trained and hired crews start, people leave (1st of the month), planning (Mondays), yesterday's
 * cancellations for want of crew are paid for. */
export function crewDailyStep(state: GameState, world: EngineWorld): void {
  const date = toDate(state.time);
  for (const airline of Object.values(state.airlines)) {
    if (airline.controller !== 'human' || !airline.crew) continue;
    for (const [station, s] of Object.entries(airline.crew.stations)) {
      const ready = s.pipeline.filter((b) => b.readyAt <= state.time);
      if (!ready.length) continue;
      s.pipeline = s.pipeline.filter((b) => b.readyAt > state.time);
      for (const b of ready) {
        const c = b.source === 'agency' ? (s.contract ??= { pilots: {}, cabin: 0 }) : undefined;
        if (b.role === 'cabin') {
          s.cabin += b.count;
          if (c) c.cabin += b.count;
        } else {
          const p = (s.pilots[b.family!] ??= { captains: 0, firstOfficers: 0 });
          const cp = c ? (c.pilots[b.family!] ??= { captains: 0, firstOfficers: 0 }) : undefined;
          if (b.role === 'captain') {
            p.captains += b.count;
            if (cp) cp.captains += b.count;
          } else {
            p.firstOfficers += b.count;
            if (cp) cp.firstOfficers += b.count;
          }
        }
      }
      postMessage(state, { airlineId: airline.id, kind: 'crewReady', level: 'info', params: { airport: world.airportById.get(station)?.iata ?? station, count: ready.reduce((n, b) => n + b.count, 0) } });
    }
    if (date.getUTCDate() === 1) attrition(state, world, airline);
    // Mondays: contract crews no longer needed go back to the agency; HR plans.
    if (date.getUTCDay() === 1) endContracts(state, world, airline.id);
    if (date.getUTCDay() === 1 && airline.crew.auto) planCrew(state, world, airline.id);
    bookCrewCancellations(state, world, airline);
  }
}

/** People leave: more when pay is below the market and when other airlines are hiring (shortage). */
function attrition(state: GameState, world: EngineWorld, airline: Airline): void {
  const market = pilotMarket(toDate(state.time).getUTCFullYear());
  let left = 0;
  for (const [station, s] of Object.entries(airline.crew!.stations)) {
    // Low pay, a tight market elsewhere and an angry mood (Phase 8.2) make more people leave.
    const rateOf = (group: 'pilots' | 'cabin') =>
      MONTHLY_ATTRITION * Math.max(0.2, 2 - groupPay(world, airline, station, group)) ** 3 * Math.min(3, 1 / market) * (1 + Math.max(0, -groupMood(world, airline, station, group)) * 0.5);
    let rate = rateOf('cabin');
    const leave = (n: number) => {
      const exact = n * rate;
      const k = Math.floor(exact) + (random(state) < exact - Math.floor(exact) ? 1 : 0);
      left += k;
      return n - k;
    };
    s.cabin = leave(s.cabin);
    rate = rateOf('pilots');
    // Former cadets whose course the airline paid stay for some years (2026-12-31).
    let bonded = bondedAt(airline, station, state.time);
    for (const p of Object.values(s.pilots)) {
      p.captains = leave(p.captains);
      const tied = Math.min(bonded, p.firstOfficers);
      bonded -= tied;
      p.firstOfficers = tied + leave(p.firstOfficers - tied);
    }
  }
  if (left) postMessage(state, { airlineId: airline.id, kind: 'crewLeft', level: 'caution', params: { count: left } });
}

/** Yesterday's flights cancelled for want of crew: care and EU 261 compensation (not extraordinary). */
function bookCrewCancellations(state: GameState, world: EngineWorld, airline: Airline): void {
  const day = state.time - MINUTES_PER_DAY;
  const last = state.finance[airline.id]?.history.at(-1);
  let flights = 0;
  let eur = 0;
  let pax = 0;
  const hub = world.airportById.get(airline.hubId);
  const euCarrier = EU261_COUNTRIES.has(hub?.country ?? '');
  for (const pair of datedPairs(state)) {
    if (pair.airlineId !== airline.id) continue;
    const route = state.routes[pair.routeId];
    const aircraft = state.aircraft[pair.aircraftId];
    if (!route || !aircraft || aircraft.status !== 'active') continue;
    if (pairDepartureUtc(world, route, pair, day) === null || !crewCancelsPair(state, world, route, pair, day)) continue;
    const stats = last?.routes[route.id];
    const lf = stats && stats.seats > 0 ? stats.pax / stats.seats : 0.8;
    const people = 2 * Math.round(aircraft.seats * Math.min(1, lf));
    const covered = euCarrier || EU261_COUNTRIES.has(world.airportById.get(route.originId)?.country ?? '');
    const comp = covered && toDate(day).toISOString().slice(0, 10) >= EU261_FROM_DAY ? CLAIM_SHARE * eu261Eur(route.distanceKm) : 0;
    eur += people * (careEur(4) + comp);
    pax += people;
    flights += 2;
  }
  if (!flights) return;
  const cost = -book(state, airline.id, 'compensation', money(-Math.round(eur * priceLevelAt(state.time)), 'EUR')).amount;
  bookPnl(state, airline.id, 'disruption', cost);
  // Stranded passengers rate the airline badly (as after a technical failure).
  const rep = state.reputation[airline.id];
  if (rep && pax > 0) addExperience(rep, { Y: { pax, product: 0, age: 0, value: 0, crowd: 0, disruption: -40 * pax } });
  postMessage(state, { airlineId: airline.id, kind: 'crewCancellations', level: 'warning', params: { count: flights } });
}

/** People employed and in training (for the screens). */
export function crewTotals(airline: Airline): { pilots: number; cabin: number; training: number } {
  let pilots = 0;
  let cabin = 0;
  let training = 0;
  for (const s of Object.values(airline.crew?.stations ?? {})) {
    cabin += s.cabin;
    for (const p of Object.values(s.pilots)) pilots += p.captains + p.firstOfficers;
    training += s.pipeline.reduce((n, b: CrewBatch) => n + b.count, 0);
  }
  return { pilots, cabin, training };
}

/**
 * Pilots of a type's family a station still needs for one more aircraft (2026-12-09): pilots there now minus those its
 * flying aircraft of the family need (≈ 10 per narrow-body, 16 per wide-body); `have` = 0 means a new family there.
 */
export function pilotsForOneMore(state: GameState, airline: Airline, typeId: string, station: string, replacesTypeId?: string): { family: string; have: number; needed: number } {
  const family = ratingFamily(typeId);
  const per = getAircraftType(typeId).category === 'widebody' ? 16 : 10;
  const have = Object.entries(airline.crew?.stations[station]?.pilots ?? {}).filter(([f]) => f === family).reduce((n, [, x]) => n + x.captains + x.firstOfficers, 0);
  if (replacesTypeId && ratingFamily(replacesTypeId) === family) return { family, have, needed: 0 };
  const flying = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && ratingFamily(a.typeId) === family && stationOf(airline, a) === station && pairsOfAircraftHere(state, a.id)).length;
  return { family, have, needed: Math.max(0, per - Math.max(0, have - flying * per)) };
}
const pairsOfAircraftHere = (state: GameState, aircraftId: string) => Object.values(state.flights).some((p) => p.aircraftId === aircraftId);
