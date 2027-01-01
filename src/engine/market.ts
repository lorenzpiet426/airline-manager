// The aircraft lease market: lessors offer used aircraft that a startup can lease.
// Offers appear and expire every month. Rents depend on type and age, like in reality.
import { AIRCRAFT_TYPES, getAircraftType, isFreighter, isInService, PRICE_YEAR, type AircraftType } from '../data/aircraft';
import { programmeOfType } from '../data/programmes';
import { serviceYear, typeInService } from './programmes';
import { seedOf } from './timetable';
import { CONVERSIONS } from '../data/cargo';
import { usdInYear } from '../data/inflation';
import { priceLevel } from '../data/eras';
import { standardCabin, stylesFor, totalSeats, type CabinStyle } from './cabins';
import { nextId } from './core';
import { money } from './money';
import { pick, random, randomInt } from './rng';
import type { GameState, LeaseOffer, SaleOffer } from './state';
import { behindIronCurtain, marketValueUsd, marketBlocked } from '../data/factory';
import { startOfNextMonth, yearOf, type SimTime } from './time';
import { availability, priceFactor, rentFactor } from './marketCycle';

/** How many offers the market holds in a normal year (2026-12-09: more in downturns, fewer in shortages, ± chance). */
export const MARKET_SIZE = 36;
/** Used aircraft for sale (Phase 4.1), in a normal year. */
export const SALES_SIZE = 24;
/** The month-to-month spread of the market's size (share), and its limits. */
const SIZE_NOISE = 0.2;
const OFFER_LIMITS = [8, 100] as const;
const SALE_LIMITS = [5, 80] as const;
/** Share of lease offers that are new aircraft from a lessor's own factory orders (arriving in months, not days). */
const NEW_LEASE_SHARE = 0.15;
/** Lessors rarely place aircraft older than this with a new airline. */
const MAX_AGE_YEARS = 20;

// The world's biggest aircraft lessors with the years they did business under that name (public companies; names
// used as facts only; years from their Wikipedia articles). Before the leasing companies of the 1970s, used aircraft
// came from other airlines.
const LESSOR_LIST: { name: string; weight: number; from: number; to?: number }[] = [
  { name: 'AerCap', weight: 10, from: 2005 },
  { name: 'SMBC Aviation Capital', weight: 7, from: 2012 },
  { name: 'Avolon', weight: 6, from: 2010 },
  { name: 'Air Lease', weight: 6, from: 2010 },
  { name: 'BOC Aviation', weight: 5, from: 1993 },
  { name: 'Aviation Capital Group', weight: 3, from: 1989 },
  { name: 'CDB Aviation', weight: 3, from: 2006 },
  { name: 'Carlyle Aviation', weight: 3, from: 2015 },
  { name: 'ICBC Leasing', weight: 3, from: 2007 },
  { name: 'Jackson Square Aviation', weight: 2, from: 2010 },
  { name: 'ILFC', weight: 10, from: 1973, to: 2014 },
  { name: 'GPA Group', weight: 8, from: 1975, to: 1993 },
  { name: 'Polaris Aircraft Leasing', weight: 4, from: 1974, to: 1997 },
  { name: 'GECAS', weight: 9, from: 1993, to: 2021 },
  { name: 'AWAS', weight: 4, from: 1985, to: 2017 },
  { name: 'Boullioun Aviation Services', weight: 2, from: 1984, to: 2005 },
  { name: 'debis AirFinance', weight: 3, from: 1990, to: 2005 },
  { name: 'Pegasus Aviation', weight: 2, from: 1988, to: 2011 },
  { name: 'Babcock & Brown Aircraft Management', weight: 2, from: 1990, to: 2009 },
  { name: 'RBS Aviation Capital', weight: 4, from: 2001, to: 2012 },
];
/** Before 1975 few leasing companies existed: other airlines sold or leased their used aircraft. */
export const AIRLINE_LESSOR = 'Airline (sublease)';
/** Today's big lessors. */
export const LESSORS_TODAY: readonly string[] = LESSOR_LIST.filter((l) => !l.to).map((l) => l.name);
function lessorsIn(year: number): { names: string[]; weights: number[] } {
  const list = LESSOR_LIST.filter((l) => year >= l.from && year < (l.to ?? 9999));
  const names = [...list.map((l) => l.name), ...(year < 1990 ? [AIRLINE_LESSOR] : [])];
  const weights = [...list.map((l) => l.weight), ...(year < 1990 ? [year < 1975 ? 20 : 6] : [])];
  return { names, weights };
}

