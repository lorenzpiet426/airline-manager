// Passenger-to-freighter conversions (Phase 11.5b, 2026-12-10).
//
// Only types with a real conversion programme can be converted (737-800BCF, A321P2F, A330P2F, 767BCF, 777-300ERSF,
// and historical ones like the 727-200F or DC-10F), only in the years the programme took aircraft, and usually only
// older aircraft (a young passenger jet is worth more carrying passengers). The airline must own the aircraft and take
// it off its flights. The shop has a waiting list (about 10 months in the 2021–2026 e-commerce boom, a few months
// otherwise); the price is paid when the slot is booked, the work takes three to five months. The aircraft comes back
// as a freighter with no cabin; the conversion is added to its book value and written off over at least ten years.
import { getAircraftType } from '../data/aircraft';
import { conversionWaitMonths, CONVERSIONS, type Conversion } from '../data/cargo';
import { usdInYear } from '../data/inflation';
import { book, postMessage } from './core';
import { ageOf, bookValue } from './fleet';
import { convert, money } from './money';
import { pairsOfAircraft } from './schedule';
import type { Aircraft, GameState } from './state';
import { MINUTES_PER_DAY, startOfDay, yearOf, type SimTime } from './time';
import { acmiContractOf } from './charter';

const YEAR_MIN = 365.25 * MINUTES_PER_DAY;
/** A converted freighter is written off over at least this many years. */
const FREIGHTER_LIFE_YEARS = 10;

export type ConversionError = 'aircraftUnknown' | 'notOwned' | 'notDelivered' | 'noConversion' | 'tooYoung' | 'converting' | 'aircraftOnAcmi' | 'insufficientCash';

/** The conversion programme for a type in a year, if one takes aircraft then. */
export function conversionFor(typeId: string, year: number): Conversion | null {
  return CONVERSIONS.find((c) => c.from.includes(typeId) && year >= c.since && (c.until === undefined || year <= c.until)) ?? null;
}

export interface ConversionQuote {
  programme: Conversion;
  costUsd: number;
  waitMonths: number;
  startAt: SimTime;
  until: SimTime;
}

/** What converting this aircraft would cost and when it would be done, or why it can't be converted. */
export function conversionQuote(state: GameState, aircraft: Aircraft): ConversionQuote | { error: ConversionError; programme?: Conversion } {
  const year = yearOf(state.time);
  const programme = conversionFor(aircraft.typeId, year);
  if (!programme) return { error: 'noConversion' };
  if (aircraft.conversion) return { error: 'converting', programme };
  if (!aircraft.owned) return { error: 'notOwned', programme };
  if (aircraft.status !== 'active') return { error: 'notDelivered', programme };
  if (ageOf(aircraft, state.time) < programme.minAge) return { error: 'tooYoung', programme };
  const waitMonths = conversionWaitMonths(year);
  const startAt = startOfDay(state.time) + Math.round(waitMonths * 30.4) * MINUTES_PER_DAY;
  return {
    programme,
    costUsd: Math.round(usdInYear(programme.costUsdM * 1e6, programme.priceYear, year) / 10_000) * 10_000,
    waitMonths,
    startAt,
    until: startAt + programme.days * MINUTES_PER_DAY,
  };
}

/** Books a slot at the conversion shop and pays for it. The aircraft keeps flying passengers until its slot; on that day
 * its flights end (as airlines book shop slots months ahead and plan the aircraft out of the timetable). */
export function convertAircraft(state: GameState, airlineId: string, aircraftId: string): { ok: true } | { ok: false; error: ConversionError } {
  const a = state.aircraft[aircraftId];
  const airline = state.airlines[airlineId];
  if (!a || !airline || a.airlineId !== airlineId) return { ok: false, error: 'aircraftUnknown' };
  const q = conversionQuote(state, a);
  if ('error' in q) return { ok: false, error: q.error };
  if (acmiContractOf(state, a.id)) return { ok: false, error: 'aircraftOnAcmi' };
  const price = convert(money(q.costUsd, 'USD'), airline.currency, state.fx).amount;
  if (airline.cash.amount < price) return { ok: false, error: 'insufficientCash' };
  const paid = -book(state, airlineId, 'conversion', money(-q.costUsd, 'USD'), a.id).amount;
  delete a.spare;
  a.conversion = { toTypeId: q.programme.to, shop: q.programme.shop, startAt: q.startAt, until: q.until, costUsd: q.costUsd, paid };
  postMessage(state, {
    airlineId,
    kind: 'conversionBooked',
    level: 'info',
    params: { registration: a.registration, type: getAircraftType(a.typeId).name, to: getAircraftType(q.programme.to).name, shop: q.programme.shop, startAt: q.startAt, until: q.until, amount: Math.round(paid), currency: airline.currency },
  });
  return { ok: true };
}

/** Every day: aircraft going into the shop (their flights stop) and freighters coming out of it. */
export function conversionDailyStep(state: GameState): void {
  for (const a of Object.values(state.aircraft)) {
    const c = a.conversion;
    if (!c) continue;
    if (!c.started && c.startAt <= state.time) {
      c.started = true;
      // Its passenger flights end: the aircraft flies to the shop.
      for (const p of pairsOfAircraft(state, a.id)) delete state.flights[p.id];
      for (const r of Object.values(state.routes)) if (r.aircraftId === a.id) r.aircraftId = '';
      postMessage(state, { airlineId: a.airlineId, kind: 'conversionStarted', level: 'info', params: { registration: a.registration, shop: c.shop, until: c.until } });
    }
    if (c.until > state.time) continue;
    const from = getAircraftType(a.typeId).name;
    a.typeId = c.toTypeId;
    a.cabin = [];
    a.seats = 0;
    delete a.layoutId;
    delete a.refitAtCheck;
    delete a.repaintAtCheck;
    if (a.owned) {
      const value = bookValue(a.owned, state.time) + (c.paid ?? 0);
      a.owned = {
        price: value,
        boughtAt: state.time,
        residual: Math.min(value, a.owned.residual),
        writtenOffAt: Math.max(a.owned.writtenOffAt, state.time + Math.round(FREIGHTER_LIFE_YEARS * YEAR_MIN)),
      };
    }
    delete a.conversion;
    postMessage(state, { airlineId: a.airlineId, kind: 'conversionDone', level: 'info', params: { registration: a.registration, from, to: getAircraftType(c.toTypeId).name } });
  }
}
