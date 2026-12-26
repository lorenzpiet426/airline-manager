// Cabin crew service (2026-12-26): how many crew look after each class (by product), service training, the crews' mood and
// their uniform. Extra crew are real people: HR hires them (crews.ts counts them), and guests notice them only as far as
// they are there. No flight is cancelled for want of extra crew.
import { TRAINING, CARE_SEATS, MOOD_POINTS, UNIFORM, UNIFORM_COLOURS, UNIFORM_STYLES, UNIFORM_TIERS, TRAININGS, type CareLevel, type TrainingLevel, type UniformDesign } from '../data/crewService';
import type { AircraftType } from '../data/aircraft';
import { cpiOf } from '../data/inflation';
import { book, postMessage } from './core';
import { bookPnl } from './fleet';
import { premiumCrew } from './cabins';
import { unit } from './hash';
import { money } from './money';
import type { Airline, CabinClass, CabinLayout, GameState, Route } from './state';
import { addMonths, MINUTES_PER_DAY, startOfWeek, yearOf, type SimTime } from './time';

const YEAR = 365 * MINUTES_PER_DAY;
export type Care = (cls: CabinClass) => CareLevel;

/** The care a route's guests get (own product, else the standard for near or long flights). */
export function careOf(airline: Airline | undefined, route: Pick<Route, 'products'> | null, long: boolean): Care | undefined {
  const std = airline?.service?.crew;
  const own = route?.products ? airline?.productBook?.own : undefined;
  if (!std && !own?.some((p) => p.crew)) return undefined;
  return (cls) => own?.find((p) => p.id === route!.products![cls] && p.cls === cls)?.crew ?? std?.[cls]?.[long ? 'long' : 'near'] ?? 'usual';
}

/** Cabin crew on a flight without any choice (EU: one per 50 seats; long-haul service and premium cabins need more). */
export const usualCrew = (type: AircraftType, seats: number, cabin?: CabinLayout): number => Math.max(1, Math.ceil(seats / (type.category === 'widebody' ? 35 : 50))) + (cabin ? premiumCrew(type, cabin) : 0);

/** Crew more or fewer than usual on a flight, on average, and how much of the saving the legal minimum allows. */
export function careChange(type: AircraftType, cabin: CabinLayout, care: Care): { crew: number; room: number } {
  let up = 0;
  let down = 0;
  let seats = 0;
  for (const s of cabin) {
    seats += s.seats;
    const level = care(s.cls);
    if (level === 'more') up += s.seats / CARE_SEATS.more[s.cls];
    if (level === 'lean') down += s.seats / CARE_SEATS.lean[s.cls];
  }
  const spare = Math.max(0, usualCrew(type, seats, cabin) + up - Math.max(1, Math.ceil(seats / 50)));
  const less = Math.min(down, spare);
  return { crew: up - less, room: down > 0 ? less / down : 1 };
}

/** Does any product promise more crew than usual? */
export const wantsMore = (airline: Airline): boolean =>
  Object.values(airline.service?.crew ?? {}).some((c) => c?.near === 'more' || c?.long === 'more') || !!airline.productBook?.own?.some((p) => p.crew === 'more');

// ─── Uniforms ───────────────────────────────────────────────────────────────────

/** Points of the uniform worn: fresh at first, tired in the end (none known = nobody notices). */
export function uniformPoints(u: Airline['uniform'], t: SimTime): number {
  if (!u) return 0;
  const years = (t - u.since) / YEAR;
  const fresh = UNIFORM.points[u.tier] * (u.style === 'casual' ? UNIFORM.casualPoints : 1) * Math.max(0, 1 - years / UNIFORM.fadeYears);
  return fresh - Math.min(UNIFORM.tiredMax, Math.max(0, years - UNIFORM.tiredFrom) * UNIFORM.tiredPerYear);
}

/** Everybody who wears it: crews and counter staff. */
export function uniformed(airline: Airline): number {
  let n = 0;
  for (const s of Object.values(airline.crew?.stations ?? {})) n += s.cabin + Object.values(s.pilots).reduce((k, p) => k + p.captains + p.firstOfficers, 0);
  return Math.max(20, Math.round(n * (1 + UNIFORM.groundShare)));
}
const level = (t: SimTime) => cpiOf(yearOf(t)) / cpiOf(2025);

export interface UniformQuote {
  people: number;
  /** Paid at the start (design and tests), and on the first day (the clothes). */
  startUsd: number;
  clothesUsd: number;
  launchAt: SimTime;
}
export function uniformQuote(state: GameState, airline: Airline, d: UniformDesign, tested: boolean): UniformQuote {
  const people = uniformed(airline);
  const k = level(state.time);
  // A house's name costs small airlines less.
  const design = UNIFORM.designUsd[d.tier] * Math.min(1, 0.2 + people / 4000);
  return {
    people,
    startUsd: Math.round((design + (tested ? people * UNIFORM.testUsdEach : 0)) * k),
    clothesUsd: Math.round(people * UNIFORM.usdEach[d.tier] * (d.style === 'casual' ? UNIFORM.casualCost : 1) * k),
    launchAt: addMonths(state.time, UNIFORM.months[d.tier] + (tested ? UNIFORM.testMonths : 0)),
  };
}

export type CrewServiceError = 'airlineUnknown' | 'invalid' | 'uniformRunning' | 'insufficientCash';
const pay = (state: GameState, airline: Airline, usd: number) => bookPnl(state, airline.id, 'service', -book(state, airline.id, 'business', money(-usd, 'USD')).amount);

