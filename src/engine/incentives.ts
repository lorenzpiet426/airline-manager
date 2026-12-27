// Airport incentives for new routes (2026-12-13): big airports' published schemes for new destinations, and deals the
// player negotiates with smaller airports (a share off the airport's charges falling over the years, marketing money per
// departing passenger, minimum flights, payback when leaving early). Both ends of a route can give one. They lower the
// airport costs in the route model (forecasts too), are signed when the route opens, checked every Monday and paid back
// in part when a deal's route closes or flies too little.
import type { AirportTalk, GrowthDeal } from './airportTalks';
import { DEAL, RIVAL_PULL, SCHEME } from '../data/incentives';
import { cpiOf } from '../data/inflation';
import { slotAirport } from '../data/slots';
import { inSingleMarket } from '../data/aviationMarkets';
import type { Airport } from '../data/types';
import { book, nextId, postMessage } from './core';
import { money } from './money';
import type { Airline, GameState, Route } from './state';
import { MINUTES_PER_DAY, startOfDay, toDate, type SimTime } from './time';
import { unit } from './hash';
import { inSeason } from './seasons';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
const YEAR = 365 * DAY;

export interface IncentiveTerms {
  kind: 'scheme' | 'deal';
  /** The airport giving it, and the other end of the route. */
  airportId: string;
  otherId: string;
  years: number;
  /** Share off the airport's charges in each year. */
  off: number[];
  /** Marketing money per departing passenger (USD) in each year. */
  marketingUsd: number[];
  minWeekly: number;
  payback: boolean;
}

export interface IncentiveOffer extends IncentiveTerms {
  id: string;
  askedAt: SimTime;
  answerAt: SimTime;
  status: 'asked' | 'offered' | 'refused';
  validUntil?: SimTime;
  reason?: 'era' | 'notInterested' | 'big';
  /** Negotiating better terms (2026-12-27, engine/airportTalks.ts). */
  talk?: AirportTalk;
  /** The head of network asked and does the talking. */
  byHead?: boolean;
}

export interface IncentiveContract extends IncentiveTerms {
  id: string;
  routeId: string;
  start: SimTime;
  until: SimTime;
  /** Saved so far (USD): charges not paid and marketing money. */
  receivedUsd: number;
  strikes: number;
  status: 'active' | 'ended' | 'broken';
  paidBackUsd?: number;
}

export interface Incentives {
  offers: IncentiveOffer[];
  contracts: IncentiveContract[];
  growth?: GrowthDeal[];
}

/** What a route gets at one end this week. */
export interface IncentiveNow {
  off: number;
  perPaxUsd: number;
}

const year = (t: SimTime) => toDate(t).getUTCFullYear();
const isoDay = (t: SimTime) => toDate(t).toISOString().slice(0, 10);
const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** EU state-aid rules apply (the single aviation market, from the 2014 guidelines). */
export const euRules = (ap: Airport, t: SimTime) => year(t) >= DEAL.euFrom && inSingleMarket(ap.country, isoDay(t));

/** Does anyone fly this pair already (real airlines, AI routes added in the game)? */
function served(world: EngineWorld, state: GameState, a: string, b: string): boolean {
  if ((world.realAirlines?.on(a, b).length ?? 0) > 0) return true;
  return (state.ai.added[pairKey(a, b)]?.length ?? 0) > 0;
}

/** A big airport: many real routes (the open data's "large" label also covers small low-cost airports such as Memmingen). */
export const isBig = (world: EngineWorld, airport: Airport): boolean => (world.realAirlines?.routesAt(airport.id).length ?? 0) >= DEAL.routesFull;

/** A big airport's published scheme for a destination nobody flies from there yet (null when it has none). */
export function schemeFor(world: EngineWorld, state: GameState, airport: Airport, other: Airport): IncentiveTerms | null {
  if (!isBig(world, airport) || year(state.time) < SCHEME.from) return null;
  if ((slotAirport(airport.id)?.use ?? 0) >= SCHEME.fullSlots) return null;
  if (served(world, state, airport.id, other.id)) return null;
  return { kind: 'scheme', airportId: airport.id, otherId: other.id, years: SCHEME.off.length, off: [...SCHEME.off], marketingUsd: SCHEME.off.map(() => 0), minWeekly: SCHEME.minWeekly, payback: false };
}

