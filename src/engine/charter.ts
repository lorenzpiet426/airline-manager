// Charter flying (Phase 11.4, 2026-12-08). Tour operators put their flying out to tender before each IATA season:
// a whole aircraft once or twice a week to a holiday airport for the season ("series"), or a block of seats on one of
// the airline's own scheduled flights. Groups ask for single trips at short notice (ad-hoc), and airlines short of
// aircraft rent one with crew, maintenance and insurance (ACMI). The player bids; rival airlines bid around the
// client's reference price (what the flying costs a typical airline plus a margin), and the client's trust in each
// bidder counts. Won contracts fly on the airline's aircraft; a flight the airline can't operate is flown by another
// airline at a short-notice price the airline pays, and the client's trust falls.
//
// Series and ad-hoc flights become a charter route (Route.charter) while the contract runs, so crews, maintenance,
// delays, slots, the map and the accounts treat them like other flights; they sell no tickets and carry no connecting
// passengers. Before and after, the contract's times keep the aircraft busy in the timetable checks.
import { sanctioned } from '../data/factory';
import { kitsOn } from './upgrades';
import { noiseProblem } from './noise';
import { ACMI_PROVIDERS, ACMI_PROVIDERS_SINCE, CHARTER, HOLIDAY_AIRPORTS, LAPLAND_AIRPORTS, referenceType, SKI_AIRPORTS, TOUR_OPERATORS, type AdhocClient, type CharterSeason } from '../data/charter';
import { WINTER_ACMI_COUNTRIES, WINTER_ACMI_PER_MONTH } from '../data/winter';
import { getAircraftType, type AircraftType } from '../data/aircraft';
import type { Airport } from '../data/types';
import { stationOf, stationsOf } from './bases';
import { minTurn } from './businessModel';
import { DEFAULT_CLASS_FARES, economyCabin } from './cabins';
import { nextId, postMessage } from './core';
import { crewCostPerBlockHourUsd } from './crews';
import { checkRoute, marketFareUsd, roundTripHours, routeWeek, totalCosts, WEEKLY_AVAILABLE_HOURS, type PlannedFlight } from './economics';
import { bookPnl } from './fleet';
import { distanceKm } from './geo';
import { certified } from './group';
import { typicalRentUsd } from './market';
import { closureCancelsPair } from './closures';
import { dutyProblem } from './duty';
import { aircraftHours, busyIntervals, curfewProblem, grounded, pairBlocks, pairsOfAircraft, pairsOfRoute, plannedFlights } from './schedule';
import { fliesWithin, iataSeasonAt, outOfSeason } from './seasons';
import { nextSeasonStart } from './slots';
import type { Airline, CharterContract, CharterKind, CharterState, CharterTender, GameState, PnlLines, Route } from './state';
import { addMonths, MINUTES_PER_DAY, MINUTES_PER_WEEK, simTime, startOfDay, startOfMonth, toDate, utcOffsetMin, weekdayOf, yearOf, type SimTime } from './time';
import { dayBit, dayCount, hasDay, seedOf } from './timetable';
import { conditionsOf } from './worldEvents';
import { autoCargoBids, cargoClientName, cargoRivalName, cargoTenders, checkCargoBid, settleCargoBlock, settleCmi } from './cargoContracts';
import { isFreighter } from '../data/aircraft';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
const MAX_RESULTS = 40;

/** An aircraft with crew for another company: passenger ACMI or a freighter for an integrator (Phase 11.5c). */
export const isAcmi = (kind: CharterKind) => kind === 'acmi' || kind === 'cargoAcmi';
/** Paid per guaranteed block hour (ACMI, cargo ACMI, CMI). */
export const perHour = (kind: CharterKind) => isAcmi(kind) || kind === 'cmi';
/** Cargo contracts (shown on the Cargo screen; revenue in the freight line). */
export const isCargoKind = (kind: CharterKind) => kind === 'cargoBlock' || kind === 'cargoAcmi' || kind === 'cmi';
/** Airports in mountain countries don't buy ski charters (their skiers drive). */
const SKI_HOME = new Set(['AT', 'CH', 'FR', 'IT', 'SI', 'LI', 'AD', 'DE']);
const CRUISE_PORTS = ['LEPA', 'LEBL', 'LIRF', 'LIPZ', 'LGAV', 'LMML', 'LDDU', 'LFML', 'GCLP', 'GCTS'];
const LOURDES = 'LFBT';
const CATHOLIC = new Set(['FR', 'IT', 'ES', 'PT', 'IE', 'PL', 'AT', 'BE', 'DE', 'SK', 'HR', 'MT']);

export type CharterError =
  | 'noTypeRating' | 'notFreighter'
  | 'tenderUnknown' | 'tenderClosed' | 'priceInvalid' | 'aircraftUnknown' | 'aircraftElsewhere' | 'aircraftTooSmall' | 'aircraftWrongSize'
  | 'aircraftNotReady' | 'timeInvalid' | 'outsideWindow' | 'aircraftBusy' | 'aircraftHasFlights' | 'routeNotFlown' | 'contractUnknown'
  | 'noCertificate' | 'range' | 'runwayOrigin' | 'runwayDestination' | 'etops' | 'curfewHub' | 'curfewDestination' | 'noiseBanned' | 'noiseNight' | 'blockTooBig' | 'dutyTooLong';

// ─── Small helpers ───────────────────────────────────────────────────────────────

/** A stable number in [0, 1) from the game's seed and a text. */
export const h01 = (state: GameState, text: string) => (seedOf(`${state.seed}|${text}`) % 100_003) / 100_003;
export const between = (state: GameState, text: string, [lo, hi]: readonly [number, number]) => lo + h01(state, text) * (hi - lo);
export const pick = <T>(state: GameState, text: string, list: readonly T[]): T => list[Math.floor(h01(state, text) * list.length)]!;
export function pickWeighted<T>(state: GameState, text: string, list: readonly { item: T; w: number }[]): T | null {
  const total = list.reduce((s, x) => s + x.w, 0);
  if (total <= 0) return null;
  let r = h01(state, text) * total;
  for (const x of list) if ((r -= x.w) < 0) return x.item;
  return list[list.length - 1]!.item;
}

export function ensureCharter(state: GameState): CharterState {
  return (state.charter ??= { tenders: {}, contracts: {}, trust: {}, made: {}, results: [] });
}

export const trustOf = (state: GameState, airlineId: string, client: string): number => state.charter?.trust[airlineId]?.[client] ?? CHARTER.trustStart;
export function addTrust(state: GameState, airlineId: string, client: string, delta: number): void {
  const t = (ensureCharter(state).trust[airlineId] ??= {});
  t[client] = Math.max(0, Math.min(1, (t[client] ?? CHARTER.trustStart) + delta));
}

/** The season starting at `start` (an IATA season start) and its end. */
export function seasonAt(start: SimTime): { season: CharterSeason; start: SimTime; end: SimTime } {
  return { season: toDate(start).getUTCMonth() === 2 ? 'summer' : 'winter', start, end: nextSeasonStart(start) };
}

/** The first day on or after `time` that is one of `days` (00:00 UTC). */
export function firstDay(time: SimTime, days: number): SimTime {
  let t = startOfDay(time);
  for (let i = 0; i < 7 && !hasDay(days, weekdayOf(t)); i++) t += DAY;
  return t;
}
/** The day after the last day before `end` that is one of `days`. */
export function untilDay(end: SimTime, days: number): SimTime {
  let t = startOfDay(end) - DAY;
  for (let i = 0; i < 7 && !hasDay(days, weekdayOf(t)); i++) t -= DAY;
  return t + DAY;
}
/** Operating days (outbound departures) of a weekly pattern in [from, until). */
export function operatingDays(from: SimTime, until: SimTime, days: number): number {
  let n = 0;
  for (let t = startOfDay(from); t < until; t += DAY) if (hasDay(days, weekdayOf(t))) n++;
  return n;
}

const pseudoRoute = (airlineId: string, a: Airport, b: Airport, id = 'charter'): Route =>
  ({ id, airlineId, originId: a.id, destinationId: b.id, distanceKm: distanceKm(a, b), aircraftId: '', frequency: 0, fareFactor: 1, classFares: { ...DEFAULT_CLASS_FARES }, flightNumber: 0, openedAt: 0 }) as Route;

