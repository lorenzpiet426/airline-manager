// Rivals with real limits (2026-12-13, owner: "rivals with real limits"). The real airlines run by the AI live with the
// same constraints as the player, simplified to what the AI's monthly decisions need:
//  - slots: flights they add at a coordinated airport take slots from the same pool the player draws from (slots.ts
//    `aiExtraMovements`), and they can't add flights an airport has no slots for;
//  - crews: they can only start as much new flying a month as the pilots they can hire would fly;
//  - noise: aircraft a country has banned (Chapter 2) don't fly there;
//  - punctuality: each airline's on-time share follows the weather, strikes, closures and congestion at its hubs, so a
//    snowy winter in Frankfurt or a French ATC strike shows in its results, its ranking and the passengers' choice.
import { fleetNow } from './rivalFleets';
import { getAircraftType, type AircraftType } from '../data/aircraft';
import { pilotMarket, PILOT_HOURS_YEAR, CREW_RESERVE } from '../data/crews';
import type { Airport } from '../data/types';
import { roundTripHours } from './economics';
import { chapter2Ban } from './noise';
import type { RealAirline } from './realAirlines';
import { freeSlots, aiMovementsChanged, slotUse, HOURS_OF_WEEK } from './slots';
import { slotAirport } from '../data/slots';
import type { AiAirlineState, AiRouteState, AiState, GameState } from './state';
import { MINUTES_PER_DAY, toDate, weekdayOf, yearOf } from './time';
import { badness, monthlyShare, weatherOn } from './weather';
import { WX_KINDS } from '../data/weather';
import { closureAt } from './worldEvents';
import type { EngineWorld } from './world';

/** Pilots an airline can hire a month: a share of its fleet (Lufthansa hires ≈ 1,000 a year for ≈ 700 aircraft), at
 * least a few, times the year's pilot market (shortage < 1 < surplus). */
const PILOTS_PER_AIRCRAFT_MONTH = 0.1;
const MIN_PILOTS_MONTH = 3;
/** Pilots per flight (two) and reserve: weekly block hours of new flying one hired pilot supports. */
const HOURS_PER_PILOT_WEEK = PILOT_HOURS_YEAR.short / 52 / 2 / (1 + CREW_RESERVE);

/** Punctuality: weight of a bad-weather day beyond the usual (share of the day's flights late), of a closure (share of
 * flights hit), of congestion above 90 % peak use; how fast the rolling value follows (weeks). */
const WEATHER_LATE = 0.35;
const CLOSURE_LATE = 0.6;
const CONGESTION_LATE = 0.3;
const PUNCTUAL_WEEKS = 26;
/** Passengers' view of a rival's reputation per point of punctuality away from its usual level. */
export const PUNCTUAL_REPUTATION = 60;

const monthIndex = (state: GameState) => {
  const d = toDate(state.time);
  return d.getUTCFullYear() * 12 + d.getUTCMonth();
};

/** Weekly block hours of new flying the airline can still start this month. */
export function crewRoom(state: GameState, airline: RealAirline): number {
  const pilots = Math.max(MIN_PILOTS_MONTH, fleetNow(state.ai, airline) * PILOTS_PER_AIRCRAFT_MONTH) * pilotMarket(yearOf(state.time));
  const cap = pilots * HOURS_PER_PILOT_WEEK;
  const g = state.ai.airlines[airline.id]?.grown;
  return Math.max(0, cap - (g && g.month === monthIndex(state) ? g.hours : 0));
}

function useCrew(state: GameState, airline: RealAirline, hours: number): void {
  const s: AiAirlineState = (state.ai.airlines[airline.id] ??= { status: 'active', health: 0 });
  const month = monthIndex(state);
  if (!s.grown || s.grown.month !== month) s.grown = { month, hours: 0 };
  s.grown.hours += hours;
}

/** Free daytime slots a week at an airport (Infinity where slots aren't coordinated). */
export function slotRoomAi(state: GameState, world: EngineWorld, airportId: string): number {
  if (!slotAirport(airportId)) return Infinity;
  let room = 0;
  for (let h = 0; h < HOURS_OF_WEEK; h++) if (h % 24 >= 6 && h % 24 < 23) room += freeSlots(state, world, airportId, h);
  return room;
}

