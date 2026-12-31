// Live bookings (Phase 9.3). Every flight opens for sale weeks before departure (60–120 days by distance). Each day the
// travellers who decide that day arrive — holidaymakers mostly early, business travellers late — and buy the cheapest
// open fare bucket they would pay for; business travellers who need a flexible ticket only take a fixed one if it is
// much cheaper. Buckets stop selling when they reach the seats the airline allows them on the route, or a set number of
// days before departure, so the price of a flight rises as it fills ("dynamic pricing"). How many travellers a flight
// will have in the end comes from the route's market model (economics.ts: competition, timetable, fares, brand),
// worked out once a week; bookings are expected numbers (fractions of passengers), like the rest of the market model.
// When the flight has flown, its bookings replace the market model's passengers and revenue.
import { climateOf } from './climate';
import { outOfSeason } from './seasons';
import { blockFlown, blockSeatsFor, noteBlockLeg } from './charter';
import { groupExtra } from './group';
import { FEE_DISLIKE_BUSINESS, UNNOTICED_LEISURE } from '../data/businessModels';
import { bagShift, bagValueUsd, modelContext, salesCost } from './businessModel';
import { emptyMix } from './travellerMix';
import {
  BOOKING_DAYS,
  BUSINESS_NEEDS_FLEX,
  CURTAIN_ECONOMY_PER_SEAT,
  CURVE_MARKS,
  DEFAULT_BUCKETS,
  MAX_BUCKETS,
  FIXED_TICKET_PENALTY,
  salesOpenDays,
  WILLINGNESS,
  DENIED_OLD_FACTOR,
  DENIED_UNHAPPY,
  NO_SHOW,
  NO_SHOW_DEFAULT,
  NO_SHOW_LONG,
  NO_SHOW_TRANSFER,
  OVERBOOK_SHARE,
  VOLUNTEER_EUR,
  VOLUNTEER_SHARE,
  VOLUNTEER_UNHAPPY,
  type FareBucket,
  type OverbookLevel,
} from '../data/fares';
import { CLASSES } from './cabins';
import { changesOnSale } from './seasonPlan';
import { EXTRA_PULL, RECAPTURE } from '../data/specialDays';
import { dayFactor, daySplit } from './specialDays';
import { dayCount, hasDay, seedOf, weekdayFactor } from './timetable';
import { careEur, eu261Eur } from '../data/maintenance';
import { demandSeason, routeWeek, type FlightClass, type RouteWeek } from './economics';
import { groundContext } from './hub';
import { planFor, rampUp } from './operations';
import { pairBlocks, pairDepartureUtc, pairsByRoute, pairsOfRoute, extrasOf } from './schedule';
import type { Airline, BookingRecord, CabinClass, FlightPair, GameState, Route } from './state';
import { MINUTES_PER_DAY, startOfDay, startOfWeek, toDate, utcOffsetMin, weekdayOf, type SimTime } from './time';
import { routeTransfers } from './transfers';
import { conditionsOf } from './worldEvents';
import { customersOf, noteBooked, noteFlown, packageShare, withPackages } from './holidays';
import { campaignEffect, withCampaign } from './marketing';
import type { ClassFares } from './cabins';
import { loyaltyPull } from './loyalty';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
/** Flights further away than this are sold every third day only (fewer sums, the same bookings in total). */
const FAR_DAYS = 14;
const CLASS_INDEX: Record<CabinClass, number> = { F: 0, J: 1, W: 2, Y: 3 };
type Segment = 'leisure' | 'business' | 'transfer';

/** The airline's buckets for a class (the defaults until it sets its own). */
export const bucketsOf = (airline: Airline | undefined, cls: CabinClass): readonly FareBucket[] => airline?.fares?.[cls] ?? DEFAULT_BUCKETS;

/** Share of a cabin a bucket may sell on a route (the route's own setting, else the bucket's default; null = no limit). */
export function limitOf(route: Route, cls: CabinClass, bucket: FareBucket): number | null {
  const own = route.bucketLimits?.[cls];
  return own && bucket.id in own ? (own[bucket.id] ?? null) : bucket.share;
}

// ─── Travellers ─────────────────────────────────────────────────────────────────

/** Standard normal distribution (Abramowitz–Stegun 7.1.26). */
function normalCdf(x: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(x * x) / 2);
  return x >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

const wtpCache = new Map<string, number>();
/** Share of travellers who would pay `price` (relative to the class's fare) or more. */
export function willingToPay(segment: Segment, price: number): number {
  const key = `${segment === 'business' ? 'b' : 'l'}${price}`;
  let v = wtpCache.get(key);
  if (v === undefined) {
    const w = segment === 'business' ? WILLINGNESS.business : WILLINGNESS.leisure;
    v = 1 - normalCdf((Math.log(Math.max(1e-6, price)) - Math.log(w.median)) / w.spread);
    if (wtpCache.size < 10_000) wtpCache.set(key, v);
  }
  return v;
}

/** Share of a segment's bookings made when fewer than `days` days are left before departure. */
export function bookedWithin(segment: Segment, longHaul: boolean, days: number): number {
  const d = segment === 'business' ? BOOKING_DAYS.business : BOOKING_DAYS.leisure;
  return 1 - Math.exp(-Math.max(0, days) / (longHaul ? d.long : d.short));
}

// ─── What each flight can expect ────────────────────────────────────────────────

/** Per operation of a flight and class: local holidaymakers, business travellers and transfer passengers at the base fare. */
export interface FlightDemand {
  classes: Partial<Record<CabinClass, { leisure: number; business: number; transfer: number; fareUsd: number; transferYield: number }>>;
}

const forecastCache = new WeakMap<GameState, Map<string, { sig: string; data: Map<string, FlightDemand> }>>();

