// The airline's own holiday company (2026-12-31). A customer buys a normal ticket on the airline's flight (the fare stays in the
// airline's ticket revenue) and hotel, transfer and service from the holiday company. Part of the customers would have
// flown anyway, part come because of the package. Rooms are bought on request (dearer, short in the peak months) or
// guaranteed for a whole season (cheaper, but paid whether anybody sleeps in them or not).
import { HOLIDAYS, holidayKind, HOTEL_LEVELS, roomsOnRequest, type HolidayKind, type HotelLevel } from '../data/holidays';
import type { Airport } from '../data/types';
import { effectiveModel, setupOf } from './businessModel';
import { book, postMessage } from './core';
import { demandSeason, wageFactor } from './economics';
import { bookPnl } from './fleet';
import { routeOutlook } from './managers';
import { money } from './money';
import { iataSeasonAt, inSeason } from './seasons';
import { nextSeasonStart } from './slots';
import type { Airline, GameState, Route } from './state';
import { MINUTES_PER_DAY, simTime, startOfDay, toDate, weekdayOf, type SimTime } from './time';
import type { EngineWorld } from './world';
import { conditionsOf } from './worldEvents';

const DAY = MINUTES_PER_DAY;
const WEEK = 7 * DAY;
const KEEP_WEEKS = 104;

export interface BedContract {
  airportId: string;
  /** First and last moment of the season it is for. */
  from: SimTime;
  until: SimTime;
  /** Guaranteed beds, every night of the season. */
  beds: number;
  /** Price per bed and night (US$). */
  perNight: number;
}

export interface HolidayWeek {
  at: SimTime;
  customers: number;
  /** Everything customers paid besides the flight, and everything it cost (US$). */
  revenue: number;
  costs: number;
  /** Paid for guaranteed beds nobody slept in. */
  empty: number;
}

export interface HolidayPlace {
  /** People staying there now. */
  staying: number;
  /** Customers flown there yesterday, waiting for the day's accounts. */
  today: number;
  customers: number;
  revenue: number;
  costs: number;
  /** Profit a week lately (US$). */
  weekly: number;
}

export interface HolidayCompany {
  name: string;
  foundedAt: SimTime;
  openAt: SimTime;
  /** Price against the usual one. */
  price: number;
  /** Hotels sold where a place has no own setting. */
  level: HotelLevel;
  levels: Record<string, HotelLevel>;
  /** Places not sold. */
  off: string[];
  /** 0–1: how well known and trusted. */
  trust: number;
  places: Record<string, HolidayPlace>;
  beds: BedContract[];
  /** Guaranteed beds already booked: place → arrival week → beds. */
  booked: Record<string, Record<string, number>>;
  weeks: HolidayWeek[];
  week: HolidayWeek;
}

export type HolidayError = 'holidaysHave' | 'holidaysNone' | 'holidaysName' | 'holidaysCash' | 'holidaysPlace' | 'holidaysPrice' | 'holidaysBeds' | 'holidaysSeason';

// ─── Places, prices, customers ──────────────────────────────────────────────────

const levelsOf = (state: GameState, world: EngineWorld) => conditionsOf(state, world).levels?.prices ?? 1;
const rateOf = (state: GameState, airline: Airline) => (state.fx[airline.currency] ?? 1) / (state.fx.USD ?? 1);
const modelOf = (airline: Airline) => {
  const s = setupOf(airline);
  return effectiveModel(s.levers, s.model);
};

/** Places the airline flies its own passengers to where people go on holiday, with the routes there. */
export function holidayPlaces(state: GameState, airline: Airline): Map<string, { kind: HolidayKind; routes: Route[] }> {
  const out = new Map<string, { kind: HolidayKind; routes: Route[] }>();
  for (const r of Object.values(state.routes)) {
    if (r.airlineId !== airline.id || r.charter || r.freight) continue;
    const kind = holidayKind(r.destinationId, r.distanceKm);
    if (!kind) continue;
    const p = out.get(r.destinationId);
    if (p) p.routes.push(r);
    else out.set(r.destinationId, { kind, routes: [r] });
  }
  return out;
}