/** US dollars in an airline's book currency (rounded). */
export const inBook = (state: GameState, airlineId: string, usd: number) => Math.round((usd * (state.fx[state.airlines[airlineId]?.currency ?? 'USD'] ?? 1)) / (state.fx.USD ?? 1));

const playerAirlines = (state: GameState) => Object.values(state.airlines).filter((a) => a.controller === 'human');

// ─── Reference prices ───────────────────────────────────────────────────────────

/** Aircraft ownership and insurance per block hour (USD) for a type of about ten years. */
export function aircraftPerBh(type: AircraftType, year: number) {
  const rent = typicalRentUsd(type, 10, year);
  const hours = CHARTER.yearlyHours[type.category] ?? 3000;
  return { aircraft: (rent * 12) / hours, insurance: (rent * CHARTER.insuranceShareOfRent * 12) / hours };
}

/** One round trip's flying costs (fuel, maintenance, fees, handling, catering) and block hours for an aircraft. */
export function tripCosts(state: GameState, world: EngineWorld, type: AircraftType, seats: number, cabin: PlannedFlight['cabin'] | undefined, a: Airport, b: Airport, time: SimTime, loadFactor: number = CHARTER.loadFactor, ageYears = 10) {
  const c = cabin ?? economyCabin(type, seats);
  const common = { type, seats, cabin: c, ageYears };
  const out = 9 * 60;
  const flights: PlannedFlight[] = [
    { dir: 0, days: dayBit(0), dep: out, ...common },
    { dir: 1, days: dayBit(0), dep: (out + 6 * 60) % 1440, ...common },
  ];
  const plan = { type, seats, cabin: c, frequency: 1, fareFactor: 1, classFares: { ...DEFAULT_CLASS_FARES }, ageYears, rampUp: 1, flights };
  const week = routeWeek(world, a, b, plan, toDate(time), { conditions: conditionsOf(state, world, time), checksSeparate: false, charter: { loadFactor, perFlightUsd: 0 } });
  return { costs: week.costs, direct: totalCosts(week.costs), blockHours: week.blockHours };
}

/** What a series or ad-hoc round trip with about `seats` seats costs a typical airline, plus overheads and a margin (USD). */
export function seriesRefUsd(state: GameState, world: EngineWorld, airline: Airline, a: Airport, b: Airport, seats: number, time: SimTime): number {
  const type = getAircraftType(referenceType(seats));
  const levels = conditionsOf(state, world, time).levels;
  const trip = tripCosts(state, world, type, seats, undefined, a, b, time);
  const crew = crewCostPerBlockHourUsd(world, airline, type, seats, undefined, a.id, undefined, false) * levels.costs;
  const { aircraft, insurance } = aircraftPerBh(type, yearOf(time));
  return (trip.direct + trip.blockHours * (crew + aircraft + insurance)) * (1 + CHARTER.overhead) * (1 + CHARTER.margin);
}

/** ACMI rate per block hour a typical provider asks for an aircraft of this size (USD). */
export function acmiRefUsd(state: GameState, world: EngineWorld, airline: Airline, wide: boolean, base: Airport, time: SimTime): number {
  const type = getAircraftType(wide ? 'A332' : 'B738');
  const levels = conditionsOf(state, world, time).levels;
  const crew = crewCostPerBlockHourUsd(world, airline, type, type.seats.typical, undefined, airline.hubId, undefined, false) * levels.costs;
  const maint = type.maintUsdPerBlockHour * 1.1 * levels.prices;
  const { aircraft, insurance } = aircraftPerBh(type, yearOf(time));
  void base;
  return (crew + maint + aircraft + insurance + CHARTER.acmiCrewTravelUsdPerBh * levels.costs) * CHARTER.acmiMarkup;
}

/** A tour operator's price per block seat and round trip on a scheduled route (USD). */
export function blockRefUsd(state: GameState, world: EngineWorld, a: Airport, b: Airport, time: SimTime): number {
  const cond = conditionsOf(state, world, time);
  return 2 * marketFareUsd(world, a, b, toDate(time), cond.fuelSpot / cond.levels.prices) * cond.levels.fares * CHARTER.blockFare;
}

// ─── Clients ────────────────────────────────────────────────────────────────────

/** Tour operators selling holidays from a country in a year. */
export const operatorsIn = (country: string, year: number) =>
  TOUR_OPERATORS.filter((o) => o.countries.includes(country) && o.since <= year && (o.until === undefined || year <= o.until));

/** A client's display name (tour operator, airline, or a kind of group for the screens to translate). */
export function clientName(world: EngineWorld, client: string): { name?: string; group?: AdhocClient; country?: string } {
  const op = TOUR_OPERATORS.find((o) => o.id === client);
  if (op) return { name: op.name };
  const cargo = cargoClientName(client);
  if (cargo) return { name: cargo };
  if (client.startsWith('local:')) return { country: client.slice(6) };
  if (client.startsWith('group:')) return { group: client.slice(6) as AdhocClient };
  const real = world.realAirlines?.byId.get(client);
  return { name: real?.name ?? client };
}

/** Holiday destinations a station's tour operators sell in a season (in range of a typical charter aircraft). */
function holidayDestinations(world: EngineWorld, station: Airport, season: CharterSeason, december: boolean): { airport: Airport; w: number }[] {
  const out: { airport: Airport; w: number }[] = [];
  for (const id of HOLIDAY_AIRPORTS[season]) {
    const ap = world.airportById.get(id);
    if (!ap || ap.id === station.id) continue;
    const km = distanceKm(station, ap);
    if (km < 600 || km > 9500) continue;
    if (ap.country === station.country && km < 1500) continue;
    if (SKI_AIRPORTS.has(id) && (SKI_HOME.has(station.country) || season !== 'winter')) continue;
    if (LAPLAND_AIRPORTS.has(id) && (!december || station.country === 'FI')) continue;
    // Shorter trips sell more; long-haul sun in winter a few.
    const w = (1 / (1 + km / 2500)) * (1 + Math.min(2, world.tourismIntensity(ap.country)));
    out.push({ airport: ap, w });
  }
  return out;
}

// ─── Making tenders ─────────────────────────────────────────────────────────────

const WEEKDAY_WEIGHTS = [0.12, 0.07, 0.08, 0.08, 0.15, 0.3, 0.2]; // Mon … Sun
const DEP_WINDOWS: [number, number][] = [[300, 600], [540, 840], [780, 1080], [300, 1320]];

export function newTender(state: GameState, world: EngineWorld, t: Omit<CharterTender, 'id'>): CharterTender {
  const who = clientName(world, t.client).name;
  const tender = { ...t, id: nextId(state, 'CT'), ...(who ? { who } : {}) };
  ensureCharter(state).tenders[tender.id] = tender;
  return tender;
}

