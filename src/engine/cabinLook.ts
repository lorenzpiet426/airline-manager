// Fitting a new look (2026-12-26): seat covers, carpets and lights are changed overnight, aircraft after aircraft, without
// days out of service. The points count against what such an airline's aircraft usually have.
import { getAircraftType, isFreighter, type AircraftType } from '../data/aircraft';
import { COVER, COVERS, LIGHT, LIGHTS, LOOK_FLEET_PER_NIGHT, LOOK_YEARS, MOOD_BUILT_FROM, MOOD_TYPES, THEMES, TRIM_USD, type CabinLook, type CoverId, type LightId } from '../data/cabinLook';
import { cpiOf } from '../data/inflation';
import { FUEL_PER_KG_HOUR } from '../data/onboard';
import { productKind, type ProductKind } from './onboard';
import { book, postMessage } from './core';
import { money } from './money';
import type { Aircraft, Airline, GameState } from './state';
import { MINUTES_PER_DAY, yearOf } from './time';

const DAY = MINUTES_PER_DAY;
type Tail = Pick<Aircraft, 'typeId' | 'builtYear'>;

/** Covers such an airline usually has: cloth on long-haul aircraft, leather on short-haul ones since the mid-2000s. */
export const typicalCover = (_kind: ProductKind, type: AircraftType, y: number): CoverId => (type.category === 'widebody' || y < 2005 ? 'fabric' : 'leather');
/** The light it was built with. */
export const factoryLight = (a: Tail): LightId => (MOOD_TYPES.has(a.typeId) || (a.builtYear ?? 0) >= MOOD_BUILT_FROM ? 'mood' : 'white');

export const lookOf = (a: Tail & Pick<Aircraft, 'look'>, kind: ProductKind, y: number): CabinLook => a.look ?? { cover: typicalCover(kind, getAircraftType(a.typeId), y), light: factoryLight(a), theme: 'livery' };

const same = (x: CabinLook, y: CabinLook) => x.cover === y.cover && x.light === y.light && x.theme === y.theme;
/** What an aircraft would have under a design: light it was built with isn't taken out. */
export const lookFor = (a: Tail & Pick<Aircraft, 'look'>, design: CabinLook, kind: ProductKind, y: number): CabinLook => ({ ...design, light: design.light === 'mood' || lookOf(a, kind, y).light === 'mood' ? 'mood' : 'white' });

/** What a flight's cabin look is worth against the usual one of its aircraft: points, kg, cleaning a month. */
export interface LookDelta {
  short: number;
  long: number;
  kg: number;
  monthlyUsd: number;
}
export function lookDelta(a: Tail & Pick<Aircraft, 'look' | 'seats'>, kind: ProductKind, y: number): LookDelta | null {
  if (!a.look) return null;
  const type = getAircraftType(a.typeId);
  const usual = typicalCover(kind, type, y);
  const c = COVER[a.look.cover];
  const u = COVER[usual];
  const lit = a.look.light === 'mood' && factoryLight(a) === 'white';
  const pts = (t: number) => c.points(t) - u.points(t) + (lit ? LIGHT.points(t) : 0);
  return { short: pts(0), long: pts(1), kg: (c.kg - u.kg) * a.seats + (lit ? LIGHT.kg[type.category] : 0), monthlyUsd: (c.monthlyPerSeat - u.monthlyPerSeat) * a.seats };
}
export const lookFuelKgPerHour = (d: LookDelta | null | undefined): number => (d ? d.kg * FUEL_PER_KG_HOUR : 0);

/** Cleaning against the usual covers, per day (USD of the year). */
export function lookFeesPerDayUsd(state: GameState, airline: Airline, a: Aircraft): number {
  if (!a.look) return 0;
  const y = yearOf(state.time);
  return ((lookDelta(a, productKind(airline), y)?.monthlyUsd ?? 0) / 30) * (cpiOf(y) / cpiOf(2025));
}