/** How keen a smaller airport is to win routes (0 … 1; large airports 0: they have schemes). */
export function eagerness(world: EngineWorld, airport: Airport, t: SimTime): number {
  if (year(t) < DEAL.from || isBig(world, airport)) return 0;
  const routes = world.realAirlines?.routesAt(airport.id).length ?? 0;
  const base = DEAL.eager[airport.size === 'small' ? 'small' : 'medium'];
  return Math.min(1, base * Math.max(0, 1 - routes / DEAL.routesFull) * (0.7 + 0.6 * unit(`eager|${airport.id}`)));
}

/** The deal an airport would offer for a route (null = it says no, with the reason). */
export function dealFor(world: EngineWorld, state: GameState, airport: Airport, other: Airport): IncentiveTerms | { refused: NonNullable<IncentiveOffer['reason']> } {
  if (year(state.time) < DEAL.from) return { refused: 'era' };
  if (isBig(world, airport)) return { refused: 'big' };
  let e = eagerness(world, airport, state.time);
  if (served(world, state, airport.id, other.id)) e *= DEAL.servedFactor;
  if (e < DEAL.refuse) return { refused: 'notInterested' };
  const eu = euRules(airport, state.time);
  const years = eu ? DEAL.yearsEu : DEAL.years;
  const first = Math.min(eu ? DEAL.euCap : DEAL.cap, DEAL.offBase + DEAL.offK * e);
  const off = Array.from({ length: years }, (_, i) => Math.round(first * (1 - ((1 - DEAL.lastShare) * i) / Math.max(1, years - 1)) * 100) / 100);
  const mkt = Math.round(DEAL.marketingUsd * e * (eu ? DEAL.marketingEu : 1) * (cpiOf(year(state.time)) / cpiOf(2025)) * 100) / 100;
  const marketingUsd = off.map((_, i) => (i < DEAL.marketingYears ? mkt : 0));
  return { kind: 'deal', airportId: airport.id, otherId: other.id, years, off, marketingUsd, minWeekly: DEAL.minWeekly(e), payback: true };
}

const incentivesOfAirline = (airline: Airline): Incentives => (airline.incentives ??= { offers: [], contracts: [] });

/** Asks an airport for a deal on a route; the answer comes in 2–4 weeks. */
export function askIncentive(state: GameState, world: EngineWorld, airlineId: string, airportId: string, otherId: string, byHead = false): 'airlineUnknown' | 'airportUnknown' | 'alreadyAsked' | null {
  const airline = state.airlines[airlineId];
  if (!airline) return 'airlineUnknown';
  if (!world.airportById.get(airportId) || !world.airportById.get(otherId) || airportId === otherId) return 'airportUnknown';
  const inc = incentivesOfAirline(airline);
  const recent = inc.offers.find((o) => o.airportId === airportId && o.otherId === otherId && (o.status === 'asked' || (o.status === 'offered' && (o.validUntil ?? 0) > state.time) || state.time - o.askedAt < DEAL.askAgainDays * DAY));
  if (recent) return 'alreadyAsked';
  const [lo, hi] = DEAL.answerDays;
  const days = Math.round(lo + (hi - lo) * unit(`ask|${state.seed}|${airportId}|${otherId}|${state.time}`));
  const terms = { kind: 'deal' as const, airportId, otherId, years: 0, off: [], marketingUsd: [], minWeekly: 0, payback: true };
  inc.offers.push({ ...terms, id: nextId(state, 'INC'), askedAt: state.time, answerAt: startOfDay(state.time) + days * DAY, status: 'asked', ...(byHead ? { byHead } : {}) });
  return null;
}

/** The airport's answers arrive (daily). */
function answerOffers(state: GameState, world: EngineWorld, airline: Airline): void {
  const inc = airline.incentives;
  if (!inc) return;
  for (const o of inc.offers) {
    if (o.status !== 'asked' || o.answerAt > state.time) continue;
    const a = world.airportById.get(o.airportId);
    const b = world.airportById.get(o.otherId);
    if (!a || !b) continue;
    const d = dealFor(world, state, a, b);
    if ('refused' in d) {
      o.status = 'refused';
      o.reason = d.refused;
      postMessage(state, { airlineId: airline.id, kind: 'incentiveRefused', level: 'info', params: { airport: a.iata ?? a.id, other: b.iata ?? b.id, reason: d.refused } });
    } else {
      Object.assign(o, d, { status: 'offered', validUntil: state.time + DEAL.validDays * DAY });
      postMessage(state, { airlineId: airline.id, kind: 'incentiveOffer', level: 'normal', params: { airport: a.iata ?? a.id, other: b.iata ?? b.id, off: Math.round(d.off[0]! * 100), years: d.years, minWeekly: d.minWeekly, until: o.validUntil! } });
    }
  }
  // Old answers leave the list after a year.
  inc.offers = inc.offers.filter((o) => o.status === 'asked' || state.time - o.answerAt < YEAR);
}