/** Series and seat-block tenders for the next season at a station, in three batches while the season is being sold. */
function seasonTenders(state: GameState, world: EngineWorld, airline: Airline, station: Airport): number {
  const ch = ensureCharter(state);
  const next = seasonAt(nextSeasonStart(state.time));
  const opens = next.start - CHARTER.publishFromDays * DAY;
  const closes = next.start - CHARTER.publishUntilDays * DAY;
  if (state.time < opens || state.time > closes) return 0;
  const batch = Math.min(2, Math.floor((state.time - opens) / ((closes - opens) / 3)));
  const key = `season|${airline.id}|${station.id}|${next.start}|${batch}`;
  if (ch.made[key]) return 0;
  ch.made[key] = state.time;
  const year = yearOf(next.start);
  const ops = operatorsIn(station.country, year);
  const size = Math.min(1, (station.marketPop ?? 0) / 6_000_000);
  const perSeason = CHARTER.seriesPerSeason.base + (CHARTER.seriesPerSeason.max - CHARTER.seriesPerSeason.base) * size;
  const count = Math.round(perSeason / 3 + h01(state, `${key}|n`) - 0.5);
  const december = next.season === 'winter';
  const dests = holidayDestinations(world, station, next.season, december);
  let made = 0;
  for (let i = 0; i < count; i++) {
    const k = `${key}|${i}`;
    const dest = pickWeighted(state, `${k}|dest`, dests.map((d) => ({ item: d.airport, w: d.w })));
    if (!dest) break;
    const op = ops.length ? pickWeighted(state, `${k}|op`, ops.map((o) => ({ item: o.id, w: o.size }))) : null;
    const client = op ?? `local:${station.country}`;
    const km = distanceKm(station, dest);
    const long = km > 4500;
    let days = dayBit(pickWeighted(state, `${k}|day`, WEEKDAY_WEIGHTS.map((w, d) => ({ item: d, w })))!);
    if (!long && h01(state, `${k}|two`) < 0.15) days |= dayBit((Math.log2(days) + 3 + Math.floor(h01(state, `${k}|d2`) * 2)) % 7);
    let start = next.start + (long ? 0 : Math.round(between(state, `${k}|s`, [0, 40]))) * DAY;
    let end = next.end - (long ? 0 : Math.round(between(state, `${k}|e`, [0, 35]))) * DAY;
    const y = toDate(next.start).getUTCFullYear();
    if (LAPLAND_AIRPORTS.has(dest.id)) {
      start = simTime(y, 12, 1);
      end = simTime(y, 12, 31);
    } else if (SKI_AIRPORTS.has(dest.id)) {
      start = Math.max(start, simTime(y, 12, 15));
      end = Math.min(end, simTime(y + 1, 4, 10));
    }
    const from = firstDay(start, days);
    const until = untilDay(end, days);
    if (until - from < 21 * DAY) continue;
    const seats = long ? pick(state, `${k}|seats`, [250, 280, 300]) : pick(state, `${k}|seats`, [150, 174, 186, 186, 210]);
    newTender(state, world, {
      kind: 'series', client, airlineId: airline.id, originId: station.id, destinationId: dest.id, days, from, until,
      depWindow: pick(state, `${k}|win`, DEP_WINDOWS), seats,
      refUsd: Math.round(seriesRefUsd(state, world, airline, station, dest, seats, next.start)),
      closesAt: startOfDay(state.time) + Math.round(between(state, `${k}|open`, CHARTER.openDays)) * DAY,
    });
    made++;
  }
  // Seat blocks on the airline's own scheduled routes to holiday airports (one in each batch at most).
  const holiday = new Set(HOLIDAY_AIRPORTS[next.season]);
  const routes = Object.values(state.routes).filter((r) => r.airlineId === airline.id && !r.charter && r.originId === station.id && holiday.has(r.destinationId) && pairsOfRoute(state, r.id).length);
  if (routes.length && h01(state, `${key}|block`) < 0.7) {
    const route = pick(state, `${key}|broute`, routes);
    const dest = world.airportById.get(route.destinationId)!;
    const flownDays = pairsOfRoute(state, route.id).reduce((d, p) => d | p.days, 0);
    const choices = [0, 1, 2, 3, 4, 5, 6].filter((d) => hasDay(flownDays, d));
    const days = dayBit(pick(state, `${key}|bday`, choices));
    const aircraft = state.aircraft[route.aircraftId];
    const economy = aircraft?.cabin.find((s) => s.cls === 'Y')?.seats ?? aircraft?.seats ?? 150;
    const seats = Math.max(10, Math.round((economy * between(state, `${key}|bshare`, CHARTER.blockShare)) / 2) * 2);
    const op = ops.length ? pickWeighted(state, `${key}|bop`, ops.map((o) => ({ item: o.id, w: o.size }))) : null;
    newTender(state, world, {
      kind: 'block', client: op ?? `local:${station.country}`, airlineId: airline.id, originId: station.id, destinationId: dest.id, routeId: route.id,
      days, from: firstDay(next.start, days), until: untilDay(next.end, days), seats,
      refUsd: Math.round(blockRefUsd(state, world, station, dest, next.start)),
      closesAt: startOfDay(state.time) + Math.round(between(state, `${key}|bopen`, CHARTER.openDays)) * DAY,
    });
    made++;
  }
  return made;
}

/** Single trips for groups at a station: a few a month. */
function adhocTenders(state: GameState, world: EngineWorld, airline: Airline, station: Airport): number {
  const ch = ensureCharter(state);
  const key = `adhoc|${airline.id}|${station.id}|${startOfMonth(state.time)}`;
  if (ch.made[key]) return 0;
  ch.made[key] = state.time;
  const size = Math.min(1, (station.marketPop ?? 0) / 5_000_000);
  const mean = CHARTER.adhocPerMonth.base + (CHARTER.adhocPerMonth.max - CHARTER.adhocPerMonth.base) * size;
  const count = Math.floor(mean + h01(state, `${key}|n`));
  const month = toDate(state.time).getUTCMonth();
  let made = 0;
  for (let i = 0; i < count; i++) {
    const k = `${key}|${i}`;
    const kinds: { item: AdhocClient; w: number }[] = [
      { item: 'sports', w: month >= 5 && month <= 6 ? 0.2 : 1 },
      { item: 'incentive', w: 0.8 },
      { item: 'event', w: 0.6 },
      { item: 'cruise', w: month >= 3 && month <= 9 ? 0.7 : 0.2 },
      { item: 'pilgrims', w: CATHOLIC.has(station.country) && month >= 3 && month <= 9 ? 0.4 : 0 },
    ];
    const kind = pickWeighted(state, `${k}|kind`, kinds)!;
    let dest: Airport | undefined;
    if (kind === 'cruise') dest = world.airportById.get(pick(state, `${k}|port`, CRUISE_PORTS));
    else if (kind === 'pilgrims') dest = world.airportById.get(LOURDES);
    else if (kind === 'incentive') {
      const list = holidayDestinations(world, station, month >= 3 && month <= 9 ? 'summer' : 'winter', month === 11).filter((d) => distanceKm(station, d.airport) < 4500);
      dest = pickWeighted(state, `${k}|dest`, list.map((d) => ({ item: d.airport, w: d.w }))) ?? undefined;
    } else {
      // Big cities nearby (football away games, concerts, fairs).
      const cities = [...world.airportById.values()].filter((a) => a.size === 'large' && a.id !== station.id && a.marketPop > 2_000_000 && distanceKm(station, a) > 400 && distanceKm(station, a) < 3200);
      dest = pickWeighted(state, `${k}|city`, cities.map((a) => ({ item: a, w: a.marketPop })))  ?? undefined;
    }
    if (!dest || dest.id === station.id) continue;
    const day = startOfDay(state.time) + Math.round(between(state, `${k}|when`, [10, 45])) * DAY;
    const ground = kind === 'sports' ? between(state, `${k}|g`, [24, 34]) * 60 : kind === 'event' ? between(state, `${k}|g`, [5, 16]) * 60 : kind === 'incentive' ? between(state, `${k}|g`, [20, 34]) * 60 : 0;
    const seats = kind === 'sports' ? pick(state, `${k}|seats`, [70, 120, 150]) : pick(state, `${k}|seats`, [120, 150, 174, 186]);
    const premium = between(state, `${k}|p`, CHARTER.adhocPremium);
    newTender(state, world, {
      kind: 'adhoc', client: `group:${kind}`, airlineId: airline.id, originId: station.id, destinationId: dest.id, days: dayBit(weekdayOf(day)), from: day, until: day + DAY,
      depWindow: pick(state, `${k}|win`, DEP_WINDOWS.slice(0, 3)), groundMin: Math.round(ground / 5) * 5, seats,
      refUsd: Math.round(seriesRefUsd(state, world, airline, station, dest, seats, day) * premium),
      closesAt: startOfDay(state.time) + Math.round(between(state, `${k}|open`, CHARTER.adhocOpenDays)) * DAY,
    });
    made++;
  }
  return made;
}