export const usualLevel = (airline: Airline): HotelLevel => (modelOf(airline) === 'ultralowcost' ? 'simple' : 'mid');
export const levelAt = (h: Pick<HolidayCompany, 'level' | 'levels'>, airportId: string): HotelLevel => h.levels[airportId] ?? h.level;

/** What a customer pays per night there at the usual price (US$ of the day). */
function nightUsd(world: EngineWorld, to: Airport, level: HotelLevel, prices: number): number {
  return HOLIDAYS.perNight * (HOLIDAYS.placeBase + (1 - HOLIDAYS.placeBase) * wageFactor(world, to.country)) * (HOLIDAYS.dear[to.country] ?? 1) * HOLIDAYS.level[level] * prices;
}
const hotelUsd = (night: number) => night * HOLIDAYS.hotel;

/** Share of a route's leisure travellers who want the package (before rooms run out). */
function wantShare(airline: Airline, h: Pick<HolidayCompany, 'trust' | 'price' | 'level' | 'levels'>, home: Airport, to: Airport, kind: HolidayKind, year: number): number {
  const model = modelOf(airline);

  const old = 1 + (HOLIDAYS.oldDays - 1) * Math.min(1, Math.max(0, (2005 - year) / 10));
  const s = HOLIDAYS.share[kind] * (HOLIDAYS.model[model] ?? 1) * (HOLIDAYS.home[home.country] ?? 1) * old * (HOLIDAYS.taste[model]?.[levelAt(h, to.id)] ?? 1) * (0.15 + 0.85 * h.trust) * h.price ** -HOLIDAYS.elasticity;
  return Math.min(HOLIDAYS.most, s);
}

const bedsOn = (h: HolidayCompany, airportId: string, at: SimTime): number => h.beds.reduce((n, b) => n + (b.airportId === airportId && at >= b.from && at < b.until ? b.beds : 0), 0);
const weekKey = (at: SimTime) => String(Math.floor(at / WEEK));

export const holidaysOpen = (state: GameState, airline: Airline | undefined): HolidayCompany | null => {
  const h = airline?.holidays;
  return h && state.time >= h.openAt ? h : null;
};

/**
 * For a day's bookings of one flight: the share of its leisure travellers who take a package today, after rooms run
 * out. `ask` = about how many travellers would buy a ticket today.
 */
export function packageShare(state: GameState, world: EngineWorld, airline: Airline | undefined, route: Route, dep: SimTime, ask: number): number {
  const h = holidaysOpen(state, airline);
  if (!h || !airline || h.off.includes(route.destinationId)) return 0;
  const kind = holidayKind(route.destinationId, route.distanceKm);
  const home = world.airportById.get(route.originId);
  const to = world.airportById.get(route.destinationId);
  if (!kind || !home || !to) return 0;
  const want = wantShare(airline, h, home, to, kind, toDate(dep).getUTCFullYear());
  const customers = ask * want * (1 + HOLIDAYS.extra);
  const request = roomsOnRequest(kind, toDate(dep).getUTCMonth(), to.lat < -10);
  const free = Math.max(0, bedsOn(h, to.id, dep) - (h.booked[to.id]?.[weekKey(dep)] ?? 0));
  const housed = customers > 0 ? Math.min(1, (free * 7) / HOLIDAYS.nights[kind] / customers) : 0;
  return want * (housed + (1 - housed) * request);
}

/** Travellers who come on top because of the package, against the leisure travellers there are anyway. */
export const withPackages = (share: number): number => 1 + HOLIDAYS.extra * share;
/** Of the leisure tickets sold, those of holiday customers. */
export const customersOf = (sold: number, share: number): number => (sold * share * (1 + HOLIDAYS.extra)) / withPackages(share);

/** Holiday customers booked on a flight out: their beds. */
export function noteBooked(airline: Airline, route: Route, dep: SimTime, customers: number): void {
  const h = airline.holidays;
  const kind = holidayKind(route.destinationId, route.distanceKm);
  if (!h || !kind || customers <= 0) return;
  const w = (h.booked[route.destinationId] ??= {});
  const k = weekKey(dep);
  w[k] = (w[k] ?? 0) + (customers * HOLIDAYS.nights[kind]) / 7;
}

