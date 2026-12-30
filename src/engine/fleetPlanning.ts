// Fleet planning (head of fleet, 2026-12-06): which aircraft to get, how and when. The head looks for needs — full
// routes (more flights or a bigger aircraft), profitable new routes with no aircraft free, aircraft too big for their
// routes, aircraft to renew (old, or leases ending) — and weighs every way of meeting them: leasing, buying used or
// ordering new from the factory. Each option is tried on the game: the aircraft is put on the timetable it would fly
// (`tryPackage` checks turnarounds, slots and gates and scores the routes with their connections), its crews, ownership
// costs and — for a new licence family — type ratings and a spare-parts pool are counted. Only what the airline can
// afford with a cash reserve is proposed (weak ratings: leases only). A replacement is one decision: on arrival the new
// aircraft takes the old one's flights and the old one leaves. Aircraft for more flights or a new route are planned by
// the head of network when they arrive.
import { adviceUsd, inspected, lotsOf } from './auctions';
import { AUCTIONS } from '../data/auctions';
import { guaranteeHolds } from './payTalks';
import { leaning, leant } from './directions';
import { LEAN } from '../data/directions';
import { climateOf } from './climate';
import { crisisFreeze } from './crisis';
import { weeksFlown } from './weekReview';
import { BUSINESS_PLAN } from '../data/businessPlan';
import { growing, pursued } from './planGoals';
import { applyForRoutes, rightsAllow } from './trafficRights';
import { acmiContractOf, operatingDays, tripCosts } from './charter';
import { certified } from './group';
import { groupExtra } from './group';
import { AIRCRAFT_TYPES, getAircraftType, isFreighter, type AircraftCategory, type AircraftType } from '../data/aircraft';
import { familiesOf, familyShareUsdWeek, newFamilyUsdYear } from './fleetMix';
import { AGENCY_WEEKS, CREW_RESERVE, HIRE_WEEKS, PILOT_HOURS_YEAR, ratingFamily, TYPE_RATING_USD, TYPE_RATING_WEEKS } from '../data/crews';
import { newPriceUsd, OPTION_FEE_SHARE, PAYMENT_PLAN } from '../data/factory';
import { buildFuelFactor } from '../data/upgrades';
import { orderBlockIn } from './programmes';
import { FLEET_PLAN as P } from '../data/fleetPlanning';
import type { Airport } from '../data/types';
import { baseRight, BASE_RUN_USD_YEAR, BASE_SETUP_USD, stationOf, stationsOf } from './bases';
import { cityOf } from '../data/cityNames';
import { minTurn, overheadFactor, setupOf } from './businessModel';
import { cabinCode, standardCabin, totalSeats, type CabinLayout, type CabinStyle } from './cabins';
import { arrivingCabin, layoutsOf } from './layouts';
import { cabinChoices } from './product';
import { modelCabin, modelCabinStyle, modelDestinations, planOf, routePax } from './modelPlans';
import { PLAN_CHARTER_BID, PLAN_CHARTER_WIN, PLAN_CHARTERS_PER_AIRCRAFT, type Strategy } from '../data/modelPlans';
import type { Department } from '../data/managers';
import type { Command } from './commands';
import { postMessage } from './core';
import { creditView } from './debt';
import { overheadPerDayUsd, roundTripHours, demandSeason, routeWeek, totalCosts, WEEKLY_AVAILABLE_HOURS } from './economics';
import { priceLevelAt } from './era';
import { slotRoom } from './slots';
import { aircraftMarketValueUsd, dailyDepreciation, deliverySlots, disposeAircraft, earlyReturnFeeUsd, returnLeased } from './fleet';
import { distanceKm } from './geo';
import { groundContext } from './hub';
import { loyaltyPull } from './loyalty';
import { crewsFit, crewsReady, keepRoutes } from './routeStart';
import { comingDestinations, entryFares, headsOf, lightCopy, rivalsDefend, rivalsSettle, gauss, newRouteSpecs, noiseOf, openRouteIdea, propose, proposeChoice, routeOutlook, type ChoiceIdea } from './managers';
import { applyCommand, draftRoute } from './commands';
import { agencyQuota, bookAgency, crewCostPerBlockHourUsd, crewGaps, hiringQuota, pilotsForOneMore } from './crews';
import { modelContext } from './businessModel';
import { convert } from './money';
import { longDepartures } from './flightTimes';
import { outOfSeason } from './seasons';
import { applyPackage, fitsTimetable, preview, specsOf, tryPackage, type Package } from './networkPlanning';
import { aircraftHours, pairsOfAircraft, pairsOfRoute, tripShape, type FlightSpec } from './schedule';
import { plannedTransfers } from './transfers';
import { pnlCosts, type FleetReviewReport, type Aircraft, type AircraftPlan, type Airline, type GameState, type Manager, type PackagePart, type PlanReason, type Route, type AskReason } from './state';
import { addMonths, MINUTES_PER_DAY, simTime, startOfDay, toDate, yearOf, type SimTime } from './time';
import { DAYS_ALL, dayCount } from './timetable';
import { closureAt, conditionsOf } from './worldEvents';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
/** The aircraft being tried on the timetable (never saved: removed right after). */
const TEMP = '__plan';

export type Acquisition = 'lease' | 'buy' | 'order' | 'option' | 'auction';

/** One way to get an aircraft. */
interface FleetOption {
  how: Acquisition;
  type: AircraftType;
  seats: number;
  cabin: CabinLayout;
  builtYear: number;
  arrival: SimTime;
  /** Lease rent, or depreciation and cost of capital (USD a week). */
  weeklyUsd: number;
  /** Cash on signing (USD): lease deposit, purchase price, or deposit and pre-delivery payments due now. */
  upfrontUsd: number;
  /** Shown price: monthly rent (lease) or price (buy/order). */
  priceUsd: number;
  offerId?: string;
  /** A purchase option the airline holds. */
  optionId?: string;
  style?: CabinStyle;
  /** The cabin the head of product plans for a type without a standard layout. */
  fit?: { name: string; cabin: CabinLayout };
}

/** Something the fleet needs (one proposal at most per need). */
interface Need {
  key: string;
  reason: PlanReason;
  station: string;
  /** Aircraft to replace (bigger, smaller, renewal). */
  old?: Aircraft;
  route?: Route;
  /** Seats wanted, distance and runway to manage, category, and when the aircraft must arrive. */
  minSeats: number;
  maxSeats: number;
  rangeKm: number;
  runwayM: number;
  category?: AircraftCategory;
  from: SimTime;
  to: SimTime;
}

const usdToBook = (state: GameState, currency: string) => (state.fx[currency] ?? 1) / (state.fx.USD ?? 1);
/** Crews per block hour (USD) as the accounts pay them (crewCostPerBlockHourUsd, at the year's cost level); `hiring`:
 * crews still to be found and trained. */
const crewPerHour = (state: GameState, world: EngineWorld, airline: Airline, type: AircraftType, seats: number, cabin: CabinLayout, station: string, hiring = true) =>
  crewCostPerBlockHourUsd(world, airline, type, seats, cabin, station, undefined, hiring) * conditionsOf(state, world).levels.costs;
/** Owning: straight-line depreciation to the residual value over the rest of its life, plus the cost of capital. */
const ownWeeklyUsd = (price: number, age: number) => (price * P.capitalRate + (price * (1 - P.residual)) / Math.max(5, P.lifeYears - age)) / 52;

/** A route's load factor over the last weeks (null without enough history). */
function recentLoad(state: GameState, airline: Airline, routeId: string, weeks = 4): number | null {
  const rows = (state.finance[airline.id]?.history.slice(-weeks) ?? []).map((w) => w.routes[routeId]).filter((x) => !!x);
  if (rows.length < weeks) return null;
  const seats = rows.reduce((n, r) => n + r!.seats, 0);
  return seats > 0 ? rows.reduce((n, r) => n + r!.pax, 0) / seats : null;
}

/** An aircraft's load: its routes' load factors weighted by how many of its flight pairs each has. */
function aircraftLoad(state: GameState, airline: Airline, a: Aircraft): number | null {
  const pairs = pairsOfAircraft(state, a.id);
  let sum = 0;
  let n = 0;
  for (const p of pairs) {
    const lf = recentLoad(state, airline, p.routeId);
    if (lf === null) return null;
    sum += lf;
    n++;
  }
  return n ? sum / n : null;
}

/** What an aircraft the airline has costs a week to keep (USD): its rent, or depreciation and the capital in it. */
function keepWeeklyUsd(state: GameState, airline: Airline, a: Aircraft): number {
  if (a.lease) return (convert(a.lease.monthlyRent, 'USD', state.fx).amount * 12) / 52;
  if (a.owned) return dailyDepreciation(a.owned, state.time) * 7 / usdToBook(state, airline.currency) + (aircraftMarketValueUsd(a, state.time) * P.capitalRate) / 52;
  return 0;
}

/** The cabin style a new aircraft is ordered with: dense for low-cost and leisure airlines, two classes otherwise. */
const orderStyle = (airline: Airline, type: AircraftType): CabinStyle => modelCabinStyle(airline, type);

/**
 * The head of product's part of an aircraft (2026-12-24): a type without a standard cabin gets one before it is ordered —
 * the cabin that earns most on what the aircraft will fly, as the head of product sees it. It goes in before delivery.
 */
function withCabin(state: GameState, world: EngineWorld, airline: Airline, need: Need, w: Weighed, dests: Airport[]): Weighed {
  const head = headsOf(state, airline).product;
  const { o } = w;
  if (!head || layoutsOf(airline, o.type.id).length) return w;
  const sigma = noiseOf(head);
  const seen = (x: Weighed) => x.truth + gauss(`cabin|${airline.id}|${need.key}|${cabinCode(x.o.cabin)}`) * sigma * 0.05 * o.weeklyUsd;
  const choices = cabinChoices(airline, o.type);
  // The previous airline's cabin only where it suits this one (no business class at a low-cost airline).
  let best = choices.some((c) => cabinCode(c.cabin) === cabinCode(o.cabin)) ? w : null;
  for (const c of choices) {
    if (cabinCode(c.cabin) === cabinCode(o.cabin)) continue;
    const x = weigh(state, world, airline, need, { ...o, cabin: c.cabin, seats: totalSeats(c.cabin) }, dests);
    if (x && (!best || seen(x) > seen(best))) best = x;
  }
  if (!best) return w;
  const cabin = best.o.cabin;
  const name = choices.find((c) => cabinCode(c.cabin) === cabinCode(cabin))?.name ?? cabinCode(cabin);
  return { ...best, o: { ...best.o, fit: { name: `${o.type.name} ${name}`.slice(0, 30), cabin: best.o.cabin } } };
}

/** What an aircraft on its way would earn a week with this cabin on what it is planned for (USD; null: nothing found). */
export function plannedCabinWorth(state: GameState, world: EngineWorld, airline: Airline, a: Aircraft, cabin: CabinLayout): number | null {
  const type = getAircraftType(a.typeId);
  const station = world.airportById.get(a.plan?.station ?? stationOf(airline, a));
  if (!station) return null;
  const old = a.plan?.replaces ? state.aircraft[a.plan.replaces] : undefined;
  const o: FleetOption = { how: 'order', type, seats: totalSeats(cabin), cabin, builtYear: a.builtYear, arrival: a.deliveryAt, weeklyUsd: 0, upfrontUsd: 0, priceUsd: 0 };
  const need: Need = { key: `cabin|${a.id}`, reason: old ? 'renewal' : 'newRoute', station: station.id, ...(old ? { old } : {}), minSeats: 0, maxSeats: 1e9, rangeKm: 0, runwayM: 1e9, from: 0, to: Infinity };
  const planned = (a.plan?.destinations ?? []).map((d) => world.airportById.get(d)).filter((d): d is Airport => !!d);
  return weigh(state, world, airline, need, o, planned.length ? planned : destinationsFrom(state, world, airline, station))?.truth ?? null;
}

/** The ways to meet a need: lease offers, used aircraft for sale and factory orders that fit it. */
function optionsFor(state: GameState, airline: Airline, need: Need): FleetOption[] {
  const year = yearOf(state.time);
  // The business model's fleet (2026-12-09): the categories it flies (and those the airline already has); low-cost,
  // ultra-low-cost and leisure airlines stay with one aircraft family once they have one.
  const profile = planOf(airline);
  const own = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.id !== TEMP && !isFreighter(getAircraftType(a.typeId)));
  const ownCats = new Set(own.map((a) => getAircraftType(a.typeId).category));
  const ownFamilies = new Set(own.map((a) => ratingFamily(a.typeId)));
  // An established airline renews within its families (2026-12-25: Austrian's head of fleet bought 737s, Dash 8s and an A330
  // for an airline of A320s and 787s): no new category, and no second family where its own is still built.
  const established = own.length >= ESTABLISHED_FLEET;
  const stillBuilt = (category: AircraftCategory) => own.filter((a) => getAircraftType(a.typeId).category === category && !orderBlockIn(state, getAircraftType(a.typeId))).length >= 3;
  const inFleet = (type: AircraftType) => !established || ownFamilies.has(ratingFamily(type.id)) || (ownCats.has(type.category) && !stillBuilt(type.category));
  const modelFits = (type: AircraftType) =>
    inFleet(type) && (profile.categories.includes(type.category) || ownCats.has(type.category) || !!need.old) && (!profile.singleFamily || !ownFamilies.size || ownFamilies.has(ratingFamily(type.id)));
  // Long haul asked for by the business plan: a new kind of aircraft for the airline.
  const forLong = need.key === LONG_NEED;
  const fits = (type: AircraftType, seats: number, arrival: SimTime) =>
    !isFreighter(type) &&
    (forLong || modelFits(type)) &&
    (!need.category || type.category === need.category) &&
    seats >= need.minSeats &&
    seats <= need.maxSeats &&
    type.rangeKm * 0.9 >= need.rangeKm &&
    type.takeoffM <= need.runwayM &&
    arrival >= need.from &&
    arrival <= need.to;
  const arrivalIn = (days: number) => startOfDay(state.time) + days * DAY + 9 * 60;
  // Every aircraft counts with the cabin it will have on arrival: the type's standard layout where there is one.
  const arrives = (typeId: string, offered: CabinLayout) => {
    const cabin = arrivingCabin(airline, typeId, offered);
    return { cabin, seats: totalSeats(cabin) };
  };
  const leases: FleetOption[] = state.market.offers
    .filter((o) => o.expiresAt > state.time && !isFreighter(getAircraftType(o.typeId)))
    .map((o) => ({ ...o, ...arrives(o.typeId, o.cabin) }))
    .filter((o) => fits(getAircraftType(o.typeId), o.seats, arrivalIn(o.deliveryDays)))
    .map((o) => {
      const rent = convert(o.monthlyRent, 'USD', state.fx).amount;
      return { how: 'lease', type: getAircraftType(o.typeId), seats: o.seats, cabin: o.cabin, builtYear: o.builtYear, arrival: arrivalIn(o.deliveryDays), weeklyUsd: (rent * 12) / 52, upfrontUsd: convert(o.deposit, 'USD', state.fx).amount, priceUsd: rent, offerId: o.id };
    });
  const used: FleetOption[] = state.market.sales
    .filter((o) => o.expiresAt > state.time && !isFreighter(getAircraftType(o.typeId)))
    .map((o) => ({ ...o, ...arrives(o.typeId, o.cabin) }))
    .filter((o) => fits(getAircraftType(o.typeId), o.seats, arrivalIn(o.deliveryDays)))
    .map((o) => ({ how: 'buy', type: getAircraftType(o.typeId), seats: o.seats, cabin: o.cabin, builtYear: o.builtYear, arrival: arrivalIn(o.deliveryDays), weeklyUsd: ownWeeklyUsd(o.priceUsd, year - o.builtYear), upfrontUsd: o.priceUsd, priceUsd: o.priceUsd, offerId: o.id }));
  // Single aircraft coming to auction, at the most the head would bid (2026-12-30).
  const auctions: FleetOption[] = lotsOf(state)
    .filter((l) => l.count === 1 && !l.own && !l.bid && l.closesAt - state.time > 3 * DAY)
    .map((l) => ({ l, usd: adviceUsd(state, airline, l) ?? 0, ...arrives(l.typeId, l.cabin), arrival: startOfDay(l.closesAt) + l.deliveryDays * DAY + 9 * 60 }))
    .filter(({ l, usd, seats, arrival }) => usd > 0 && fits(getAircraftType(l.typeId), seats, arrival))
    .map(({ l, usd, seats, cabin, arrival }) => ({ how: 'auction', type: getAircraftType(l.typeId), seats, cabin, builtYear: l.builtYear, arrival, weeklyUsd: ownWeeklyUsd(usd * (1 + (inspected(l, state.time) ? 0 : AUCTIONS.repairUsual)), year - l.builtYear), upfrontUsd: usd, priceUsd: usd, offerId: l.id }));
  const orders: FleetOption[] = [];
  for (const type of AIRCRAFT_TYPES) {
    if (isFreighter(type) || orderBlockIn(state, type) || (need.category && type.category !== need.category)) continue;
    const style = orderStyle(airline, type);
    const cabin = arrivingCabin(airline, type.id, standardCabin(type, style));
    const seats = totalSeats(cabin);
    const arrival = deliverySlots(state, airline.id, type.id, 1)[0]!;
    if (!fits(type, seats, arrival)) continue;
    const price = newPriceUsd(type, 1, year);
    const dueNow = PAYMENT_PLAN.filter((p) => p.monthsBefore === 'signing' || (typeof p.monthsBefore === 'number' && addMonths(arrival, -p.monthsBefore) <= state.time)).reduce((n, p) => n + p.share, 0);
    orders.push({ how: 'order', type, seats, cabin, builtYear: yearOf(arrival), arrival, weeklyUsd: ownWeeklyUsd(price, 0), upfrontUsd: price * dueNow, priceUsd: price, style });
  }
  // Purchase options the airline holds: the agreed price and delivery position (the fee already counts as the deposit).
  const held: FleetOption[] = [];
  for (const po of airline.purchaseOptions ?? []) {
    const type = getAircraftType(po.typeId);
    const cabin = arrivingCabin(airline, type.id, standardCabin(type, po.cabin));
    const seats = totalSeats(cabin);
    if (po.deadline < state.time || !fits(type, seats, po.slotAt)) continue;
    const dueNow = PAYMENT_PLAN.filter((p) => typeof p.monthsBefore === 'number' && addMonths(po.slotAt, -p.monthsBefore) <= state.time).reduce((n, p) => n + p.share, 0);
    held.push({ how: 'option', type, seats, cabin, builtYear: yearOf(po.slotAt), arrival: po.slotAt, weeklyUsd: ownWeeklyUsd(po.priceUsd, 0), upfrontUsd: po.priceUsd * dueNow, priceUsd: po.priceUsd, optionId: po.id, style: po.cabin });
  }
  // A renewal is younger than what it replaces; for a young fleet only fairly new aircraft count (directions, 2026-12-24).
  const young = leaning(airline, 'fleet', 'young');
  const oldest = young ? LEAN.youngMaxAge / young : Infinity;
  const ageFits = (o: FleetOption) => year - o.builtYear <= oldest && !(need.reason === 'renewal' && need.old && o.builtYear <= need.old.builtYear);
  const best = (list: FleetOption[]) => list.filter(ageFits).sort((x, y) => x.weeklyUsd / x.seats - y.weeklyUsd / y.seats).slice(0, P.optionsPerKind);
  return [...best(held), ...best(leases), ...best(used), ...best(auctions).slice(0, 1), ...best(orders)];
}