/** Airlines in the player's part of the world asking for an aircraft with crew (mostly before the summer peak). */
function acmiTenders(state: GameState, world: EngineWorld, airline: Airline): number {
  const ch = ensureCharter(state);
  const key = `acmi|${airline.id}|${startOfMonth(state.time)}`;
  if (ch.made[key] || !world.realAirlines) return 0;
  ch.made[key] = state.time;
  const hub = world.airportById.get(airline.hubId);
  if (!hub) return 0;
  const continent = world.countries[hub.country]?.continent;
  const month = toDate(state.time).getUTCMonth();
  const season = month >= 1 && month <= 5 ? 1.8 : month >= 6 && month <= 8 ? 0.6 : 0.5;
  const count = Math.floor(CHARTER.acmiPerMonth * season + h01(state, `${key}|n`));
  const candidates = [...world.realAirlines.byId.values()].filter((r) => {
    const base = r.hubs[0] && world.airportById.get(r.hubs[0]);
    return base && r.model !== 'charter' && !r.modelled && sanctioned(base.country, toDate(state.time).getUTCFullYear()) === sanctioned(hub.country, toDate(state.time).getUTCFullYear()) && world.countries[base.country]?.continent === continent && r.fleet.reduce((n, f) => n + f.inService, 0) >= 15 && r.id !== airline.realId && !(airline.partners ?? []).includes(r.id);
  });
  let made = 0;
  for (let i = 0; i < count && candidates.length; i++) {
    const k = `${key}|${i}`;
    const lessee = pick(state, `${k}|who`, candidates);
    const base = world.airportById.get(lessee.hubs[0]!)!;
    const wide = h01(state, `${k}|wide`) < 0.2 && lessee.fleet.some((f) => { try { return getAircraftType(f.type).category === 'widebody'; } catch { return false; } });
    const from = startOfMonth(addMonths(state.time, 1 + Math.floor(h01(state, `${k}|start`) * 2)));
    const until = startOfMonth(addMonths(from, Math.round(between(state, `${k}|len`, [2, 6]))));
    const hours = Math.round(between(state, `${k}|h`, wide ? CHARTER.acmiHours.wide : CHARTER.acmiHours.narrow) / 10) * 10;
    newTender(state, world, {
      kind: 'acmi', client: lessee.id, airlineId: airline.id, originId: base.id, days: 0b1111111, from, until, seats: wide ? 250 : 150, hoursPerMonth: hours, wide,
      refUsd: Math.round(acmiRefUsd(state, world, airline, wide, base, from)),
      closesAt: startOfDay(state.time) + Math.round(between(state, `${k}|open`, CHARTER.acmiOpenDays)) * DAY,
    });
    made++;
  }
  return made;
}

/**
 * Winter wet-leases (2026-12-12): from August to October airlines in the other hemisphere or with a winter peak (South
 * America, Australia, southern Africa, Saudi Arabia's Umrah season, Canada's and Mexico's winter-sun flights) ask for
 * aircraft with crews for the whole northern winter, as European leisure airlines provide them.
 */
function winterAcmiTenders(state: GameState, world: EngineWorld, airline: Airline): number {
  const month = toDate(state.time).getUTCMonth();
  if (month < 7 || month > 9 || !world.realAirlines) return 0;
  const ch = ensureCharter(state);
  const key = `wacmi|${airline.id}|${startOfMonth(state.time)}`;
  if (ch.made[key]) return 0;
  ch.made[key] = state.time;
  const candidates = [...world.realAirlines.byId.values()].filter((r) => {
    const base = r.hubs[0] && world.airportById.get(r.hubs[0]);
    return base && WINTER_ACMI_COUNTRIES.has(base.country) && !r.modelled && r.model !== 'charter' && r.fleet.reduce((n, f) => n + f.inService, 0) >= 10 && !(airline.partners ?? []).includes(r.id);
  });
  if (!candidates.length) return 0;
  const winter = iataSeasonAt(iataSeasonAt(state.time).end);
  if (winter.kind !== 'winter') return 0;
  const count = Math.floor(WINTER_ACMI_PER_MONTH + h01(state, `${key}|n`));
  let made = 0;
  for (let i = 0; i < count; i++) {
    const k = `${key}|${i}`;
    const lessee = pick(state, `${k}|who`, candidates);
    const base = world.airportById.get(lessee.hubs[0]!)!;
    const wide = h01(state, `${k}|wide`) < 0.15 && lessee.fleet.some((f) => { try { return getAircraftType(f.type).category === 'widebody'; } catch { return false; } });
    // The whole winter, or its busy middle (December to February / March).
    const short = h01(state, `${k}|short`) < 0.35;
    const from = short ? startOfMonth(addMonths(winter.start, 1)) : winter.start;
    const until = short ? startOfMonth(addMonths(winter.end, -1)) : winter.end;
    const hours = Math.round(between(state, `${k}|h`, wide ? CHARTER.acmiHours.wide : CHARTER.acmiHours.narrow) / 10) * 10;
    newTender(state, world, {
      kind: 'acmi', client: lessee.id, airlineId: airline.id, originId: base.id, days: 0b1111111, from, until, seats: wide ? 250 : 150, hoursPerMonth: hours, wide,
      refUsd: Math.round(acmiRefUsd(state, world, airline, wide, base, from)),
      closesAt: startOfDay(state.time) + Math.round(between(state, `${k}|open`, CHARTER.acmiOpenDays)) * DAY,
    });
    made++;
  }
  return made;
}

// ─── Bids ───────────────────────────────────────────────────────────────────────

/** The times an aircraft is busy each week with contracts that aren't flying yet (live ones are in the timetable). */
export function contractBusy(state: GameState, world: EngineWorld, aircraftId: string, window?: [SimTime, SimTime], except?: string): [number, number][] {
  const out: [number, number][] = [];
  for (const c of Object.values(state.charter?.contracts ?? {})) {
    if (c.aircraftId !== aircraftId || c.id === except || c.status !== 'upcoming' || (c.kind !== 'series' && c.kind !== 'adhoc')) continue;
    if (window && (c.until <= window[0] || c.from >= window[1])) continue;
    const a = world.airportById.get(c.originId);
    const b = c.destinationId ? world.airportById.get(c.destinationId) : undefined;
    const aircraft = state.aircraft[aircraftId];
    if (!a || !b || !aircraft) continue;
    out.push(...busyIntervals(world, aircraft.typeId, pseudoRoute(c.airlineId, a, b), { dep: c.dep ?? 0, days: c.days, groundMin: c.groundMin ?? 60 }, minTurn(state, c.airlineId, getAircraftType(aircraft.typeId).category)));
  }
  return out;
}

/** Weekly block hours of contracts on an aircraft that aren't flying yet (for the timetable's hours limit). */
export function contractHours(state: GameState, aircraftId: string): number {
  let h = 0;
  const aircraft = state.aircraft[aircraftId];
  if (!aircraft || !state.charter) return 0;
  for (const c of Object.values(state.charter.contracts)) {
    if (c.aircraftId !== aircraftId || c.status !== 'upcoming' || (c.kind !== 'series' && c.kind !== 'adhoc') || !c.km) continue;
    h += roundTripHours(getAircraftType(aircraft.typeId), c.km) * dayCount(c.days);
  }
  return h;
}

/** An aircraft flying for another airline (ACMI), now or under a signed contract for later. */
export function acmiContractOf(state: GameState, aircraftId: string): CharterContract | undefined {
  return Object.values(state.charter?.contracts ?? {}).find((c) => isAcmi(c.kind) && c.aircraftId === aircraftId && (c.status === 'upcoming' || c.status === 'live'));
}

const overlaps = (a: [number, number], b: [number, number]) => [-MINUTES_PER_WEEK, 0, MINUTES_PER_WEEK].some((s) => a[0] < b[1] + s && b[0] + s < a[1]);

