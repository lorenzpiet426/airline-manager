// Business models (Phase 11.2): the player's nine levers (extras, sales channels, turnarounds, crew pay and hours, head
// office) and the model they add up to. The route model gets a context from them: extras per passenger, how holidaymakers
// and business travellers see the ticket price, distribution costs, how many business travellers find the airline,
// catering costs, reputation, deals at secondary airports. Changes take effect after realistic lead times; a whole model
// switch costs rebranding and needs the owners' consent. Airlines without a choice yet run the network way (as before).
import type { AircraftCategory } from '../data/aircraft';
import { TURNAROUND_MIN } from '../data/aircraft';
import {
  AGGRESSIVE_FEES,
  AGGRESSIVE_PENALTY,
  AIRPORT_DEAL,
  ANCILLARY_EUR,
  ANCILLARY_YEAR,
  CREW_HOURS,
  CREW_PAY,
  EXTRA_PENALTY,
  LEAD_DAYS,
  LEVER_VALUES,
  LEVERS,
  LONG_HAUL_ANCILLARY,
  MODELS,
  OVERHEAD,
  PAID_CATERING_COST,
  PRESETS,
  QUICK_TURN,
  REBRAND_USD,
  SALES,
  SEVERANCE_WEEKS,
  FEE_DISLIKE_BUSINESS,
  UNNOTICED_LEISURE,
  type Lever,
  type Levers,
  type ModelId,
} from '../data/businessModels';
import { homeCosts } from '../data/homeCosts';
import type { Airport } from '../data/types';
import { book, postMessage } from './core';
import { nearbyAirports, overheadPerDayUsd } from './economics';
import { priceLevelAt } from './era';
import { bookPnl } from './fleet';
import { money } from './money';
import type { Airline, BusinessSetup, GameState } from './state';
import { MINUTES_PER_DAY, simTime } from './time';
import type { EngineWorld } from './world';

/** The airline's setup (airlines that never chose run the network way). */
export const setupOf = (airline: Airline | undefined): BusinessSetup =>
  airline?.business ?? { model: 'network', levers: { ...PRESETS.network }, pending: [] };

/** The model the levers add up to: the one sharing the most levers (ties: the chosen model). */
export function effectiveModel(levers: Levers, chosen: ModelId = 'network'): ModelId {
  let best: ModelId = chosen;
  let bestScore = -1;
  for (const m of [chosen, ...MODELS.filter((x) => x !== chosen)]) {
    const score = LEVERS.filter((l) => PRESETS[m][l] === levers[l]).length;
    if (score > bestScore) {
      best = m;
      bestScore = score;
    }
  }
  return best;
}

// ─── What the route model needs ─────────────────────────────────────────────────

export interface ModelContext {
  /** Extras per passenger (USD), short and long haul. */
  ancillaryUsd: { short: number; long: number };
  /** Share of the extras each kind of traveller adds to the ticket price when comparing flights. */
  counted: { leisure: number; business: number };
  distribution: number;
  businessReach: number;
  /** Share of the connecting passengers the airline keeps (none sold through booking systems when it sells directly). */
  connections: number;
  /** Factor on economy catering costs. */
  cateringCost: number;
  /** Points off each passenger's product rating (paid extras). */
  experience: number;
  /** Share off airport charges and handling at an airport (deals at secondary airports). */
  airportDiscount: (airport: Airport) => number;
}

/** An airport near a much busier one (within 100 km: twice its real routes, e.g. Luton by Heathrow, Bratislava by
 * Vienna), or a medium-sized one: where low-cost airlines get deals. */
export function isSecondary(world: EngineWorld, a: Airport): boolean {
  if (a.size !== 'large') return a.size === 'medium';
  const routes = (x: Airport) => world.realAirlines?.routesAt(x.id).length ?? 0;
  const own = routes(a);
  return nearbyAirports(world, a).some((n) => n.airport.size === 'large' && routes(n.airport) >= 2 * Math.max(1, own));
}