/**
 * Lease and purchase compared (USD): what the aircraft costs over 5 and 10 years — rent, or the price less what it is
 * still worth plus the cost of the capital in it — and what an owned aircraft is worth after 10 years.
 */
function costOverYears(state: GameState, o: FleetOption): { cost5yUsd: number; cost10yUsd: number; valueEndUsd: number } {
  const over = (years: number) => {
    if (o.how === 'lease') return { cost: o.priceUsd * 12 * years, end: 0 };
    const end = aircraftMarketValueUsd({ typeId: o.type.id, builtYear: o.builtYear }, Math.max(o.arrival, state.time) + years * 365 * DAY);
    return { cost: o.priceUsd - end + P.capitalRate * years * ((o.priceUsd + end) / 2), end };
  };
  const five = over(5);
  const ten = over(10);
  return { cost5yUsd: Math.round(five.cost), cost10yUsd: Math.round(ten.cost), valueEndUsd: Math.round(ten.end) };
}

/** Options of the same aircraft type next to each other (lease and purchase side by side), best type first. */
function byType<T extends { forecastUsd: number | null; params: Record<string, string | number> }>(ideas: T[]): T[] {
  const best = new Map<string, number>();
  for (const i of ideas) best.set(String(i.params.type), Math.max(best.get(String(i.params.type)) ?? -Infinity, i.forecastUsd ?? 0));
  return [...ideas].sort((x, y) => best.get(String(y.params.type))! - best.get(String(x.params.type))! || String(x.params.type).localeCompare(String(y.params.type)) || (y.forecastUsd ?? 0) - (x.forecastUsd ?? 0));
}

/** Extra weekly cost of a licence family the airline doesn't fly yet (type ratings, spares, engineering). */
function familyExtraUsd(state: GameState, airline: Airline, type: AircraftType): number {
  const family = ratingFamily(type.id);
  if (Object.values(state.aircraft).some((a) => a.airlineId === airline.id && ratingFamily(a.typeId) === family)) return 0;
  const level = priceLevelAt(state.time);
  // Set-up (type ratings, tooling, first spares) over five years plus the family's yearly cost (as the accounts book it).
  return ((P.newFamilyPilots * TYPE_RATING_USD + P.newFamilySetupUsd) / (P.newFamilyYears * 52)) * level + newFamilyUsdYear(state, airline, type.id) / 52;
}

/** Runs `fn` with the option's aircraft added to the fleet (active, at the station), then takes it away again. */
function withTemp<T>(state: GameState, airline: Airline, o: FleetOption, station: string, fn: () => T): T {
  state.aircraft[TEMP] = {
    id: TEMP, typeId: o.type.id, airlineId: airline.id, registration: '—', builtYear: o.builtYear, seats: o.seats, cabin: o.cabin, status: 'active', deliveryAt: 0, locationId: station,
    ...(station !== airline.hubId ? { baseId: station } : {}),
  };
  // (Delivered long ago: the routes it takes over keep their passengers, no new-route ramp-up.)
  try {
    return fn();
  } finally {
    delete state.aircraft[TEMP];
  }
}

/** The routes an aircraft flies, with its flights handed to `to`. */
function handOver(state: GameState, from: string, to: string, type: AircraftType): Package {
  const pkg: Package = new Map();
  // A bigger aircraft needs longer on the ground at the destination.
  const ground = Math.ceil(minTurn(state, state.aircraft[from]?.airlineId, type.category) / 5) * 5;
  for (const routeId of new Set(pairsOfAircraft(state, from).map((p) => p.routeId))) {
    pkg.set(routeId, specsOf(state, routeId).map((s) => (s.aircraftId === from ? { ...s, aircraftId: to, groundMin: Math.max(s.groundMin, ground) } : s)));
  }
  return pkg;
}

/** Minutes a flight may move when a bigger aircraft takes over, and the share of flights that may drop out. */
const SWAP_SHIFTS = [0, 5, 10, 15, 20, 30, 40, 50, 60, -10, -20, -30, 75, 90, 120];
const SWAP_LOST = 0.2;
/** A stop at the destination from this long on (a night stop) gets shorter instead of moving the return as well. */
const LONG_STOP_MIN = 6 * 60;

/**
 * The flights of an aircraft handed to another one, moved by a few minutes where the new one needs longer on the ground
 * (2026-12-25: nine of eleven swaps of an Embraer for an A320 failed on five-minute overlaps, so both kept flying). A flight
 * that fits nowhere drops out, at most a fifth of them.
 */
export function swapPackage(state: GameState, world: EngineWorld, from: string, to: string, type: AircraftType): Package {
  const plain = handOver(state, from, to, type);
  if (!plain.size || fitsTimetable(state, world, plain)) return plain;
  const mine = [...plain].flatMap(([routeId, specs]) => specs.filter((s) => s.aircraftId === to).map((s) => ({ routeId, s }))).sort((x, y) => x.s.dep - y.s.dep);
  const days = mine.reduce((n, x) => n + dayCount(x.s.days), 0);
  // In the day's order, else the flights on most weekdays first, else the longest stops first (2026-12-29).
  const orders = [mine, [...mine].sort((x, y) => dayCount(y.s.days) - dayCount(x.s.days)), [...mine].sort((x, y) => y.s.groundMin - x.s.groundMin)];
  for (const order of orders) {
    const placed = placeInTurn(state, world, plain, to, order, SWAP_LOST * days);
    if (placed) return placed;
  }
  // Too much would be lost, or a route would end: as before (the swap is refused).
  return plain;
}

const moved = (s: FlightSpec, min: number): FlightSpec => ({ ...s, dep: s.dep + min, groundMin: s.groundMin >= LONG_STOP_MIN && min > 0 ? s.groundMin - min : s.groundMin });

function placeInTurn(state: GameState, world: EngineWorld, plain: Package, to: string, order: { routeId: string; s: FlightSpec }[], mayLose: number): Package | null {
  const placed: Package = new Map([...plain].map(([id, specs]) => [id, specs.filter((s) => s.aircraftId !== to)]));
  let lost = 0;
  for (const { routeId, s } of order) {
    const before = placed.get(routeId)!;
    const shift = SWAP_SHIFTS.find((min) => {
      const dep = s.dep + min;
      if (dep < 0 || dep >= 24 * 60) return false;
      return fitsTimetable(state, world, new Map([...placed].map(([id, specs]) => [id, id === routeId ? [...before, moved(s, min)] : specs])));
    });
    if (shift === undefined) {
      lost += dayCount(s.days);
      if (lost > mayLose) return null;
    } else placed.set(routeId, [...before, moved(s, shift)]);
  }
  return [...placed.values()].some((specs) => !specs.length) ? null : placed;
}

/** Shortest runway at the airports an aircraft flies to, and its longest route. */
function routeNeeds(state: GameState, world: EngineWorld, a: Aircraft): { km: number; runway: number } {
  let km = 0;
  let runway = Infinity;
  for (const p of pairsOfAircraft(state, a.id)) {
    const r = state.routes[p.routeId];
    if (!r) continue;
    km = Math.max(km, r.distanceKm);
    for (const id of [r.originId, r.destinationId]) runway = Math.min(runway, world.airportById.get(id)?.longestRunwayM ?? Infinity);
  }
  return { km, runway: Number.isFinite(runway) ? runway : 4000 };
}

// ─── Finding the needs ──────────────────────────────────────────────────────────

/** Weeks of results a fleet head looks at before adding aircraft. */
const EARNING_WEEKS = 8;
/** From this many aircraft an airline counts as established: judged on a whole year. */
const ESTABLISHED_FLEET = 10;
/** A replacement of another type waits at most this long for its crews. */
const REPLACE_WAIT_DAYS = 90;

/** The airline made money over the last weeks (all costs; a young airline with fewer weeks: not yet). */
export function earning(state: GameState, airline: Airline): boolean {
  if (crisisFreeze(airline)) return false;
  const weeks = state.finance[airline.id]?.history.slice(-EARNING_WEEKS) ?? [];
  if (weeks.length < EARNING_WEEKS) return false;
  const result = (list: typeof weeks) => list.reduce((n, w) => n + w.lines.revenue - pnlCosts(w.lines), 0);
  if (result(weeks) <= 0) return false;
  // An established airline must have earned money over a whole year (2026-12-24: every airline does well in summer, so
  // loss-making ones grew each year); a small one grows out of its fixed costs.
  const year = state.finance[airline.id]!.history.slice(-52);
  const fleet = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'active').length;
  // A business plan that asks for growth is the CEO's word: eight good weeks are enough then (2026-12-27).
  return fleet < ESTABLISHED_FLEET || year.length < 26 || growing(airline) || result(year) > 0;
}

/** A start-up may grow while it loses money (play-test, 2026-12-29): one or two aircraft can't pay for a head office, so
 * real ones plan their first years with investors' money (Flyr: eight aircraft in year one, break-even in year two).
 * Its flights must earn more than they and their aircraft cost, and the cash must last over a year at today's loss. */
export function mayGrow(state: GameState, airline: Airline): boolean {
  if (earning(state, airline)) return true;
  if (crisisFreeze(airline)) return false;
  const weeks = state.finance[airline.id]?.history.slice(-EARNING_WEEKS) ?? [];
  const fleet = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'active').length;
  if (fleet >= ESTABLISHED_FLEET || weeks.length < EARNING_WEEKS || weeksFlown(state, airline.id) < EARNING_WEEKS) return false;
  const sum = (f: (w: (typeof weeks)[number]) => number) => weeks.reduce((n, w) => n + f(w), 0) / weeks.length;
  const loss = -sum((w) => w.lines.revenue - pnlCosts(w.lines));
  // (Without the interest the start capital earns in the bank: a negative cost.)
  return sum((w) => w.lines.overhead + (w.lines.interest ?? 0)) - loss > RAMP_MARGIN * sum((w) => w.lines.revenue) && airline.cash.amount > RAMP_CASH_WEEKS * loss;
}
/** Share of the revenue the flights must leave before the head office, and weeks the cash must last. */
const RAMP_MARGIN = 0.03;
const RAMP_CASH_WEEKS = 60;

/** The head of network looked for more work for this aircraft lately and found nothing that pays. */
const nothingToAdd = (state: GameState, airline: Airline, a: Aircraft): boolean =>
  Object.entries(airline.mgmt?.reviewed ?? {}).some(([k, at]) => k.startsWith(`idle|${a.id}|`) && state.time - at <= 60 * DAY);

/** When aircraft are replaced: earlier with a young fleet asked for, later with a cheap one (directions, 2026-12-24). */
const renewal = (airline: Airline) => {
  const by = leant(airline, 'fleet', 0, { young: -LEAN.renewYears, cheap: LEAN.renewYears });
  return { renewAge: P.renewAge + by, leaseOldAge: P.leaseOldAge + by };
};
/** What a head told so sees in an aircraft beyond the forecast (USD a week): each year of age counts against it, or for
 * a cheap fleet its weekly cost once more in part. */
const fleetLean = (airline: Airline, state: GameState, o: FleetOption): number =>
  -leaning(airline, 'fleet', 'young') * LEAN.ageWeight * Math.max(0, yearOf(state.time) - o.builtYear) * o.weeklyUsd - leaning(airline, 'fleet', 'cheap') * 0.15 * o.weeklyUsd;

/** Average hours a week (share of the possible) a fleet should reach before it keeps its size; modelled on what network
 * airlines fly: about 13–14 h a day long haul, 9 h short haul. */
const FULL_WORK: Readonly<Record<AircraftCategory, number>> = { widebody: 0.6, narrowbody: 0.5, regional: 0.45, turboprop: 0.45 };
const KEEP = 'keep|';
/** An aircraft whose flights the others couldn't take over is left alone this long. */
const KEEP_DAYS = 365;
/** Aircraft of a size an airline keeps at least before it looks for a surplus. */
const SURPLUS_MIN_FLEET = 5;

const workers = (state: GameState, airline: Airline, category: AircraftCategory): Aircraft[] =>
  Object.values(state.aircraft).filter(
    (a) => a.airlineId === airline.id && a.status === 'active' && a.id !== TEMP && !a.spare && !acmiContractOf(state, a.id) && !isFreighter(getAircraftType(a.typeId)) && getAircraftType(a.typeId).category === category,
  );

/** Could the airline fly its timetable of this aircraft size with one aircraft less and still have room (the busier season)? */
export function surplusOf(state: GameState, airline: Airline, category: AircraftCategory): boolean {
  if (state.options.scheduling !== 'detailed') return false;
  const fleet = workers(state, airline, category);
  if (fleet.length < SURPLUS_MIN_FLEET) return false;
  const hours = Math.max(...(['summer', 'winter'] as const).map((kind) => fleet.reduce((n, a) => n + aircraftHours(state, a.id, undefined, { kind }), 0)));
  return hours <= (fleet.length - 1) * FULL_WORK[category] * WEEKLY_AVAILABLE_HOURS[category];
}

/** An aircraft of this size without any flights (not away for the winter or just arrived): it takes over flights before another is bought. */
const emptyOne = (state: GameState, airline: Airline, category: AircraftCategory): boolean =>
  state.options.scheduling === 'detailed' && workers(state, airline, category).some((a) => !a.winter && !a.plan && state.time - a.deliveryAt > 28 * DAY && !pairsOfAircraft(state, a.id).length);

/** An aircraft's flights shared out among the others of its size at its station, as whole flights or day by day; null when
 * one finds no place. Same family first (its crews are there). */
export function shareOut(state: GameState, world: EngineWorld, airline: Airline, a: Aircraft): Package | null {
  const type = getAircraftType(a.typeId);
  const station = stationOf(airline, a);
  const receivers = workers(state, airline, type.category)
    .filter((x) => x.id !== a.id && stationOf(airline, x) === station && !x.winter && x.seats >= a.seats * 0.75)
    .sort((x, y) => Number(ratingFamily(y.typeId) === ratingFamily(a.typeId)) - Number(ratingFamily(x.typeId) === ratingFamily(a.typeId)) || aircraftHours(state, x.id) - aircraftHours(state, y.id));
  const mine = pairsOfAircraft(state, a.id);
  if (!mine.length || mine.some((p) => state.routes[p.routeId]?.charter || state.routes[p.routeId]?.freight)) return null;
  const placed: Package = new Map([...new Set(mine.map((p) => p.routeId))].map((id) => [id, specsOf(state, id).filter((s) => s.aircraftId !== a.id)]));
  const place = (routeId: string, s: ReturnType<typeof specsOf>[number]): boolean => {
    const route = state.routes[routeId]!;
    const runway = Math.min(...[route.originId, route.destinationId].map((id) => world.airportById.get(id)?.longestRunwayM ?? 4000));
    for (const x of receivers) {
      const t = getAircraftType(x.typeId);
      if (route.distanceKm > t.rangeKm * 0.9 || t.takeoffM > runway) continue;
      const groundMin = Math.max(s.groundMin, minTurn(state, airline.id, t.category));
      for (const min of SWAP_SHIFTS) {
        const dep = s.dep + min;
        if (dep < 0 || dep >= 24 * 60) continue;
        const next = [...placed.get(routeId)!, { ...s, aircraftId: x.id, dep, groundMin }];
        if (!fitsTimetable(state, world, new Map([...placed].map(([id, specs]) => [id, id === routeId ? next : specs])))) continue;
        placed.set(routeId, next);
        return true;
      }
    }
    return false;
  };
  for (const { routeId, s } of [...placed.keys()].flatMap((routeId) => specsOf(state, routeId).filter((s) => s.aircraftId === a.id).map((s) => ({ routeId, s })))) {
    if (place(routeId, s)) continue;
    // Day by day, each to whoever has time (the first keeps the flight's number).
    let first = true;
    for (let day = 0; day < 7; day++) {
      if (!(s.days & (1 << day))) continue;
      const { id, ...rest } = s;
      if (!place(routeId, { ...rest, ...(first && id ? { id } : {}), days: 1 << day })) return null;
      first = false;
    }
  }
  return placed;
}

/** Months (0 = January) in which a surplus is looked for: from May the summer timetable shows what the year needs. */
const RETIRE_MONTHS = [4, 5, 6, 7, 8, 9, 10];
const RETIRE_TRIES = 6;

/**
 * More aircraft than work (2026-12-25): the oldest owned aircraft of that size hands its flights to the others and is sold,
 * one a month at most per size, as airlines do when new aircraft have come on top of the old ones.
 */