/** Can this bid be flown? (also checked again when the tender is decided) */
export function checkBid(state: GameState, world: EngineWorld, tender: CharterTender, bid: { airlineId: string; aircraftId?: string; dep?: number; priceUsd: number }): CharterError | null {
  if (!(bid.priceUsd > 0) || bid.priceUsd > 4 * tender.refUsd) return 'priceInvalid';
  const airline = state.airlines[bid.airlineId];
  if (!airline || airline.id !== tender.airlineId) return 'tenderUnknown';
  if (!certified(airline, tender.from)) return 'noCertificate';
  if (tender.kind === 'cargoBlock' || tender.kind === 'cmi') return checkCargoBid(state, world, tender);
  if (tender.kind === 'block') {
    const route = tender.routeId ? state.routes[tender.routeId] : undefined;
    if (!route || route.airlineId !== airline.id) return 'routeNotFlown';
    const flown = pairsOfRoute(state, route.id).reduce((d, p) => d | p.days, 0);
    if ((flown & tender.days) !== tender.days) return 'routeNotFlown';
    const economy = state.aircraft[route.aircraftId]?.cabin.find((s) => s.cls === 'Y')?.seats ?? 0;
    if (tender.seats > 0.5 * economy) return 'blockTooBig';
    return null;
  }
  const aircraft = bid.aircraftId ? state.aircraft[bid.aircraftId] : undefined;
  if (!aircraft || aircraft.airlineId !== airline.id) return 'aircraftUnknown';
  const type = getAircraftType(aircraft.typeId);
  if (aircraft.seats < tender.seats) return 'aircraftTooSmall';
  if (aircraft.status === 'delivering' && aircraft.deliveryAt > tender.from) return 'aircraftNotReady';
  // Other contracts on this aircraft in the same weeks.
  const window: [SimTime, SimTime] = [tender.from, tender.until];
  const acmi = Object.values(state.charter?.contracts ?? {}).find((c) => isAcmi(c.kind) && c.aircraftId === aircraft.id && (c.status === 'upcoming' || c.status === 'live') && c.from < window[1] && c.until > window[0]);
  if (acmi) return 'aircraftBusy';
  if (isAcmi(tender.kind)) {
    // Integrators lease freighters (Phase 11.5c); airlines lease passenger aircraft.
    if ((tender.kind === 'cargoAcmi') !== isFreighter(type)) return 'notFreighter';
    if (tender.wide !== (type.category === 'widebody') || type.category === 'turboprop' || type.category === 'regional') return 'aircraftWrongSize';
    // Flights only on routes resting during the contract are fine (a summer aircraft wet-leased out for the winter).
    if (pairsOfAircraft(state, aircraft.id).some((p) => { const r = state.routes[p.routeId]; return !!r && fliesWithin(r.season, window[0], window[1]); })) return 'aircraftHasFlights';
    if (aircraft.winter && aircraft.winter.from < window[1] && aircraft.winter.until > window[0]) return 'aircraftBusy';
    if (contractBusy(state, world, aircraft.id, window).length) return 'aircraftBusy';
    return null;
  }
  if (stationOf(airline, aircraft) !== tender.originId) return 'aircraftElsewhere';
  const a = world.airportById.get(tender.originId);
  const b = tender.destinationId ? world.airportById.get(tender.destinationId) : undefined;
  if (!a || !b) return 'tenderUnknown';
  const problem = checkRoute(world, type, a, b);
  if (problem) return problem;
  const dep = bid.dep;
  if (dep === undefined || !Number.isInteger(dep) || dep < 0 || dep >= 1440 || dep % 5 !== 0) return 'timeInvalid';
  if (tender.depWindow && (dep < tender.depWindow[0] || dep > tender.depWindow[1])) return 'outsideWindow';
  const route = pseudoRoute(airline.id, a, b);
  const turn = minTurn(state, airline.id, type.category);
  const spec = { dep, days: tender.days, groundMin: Math.max(turn, tender.groundMin ?? 0) };
  const curfew = curfewProblem(world, type.id, route, spec, tender.from);
  if (curfew) return curfew;
  if (dutyProblem(world, type.id, route, spec, tender.from)) return 'dutyTooLong';
  const noise = noiseProblem(world, aircraft, route, spec, tender.from);
  if (noise) return noise;
  const mine = busyIntervals(world, type.id, route, spec, turn);
  const others = [
    ...pairsOfAircraft(state, aircraft.id).flatMap((p) => {
      const r = state.routes[p.routeId];
      if (!r) return [];
      // A live charter route only blocks the weeks of its own contract.
      const c = r.charter ? state.charter?.contracts[r.charter] : undefined;
      if (c && (c.until <= window[0] || c.from >= window[1])) return [];
      return busyIntervals(world, aircraft.typeId, r, p, turn);
    }),
    ...contractBusy(state, world, aircraft.id, window),
  ];
  if (mine.some((x) => others.some((y) => overlaps(x, y)))) return 'aircraftBusy';
  const hours = aircraftHours(state, aircraft.id) + roundTripHours(type, route.distanceKm) * dayCount(tender.days);
  if (hours > WEEKLY_AVAILABLE_HOURS[type.category] + 1e-9) return 'aircraftBusy';
  return null;
}

export function placeBid(state: GameState, world: EngineWorld, tenderId: string, bid: { airlineId: string; aircraftId?: string; dep?: number; priceUsd: number }): CharterError | null {
  const tender = state.charter?.tenders[tenderId];
  if (!tender) return 'tenderUnknown';
  if (tender.closesAt <= state.time) return 'tenderClosed';
  const error = checkBid(state, world, tender, bid);
  if (error) return error;
  tender.bid = { airlineId: bid.airlineId, ...(bid.aircraftId ? { aircraftId: bid.aircraftId } : {}), ...(bid.dep !== undefined ? { dep: bid.dep } : {}), priceUsd: tender.kind === 'cargoBlock' ? Math.round(bid.priceUsd * 100) / 100 : Math.round(bid.priceUsd), at: state.time };
  return null;
}

export function withdrawBid(state: GameState, tenderId: string, airlineId: string): CharterError | null {
  const tender = state.charter?.tenders[tenderId];
  if (!tender || tender.bid?.airlineId !== airlineId) return 'tenderUnknown';
  delete tender.bid;
  tender.noAuto = true;
  return null;
}

// ─── Deciding tenders ───────────────────────────────────────────────────────────

/** Who else bid: real charter, leisure or low-cost airlines of the station's country, or ACMI providers. */
function rivalName(state: GameState, world: EngineWorld, tender: CharterTender): string {
  if (isCargoKind(tender.kind)) return cargoRivalName(state, world, tender);
  if (tender.kind === 'acmi') return yearOf(state.time) >= ACMI_PROVIDERS_SINCE ? pick(state, `${tender.id}|rivalname`, ACMI_PROVIDERS) : '';
  const origin = world.airportById.get(tender.originId);
  const list = [...(world.realAirlines?.byId.values() ?? [])].filter(
    (r) => (r.model === 'charter' || r.model === 'lowcost') && r.country === origin?.country && !r.modelled && r.fleet.length > 0,
  );
  return list.length ? pick(state, `${tender.id}|rivalname`, list).name : '';
}

/** The best rival offer, as the client sees it (its price after trust). */
export function bestRival(state: GameState, tender: CharterTender): { price: number; seen: number } {
  const n = 2 + Math.floor(h01(state, `${tender.id}|rivals`) * 3);
  let best = { price: Infinity, seen: Infinity };
  for (let i = 0; i < n; i++) {
    const price = tender.refUsd * between(state, `${tender.id}|rival${i}`, CHARTER.rivalBid);
    const trust = between(state, `${tender.id}|rtrust${i}`, [0.45, 0.8]);
    const seen = price * (1 - CHARTER.trustWeight * (trust - 0.5));
    if (seen < best.seen) best = { price, seen };
  }
  return best;
}

/** The price a bid needs to beat the rivals, as a range for the screens (the rivals' bids are not known exactly). */
export function winningRange(tender: CharterTender): [number, number] {
  return [tender.refUsd * CHARTER.rivalBid[0], tender.refUsd * 1.02];
}

const nextCharterNumber = (state: GameState, airlineId: string): number => {
  const used = new Set<number>();
  for (const r of Object.values(state.routes)) if (r.airlineId === airlineId) used.add(r.flightNumber);
  for (const p of Object.values(state.flights)) if (p.airlineId === airlineId) used.add(p.flightNumber);
  for (const c of Object.values(state.charter?.contracts ?? {})) if (c.airlineId === airlineId && c.flightNumber) used.add(c.flightNumber);
  let n = 7001;
  while (used.has(n)) n += 2;
  return n;
};