/** The market model's travellers per flight of a route this week (cached until the week, fares or timetable change). */
export function routeForecast(state: GameState, world: EngineWorld, route: Route): Map<string, FlightDemand> {
  const pairs = pairsOfRoute(state, route.id);
  // Marketing campaigns people remember now (2026-12-30), and fares off during a sale.
  const ad = campaignEffect(state, route);
  const sig = `${startOfWeek(state.time)}|${route.fareFactor}|${JSON.stringify(route.classFares)}|${pairs.map((p) => `${p.id}/${p.dep}/${p.days}/${p.aircraftId}/${p.groundMin}/${p.fares ?? ''}`).join(',')}${ad ? `|${ad.business.toFixed(2)}/${ad.leisure.toFixed(2)}/${ad.off}` : ''}`;
  let cache = forecastCache.get(state);
  if (!cache) forecastCache.set(state, (cache = new Map()));
  const hit = cache.get(route.id);
  if (hit?.sig === sig) return hit.data;
  const data = new Map<string, FlightDemand>();
  const from = world.airportById.get(route.originId);
  const to = world.airportById.get(route.destinationId);
  const plan = from && to ? planFor(state, world, route, state.time, true) : null;
  if (plan && from && to) {
    const rep = state.reputation[route.airlineId];
    const ground = groundContext(state, world, route.airlineId);
    const loyalty = withCampaign(loyaltyPull(state, state.airlines[route.airlineId]), ad);
    const model = modelContext(state, world, state.airlines[route.airlineId]);
    const week = routeWeek(world, from, to, { ...plan, ...(ad?.off ? { fareFactor: plan.fareFactor * (1 - ad.off), classFares: Object.fromEntries(Object.entries(plan.classFares ?? {}).map(([c, v]) => [c, (v ?? 1) * (1 - ad.off)])) as ClassFares } : {}), rampUp: 1 }, toDate(state.time), {
      ...(loyalty ? { loyalty } : {}),
      ...(model ? { model } : {}),
      ...climateOf(state, state.airlines[route.airlineId], world),
      ai: state.ai,
      brand: rep ? { reputation: rep.score, awareness: rep.awareness } : undefined,
      checksSeparate: true,
      conditions: conditionsOf(state, world),
      transfer: routeTransfers(world, state, route),
      ...(ground ? { ground } : {}),
      ...groupExtra(state, world, route.airlineId, from.id, to.id),
    });
    week.timetable.forEach((f, i) => {
      const r = week.byFlight[i];
      if (!f.key || !r || !r.flights) return;
      const classes: FlightDemand['classes'] = {};
      for (const [cls, c] of Object.entries(r.classes) as [CabinClass, FlightClass][]) {
        const local = c.demand - c.transfer;
        classes[cls] = { leisure: (local - c.business) / r.flights, business: c.business / r.flights, transfer: c.transfer / r.flights, fareUsd: c.fareUsd, transferYield: c.transferYield };
      }
      data.set(f.key, { classes });
    });
  }
  cache.set(route.id, { sig, data });
  return data;
}

// ─── Selling ────────────────────────────────────────────────────────────────────

/** Seats per class of an aircraft cabin, economy with the curtain's spare business rows (European business). */
function capacity(state: GameState, aircraftId: string, demand: FlightDemand, awardRate = 0): number[] {
  const cap = [0, 0, 0, 0];
  const a = state.aircraft[aircraftId];
  for (const s of a?.cabin ?? []) cap[CLASS_INDEX[s.cls]] = (cap[CLASS_INDEX[s.cls]] ?? 0) + s.seats;
  const euro = a?.cabin.find((s) => s.cls === 'J' && s.product === 'euro');
  if (euro && cap[3]! > 0) {
    const j = demand.classes.J;
    const expected = j ? j.leisure * willingToPay('leisure', 1) + j.business + j.transfer : 0;
    // The rows moved behind the curtain are economy now: business no longer sells them.
    const moved = Math.max(0, euro.seats - 1.1 * expected);
    cap[CLASS_INDEX.J] = cap[CLASS_INDEX.J]! - moved;
    cap[3] = cap[3]! + moved * CURTAIN_ECONOMY_PER_SEAT;
  }
  // Award seats for frequent flyers (Phase 9.4) are taken out of economy before sales start.
  cap[3] = cap[3]! * (1 - awardRate);
  return cap;
}