/** What fitting a design costs on one aircraft (USD). */
export function lookCostUsd(a: Aircraft, design: CabinLook, kind: ProductKind, y: number): number {
  const now = lookOf(a, kind, y);
  const to = lookFor(a, design, kind, y);
  if (same(now, to) && a.look) return 0;
  const type = getAircraftType(a.typeId);
  const premium = a.cabin.reduce((n, s) => n + (s.cls === 'J' || s.cls === 'F' ? s.seats : 0), 0);
  const covers = now.cover !== to.cover || now.theme !== to.theme ? COVER[to.cover].usdPerSeat * (a.seats + premium * 1.5) + TRIM_USD[type.category] : 0;
  const light = now.light === 'white' && to.light === 'mood' ? LIGHT.usd[type.category] : 0;
  return Math.round((covers + light) * (cpiOf(y) / cpiOf(2025)));
}

export const lookFleet = (state: GameState, airline: Airline): Aircraft[] => Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'active' && !isFreighter(getAircraftType(a.typeId)));

export type LookError = 'invalid' | 'notYetAvailable' | 'airlineUnknown';
export function lookProblem(design: CabinLook, y: number): LookError | null {
  if (!COVERS.includes(design.cover) || !LIGHTS.includes(design.light) || !THEMES.includes(design.theme)) return 'invalid';
  return COVER[design.cover].from > y || (design.light === 'mood' && y < LIGHT.moodFrom) ? 'notYetAvailable' : null;
}

/** The airline's design from now on (null = no more changes; aircraft keep what they have). */
export function setCabinLook(state: GameState, airlineId: string, design: CabinLook | null): LookError | null {
  const airline = state.airlines[airlineId];
  if (!airline) return 'airlineUnknown';
  if (!design) {
    delete airline.cabinLook;
    return null;
  }
  const error = lookProblem(design, yearOf(state.time));
  if (error) return error;
  airline.cabinLook = { cover: design.cover, light: design.light, theme: design.theme, since: state.time };
  return null;
}

/** Aircraft that don't have the design yet. */
export function lookWaiting(state: GameState, airline: Airline, design: CabinLook | undefined = airline.cabinLook): Aircraft[] {
  if (!design) return [];
  const y = yearOf(state.time);
  const kind = productKind(airline);
  return lookFleet(state, airline).filter((a) => !same(lookOf(a, kind, y), lookFor(a, design, kind, y)));
}

/** Every night a few aircraft get the new look (none while it can't be paid). */
export function cabinLookDailyStep(state: GameState): void {
  const y = yearOf(state.time);
  for (const airline of Object.values(state.airlines)) {
    const design = airline.cabinLook;
    if (!design || airline.controller !== 'human') continue;
    const waiting = lookWaiting(state, airline);
    const kind = productKind(airline);
    const tonight = waiting.filter((a) => !a.winter && !(a.refitUntil && a.refitUntil > state.time)).sort((a, b) => (a.id < b.id ? -1 : 1)).slice(0, Math.max(1, Math.ceil(lookFleet(state, airline).length / LOOK_FLEET_PER_NIGHT)));
    for (const a of tonight) {
      const usd = lookCostUsd(a, design, kind, y);
      const rate = (state.fx[airline.currency] ?? 1) / (state.fx.USD ?? 1);
      if (airline.cash.amount < usd * rate) break;
      if (usd > 0) {
        const paid = -book(state, airline.id, 'refit', money(-usd, 'USD'), a.id).amount;
        const today = state.time - (state.time % DAY);
        const old = a.onboardDepreciation;
        const left = old && old.until > today ? (old.perDay * (old.until - today)) / DAY : 0;
        const days = LOOK_YEARS * 365;
        a.onboardDepreciation = { perDay: (left + paid) / days, until: today + days * DAY };
      }
      a.look = lookFor(a, design, kind, y);
    }
    if (waiting.length && waiting.length === tonight.length && !lookWaiting(state, airline).length && !design.told) {
      design.told = true;
      postMessage(state, { airlineId: airline.id, kind: 'lookDone', level: 'normal', params: { aircraft: lookFleet(state, airline).length } });
    }
  }
}