function decide(state: GameState, world: EngineWorld, tender: CharterTender): void {
  const ch = ensureCharter(state);
  delete ch.tenders[tender.id];
  const bid = tender.bid;
  if (!bid) return;
  const airline = state.airlines[bid.airlineId];
  if (!airline) return;
  const rival = bestRival(state, tender);
  const winner = rivalName(state, world, tender);
  // Messages give a block's whole value (its price is per kg); other kinds their price per flight, seat or hour.
  const unit = tender.kind === 'cargoBlock' ? contractValueUsd({ ...tender, priceUsd: 1 }) : 1;
  const result = { tenderId: tender.id, kind: tender.kind, client: tender.client, ...(tender.who ? { who: tender.who } : {}), airlineId: airline.id, originId: tender.originId, ...(tender.destinationId ? { destinationId: tender.destinationId } : {}), at: state.time, priceUsd: bid.priceUsd };
  let invalid = checkBid(state, world, tender, bid);
  // The aircraft got other work since the bid: the same flight a little earlier or later, or another aircraft that can
  // fly it (2026-12-24).
  if (invalid && bid.aircraftId) {
    const fleet = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && !a.plan).sort((x, y) => Number(y.id === bid.aircraftId) - Number(x.id === bid.aircraftId) || x.seats - y.seats);
    for (const shift of bid.dep === undefined ? [0] : [0, 60, -60, 120, -120, 180, -180]) {
      const dep = bid.dep === undefined ? {} : { dep: bid.dep + shift };
      const other = fleet.find((a) => !checkBid(state, world, tender, { ...bid, aircraftId: a.id, ...dep }));
      if (!other) continue;
      Object.assign(bid, { aircraftId: other.id, ...dep });
      invalid = null;
      break;
    }
  }
  const mine = bid.priceUsd * (1 - CHARTER.trustWeight * (trustOf(state, airline.id, tender.client) - 0.5));
  if (invalid || mine >= rival.seen) {
    ch.results.push({ ...result, won: false, winner, winnerPriceUsd: Math.round(rival.price) });
    if (invalid) postMessage(state, { airlineId: airline.id, kind: 'charterBidInvalid', level: 'info', params: { kind: tender.kind, origin: tender.originId, destination: tender.destinationId ?? tender.originId, error: invalid } });
    else postMessage(state, { airlineId: airline.id, kind: 'charterLost', level: 'info', params: { kind: tender.kind, client: tender.client, who: tender.who ?? '', origin: tender.originId, destination: tender.destinationId ?? tender.originId, winner, amount: inBook(state, airline.id, rival.price * unit), currency: airline.currency } });
  } else {
    ch.results.push({ ...result, won: true, winner: '', winnerPriceUsd: bid.priceUsd });
    const contract: CharterContract = {
      id: nextId(state, 'CC'), kind: tender.kind, client: tender.client, ...(tender.who ? { who: tender.who } : {}), airlineId: airline.id, originId: tender.originId,
      ...(tender.destinationId ? { destinationId: tender.destinationId } : {}),
      ...(tender.routeId ? { routeId: tender.routeId } : {}),
      ...(bid.aircraftId ? { aircraftId: bid.aircraftId } : {}),
      days: tender.days, from: tender.from, until: tender.until,
      ...(bid.dep !== undefined ? { dep: bid.dep } : {}),
      ...(tender.kind === 'series' || tender.kind === 'adhoc' ? { groundMin: Math.max(minTurn(state, airline.id, getAircraftType(state.aircraft[bid.aircraftId!]!.typeId).category), tender.groundMin ?? 0) } : {}),
      seats: tender.seats, ...(tender.hoursPerMonth ? { hoursPerMonth: tender.hoursPerMonth } : {}),
      ...(tender.tonnes ? { tonnes: tender.tonnes } : {}), ...(tender.perWeek ? { perWeek: tender.perWeek } : {}), ...(tender.typeId ? { typeId: tender.typeId } : {}),
      ...(tender.destinationId && world.airportById.get(tender.destinationId) && world.airportById.get(tender.originId) ? { km: Math.round(distanceKm(world.airportById.get(tender.originId)!, world.airportById.get(tender.destinationId)!)) } : {}),
      priceUsd: bid.priceUsd, status: 'upcoming', flown: 0, cancelled: 0, revenue: 0, penalties: 0,
    };
    if (tender.kind === 'series' || tender.kind === 'adhoc') contract.flightNumber = nextCharterNumber(state, airline.id);
    ch.contracts[contract.id] = contract;
    if (contract.kind === 'block') markBlocks(state, world, contract);
    postMessage(state, { airlineId: airline.id, kind: 'charterWon', level: 'normal', params: { kind: tender.kind, client: tender.client, who: tender.who ?? '', origin: tender.originId, destination: tender.destinationId ?? tender.originId, amount: inBook(state, airline.id, bid.priceUsd * unit), currency: airline.currency, from: tender.from } });
  }
  if (ch.results.length > MAX_RESULTS) ch.results.splice(0, ch.results.length - MAX_RESULTS);
}

// ─── Seat blocks ────────────────────────────────────────────────────────────────

/** The block contract covering a scheduled flight (its pair's outbound weekday on a day inside the contract). */
export function blockFor(state: GameState, world: EngineWorld, routeId: string, key: string, dep: SimTime): CharterContract | undefined {
  if (!state.charter) return undefined;
  const pairId = key.slice(0, key.lastIndexOf(':'));
  const pair = state.flights[pairId];
  const route = state.routes[routeId];
  const aircraft = pair && state.aircraft[pair.aircraftId];
  if (!pair || !route || !aircraft) return undefined;
  // The day of the round trip's outbound departure (a return flight belongs to its outbound flight's day).
  const outDep = key.endsWith(':1') ? dep - pairBlocks(world, aircraft.typeId, route).out - pair.groundMin : dep;
  const hub = world.airportById.get(route.originId);
  const day = startOfDay(outDep + (hub ? utcOffsetMin(hub.tz, outDep) : 0));
  for (const c of Object.values(state.charter.contracts)) {
    if (c.kind !== 'block' || c.routeId !== routeId || (c.status !== 'upcoming' && c.status !== 'live')) continue;
    if (day >= startOfDay(c.from) && day < c.until && hasDay(pair.days & c.days, weekdayOf(day))) return c;
  }
  return undefined;
}

/** Flights already on sale when a block is signed give up its seats now (sold seats beyond it are cut at departure). */
function markBlocks(state: GameState, world: EngineWorld, contract: CharterContract): void {
  for (const rec of Object.values(state.bookings ?? {})) {
    if (rec.routeId !== contract.routeId || rec.block) continue;
    if (blockFor(state, world, rec.routeId, rec.key, rec.dep)?.id !== contract.id) continue;
    rec.block = contract.seats;
    rec.blockContract = contract.id;
    rec.cap[3] = Math.max(0, (rec.cap[3] ?? 0) - contract.seats);
  }
}

// ─── Contracts flying ───────────────────────────────────────────────────────────

/** Is a charter route outside its contract's days at `time`? (the route stays a day longer for late returns) */
export function charterOff(state: GameState, route: Route, time: SimTime): boolean {
  // Seasonal routes (2026-12-10) rest out of their season the same way.
  if (route.season && outOfSeason(route, time)) return true;
  if (!route.charter) return false;
  const c = state.charter?.contracts[route.charter];
  return !c || time < c.from || time >= c.until;
}

/** Book a charter payment or cost into the accounts and the cash (USD; revenue positive, costs positive). */
export function charge(state: GameState, airlineId: string, line: keyof PnlLines, usd: number, of: 'charter' | 'cargo' = 'charter'): number {
  const airline = state.airlines[airlineId];
  if (!airline) return 0;
  const amount = Math.round(usd * ((state.fx[airline.currency] ?? 1) / (state.fx.USD ?? 1)));
  if (!amount) return 0;
  bookPnl(state, airlineId, line, amount);
  if (line === 'revenue') bookPnl(state, airlineId, of, amount);
  const wasPositive = airline.cash.amount >= 0;
  airline.cash = { amount: airline.cash.amount + (line === 'revenue' ? amount : -amount), currency: airline.currency };
  if (wasPositive && airline.cash.amount < 0) postMessage(state, { airlineId, kind: 'cashNegative', level: 'warning', params: {} });
  return amount;
}