/** Travellers of one segment arriving for a class today buy the cheapest open bucket they accept (seats permitting). */
function sell(rec: BookingRecord, route: Route, airline: Airline | undefined, cls: CabinClass, segment: Segment, arrivals: number, daysLeft: number, bagRel = 0, pays = 1): number {
  if (arrivals <= 0) return 0;
  const cap = rec.cap[CLASS_INDEX[cls]] ?? 0;
  if (cap <= 0) return 0;
  let got = 0;
  // The cabin sells its seats plus a share of the passengers expected not to turn up (overbooking, 2026-12-12).
  const sellCap = sellable(rec, route, airline, cls);
  const sold = (rec.sold[cls] ??= {});
  const buckets = bucketsOf(airline, cls).filter((b) => daysLeft >= b.closeDays);
  // A bucket with another bag rule than the airline's (2026-12-22) looks dearer or cheaper by the bag's value (relative
  // to the class fare): business travellers count it all and dislike fees, holidaymakers notice half.
  const counted = segment === 'business' ? 1 + FEE_DISLIKE_BUSINESS : 1 - UNNOTICED_LEISURE;
  const bag = (b: FareBucket) => (bagRel ? bagShift(airline, b.bag) * bagRel * counted : 0);
  const groups: [number, (b: FareBucket) => number][] =
    segment === 'business'
      ? [
          [arrivals * BUSINESS_NEEDS_FLEX, (b) => b.factor * (b.flexible ? 1 : FIXED_TICKET_PENALTY) + bag(b)],
          [arrivals * (1 - BUSINESS_NEEDS_FLEX), (b) => b.factor + bag(b)],
        ]
      : [[arrivals, (b) => b.factor + bag(b)]];
  let total = Object.values(sold).reduce((n, x) => n + x, 0);
  for (const [mass, price] of groups) {
    if (total >= sellCap) return got;
    const order = [...buckets].sort((x, y) => price(x) - price(y));
    if (!order.length) continue;
    let want = mass * willingToPay(segment, price(order[0]!));
    for (let j = 0; j < order.length && want > 1e-9; j++) {
      const b = order[j]!;
      const limit = limitOf(route, cls, b);
      const room = Math.max(0, Math.min(sellCap - total, limit === null ? Infinity : limit * cap - (sold[b.id] ?? 0)));
      const take = Math.min(want, room);
      if (take > 0) {
        sold[b.id] = (sold[b.id] ?? 0) + take;
        rec.value[cls] = (rec.value[cls] ?? 0) + take * b.factor * pays;
        total += take;
        got += take;
        if (segment === 'transfer') {
          rec.transfer[cls] = (rec.transfer[cls] ?? 0) + take;
          if (rec.mix) (rec.transferValue ??= {})[cls] = (rec.transferValue[cls] ?? 0) + take * b.factor * pays;
        } else if (segment === 'business' && rec.mix) {
          (rec.business ??= {})[cls] = (rec.business[cls] ?? 0) + take;
          (rec.businessValue ??= {})[cls] = (rec.businessValue[cls] ?? 0) + take * b.factor * pays;
        }
      }
      // Those who found no seat at this price: the ones who would also pay the next bucket's price try that.
      const next = order[j + 1];
      const here = willingToPay(segment, price(b));
      want = next && here > 0 ? ((want - take) * willingToPay(segment, price(next))) / here : 0;
    }
  }
  return got;
}

// ─── No-shows and overbooking (2026-12-12) ─────────────────────────────────────

/** How much a cabin of a route overbooks: the route's own setting, else the airline's, else normal. */
export const overbookLevel = (airline: Airline | undefined, route: Route | undefined, cls: CabinClass): OverbookLevel =>
  route?.overbook?.[cls] ?? airline?.overbook?.[cls] ?? 'normal';

/** A booked passenger's chance of not turning up. */
export const noShowRate = (flexible: boolean, long: boolean, transferShare = 0): number =>
  (flexible ? NO_SHOW.flexible : NO_SHOW.fixed) * (long ? NO_SHOW_LONG : 1) + NO_SHOW_TRANSFER * transferShare;

/** The expected no-show share of a cabin's bookings so far (or the usual share before any are made). */
export function expectedNoShows(rec: BookingRecord, airline: Airline | undefined, cls: CabinClass, long: boolean): number {
  const sold = rec.sold[cls] ?? {};
  const total = Object.values(sold).reduce((a, b) => a + b, 0);
  if (total <= 0) return NO_SHOW_DEFAULT * (long ? NO_SHOW_LONG : 1);
  const tShare = Math.min(1, (rec.transfer[cls] ?? 0) / total);
  const buckets = bucketsOf(airline, cls);
  let n = 0;
  for (const [id, x] of Object.entries(sold)) n += x * noShowRate(!!buckets.find((b) => b.id === id)?.flexible, long, tShare);
  return n / total;
}

/** Seats a cabin may sell: its seats plus the overbooking share of its expected no-shows. */
export function sellable(rec: BookingRecord, route: Route, airline: Airline | undefined, cls: CabinClass): number {
  const cap = rec.cap[CLASS_INDEX[cls]] ?? 0;
  return cap * (1 + OVERBOOK_SHARE[overbookLevel(airline, route, cls)] * expectedNoShows(rec, airline, cls, route.distanceKm > 4000));
}

const h01 = (text: string) => (seedOf(text) % 100_003) / 100_003;
const gaussOf = (text: string) => Math.sqrt(-2 * Math.log(Math.max(1e-9, h01(`${text}|a`)))) * Math.cos(2 * Math.PI * h01(`${text}|b`));

export interface BoardingResult {
  /** Passengers carried per class (upgrades counted in the cabin they sat in), no-shows' refunds in value units. */
  carried: Partial<Record<CabinClass, number>>;
  refund: Partial<Record<CabinClass, number>>;
  noShows: number;
  upgrades: number;
  volunteers: number;
  denied: number;
  /** Vouchers, compensation and care (EUR). */
  costEur: number;
}

/**
 * At the gate: who of the booked passengers turned up (by ticket; a flight's own random day), then — when more turned up
 * than a cabin has seats — upgrades into free seats of a higher cabin, volunteers, and passengers denied boarding.
 * Flexible tickets of no-shows are refunded; fixed ones are kept by the airline. Award and tour-operator block seats
 * have their own seats and always board.
 */
