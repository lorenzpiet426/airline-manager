// Who cooks (2026-12-26): airlines tender their catering every few years. A contract fixes the price for its term; a new
// caterer needs months to start, and leaving a contract early costs money.
import { CATERERS, CATERING, DINING, catererById, type Caterer } from '../data/dining';
import type { EngineWorld } from './world';
import { bandOf, mealCostUsd } from '../data/onboard';
import { cpiOf } from '../data/inflation';
import { haul } from './cabins';
import { book, postMessage } from './core';
import { bookPnl } from './fleet';
import { money } from './money';
import { onboardOf } from './onboard';
import type { Airline, CabinClass, CateringContract, GameState } from './state';
import { MINUTES_PER_DAY, addMonths, toDate, yearOf } from './time';

const DAY = MINUTES_PER_DAY;

/** The kitchens that can cook for an airline's hub today. */
export function caterersFor(state: GameState, world: EngineWorld, airline: Airline): Caterer[] {
  const country = world.airportById.get(airline.hubId)?.country ?? '';
  const y = yearOf(state.time);
  return CATERERS.filter((c) => y >= c.from && (c.countries === 'all' || c.countries.includes(country)) && !(c.gone && y >= c.gone.from && c.gone.countries.includes(country)));
}

/** What the airline's meals cost a week at local caterers' prices (USD), from last week's passengers. */
export function cateringWeekUsd(state: GameState, airline: Airline): number {
  const ctx = onboardOf(state, airline).onboard;
  const last = state.finance[airline.id]?.history.at(-1);
  if (!ctx || !last) return 0;
  let usd = 0;
  for (const [id, stats] of Object.entries(last.routes)) {
    const r = state.routes[id];
    if (!r || r.charter || r.freight) continue;
    const c = ctx.forRoute?.(r.originId ?? airline.hubId, r.destinationId) ?? ctx;
    for (const [cls, s] of Object.entries(stats.classes ?? {})) usd += (s?.pax ?? 0) * mealCostUsd(cls as CabinClass, c.meal(cls as CabinClass, bandOf(r.distanceKm)), haul(r.distanceKm));
  }
  const y = yearOf(state.time);
  return usd * (cpiOf(y) / cpiOf(2025));
}

export const contractPrice = (c: Caterer, years: number): number => c.price * (1 - (CATERING.discount[years] ?? 0));

export interface CatererOffer {
  price: number;
  startAt: number;
  until: number;
  /** One-time cost of the change and penalty for leaving the old contract (USD). */
  changeUsd: number;
  breakUsd: number;
}
/** Terms of a contract: at the end of today's one, or (`early`) as soon as a new kitchen can start. */
export function catererOffer(state: GameState, airline: Airline, c: Caterer, years: number, early: boolean): CatererOffer {
  const now = airline.catering;
  const soonest = addMonths(state.time - (state.time % DAY), CATERING.changeMonths);
  const renew = now?.id === c.id;
  const running = now && now.until > state.time ? now.until : null;
  const startAt = renew ? (running ?? state.time) : early || !running ? soonest : Math.max(soonest, running);
  const year = cateringWeekUsd(state, airline) * 52;
  const rest = running && startAt < running && !renew ? Math.min(1, (running - startAt) / (365 * DAY)) : 0;
  return {
    price: contractPrice(c, years),
    startAt,
    until: addMonths(startAt, years * 12),
    changeUsd: renew ? 0 : Math.round(year * CATERING.changeShare),
    breakUsd: Math.round(year * (now?.price ?? 1) * rest * CATERING.breakShare),
  };
}

export type CateringError = 'invalid' | 'airlineUnknown' | 'catererUnavailable' | 'contractSigned' | 'insufficientCash';
export function signCaterer(state: GameState, world: EngineWorld, airlineId: string, p: { caterer: string; years: number; early?: boolean }): CateringError | null {
  const airline = state.airlines[airlineId];
  if (!airline) return 'airlineUnknown';
  if (!(CATERING.years as readonly number[]).includes(p.years)) return 'invalid';
  if (airline.cateringNext) return 'contractSigned';
  const c = caterersFor(state, world, airline).find((x) => x.id === p.caterer);
  if (!c) return 'catererUnavailable';
  const o = catererOffer(state, airline, c, p.years, !!p.early);
  const usd = o.changeUsd + o.breakUsd;
  const rate = (state.fx[airline.currency] ?? 1) / (state.fx.USD ?? 1);
  if (airline.cash.amount < usd * rate) return 'insufficientCash';
  if (usd > 0) bookPnl(state, airline.id, 'service', -book(state, airline.id, 'business', money(-usd, 'USD')).amount);
  airline.cateringNext = { id: c.id, since: o.startAt, until: o.until, price: o.price };
  postMessage(state, { airlineId, kind: 'catererSigned', level: 'normal', params: { caterer: c.name, start: o.startAt, until: o.until } });
  if (o.startAt <= state.time) start(state, airline);
  return null;
}

function start(state: GameState, airline: Airline): void {
  const next = airline.cateringNext!;
  const renewed = airline.catering?.id === next.id;
  // The same kitchen goes on: no rough start.
  airline.catering = { ...next, ...(renewed ? { settled: true } : {}) };
  delete airline.cateringNext;
  if (!renewed) postMessage(state, { airlineId: airline.id, kind: 'catererStarts', level: 'normal', params: { caterer: catererById.get(next.id)?.name ?? next.id, until: next.until } });
}

/** Does any product carry a star chef's menu? The name costs a yearly fee, once for the whole airline (US$ of the year). */
export const usesChef = (airline: Airline): boolean =>
  Object.values(airline.service?.menu ?? {}).some((m) => m?.near === 'chef' || m?.long === 'chef') || !!airline.productBook?.own?.some((p) => p.menu === 'chef');
export const chefFeeYearUsd = (state: GameState, airline: Airline): number => (usesChef(airline) ? DINING.chefFeeUsd * (cpiOf(yearOf(state.time)) / cpiOf(2025)) : 0);

export function cateringDailyStep(state: GameState): void {
  const first = toDate(state.time).getUTCDate() === 1;
  for (const airline of Object.values(state.airlines)) {
    if (airline.controller !== 'human') continue;
    const fee = first ? chefFeeYearUsd(state, airline) / 12 : 0;
    if (fee > 0) bookPnl(state, airline.id, 'service', -book(state, airline.id, 'business', money(-fee, 'USD')).amount);
    if (airline.cateringNext && airline.cateringNext.since <= state.time) start(state, airline);
    const c = airline.catering;
    if (c && !airline.cateringNext && !c.warned && c.until - state.time <= CATERING.tenderMonths * 30 * DAY) {
      c.warned = true;
      postMessage(state, { airlineId: airline.id, kind: 'catererEnding', level: 'caution', params: { caterer: catererById.get(c.id)?.name ?? c.id, until: c.until } });
    }
  }
}

/** The kitchen as the route model sees it. */
export function kitchen(state: GameState, contract: CateringContract | undefined): { price: number; premium: number; other: number } {
  const c = contract && catererById.get(contract.id);
  if (!contract || !c) return { price: 1, premium: 0, other: 0 };
  const rough = !contract.settled && state.time - contract.since < CATERING.teethingDays * DAY ? CATERING.teethingPoints : 0;
  return { price: contract.price * (state.time > contract.until ? 1 + CATERING.rollOver : 1), premium: c.premium + rough, other: c.other + rough };
}