/**
 * The airport pairs each airline flies, worked out once until the routes change (2026-12-20): every route forecast asks
 * about both its ends, and scanning all routes each time was a twentieth of a big airline's game day. Route ids are never
 * reused, so the number of routes and the newest id tell whether any were opened or closed; the day covers routes moved
 * to another airport.
 */
const flownCache = new WeakMap<GameState, { sig: string; pairs: Set<string> }>();
function flies(state: GameState, airlineId: string, a: string, b: string): boolean {
  const ids = Object.keys(state.routes);
  const sig = `${state.time}|${ids.length}|${ids[ids.length - 1] ?? ''}`;
  let hit = flownCache.get(state);
  if (hit?.sig !== sig) {
    const pairs = new Set<string>();
    for (const r of Object.values(state.routes)) if (!r.charter && !r.freight) pairs.add(`${r.airlineId}|${pairKey(r.originId, r.destinationId)}`);
    flownCache.set(state, (hit = { sig, pairs }));
  }
  return hit.pairs.has(`${airlineId}|${pairKey(a, b)}`);
}

/** What the route gets at an airport now (contracts in force; for a route not flown yet, what it would get). */
export function incentiveAt(state: GameState, world: EngineWorld, airline: Airline, airportId: string, otherId: string, t = state.time): IncentiveNow | null {
  const inc = airline.incentives;
  const c = inc?.contracts.find((x) => x.status === 'active' && x.airportId === airportId && x.otherId === otherId);
  if (c) {
    const i = Math.floor((t - c.start) / YEAR);
    if (i < 0 || i >= c.years) return null;
    return { off: c.off[i] ?? 0, perPaxUsd: c.marketingUsd[i] ?? 0 };
  }
  if (flies(state, airline.id, airportId, otherId)) return null;
  const terms = pending(state, world, airline, airportId, otherId);
  return terms ? { off: terms.off[0] ?? 0, perPaxUsd: terms.marketingUsd[0] ?? 0 } : null;
}

/** What opening the route would sign at an airport: an open offer, else the published scheme. */
export function pending(state: GameState, world: EngineWorld, airline: Airline, airportId: string, otherId: string): IncentiveTerms | null {
  const offer = airline.incentives?.offers.find((o) => o.status === 'offered' && (o.validUntil ?? 0) > state.time && o.airportId === airportId && o.otherId === otherId);
  if (offer) return offer;
  const a = world.airportById.get(airportId);
  const b = world.airportById.get(otherId);
  return a && b ? schemeFor(world, state, a, b) : null;
}

/** For the route model: incentives of this airline at an airport of a route (the player's airlines only). */
export function incentivesOf(state: GameState, world: EngineWorld, airline: Airline | undefined): { incentives?: (airportId: string, otherId: string) => IncentiveNow | null } {
  if (!airline || airline.controller !== 'human') return {};
  return { incentives: (a, b) => incentiveAt(state, world, airline, a, b) };
}

/** Opening a route signs what both ends offer. */
export function signIncentives(state: GameState, world: EngineWorld, route: Route): void {
  const airline = state.airlines[route.airlineId];
  if (!airline || route.charter || route.freight) return;
  for (const [x, y] of [[route.originId, route.destinationId], [route.destinationId, route.originId]] as const) {
    const terms = pending(state, world, airline, x, y);
    if (!terms) continue;
    const inc = incentivesOfAirline(airline);
    const { kind, airportId, otherId, years, off, marketingUsd, minWeekly, payback } = terms;
    const start = startOfDay(state.time);
    inc.contracts.push({ id: nextId(state, 'INC'), kind, airportId, otherId, years, off: [...off], marketingUsd: [...marketingUsd], minWeekly, payback, routeId: route.id, start, until: start + years * YEAR, receivedUsd: 0, strikes: 0, status: 'active' });
    const offer = inc.offers.find((o) => o.status === 'offered' && o.airportId === x && o.otherId === y);
    if (offer) offer.validUntil = state.time;
    const ap = world.airportById.get(x);
    postMessage(state, { airlineId: airline.id, kind: 'incentiveSigned', level: 'normal', params: { airport: ap?.iata ?? x, kind, off: Math.round((off[0] ?? 0) * 100), years, minWeekly } });
  }
}