export function boardFlight(state: GameState, rec: BookingRecord, route: Route, seed: string): BoardingResult {
  const airline = state.airlines[rec.airlineId];
  const long = route.distanceKm > 4000;
  const shows: Partial<Record<CabinClass, number>> = {};
  const refund: Partial<Record<CabinClass, number>> = {};
  let noShows = 0;
  for (const cls of CLASSES) {
    const sold = rec.sold[cls] ?? {};
    const total = Object.values(sold).reduce((a, b) => a + b, 0);
    if (total <= 0) continue;
    const tShare = Math.min(1, (rec.transfer[cls] ?? 0) / total);
    const buckets = bucketsOf(airline, cls);
    let exp = 0;
    let variance = 0;
    let flex = 0;
    for (const [id, n] of Object.entries(sold)) {
      const b = buckets.find((x) => x.id === id);
      const p = noShowRate(!!b?.flexible, long, tShare);
      exp += n * p;
      variance += n * p * (1 - p);
      if (b?.flexible) flex += n * p * b.factor;
    }
    const ns = Math.min(total, Math.max(0, exp + Math.sqrt(variance) * gaussOf(`${seed}|${cls}`)));
    refund[cls] = exp > 0 ? (flex * ns) / exp : 0;
    shows[cls] = total - ns;
    noShows += ns;
  }
  // Higher cabins first get the passengers a lower one can't seat (economy → premium economy → business → first).
  const order: CabinClass[] = ['Y', 'W', 'J', 'F'];
  const carried: Partial<Record<CabinClass, number>> = { ...shows };
  let upgrades = 0;
  let offloaded = 0;
  for (let i = 0; i < order.length; i++) {
    const cls = order[i]!;
    let over = (carried[cls] ?? 0) - (rec.cap[CLASS_INDEX[cls]] ?? 0);
    if (over <= 1e-9) continue;
    for (let j = i + 1; j < order.length && over > 1e-9; j++) {
      const up = order[j]!;
      const free = (rec.cap[CLASS_INDEX[up]] ?? 0) - (carried[up] ?? 0);
      const move = Math.min(over, Math.max(0, free));
      if (move <= 0) continue;
      carried[up] = (carried[up] ?? 0) + move;
      carried[cls] = carried[cls]! - move;
      over -= move;
      upgrades += move;
    }
    if (over > 1e-9) {
      carried[cls] = carried[cls]! - over;
      offloaded += over;
    }
  }
  const volunteers = offloaded * VOLUNTEER_SHARE;
  const denied = offloaded - volunteers;
  const day = toDate(rec.dep).toISOString().slice(0, 10);
  const comp = eu261Eur(route.distanceKm) * (day >= '2005-02-17' ? 1 : DENIED_OLD_FACTOR);
  const costEur = volunteers * (long ? VOLUNTEER_EUR.long : VOLUNTEER_EUR.short) + denied * (comp + careEur(4));
  return { carried, refund, noShows, upgrades, volunteers, denied, costEur };
}

/** The bag's value relative to a class fare (0 when no bucket of the airline has its own bag rule). */
function bagRelOf(state: GameState, airline: Airline | undefined, long: boolean, fareUsd: number): number {
  if (!airline?.fares || !Object.values(airline.fares).some((list) => list?.some((b) => b.bag))) return 0;
  return fareUsd > 0 ? bagValueUsd(state, airline, long) / fareUsd : 0;
}

const totalSold = (rec: BookingRecord) => Object.values(rec.sold).reduce((n, c) => n + Object.values(c ?? {}).reduce((m, x) => m + x, 0), 0);

/** One day of sales for one flight: the travellers who decided since the last day processed. */
function processDay(state: GameState, world: EngineWorld, rec: BookingRecord, route: Route, demand: FlightDemand, today: SimTime, busy: Record<Segment, number>): void {
  const airline = state.airlines[rec.airlineId];
  const daysLeft = Math.max(0, Math.round((rec.dep - today) / DAY));
  const before = rec.last ? Math.round((rec.dep - rec.last) / DAY) : Infinity;
  const long = route.distanceKm > 4000;
  const from = world.airportById.get(route.originId);
  const to = world.airportById.get(route.destinationId);
  // The market model's numbers are for this week: the flight's own season and the route's ramp-up scale them.
  const season = from && to ? demandSeason(world, from, to, 0.25, toDate(rec.dep)) / Math.max(0.05, demandSeason(world, from, to, 0.25, toDate(today))) : 1;
  const base = rampUp(route.openedAt, rec.dep);
  // A campaign makes a new route fill sooner; during a sale the tickets cost less (2026-12-30).
  const ad = campaignEffect(state, route);
  const ramp = base + (1 - base) * (ad?.ramp ?? 0);
  for (const [cls, d] of Object.entries(demand.classes) as [CabinClass, NonNullable<FlightDemand['classes'][CabinClass]>][]) {
    for (const segment of ['transfer', 'leisure', 'business'] as const) {
      const share = (before === Infinity ? 1 : bookedWithin(segment, long, before)) - bookedWithin(segment, long, daysLeft);
      // The model's travellers are those who buy at the class's fare; all who consider the flight are more.
      const atFare = segment === 'business' ? d.business : segment === 'transfer' ? d.transfer : d.leisure;
      const potential = atFare / Math.max(0.05, willingToPay(segment, 1));
      const come = potential * share * season * ramp * busy[segment];
      // The airline's own holiday company (2026-12-31): some take the hotel too, and some come because of it.
      const packs = segment === 'leisure' && airline?.holidays ? packageShare(state, world, airline, route, rec.dep, come * willingToPay('leisure', 1)) : 0;
      const got = sell(rec, route, airline, cls, segment, packs ? come * withPackages(packs) : come, daysLeft, bagRelOf(state, airline, long, d.fareUsd), 1 - (ad?.off ?? 0));
      if (packs && got > 0) {
        const customers = customersOf(got, packs);
        rec.holiday = (rec.holiday ?? 0) + customers;
        if (rec.key.endsWith(':0')) noteBooked(airline!, route, rec.dep, customers);
      }
    }
  }
  const total = totalSold(rec);
  for (const m of CURVE_MARKS) if (daysLeft <= m && rec.curve[m] === undefined) rec.curve[m] = Math.round(total * 10) / 10;
  rec.last = today;
}

/**
 * How busy a flight's date is against the route's average flight (2026-12-23): its weekday (Fridays for business and
 * weekends for leisure, against the other days the flight goes), holidays and big events, and how many of the airline's
 * flights share the day's travellers.
 */