const placeOf = (h: HolidayCompany, id: string): HolidayPlace => (h.places[id] ??= { staying: 0, today: 0, customers: 0, revenue: 0, costs: 0, weekly: 0 });

/** Holiday customers who flew out (their package is paid and counted on that day). */
export function noteFlown(airline: Airline | undefined, airportId: string, customers: number): void {
  if (airline?.holidays && customers > 0) placeOf(airline.holidays, airportId).today += customers;
}

/** What the holiday company earns a week with a route's customers (US$): counts when a route is judged. */
export function holidayWorth(state: GameState, airline: Airline, route: Route): number {
  const p = airline.holidays?.places[route.destinationId];
  if (!p) return 0;
  const routes = Object.values(state.routes).filter((r) => r.airlineId === airline.id && r.destinationId === route.destinationId && !r.charter && !r.freight).length;
  return p.weekly / Math.max(1, routes);
}

// ─── Every day ──────────────────────────────────────────────────────────────────

export const newWeek = (at: SimTime): HolidayWeek => ({ at, customers: 0, revenue: 0, costs: 0, empty: 0 });

export function holidaysDailyStep(state: GameState, world: EngineWorld): void {
  const monday = weekdayOf(state.time) === 0;
  const prices = levelsOf(state, world);
  for (const airline of Object.values(state.airlines)) {
    const h = airline.holidays;
    if (!h) continue;
    const yesterday = state.time - DAY;
    if (state.time >= h.openAt && state.time - h.openAt < DAY) postMessage(state, { airlineId: airline.id, kind: 'holidaysOpen', level: 'info', params: { name: h.name } });
    let revenue = 0;
    let costs = (HOLIDAYS.officeUsdYear * prices) / 365;
    let customers = 0;
    let empty = 0;
    const ids = new Set([...Object.keys(h.places), ...h.beds.filter((b) => yesterday >= b.from && yesterday < b.until).map((b) => b.airportId)]);
    for (const id of ids) {
      const p = placeOf(h, id);
      const to = world.airportById.get(id);
      const kind = kindOf(state, airline, id);
      const nights = HOLIDAYS.nights[kind];
      p.staying = p.staying * (1 - 1 / nights) + p.today;
      const night = to ? nightUsd(world, to, levelAt(h, id), prices) : 0;
      const come = p.today;
      p.today = 0;
      const got = come * night * nights * h.price;
      let cost = got * HOLIDAYS.selling + come * night * nights * HOLIDAYS.transfer + come * HOLIDAYS.perCustomer * prices;
      let beds = 0;
      for (const b of h.beds) {
        if (b.airportId !== id || yesterday < b.from || yesterday >= b.until) continue;
        beds += b.beds;
        cost += b.beds * b.perNight;
        empty += Math.max(0, Math.min(b.beds, beds - p.staying)) * b.perNight;
      }
      cost += Math.max(0, p.staying - beds) * hotelUsd(night);
      p.customers += come;
      p.revenue += got;
      p.costs += cost;
      // About a quarter of a year's memory.
      p.weekly += ((got - cost) * 7 - p.weekly) / 90;
      revenue += got;
      costs += cost;
      customers += come;
    }
    h.beds = h.beds.filter((b) => b.until > state.time);
    settle(state, airline, revenue, costs);
    const w = h.week;
    w.customers += customers;
    w.revenue += revenue;
    w.costs += costs;
    w.empty += empty;
    if (monday) {
      h.weeks.push(w);
      if (h.weeks.length > KEEP_WEEKS) h.weeks.shift();
      h.week = newWeek(state.time);
      const now = Number(weekKey(state.time));
      for (const list of Object.values(h.booked)) for (const k of Object.keys(list)) if (Number(k) < now - 1) delete list[k];
      if (w.customers > 0) h.trust += (trustGoal(state, airline, h) - h.trust) * HOLIDAYS.trustSpeed;
    }
  }
}