/** Lease value relative to a new aircraft: loses ~4 % of the new rent per year, floor 30 %. */
const ageFactor = (age: number) => Math.max(0.3, 1 - 0.04 * age);

/** Typical monthly rent in USD (of `year`, default today's dollars) for an aircraft of this type and age. */
export function typicalRentUsd(type: AircraftType, age: number, year = PRICE_YEAR): number {
  // Historical games: rent from the aircraft's value then (lease rate ≈ 0.8 % of the value a month, more for older
  // aircraft), since the lease data describes today's market (a 737-200 today is a 40-year-old aircraft).
  if (year < PRICE_YEAR) return marketValueUsd(type, age, year) * (0.008 + 0.0004 * age);
  // Historical types store their rate in the money of their time.
  const usd = usdInYear(type.lease.usdK * 1000, type.priceYear ?? PRICE_YEAR, PRICE_YEAR);
  return ((usd * ageFactor(age)) / ageFactor(type.lease.ageYears)) * priceLevel(year);
}

/** Build years a used aircraft of this type could have in `year` (at least one year old). */
function buildYears(type: AircraftType, year: number): [number, number] | null {
  const from = Math.max(type.built[0], year - MAX_AGE_YEARS);
  // A converted freighter's airframe is at least as old as its conversion programme takes them, plus a few years
  // (Phase 11.5b: most are converted at 15–20).
  const conv = CONVERSIONS.find((c) => c.to === type.id);
  const to = Math.min(type.built[1] ?? year - 1, year - 1, conv ? year - conv.minAge - 3 : Infinity);
  return from <= to ? [from, to] : null;
}

function makeOffer(state: GameState, type: AircraftType, now: SimTime, avail: number): LeaseOffer {
  const year = yearOf(now);
  const [from, to] = buildYears(type, year)!;
  // Lessors also place brand-new aircraft from their own factory orders: they arrive in 6–30 months.
  const fresh = type.built[1] === null && random(state) < NEW_LEASE_SHARE;
  const freshDays = fresh ? randomInt(state, 180, 900) : 0;
  const builtYear = fresh ? yearOf(now + freshDays * 1440) : randomInt(state, from, to);
  const age = Math.max(0, year - builtYear);
  const rent = Math.round((typicalRentUsd(type, age, year) * rentFactor(avail) * (0.92 + random(state) * 0.16)) / 1000) * 1000;
  const wide = type.category === 'widebody';
  // Deposit: usually 2–3 months of rent, held by the lessor until the aircraft is returned.
  const depositMonths = wide ? 3 : 2;
  const termMonths = age < 5 ? randomInt(state, 8, 12) * 12 : randomInt(state, 3, 8) * 12;
  // Used aircraft need paperwork, a repaint and crew conversion before they fly for you.
  const deliveryDays = fresh ? freshDays : wide ? randomInt(state, 45, 110) : randomInt(state, 30, 80);
  // The layout of the previous operator (a low-cost airline, a network carrier …).
  const cabin = standardCabin(type, lessorStyle(state, type));
  let expiresAt = startOfNextMonth(now);
  for (let extra = randomInt(state, 0, 2); extra > 0; extra--) expiresAt = startOfNextMonth(expiresAt);
  return {
    id: nextId(state, 'L'),
    typeId: type.id,
    lessor: pick(state, lessorsIn(year).names, lessorsIn(year).weights),
    builtYear,
    seats: totalSeats(cabin),
    cabin,
    monthlyRent: money(rent, 'USD'),
    deposit: money(rent * depositMonths, 'USD'),
    termMonths,
    deliveryDays,
    expiresAt,
  };
}

/** Which layout a used aircraft comes with: what its previous operators typically flew. */
function lessorStyle(state: GameState, type: AircraftType): CabinStyle {
  const styles = stylesFor(type);
  const weights = styles.map((s) => ({ dense: 2, single: 3, twoShort: 4, twoLong: 2, threeLong: 5, fourLong: 1 })[s]);
  return pick(state, styles, weights);
}