function times(busy: Record<Segment, number>, k: number): Record<Segment, number> {
  return { business: busy.business * k, leisure: busy.leisure * k, transfer: busy.transfer * k };
}
function busyOn(world: EngineWorld, route: Route, pair: Pick<FlightPair, 'days'> & { date?: SimTime }, outDep: SimTime, dep: SimTime, split: number): Record<Segment, number> {
  const special = dayFactor(world, route.originId, route.destinationId, dep);
  const later = Math.floor(dep / DAY) - Math.floor(outDep / DAY);
  const wd = weekdayOf(dep);
  const weekday = (segment: 'business' | 'leisure') => {
    if (pair.date !== undefined) return weekdayFactor(segment, wd);
    let sum = 0;
    let n = 0;
    for (let x = 0; x < 7; x++) {
      if (!hasDay(pair.days, x)) continue;
      sum += weekdayFactor(segment, (x + later) % 7);
      n++;
    }
    return n ? weekdayFactor(segment, wd) / (sum / n) : 1;
  };
  const business = special.business * weekday('business') * split;
  const leisure = special.leisure * weekday('leisure') * split;
  return { business, leisure, transfer: 0.3 * business + 0.7 * leisure };
}

/** Opens new flights for sale, sells today's bookings and forgets flights that have flown. */
export function bookingsDailyStep(state: GameState, world: EngineWorld): void {
  const today = startOfDay(state.time);
  const all = (state.bookings ??= {});
  for (const id in all) if (all[id]!.dep < today - DAY) delete all[id];
  const byRoute = pairsByRoute(state);
  for (const route of Object.values(state.routes)) {
    const airline = state.airlines[route.airlineId];
    // Charter routes sell no tickets (Phase 11.4).
    if (airline?.controller !== 'human' || route.charter || route.freight) continue;
    const demand = routeForecast(state, world, route);
    const open = salesOpenDays(route.distanceKm);
    // Extra flights on single dates (2026-12-23) sell to the route's own travellers, like an average flight of the route.
    const regular = byRoute.get(route.id) ?? [];
    // Asked for every flight on sale: once per day of the route is enough (2026-12-29).
    const splits = new Map<SimTime, number>();
    const splitOn = (date: SimTime): number => {
      let s = splits.get(date);
      if (s === undefined) splits.set(date, (s = daySplit(state, route, date, regular)));
      return s;
    };
    // The new season's flights, once on sale (2026-12-23), sell for its days like the flights nearest to them today;
    // more flights share the travellers and win a few, fewer keep some of them.
    const later = changesOnSale(state, route);
    const closes = route.closesAt ?? Infinity;
    const weekly = (list: readonly FlightPair[]) => list.reduce((n, p) => n + dayCount(p.days), 0);
    const n0 = weekly(regular);
    const shareOf = (n1: number) => (!n0 || !n1 ? 1 : n1 >= n0 ? (n0 + EXTRA_PULL * (n1 - n0)) / n1 : (n1 + RECAPTURE * (n0 - n1)) / n1);
    const offers = [
      ...regular.map((pair) => ({ pair, until: later[0]?.at ?? Infinity })),
      ...later.flatMap((c, i) => c.pairs.map((pair) => ({ pair, from: c.at, until: later[i + 1]?.at ?? Infinity, spread: shareOf(weekly(c.pairs)) }))),
      ...extrasOf(state, route.id).map((pair) => ({ pair })),
    ] as { pair: FlightPair & { date?: SimTime }; from?: SimTime; until?: SimTime; spread?: number }[];
    for (const { pair, from = 0, until = Infinity, spread = 1 } of offers) {
      const aircraft = state.aircraft[pair.aircraftId];
      if (!aircraft) continue;
      const planned = from > 0;
      const like = pair.date === undefined && !planned ? pair.id : [...regular].sort((x, y) => Math.abs(x.dep - pair.dep) - Math.abs(y.dep - pair.dep))[0]?.id;
      const { out } = pairBlocks(world, aircraft.typeId, route);
      for (let d = 0; d <= open; d++) {
        const date = today + d * DAY;
        if (date < from || date >= until || date >= closes) continue;
        const outDep = pairDepartureUtc(world, route, pair, today + d * DAY);
        // Seasonal routes (2026-12-10) sell only flights inside their period.
        if (outDep === null || outOfSeason(route, outDep)) continue;
        for (const dir of [0, 1] as const) {
          const dep = dir === 0 ? outDep : outDep + out + pair.groundMin;
          if (dep < today || dep > today + open * DAY) continue;
          const key = `${pair.id}:${dir}`;
          const fd = demand.get(`${like}:${dir}`);
          if (!fd) continue;
          const id = `${key}:${dep}`;
          const awardRate = airline.loyalty?.awardRate ?? 0;
          const rec = (all[id] ??= (() => {
            const cap = capacity(state, aircraft.id, fd, awardRate);
            const full = capacity(state, aircraft.id, fd);
            // A tour operator's seat block (Phase 11.4) leaves economy before sales start.
            const block = blockSeatsFor(state, world, route.id, key, dep);
            if (block) cap[3] = Math.max(0, cap[3]! - block.seats);
            return { airlineId: airline.id, routeId: route.id, key, dep, mix: 1 as const, cap, awards: full[3]! - cap[3]! - (block?.seats ?? 0), sold: {}, transfer: {}, value: {}, curve: {}, last: 0, ...(block ? { block: block.seats, blockContract: block.contract } : {}) };
          })());
          // Far from departure only every third day (the bookings in between are counted together).
          const far = dep - today > FAR_DAYS * DAY && rec.last > 0 && today - rec.last < 3 * DAY;
          if (rec.last !== today && !far) processDay(state, world, rec, route, fd, today, planned ? times(busyOn(world, route, pair, outDep, dep, splitOn(date)), spread / splitOn(date)) : busyOn(world, route, pair, outDep, dep, splitOn(date)));
        }
      }
    }
  }
}

/** A flight's bookings (null if it isn't on sale or has gone). */
export const bookingOf = (state: GameState, pairId: string, dir: 0 | 1, dep: SimTime): BookingRecord | undefined => state.bookings?.[`${pairId}:${dir}:${dep}`];