export function orderUniform(state: GameState, airlineId: string, p: UniformDesign & { tested: boolean }): CrewServiceError | null {
  const airline = state.airlines[airlineId];
  if (!airline) return 'airlineUnknown';
  if (!UNIFORM_STYLES.includes(p.style) || !UNIFORM_COLOURS.includes(p.colour) || !UNIFORM_TIERS.includes(p.tier)) return 'invalid';
  if (airline.uniformNext) return 'uniformRunning';
  const q = uniformQuote(state, airline, p, p.tested);
  const rate = (state.fx[airline.currency] ?? 1) / (state.fx.USD ?? 1);
  if (airline.cash.amount < (q.startUsd + q.clothesUsd) * rate) return 'insufficientCash';
  pay(state, airline, q.startUsd);
  airline.uniformNext = { style: p.style, colour: p.colour, tier: p.tier, tested: !!p.tested, launchAt: q.launchAt };
  postMessage(state, { airlineId, kind: 'uniformOrdered', level: 'normal', params: { at: q.launchAt } });
  return null;
}

export function setTraining(state: GameState, airlineId: string, to: TrainingLevel): CrewServiceError | null {
  const airline = state.airlines[airlineId];
  if (!airline) return 'airlineUnknown';
  if (!TRAININGS.includes(to)) return 'invalid';
  airline.crewTraining = { level: to, done: airline.crewTraining?.done ?? 0 };
  return null;
}

// ─── Every day ──────────────────────────────────────────────────────────────────

const cabinCrew = (airline: Airline) => Object.values(airline.crew?.stations ?? {}).reduce((n, s) => n + s.cabin, 0);

/** Service training against the usual, a day (USD of the year). `dayUsd`: what a crew member costs a working year. */
export function trainingPerDayUsd(airline: Airline, yearUsd: number, t: SimTime, to = airline.crewTraining?.level ?? 'usual'): number {
  return (cabinCrew(airline) * (TRAINING.days[to] * (yearUsd / TRAINING.workDays) + TRAINING.usd[to]) * level(t)) / 365;
}

/** The mood of the cabin crews, −1 … 1 (all countries' agreements). */
export function cabinMood(airline: Airline): number {
  const moods = Object.entries(airline.labour ?? {}).filter(([k]) => k.endsWith('|cabin')).map(([, a]) => a.mood);
  return moods.length ? moods.reduce((n, m) => n + m, 0) / moods.length : 0;
}
const shiftMood = (airline: Airline, by: number) => {
  for (const a of Object.values(airline.labour ?? {})) a.mood = Math.round(Math.max(-1, Math.min(1, a.mood + by)) * 1000) / 1000;
};

/** What all guests notice about the crew, against the usual: training, mood and uniform. */
export interface CrewWide {
  training: number;
  mood: number;
  uniform: number;
  /** Share of the promised extra crew that is there. */
  staffed: number;
}
export const crewWide = (airline: Airline, t: SimTime): CrewWide => ({
  training: airline.crewTraining?.done ?? 0,
  mood: cabinMood(airline),
  uniform: uniformPoints(airline.uniform, t),
  staffed: airline.careStaffed ?? 0,
});
/** Points of training, mood and uniform for a class on a flight of haul t. */
export const crewWidePoints = (w: CrewWide, cls: CabinClass, t: number): { training: number; mood: number; uniform: number } => ({
  training: w.training * TRAINING.points(cls, t),
  mood: w.mood * MOOD_POINTS(cls, t),
  uniform: w.uniform,
});

/** Once a day: uniforms start; on Mondays training goes on, and the extra crew who are there are counted. */
export function crewServiceDailyStep(state: GameState, needs: (airlineId: string, extras: boolean) => number): void {
  const monday = startOfWeek(state.time) === state.time;
  for (const airline of Object.values(state.airlines)) {
    if (airline.controller !== 'human') continue;
    const next = airline.uniformNext;
    if (next && next.launchAt <= state.time) {
      const { clothesUsd } = uniformQuote(state, airline, next, next.tested);
      delete airline.uniformNext;
      airline.uniform = { style: next.style, colour: next.colour, tier: next.tier, since: state.time };
      const bad = unit(`uniform|${state.seed}|${airline.id}|${next.launchAt}`) < (next.tested ? UNIFORM.trouble.tested : UNIFORM.trouble.quick);
      pay(state, airline, clothesUsd * (bad ? 1 + UNIFORM.troubleCost : 1));
      shiftMood(airline, bad ? UNIFORM.troubleMood : UNIFORM.launchMood[next.tier]);
      postMessage(state, { airlineId: airline.id, kind: bad ? 'uniformTrouble' : 'uniformLaunched', level: bad ? 'caution' : 'normal', params: { people: uniformed(airline) } });
    }
    if (!monday) continue;
    const tr = airline.crewTraining;
    if (tr) {
      const to = TRAINING.target[tr.level];
      const step = 1 / TRAINING.weeks;
      tr.done = Math.abs(to - tr.done) <= step ? to : tr.done + Math.sign(to - tr.done) * step;
      if (tr.level === 'usual' && tr.done === 0) delete airline.crewTraining;
    }
    if (!wantsMore(airline)) delete airline.careStaffed;
    else if (!airline.crew) airline.careStaffed = 1;
    else {
      const all = needs(airline.id, true);
      const without = needs(airline.id, false);
      airline.careStaffed = all > without ? Math.max(0, Math.min(1, (cabinCrew(airline) - without) / (all - without))) : 1;
    }
  }
}