/** What leaving now would cost: the received money for the years not flown (deals only), USD. */
export function paybackUsd(c: IncentiveContract, t: SimTime): number {
  if (!c.payback || c.status !== 'active') return 0;
  const left = Math.max(0, c.until - t) / (c.until - c.start);
  return Math.round(c.receivedUsd * left);
}

/** Ends a contract early: deals are paid back for the years not flown. */
function breakContract(state: GameState, world: EngineWorld, airline: Airline, c: IncentiveContract, why: 'closed' | 'tooFew'): void {
  const owed = paybackUsd(c, state.time);
  c.status = 'broken';
  const ap = world.airportById.get(c.airportId);
  let paid = 0;
  if (owed > 0) {
    paid = -book(state, airline.id, 'incentivePayback', money(-owed, 'USD')).amount;
    c.paidBackUsd = owed;
    const fin = state.finance[airline.id];
    if (fin) for (const p of [fin.week, fin.month]) p.lines.airport += paid;
  }
  postMessage(state, { airlineId: airline.id, kind: 'incentiveBroken', level: owed > 0 ? 'caution' : 'info', params: { airport: ap?.iata ?? c.airportId, why, amount: paid, currency: airline.currency } });
}

/** A closed route ends its contracts (called when the player closes a route). */
export function routeClosed(state: GameState, world: EngineWorld, routeId: string): void {
  for (const airline of Object.values(state.airlines)) {
    for (const c of airline.incentives?.contracts ?? []) if (c.status === 'active' && c.routeId === routeId) breakContract(state, world, airline, c, 'closed');
  }
}

/** The day's savings of a route (USD, by the airport giving them) go to its contracts. */
export function addReceived(state: GameState, airlineId: string, routeId: string, saved: Record<string, number>): void {
  const contracts = state.airlines[airlineId]?.incentives?.contracts;
  if (!contracts) return;
  for (const [airportId, usd] of Object.entries(saved)) {
    const c = contracts.find((x) => x.status === 'active' && x.routeId === routeId && x.airportId === airportId);
    if (c) c.receivedUsd += usd;
  }
}

/** Daily: answers arrive; Mondays: contracts checked (route gone or too few flights; term over). */
export function incentivesDailyStep(state: GameState, world: EngineWorld, monday: boolean): void {
  for (const airline of Object.values(state.airlines)) {
    if (!airline.incentives) continue;
    answerOffers(state, world, airline);
    if (!monday) continue;
    const last = state.finance[airline.id]?.history.at(-1);
    for (const c of airline.incentives.contracts) {
      if (c.status !== 'active') continue;
      if (state.time >= c.until) {
        c.status = 'ended';
        postMessage(state, { airlineId: airline.id, kind: 'incentiveEnded', level: 'info', params: { airport: world.airportById.get(c.airportId)?.iata ?? c.airportId } });
        continue;
      }
      const route = state.routes[c.routeId];
      if (!route) {
        breakContract(state, world, airline, c, 'closed');
        continue;
      }
      // Flights each way last week (seasonal routes resting, or only flying part of the week, aren't counted against it).
      const flights = (last?.routes[c.routeId]?.flights ?? 0) / 2;
      // A route just opened hasn't had its first full week yet (2026-12-24: a warning came right after signing).
      const resting = (route.season && !(inSeason(route.season, state.time - 8 * MINUTES_PER_DAY) && inSeason(route.season, state.time - MINUTES_PER_DAY))) || state.time - route.openedAt < 21 * MINUTES_PER_DAY;
      if (!resting && last && flights < c.minWeekly) {
        c.strikes += 1;
        if (c.strikes === 1) postMessage(state, { airlineId: airline.id, kind: 'incentiveWarning', level: 'caution', params: { airport: world.airportById.get(c.airportId)?.iata ?? c.airportId, minWeekly: c.minWeekly, flights: Math.round(flights * 10) / 10 } });
        if (c.strikes >= DEAL.strikesToBreak) breakContract(state, world, airline, c, 'tooFew');
      } else c.strikes = 0;
    }
  }
}

/** Low-cost rivals' liking for an airport when they look for new routes. */
export const rivalPull = (world: EngineWorld, airport: Airport, t: SimTime): number => 1 + RIVAL_PULL * eagerness(world, airport, t);