const indexCache = new WeakMap<GameState, { day: SimTime; map: Map<string, BookingRecord[]> }>();
/** Booking records by flight key (built once per booked day: no records change while a day is booked). */
function recordsByKey(state: GameState, all: Record<string, BookingRecord>, day: SimTime): Map<string, BookingRecord[]> {
  const hit = indexCache.get(state);
  if (hit && hit.day === day) return hit.map;
  const map = new Map<string, BookingRecord[]>();
  for (const r of Object.values(all)) (map.get(r.key) ?? map.set(r.key, []).get(r.key)!).push(r);
  indexCache.set(state, { day, map });
  return map;
}

/**
 * When a day is booked (operations.ts): each flight's real passengers and revenue from its bookings, replacing the
 * market model's estimate (costs that depend on passengers follow).
 */
export function applyBookings(state: GameState, world: EngineWorld, route: Route, week: RouteWeek, day: SimTime): void {
  const all = state.bookings;
  if (!all) return;
  const ends = [world.airportById.get(route.originId), world.airportById.get(route.destinationId)];
  week.timetable.forEach((f, i) => {
    const r = week.byFlight[i];
    const from = ends[f.dir];
    if (!r || !r.flights || !f.key || !from) return;
    const expected = startOfDay(day) + f.dep - utcOffsetMin(from.tz, day);
    const rec = recordsByKey(state, all, day).get(f.key)?.find((x) => Math.abs(x.dep - expected) < 6 * 60);
    if (!rec) return;
    let pax = 0;
    let revenue = 0;
    let transfer = 0;
    let blockRevenue = 0;
    // Never more passengers than the flight has seats (a booking made for another aircraft or cabin; the airline
    // rebooks the rest): every class is cut in the same proportion.
    // A tour operator's seat block (Phase 11.4): paid in full, filled by its holidaymakers.
    const block = rec.block && rec.blockContract ? blockFlown(state, rec.blockContract) : null;
    const mix = emptyMix();
    const blockPax = block ? (rec.block ?? 0) * block.fill : 0;
    // At the gate (2026-12-12): no-shows, then upgrades, volunteers and denied boarding when more turned up than seats.
    const board = boardFlight(state, rec, route, `${state.seed}|${rec.key}|${rec.dep}`);
    const booked = CLASSES.reduce((sum, cls) => sum + (r.classes[cls] ? (board.carried[cls] ?? 0) + (cls === 'Y' ? (rec.awards ?? 0) + blockPax : 0) : 0), 0);
    const fit = booked > r.seats && booked > 0 ? r.seats / booked : 1;
    // The movable curtain stands where the seats were sold, not where today's forecast would put it (2026-12-23: business
    // could show more passengers than seats). Only the classes' seats move; the flight's total stays.
    const [business, economy] = [r.classes.J, r.classes.Y];
    if (business && economy && f.cabin.some((c) => c.product === 'euro') && (rec.cap[CLASS_INDEX.J] ?? 0) > 0) {
      const shift = rec.cap[CLASS_INDEX.J]! - business.seats;
      const less = Math.min(economy.seats, shift * CURTAIN_ECONOMY_PER_SEAT);
      business.seats += shift;
      economy.seats -= less;
      if (week.byClass.J) week.byClass.J.seats += shift;
      if (week.byClass.Y) week.byClass.Y.seats -= less;
    }
    for (const cls of CLASSES) {
      const c = r.classes[cls];
      if (!c) continue;
      // Economy also carries the award passengers (no ticket revenue; Phase 9.4).
      const n = ((board.carried[cls] ?? 0) + (cls === 'Y' ? (rec.awards ?? 0) + blockPax : 0)) * fit;
      const tr = Math.min(n, rec.transfer[cls] ?? 0);
      const trShare = n > 0 ? tr / n : 0;
      const blockMoney = cls === 'Y' && block ? (rec.block ?? 0) * block.priceUsdPerSeatLeg : 0;
      // Revenue of the tickets sold, less the refunded flexible tickets of no-shows (passengers moved to another cabin
      // or flight keep what they paid).
      const money = Math.max(0, (rec.value?.[cls] ?? 0) - (board.refund[cls] ?? 0)) * fit * c.fareUsd * (1 - trShare + trShare * c.transferYield) + blockMoney;
      if (blockMoney) {
        blockRevenue += blockMoney;
        const k = (state.fx[state.airlines[route.airlineId]?.currency ?? 'USD'] ?? 1) / (state.fx.USD ?? 1);
        noteBlockLeg(state, rec.blockContract!, blockMoney * k, f.dir === 0);
      }
      // Who they are (2026-12-22): the business travellers' share of the tickets sold in the class (flights put on sale
      // before this was counted: the market model's share), the connecting passengers, the rest leisure (award
      // passengers and the tour operator's block too). Ticket money is split by what each group paid.
      {
        const soldN = Object.values(rec.sold[cls] ?? {}).reduce((a, x) => a + x, 0);
        const ticketPax = (board.carried[cls] ?? 0) * fit;
        const bShare = rec.mix ? (soldN > 0 ? (rec.business?.[cls] ?? 0) / soldN : 0) : c.demand > 0 ? c.business / c.demand : 0;
        const bPax = Math.max(0, Math.min(n - tr, ticketPax * bShare));
        const lPax = Math.max(0, n - tr - bPax);
        const value = rec.value?.[cls] ?? 0;
        const vB = rec.mix ? (rec.businessValue?.[cls] ?? 0) : value * bShare;
        const tValue = rec.mix ? (rec.transferValue?.[cls] ?? 0) : value * (soldN > 0 ? (rec.transfer[cls] ?? 0) / soldN : 0);
        const vT = tValue * c.transferYield;
        const vL = Math.max(0, value - vB - tValue);
        const w = vB + vT + vL;
        const tickets = money - blockMoney;
        mix.pax.business += bPax;
        mix.pax.transfer += tr;
        mix.pax.leisure += lPax;
        if (w > 0) {
          mix.revenue.business += (tickets * vB) / w;
          mix.revenue.transfer += (tickets * vT) / w;
          mix.revenue.leisure += (tickets * vL) / w;
        }
        mix.revenue.leisure += blockMoney;
      }
      const wc = week.byClass[cls];
      if (wc) {
        wc.pax += n - c.pax;
        wc.revenue += money - c.revenue;
      }
      c.pax = n;
      c.revenue = money;
      pax += n;
      revenue += money;
      transfer += tr;
    }
    const scale = r.pax > 0 ? pax / r.pax : 1;
    week.costs.service += r.costs.service * (scale - 1);
    r.costs.service *= scale;
    week.pax += pax - r.pax;
    week.transferPax += transfer - r.transferPax;
    // Bags in or out of a fare against the airline's rule (2026-12-22): the bucket's passengers' extras move by the bag's
    // value.
    let bagExtras = 0;
    const airlineHere = state.airlines[route.airlineId];
    if (airlineHere?.fares) {
      const bagUsd = bagValueUsd(state, airlineHere, route.distanceKm > 4000);
      for (const cls of CLASSES) {
        const soldCls = rec.sold[cls];
        if (!soldCls || !r.classes[cls]) continue;
        const soldN = Object.values(soldCls).reduce((a, x) => a + x, 0);
        if (soldN <= 0) continue;
        const carried = (board.carried[cls] ?? 0) * fit;
        for (const b of bucketsOf(airlineHere, cls)) if (b.bag && soldCls[b.id]) bagExtras += (soldCls[b.id]! / soldN) * carried * bagShift(airlineHere, b.bag) * bagUsd;
      }
    }
    // Extras bought by the booked passengers, and the sales channels' cost (Phase 11.2).
    const extras = pax * (r.ancillaryPerPax ?? 0) + bagExtras;
    if (extras) {
      revenue += extras;
      week.ancillary = (week.ancillary ?? 0) + extras - (r.ancillaryPerPax ?? 0) * r.pax;
    }
    week.revenue += revenue - r.revenue;
    // Block seats are sold directly to the tour operator: no sales costs on them.
    const share = salesCost(world, state.airlines[route.airlineId]);
    week.costs.distribution += share * (revenue - blockRevenue) - r.costs.distribution;
    r.costs.distribution = share * (revenue - blockRevenue);
    if (blockRevenue) week.charter = (week.charter ?? 0) + blockRevenue;
    r.pax = pax;
    r.revenue = revenue;
    r.transferPax = transfer;
    if (rec.holiday && f.dir === 0) {
      const soldAll = totalSold(rec);
      const flown = CLASSES.reduce((n, cls) => n + (r.classes[cls] ? (board.carried[cls] ?? 0) : 0), 0) * fit;
      if (soldAll > 0) noteFlown(state.airlines[route.airlineId], route.destinationId, rec.holiday * Math.min(1, flown / soldAll));
    }
    r.bookings = { sold: rec.sold, curve: rec.curve };
    r.mix = mix;
    const costUsd = (board.costEur / (state.fx.EUR ?? 1)) * (state.fx.USD ?? 1);
    r.boarding = { noShows: board.noShows, upgrades: board.upgrades, volunteers: board.volunteers, denied: board.denied, cost: costUsd };
    const wb = (week.boarding ??= { noShows: 0, upgrades: 0, volunteers: 0, denied: 0, cost: 0 });
    wb.noShows += board.noShows;
    wb.upgrades += board.upgrades;
    wb.volunteers += board.volunteers;
    wb.denied += board.denied;
    wb.cost += costUsd;
    // Passengers turned away remember it (the brand's reputation).
    const unhappy = board.denied * DENIED_UNHAPPY + board.volunteers * VOLUNTEER_UNHAPPY;
    if (unhappy > 0) {
      const ex = (week.experience.Y ??= { pax: 0, product: 0, age: 0, value: 0, crowd: 0 });
      ex.disruption = (ex.disruption ?? 0) - unhappy;
    }
  });
  week.loadFactor = week.seats > 0 ? week.pax / week.seats : 0;
}