function goLive(state: GameState, world: EngineWorld, c: CharterContract): void {
  c.status = 'live';
  if (c.kind === 'series' || c.kind === 'adhoc') {
    const a = world.airportById.get(c.originId);
    const b = c.destinationId ? world.airportById.get(c.destinationId) : undefined;
    const aircraft = c.aircraftId ? state.aircraft[c.aircraftId] : undefined;
    if (!a || !b) return;
    const route: Route = { ...pseudoRoute(c.airlineId, a, b, nextId(state, 'R')), aircraftId: aircraft?.id ?? '', flightNumber: c.flightNumber ?? 7001, openedAt: state.time, charter: c.id, frequency: dayCount(c.days) };
    state.routes[route.id] = route;
    c.routeId = route.id;
    if (aircraft) {
      const id = nextId(state, 'F');
      state.flights[id] = { id, airlineId: c.airlineId, routeId: route.id, aircraftId: aircraft.id, flightNumber: route.flightNumber, dep: c.dep ?? 600, days: c.days, groundMin: c.groundMin ?? 60 };
    }
  }
  if (isAcmi(c.kind) && c.aircraftId) {
    // Positioning to the other airline's base (and back at the end): two empty flights, paid now.
    const aircraft = state.aircraft[c.aircraftId];
    const airline = state.airlines[c.airlineId];
    const home = airline && aircraft ? world.airportById.get(stationOf(airline, aircraft)) : undefined;
    const base = world.airportById.get(c.originId);
    if (aircraft && home && base && home.id !== base.id) {
      const trip = tripCosts(state, world, getAircraftType(aircraft.typeId), aircraft.seats, aircraft.cabin, home, base, state.time, 0, yearOf(state.time) - aircraft.builtYear);
      charge(state, c.airlineId, 'fuel', 2 * trip.costs.fuel);
      charge(state, c.airlineId, 'navigation', 2 * trip.costs.navigation);
      charge(state, c.airlineId, 'airport', 2 * trip.costs.airport);
    }
  }
  postMessage(state, { airlineId: c.airlineId, kind: 'charterStarted', level: 'info', params: { kind: c.kind, client: c.client, who: c.who ?? '', origin: c.originId, destination: c.destinationId ?? c.originId } });
}

function removeCharterRoute(state: GameState, c: CharterContract): void {
  if ((c.kind !== 'series' && c.kind !== 'adhoc') || !c.routeId) return;
  for (const p of pairsOfRoute(state, c.routeId)) delete state.flights[p.id];
  delete state.routes[c.routeId];
}

function finish(state: GameState, c: CharterContract): void {
  removeCharterRoute(state, c);
  c.status = 'ended';
  postMessage(state, { airlineId: c.airlineId, kind: 'charterEnded', level: 'normal', params: { kind: c.kind, client: c.client, who: c.who ?? '', origin: c.originId, destination: c.destinationId ?? c.originId, flown: c.flown, cancelled: c.cancelled, amount: Math.round(c.revenue), currency: state.airlines[c.airlineId]?.currency ?? 'EUR' } });
}

/** Yesterday's flights of a series or ad-hoc contract: flown (trust grows) or cancelled (another airline flies it). */
function settleFlights(state: GameState, world: EngineWorld, c: CharterContract, day: SimTime): void {
  if (!hasDay(c.days, weekdayOf(day)) || day < c.from || day >= c.until) return;
  const route = c.routeId ? state.routes[c.routeId] : undefined;
  const k = (state.fx[state.airlines[c.airlineId]?.currency ?? 'USD'] ?? 1) / (state.fx.USD ?? 1);
  if (route && plannedFlights(state, world, route, day).length) {
    c.flown++;
    c.revenue += c.priceUsd * k;
    addTrust(state, c.airlineId, c.client, CHARTER.trustPerFlight);
    return;
  }
  c.cancelled++;
  const pair = route ? pairsOfRoute(state, route.id)[0] : undefined;
  // Airports closed by a world event: nobody can fly; the client pays nothing and blames nobody.
  if (route && pair && closureCancelsPair(state, world, route, pair, day)) return;
  const cost = c.priceUsd * CHARTER.subCharter;
  c.penalties += charge(state, c.airlineId, 'disruption', cost);
  state.ledger.push({ at: state.time, airlineId: c.airlineId, kind: 'charter', amount: { amount: -Math.round(cost * k), currency: state.airlines[c.airlineId]!.currency }, ref: c.id });
  addTrust(state, c.airlineId, c.client, -CHARTER.trustPerCancel);
  postMessage(state, { airlineId: c.airlineId, kind: 'charterCancelled', level: 'warning', params: { client: c.client, who: c.who ?? '', origin: c.originId, destination: c.destinationId ?? c.originId, amount: Math.round(cost * k), currency: state.airlines[c.airlineId]!.currency } });
}

/** Yesterday as an ACMI aircraft: the guaranteed hours are paid when it was available. */
function settleAcmi(state: GameState, world: EngineWorld, c: CharterContract, day: SimTime): void {
  if (day < c.from || day >= c.until) return;
  const aircraft = c.aircraftId ? state.aircraft[c.aircraftId] : undefined;
  const airline = state.airlines[c.airlineId];
  if (!airline) return;
  const hours = ((c.hoursPerMonth ?? 0) * 12) / 365;
  if (!aircraft || aircraft.status !== 'active' || grounded(aircraft, day + DAY - 1) || (aircraft.maint?.aog && aircraft.maint.aog.until > day && aircraft.maint.aog.from < day + DAY)) {
    c.cancelled++;
    addTrust(state, c.airlineId, c.client, -CHARTER.trustPerCancel / 4);
    if (c.cancelled === 1 || c.cancelled % 7 === 0) postMessage(state, { airlineId: c.airlineId, kind: 'acmiGrounded', level: 'caution', params: { client: c.client, who: c.who ?? '', registration: aircraft?.registration ?? '' } });
    return;
  }
  const type = getAircraftType(aircraft.typeId);
  const levels = conditionsOf(state, world, day).levels;
  c.flown++;
  c.revenue += charge(state, c.airlineId, 'revenue', c.priceUsd * hours, c.kind === 'cargoAcmi' ? 'cargo' : 'charter');
  // The airline pays its crews (their salaries are in the crew line already), their hotels and allowances away from
  // home, and the maintenance; the other airline pays fuel, fees and catering.
  charge(state, c.airlineId, 'crew', CHARTER.acmiCrewTravelUsdPerBh * hours * levels.costs);
  charge(state, c.airlineId, 'maintenance', type.maintUsdPerBlockHour * (1 + 0.01 * (yearOf(day) - aircraft.builtYear)) * (kitsOn(aircraft)?.maint ?? 1) * 0.8 * hours * levels.prices);
  addTrust(state, c.airlineId, c.client, CHARTER.trustPerFlight / 2);
}

/** Block hours an aircraft flies for another airline on a day (ACMI; for maintenance and crews). */
export function acmiHoursOn(state: GameState, aircraftId: string, day: SimTime): number {
  const c = acmiContractOf(state, aircraftId);
  return c && c.status === 'live' && day >= c.from && day < c.until ? ((c.hoursPerMonth ?? 0) * 12) / 365 : 0;
}