const ancillaryEurNow = (levers: Levers) =>
  (levers.bag === 'paid' ? ANCILLARY_EUR.bag * (levers.fees === 'aggressive' ? AGGRESSIVE_FEES : 1) : 0) +
  (levers.seats === 'paid' ? ANCILLARY_EUR.seats * (levers.fees === 'aggressive' ? AGGRESSIVE_FEES : 1) : 0) +
  (levers.catering === 'paid' ? ANCILLARY_EUR.catering : 0) +
  (levers.sales === 'direct' ? ANCILLARY_EUR.direct : 0);

/** Cost of selling tickets as a share of revenue: by sales channel, dearer in some home countries (homeCosts.ts). */
export const salesCost = (world: EngineWorld, airline: Airline | undefined): number =>
  SALES[setupOf(airline).levers.sales].cost + homeCosts(airline && world.airportById.get(airline.hubId)?.country).selling;

/** The context for the airline's routes, or undefined for the network way with no changes (the model as before). */
export function modelContext(state: GameState, world: EngineWorld, airline: Airline | undefined): ModelContext | undefined {
  if (!airline?.business) return undefined;
  const { levers, model } = airline.business;
  const eurUsd = (state.fx.USD ?? 1) / (state.fx.EUR ?? 1);
  const level = priceLevelAt(state.time) / priceLevelAt(simTime(ANCILLARY_YEAR, 7, 1));
  const short = ancillaryEurNow(levers) * eurUsd * level;
  const paid = [levers.bag, levers.seats, levers.catering].filter((x) => x === 'paid').length;
  // The extra part of aggressive fees is seen by everybody (2026-12-12): travellers know ultra-low-cost airlines' fees
  // (bags dearer than the ticket), so they don't pay off at a network ticket price, only with a very low one.
  const total = ancillaryEurNow(levers);
  const surplus = levers.fees === 'aggressive' ? total - ancillaryEurNow({ ...levers, fees: 'normal' }) : 0;
  const leisureCounted = total > 0 ? ((1 - UNNOTICED_LEISURE) * (total - surplus) + surplus) / total : 1 - UNNOTICED_LEISURE;
  const deal = AIRPORT_DEAL[effectiveModel(levers, model)] ?? 0;
  const cache = new Map<string, number>();
  return {
    ancillaryUsd: { short, long: short * LONG_HAUL_ANCILLARY },
    counted: { leisure: leisureCounted, business: 1 + FEE_DISLIKE_BUSINESS },
    distribution: salesCost(world, airline),
    businessReach: SALES[levers.sales].businessReach,
    connections: SALES[levers.sales].connections,
    cateringCost: levers.catering === 'paid' ? PAID_CATERING_COST : 1,
    experience: paid * EXTRA_PENALTY + (levers.fees === 'aggressive' ? AGGRESSIVE_PENALTY : 0),
    airportDiscount: (a) => {
      if (!deal) return 0;
      let d = cache.get(a.id);
      if (d === undefined) cache.set(a.id, (d = isSecondary(world, a) ? deal : 0));
      return d;
    },
  };
}

/**
 * What a passenger's checked bag is worth on average (US$ of the day; 2026-12-22): the bag share of the extras an
 * average passenger buys (most take none, some pay the fee). A fare bucket with another bag rule than the airline's
 * moves its passengers' extras by this much, and travellers compare it as part of the price.
 */
export function bagValueUsd(state: GameState, airline: Airline | undefined, long: boolean): number {
  const levers = setupOf(airline).levers;
  const eurUsd = (state.fx.USD ?? 1) / (state.fx.EUR ?? 1);
  const level = priceLevelAt(state.time) / priceLevelAt(simTime(ANCILLARY_YEAR, 7, 1));
  return ANCILLARY_EUR.bag * (levers.fees === 'aggressive' ? AGGRESSIVE_FEES : 1) * eurUsd * level * (long ? LONG_HAUL_ANCILLARY : 1);
}