// ─── The airline's settings ─────────────────────────────────────────────────────

export type FareError = 'bucketsInvalid' | 'bucketsNeedOpen' | 'routeUnknown' | 'limitsInvalid';

/** New buckets for a class: 1–6 with sensible prices; at least one without limit that sells until departure. */
export function setFareBuckets(state: GameState, airlineId: string, cls: CabinClass, buckets: FareBucket[]): FareError | null {
  const airline = state.airlines[airlineId]!;
  const ids = new Set(buckets.map((b) => b.id));
  const ok =
    buckets.length >= 1 &&
    buckets.length <= MAX_BUCKETS &&
    ids.size === buckets.length &&
    buckets.every(
      (b) =>
        /^[a-z0-9-]{1,24}$/.test(b.id) &&
        b.name.trim().length >= 1 &&
        b.name.length <= 20 &&
        Number.isFinite(b.factor) &&
        b.factor >= 0.2 &&
        b.factor <= 4 &&
        Number.isInteger(b.closeDays) &&
        b.closeDays >= 0 &&
        b.closeDays <= 90 &&
        (b.share === null || (Number.isFinite(b.share) && b.share >= 0 && b.share <= 1)) &&
        (b.bag === undefined || b.bag === 'included' || b.bag === 'paid'),
    );
  if (!ok) return 'bucketsInvalid';
  if (!buckets.some((b) => b.closeDays === 0 && b.share === null)) return 'bucketsNeedOpen';
  (airline.fares ??= {})[cls] = buckets.map((b) => {
    const { bag, ...rest } = b;
    return { ...rest, name: b.name.trim(), factor: Math.round(b.factor * 100) / 100, ...(bag ? { bag } : {}) };
  });
  return null;
}