/** Breaking a contract: a fee of part of what is left, and the client's trust. */
export function breakContract(state: GameState, contractId: string, airlineId: string): CharterError | null {
  const c = state.charter?.contracts[contractId];
  if (!c || c.airlineId !== airlineId || (c.status !== 'upcoming' && c.status !== 'live')) return 'contractUnknown';
  const start = Math.max(state.time, c.from);
  const left = contractValueUsd({ ...c, from: Math.min(c.until, start) });
  const fee = left * CHARTER.breakFee;
  const k = (state.fx[state.airlines[airlineId]?.currency ?? 'USD'] ?? 1) / (state.fx.USD ?? 1);
  c.penalties += charge(state, airlineId, 'disruption', fee);
  state.ledger.push({ at: state.time, airlineId, kind: 'charter', amount: { amount: -Math.round(fee * k), currency: state.airlines[airlineId]!.currency }, ref: c.id });
  removeCharterRoute(state, c);
  if (c.kind === 'block') for (const rec of Object.values(state.bookings ?? {})) if (rec.blockContract === c.id && rec.dep > state.time) { rec.cap[3] = (rec.cap[3] ?? 0) + (rec.block ?? 0); delete rec.block; delete rec.blockContract; }
  c.status = 'broken';
  addTrust(state, airlineId, c.client, -CHARTER.trustBreak);
  postMessage(state, { airlineId, kind: 'charterBroken', level: 'caution', params: { client: c.client, who: c.who ?? '', origin: c.originId, destination: c.destinationId ?? c.originId, amount: Math.round(fee * k), currency: state.airlines[airlineId]!.currency } });
  return null;
}

/** What a contract is worth over its whole term (USD), for the screens. */
export function contractValueUsd(c: Pick<CharterContract, 'kind' | 'from' | 'until' | 'days' | 'priceUsd' | 'seats' | 'hoursPerMonth' | 'tonnes' | 'perWeek'>): number {
  if (c.kind === 'cargoBlock') return ((c.until - c.from) / MINUTES_PER_WEEK) * (c.perWeek ?? 0) * (c.tonnes ?? 0) * 1000 * c.priceUsd;
  if (perHour(c.kind)) return (((c.until - c.from) / DAY) * (c.hoursPerMonth ?? 0) * 12 * c.priceUsd) / 365;
  return operatingDays(c.from, c.until, c.days) * c.priceUsd * (c.kind === 'block' ? c.seats : 1);
}

/** Called every day at 00:00 UTC (after yesterday was booked): new tenders, decisions, contracts starting, flying, ending. */
export function charterDailyStep(state: GameState, world: EngineWorld): void {
  const players = playerAirlines(state).filter((a) => certified(a, state.time + 270 * DAY));
  if (!players.length && !state.charter) return;
  const ch = ensureCharter(state);
  // New tenders (each kind on its own rhythm), for every own airline and station.
  let made = 0;
  let cargoMade = 0;
  for (const airline of players) {
    for (const station of stationsOf(airline)) {
      const ap = world.airportById.get(station);
      if (!ap) continue;
      made += seasonTenders(state, world, airline, ap);
      if (certified(airline, state.time)) made += adhocTenders(state, world, airline, ap);
    }
    if (certified(airline, state.time)) made += acmiTenders(state, world, airline);
    if (certified(airline, state.time)) made += winterAcmiTenders(state, world, airline);
    // Cargo contracts (Phase 11.5c): block space at the stations, freighters and crews for integrators.
    if (certified(airline, state.time)) cargoMade += cargoTenders(state, world, airline);
  }
  if (made) postMessage(state, { airlineId: players[0]?.id ?? null, kind: 'charterTenders', level: 'info', params: { count: made } });
  if (cargoMade) postMessage(state, { airlineId: players[0]?.id ?? null, kind: 'cargoTenders', level: 'info', params: { count: cargoMade } });
  // Whoever sells the freight space bids for block requests the player left alone; then tenders decided today.
  autoCargoBids(state, world);
  for (const t of Object.values(ch.tenders)) if (t.closesAt <= state.time) decide(state, world, t);
  // Contracts: yesterday's flying, starting, ending.
  const yesterday = state.time - DAY;
  for (const c of Object.values(ch.contracts)) {
    if (c.status === 'live') {
      if (c.kind === 'series' || c.kind === 'adhoc') settleFlights(state, world, c, yesterday);
      else if (isAcmi(c.kind)) settleAcmi(state, world, c, yesterday);
      else if (c.kind === 'cargoBlock') settleCargoBlock(state, world, c, yesterday);
      else if (c.kind === 'cmi') settleCmi(state, world, c, yesterday);
      if (c.status !== 'live') continue;
      // Late return legs of the last flights still belong to the contract on its last day.
      const grace = perHour(c.kind) ? 0 : c.kind === 'block' || c.kind === 'cargoBlock' ? 2 * DAY : DAY;
      if (state.time >= c.until + grace) finish(state, c);
    }
    if (c.status === 'upcoming' && state.time >= c.from) {
      if (c.kind === 'block') c.status = 'live';
      else goLive(state, world, c);
    }
  }
  // Keep finished contracts a year for the screens.
  for (const [id, c] of Object.entries(ch.contracts)) if ((c.status === 'ended' || c.status === 'broken') && state.time - c.until > 365 * DAY) delete ch.contracts[id];
  for (const [key, at] of Object.entries(ch.made)) if (state.time - at > 400 * DAY) delete ch.made[key];
}

/** Block seats of a flight going on sale (Phase 9.3 bookings): seats taken out of economy, and the contract. */
export function blockSeatsFor(state: GameState, world: EngineWorld, routeId: string, key: string, dep: SimTime): { seats: number; contract: string } | null {
  const c = blockFor(state, world, routeId, key, dep);
  return c ? { seats: c.seats, contract: c.id } : null;
}

/** A block flight flown: the operator pays the whole block (half per direction) and fills most of it. */
export function blockFlown(state: GameState, contractId: string): { fill: number; priceUsdPerSeatLeg: number } | null {
  const c = state.charter?.contracts[contractId];
  if (!c || c.kind !== 'block' || c.status === 'broken') return null;
  return { fill: CHARTER.blockFill, priceUsdPerSeatLeg: c.priceUsd / 2 };
}

/** Record a block leg flown for the contract's totals (book currency). */
export function noteBlockLeg(state: GameState, contractId: string, revenueBook: number, outbound: boolean): void {
  const c = state.charter?.contracts[contractId];
  if (!c) return;
  c.revenue += revenueBook;
  if (outbound) c.flown++;
}

/** Tenders the screens list for an airline (open ones, soonest decision first). */
export const openTenders = (state: GameState, airlineId: string): CharterTender[] =>
  Object.values(state.charter?.tenders ?? {}).filter((t) => t.airlineId === airlineId).sort((a, b) => a.closesAt - b.closesAt);

export const contractsOf = (state: GameState, airlineId: string): CharterContract[] =>
  Object.values(state.charter?.contracts ?? {}).filter((c) => c.airlineId === airlineId).sort((a, b) => a.from - b.from);

/** The kinds of contract for the screens' filters. */
export const CHARTER_KINDS: readonly CharterKind[] = ['series', 'block', 'adhoc', 'acmi'];
export const CARGO_KINDS: readonly CharterKind[] = ['cargoBlock', 'cargoAcmi', 'cmi'];

/** One round trip of a tender flown with a given aircraft: costs and block hours (for the bid form's estimate, USD). */
export function bidEstimate(state: GameState, world: EngineWorld, tender: CharterTender, aircraftId: string): { costsUsd: number; blockHours: number; crewUsd: number } | null {
  const aircraft = state.aircraft[aircraftId];
  const airline = state.airlines[tender.airlineId];
  if (!aircraft || !airline) return null;
  const type = getAircraftType(aircraft.typeId);
  const levels = conditionsOf(state, world, tender.from).levels;
  const crewPerBh = crewCostPerBlockHourUsd(world, airline, type, aircraft.seats, aircraft.cabin, stationOf(airline, aircraft), undefined, false) * levels.costs;
  if (isAcmi(tender.kind)) {
    const maint = type.maintUsdPerBlockHour * (1 + 0.01 * (yearOf(tender.from) - aircraft.builtYear)) * levels.prices;
    return { costsUsd: maint + CHARTER.acmiCrewTravelUsdPerBh * levels.costs, blockHours: 1, crewUsd: crewPerBh };
  }
  const a = world.airportById.get(tender.originId);
  const b = tender.destinationId ? world.airportById.get(tender.destinationId) : undefined;
  if (!a || !b) return null;
  const trip = tripCosts(state, world, type, aircraft.seats, aircraft.cabin, a, b, tender.from, CHARTER.loadFactor, yearOf(tender.from) - aircraft.builtYear);
  return { costsUsd: trip.direct, blockHours: trip.blockHours, crewUsd: crewPerBh * trip.blockHours };
}