// Aircraft traders and lessors selling used aircraft (company names used as facts only).
const SELLERS = (year: number) => [...lessorsIn(year).names, ...(year >= 1996 ? ['GA Telesis'] : []), ...(year >= 2008 ? ['AerSale'] : []), ...(year >= 1985 ? ['Willis Lease'] : [])];

/** A used aircraft for sale: priced around its market value. */
function makeSale(state: GameState, type: AircraftType, now: SimTime, avail: number): SaleOffer {
  const year = yearOf(now);
  const [from, to] = buildYears(type, year)!;
  const builtYear = randomInt(state, Math.max(from, year - 25), to);
  const value = marketValueUsd(type, year - builtYear, year);
  const cabin = standardCabin(type, lessorStyle(state, type));
  let expiresAt = startOfNextMonth(now);
  for (let extra = randomInt(state, 0, 2); extra > 0; extra--) expiresAt = startOfNextMonth(expiresAt);
  return {
    id: nextId(state, 'S'),
    typeId: type.id,
    seller: pick(state, SELLERS(year)),
    builtYear,
    seats: totalSeats(cabin),
    cabin,
    priceUsd: Math.round((value * priceFactor(avail) * (0.92 + random(state) * 0.16)) / 10_000) * 10_000,
    deliveryDays: type.category === 'widebody' ? randomInt(state, 30, 75) : randomInt(state, 20, 60),
    expiresAt,
  };
}

/**
 * Types on the lease and sale markets now: flying in this game (new types from the year after they entered service,
 * built from then on; 2026-12-22) and not behind the Iron Curtain.
 */
function marketTypes(state: GameState, freighters: boolean): AircraftType[] {
  const year = yearOf(state.time);
  const out: AircraftType[] = [];
  for (const t of AIRCRAFT_TYPES) {
    if (isFreighter(t) !== freighters || behindIronCurtain(t, year)) continue;
    if (!programmeOfType.has(t.id)) {
      if (isInService(t, year) && buildYears(t, year)) out.push(t);
      continue;
    }
    const first = serviceYear(state.seed, t);
    if (first === null || first >= year || !typeInService(state.seed, t, state.time)) continue;
    const type = { ...t, built: [Math.max(t.built[0], first), t.built[1]] as [number, number | null] };
    if (buildYears(type, year)) out.push(type);
  }
  return out;
}

/**
 * One used aircraft as the market would offer it, for sales outside the monthly market (auctions.ts), with its own random
 * numbers and without using up an id: everything else in the game stays as it was. Null when nothing fits.
 */
export function sampleSale(state: GameState, key: string, typeId?: string): SaleOffer | null {
  const { rng, nextId } = state;
  state.rng = seedOf(`${state.seed}|${key}`);
  try {
    const year = yearOf(state.time);
    const hub = Object.values(state.airlines).find((a) => a.controller === 'human' && !a.parentId)?.hubId ?? '';
    const types = marketTypes(state, false).filter((t) => !marketBlocked(t.id, year, hub) && (!typeId || t.id === typeId));
    if (!types.length) return null;
    return makeSale(state, pick(state, types, types.map((t) => Math.sqrt(t.fleetWeight))), state.time, availability(state));
  } finally {
    state.rng = rng;
    state.nextId = nextId;
  }
}

/** A market size for this month: the normal size × the cycle × chance. */
function sizeNow(state: GameState, normal: number, avail: number, power: number, [lo, hi]: readonly [number, number]): number {
  const g = Math.sqrt(-2 * Math.log(Math.max(1e-9, random(state)))) * Math.cos(2 * Math.PI * random(state));
  return Math.round(Math.min(hi, Math.max(lo, normal * avail ** power * Math.exp(g * SIZE_NOISE))));
}

/**
 * Each month: expired offers go, and the market fills up to this month's size, which follows the industry cycle (many
 * aircraft in downturns, few in shortages) and chance. When the market shrinks, other airlines take some offers.
 */