export function retireReview(state: GameState, world: EngineWorld, airline: Airline): void {
  if (crisisFreeze(airline)) return;
  if (!RETIRE_MONTHS.includes(toDate(state.time).getUTCMonth())) return;
  const mg = airline.mgmt!;
  for (const category of ['widebody', 'narrowbody', 'regional', 'turboprop'] as AircraftCategory[]) {
    if (!surplusOf(state, airline, category)) continue;
    // Aircraft standing without any flights go first (the idle rule sells them).
    const fleet = workers(state, airline, category);
    if (fleet.some((a) => !pairsOfAircraft(state, a.id).length)) continue;
    const old = fleet
      // Not below the fleet promised to a union (2026-12-27).
      .filter((a) => !guaranteeHolds(state, world, airline, a.id))
      .filter((a) => a.owned && !a.winter && !((a.maint?.inCheck?.until ?? 0) > state.time) && !((a.refitUntil ?? 0) > state.time) && !Object.values(state.aircraft).some((x) => x.plan?.replaces === a.id))
      .filter((a) => !(state.time - (mg.reviewed[`${KEEP}${a.id}`] ?? -Infinity) < KEEP_DAYS * DAY))
      .sort((x, y) => x.builtYear - y.builtYear || aircraftHours(state, x.id) - aircraftHours(state, y.id))
      .slice(0, RETIRE_TRIES);
    for (const a of old) {
      const pkg = shareOut(state, world, airline, a);
      const gain = pkg && tryPackage(state, world, airline, pkg);
      const usd = 1 / ((state.fx[airline.currency] ?? 1) / (state.fx.USD ?? 1));
      const saved = a.owned ? idleCostUsdWeek(state, a, a.owned, usd) : 0;
      if (!pkg || gain === null || gain + saved <= 0) {
        mg.reviewed[`${KEEP}${a.id}`] = state.time;
        continue;
      }
      propose(state, world, airline, 'fleet', {
        kind: 'retireAircraft',
        target: `aircraft|${a.id}`,
        params: { registration: a.registration, type: getAircraftType(a.typeId).name, age: yearOf(state.time) - a.builtYear, price: `US$ ${((aircraftMarketValueUsd(a, state.time) * 0.97) / 1e6).toFixed(1)} m` },
        changes: preview(state, world, airline, pkg),
        command: {
          type: 'ApplyPlan',
          airlineId: airline.id,
          payload: {
            commands: [
              { type: 'UpdateTimetable', airlineId: airline.id, payload: { routes: [...pkg].map(([routeId, flights]) => ({ routeId, flights })) } },
              { type: 'SellAircraft', airlineId: airline.id, payload: { aircraftId: a.id } },
            ],
          },
        },
        forecastUsd: Math.round(gain + saved),
        actualUsd: Math.round(gain + saved),
      });
      break;
    }
  }
}

/** What an owned aircraft costs a week just by being there: its loss of value, the money tied up and insurance (8 % a year),
 * parking and storage care (modelled). */
export function idleCostUsdWeek(state: GameState, a: Aircraft, owned: NonNullable<Aircraft['owned']>, usdPerBook: number): number {
  const wide = getAircraftType(a.typeId).category === 'widebody';
  return dailyDepreciation(owned, state.time) * 7 * usdPerBook + (aircraftMarketValueUsd(a, state.time) * 0.08) / 52 + (wide ? 3500 : 1500) * priceLevelAt(state.time);
}

/** The aircraft the plan's long-haul routes need (key of the need, range in km). */
const LONG_NEED = 'newRoute|longHaul';
const LONG_RANGE_KM = 6000;

function findNeeds(state: GameState, world: EngineWorld, airline: Airline): Need[] {
  const fleet = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && !isFreighter(getAircraftType(a.typeId)));
  const active = fleet.filter((a) => a.status === 'active' && a.id !== TEMP);
  const replacing = new Set(fleet.map((a) => a.plan?.replaces).filter((x): x is string => !!x));
  // One aircraft at a time, or as many as the business plan still needs, up to a quarter of the fleet (2026-12-27).
  // Only those arriving in the next months: a factory order for years ahead had stopped every new aircraft until then
  // (2026-12-28: a Porto start-up with 88 % full aircraft got no proposal from spring on, its order was for 2032).
  const goal = pursued(airline, 'fleet');
  const soonHere = (a: Aircraft) => a.status === 'active' || a.deliveryAt - state.time <= P.growthDays * DAY;
  const onTheWay = fleet.filter((a) => a.status === 'delivering' && soonHere(a) && a.plan && !a.plan.replaces).length;
  const wanted = (goal?.target ?? 0) - fleet.filter(soonHere).length;
  const growthComing = onTheWay > 0 && !(wanted > 0 && onTheWay < Math.max(1, Math.round(BUSINESS_PLAN.comingShare * active.length)));
  const idle = active.some((a) => !pairsOfAircraft(state, a.id).length && !acmiContractOf(state, a.id) && !a.spare);
  // Also one with a few hours left that nobody finds work for: gaps too short for another round trip (2026-12-29: a Munich
  // start-up's only aircraft stood at 69.8 % for three years, so a second one was never looked at).
  const busy = (a: Aircraft) => {
    const share = aircraftHours(state, a.id) / WEEKLY_AVAILABLE_HOURS[getAircraftType(a.typeId).category];
    return share >= P.busyShare || (share >= P.busyShareFull && nothingToAdd(state, airline, a));
  };
  const soon = { from: state.time, to: state.time + P.growthDays * DAY };
  const needs: Need[] = [];
  const families = familiesOf(state, airline);
  const { renewAge, leaseOldAge } = renewal(airline);

  for (const a of active) {
    if (replacing.has(a.id) || !pairsOfAircraft(state, a.id).length) continue;
    const type = getAircraftType(a.typeId);
    // More aircraft of this size than work: none is replaced or resized until the surplus is gone, except one whose flights the
    // others can't take over (2026-12-25: Austrian bought a 787 while three long-haul aircraft had next to no work).
    if ((surplusOf(state, airline, type.category) || emptyOne(state, airline, type.category)) && state.time - (airline.mgmt?.reviewed[`${KEEP}${a.id}`] ?? -Infinity) > KEEP_DAYS * DAY) continue;
    const { km, runway } = routeNeeds(state, world, a);
    const base = { station: stationOf(airline, a), old: a, rangeKm: km, runwayM: runway };
    // Renewal: owned aircraft reaching their age limit (orders years ahead), leases ending.
    const age = yearOf(state.time) - a.builtYear;
    if (a.owned && age >= renewAge - P.renewLookYears) {
      const by = Math.max(state.time + 120 * DAY, simTime(a.builtYear + renewAge, 7, 1));
      // Due within a year (or overdue): it keeps flying until the new one comes, also from a factory order years ahead.
      const to = by <= state.time + 365 * DAY ? state.time + P.renewLookYears * 365 * DAY : by + 60 * DAY;
      needs.push({ ...base, key: `renew|${a.id}`, reason: 'renewal', minSeats: a.seats * 0.8, maxSeats: a.seats * 1.25, from: Math.min(by - 365 * DAY, state.time), to });
    } else if (a.lease && !a.lease.summer && age >= leaseOldAge) {
      // Around the end of its lease or later: it stays until the new one comes (fleetReview extends it that long).
      needs.push({ ...base, key: `renew|${a.id}`, reason: 'renewal', minSeats: a.seats * 0.8, maxSeats: a.seats * 1.25, from: a.lease.endAt - P.leaseEarlyDays * DAY, to: state.time + P.renewLookYears * 365 * DAY });
    } else if (a.lease && a.lease.endAt - state.time <= P.leaseLookDays * DAY && (age >= 15 || (type.built[1] !== null && type.built[1] < yearOf(state.time)))) {
      const by = a.lease.endAt;
      needs.push({ ...base, key: `renew|${a.id}`, reason: 'renewal', minSeats: a.seats * 0.8, maxSeats: a.seats * 1.25, from: by - P.leaseEarlyDays * DAY, to: by });
    }
    // A few aircraft of a family the airline otherwise doesn't need: replaced by its main family of that size, so the
    // family's spares, engineering and pilot pool go (2026-12-13).
    const fam = families.find((f) => f.family === ratingFamily(a.typeId));
    if (fam && !fam.main && fam.count <= P.oddFamilyMax && families.some((f) => f.family !== fam.family && f.category === type.category && f.count > fam.count) && !needs.some((n) => n.key === `renew|${a.id}`))
      needs.push({ ...base, key: `common|${a.id}`, reason: 'commonality', category: type.category, minSeats: a.seats * 0.8, maxSeats: a.seats * 1.3, from: state.time, to: state.time + 540 * DAY });
    // Too full or too empty for its routes: a bigger or smaller aircraft takes its flights.
    const lf = aircraftLoad(state, airline, a);
    if (lf !== null && lf >= P.fullLoad && !growthComing) needs.push({ ...base, key: `bigger|${a.id}`, reason: 'bigger', category: type.category, minSeats: a.seats * 1.15, maxSeats: a.seats * 1.8, ...soon });
    if (lf !== null && lf <= P.emptyLoad) needs.push({ ...base, key: `smaller|${a.id}`, reason: 'smaller', minSeats: Math.max(19, a.seats * 0.4), maxSeats: a.seats * 0.85, ...soon });
  }

  // Growth: only when no aircraft stands idle and none is already coming for growth.
  // Growth only while the airline makes money (the last eight weeks, after all costs): a loss-making airline fixes its
  // network before it adds aircraft (2026-12-08). Replacements and resizing go on.
  if (!idle && !growthComing && mayGrow(state, airline)) {
    // Full routes whose aircraft are all busy: another aircraft for more flights.
    for (const route of Object.values(state.routes)) {
      if (route.airlineId !== airline.id || route.charter || route.freight) continue;
      const lf = recentLoad(state, airline, route.id);
      const ac = [...new Set(pairsOfRoute(state, route.id).map((p) => p.aircraftId))].map((id) => state.aircraft[id]).filter((x): x is Aircraft => !!x);
      if (lf === null || lf < P.fullLoad || !ac.length || !ac.every(busy)) continue;
      const ref = ac[0]!;
      const runway = Math.min(...[route.originId, route.destinationId].map((id) => world.airportById.get(id)?.longestRunwayM ?? 4000));
      needs.push({ key: `more|${route.id}`, reason: 'more', station: route.originId, route, category: getAircraftType(ref.typeId).category, minSeats: ref.seats * 0.75, maxSeats: ref.seats * 1.35, rangeKm: route.distanceKm, runwayM: runway, ...soon });
    }
    // The fleet is busy: an aircraft for the best new route (per category the airline flies, from the hub and from each
    // base with aircraft: 2026-12-20, a São Paulo start-up's only aircraft flew from its Salvador base, full and
    // profitable for a year, and no second one was ever looked for).
    for (const stn of [airline.hubId, ...(airline.bases ?? []).map((b) => b.airportId)]) {
      for (const cat of new Set(active.map((a) => getAircraftType(a.typeId).category))) {
        const own = active.filter((a) => getAircraftType(a.typeId).category === cat && stationOf(airline, a) === stn);
        // Told to grow the fleet, most of them busy is enough.
        if (!own.length || (wanted > 0 ? own.filter(busy).length < 0.7 * own.length : !own.every(busy))) continue;
        const seats = own.reduce((n, a) => n + a.seats, 0) / own.length;
        needs.push({ key: `newRoute|${cat}${stn === airline.hubId ? '' : `|${stn}`}`, reason: 'newRoute', station: stn, category: cat, minSeats: seats * 0.7, maxSeats: seats * 1.35, rangeKm: 300, runwayM: 4000, ...soon });
      }
    }
  }
  // The business plan asks for long-haul routes and nothing in the fleet flies that far with time to spare (2026-12-27).
  if (pursued(airline, 'longHaul') && earning(state, airline) && !fleet.some((a) => getAircraftType(a.typeId).rangeKm * 0.9 >= LONG_RANGE_KM && ((a.status === 'delivering' && !a.plan?.replaces && a.deliveryAt <= soon.to) || (a.status === 'active' && !busy(a)))))
    needs.push({ key: LONG_NEED, reason: 'newRoute', station: airline.hubId, minSeats: 150, maxSeats: 420, rangeKm: LONG_RANGE_KM, runwayM: world.airportById.get(airline.hubId)?.longestRunwayM ?? 4000, ...soon });
  // Most urgent first: renewals by date, then resizing and growth.
  const order: Record<PlanReason, number> = { renewal: 0, bigger: 1, more: 2, newRoute: 3, growth: 3, startup: 3, smaller: 4, commonality: 5 };
  return needs.sort((x, y) => order[x.reason] - order[y.reason] || x.to - y.to);
}

// ─── Weighing an option ─────────────────────────────────────────────────────────

/** How a whole year compares with this week for these routes' travellers (a gain measured now, scaled to the year). */
function yearFactor(state: GameState, world: EngineWorld, routeIds: Iterable<string>): number {
  const now = toDate(state.time);
  let sum = 0;
  let n = 0;
  for (const id of routeIds) {
    const r = state.routes[id];
    const a = r && world.airportById.get(r.originId);
    const b = r && world.airportById.get(r.destinationId);
    if (!a || !b) continue;
    let year = 0;
    for (let m = 0; m < 12; m++) year += demandSeason(world, a, b, 0.3, new Date(Date.UTC(now.getUTCFullYear(), m, 15))) / 12;
    sum += year / Math.max(0.3, demandSeason(world, a, b, 0.3, now));
    n++;
  }
  return n ? sum / n : 1;
}

/** Weeks of the year a seasonal route flies (summer ≈ 7 months, winter ≈ 5). */
const SEASON_SHARE = { summer: 214 / 365, winter: 151 / 365 } as const;
type SeasonKind = 'summer' | 'winter';
/** A route's value a week averaged over the year (USD, planners' prudence) from its January and July margins: all year,
 * or only in the summer or the winter (2026-12-10). */
function seasonScore([jan, jul]: [number, number], season?: SeasonKind, prudence: number = P.newRoutePrudence): number {
  const v = season === 'summer' ? jul * SEASON_SHARE.summer : season === 'winter' ? jan * SEASON_SHARE.winter : (jan + jul) / 2;
  return v > 0 ? v * prudence : v;
}

/** A new route's margin (USD a week, after route costs and crews) in a January and a July week of the coming year. */
function routeSeasonMargins(state: GameState, world: EngineWorld, airline: Airline, o: FleetOption, station: Airport, d: Airport, freq: number, fare = 1): [number, number] | null {
  const km = distanceKm(station, d);
  if (km > o.type.rangeKm * 0.9 || d.longestRunwayM < o.type.takeoffM || freq < 1) return null;
  const conditions = conditionsOf(state, world);
  const loyalty = loyaltyPull(state, airline);
  const model = modelContext(state, world, airline);
  const ground = groundContext(state, world, airline.id);
  const rep = state.reputation[airline.id];
  const y = toDate(state.time + 180 * DAY).getUTCFullYear();
  const anticipate = rivalsSettle(state, world, airline);
  const anticipateWeekly = rivalsDefend(state, world, airline);
  // Travellers changing planes at the station onto the new route (from the airline's other routes and partners).
  const connecting = plannedTransfers(world, state, airline.id, station.id, d.id, freq);
  const gross: number[] = [];
  for (const date of [new Date(Date.UTC(y, 0, 15)), new Date(Date.UTC(y, 6, 15))]) {
    const w = routeWeek(world, station, d, { type: o.type, seats: o.seats, cabin: o.cabin, frequency: freq, fareFactor: fare, ageYears: Math.max(0, yearOf(state.time) - o.builtYear), rampUp: 1 }, date, {
      ai: state.ai,
      conditions,
      checksSeparate: true,
      ...(loyalty ? { loyalty } : {}),
      ...(model ? { model } : {}),
      ...climateOf(state, airline, world),
      ...(ground ? { ground } : {}),
      ...groupExtra(state, world, airline.id, station.id, d.id),
      // Rivals answer the entry fare (low-cost airlines go below it, network airlines follow most of the way).
      anticipate,
      anticipateWeekly,
      ...(connecting ? { transfer: connecting } : {}),
      brand: rep ? { reputation: rep.score, awareness: rep.awareness } : undefined,
    });
    gross.push(w.revenue - totalCosts(w.costs));
  }
  const crews = crewPerHour(state, world, airline, o.type, o.seats, o.cabin, station.id) * roundTripHours(o.type, km) * freq;
  return [gross[0]! - crews, gross[1]! - crews];
}

/** Round trips a week an aircraft can fly to a destination with `hours` of its week (at most twice a day). */
const roundTrips = (o: FleetOption, station: Airport, d: Airport, hours: number) => Math.min(14, Math.floor(hours / roundTripHours(o.type, distanceKm(station, d))));

/** Frequencies planners try for a new route (round trips a week): a careful start, daily, twice daily. Filling an aircraft
 * with one route at the most it can fly floods the market; real start-ups spread an aircraft over a few routes. */
const TRY_FREQUENCIES = [3, 7, 14];

/** Route values already worked out in one review (type, seats, destination, frequency → USD a week). */
type ValueCache = Map<string, [number, number] | null>;
const valueCaches = new WeakMap<GameState, { at: SimTime; map: ValueCache }>();
/** The cache of a game for today (route values change with the day's market). */
function valueCache(state: GameState): ValueCache {
  let c = valueCaches.get(state);
  if (!c || c.at !== state.time) valueCaches.set(state, (c = { at: state.time, map: new Map() }));
  return c.map;
}

/** A new route as planners would start it: destination, round trips a week, entry fare, value (USD a week) and hours. */
type PlannedRoute = { d: Airport; freq: number; fare: number; value: number; hours: number; season?: SeasonKind };
/** The seasons of planned routes for an aircraft plan (absent when all fly all year). */
const seasonsOf = (routes: { season?: SeasonKind }[]): { seasons?: (SeasonKind | null)[] } => (routes.some((r) => r.season) ? { seasons: routes.map((r) => r.season ?? null) } : {});
/** Unused hours of an aircraft's week in the summer and the winter. */
type FreeHours = { summer: number; winter: number };

/** The best frequency and entry fare for a new route with `hours` of the aircraft's week (USD a week before ownership,
 * with crews): the frequency is chosen at the middle entry fare, then the other fares are tried at that frequency. */