/** Trust follows how good the flights and the hotels are. */
export function trustGoal(state: GameState, airline: Airline, h: HolidayCompany): number {
  const flights = ((state.reputation[airline.id]?.score ?? 60) - 25) / 40;
  let n = 0;
  let sum = 0;
  for (const [id, p] of Object.entries(h.places)) {
    n += p.staying;
    sum += p.staying * HOLIDAYS.trustLevel[levelAt(h, id)];
  }
  return Math.min(1, Math.max(0.05, flights + (n > 0 ? sum / n : 0)));
}

function kindOf(state: GameState, airline: Airline, id: string): HolidayKind {
  const r = Object.values(state.routes).find((x) => x.airlineId === airline.id && x.destinationId === id && !x.freight);
  return holidayKind(id, r?.distanceKm ?? 2000) ?? 'city';
}

/** Books money in and out in one entry, and both sides in the accounts. */
function settle(state: GameState, airline: Airline, revenueUsd: number, costsUsd: number, what = 'day'): void {
  const k = rateOf(state, airline);
  book(state, airline.id, 'holidays', money(Math.round(revenueUsd - costsUsd), 'USD'), what);
  bookPnl(state, airline.id, 'revenue', revenueUsd * k);
  bookPnl(state, airline.id, 'holidays', revenueUsd * k);
  bookPnl(state, airline.id, 'holidayCosts', costsUsd * k);
}

// ─── Beds ───────────────────────────────────────────────────────────────────────

export interface BedSeason {
  kind: 'summer' | 'winter';
  start: SimTime;
  end: SimTime;
  /** Cheaper than rooms on request by this share, signed today. */
  discount: number;
  /** Until when that discount holds. */
  until: SimTime;
}

/** The seasons beds can be signed for today. */
export function bedSeasons(time: SimTime): BedSeason[] {
  const starts = [iataSeasonAt(time).start, nextSeasonStart(time)];
  starts.push(nextSeasonStart(starts[1]!));
  return starts.flatMap((start) => {
    const s = iataSeasonAt(start);
    const ahead = (start - startOfDay(time)) / DAY;
    const step = HOLIDAYS.bedDiscount.find(([days]) => ahead >= days);
    if (!step || ahead > HOLIDAYS.bedsFrom) return [];
    return [{ kind: s.kind, start: s.start, end: s.end, discount: step[1], until: start - step[0] * DAY }];
  });
}

/** Price per guaranteed bed and night there, signed today (US$). */
export function bedPrice(state: GameState, world: EngineWorld, h: Pick<HolidayCompany, 'level' | 'levels'>, airportId: string, discount: number): number {
  const to = world.airportById.get(airportId);
  return to ? hotelUsd(nightUsd(world, to, levelAt(h, airportId), levelsOf(state, world))) * (1 - discount) : 0;
}

export const bedsCost = (b: BedContract, time: SimTime): number => (b.beds * b.perNight * Math.max(0, b.until - Math.max(b.from, time))) / DAY;

// ─── What it would bring ────────────────────────────────────────────────────────

export interface PlaceOutlook {
  airportId: string;
  kind: HolidayKind;
  level: HotelLevel;
  on: boolean;
  nights: number;
  /** Price of the package without the flight (US$). */
  priceUsd: number;
  /** Customers a week by month who want to go, before rooms run out. */
  months: number[];
  /** Customers and result a year (US$), rooms on request only; and the tickets of those who come for the package. */
  customers: number;
  profitUsd: number;
  ticketsUsd: number;
}

export type Terms = Pick<HolidayCompany, 'trust' | 'price' | 'level' | 'levels' | 'off'>;