/** +1: the bucket's passengers pay for bags the airline otherwise includes; −1: the bucket includes them where the
 * airline charges; 0: as the airline's rule. */
export function bagShift(airline: Airline | undefined, bag: 'included' | 'paid' | undefined): number {
  if (!bag) return 0;
  const rule = setupOf(airline).levers.bag;
  return bag === rule ? 0 : bag === 'paid' ? 1 : -1;
}

// ─── Operations ─────────────────────────────────────────────────────────────────

/** Shortest turnaround the airline plans with. */
export function minTurn(state: GameState, airlineId: string | undefined, category: AircraftCategory): number {
  const levers = state.airlines[airlineId ?? '']?.business?.levers;
  return levers?.turnaround === 'quick' ? QUICK_TURN[category] : TURNAROUND_MIN[category];
}

export const crewPayFactor = (airline: Airline | undefined) => CREW_PAY[setupOf(airline).levers.crewPay];
export const crewHoursFactor = (airline: Airline | undefined) => CREW_HOURS[setupOf(airline).levers.crewHours];
export const overheadFactor = (airline: Airline | undefined) => OVERHEAD[setupOf(airline).levers.overhead];

// ─── Changes ────────────────────────────────────────────────────────────────────

export type BusinessError = 'leverInvalid' | 'modelInvalid' | 'ownerRefuses' | 'insufficientCash' | 'airlineUnknown';

const rank = <L extends Lever>(lever: L, value: Levers[L]) => (LEVER_VALUES[lever] as readonly string[]).indexOf(value as string);
/** Cutting (towards the low-cost end of a lever) takes the longer lead time. */
const leadDays = <L extends Lever>(lever: L, from: Levers[L], to: Levers[L]) => (rank(lever, to) > rank(lever, from) ? LEAD_DAYS[lever].down : LEAD_DAYS[lever].up);

function ensureSetup(airline: Airline): BusinessSetup {
  return (airline.business ??= { model: 'network', levers: { ...PRESETS.network }, pending: [] });
}

/** Weekly head-office cost (USD) at a lever value, for the severance of a cut. */
function overheadWeekUsd(state: GameState, world: EngineWorld, airline: Airline, value: Levers['overhead']): number {
  const hub = world.airportById.get(airline.hubId);
  const active = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'active').length;
  return hub ? overheadPerDayUsd(world, hub.country, active) * 7 * OVERHEAD[value] * priceLevelAt(state.time) : 0;
}

/** Plans one lever change (it takes effect after its lead time); a head-office cut pays severance now. */
export function setLever<L extends Lever>(state: GameState, world: EngineWorld, airlineId: string, lever: L, value: Levers[L]): BusinessError | null {
  const airline = state.airlines[airlineId];
  if (!airline) return 'airlineUnknown';
  if (!LEVERS.includes(lever) || !(LEVER_VALUES[lever] as readonly string[]).includes(value as string)) return 'leverInvalid';
  const setup = ensureSetup(airline);
  setup.pending = setup.pending.filter((p) => p.lever !== lever);
  const now = setup.levers[lever];
  if (now === value) return null;
  if (lever === 'overhead' && rank('overhead', value as Levers['overhead']) > rank('overhead', now as Levers['overhead'])) {
    const saving = overheadWeekUsd(state, world, airline, now as Levers['overhead']) - overheadWeekUsd(state, world, airline, value as Levers['overhead']);
    const severance = Math.max(0, saving * SEVERANCE_WEEKS);
    const cost = -book(state, airlineId, 'business', money(-Math.round(severance), 'USD')).amount;
    bookPnl(state, airlineId, 'overhead', cost);
  }
  let at = state.time + leadDays(lever, now, value) * MINUTES_PER_DAY;
  // Lower crew pay (2026-12-19): today's wage agreements set the pay until they end, and the unions take it badly.
  if (lever === 'crewPay' && rank('crewPay', value as Levers['crewPay']) > rank('crewPay', now as Levers['crewPay'])) {
    for (const g of Object.values(airline.labour ?? {})) {
      at = Math.max(at, g.until);
      g.mood = Math.max(-1, g.mood - PAY_CUT_MOOD);
    }
  }
  setup.pending.push({ lever, value: value as string, at });
  return null;
}