function bestFrequency(state: GameState, world: EngineWorld, airline: Airline, o: FleetOption, station: Airport, d: Airport, hours: number | FreeHours, cache: ValueCache, freqs: readonly number[] = TRY_FREQUENCIES, allYearOnly = false): PlannedRoute | null {
  const free: FreeHours = typeof hours === 'number' ? { summer: hours, winter: hours } : hours;
  const rt = roundTripHours(o.type, distanceKm(station, d));
  const fares = entryFares(state, station, d, airline);
  const margins = (freq: number, fare: number) => {
    const key = `${airline.id}|${o.type.id}|${cabinCode(o.cabin)}|${o.builtYear}|${station.id}|${d.id}|${freq}|${fare}`;
    let v = cache.get(key);
    if (v === undefined) cache.set(key, (v = routeSeasonMargins(state, world, airline, o, station, d, freq, fare)));
    return v;
  };
  // All year, or only in one season (2026-12-10) where that season's hours allow.
  const seasons: (SeasonKind | undefined)[] = allYearOnly ? [undefined] : [undefined, 'summer', 'winter'];
  // Slots: a round trip takes a departure and an arrival slot at each end (coordinated airports only).
  const slotCap = Math.floor(Math.min(slotRoom(state, world, airline.id, station.id), slotRoom(state, world, airline.id, d.id)) / 2);
  const maxFor = (season?: SeasonKind) => Math.min(slotCap, roundTrips(o, station, d, season ? free[season] : Math.min(free.summer, free.winter)));
  // Told to grow, planners trust new routes more; told to open only what pays, less (directions, 2026-12-24).
  const prudence = leant(airline, 'network', P.newRoutePrudence, { grow: LEAN.growPrudence, profit: LEAN.profitPrudence });
  const mid = fares[Math.floor(fares.length / 2)]!;
  let best: PlannedRoute | null = null;
  for (const freq of freqs) {
    const m = margins(freq, mid);
    if (!m) continue;
    for (const season of seasons) {
      if (freq > maxFor(season)) continue;
      const v = seasonScore(m, season, prudence);
      if (!best || v > best.value) best = { d, freq, fare: mid, value: v, hours: freq * rt, ...(season ? { season } : {}) };
    }
  }
  if (!best) return null;
  for (const fare of fares) {
    if (fare === mid) continue;
    const m = margins(best.freq, fare);
    if (!m) continue;
    const v = seasonScore(m, best.season, prudence);
    if (v > best.value) best = { ...best, fare, value: v };
  }
  return best;
}

/** An aircraft's week filled with up to four profitable new routes (the best first), as planners would start it. */
function fillGreedy(state: GameState, world: EngineWorld, airline: Airline, o: FleetOption, station: Airport, dests: Airport[], not: Set<string>, cache: ValueCache, opts: { freqs?: readonly number[]; maxRoutes?: number; usedHours?: number }, allYearOnly: boolean): PlannedRoute[] {
  const avail = WEEKLY_AVAILABLE_HOURS[o.type.category] * 0.85;
  const routes: PlannedRoute[] = [];
  // Summer and winter hours apart (2026-12-10): a summer-only route leaves the winter for a winter route.
  const free: FreeHours = { summer: avail - (opts.usedHours ?? 0), winter: avail - (opts.usedHours ?? 0) };
  const taken = new Set(not);
  while (routes.length < (opts.maxRoutes ?? 4) && Math.max(free.summer, free.winter) >= avail * 0.2) {
    let best: PlannedRoute | null = null;
    for (const d of dests) {
      if (taken.has(d.id)) continue;
      const r = bestFrequency(state, world, airline, o, station, d, { ...free }, cache, opts.freqs, allYearOnly);
      if (r && r.value > 0 && (!best || r.value > best.value)) best = r;
    }
    if (!best) break;
    routes.push(best);
    taken.add(best.d.id);
    if (best.season !== 'winter') free.summer -= best.hours;
    if (best.season !== 'summer') free.winter -= best.hours;
  }
  return routes;
}

/** Routes for one aircraft, best first (2026-12-10): planned once with season-only routes and once all year, the better
 * total kept — picking one route at a time, a summer-only route that looks best first can leave the plan worse overall. */
function fillAircraft(state: GameState, world: EngineWorld, airline: Airline, o: FleetOption, station: Airport, dests: Airport[], not: Set<string>, cache: ValueCache, opts: { freqs?: readonly number[]; maxRoutes?: number; usedHours?: number } = {}): PlannedRoute[] {
  const seasonal = fillGreedy(state, world, airline, o, station, dests, not, cache, opts, false);
  if (!seasonal.some((r) => r.season)) return seasonal;
  const allYear = fillGreedy(state, world, airline, o, station, dests, not, cache, opts, true);
  const total = (rs: PlannedRoute[]) => rs.reduce((n, r) => n + r.value, 0);
  return total(allYear) >= total(seasonal) ? allYear : seasonal;
}


/** The best new routes from a station for an aircraft (USD a week before ownership, with crews): its week filled with
 * up to four routes; the destination is the first of them. */
function newRouteValue(state: GameState, world: EngineWorld, airline: Airline, o: FleetOption, station: Airport, dests: Airport[]): { d: Airport; value: number; routes: PlannedRoute[] } | null {
  const routes = fillAircraft(state, world, airline, o, station, dests, new Set(), valueCache(state));
  return routes.length ? { d: routes[0]!.d, value: routes.reduce((n, r) => n + r.value, 0), routes } : null;
}

/** Destinations worth trying from a station: busy airports not served yet, flights allowed — the biggest markets and the
 * busiest measured routes from the station (holiday islands are small cities but big routes). */
function destinationsFrom(state: GameState, world: EngineWorld, airline: Airline, station: Airport, count = 12): Airport[] {
  const served = new Set(Object.values(state.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight && r.originId === station.id).map((r) => r.destinationId));
  for (const id of comingDestinations(state, airline.id, station.id)) served.add(id);
  const all = [...world.airportById.values()]
    .filter((d) => d.id !== station.id && !served.has(d.id) && (d.size === 'large' || d.size === 'medium'))
    .filter((d) => {
      const km = distanceKm(station, d);
      return km >= 300 && closureAt(state, d, state.time, station).share < 0.5 && closureAt(state, station, state.time, d).share < 0.5;
    })
    // Only where the airline has (or needs no) traffic rights (Phase 12.1).
    .filter((d) => rightsAllow(state, world, airline, station, d, true));
  const byMarket = [...all].sort((x, y) => y.marketPop - x.marketPop).slice(0, count);
  // The busiest real routes: measured, or estimated where nothing is measured (routePax).
  const pax = routePax(world, station);
  const byRoute = all
    .map((d) => ({ d, pax: pax(d) }))
    .filter((x) => x.pax > 0)
    .sort((x, y) => y.pax - x.pax)
    .slice(0, count)
    .map((x) => x.d);
  // And what the business model looks for (holiday airports, secondary airports, thin routes, long haul …).
  const allowed = new Set(all.map((d) => d.id));
  const model = modelDestinations(state, world, airline, station, planOf(airline).destinations, Math.ceil(count / 2)).filter((d) => allowed.has(d.id) || d.size === 'small');
  // And airports that offered a deal for a route from here (airport incentives, 2026-12-13).
  const deals = (airline.incentives?.offers ?? [])
    .filter((o) => o.status === 'offered' && (o.validUntil ?? 0) > state.time && o.otherId === station.id && !served.has(o.airportId))
    .map((o) => world.airportById.get(o.airportId))
    .filter((d): d is Airport => !!d);
  return [...new Set([...byMarket, ...byRoute, ...unflown(world, station, all, count), ...model, ...deals])];
}

/** Destinations with many travellers but no non-stop flight (US DB1B: they change planes today) — where real start-ups
 * such as Breeze and Avelo begin, away from the big airlines' routes (2026-12-08). */
export function unflown(world: EngineWorld, station: Airport, allowed: readonly Airport[], count: number): Airport[] {
  const real = world.realAirlines;
  if (!real?.travellersFrom) return [];
  const ok = new Map(allowed.map((d) => [d.id, d]));
  const out: Airport[] = [];
  for (const [to, t] of real.travellersFrom(station.id)) {
    if (out.length >= count) break;
    const d = ok.get(to);
    if (!d || t.nonstop > 0.3 || real.on(station.id, to).length) continue;
    out.push(d);
  }
  return out;
}

interface Weighed {
  o: FleetOption;
  truth: number;
  destinationId?: string;
  /** A new route need: the routes the aircraft would fly (joint plan, 2026-12-09). */
  routes?: { id: string; freq: number; fare: number; season?: SeasonKind }[];
  fee?: number;
}

/** The old aircraft's own score on its flights, per need and review (the same for every option). */
const twinCache = new Map<string, number | null>();

/** The true weekly effect of an option for a need (USD), or null when it doesn't work. */
function weigh(state: GameState, world: EngineWorld, airline: Airline, need: Need, o: FleetOption, dests: Airport[]): Weighed | null {
  const station = world.airportById.get(need.station);
  if (!station) return null;
  const extra = familyExtraUsd(state, airline, o.type);
  // A replacement keeps the fleet's size; another aircraft adds to the head office (sales, planning, admin).
  const overhead = need.old ? 0 : (overheadPerDayUsd(world, station.country, 1) - overheadPerDayUsd(world, station.country, 0)) * 7 * priceLevelAt(state.time) * overheadFactor(airline);
  const own = o.weeklyUsd + extra + overhead;
  // A replacement of the same type family keeps its pilots (no new type rating); other aircraft need crews hired.
  const sameFamily = !!need.old && ratingFamily(need.old.typeId) === ratingFamily(o.type.id);
  const newPerHour = crewPerHour(state, world, airline, o.type, o.seats, o.cabin, station.id, !sameFamily);
  if (need.old) {
    // A replacement: the new aircraft flies the old one's flights, the old one leaves (its costs end, a lease returned
    // early costs a fee).
    const old = need.old;
    const pkg = handOver(state, old.id, TEMP, o.type);
    const gain = withTemp(state, airline, o, need.station, () => tryPackage(state, world, airline, pkg, new Map(), { ignoreCrew: true }) ?? tryPackage(state, world, airline, swapPackage(state, world, old.id, TEMP, o.type), new Map(), { ignoreCrew: true }));
    // Against a copy of the old aircraft flying the same flights (so a check or repair it is in today doesn't count).
    const refKey = `${need.key}|${state.time}`;
    let ref = twinCache.get(refKey);
    if (ref === undefined) {
      const twin: FleetOption = { ...o, type: getAircraftType(old.typeId), seats: old.seats, cabin: old.cabin, builtYear: old.builtYear };
      ref = withTemp(state, airline, twin, need.station, () => tryPackage(state, world, airline, handOver(state, old.id, TEMP, twin.type), new Map(), { ignoreCrew: true }));
      if (twinCache.size > 50) twinCache.clear();
      twinCache.set(refKey, ref);
    }
    if (gain === null || ref === null) return null;
    const hours = aircraftHours(state, old.id);
    const year = yearFactor(state, world, pkg.keys());
    // The old aircraft's crews are there (no training); the new type's are hired if it's a new family.
    const oldPerHour = crewPerHour(state, world, airline, getAircraftType(old.typeId), old.seats, old.cabin, station.id, false);
    const fee = old.lease && old.lease.endAt > o.arrival ? earlyReturnFeeUsd(old, o.arrival) : 0;
    // A different family than the old aircraft's: its share of the old family's yearly cost goes (fleet commonality).
    const commonality = sameFamily ? 0 : familyShareUsdWeek(state, airline, old.typeId);
    const truth = (gain - ref) * year - (newPerHour - oldPerHour) * hours - own + keepWeeklyUsd(state, airline, old) - fee / P.feeWeeks + commonality;
    return { o, truth, ...(fee ? { fee } : {}) };
  }
  if (need.reason === 'more' && need.route) {
    // Another aircraft on a full route: one to three more daily round trips (morning, midday, evening).
    const route = need.route;
    const ground = pairsOfRoute(state, route.id)[0]?.groundMin ?? 45;
    const rt = roundTripHours(o.type, route.distanceKm);
    let best: number | null = null;
    for (const deps of [[7 * 60], [7 * 60, 13 * 60], [7 * 60, 13 * 60, 19 * 60]]) {
      const specs = [...specsOf(state, route.id), ...deps.map((dep) => ({ aircraftId: TEMP, dep, days: DAYS_ALL, groundMin: ground }))];
      const gain = withTemp(state, airline, o, need.station, () => tryPackage(state, world, airline, new Map([[route.id, specs]]), new Map(), { ignoreCrew: true }));
      if (gain === null) continue;
      const value = gain * yearFactor(state, world, [route.id]) - newPerHour * rt * 7 * deps.length;
      if (best === null || value > best) best = value;
    }
    return best === null ? null : { o, truth: best - own };
  }
  // A new route.
  const r = newRouteValue(state, world, airline, o, station, dests);
  return r ? { o, truth: r.value - own, destinationId: r.d.id, routes: r.routes.map((x) => ({ id: x.d.id, freq: x.freq, fare: x.fare, ...(x.season ? { season: x.season } : {}) })) } : null;
}

// ─── The review ─────────────────────────────────────────────────────────────────

const MONTHS = (t: SimTime) => toDate(t).toISOString().slice(0, 10);
const millions = (usd: number) => `US$ ${(usd / 1e6).toFixed(usd >= 1e7 ? 0 : usd >= 1e6 ? 1 : 2)} m`;