/** Leisure passengers a week to a place by month, all routes there, and what one pays for the flight there and back. */
function leisureByMonth(state: GameState, world: EngineWorld, routes: Route[]): { months: number[]; fareUsd: number; free: number[] } {
  const months = new Array<number>(12).fill(0);
  const free = new Array<number>(12).fill(0);
  let pax = 0;
  let paid = 0;
  const year = toDate(state.time + 180 * DAY).getUTCFullYear();
  for (const r of routes) {
    const a = world.airportById.get(r.originId);
    const b = world.airportById.get(r.destinationId);
    if (!a || !b) continue;
    const at = { summer: simTime(year, 7, 15), winter: simTime(year, 1, 15) };
    const half = (kind: 'summer' | 'winter') => {
      if (r.season && r.season.kind !== kind) return null;
      const o = routeOutlook(state, world, r, 1, 1, at[kind], { rivalsWait: true });
      if (!o) return null;
      let n = 0;
      let seats = 0;
      let all = 0;
      o.week.timetable.forEach((f, i) => {
        const x = o.week.byFlight[i];
        if (!x) return;
        pax += x.mix?.pax.leisure ?? 0;
        paid += x.mix?.revenue.leisure ?? 0;
        if (f.dir !== 0) return;
        n += x.mix?.pax.leisure ?? 0;
        seats += x.seats;
        all += x.pax;
      });
      return { n, seats, all, base: demandSeason(world, a, b, 0.1, toDate(at[kind])) };
    };
    const s = half('summer');
    const w = half('winter');
    for (let m = 0; m < 12; m++) {
      const date = simTime(year, m + 1, 15);
      const x = iataSeasonAt(date).kind === 'summer' ? s : w;
      if (!x || !inSeason(r.season, date)) continue;
      const k = demandSeason(world, a, b, 0.1, toDate(date)) / Math.max(0.05, x.base);
      const n = Math.min(x.n * k, x.seats);
      months[m]! += n;
      free[m]! += Math.max(0, x.seats * 0.97 - (x.all - x.n + n));
    }
  }
  return { months, free, fareUsd: pax > 0 ? (paid / pax) * 2 : 0 };
}

/** The holidaymakers of one moment, kept for the screen: price and hotels can then be tried at once. */
let kept: { key: string; places: Map<string, ReturnType<typeof leisureByMonth>> } | null = null;
function keptPlaces(state: GameState, airline: Airline): Map<string, ReturnType<typeof leisureByMonth>> {
  const key = JSON.stringify([state.time, airline.id, Object.values(state.routes).filter((r) => r.airlineId === airline.id).map((r) => [r.id, r.fareFactor, r.season]), Object.values(state.flights).filter((f) => f.airlineId === airline.id).map((f) => [f.id, f.dep, f.days, f.aircraftId])]);
  if (kept?.key !== key) kept = { key, places: new Map() };
  return kept.places;
}

/** Every place the airline could sell, with a year's customers and result as things are now (or with other terms). */
export function holidayOutlook(state: GameState, world: EngineWorld, airline: Airline, terms?: Partial<Terms>, keep = false): PlaceOutlook[] {
  const h: Terms = { trust: HOLIDAYS.trustStart, price: 1, level: usualLevel(airline), levels: {}, off: [], ...airline.holidays, ...terms };
  const prices = levelsOf(state, world);
  const year = toDate(state.time).getUTCFullYear();
  const out: PlaceOutlook[] = [];
  const memo = keep ? keptPlaces(state, airline) : null;
  for (const [id, { kind, routes }] of holidayPlaces(state, airline)) {
    const to = world.airportById.get(id);
    const home = world.airportById.get(routes[0]!.originId);
    if (!to || !home) continue;
    const people = memo?.get(id) ?? leisureByMonth(state, world, routes);
    memo?.set(id, people);
    const { months, free, fareUsd } = people;
    const share = wantShare(airline, h, home, to, kind, year);
    const night = nightUsd(world, to, levelAt(h, id), prices);
    const nights = HOLIDAYS.nights[kind];
    const want = months.map((n, m) => n * share + Math.min(n * share * HOLIDAYS.extra, free[m]!));
    let customers = 0;
    let more = 0;
    want.forEach((c, m) => {
      const got = c * roomsOnRequest(kind, m, to.lat < -10) * (365 / 12 / 7);
      customers += got;
      more += c > 0 ? (got * Math.min(months[m]! * share * HOLIDAYS.extra, free[m]!)) / c : 0;
    });
    out.push({
      airportId: id,
      kind,
      level: levelAt(h, id),
      on: !h.off.includes(id),
      nights,
      priceUsd: night * nights * h.price,
      months: want,
      customers,
      profitUsd: customers * perCustomerUsd(night, nights, h.price, prices),
      ticketsUsd: more * fareUsd,
    });
  }
  return out.sort((x, y) => y.profitUsd - x.profitUsd);
}