/** The type is banned for noise at either end. */
export function noiseBanned(type: AircraftType, a: Airport, b: Airport, state: GameState): boolean {
  return !!(chapter2Ban(type, undefined, a.country, state.time) || chapter2Ban(type, undefined, b.country, state.time));
}

/**
 * How many more round trips a week (each way) the airline may add on a route, at most `want`: limited by the slots at
 * both ends and the pilots it can still hire this month. Takes what it uses (call only when the flights are added).
 */
export function allowExtra(state: GameState, world: EngineWorld, airline: RealAirline, a: Airport, b: Airport, km: number, typeId: string | null, want: number): number {
  if (want <= 0) return 0;
  let n = want;
  // Each added round trip a week is a take-off and a landing at each end.
  for (const ap of [a, b]) n = Math.min(n, Math.floor(slotRoomAi(state, world, ap.id) / 2));
  const type = typeId ? getAircraftType(typeId) : null;
  const hours = type ? roundTripHours(type, km) : Math.max(2, km / 400);
  n = Math.min(n, Math.floor(crewRoom(state, airline) / hours));
  if (n <= 0) return 0;
  useCrew(state, airline, n * hours);
  aiMovementsChanged(state);
  return n;
}

/** Remembers the flights a route had before the AI first changed it (both ways). */
export function markBase(r: AiRouteState): void {
  if (r.base === undefined) r.base = r.added ? 0 : r.weeklyAB + r.weeklyBA;
}

/** The airline's main airports (hubs, else bases): where its punctuality is made. */
const mainAirports = (world: EngineWorld, airline: RealAirline): Airport[] =>
  (airline.hubs.length ? airline.hubs : airline.bases).slice(0, 2).map((id) => world.airportById.get(id)).filter((x): x is Airport => !!x);

/** How much later than usual the airline's flights were on one day (share of flights, ≥ 0 mostly). */
function lateOn(state: GameState, world: EngineWorld, hubs: readonly Airport[], day: number): number {
  let late = 0;
  const date = toDate(day * MINUTES_PER_DAY);
  for (const ap of hubs) {
    // Weather beyond the usual for the time of year: the climate's average is in the usual level already.
    const bad = badness(weatherOn(ap, day * MINUTES_PER_DAY));
    // Expected badness: a kind happens on a share p of days at a strength spread evenly over 0…1 (mean p/2).
    let usual = 0;
    for (const k of WX_KINDS) usual += (0.5 * monthlyShare(ap, k, date.getUTCMonth())) / 1000;
    late += WEATHER_LATE * (bad - Math.min(1, usual));
    late += CLOSURE_LATE * closureAt(state, ap, day * MINUTES_PER_DAY + 12 * 60).share;
    late += CONGESTION_LATE * Math.max(0, slotUse(world, ap.id, day * MINUTES_PER_DAY, state) - 0.9);
  }
  return late / Math.max(1, hubs.length);
}

/** Mondays: every flying real airline's punctuality follows last week's conditions at its hubs. */
export function rivalPunctualityStep(state: GameState, world: EngineWorld): void {
  const real = world.realAirlines;
  if (!real || weekdayOf(state.time) !== 0) return;
  const today = Math.floor(state.time / MINUTES_PER_DAY);
  for (const airline of real.byId.values()) {
    const s = state.ai.airlines[airline.id];
    if (s && s.status !== 'active') continue;
    const hubs = mainAirports(world, airline);
    if (!hubs.length) continue;
    let late = 0;
    for (let d = today - 7; d < today; d++) late += lateOn(state, world, hubs, d);
    const week = Math.max(-0.1, Math.min(0.5, late / 7));
    const st: AiAirlineState = (state.ai.airlines[airline.id] ??= { status: 'active', health: 0 });
    const prev = st.punctual ?? 0;
    st.punctual = Math.round((prev + (-week - prev) / PUNCTUAL_WEEKS) * 10_000) / 10_000;
  }
}

/** A rival's punctuality against its usual level (0 = usual). */
export const rivalPunctual = (state: { ai?: AiState } | undefined, airlineId: string): number => state?.ai?.airlines[airlineId]?.punctual ?? 0;