/** The head of fleet's monthly look at the fleet's future (part of the fleet review). */
export function fleetPlanReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  // A crisis plan stops new aircraft: the fleet has more than it needs.
  if (crisisFreeze(airline)) return;
  // A few needs a month, taking turns: the ones looked at longest ago first (urgency breaks ties).
  const seen = airline.mgmt!.reviewed;
  const longDue = (n: Need) => n.key === LONG_NEED && state.time - (seen[`f|${n.key}`] ?? -Infinity) >= 55 * DAY;
  // A bid at an auction is already out for it (2026-12-30).
  const bidFor = (n: Need) => lotsOf(state).some((l) => l.bid?.airlineId === airline.id && l.bid.plan?.reason === n.reason && l.bid.plan.replaces === n.old?.id);
  const needs = findNeeds(state, world, airline)
    .filter((n) => !bidFor(n))
    .map((n, i) => ({ n, i }))
    // The plan's long-haul aircraft gets a look every other month; it had never got its turn (2026-12-27).
    .sort((x, y) => Number(longDue(y.n)) - Number(longDue(x.n)) || (seen[`f|${x.n.key}`] ?? 0) - (seen[`f|${y.n.key}`] ?? 0) || x.i - y.i)
    .slice(0, P.needsPerReview)
    .map((x) => x.n);
  for (const n of needs) seen[`f|${n.key}`] = state.time;
  // Money: a reserve of some months' costs stays in the bank.
  const week = state.finance[airline.id]?.history.at(-1);
  const reserveBook = (week ? pnlCosts(week.lines) : 0) * (airline.parentRating ? P.groupReserveWeeks : P.reserveWeeks) * leant(airline, 'finance', 1, { safety: LEAN.safety, invest: LEAN.invest });
  let spare = airline.cash.amount - reserveBook;
  const toBook = usdToBook(state, airline.currency);
  // A weak rating means no bank lends: purchases only with plenty of own cash (a used aircraft for at most half of the
  // money to spare, a factory order only with 30 % of its price to spare for the payments before delivery).
  const weak = P.weakRatings.includes(creditView(state, airline).rating);
  const affordable = (o: FleetOption) =>
    o.upfrontUsd * toBook <= spare &&
    (!weak || o.how === 'lease' || (o.how === 'buy' || o.how === 'auction' ? o.upfrontUsd * toBook <= spare / 2 : o.priceUsd * P.weakOrderShare * toBook <= spare));
  let proposals = 0;
  const max = 1 + (m.skill >= 4 ? 1 : 0);
  const hub = world.airportById.get(airline.hubId);
  const dests = hub ? destinationsFrom(state, world, airline, hub) : [];
  // Fleet-plan orders need banks behind them (pre-delivery payments for years): not with a weak rating.
  if (!weak) spare -= fleetPlanOrders(state, world, airline, m, spare, dests);
  if (!weak) spare -= growthOrders(state, world, airline, m, spare, dests);
  // What the review found, for the Management screen: why the head proposed something or nothing.
  const report: FleetReviewReport = { at: state.time, ...(!needs.length && !mayGrow(state, airline) ? { losing: true } : {}), needs: needs.length, proposed: 0, tooExpensive: 0, bestUsd: null, ...(airline.mgmt!.fleetReport?.long ? { long: airline.mgmt!.fleetReport.long } : {}) };
  for (const need of needs) {
    if (proposals >= max) break;
    const all = optionsFor(state, airline, need);
    const options = all.filter(affordable);
    if (all.length && !options.length) report.tooExpensive++;
    const sigma = noiseOf(m, m.specialty === 'leasing' || m.specialty === (need.category === 'widebody' ? 'widebody' : 'narrowbody'));
    const spreadOf = (o: FleetOption, w: Weighed) => 1.3 * sigma * 0.25 * Math.max(o.weeklyUsd, Math.abs(w.truth));
    const weighed: { w: Weighed; est: number }[] = [];
    // Destinations from where the aircraft would be stationed (the hub's, or a base's own).
    const from = need.station === airline.hubId ? null : world.airportById.get(need.station);
    const needDests = need.key === LONG_NEED ? destinationsFrom(state, world, airline, hub!, 40).filter((d) => distanceKm(hub!, d) > BUSINESS_PLAN.longHaulKm) : from ? destinationsFrom(state, world, airline, from) : dests;
    // Growth the CEO asked for in the business plan is taken for a smaller gain; it must still pay.
    const gainShare = (need.reason === 'more' || need.reason === 'newRoute') && growing(airline) ? BUSINESS_PLAN.minGainShare : P.minGainShare;
    for (const o of options) {
      const w = weigh(state, world, airline, need, o, needDests);
      if (!w) continue;
      const est = w.truth + (gauss(`fleet|${need.key}|${o.how}|${o.type.id}|${o.offerId ?? ''}|${state.time}`) * spreadOf(o, w)) / 1.3;
      if (report.bestUsd === null || est > report.bestUsd) report.bestUsd = Math.round(est);
      weighed.push({ w, est });
    }
    if (need.key === LONG_NEED) report.long = { at: state.time, bestUsd: weighed.length ? Math.round(Math.max(...weighed.map((x) => x.est))) : null, ...(options.length && !weighed.length ? { noRoute: true } : {}) };
    // Only clear gains: at least a share of what the aircraft costs a week (changing the fleet has its risks).
    const good = weighed.filter((x) => x.est > gainShare * x.w.o.weeklyUsd);
    if (!good.length) continue;
    // Side by side: for each type proposed, its other ways too (lease next to purchase), to compare — if they work at all.
    const types = new Set(good.map((x) => x.w.o.type.id));
    const picks = [...good, ...weighed.filter((x) => !good.includes(x) && types.has(x.w.o.type.id) && x.est > 0 && !good.some((g) => g.w.o.type.id === x.w.o.type.id && g.w.o.how === x.w.o.how))];
    // A choice of aircraft for the need: the best of each way and type (lease, used, new).
    picks.sort((x, y) => y.est + fleetLean(airline, state, y.w.o) - (x.est + fleetLean(airline, state, x.w.o)));
    const seen = new Set<string>();
    const ideas: ChoiceIdea[] = [];
    for (const pick of picks) {
      const { o } = pick.w;
      const key = `${o.how}|${o.type.id}|${o.optionId ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const fitted = withCabin(state, world, airline, need, pick.w, needDests);
      ideas.push(acquireIdea(state, world, airline, need, fitted, pick.est + fitted.truth - pick.w.truth, spreadOf(o, fitted)));
    }
    // A replacement is one aircraft (one option); another aircraft for growth can be taken more than once.
    // One need, one aircraft: once an option is taken the others go (2026-12-24).
    proposeChoice(state, world, airline, 'fleet', m, byType(ideas), true, true);
    spare -= picks[0]!.w.o.upfrontUsd * toBook;
    proposals++;
    report.proposed++;
  }
  airline.mgmt!.fleetReport = report;
  // A new base (twice a year at most, with the head of network): one plan for the base and its aircraft.
  if (!weak) basePlanReview(state, world, airline, m, spare);
}


/** A proposal option for getting an aircraft for a need: the plan, the command, the joint plan's parts and the memo. */
export function acquireIdea(state: GameState, world: EngineWorld, airline: Airline, need: Need, w: Weighed, est: number, spread: number): ChoiceIdea {
  const { o } = w;
  const code = (id: string) => world.airportById.get(id)?.iata ?? id;
  const plan: AircraftPlan = {
    reason: need.reason,
    station: need.station,
    ...(need.old ? { replaces: need.old.id } : {}),
    ...(need.route ? { routeId: need.route.id } : {}),
    ...(w.destinationId ? { destinationId: w.destinationId } : {}),
    // Joint plan (2026-12-09): the routes, their flights a week and entry fares open with the aircraft.
    ...(w.routes?.length ? { destinations: w.routes.map((r) => r.id), frequencies: w.routes.map((r) => r.freq), fares: w.routes.map((r) => r.fare), ...seasonsOf(w.routes) } : {}),
  };
  const command: Command = {
    type: 'AcquireAircraft',
    airlineId: airline.id,
    payload: { how: o.how, ...(o.offerId ? { offerId: o.offerId, builtYear: o.builtYear } : {}), ...(o.how === 'auction' ? { bidUsd: o.priceUsd } : {}), ...(o.optionId ? { optionId: o.optionId } : {}), typeId: o.type.id, ...(o.how === 'order' ? { cabin: o.style! } : {}), ...(o.fit ? { fit: o.fit } : {}), plan },
  };
  const newFamily = familyExtraUsd(state, airline, o.type) > 0;
  return {
    kind: 'acquire',
    target: `fleet|${need.key}`,
    params: {
      how: o.how,
      reason: need.reason,
      type: o.type.name,
      seats: o.seats,
      built: o.builtYear,
      price: millions(o.priceUsd),
      arrival: MONTHS(o.arrival),
      ...(need.old ? { registration: need.old.registration, oldSeats: need.old.seats } : {}),
      ...(need.route ? { route: `${code(need.route.originId)}–${code(need.route.destinationId)}` } : {}),
      ...(w.destinationId ? { route: `${code(need.station)}–${code(w.destinationId)}` } : {}),
      ...(w.fee ? { fee: millions(w.fee) } : {}),
      ...(newFamily ? { newFamily: 1 } : {}),
    },
    command,
    forecastUsd: Math.round(est),
    actualUsd: Math.round(w.truth),
    parts: aircraftParts(state, world, airline, o, need, plan),
    memo: {
      low: Math.round(est - spread),
      high: Math.round(est + spread),
      cashNowUsd: Math.round(o.upfrontUsd),
      startAt: o.arrival,
      facts: {
        type: o.type.name,
        how: o.how,
        seats: o.seats,
        built: o.builtYear,
        ...(o.how === 'lease' ? { rentUsd: Math.round(o.priceUsd) } : { priceUsd: Math.round(o.priceUsd) }),
        costWeekUsd: Math.round(o.weeklyUsd),
        fuelPerSeat: Math.round(((o.type.fuelKgPerHour * buildFuelFactor(o.type, o.builtYear)) / o.seats) * 10) / 10,
        newFamily: newFamily ? 1 : 0,
        ...costOverYears(state, o),
      },
    },
  };
}

// ─── Fleet plan orders ──────────────────────────────────────────────────────────

/**
 * Twice a year: when several aircraft of a category (owned, or on lease and old) reach their replacement age within the planning horizon, the
 * head proposes a fleet-plan order — firm aircraft for those renewals (each replacing the oldest in turn) plus purchase
 * options for growth — one option per suitable type, at the volume price, with the delivery stream the factory can give.
 */
function fleetPlanOrders(state: GameState, world: EngineWorld, airline: Airline, m: Manager, spare: number, dests: Airport[]): number {
  const mg = airline.mgmt!;
  const year = yearOf(state.time);
  const toBook = usdToBook(state, airline.currency);
  const fleet = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && !isFreighter(getAircraftType(a.typeId)));
  const replacing = new Set(fleet.map((a) => a.plan?.replaces).filter((x): x is string => !!x));
  let used = 0;
  for (const cat of ['narrowbody', 'widebody', 'regional', 'turboprop'] as AircraftCategory[]) {
    const key = `fleetplan|${cat}`;
    if (state.time - (mg.reviewed[key] ?? -Infinity) < 182 * DAY) continue;
    const aging = fleet
      .filter((a) => a.status === 'active' && getAircraftType(a.typeId).category === cat && !replacing.has(a.id) && year - a.builtYear >= (a.lease ? renewal(airline).leaseOldAge : renewal(airline).renewAge - P.renewLookYears) && pairsOfAircraft(state, a.id).length)
      .sort((x, y) => x.builtYear - y.builtYear);
    // Orders already coming for the category cover part of it.
    const coming = fleet.filter((a) => a.order && getAircraftType(a.typeId).category === cat).length;
    const firm = Math.min(20, aging.length - coming);
    if (firm < 3) continue;
    mg.reviewed[key] = state.time;
    const options = Math.max(2, Math.round(firm / 2));
    const avgSeats = aging.reduce((n, a) => n + a.seats, 0) / aging.length;
    const km = Math.max(...aging.map((a) => routeNeeds(state, world, a).km));
    const runway = Math.min(...aging.map((a) => routeNeeds(state, world, a).runway));
    // Valued on the oldest aircraft whose flights the new type can take over (the next ones if not).
    const needFor = (a: Aircraft): Need => ({ key: `renew|${a.id}`, reason: 'renewal', station: stationOf(airline, a), old: a, minSeats: avgSeats * 0.8, maxSeats: avgSeats * 1.3, rangeKm: km, runwayM: runway, category: cat, from: 0, to: Infinity });
    const need = needFor(aging[0]!);
    const sigma = noiseOf(m, m.specialty === (cat === 'widebody' ? 'widebody' : 'narrowbody'));
    const ideas: ChoiceIdea[] = [];
    for (const type of AIRCRAFT_TYPES) {
      if (isFreighter(type) || type.category !== cat || orderBlockIn(state, type) || type.rangeKm * 0.9 < km || type.takeoffM > runway) continue;
      const style = orderStyle(airline, type);
      const cabin = arrivingCabin(airline, type.id, standardCabin(type, style));
      const seats = totalSeats(cabin);
      if (seats < need.minSeats || seats > need.maxSeats) continue;
      const slots = deliverySlots(state, airline.id, type.id, firm + options);
      const price = newPriceUsd(type, firm + options, year);
      const listOne = newPriceUsd(type, 1, year);
      const o: FleetOption = { how: 'order', type, seats, cabin, builtYear: yearOf(slots[0]!), arrival: slots[0]!, weeklyUsd: ownWeeklyUsd(price, 0), upfrontUsd: 0, priceUsd: price, style };
      let w: Weighed | null = null;
      for (const a of aging.slice(0, 3)) if ((w = weigh(state, world, airline, needFor(a), o, dests))) {
        w = withCabin(state, world, airline, needFor(a), w, dests);
        break;
      }
      if (!w) continue;
      const fit = w.o.fit;
      // Cash now: deposits and pre-delivery payments already due for the firm aircraft, and the option fees.
      const dueNow = slots.slice(0, firm).reduce((n, at) => n + PAYMENT_PLAN.filter((p) => p.monthsBefore === 'signing' || (typeof p.monthsBefore === 'number' && addMonths(at, -p.monthsBefore) <= state.time)).reduce((x, p) => x + p.share, 0) * price, 0) + options * price * OPTION_FEE_SHARE;
      if (dueNow * toBook > spare) continue;
      const spread = 1.3 * sigma * 0.25 * Math.max(o.weeklyUsd, Math.abs(w.truth));
      const est = w.truth + (gauss(`fleetplan|${type.id}|${state.time}`) * spread) / 1.3;
      if (est <= P.minGainShare * o.weeklyUsd) continue;
      const plans = aging.slice(0, firm).map((a): AircraftPlan => ({ reason: 'renewal', station: stationOf(airline, a), replaces: a.id }));
      const newFamily = familyExtraUsd(state, airline, type) > 0;
      ideas.push({
        kind: 'fleetOrder',
        target: key,
        params: { type: type.name, firm, options, first: MONTHS(slots[0]!), last: MONTHS(slots[firm - 1]!), price: millions(price), total: millions(price * firm), ...(fit ? { fit: fit.name, fitCabin: cabinCode(fit.cabin) } : {}) },
        command: { type: 'OrderFleet', airlineId: airline.id, payload: { typeId: type.id, cabin: style, firm, options, plans, ...(fit ? { fit } : {}) } },
        // Per aircraft and week, for all firm aircraft together.
        forecastUsd: Math.round(est * firm),
        actualUsd: Math.round(w.truth * firm),
        memo: {
          low: Math.round((est - spread) * firm),
          high: Math.round((est + spread) * firm),
          cashNowUsd: Math.round(dueNow),
          startAt: slots[0]!,
          facts: {
            type: type.name,
            firm,
            options,
            seats,
            priceUsd: price,
            discount: `${Math.round((1 - price / listOne) * 100)} %`,
            totalUsd: price * firm,
            lastDelivery: MONTHS(slots[firm - 1]!),
            fuelPerSeat: Math.round((type.fuelKgPerHour / seats) * 10) / 10,
            newFamily: newFamily ? 1 : 0,
          },
        },
      });
    }
    if (!ideas.length) continue;
    proposeChoice(state, world, airline, 'fleet', m, ideas, true);
    used += ideas[0]!.memo.cashNowUsd * toBook;
  }
  return used;
}

/**
 * Twice a year: a profitable airline whose aircraft of a category are nearly all busy gets a growth fleet plan — firm
 * aircraft for about three years of growth (15 % of the category a year) plus as many purchase options, one option per
 * suitable type. The monthly review covers the time until they come (leases for growth now, as airlines bridge their
 * order waits). On arrival the head of network finds each aircraft its routes.
 */
function growthOrders(state: GameState, world: EngineWorld, airline: Airline, m: Manager, spare: number, dests: Airport[]): number {
  const mg = airline.mgmt!;
  const year = yearOf(state.time);
  const toBook = usdToBook(state, airline.currency);
  const hub = world.airportById.get(airline.hubId);
  const weeks = state.finance[airline.id]?.history.slice(-12) ?? [];
  const profit = weeks.reduce((n, w) => n + w.lines.revenue - pnlCosts(w.lines), 0);
  if (!hub || weeks.length < 12 || profit <= 0) return 0;
  const fleet = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && !isFreighter(getAircraftType(a.typeId)));
  let used = 0;
  for (const cat of ['narrowbody', 'widebody', 'regional', 'turboprop'] as AircraftCategory[]) {
    const key = `growthplan|${cat}`;
    const missing = (pursued(airline, 'fleet')?.target ?? 0) - fleet.length;
    if (state.time - (mg.reviewed[key] ?? -Infinity) < (missing > 0 ? 91 : 182) * DAY) continue;
    const own = fleet.filter((a) => a.status === 'active' && getAircraftType(a.typeId).category === cat);
    const busy = own.filter((a) => aircraftHours(state, a.id) >= P.busyShare * WEEKLY_AVAILABLE_HOURS[cat]);
    if (own.length < 2 || busy.length < 0.8 * own.length) continue;
    const coming = fleet.filter((a) => a.status === 'delivering' && getAircraftType(a.typeId).category === cat).length;
    const firm = Math.min(10, Math.max(2, Math.round(own.length * P.growthPerYear * 3), missing) - coming);
    if (firm < 2) continue;
    mg.reviewed[key] = state.time;
    const options = firm;
    const avgSeats = own.reduce((n, a) => n + a.seats, 0) / own.length;
    const need: Need = { key: `growth|${cat}`, reason: 'newRoute', station: hub.id, category: cat, minSeats: avgSeats * 0.75, maxSeats: avgSeats * 1.35, rangeKm: 300, runwayM: 4000, from: 0, to: Infinity };
    const sigma = noiseOf(m, m.specialty === (cat === 'widebody' ? 'widebody' : 'narrowbody'));
    const ideas: ChoiceIdea[] = [];
    for (const type of AIRCRAFT_TYPES) {
      if (isFreighter(type) || type.category !== cat || orderBlockIn(state, type) || type.takeoffM > hub.longestRunwayM) continue;
      const style = orderStyle(airline, type);
      const cabin = arrivingCabin(airline, type.id, standardCabin(type, style));
      const seats = totalSeats(cabin);
      if (seats < need.minSeats || seats > need.maxSeats) continue;
      const slots = deliverySlots(state, airline.id, type.id, firm + options);
      const price = newPriceUsd(type, firm + options, year);
      const o: FleetOption = { how: 'order', type, seats, cabin, builtYear: yearOf(slots[0]!), arrival: slots[0]!, weeklyUsd: ownWeeklyUsd(price, 0), upfrontUsd: 0, priceUsd: price, style };
      const first = weigh(state, world, airline, need, o, dests);
      if (!first) continue;
      const w = withCabin(state, world, airline, need, first, dests);
      const fit = w.o.fit;
      // Later aircraft get the less good new routes: on average a share of the best one's value.
      const per = w.truth * P.growthLaterShare;
      const dueNow = slots.slice(0, firm).reduce((n, at) => n + PAYMENT_PLAN.filter((p) => p.monthsBefore === 'signing' || (typeof p.monthsBefore === 'number' && addMonths(at, -p.monthsBefore) <= state.time)).reduce((x, p) => x + p.share, 0) * price, 0) + options * price * OPTION_FEE_SHARE;
      if (dueNow * toBook > spare) continue;
      const spread = 1.3 * sigma * 0.25 * Math.max(o.weeklyUsd, Math.abs(per));
      const est = per + (gauss(`growthplan|${type.id}|${state.time}`) * spread) / 1.3;
      if (est <= P.minGainShare * o.weeklyUsd) continue;
      const plans = Array.from({ length: firm }, (): AircraftPlan => ({ reason: 'growth', station: hub.id }));
      ideas.push({
        kind: 'growthOrder',
        target: key,
        params: { type: type.name, firm, options, first: MONTHS(slots[0]!), last: MONTHS(slots[firm - 1]!), price: millions(price), total: millions(price * firm), ...(fit ? { fit: fit.name, fitCabin: cabinCode(fit.cabin) } : {}) },
        command: { type: 'OrderFleet', airlineId: airline.id, payload: { typeId: type.id, cabin: style, firm, options, plans, ...(fit ? { fit } : {}) } },
        forecastUsd: Math.round(est * firm),
        actualUsd: Math.round(per * firm),
        memo: {
          low: Math.round((est - spread) * firm),
          high: Math.round((est + spread) * firm),
          cashNowUsd: Math.round(dueNow),
          startAt: slots[0]!,
          facts: {
            type: type.name,
            firm,
            options,
            seats,
            priceUsd: price,
            discount: `${Math.round((1 - price / newPriceUsd(type, 1, year)) * 100)} %`,
            totalUsd: price * firm,
            lastDelivery: MONTHS(slots[firm - 1]!),
            fuelPerSeat: Math.round((type.fuelKgPerHour / seats) * 10) / 10,
            newFamily: familyExtraUsd(state, airline, type) > 0 ? 1 : 0,
            ...costOverYears(state, o),
          },
        },
      });
    }
    if (!ideas.length) continue;
    proposeChoice(state, world, airline, 'fleet', m, ideas, true);
    used += ideas.sort((x, y) => (y.forecastUsd ?? 0) - (x.forecastUsd ?? 0))[0]!.memo.cashNowUsd * toBook;
  }
  return used;
}

// ─── Start-up plans (the founders' plan) ────────────────────────────────────────

/** The founding team when there is no head of fleet yet: judges like an average head. */
const FOUNDERS: Manager = { id: 'founders', dept: 'fleet', name: '', skill: 3, experience: 0, specialty: null, salaryUsd: 0 };

interface PlanAircraft {
  o: FleetOption;
  dests: Airport[];
  freqs: number[];
  fares: number[];
  seasons: (SeasonKind | null)[];
  value: number;
  /** Tour operators' charter series the plan bids for with this aircraft (leisure). */
  charters: PlanCharter[];
}

/** A charter series bid in a start-up plan: the tender, departure, price (USD a round trip) and what it adds a week. */
interface PlanCharter {
  tenderId: string;
  dep: number;
  priceUsd: number;
  value: number;
  hours: number;
  destination: string;
}

/** Open charter series at the hub an aircraft could fly (from its arrival), best margin first. */
function planCharters(state: GameState, world: EngineWorld, airline: Airline, o: FleetOption, hub: Airport, taken: Set<string>): PlanCharter[] {
  const out: PlanCharter[] = [];
  const crew = crewPerHour(state, world, airline, o.type, o.seats, o.cabin, hub.id);
  for (const t of Object.values(state.charter?.tenders ?? {})) {
    if (t.kind !== 'series' || t.airlineId !== airline.id || t.originId !== hub.id || t.bid || taken.has(t.id) || t.closesAt <= state.time) continue;
    if (t.seats > o.seats || t.from < o.arrival || !t.destinationId) continue;
    const d = world.airportById.get(t.destinationId);
    if (!d || distanceKm(hub, d) > o.type.rangeKm * 0.9 || d.longestRunwayM < o.type.takeoffM) continue;
    const trip = tripCosts(state, world, o.type, o.seats, o.cabin, hub, d, t.from);
    const priceUsd = Math.round(t.refUsd * PLAN_CHARTER_BID);
    const perTrip = priceUsd - trip.direct - crew * trip.blockHours;
    const trips = operatingDays(t.from, t.until, t.days);
    const value = (PLAN_CHARTER_WIN * perTrip * trips) / 52;
    if (value <= 0) continue;
    const w = t.depWindow ?? [540, 840];
    out.push({ tenderId: t.id, dep: Math.round((w[0] + w[1]) / 2 / 5) * 5, priceUsd, value, hours: trip.blockHours * dayCount(t.days), destination: d.iata ?? d.id });
  }
  return out.sort((x, y) => y.value - x.value);
}

/**
 * A new airline with no aircraft: 2–4 complete start-up plans, as in a business plan — for each aircraft type on the
 * market, leased or bought (side by side), as many aircraft as the cash allows with a reserve and as still earn money,
 * each with its first routes (one or two destinations filling its week), valued over a whole year after crews,
 * ownership and head office.
 */
/** Days after an aircraft's arrival its crews may still come (its routes wait for them). */
const CREW_GRACE_DAYS = 42;

/** Pilots an aircraft of this type needs at a start-up's pace (75 % of its weekly hours, two pilots, reserve). */
function pilotsPerAircraft(type: AircraftType): number {
  const hours = WEEKLY_AVAILABLE_HOURS[type.category] * 0.75 * 52;
  return Math.ceil((hours / PILOT_HOURS_YEAR[type.category === 'widebody' ? 'long' : 'short']) * 2 * (1 + CREW_RESERVE));
}

/**
 * Pilots a new airline can have ready at its hub by `time` (2026-12-08): hires need about 13 weeks with their type
 * rating (rated ones 6), agency crews 2 weeks, each at this month's pace. Start-up plans take no more aircraft than
 * that: six aircraft at once had flights cancelled for weeks.
 */
function pilotsReadyBy(state: GameState, world: EngineWorld, airline: Airline, station: string, time: SimTime): number {
  const months = (time - state.time) / (30.4 * DAY);
  const q = hiringQuota(state, world, airline, station);
  const a = agencyQuota(airline, station, state.time);
  const after = (weeks: number) => Math.max(0, months - weeks / 4.35);
  return (q.pilots - q.rated) * after(HIRE_WEEKS + TYPE_RATING_WEEKS) + q.rated * after(HIRE_WEEKS) + a.pilots * after(AGENCY_WEEKS);
}

export function startupPlans(state: GameState, world: EngineWorld, airline: Airline): void {
  const hub = world.airportById.get(airline.hubId);
  if (!hub || !airline.mgmt) return;
  airline.mgmt.reviewed.startup = state.time;
  airline.mgmt.reviewed.startupCount = (airline.mgmt.reviewed.startupCount ?? 0) + 1;
  const m = headsOf(state, airline).fleet ?? FOUNDERS;
  const profile = planOf(airline);
  const cache = valueCache(state);
  const toBook = usdToBook(state, airline.currency);
  const weak = P.weakRatings.includes(creditView(state, airline).rating);
  const arrivalIn = (days: number) => startOfDay(state.time) + days * DAY + 9 * 60;
  // Every aircraft as the model would fly it: its cabin refitted before delivery (free) — dense all-economy for low-cost
  // and leisure, two classes for a network airline (data/modelPlans.ts).
  const asModel = (o: FleetOption): FleetOption => {
    const cabin = modelCabin(airline, o.type);
    return { ...o, cabin, seats: totalSeats(cabin) };
  };
  const offers: FleetOption[] = [
    ...state.market.offers.map((o): FleetOption => {
      const rent = convert(o.monthlyRent, 'USD', state.fx).amount;
      return { how: 'lease', type: getAircraftType(o.typeId), seats: o.seats, cabin: o.cabin, builtYear: o.builtYear, arrival: arrivalIn(o.deliveryDays), weeklyUsd: (rent * 12) / 52, upfrontUsd: convert(o.deposit, 'USD', state.fx).amount, priceUsd: rent, offerId: o.id };
    }),
    ...state.market.sales.map((o): FleetOption => ({ how: 'buy', type: getAircraftType(o.typeId), seats: o.seats, cabin: o.cabin, builtYear: o.builtYear, arrival: arrivalIn(o.deliveryDays), weeklyUsd: ownWeeklyUsd(o.priceUsd, yearOf(state.time) - o.builtYear), upfrontUsd: o.priceUsd, priceUsd: o.priceUsd, offerId: o.id })),
  ]
    .filter((o) => !isFreighter(o.type) && o.type.takeoffM <= hub.longestRunwayM && o.arrival <= state.time + 150 * DAY)
    .map(asModel);
  const overhead = (overheadPerDayUsd(world, hub.country, 1) - overheadPerDayUsd(world, hub.country, 0)) * 7 * priceLevelAt(state.time) * overheadFactor(airline);
  const code = (a: Airport) => a.iata ?? a.id;
  // One plan for a strategy and a group of offers (one aircraft family, leased or bought).
  const buildPlan = (strategy: Strategy, list: FleetOption[], dests: Airport[]): ChoiceIdea | null => {
    list.sort((x, y) => x.weeklyUsd / x.seats - y.weeklyUsd / y.seats);
    const used = new Set<string>();
    const tendersTaken = new Set<string>();
    const fleet: PlanAircraft[] = [];
    let cash = 0;
    let weekly = 0;
    // Why the plan stops growing (shown in the memo: a one-aircraft plan says why it isn't bigger).
    let stop: 'routes' | 'cash' | 'pilots' | 'offers' = 'offers';
    for (const o of list.slice(0, 6)) {
      // Pilots for one more aircraft within six weeks of its arrival (its routes open when the crews are there).
      if ((fleet.length + 1) * pilotsPerAircraft(o.type) > pilotsReadyBy(state, world, airline, hub.id, Math.max(o.arrival, ...fleet.map((x) => x.o.arrival)) + CREW_GRACE_DAYS * DAY)) {
        stop = 'pilots';
        break;
      }
      // Leisure: tour operators' charter series first (they fill the weekends of the season), then scheduled routes.
      const charters = strategy.charter ? planCharters(state, world, airline, o, hub, tendersTaken).slice(0, PLAN_CHARTERS_PER_AIRCRAFT) : [];
      const routes = fillAircraft(state, world, airline, o, hub, dests, used, cache, { freqs: strategy.frequencies, maxRoutes: strategy.routesPerAircraft, usedHours: charters.reduce((n, c) => n + c.hours, 0) });
      if (!routes.length && !charters.length) {
        stop = 'routes';
        break;
      }
      const value = routes.reduce((n, r) => n + r.value, 0) + charters.reduce((n, c) => n + c.value, 0) - o.weeklyUsd - overhead;
      if (value <= 0) {
        stop = 'routes';
        break;
      }
      // Cash: the deposits or prices, and a reserve of eight weeks of the plan's costs.
      const reserve = (weekly + o.weeklyUsd + overhead) * P.reserveWeeks * 2;
      if ((cash + o.upfrontUsd + reserve) * toBook > airline.cash.amount * (weak && o.how === 'buy' ? 0.5 : 1)) {
        stop = 'cash';
        break;
      }
      cash += o.upfrontUsd;
      weekly += o.weeklyUsd + overhead;
      for (const r of routes) used.add(r.d.id);
      for (const c of charters) tendersTaken.add(c.tenderId);
      fleet.push({ o, dests: routes.map((r) => r.d), freqs: routes.map((r) => r.freq), fares: routes.map((r) => r.fare), seasons: routes.map((r) => r.season ?? null), value, charters });
    }
    return planFrom(strategy, fleet, stop);
  };
  const fleets = new Map<ChoiceIdea, PlanAircraft[]>();
  const stops = new Map<ChoiceIdea, string>();
  // The plan's memo and command for a chosen fleet (all leased, all bought, or some of each).
  const planFrom = (strategy: Strategy, fleet: PlanAircraft[], stop: string): ChoiceIdea | null => {
    if (!fleet.length) return null;
    const type = fleet[0]!.o.type;
    const cash = fleet.reduce((n, a) => n + a.o.upfrontUsd, 0);
    const weekly = fleet.reduce((n, a) => n + a.o.weeklyUsd + overhead, 0);
    // The first aircraft family's set-up (tooling, spares, manuals) once for the plan; its pilots' training is in the
    // crew costs and its engineering is the start-up's head office (2026-12-09: the extra-family cost of an established
    // airline counted both twice).
    const truth = fleet.reduce((n, a) => n + a.value, 0) - (P.newFamilySetupUsd * priceLevelAt(state.time)) / (P.newFamilyYears * 52);
    const spread = 1.3 * noiseOf(m) * 0.25 * Math.max(weekly, Math.abs(truth));
    const est = truth + (gauss(`startup|${strategy.id}|${ratingFamily(type.id)}|${fleet[0]!.o.how}|${state.time}`) * spread) / 1.3;
    if (est <= 0) return null;
    const routes = fleet
      .flatMap((a) => a.dests.map((d, i) => `${code(hub)}–${code(d)} ${a.freqs[i]}×${a.fares[i]! < 1 ? ` −${Math.round((1 - a.fares[i]!) * 100)} %` : ''}${a.seasons[i] ? ` ${a.seasons[i] === 'summer' ? '☀' : '❄'}` : ''}`))
      .join(', ');
    const charters = fleet.flatMap((a) => a.charters.map((c) => `${code(hub)}–${c.destination}`)).join(', ');
    const typeNames = [...new Set(fleet.map((a) => a.o.type.name))].join(', ');
    const costs = fleet.map((a) => costOverYears(state, a.o));
    const hows = new Set(fleet.map((a) => a.o.how));
    const how = hows.size > 1 ? 'mixed' : fleet[0]!.o.how;
    const idea: ChoiceIdea = {
      kind: 'startupPlan',
      target: 'startupPlan',
      params: { type: typeNames, count: fleet.length, how, routes, strategy: strategy.id, stop, ...(charters ? { charters } : {}) },
      command: {
        type: 'StartupPlan',
        airlineId: airline.id,
        payload: {
          items: fleet.map((a) => ({
            how: a.o.how as 'lease' | 'buy',
            offerId: a.o.offerId!,
            typeId: a.o.type.id,
            cabin: a.o.cabin,
            plan: { reason: 'startup', station: hub.id, destinations: a.dests.map((d) => d.id), frequencies: a.freqs, fares: a.fares, ...(a.seasons.some(Boolean) ? { seasons: a.seasons } : {}) },
            ...(a.charters.length ? { charters: a.charters.map((c) => ({ tenderId: c.tenderId, dep: c.dep, priceUsd: c.priceUsd })) } : {}),
          })),
        },
      },
      forecastUsd: Math.round(est),
      actualUsd: Math.round(truth),
      memo: {
        low: Math.round(est - spread),
        high: Math.round(est + spread),
        cashNowUsd: Math.round(cash),
        startAt: Math.min(...fleet.map((a) => a.o.arrival)),
        facts: {
          strategy: strategy.id,
          type: typeNames,
          count: fleet.length,
          how,
          seats: fleet.reduce((n, a) => n + a.o.seats, 0),
          cabin: cabinCode(fleet[0]!.o.cabin),
          routes,
          ...(charters ? { charters } : {}),
          costWeekUsd: Math.round(weekly),
          cost5yUsd: costs.reduce((n, c) => n + c.cost5yUsd, 0),
          cost10yUsd: costs.reduce((n, c) => n + c.cost10yUsd, 0),
          valueEndUsd: costs.reduce((n, c) => n + c.valueEndUsd, 0),
          cashAfterUsd: Math.round(airline.cash.amount / toBook - cash),
        },
      },
    };
    fleets.set(idea, fleet);
    stops.set(idea, stop);
    return idea;
  };
  /**
   * The same plan the other way (2026-12-10): the same aircraft count and routes, each aircraft bought instead of leased
   * (or leased instead of bought) where the market has one of the family and the cash allows — the rest stays as it
   * was, so a plan can be "buy some, lease the rest". Planning the other way from scratch gave a much smaller plan (one
   * bought aircraft for one route next to two leased ones for six routes).
   */
  const otherWay = (strategy: Strategy, plan: ChoiceIdea): ChoiceIdea | null => {
    const fleet = fleets.get(plan);
    if (!fleet) return null;
    const want = fleet[0]!.o.how === 'lease' ? 'buy' : 'lease';
    const taken = new Set(fleet.map((a) => a.o.offerId));
    const out: PlanAircraft[] = [];
    let cash = 0;
    let weekly = 0;
    let swapped = 0;
    for (const a of fleet) {
      const routesValue = a.value + a.o.weeklyUsd + overhead;
      const alt = offers
        .filter((o) => o.how === want && !taken.has(o.offerId) && ratingFamily(o.type.id) === ratingFamily(a.o.type.id) && Math.abs(o.seats - a.o.seats) <= a.o.seats * 0.15 && o.arrival <= a.o.arrival + 60 * DAY)
        .sort((x, y) => x.weeklyUsd - y.weeklyUsd)[0];
      let pick = a.o;
      if (alt) {
        const reserve = (weekly + alt.weeklyUsd + overhead) * P.reserveWeeks * 2;
        const fits = (cash + alt.upfrontUsd + reserve) * toBook <= airline.cash.amount * (weak && alt.how === 'buy' ? 0.5 : 1);
        if (fits && routesValue - alt.weeklyUsd - overhead > 0) pick = alt;
      }
      if (pick !== a.o) {
        taken.add(pick.offerId);
        swapped++;
      }
      cash += pick.upfrontUsd;
      weekly += pick.weeklyUsd + overhead;
      out.push({ ...a, o: pick, value: routesValue - pick.weeklyUsd - overhead });
    }
    return swapped ? planFrom(strategy, out, stops.get(plan) ?? 'offers') : null;
  };
  // Three strategies of the model; for each the best aircraft family, leased and bought side by side.
  const chosen: ChoiceIdea[] = [];
  for (const strategy of profile.strategies) {
    const categories = strategy.categories ?? profile.categories;
    const [lo, hi] = strategy.categories ? [150, 450] : profile.seats;
    const fitting = offers.filter((o) => categories.includes(o.type.category) && o.seats >= lo && o.seats <= hi);
    if (!fitting.length) continue;
    const dests = modelDestinations(state, world, airline, hub, strategy.destinations, 30, Math.max(...fitting.map((o) => o.type.rangeKm)) / 1.05);
    const groups = new Map<string, FleetOption[]>();
    for (const o of fitting) {
      const key = `${ratingFamily(o.type.id)}|${o.how}`;
      (groups.get(key) ?? groups.set(key, []).get(key)!).push(o);
    }
    // The families with the cheapest seats first (three at most per strategy, both ways of having them).
    const families = [...new Set([...groups.keys()].map((k) => k.split('|')[0]!))]
      .map((f) => ({ f, cost: Math.min(...[...groups.entries()].filter(([k]) => k.startsWith(`${f}|`)).flatMap(([, l]) => l.map((o) => o.weeklyUsd / o.seats))) }))
      .sort((x, y) => x.cost - y.cost)
      .slice(0, 3);
    const plans: ChoiceIdea[] = [];
    for (const { f } of families) {
      for (const how of ['lease', 'buy']) {
        const list = groups.get(`${f}|${how}`);
        const plan = list ? buildPlan(strategy, [...list], dests) : null;
        if (plan) plans.push(plan);
      }
    }
    // A strategy whose best plan flies the same routes as an earlier one adds nothing new: the next-best that differs.
    const destsOf = (i: ChoiceIdea) => String(i.params.routes).split(', ').map((r) => r.split(' ')[0]!);
    const taken = new Set(chosen.flatMap(destsOf));
    const fresh = plans.filter((p) => {
      const d = destsOf(p);
      return d.filter((x) => taken.has(x)).length < d.length / 2;
    });
    if (!fresh.length) continue;
    fresh.sort((x, y) => (y.forecastUsd ?? 0) - (x.forecastUsd ?? 0));
    const best = fresh[0]!;
    chosen.push(best);
    const other = otherWay(strategy, best);
    if (other) chosen.push(other);
  }
  // Nothing pays from this hub with this business model: the founders say so once (rather than an empty inbox), with
  // what real start-ups do — a low-cost model, routes nobody flies non-stop, or another home airport (2026-12-08).
  if (!chosen.length) {
    if ((airline.mgmt.reviewed.startupCount ?? 0) === 1) postMessage(state, { airlineId: airline.id, kind: 'startupNoPlan', level: 'caution', params: { hub: hub.iata ?? hub.id, model: setupOf(airline).model } });
    return;
  }
  // One plan to start with: the strategies in the model's order, each with its lease and purchase side by side.
  proposeChoice(state, world, airline, 'fleet', m, chosen, true, true);
}

/** Every day: start-up plans for airlines with no aircraft (again each month while they have none, the first six months),
 * and planned routes
 * waiting for their crews. */
/** A new subsidiary's founding team plans its first aircraft this many days before the certificate. */
const PLAN_BEFORE_CERTIFICATE_DAYS = 90;

export function startupDailyStep(state: GameState, world: EngineWorld): void {
  for (const airline of Object.values(state.airlines)) {
    if (airline.controller !== 'human' || !airline.mgmt) continue;
    const mg = airline.mgmt;
    const fleet = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && !isFreighter(getAircraftType(a.typeId)));
    // A new subsidiary plans from about three months before its certificate (aircraft arrive in 1–3 months).
    if (!fleet.length && certified(airline, state.time + PLAN_BEFORE_CERTIFICATE_DAYS * DAY) && !Object.values(state.routes).some((r) => r.airlineId === airline.id) && !mg.proposals.some((p) => p.kind === 'startupPlan') && state.time - (mg.reviewed.startup ?? -Infinity) >= 28 * DAY && (mg.reviewed.startupCount ?? 0) < 6) {
      startupPlans(state, world, airline);
    }
    for (const a of fleet) if (a.status === 'active' && a.plan?.retryAt !== undefined && a.plan.retryAt <= state.time) a.plan.replaces ? plannedArrival(state, world, a) : openPlannedRoutes(state, world, airline, a);
  }
}

/**
 * A start-up plan's aircraft has arrived: its routes open with a timetable the planners work out (as a head of network
 * would). Without the crews there yet, agency crews are booked (when HR plans) and the routes open when they arrive.
 */
function openPlannedRoutes(state: GameState, world: EngineWorld, airline: Airline, aircraft: Aircraft): void {
  const plan = aircraft.plan;
  const hub = world.airportById.get(plan?.station ?? airline.hubId);
  if (!plan?.destinations?.length || !hub) return;
  // A new subsidiary's certificate isn't there yet: the routes open on that day (Phase 11.3).
  if (!certified(airline, state.time)) {
    plan.retryAt = airline.certificateAt!;
    return;
  }
  // Routes to countries with a bilateral agreement: the designations are asked for (if not yet) and the routes wait.
  const due = applyForRoutes(state, world, airline, hub, plan.destinations);
  if (due !== null && due > state.time) {
    if (plan.retryAt === undefined || plan.retryAt < due) {
      plan.retryAt = due + DAY;
      postMessage(state, { airlineId: airline.id, kind: 'planWaitsRights', level: 'info', params: { registration: aircraft.registration, routes: plan.destinations.map((id) => world.airportById.get(id)?.iata ?? id).join(', '), date: due } });
    }
    return;
  }
  let failure: { route: string; error: string; airport?: string } | null = null;
  /** The command that opens the plan's i-th route, planned on the timetable as it is in `game`; null: no room for it. */
  const commandFor = (game: GameState, i: number): Command | null => {
    const id = plan.destinations![i]!;
    const d = world.airportById.get(id);
    const a = game.aircraft[aircraft.id]!;
    if (!d || Object.values(game.routes).some((r) => r.airlineId === airline.id && !r.charter && !r.freight && r.originId === hub.id && r.destinationId === id)) return null;
    // Decided with its exact timetable (2026-12-24).
    const exact = plan.open?.[i];
    if (exact) return { type: 'OpenRoute', airlineId: airline.id, payload: exact };
    const kind = plan.seasons?.[i] ?? null;
    const season = kind ? { kind } : undefined;
    const free = WEEKLY_AVAILABLE_HOURS[getAircraftType(a.typeId).category] - aircraftHours(game, a.id, undefined, season);
    const o: FleetOption = { how: 'lease', type: getAircraftType(a.typeId), seats: a.seats, cabin: a.cabin, builtYear: a.builtYear, arrival: game.time, weeklyUsd: 0, upfrontUsd: 0, priceUsd: 0 };
    const freq = Math.min(plan.frequencies?.[i] ?? 14, roundTrips(o, hub, d, free * 0.95));
    if (freq < 1) return null;
    const fare = plan.fares?.[i] ?? 1;
    const payload = { destinationId: id, originId: hub.id, aircraftId: a.id, frequency: freq, fareFactor: fare, ...(season ? { season } : {}) };
    if (game.options.scheduling !== 'detailed') return { type: 'OpenRoute', airlineId: airline.id, payload };
    const specs = newRouteSpecs(game, world, { ...draftRoute(airline.id, hub, d), ...(season ? { season } : {}) }, a, freq, headsOf(game, airline).network ?? FOUNDERS, fare, true);
    return specs ? { type: 'OpenRoute', airlineId: airline.id, payload: { ...payload, frequency: specs.length, flights: specs } } : null;
  };
  const nameOf = (i: number) => `${hub.iata}–${world.airportById.get(plan.destinations![i]!)?.iata ?? '?'}${plan.seasons?.[i] ? ` ${plan.seasons[i] === 'summer' ? '☀' : '❄'}` : ''}`;
  // One route after the other, each tried on a copy first: those with crews open now, the others wait for theirs
  // (2026-12-24; before, all waited two weeks and then flew with whoever was there).
  const opened: number[] = [];
  const waiting: number[] = [];
  let short: GameState | null = null;
  for (const i of plan.destinations.keys()) {
    const sim = lightCopy(short ?? state);
    let command = commandFor(sim, i);
    if (!command) continue;
    let res = applyCommand(sim, world, command);
    // Simple scheduling: fewer round trips where the week has no gap for all of them (2026-12-28).
    while (!res.ok && res.error === 'aircraftBusy' && command.type === 'OpenRoute' && !command.payload.flights && command.payload.frequency > 2) {
      command = { ...command, payload: { ...command.payload, frequency: command.payload.frequency - 1 } };
      res = applyCommand(sim, world, command);
    }
    if (!res.ok) {
      failure ??= { route: nameOf(i), error: res.error, ...(res.slots ? { airport: world.airportById.get(res.slots.airportId)?.iata ?? res.slots.airportId } : {}) };
      continue;
    }
    if (!short && (!airline.crew || crewsFit(state, sim, world, airline.id)) && applyCommand(state, world, command).ok) opened.push(i);
    else {
      short = sim;
      waiting.push(i);
    }
  }
  if (opened.length) postMessage(state, { airlineId: airline.id, kind: 'planRoutesOpened', level: 'info', params: { registration: aircraft.registration, routes: opened.map(nameOf).join(', ') } });
  if (waiting.length && short) {
    const first = plan.retryAt === undefined;
    const routes = waiting.map(nameOf).join(', ');
    keepRoutes(aircraft, waiting);
    // HR books contract crews at once; the routes are looked at again when the next people are ready.
    if (airline.crew?.auto) bookAgency(state, crewGaps(short, world, airline.id, 2 * DAY), airline.id);
    const next = (airline.crew?.stations[hub.id]?.pipeline ?? []).map((b) => b.readyAt).filter((t) => t > state.time);
    aircraft.plan!.retryAt = Math.min(...next.map((t) => t + DAY), state.time + 14 * DAY);
    if (first || opened.length) postMessage(state, { airlineId: airline.id, kind: 'planWaitsCrews', level: 'info', params: { registration: aircraft.registration, routes, date: crewsReady(state, short, world, airline).at } });
    return;
  }
  delete aircraft.plan;
  if (opened.length) return;
  // Say why (2026-12-11: at a full airport the plan used to vanish silently and the aircraft stood idle).
  const f = failure as { route: string; error: string; airport?: string } | null;
  // The head of network looks for other work for it at once; only without any the player hears about it (2026-12-24).
  const head = headsOf(state, airline).network;
  const other = head ? openRouteIdea(state, world, airline, head, { aircraftId: aircraft.id, onNone: () => {} }) : 'none';
  if (other === 'proposed') return;
  if (f) postMessage(state, { airlineId: airline.id, kind: 'planRoutesFailed', level: 'caution', params: { registration: aircraft.registration, route: f.route, reason: f.airport ? 'slots' : 'other', airport: f.airport ?? '' } });
}

// ─── On arrival ─────────────────────────────────────────────────────────────────

/** A planned aircraft has arrived: it takes over the old aircraft's flights (which then leaves), or the head of network
 * plans its flights. */
export function plannedArrival(state: GameState, world: EngineWorld, aircraft: Aircraft): void {
  const plan = aircraft.plan;
  const airline = state.airlines[aircraft.airlineId];
  if (!airline) return;
  // An aircraft the player got without a plan: the head of network looks for work for it at once.
  if (!plan) {
    const head = headsOf(state, airline).network;
    if (head) openRouteIdea(state, world, airline, head, { aircraftId: aircraft.id });
    return;
  }
  delete aircraft.plan;
  if (plan.station !== airline.hubId && airline.bases?.some((b) => b.airportId === plan.station)) {
    aircraft.baseId = plan.station;
    aircraft.locationId = plan.station;
  }
  const params = { registration: aircraft.registration, reason: plan.reason };
  if (plan.replaces) {
    const old = state.aircraft[plan.replaces];
    if (!old || old.airlineId !== airline.id) {
      postMessage(state, { airlineId: airline.id, kind: 'planArrived', level: 'info', params });
      return;
    }
    const pkg = swapPackage(state, world, old.id, aircraft.id, getAircraftType(aircraft.typeId));
    // The new type's crews first (2026-12-24: a regional jet took over flights weeks before anybody was trained on it,
    // so they were cancelled): until then the old aircraft keeps flying, at most three months.
    if (airline.crew && pkg.size && state.time < (plan.waitUntil ??= state.time + REPLACE_WAIT_DAYS * DAY)) {
      const sim = lightCopy(state);
      const done = applyPackage(sim, world, airline.id, [...pkg].map(([routeId, flights]) => ({ routeId, flights }))).ok;
      if (done && !crewsFit(state, sim, world, airline.id)) {
        if (airline.crew.auto) bookAgency(state, crewGaps(sim, world, airline.id, 2 * DAY), airline.id);
        if (plan.retryAt === undefined) postMessage(state, { airlineId: airline.id, kind: 'replacementWaits', level: 'info', params: { ...params, old: old.registration, date: crewsReady(state, sim, world, airline).at } });
        aircraft.plan = { ...plan, retryAt: state.time + 7 * DAY };
        return;
      }
    }
    const ok = pkg.size > 0 && applyPackage(state, world, airline.id, [...pkg].map(([routeId, flights]) => ({ routeId, flights }))).ok;
    if (!ok) {
      postMessage(state, { airlineId: airline.id, kind: 'replacementFailed', level: 'caution', params: { ...params, old: old.registration } });
      const head = headsOf(state, airline).network;
      if (head) openRouteIdea(state, world, airline, head, { aircraftId: aircraft.id });
      return;
    }
    if (old.lease) returnLeased(state, world, airline.id, old.id, old.lease.endAt > state.time && old.lease.lessor !== aircraft.lease?.lessor); // (no fee when the same owner swaps aircraft)
    else if (old.owned) disposeAircraft(state, world, airline.id, old.id, 'sell');
    postMessage(state, { airlineId: airline.id, kind: 'replacementDone', level: 'info', params: { ...params, old: old.registration } });
    return;
  }
  // A start-up plan's aircraft: the routes the player chose with the plan open now (the head of network, if there is one,
  // fills any hours left in the weekly look at idle aircraft).
  if ((plan.reason === 'startup' || plan.reason === 'newRoute' || plan.reason === 'growth') && plan.destinations?.length) {
    aircraft.plan = plan;
    openPlannedRoutes(state, world, airline, aircraft);
    return;
  }
  const head = headsOf(state, airline).network;
  postMessage(state, { airlineId: airline.id, kind: 'planArrived', level: 'info', params });
  if (!head) return;
  if (plan.reason === 'newRoute' || plan.reason === 'growth') openRouteIdea(state, world, airline, head, { aircraftId: aircraft.id, ...(plan.destinationId ? { destinationId: plan.destinationId } : {}) });
  else if (plan.reason === 'more' && plan.routeId) moreFlightsIdea(state, world, airline, head, aircraft, plan.routeId);
}

/** Routes looked at for more flights with one aircraft. */
const MORE_ROUTES = 5;

/**
 * More flights on the airline's own full routes with an aircraft that has time (2026-12-25): what a big network airline does
 * with a spare aircraft before it opens one new destination after another.
 */
export function moreOnOwnRoutes(state: GameState, world: EngineWorld, airline: Airline, m: Manager, aircraft: Aircraft): 'proposed' | 'none' {
  const type = getAircraftType(aircraft.typeId);
  const station = stationOf(airline, aircraft);
  const weeks = state.finance[airline.id]?.history.slice(-4) ?? [];
  const waiting = new Set(airline.mgmt!.proposals.map((p) => p.target));
  const full = Object.values(state.routes)
    .filter((r) => r.airlineId === airline.id && r.originId === station && !r.charter && !r.freight && !outOfSeason(r, state.time) && !waiting.has(`tt|${r.id}`))
    .filter((r) => r.distanceKm <= type.rangeKm * 0.9 && (world.airportById.get(r.destinationId)?.longestRunwayM ?? 0) >= type.takeoffM && (type.category !== 'widebody' || r.distanceKm > 3000))
    .map((r) => {
      const sum = weeks.reduce((n, w) => ({ pax: n.pax + (w.routes[r.id]?.pax ?? 0), seats: n.seats + (w.routes[r.id]?.seats ?? 0) }), { pax: 0, seats: 0 });
      return { r, lf: sum.seats ? sum.pax / sum.seats : 0 };
    })
    .filter((x) => x.lf >= 0.75)
    .sort((x, y) => y.lf - x.lf)
    .slice(0, MORE_ROUTES);
  let best: { routeId: string; gain: number } | null = null;
  for (const { r } of full) {
    const b = bestExtra(state, world, airline, aircraft, r.id);
    if (b && b.gain > 0 && (!best || b.gain > best.gain)) best = { routeId: r.id, gain: b.gain };
  }
  if (!best) return 'none';
  moreFlightsIdea(state, world, airline, m, aircraft, best.routeId);
  return 'proposed';
}

/** From here a flight counts as long haul in planning. */
const LONG_HAUL_KM = 3000;
/** Day patterns for a few more long flights a week (Monday = bit 0). */
const THREE_DAYS = [0b0010101, 0b0101010, 0b1010010];
const TWO_DAYS = [0b0010001, 0b0100010, 0b1000100, 0b0001001];

/** The best one to three daily round trips more on a route with an aircraft (long haul: two to seven a week). */
function bestExtra(state: GameState, world: EngineWorld, airline: Airline, aircraft: Aircraft, routeId: string) {
  const ground = pairsOfRoute(state, routeId)[0]?.groundMin ?? 45;
  let best: { specs: ReturnType<typeof specsOf>; gain: number; count: number } | null = null;
  const route = state.routes[routeId]!;
  const added: { dep: number; days: number; groundMin: number }[][] = [];
  if (route.distanceKm > LONG_HAUL_KM) {
    // Long haul: two, three or seven more a week, at the hours such flights leave (2026-12-25).
    for (const t of longDepartures(tripShape(world, aircraft.typeId, route, state.time), 2, minTurn(state, airline.id, getAircraftType(aircraft.typeId).category)))
      for (const days of [DAYS_ALL, ...THREE_DAYS, ...TWO_DAYS]) added.push([{ dep: t.dep, days, groundMin: t.ground }]);
  } else for (const deps of [[7 * 60], [7 * 60, 13 * 60], [7 * 60, 13 * 60, 19 * 60], [13 * 60], [19 * 60]]) added.push(deps.map((dep) => ({ dep, days: DAYS_ALL, groundMin: ground })));
  // Over the year, and after the crews who fly them (2026-12-25: extra flights had been valued without crews).
  const type = getAircraftType(aircraft.typeId);
  const tripCrew = crewCostPerBlockHourUsd(world, airline, type, aircraft.seats, aircraft.cabin, route.originId) * conditionsOf(state, world).levels.costs * roundTripHours(type, route.distanceKm);
  const year = route.season ? 1 : yearFactor(state, world, [routeId]);
  for (const extra of added) {
    const specs = [...specsOf(state, routeId), ...extra.map((x) => ({ aircraftId: aircraft.id, ...x }))];
    const week = tryPackage(state, world, airline, new Map([[routeId, specs]]));
    const gain = week === null ? null : week * year - tripCrew * extra.reduce((n, x) => n + dayCount(x.days), 0);
    if (gain !== null && (!best || gain > best.gain)) best = { specs, gain, count: extra.reduce((n, x) => n + dayCount(x.days), 0) };
  }
  return best;
}

/** The head of network puts the new aircraft on its full route: the best one to three daily round trips. */
function moreFlightsIdea(state: GameState, world: EngineWorld, airline: Airline, m: Manager, aircraft: Aircraft, routeId: string): void {
  const route = state.routes[routeId];
  if (!route) return;
  const best = bestExtra(state, world, airline, aircraft, route.id);
  if (!best) return;
  const outlook = routeOutlook(state, world, route);
  const est = best.gain + gauss(`more|${aircraft.id}|${state.time}`) * noiseOf(m) * 0.04 * (outlook?.revenue ?? best.gain);
  const code = (id: string) => world.airportById.get(id)?.iata ?? id;
  propose(state, world, airline, 'network', {
    kind: 'addFlights',
    target: `tt|${route.id}`,
    params: { route: `${code(route.originId)}–${code(route.destinationId)}`, count: best.count },
    command: { type: 'UpdateTimetable', airlineId: airline.id, payload: { routes: [{ routeId: route.id, flights: best.specs }] } },
    forecastUsd: Math.round(est),
    actualUsd: Math.round(best.gain),
  });
}

// ─── Joint plans (2026-12-09) ────────────────────────────────────────────────────

/**
 * Each department's part of an aircraft proposal: network (routes or flights it takes over), revenue (entry fares),
 * product (the cabin it arrives in) and HR (the crews it needs and when they are ready).
 */
export function aircraftParts(state: GameState, world: EngineWorld, airline: Airline, o: FleetOption, need: Need, plan: AircraftPlan): PackagePart[] {
  const heads = headsOf(state, airline);
  const code = (id: string) => world.airportById.get(id)?.iata ?? id;
  const part = (dept: Department, key: string, params: Record<string, string | number>): PackagePart => ({ dept, key, params, ...(heads[dept] ? { name: heads[dept]!.name } : {}) });
  const parts: PackagePart[] = [];
  const station = code(plan.station);
  // Network.
  if (plan.destinations?.length) {
    const mark = (i: number) => (plan.seasons?.[i] ? ` ${plan.seasons[i] === 'summer' ? '☀' : '❄'}` : '');
    parts.push(part('network', 'routes', { routes: plan.destinations.map((d, i) => `${station}–${code(d)} ${plan.frequencies?.[i] ?? 7}×${mark(i)}`).join(', '), count: plan.destinations.length }));
    // Revenue: entry fares.
    parts.push(part('revenue', 'fares', { fares: plan.destinations.map((d, i) => `${station}–${code(d)} ${Math.round((plan.fares?.[i] ?? 1) * 100)} %`).join(', ') }));
  } else if (need.old) parts.push(part('network', 'takesOver', { registration: need.old.registration }));
  else if (need.route) parts.push(part('network', 'more', { route: `${code(need.route.originId)}–${code(need.route.destinationId)}` }));
  // Product: the cabin it arrives in.
  const layout = layoutsOf(airline, o.type.id)[0];
  if (layout) parts.push(part('product', 'layout', { name: layout.name, cabin: cabinCode(layout.cabin) }));
  else if (o.fit) parts.push(part('product', 'newLayout', { name: o.fit.name, cabin: cabinCode(o.fit.cabin) }));
  else parts.push(part('product', 'noLayout', { cabin: cabinCode(o.cabin) }));
  // HR: pilots of the family at the station, those flying now, and what this aircraft adds.
  const { family, have, needed } = pilotsForOneMore(state, airline, o.type.id, plan.station, need.old?.typeId);
  const ready = MONTHS(Math.max(o.arrival, state.time + (HIRE_WEEKS + TYPE_RATING_WEEKS) * 7 * DAY));
  if (!needed) parts.push(part('flightops', 'crewsThere', { family }));
  else if (!have) parts.push(part('flightops', 'newFamily', { family, pilots: needed, weeks: HIRE_WEEKS + TYPE_RATING_WEEKS, cost: Math.round(needed * TYPE_RATING_USD * priceLevelAt(state.time)), ready }));
  else parts.push(part('flightops', 'hire', { family, pilots: needed, weeks: HIRE_WEEKS + TYPE_RATING_WEEKS, ready }));
  return parts;
}

// ─── A new base as a joint plan (2026-12-09) ─────────────────────────────────────

/** A base is looked at at most this often (days), and only while the airline earns money. */
const BASE_REVIEW_DAYS = 182;

/**
 * Heads of fleet and network together: is there an airport in the airline's market (own country, EU single market)
 * where a base with one leased aircraft would earn money — its routes from there at their entry fares, the aircraft, the
 * crews at local pay and the base's running costs? Proposed as one plan: open the base and lease the aircraft for it;
 * the routes open when it arrives.
 */
export function basePlanReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager, spareBook: number): void {
  const mg = airline.mgmt!;
  const asked = !!pursued(airline, 'bases');
  if (state.time - (mg.reviewed.base ?? -Infinity) < (asked ? 60 : BASE_REVIEW_DAYS) * DAY || !earning(state, airline)) return;
  mg.reviewed.base = state.time;
  const hub = world.airportById.get(airline.hubId);
  if (!hub) return;
  const stations = new Set(stationsOf(airline));
  const toBook = usdToBook(state, airline.currency);
  const level = priceLevelAt(state.time);
  const setupUsd = BASE_SETUP_USD * level;
  const runWeekUsd = (BASE_RUN_USD_YEAR * level) / 52;
  // The airline's most common aircraft category (a base flies what the airline knows).
  const counts = new Map<AircraftCategory, number>();
  for (const a of Object.values(state.aircraft)) if (a.airlineId === airline.id) counts.set(getAircraftType(a.typeId).category, (counts.get(getAircraftType(a.typeId).category) ?? 0) + 1);
  const category = [...counts].sort((x, y) => y[1] - x[1])[0]?.[0] ?? 'narrowbody';
  // A group keeps its airlines to their own hubs: Lufthansa wouldn't let Austrian open a base in Berlin (2026-12-25).
  const ownGroupHubs = airline.board?.owner === 'group';
  const allowed = [...world.airportById.values()].filter(
    (a) => !stations.has(a.id) && (!ownGroupHubs || a.country === hub.country) && (a.size === 'large' || a.size === 'medium') && a.marketPop >= 800_000 && distanceKm(a, hub) >= 300 && !baseRight(state, world, airline, a.id),
  );
  // The biggest markets, and big markets with few routes today (where real airlines open bases: less competition).
  const routesAt = (a: Airport) => world.realAirlines?.routesAt(a.id).length ?? 0;
  const biggest = [...allowed].sort((x, y) => y.marketPop - x.marketPop).slice(0, 3);
  const underserved = allowed.filter((a) => routesAt(a) >= 15).sort((x, y) => y.marketPop / (20 + routesAt(y)) - x.marketPop / (20 + routesAt(x))).slice(0, 4);
  const candidates = [...new Set([...biggest, ...underserved])];
  const sigma = noiseOf(m);
  const ideas: ChoiceIdea[] = [];
  for (const base of candidates) {
    const need: Need = { key: `base|${base.id}`, reason: 'newRoute', station: base.id, minSeats: 100, maxSeats: 240, rangeKm: 2500, runwayM: longestRunway(base), category, from: state.time, to: state.time + 200 * DAY };
    const leases = optionsFor(state, airline, need).filter((o) => o.how === 'lease');
    let best: { o: FleetOption; routes: PlannedRoute[]; truth: number } | null = null;
    for (const o of leases.slice(0, 4)) {
      const r = newRouteValue(state, world, airline, o, base, destinationsFrom(state, world, airline, base));
      if (!r) continue;
      const overhead = (overheadPerDayUsd(world, base.country, 1) - overheadPerDayUsd(world, base.country, 0)) * 7 * level * overheadFactor(airline);
      const truth = r.value - o.weeklyUsd - overhead - runWeekUsd;
      if (!best || truth > best.truth) best = { o, routes: r.routes, truth };
    }
    if (!best || (setupUsd + best.o.upfrontUsd) * toBook > spareBook) continue;
    best.o = withCabin(state, world, airline, need, { o: best.o, truth: best.truth }, best.routes.map((r) => r.d)).o;
    const est = best.truth + gauss(`base|${base.id}|${state.time}`) * sigma * 0.25 * best.o.weeklyUsd;
    if (est <= (asked ? BUSINESS_PLAN.minGainShare : P.minGainShare) * best.o.weeklyUsd) continue;
    const plan: AircraftPlan = { reason: 'newRoute', station: base.id, destinationId: best.routes[0]!.d.id, destinations: best.routes.map((r) => r.d.id), frequencies: best.routes.map((r) => r.freq), fares: best.routes.map((r) => r.fare), ...seasonsOf(best.routes) };
    const parts = aircraftParts(state, world, airline, best.o, need, plan);
    parts.unshift({ dept: 'network', key: 'base', params: { airport: base.iata ?? base.id, setup: Math.round(setupUsd), yearly: Math.round(BASE_RUN_USD_YEAR * level) }, ...(headsOf(state, airline).network ? { name: headsOf(state, airline).network!.name } : {}) });
    parts.splice(1, 0, { dept: 'fleet', key: 'stationed', params: { type: best.o.type.name, seats: best.o.seats, airport: base.iata ?? base.id }, name: m.name });
    const spread = 1.3 * sigma * 0.25 * best.o.weeklyUsd;
    ideas.push({
      kind: 'basePlan',
      target: 'base',
      params: { airport: base.iata ?? base.id, city: cityOf(base.iata, base.city), type: best.o.type.name, routes: best.routes.length },
      command: {
        type: 'ApplyPlan',
        airlineId: airline.id,
        payload: { commands: [{ type: 'OpenBase', airlineId: airline.id, payload: { airportId: base.id } }, { type: 'AcquireAircraft', airlineId: airline.id, payload: { how: 'lease', offerId: best.o.offerId!, typeId: best.o.type.id, builtYear: best.o.builtYear, ...(best.o.fit ? { fit: best.o.fit } : {}), plan } }] },
      },
      forecastUsd: Math.round(est),
      actualUsd: Math.round(best.truth),
      parts,
      memo: { low: Math.round(est - spread), high: Math.round(est + spread), cashNowUsd: Math.round(setupUsd + best.o.upfrontUsd), startAt: best.o.arrival, facts: { type: best.o.type.name, rentUsd: Math.round(best.o.priceUsd), costWeekUsd: Math.round(best.o.weeklyUsd + runWeekUsd) } },
    });
  }
  if (ideas.length) proposeChoice(state, world, airline, 'fleet', m, ideas, true);
}

const longestRunway = (a: Airport) => Math.max(0, ...a.runways.filter((r) => r.surface !== 'soft').map((r) => r.lengthM));


// ─── The player's own idea: an aircraft (2026-12-13) ──────────────────────────────

/** An aircraft the player asks the managers about: a lease offer, a used aircraft for sale or a new one from the factory,
 * for new routes from a station or to replace one of the fleet. */
export interface AircraftIdea {
  how: 'lease' | 'buy' | 'order';
  offerId?: string;
  typeId?: string;
  replaces?: string;
  station?: string;
}
export interface AskAnswer {
  error?: string;
  /** The player's idea first, then the alternatives the heads think better. */
  ideas: (ChoiceIdea & { reasons: AskReason[]; verdict: 'go' | 'doubt' | 'against' })[];
}

/** The player's chosen aircraft as a fleet option (null: the offer is gone or the type can't be ordered). */
function optionOf(state: GameState, airline: Airline, idea: AircraftIdea): FleetOption | null {
  const year = yearOf(state.time);
  const arrivalIn = (days: number) => startOfDay(state.time) + days * DAY + 9 * 60;
  if (idea.how === 'lease') {
    const o = state.market.offers.find((x) => x.id === idea.offerId && x.expiresAt > state.time);
    if (!o) return null;
    const rent = convert(o.monthlyRent, 'USD', state.fx).amount;
    return { how: 'lease', type: getAircraftType(o.typeId), seats: totalSeats(arrivingCabin(airline, o.typeId, o.cabin)), cabin: arrivingCabin(airline, o.typeId, o.cabin), builtYear: o.builtYear, arrival: arrivalIn(o.deliveryDays), weeklyUsd: (rent * 12) / 52, upfrontUsd: convert(o.deposit, 'USD', state.fx).amount, priceUsd: rent, offerId: o.id };
  }
  if (idea.how === 'buy') {
    const o = state.market.sales.find((x) => x.id === idea.offerId && x.expiresAt > state.time);
    if (!o) return null;
    return { how: 'buy', type: getAircraftType(o.typeId), seats: totalSeats(arrivingCabin(airline, o.typeId, o.cabin)), cabin: arrivingCabin(airline, o.typeId, o.cabin), builtYear: o.builtYear, arrival: arrivalIn(o.deliveryDays), weeklyUsd: ownWeeklyUsd(o.priceUsd, year - o.builtYear), upfrontUsd: o.priceUsd, priceUsd: o.priceUsd, offerId: o.id };
  }
  const type = AIRCRAFT_TYPES.find((t) => t.id === idea.typeId);
  if (!type || isFreighter(type) || orderBlockIn(state, type)) return null;
  const style = orderStyle(airline, type);
  const cabin = arrivingCabin(airline, type.id, standardCabin(type, style));
  const arrival = deliverySlots(state, airline.id, type.id, 1)[0]!;
  const price = newPriceUsd(type, 1, year);
  const dueNow = PAYMENT_PLAN.filter((p) => p.monthsBefore === 'signing' || (typeof p.monthsBefore === 'number' && addMonths(arrival, -p.monthsBefore) <= state.time)).reduce((n, p) => n + p.share, 0);
  return { how: 'order', type, seats: totalSeats(cabin), cabin, builtYear: yearOf(arrival), arrival, weeklyUsd: ownWeeklyUsd(price, 0), upfrontUsd: price * dueNow, priceUsd: price, style };
}

/**
 * The head of fleet (and the others) on an aircraft the player has in mind (2026-12-13): what it would fly and earn
 * (new routes from the station, or the flights of the aircraft it replaces), what it costs over the years, whether it
 * fits the fleet (family, size, runway, range, business model), the cash and the crews — with a verdict and the
 * reasons, plus up to two other aircraft the head thinks better for the same job.
 */
export function askAircraft(state: GameState, world: EngineWorld, airline: Airline, m: Manager, idea: AircraftIdea): AskAnswer {
  const o = optionOf(state, airline, idea);
  if (!o) return { error: idea.how === 'order' ? 'orderBlocked' : 'offerGone', ideas: [] };
  const old = idea.replaces ? state.aircraft[idea.replaces] : undefined;
  if (idea.replaces && (!old || old.airlineId !== airline.id)) return { error: 'aircraftUnknown', ideas: [] };
  const stationId = old ? stationOf(airline, old) : idea.station ?? airline.hubId;
  const station = world.airportById.get(stationId);
  if (!station) return { error: 'airportUnknown', ideas: [] };
  const reasons: AskReason[] = [];
  let need: Need;
  if (old) {
    const { km, runway } = routeNeeds(state, world, old);
    const reason: PlanReason = o.seats > old.seats * 1.1 ? 'bigger' : o.seats < old.seats * 0.9 ? 'smaller' : 'renewal';
    need = { key: `ask|${old.id}`, reason, station: stationId, old, minSeats: 0, maxSeats: 1e9, rangeKm: km, runwayM: runway, from: 0, to: Infinity };
    if (o.type.rangeKm * 0.9 < km) reasons.push({ key: 'range', tone: 'bad', params: { km: Math.round(km), range: o.type.rangeKm, registration: old.registration } });
    if (o.type.takeoffM > runway) reasons.push({ key: 'runwayRoutes', tone: 'bad', params: { registration: old.registration } });
  } else {
    need = { key: 'ask|new', reason: 'newRoute', station: stationId, category: o.type.category, minSeats: o.seats * 0.7, maxSeats: o.seats * 1.35, rangeKm: 300, runwayM: station.longestRunwayM, from: 0, to: Infinity };
  }
  if (o.type.takeoffM > station.longestRunwayM) reasons.push({ key: 'runway', tone: 'bad', params: { airport: station.iata ?? station.id, need: o.type.takeoffM, have: station.longestRunwayM } });
  // The business model's fleet.
  const profile = planOf(airline);
  const families = familiesOf(state, airline);
  if (!profile.categories.includes(o.type.category) && !families.some((f) => f.category === o.type.category)) reasons.push({ key: 'notModel', tone: 'info', params: { category: o.type.category } });
  if (profile.singleFamily && families.length && !families.some((f) => f.family === ratingFamily(o.type.id))) reasons.push({ key: 'singleFamily', tone: 'bad', params: { family: families[0]!.family } });
  // Fleet commonality.
  const newYear = newFamilyUsdYear(state, airline, o.type.id);
  if (newYear > 0) reasons.push({ key: 'newFamily', tone: 'bad', params: { family: ratingFamily(o.type.id), usd: Math.round(newYear) } });
  else reasons.push({ key: 'sameFamily', tone: 'good', params: { family: ratingFamily(o.type.id) } });
  if (old && ratingFamily(old.typeId) !== ratingFamily(o.type.id)) {
    const share = familyShareUsdWeek(state, airline, old.typeId) * 52;
    if (share > 0) reasons.push({ key: 'commonality', tone: 'good', params: { family: ratingFamily(old.typeId), usd: Math.round(share) } });
  }
  // Money: the cash it needs now against the reserve the head keeps, and the bank's view.
  const week = state.finance[airline.id]?.history.at(-1);
  const toBook = usdToBook(state, airline.currency);
  const reserveBook = (week ? pnlCosts(week.lines) : 0) * (airline.parentRating ? P.groupReserveWeeks : P.reserveWeeks) * leant(airline, 'finance', 1, { safety: LEAN.safety, invest: LEAN.invest });
  const spareUsd = (airline.cash.amount - reserveBook) / toBook;
  if (o.upfrontUsd > spareUsd) reasons.push({ key: 'cash', tone: 'bad', params: { need: Math.round(o.upfrontUsd), spare: Math.round(Math.max(0, spareUsd)) } });
  const rating = creditView(state, airline).rating;
  if (P.weakRatings.includes(rating) && o.how !== 'lease') reasons.push({ key: 'weakRating', tone: 'bad', params: { rating } });
  // What it would do and earn.
  const dests = destinationsFrom(state, world, airline, station);
  const w = weigh(state, world, airline, need, o, dests);
  const sigma = noiseOf(m, m.specialty === 'leasing' || m.specialty === (o.type.category === 'widebody' ? 'widebody' : 'narrowbody'));
  const spreadOf = (x: FleetOption, ww: Weighed) => 1.3 * sigma * 0.25 * Math.max(x.weeklyUsd, Math.abs(ww.truth));
  const estOf = (x: FleetOption, ww: Weighed) => ww.truth + (gauss(`ask|${need.key}|${x.how}|${x.type.id}|${x.offerId ?? ''}|${state.time}`) * spreadOf(x, ww)) / 1.3;
  const answer: AskAnswer = { ideas: [] };
  const weighed = w ? withCabin(state, world, airline, need, w, dests) : { o, truth: -o.weeklyUsd };
  const est = estOf(o, weighed);
  if (!w) reasons.push({ key: old ? 'cannotTakeOver' : 'nothingToFly', tone: 'bad', params: { ...(old ? { registration: old.registration } : {}), station: station.iata ?? station.id } });
  else if (w.routes?.length) reasons.push({ key: 'flies', tone: 'info', params: { routes: w.routes.map((r) => `${station.iata ?? station.id}–${world.airportById.get(r.id)?.iata ?? r.id} ${r.freq}×`).join(', ') } });
  else if (old) reasons.push({ key: 'takesOver', tone: 'info', params: { registration: old.registration } });
  if (w?.fee) reasons.push({ key: 'returnFee', tone: 'bad', params: { usd: Math.round(w.fee), registration: old?.registration ?? '' } });
  reasons.unshift({ key: est > P.minGainShare * o.weeklyUsd ? 'pays' : est > 0 ? 'paysLittle' : 'loses', tone: est > P.minGainShare * o.weeklyUsd ? 'good' : 'bad', params: { usd: Math.round(Math.abs(est)) } });
  const bad = reasons.filter((r) => r.tone === 'bad' && !['newFamily', 'paysLittle'].includes(r.key)).length;
  const verdict = est > P.minGainShare * o.weeklyUsd && !bad ? 'go' : est > 0 && bad <= 1 ? 'doubt' : 'against';
  answer.ideas.push({ ...acquireIdea(state, world, airline, need, weighed, est, spreadOf(o, weighed)), reasons, verdict });
  // Better ways to do the same job, as the head sees them (affordable, other type or way).
  const better: { w: Weighed; est: number }[] = [];
  for (const x of optionsFor(state, airline, old ? { ...need, minSeats: old.seats * 0.8, maxSeats: old.seats * 1.3 } : need)) {
    if ((x.how === o.how && x.type.id === o.type.id) || x.upfrontUsd > spareUsd) continue;
    if (P.weakRatings.includes(rating) && x.how !== 'lease') continue;
    const xw = weigh(state, world, airline, need, x, dests);
    if (!xw) continue;
    const xe = estOf(x, xw);
    if (xe > Math.max(est, 0) + Math.max(1000, 0.1 * Math.abs(est))) better.push({ w: xw, est: xe });
  }
  better.sort((x, y) => y.est - x.est);
  const seen = new Set<string>();
  for (const b of better) {
    const key = `${b.w.o.type.id}|${b.w.o.how}`;
    if (seen.has(key) || seen.size >= 2) continue;
    seen.add(key);
    answer.ideas.push({ ...acquireIdea(state, world, airline, need, withCabin(state, world, airline, need, b.w, dests), b.est, spreadOf(b.w.o, b.w)), reasons: [{ key: 'better', tone: 'good', params: { usd: Math.round(b.est - est) } }], verdict: 'go' });
  }
  if (answer.ideas.length > 1) reasons.push({ key: 'alternatives', tone: 'info', params: { count: answer.ideas.length - 1 } });
  return answer;
}