/** What stays of a customer in a room on request (US$), before the head office. */
function perCustomerUsd(night: number, nights: number, price: number, prices: number): number {
  return night * nights * (price * (1 - HOLIDAYS.selling) - HOLIDAYS.transfer - HOLIDAYS.hotel) - HOLIDAYS.perCustomer * prices;
}

export interface BedsOutlook {
  /** Beds needed by month of the season. */
  need: { month: number; beds: number }[];
  /** Against rooms on request only (US$ over the season). */
  worthUsd: number;
  costUsd: number;
}

/** A season with so many guaranteed beds in a place, against none. */
export function bedsOutlook(state: GameState, world: EngineWorld, h: Pick<HolidayCompany, 'level' | 'levels' | 'price'> & { openAt?: SimTime }, p: PlaceOutlook, season: BedSeason, beds: number): BedsOutlook {
  const to = world.airportById.get(p.airportId);
  const prices = levelsOf(state, world);
  const night = to ? nightUsd(world, to, levelAt(h, p.airportId), prices) : 0;
  const perNight = hotelUsd(night) * (1 - season.discount);
  const margin = perCustomerUsd(night, p.nights, h.price, prices) / p.nights;
  const need: BedsOutlook['need'] = [];
  let worth = 0;
  let cost = 0;
  for (let at = Math.max(season.start, startOfDay(state.time)); at < season.end; at += DAY) {
    const m = toDate(at).getUTCMonth();
    // A new company starts without bookings.
    const known = h.openAt === undefined ? 1 : Math.min(1, Math.max(0, (at - h.openAt) / (HOLIDAYS.firstBookings * DAY)));
    const want = (known * p.months[m]! * p.nights) / 7;
    const last = need.at(-1);
    if (last?.month !== m) need.push({ month: m, beds: want });
    else last.beds = Math.max(last.beds, want);
    const used = Math.min(want, beds);
    const request = roomsOnRequest(p.kind, m, !!to && to.lat < -10);
    // In a guaranteed bed: the usual margin plus the hotel's price on request; less the beds, all of them.
    worth += used * (margin + hotelUsd(night)) + (want - used) * request * margin - want * request * margin - beds * perNight;
    cost += beds * perNight;
  }
  return { need, worthUsd: worth, costUsd: cost };
}

/** The number of beds that should bring most (steps of ten; 0 when none pay). */
export function bestBeds(state: GameState, world: EngineWorld, h: Pick<HolidayCompany, 'level' | 'levels' | 'price'> & { openAt?: SimTime }, p: PlaceOutlook, season: BedSeason): { beds: number; worthUsd: number } {
  const peak = Math.max(0, ...bedsOutlook(state, world, h, p, season, 0).need.map((x) => x.beds));
  const step = Math.max(10, Math.ceil(peak / 200) * 10);
  let best = { beds: 0, worthUsd: 0 };
  for (let beds = step; beds <= Math.min(HOLIDAYS.maxBeds, peak + step); beds += step) {
    const { worthUsd } = bedsOutlook(state, world, h, p, season, beds);
    if (worthUsd > best.worthUsd) best = { beds, worthUsd };
  }
  return best;
}

export const officeUsdYear = (state: GameState, world: EngineWorld): number => HOLIDAYS.officeUsdYear * levelsOf(state, world);
export const setupUsd = (state: GameState, world: EngineWorld): number => Math.round((HOLIDAYS.setupUsd * levelsOf(state, world)) / 1000) * 1000;

// ─── Commands ───────────────────────────────────────────────────────────────────