/** How much a planned pay cut sours the crews' mood (−1 … +1). */
const PAY_CUT_MOOD = 0.3;

/** Owners of a group or state airline don't let it become a low-cost or leisure airline (that's a subsidiary's job). */
export function ownerRefuses(airline: Airline, model: ModelId): boolean {
  const owners = airline.equity?.holders ?? [];
  const big = owners.some((h) => (h.kind === 'group' || h.kind === 'state') && h.shares * 2 > (airline.equity?.shares ?? 1));
  return big && (model === 'lowcost' || model === 'ultralowcost' || model === 'leisure');
}

/** Rebranding cost of a model switch (USD of the game's year). */
export function rebrandUsd(state: GameState, airline: Airline): number {
  const aircraft = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'active').length;
  return REBRAND_USD * Math.min(3, Math.max(0.5, Math.sqrt(aircraft / 25))) * priceLevelAt(state.time);
}

/** What switching to a model costs now (USD): rebranding plus the severance of a head-office cut. */
export function switchCostUsd(state: GameState, world: EngineWorld, airline: Airline, model: ModelId): number {
  const now = setupOf(airline).levers.overhead;
  const next = PRESETS[model].overhead;
  const severance = rank('overhead', next) > rank('overhead', now) ? Math.max(0, (overheadWeekUsd(state, world, airline, now) - overheadWeekUsd(state, world, airline, next)) * SEVERANCE_WEEKS) : 0;
  return rebrandUsd(state, airline) + severance;
}

/** The airline as it would be with another model's levers (for planners' sums; nothing changes). */
export const withModel = (airline: Airline, model: ModelId): Airline => ({ ...airline, business: { model, levers: { ...PRESETS[model] }, pending: [] } });

/** Switches to another model: every lever moves to the model's value (each after its lead time); rebranding is paid now. */
export function switchModel(state: GameState, world: EngineWorld, airlineId: string, model: ModelId): BusinessError | null {
  const airline = state.airlines[airlineId];
  if (!airline) return 'airlineUnknown';
  if (!MODELS.includes(model)) return 'modelInvalid';
  if (ownerRefuses(airline, model)) return 'ownerRefuses';
  const setup = ensureSetup(airline);
  if (setup.model === model) return null;
  const cost = rebrandUsd(state, airline);
  if (airline.cash.amount < cost * ((state.fx[airline.currency] ?? 1) / (state.fx.USD ?? 1))) return 'insufficientCash';
  const paid = -book(state, airlineId, 'business', money(-Math.round(cost), 'USD')).amount;
  bookPnl(state, airlineId, 'overhead', paid);
  setup.model = model;
  for (const lever of LEVERS) setLever(state, world, airlineId, lever, PRESETS[model][lever]);
  postMessage(state, { airlineId, kind: 'modelSwitch', level: 'info', params: { model } });
  return null;
}

/** A new airline's model (wizard): its levers from the start, no lead times or costs. */
export function startModel(airline: Airline, model: ModelId): void {
  airline.business = { model, levers: { ...PRESETS[model] }, pending: [] };
}

/** Every day: lever changes whose time has come take effect. */
export function businessDailyStep(state: GameState): void {
  for (const airline of Object.values(state.airlines)) {
    const setup = airline.business;
    if (!setup?.pending.length) continue;
    const due = setup.pending.filter((p) => p.at <= state.time);
    if (!due.length) continue;
    setup.pending = setup.pending.filter((p) => p.at > state.time);
    for (const p of due) (setup.levers as unknown as Record<string, string>)[p.lever] = p.value;
    postMessage(state, { airlineId: airline.id, kind: 'leverChanged', level: 'info', params: { levers: due.map((p) => p.lever).join(',') } });
  }
}