export function refreshMarket(state: GameState): void {
  const now = state.time;
  const avail = availability(state, now);
  state.market.availability = Math.round(avail * 100) / 100;
  const freighter = (o: { typeId: string }) => isFreighter(getAircraftType(o.typeId));
  const live = state.market.offers.filter((o) => o.expiresAt > now);
  state.market.offers = live.filter((o) => !freighter(o));
  // Passenger aircraft (freighters have their own small market below).
  const types = marketTypes(state, false);
  if (!types.length) return;
  // Common types show up more often, but rare ones still appear (square root of fleet size).
  const weights = types.map((t) => Math.sqrt(t.fleetWeight));
  const offers = sizeNow(state, MARKET_SIZE, avail, 0.9, OFFER_LIMITS);
  while (state.market.offers.length > offers) state.market.offers.splice(Math.floor(random(state) * state.market.offers.length), 1);
  while (state.market.offers.length < offers) state.market.offers.push(makeOffer(state, pick(state, types, weights), now, avail));
  const liveSales = (state.market.sales ?? []).filter((o) => o.expiresAt > now);
  state.market.sales = liveSales.filter((o) => !freighter(o));
  const sales = sizeNow(state, SALES_SIZE, avail, 1, SALE_LIMITS);
  while (state.market.sales.length > sales) state.market.sales.splice(Math.floor(random(state) * state.market.sales.length), 1);
  while (state.market.sales.length < sales) state.market.sales.push(makeSale(state, pick(state, types, weights), now, avail));
  // Sanctioned and China-only types become another aircraft of their size (2026-12-28), with their own random numbers and
  // the old ids, so everything else on the market stays as it was.
  const hub = Object.values(state.airlines).find((a) => a.controller === 'human' && !a.parentId)?.hubId ?? '';
  const blocked = (typeId: string) => marketBlocked(typeId, yearOf(now), hub);
  const allowed = types.filter((t) => !blocked(t.id));
  const swap = <T extends LeaseOffer | SaleOffer>(o: T, make: (t: AircraftType) => T): T => {
    if (!blocked(o.typeId) || !allowed.length) return o;
    const { rng, nextId } = state;
    state.rng = seedOf(`${state.seed}|allowed|${o.id}`);
    const alike = allowed.filter((t) => t.category === getAircraftType(o.typeId).category);
    const from = alike.length ? alike : allowed;
    const made = make(pick(state, from, from.map((t) => Math.sqrt(t.fleetWeight))));
    state.rng = rng;
    state.nextId = nextId;
    return { ...made, id: o.id, expiresAt: o.expiresAt };
  };
  state.market.offers = state.market.offers.map((o) => swap(o, (t) => makeOffer(state, t, now, avail)));
  state.market.sales = state.market.sales.map((o) => swap(o, (t) => makeSale(state, t, now, avail)));
  freighterMarket(state, now, avail, offers, sales, live.filter(freighter), liveSales.filter(freighter));
}

/**
 * Freighters on lease and for sale (Phase 11.5b): about one offer in ten, from cargo lessors and traders, with no cabin.
 * They use their own random numbers so that the passenger market of a game stays as it was before freighters came.
 */
function freighterMarket(state: GameState, now: SimTime, avail: number, offers: number, sales: number, keepOffers: LeaseOffer[], keepSales: SaleOffer[]): void {
  const types = marketTypes(state, true);
  if (!types.length) return;
  const weights = types.map((t) => Math.sqrt(t.fleetWeight));
  // Own random numbers and own ids (the game's id counter stays untouched, so later ids are the same as without them).
  const saved = state.rng;
  const savedId = state.nextId;
  state.rng = seedOf(`${state.seed}|freighters|${now}`);
  let n = 0;
  const strip = <T extends { id: string; cabin: unknown[]; seats: number }>(o: T): T => ({ ...o, id: `${o.id[0]}F${now}-${n++}`, cabin: [], seats: 0 });
  const nOffers = Math.max(1, Math.round(offers * FREIGHTER_SHARE));
  const nSales = Math.max(1, Math.round(sales * FREIGHTER_SHARE));
  const fo = keepOffers.slice(0, nOffers);
  while (fo.length < nOffers) fo.push(strip(makeOffer(state, pick(state, types, weights), now, avail)));
  const fs = keepSales.slice(0, nSales);
  while (fs.length < nSales) fs.push(strip(makeSale(state, pick(state, types, weights), now, avail)));
  state.rng = saved;
  state.nextId = savedId;
  state.market.offers.push(...fo);
  state.market.sales!.push(...fs);
}

/** Share of the market's offers that are freighters (roughly their share of the world's leased jets). */
const FREIGHTER_SHARE = 0.1;