export function foundHolidays(state: GameState, world: EngineWorld, airlineId: string, name: string): HolidayError | null {
  const airline = state.airlines[airlineId]!;
  if (airline.holidays) return 'holidaysHave';
  const clean = name.trim();
  if (clean.length < 2 || clean.length > 40) return 'holidaysName';
  if (!holidayPlaces(state, airline).size) return 'holidaysPlace';
  const cost = setupUsd(state, world);
  if (cost * rateOf(state, airline) > airline.cash.amount) return 'holidaysCash';
  const openAt = startOfDay(state.time) + HOLIDAYS.setupWeeks * WEEK;
  airline.holidays = { name: clean, foundedAt: state.time, openAt, price: 1, level: usualLevel(airline), levels: {}, off: [], trust: HOLIDAYS.trustStart, places: {}, beds: [], booked: {}, weeks: [], week: newWeek(state.time) };
  settle(state, airline, 0, cost, 'setup');
  return null;
}

export interface HolidaySettings {
  name?: string;
  price?: number;
  level?: HotelLevel;
  /** A place's own hotels (null = the company's usual), or whether it is sold. */
  place?: { airportId: string; level?: HotelLevel | null; on?: boolean };
}

export function setHolidays(state: GameState, airlineId: string, s: HolidaySettings): HolidayError | null {
  const h = state.airlines[airlineId]!.holidays;
  if (!h) return 'holidaysNone';
  if (s.name !== undefined && (s.name.trim().length < 2 || s.name.trim().length > 40)) return 'holidaysName';
  if (s.price !== undefined && !(s.price >= HOLIDAYS.price[0] && s.price <= HOLIDAYS.price[1])) return 'holidaysPrice';
  const known = (l: unknown) => l === undefined || l === null || HOTEL_LEVELS.includes(l as HotelLevel);
  if (!known(s.level) || !known(s.place?.level)) return 'holidaysPlace';
  if (s.name !== undefined) h.name = s.name.trim();
  if (s.price !== undefined) h.price = Math.round(s.price * 100) / 100;
  if (s.level) h.level = s.level;
  const p = s.place;
  if (p) {
    if (p.level) h.levels[p.airportId] = p.level;
    else if (p.level === null) delete h.levels[p.airportId];
    if (p.on !== undefined) h.off = p.on ? h.off.filter((x) => x !== p.airportId) : [...new Set([...h.off, p.airportId])];
  }
  return null;
}

/** Guarantees beds for a season; more can be added later at the price of that day. */
export function signBeds(state: GameState, world: EngineWorld, airlineId: string, airportId: string, start: SimTime, beds: number): HolidayError | null {
  const airline = state.airlines[airlineId]!;
  const h = airline.holidays;
  if (!h) return 'holidaysNone';
  if (!holidayPlaces(state, airline).has(airportId)) return 'holidaysPlace';
  const season = bedSeasons(state.time).find((s) => s.start === start);
  if (!season) return 'holidaysSeason';
  const had = h.beds.filter((b) => b.airportId === airportId && b.until === season.end).reduce((n, b) => n + b.beds, 0);
  if (!Number.isInteger(beds) || beds < 1 || had + beds > HOLIDAYS.maxBeds) return 'holidaysBeds';
  const b: BedContract = { airportId, from: Math.max(season.start, startOfDay(state.time)), until: season.end, beds, perNight: Math.round(bedPrice(state, world, h, airportId, season.discount) * 100) / 100 };
  // A hotel wants to see that the season can be paid: its first two months.
  if ((bedsCost(b, state.time) * 60 * DAY * rateOf(state, airline)) / Math.max(60 * DAY, b.until - b.from) > airline.cash.amount) return 'holidaysCash';
  h.beds.push(b);
  return null;
}

/** Closes the company: customers with a booking still travel (their hotels are paid), beds are given back at a price. */
export function closeCost(state: GameState, h: HolidayCompany): number {
  return h.beds.reduce((n, b) => n + bedsCost(b, state.time), 0) * HOLIDAYS.bedsExit;
}
export function closeHolidays(state: GameState, airlineId: string): HolidayError | null {
  const airline = state.airlines[airlineId]!;
  const h = airline.holidays;
  if (!h) return 'holidaysNone';
  const cost = closeCost(state, h);
  if (cost > 0) settle(state, airline, 0, cost, 'close');
  delete airline.holidays;
  return null;
}