/** A route's own seat limits per bucket for a class (shares of the cabin; null = no limit; empty = the defaults). */
export function setBucketLimits(state: GameState, airlineId: string, routeId: string, cls: CabinClass, limits: Record<string, number | null>): FareError | null {
  const route = state.routes[routeId];
  if (!route || route.airlineId !== airlineId) return 'routeUnknown';
  const known = new Set(bucketsOf(state.airlines[airlineId], cls).map((b) => b.id));
  if (!Object.entries(limits).every(([id, v]) => known.has(id) && (v === null || (Number.isFinite(v) && v >= 0 && v <= 1)))) return 'limitsInvalid';
  if (!Object.keys(limits).length) {
    if (route.bucketLimits) delete route.bucketLimits[cls];
  } else (route.bucketLimits ??= {})[cls] = { ...limits };
  return null;
}

/** Overbooking for a cabin: airline-wide (no route) or a route's own (null = back to the airline's setting). */
export function setOverbooking(state: GameState, airlineId: string, routeId: string | undefined, cls: CabinClass, level: OverbookLevel | null): FareError | null {
  const airline = state.airlines[airlineId];
  if (!airline) return 'routeUnknown';
  if (level !== null && !(level in OVERBOOK_SHARE)) return 'limitsInvalid';
  if (!CLASSES.includes(cls)) return 'limitsInvalid';
  if (routeId) {
    const route = state.routes[routeId];
    if (!route || route.airlineId !== airlineId) return 'routeUnknown';
    if (level === null) {
      if (route.overbook) delete route.overbook[cls];
      if (route.overbook && !Object.keys(route.overbook).length) delete route.overbook;
    } else (route.overbook ??= {})[cls] = level;
  } else if (level === null) {
    if (airline.overbook) delete airline.overbook[cls];
  } else (airline.overbook ??= {})[cls] = level;
  return null;
}

// ─── What-if sales for the head of revenue (2026-12-13) ───────────────────────────

export interface SalesTrial {
  /** Revenue of the class's flights this week (USD, at the class's fare and the buckets' prices). */
  revenueUsd: number;
  /** Passengers sold. */
  pax: number;
  /** Seats on sale. */
  seats: number;
}

/**
 * One week of a route's flights in a class sold from scratch with the given buckets and seat limits (what the booking
 * system would do over the weeks before departure with this week's travellers; no season or ramp-up). Used by the head
 * of revenue to compare settings; the game itself is left as it was.
 */
export function trialSales(
  state: GameState,
  world: EngineWorld,
  route: Route,
  cls: CabinClass,
  setting: { limits?: Record<string, number | null> | null; buckets?: FareBucket[] } = {},
): SalesTrial {
  const airline = state.airlines[route.airlineId];
  const demand = routeForecast(state, world, route);
  const long = route.distanceKm > 4000;
  const open = salesOpenDays(route.distanceKm);
  const days = [open, 90, 75, 60, 45, 35, 28, 21, 17, 14, 10, 7, 5, 3, 2, 1, 0].filter((d) => d <= open);
  // Put the trial's setting in place, sell, put the old one back.
  const hadLimits = route.bucketLimits?.[cls];
  const hadObject = !!route.bucketLimits;
  const hadFares = !!airline?.fares;
  const hadBuckets = airline?.fares?.[cls];
  if (setting.limits !== undefined) {
    if (setting.limits === null) {
      if (route.bucketLimits) delete route.bucketLimits[cls];
    } else (route.bucketLimits ??= {})[cls] = setting.limits;
  }
  if (setting.buckets && airline) (airline.fares ??= {})[cls] = setting.buckets;
  const out: SalesTrial = { revenueUsd: 0, pax: 0, seats: 0 };
  try {
    for (const pair of pairsOfRoute(state, route.id)) {
      const flights = Math.max(1, [...Array(7).keys()].filter((d) => pair.days & (1 << d)).length);
      for (const dir of [0, 1] as const) {
        const fd = demand.get(`${pair.id}:${dir}`);
        const d = fd?.classes[cls];
        if (!fd || !d) continue;
        const cap = capacity(state, pair.aircraftId, fd, airline?.loyalty?.awardRate ?? 0);
        const rec: BookingRecord = { airlineId: route.airlineId, routeId: route.id, key: `${pair.id}:${dir}`, dep: 0, mix: 1, cap, sold: {}, transfer: {}, value: {}, curve: {}, last: 0 };
        let before = Infinity;
        for (const left of days) {
          for (const segment of ['transfer', 'leisure', 'business'] as const) {
            const share = (before === Infinity ? 1 : bookedWithin(segment, long, before)) - bookedWithin(segment, long, left);
            const atFare = segment === 'business' ? d.business : segment === 'transfer' ? d.transfer : d.leisure;
            sell(rec, route, airline, cls, segment, (atFare / Math.max(0.05, willingToPay(segment, 1))) * share, left, bagRelOf(state, airline, long, d.fareUsd));
          }
          before = left;
        }
        const pax = Object.values(rec.sold[cls] ?? {}).reduce((n, x) => n + x, 0);
        const transfer = rec.transfer[cls] ?? 0;
        const avg = pax > 0 ? (rec.value[cls] ?? 0) / pax : 0;
        // Transfer passengers pay their prorated share of the through fare at the same bucket level.
        out.revenueUsd += flights * ((pax - transfer) * avg * d.fareUsd + transfer * avg * d.fareUsd * d.transferYield);
        out.pax += flights * pax;
        out.seats += flights * (cap[CLASS_INDEX[cls]] ?? 0);
      }
    }
  } finally {
    if (setting.limits !== undefined) {
      if (hadLimits) (route.bucketLimits ??= {})[cls] = hadLimits;
      else if (route.bucketLimits) delete route.bucketLimits[cls];
      if (!hadObject) delete route.bucketLimits;
    }
    if (setting.buckets && airline) {
      if (hadBuckets) airline.fares![cls] = hadBuckets;
      else delete airline.fares?.[cls];
      if (!hadFares) delete airline.fares;
    }
  }
  return out;
}
