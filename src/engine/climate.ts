// Climate costs and passenger taxes (Phase 12.2): EU and UK emissions trading, CORSIA offsets, SAF mandates and the
// voluntary SAF an airline buys, ticket taxes travellers pay on top of the fare. Pure functions plus the airline's
// permit bank (permits bought ahead).

import { onboardOf, type OnboardContext } from './onboard';
import type { EngineWorld } from './world';
import { incentivesOf, type IncentiveNow } from './incentives';
import { hardcoreOf, type HardcoreContext } from './hardcore';
import {
  CALIBRATION_YEAR,
  CARBON_WALK,
  CLIMATE_PASS_THROUGH,
  CO2_PER_KG_FUEL,
  CO2_PER_PAX,
  CORSIA,
  CORSIA_OUTSIDE,
  CORSIA_USD,
  EUA_EUR,
  FREE_BENCHMARK_YEAR,
  FREE_SHARE,
  SAF_EU,
  SAF_PRICE_RATIO,
  SAF_UK,
  SAF_VOLUNTARY,
  TAX_ELASTICITY,
  TICKET_TAXES,
  UKA_GBP,
  type TaxPeriod,
} from '../data/climate';
import { inSingleMarket } from '../data/aviationMarkets';
import type { Airport, Country } from '../data/types';
import { KG_PER_GALLON } from '../data/fuel';
import type { Airline, GameState } from './state';
import { simTime, toDate, weekdayOf, type SimTime } from './time';
import { seedOf } from './timetable';
import { book } from './core';
import { money } from './money';

const DAY = 1440;
const WEEK = 7 * DAY;
/** Exchange rates (units per US dollar) used when no game is at hand and for the calibration year 2024. */
const FX_2024: Readonly<Record<string, number>> = { USD: 1, EUR: 0.924, GBP: 0.783, SEK: 10.57, NOK: 10.75, DKK: 6.89 };
/** Real price data end (same as the world events'): afterwards prices are simulated. */
const REAL_END = simTime(2026, 10, 24);

export const yearOf = (time: SimTime): number => {
  const d = toDate(time);
  return d.getUTCFullYear() + (d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / (365.25 * 86_400_000);
};
const isoDay = (time: SimTime) => toDate(time).toISOString().slice(0, 10);

/** A yearly-average table at a fractional year (values at mid-year, linear between, flat outside; 0 before the first). */
function yearly(table: Readonly<Record<number, number>>, year: number): number {
  const ys = Object.keys(table).map(Number).sort((a, b) => a - b);
  if (year < ys[0]!) return 0;
  const x = year - 0.5;
  if (x <= ys[0]!) return table[ys[0]!]!;
  for (let i = 1; i < ys.length; i++) {
    if (x <= ys[i]!) {
      const a = ys[i - 1]!;
      const f = (x - a) / (ys[i]! - a);
      return table[a]! * (1 - f) + table[ys[i]!]! * f;
    }
  }
  return table[ys[ys.length - 1]!]!;
}
/** Points [year, value]: steps (`step`) or linear between them; 0 before the first. */
function points(p: readonly [number, number][], year: number, step: boolean): number {
  if (year < p[0]![0]) return 0;
  for (let i = p.length - 1; i >= 0; i--) {
    if (year >= p[i]![0]) {
      if (step || i === p.length - 1) return p[i]![1];
      const [y0, v0] = p[i]!;
      const [y1, v1] = p[i + 1]!;
      return v0 + ((v1 - v0) * (year - y0)) / (y1 - y0);
    }
  }
  return 0;
}

// ─── Prices ─────────────────────────────────────────────────────────────────────

export interface CarbonPrices {
  /** EU allowance, euros per tonne of CO2. */
  euaEur: number;
  /** UK allowance, pounds per tonne. */
  ukaGbp: number;
  /** CORSIA eligible unit, dollars per tonne. */
  corsiaUsd: number;
}

/** The real prices (yearly averages, interpolated). */
export function realCarbonPrices(time: SimTime): CarbonPrices {
  const y = yearOf(time);
  return { euaEur: yearly(EUA_EUR, y), ukaGbp: yearly(UKA_GBP, y), corsiaUsd: yearly(CORSIA_USD, y) };
}

/** Prices at a time: real until the real data end, then the game's own (simulated weekly). */
export function carbonPrices(state: GameState, time = state.time): CarbonPrices {
  const c = state.world?.carbon;
  return time < REAL_END || !c ? realCarbonPrices(time) : c;
}

/** Mondays after the real data: prices move (drift, volatility, pulled back to their trend). Uses stable hashes, so the
 * game's random numbers stay as they were. */
export function carbonWeeklyStep(state: GameState): void {
  if (state.time < REAL_END || !state.world) return;
  const start = realCarbonPrices(REAL_END);
  const c = (state.world.carbon ??= { ...start });
  const years = (state.time - REAL_END) / (365.25 * DAY);
  const z = (k: string) => {
    // Sum of uniforms ≈ normal.
    let s = 0;
    for (let i = 0; i < 4; i++) s += (seedOf(`${state.seed}|carbon|${k}|${Math.floor(state.time / WEEK)}|${i}`) % 10_000) / 10_000;
    return (s - 2) * Math.sqrt(3);
  };
  const step = (now: number, base: number, drift: number, k: string) => {
    const trend = base * (1 + drift) ** years;
    const lr = Math.log(now / trend);
    return Math.max(base * 0.2, now * Math.exp(-CARBON_WALK.reversion * lr + CARBON_WALK.vol * z(k)));
  };
  c.euaEur = step(c.euaEur, start.euaEur, CARBON_WALK.euaDrift, 'eua');
  c.ukaGbp = step(c.ukaGbp, start.ukaGbp, CARBON_WALK.ukaDrift, 'uka');
  c.corsiaUsd = step(c.corsiaUsd, start.corsiaUsd, CARBON_WALK.corsiaDrift, 'corsia');
}

// ─── Schemes ────────────────────────────────────────────────────────────────────

/** In the EU ETS area on this day (EEA; Switzerland linked from 2020). */
function inEts(country: string, time: SimTime): boolean {
  if (country === 'CH') return yearOf(time) >= 2020;
  return inSingleMarket(country, isoDay(time));
}
const europe = (country: string, time: SimTime) => inEts(country, time) || country === 'GB' || country === 'CH';

export type Scheme = 'euEts' | 'ukEts' | 'corsia' | null;

/** The carbon scheme a flight from A to B falls under. */
export function schemeOf(a: Airport, b: Airport, time: SimTime, countries?: Readonly<Record<string, Country>>): Scheme {
  const y = yearOf(time);
  if (y < 2012) return null;
  const ukEts = y >= 2021;
  if (ukEts && a.country === 'GB' && (b.country === 'GB' || inEts(b.country, time))) return 'ukEts';
  if (inEts(a.country, time) && (inEts(b.country, time) || (ukEts && (b.country === 'GB' || b.country === 'CH')))) return 'euEts';
  if (y >= CORSIA.start && a.country !== b.country && corsiaState(a.country, y, countries) && corsiaState(b.country, y, countries)) return 'corsia';
  return null;
}

function corsiaState(country: string, year: number, countries?: Readonly<Record<string, Country>>): boolean {
  if (year < CORSIA.mandatoryFrom) return !CORSIA_OUTSIDE.has(country);
  const gdp = countries?.[country]?.gdpPerCapitaUsd;
  return gdp == null || gdp >= CORSIA.exemptGdpUsd;
}

/** Free allowances as a share of an established airline's emissions (0 from 2026). */
export function benchmarkFreeShare(time: SimTime): number {
  const y = Math.floor(yearOf(time));
  return y < 2012 ? 0 : (FREE_SHARE[y] ?? 0);
}

/** The airline's free share: established airlines (flying by the 2010 benchmark year) get the benchmark share. */
export function freeShareOf(state: GameState, airline: Airline, time = state.time): number {
  const established = !!airline.realId || yearOf(airline.foundedAt) < FREE_BENCHMARK_YEAR + 1;
  return established ? benchmarkFreeShare(time) : 0;
}

/** Share of a CORSIA flight's emissions to offset (sector growth factor, modelled). */
export function corsiaOffsetShare(time: SimTime): number {
  const y = yearOf(time);
  if (y < 2024) return 0;
  return Math.min(0.5, 0.1 + 0.035 * (y - 2024));
}

/** Mandated SAF share for fuel uplifted at the departure airport. */
export function safMandate(a: Airport, time: SimTime): number {
  const y = yearOf(time);
  if (a.country === 'GB') return points(SAF_UK, y, false);
  if (a.country !== 'CH' && inEts(a.country, time)) return points(SAF_EU, y, true);
  return 0;
}
export const safPriceRatio = (time: SimTime): number => Math.max(1, points(SAF_PRICE_RATIO, Math.max(2024, yearOf(time)), false));

/** What the climate rules mean for one airline's flights (in the route model's context). */
export interface ClimateContext {
  /** Free allowances as a share of ETS emissions. */
  free: number;
  /** Voluntary SAF share bought on top of the mandate. */
  safExtra: number;
}

/** Prices in US dollars per tonne (and the time they apply). */
export interface CarbonUsd {
  eu: number;
  uk: number;
  corsia: number;
}
export function carbonUsd(prices: CarbonPrices, perUsd: (cur: string) => number): CarbonUsd {
  return { eu: prices.euaEur / perUsd('EUR'), uk: prices.ukaGbp / perUsd('GBP'), corsia: prices.corsiaUsd };
}

export interface FlightClimate {
  /** US dollars in all (ETS + offsets + SAF premium). */
  usd: number;
  ets: number;
  corsia: number;
  saf: number;
  /** Tonnes of CO2 paid under the EU ETS (after free allowances): what permits bought ahead cover. */
  euTonnes: number;
  co2: number;
}

/** Climate costs of burning `fuelKg` on a flight from A to B. `jetUsdPerKg` = fossil fuel price without fees. */
export function flightClimate(
  a: Airport,
  b: Airport,
  fuelKg: number,
  time: SimTime,
  prices: CarbonUsd,
  jetUsdPerKg: number,
  ctx: ClimateContext,
  countries?: Readonly<Record<string, Country>>,
): FlightClimate {
  const co2 = fuelKg * CO2_PER_KG_FUEL;
  const scheme = schemeOf(a, b, time, countries);
  let ets = 0;
  let corsia = 0;
  let euTonnes = 0;
  if (scheme === 'euEts') {
    euTonnes = co2 * (1 - ctx.free);
    ets = euTonnes * prices.eu;
  } else if (scheme === 'ukEts') ets = co2 * (1 - ctx.free) * prices.uk;
  else if (scheme === 'corsia') corsia = co2 * corsiaOffsetShare(time) * prices.corsia;
  const safShare = safMandate(a, time) + ctx.safExtra;
  const saf = safShare > 0 ? fuelKg * safShare * (safPriceRatio(time) - 1) * jetUsdPerKg : 0;
  return { usd: ets + corsia + saf, ets, corsia, saf, euTonnes, co2 };
}

/** Climate cost per passenger of a typical established airline (for fares following costs). */
function typicalPerPaxUsd(a: Airport, b: Airport, km: number, time: SimTime, prices: CarbonUsd, jetUsdPerKg: number, countries?: Readonly<Record<string, Country>>): number {
  const co2 = CO2_PER_PAX.fixed + CO2_PER_PAX.perKm * km;
  const fuelKg = co2 / CO2_PER_KG_FUEL;
  const one = (x: Airport, y: Airport) => flightClimate(x, y, fuelKg, time, prices, jetUsdPerKg, { free: benchmarkFreeShare(time), safExtra: 0 }, countries).usd;
  return (one(a, b) + one(b, a)) / 2;
}

/** How much market fares rise (US dollars) because climate costs are higher than in the calibration year. */
export function climateFareUsd(
  a: Airport,
  b: Airport,
  km: number,
  time: SimTime,
  prices: CarbonUsd,
  jetUsdPerKg: number,
  countries?: Readonly<Record<string, Country>>,
): number {
  // The airlines' real results (the calibration) already include their climate costs, which every airline pays:
  // fares carry the typical airline's cost (with the free permits of an established airline).
  return CLIMATE_PASS_THROUGH * typicalPerPaxUsd(a, b, km, time, prices, jetUsdPerKg, countries);
}

/** Voluntary SAF: corporate buyers (and a few holidaymakers) prefer the airline. */
export function safPull(ctx: ClimateContext | undefined, segment: 'business' | 'leisure'): number {
  const x = Math.min(SAF_VOLUNTARY.max, ctx?.safExtra ?? 0);
  return 1 + x * (segment === 'business' ? SAF_VOLUNTARY.businessPull : SAF_VOLUNTARY.leisurePull);
}

export const jetUsdPerKg = (spotUsdPerGallon: number): number => spotUsdPerGallon / KG_PER_GALLON;

// ─── Ticket taxes ───────────────────────────────────────────────────────────────

export interface TaxLine {
  country: string;
  name: string;
  /** In the tax's currency. */
  amount: number;
  currency: string;
  usd: number;
}

function periodAt(periods: TaxPeriod[], day: string): TaxPeriod | null {
  let p: TaxPeriod | null = null;
  for (const x of periods) if (x.from <= day) p = x;
  return p;
}

function amountOf(p: TaxPeriod, a: Airport, b: Airport, km: number, premium: boolean, time: SimTime): number {
  const amounts = premium && p.premium ? p.premium : p.economy;
  if (!amounts.length) return 0;
  if (p.short && km < p.short[0]) return p.short[1];
  let i = 0;
  let off = 0;
  if (p.domesticBand) {
    if (a.country === b.country) return amounts[0]!;
    off = 1;
  }
  if (p.eea) {
    if (europe(b.country, time)) return amounts[off]!;
    off += 1;
  }
  const bands = p.bands ?? [];
  while (i < bands.length && km > bands[i]!) i++;
  return amounts[Math.min(amounts.length - 1, off + i)]!;
}

/** Taxes a passenger pays on a flight from A to B (departure taxes of A's country; US arrival tax). `fareUsd` for
 * percentage taxes. `perUsd` converts the tax's currency (units per US dollar). */
export function ticketTaxes(a: Airport, b: Airport, km: number, premium: boolean, time: SimTime, fareUsd: number, perUsd: (cur: string) => number): TaxLine[] {
  const day = isoDay(time);
  const out: TaxLine[] = [];
  const add = (country: string, arriving: boolean) => {
    for (const t of TICKET_TAXES[country] ?? []) {
      const p = periodAt(t.periods, day);
      if (!p || (arriving && !p.arrivals)) continue;
      const domestic = a.country === b.country;
      if ((p.scope === 'domestic' && !domestic) || (p.scope === 'international' && domestic)) continue;
      const rate = perUsd(t.currency) || 1;
      const amount = p.pct ? p.pct * fareUsd * rate : amountOf(p, a, b, km, premium, time);
      if (amount > 0) out.push({ country, name: t.name, amount, currency: t.currency, usd: amount / rate });
    }
  };
  add(a.country, false);
  if (b.country !== a.country) add(b.country, true);
  return out;
}

export const taxUsd = (lines: TaxLine[]): number => lines.reduce((s, l) => s + l.usd, 0);

/** Fewer (or more) travellers because taxes are higher (lower) than in the calibration year, as a share of the fare. */
export function taxDemandFactor(
  a: Airport,
  b: Airport,
  km: number,
  time: SimTime,
  fareUsd: number,
  fareLevel: number,
  perUsd: (cur: string) => number,
  segment: 'business' | 'leisure',
): number {
  if (!TICKET_TAXES[a.country] && !TICKET_TAXES[b.country]) return 1;
  const ref = simTime(CALIBRATION_YEAR, 7, 1);
  // Before the calibration year the demand history already holds the taxes of the time.
  if (time < ref) return 1;
  const refFare = fareUsd / Math.max(0.05, fareLevel);
  const now = taxUsd(ticketTaxes(a, b, km, segment === 'business', time, fareUsd, perUsd)) / Math.max(1, fareUsd);
  const then = taxUsd(ticketTaxes(a, b, km, segment === 'business', ref, refFare, (c) => FX_2024[c] ?? 1)) / Math.max(1, refFare);
  if (now === then) return 1;
  return ((1 + now) / (1 + then)) ** -TAX_ELASTICITY[segment];
}

export const fx2024 = (cur: string): number => FX_2024[cur] ?? 1;

/** The route model's climate context for an airline (spread into a RouteContext). */
/** The route context's rules for an airline: climate costs (Phase 12.2) and, in Hardcore games, the detailed sub-models (12.4). */
export function climateOf(state: GameState, airline: Airline | undefined, world?: EngineWorld): { climate?: ClimateContext; hardcore?: HardcoreContext; incentives?: (airportId: string, otherId: string) => IncentiveNow | null; onboard?: OnboardContext } {
  if (!airline) return hardcoreOf(state);
  // Airport incentives and the onboard product travel with the same context (2026-12-13).
  return { climate: { free: freeShareOf(state, airline), safExtra: airline.climate?.safExtra ?? 0 }, ...hardcoreOf(state), ...(world ? incentivesOf(state, world, airline) : {}), ...onboardOf(state, airline) };
}

// ─── The airline's climate account ──────────────────────────────────────────────

/** The day's flights: emissions and costs for the year's figures, EU tonnes for the permit bank. `k` = USD → book. */
export function bookClimate(state: GameState, airlineId: string, d: { ets: number; corsia: number; saf: number; euTonnes: number; co2: number }, k: number): void {
  const airline = state.airlines[airlineId];
  if (!airline) return;
  const c = (airline.climate ??= {});
  const y = toDate(state.time).getUTCFullYear();
  if (!c.year || c.year.year !== y) c.year = { year: y, co2: 0, ets: 0, corsia: 0, saf: 0, taxPax: 0 };
  c.year.co2 += d.co2;
  c.year.ets += d.ets * k;
  c.year.corsia += d.corsia * k;
  c.year.saf += d.saf * k;
  if (d.euTonnes > 0 && c.permits) c.euTonnesDue = (c.euTonnesDue ?? 0) + d.euTonnes;
}

/** Daily: permits bought ahead cover the day's EU ETS tonnes — the accounts were charged at today's price, so the
 * difference to what the permits cost is given back (or charged). Mondays: carbon prices move. */
export function climateDailyStep(state: GameState): void {
  if (weekdayOf(state.time) === 0) carbonWeeklyStep(state);
  const spot = carbonPrices(state).euaEur;
  for (const airline of Object.values(state.airlines)) {
    const c = airline.climate;
    if (!c?.permits || !c.euTonnesDue) continue;
    const used = Math.min(c.permits, c.euTonnesDue);
    c.permits -= used;
    c.euTonnesDue = 0;
    const gainEur = (spot - (c.permitCostEur ?? spot)) * used;
    if (c.permits <= 1e-6) {
      delete c.permits;
      delete c.permitCostEur;
    }
    if (Math.abs(gainEur) < 1) continue;
    const amount = book(state, airline.id, 'climate', money(gainEur, 'EUR')).amount;
    const fin = state.finance[airline.id];
    if (fin) {
      fin.week.lines.climate = (fin.week.lines.climate ?? 0) - amount;
      fin.month.lines.climate = (fin.month.lines.climate ?? 0) - amount;
    }
  }
}

/** Buy EU permits now at today's price (+ 1 % fees), to cover later emissions. */
export function buyPermits(state: GameState, airlineId: string, tonnes: number): 'tonnesInvalid' | 'insufficientCash' | 'notEts' | null {
  const airline = state.airlines[airlineId];
  if (!airline) return 'tonnesInvalid';
  if (!Number.isFinite(tonnes) || tonnes < 100 || tonnes > 5_000_000) return 'tonnesInvalid';
  if (yearOf(state.time) < 2012) return 'notEts';
  const price = carbonPrices(state).euaEur * PERMIT_FEE;
  const cost = Math.round(tonnes * price * eurToBook(state, airline.currency));
  if (cost > airline.cash.amount) return 'insufficientCash';
  book(state, airlineId, 'climate', money(-tonnes * price, 'EUR'));
  const c = (airline.climate ??= {});
  const held = c.permits ?? 0;
  c.permitCostEur = (held * (c.permitCostEur ?? price) + tonnes * price) / (held + tonnes);
  c.permits = held + tonnes;
  return null;
}

/** Voluntary SAF share (0 … 20 %). */
export function setSaf(state: GameState, airlineId: string, share: number): 'safInvalid' | null {
  const airline = state.airlines[airlineId];
  if (!airline || !Number.isFinite(share) || share < 0 || share > SAF_VOLUNTARY.max + 1e-9) return 'safInvalid';
  const c = (airline.climate ??= {});
  if (share > 0) c.safExtra = Math.round(share * 1000) / 1000;
  else delete c.safExtra;
  return null;
}

/** Value of the permits held at today's price (book currency). */
export function permitsValue(state: GameState, airline: Airline): number {
  const t = airline.climate?.permits ?? 0;
  return t ? t * carbonPrices(state).euaEur * eurToBook(state, airline.currency) : 0;
}

const PERMIT_FEE = 1.01;
const eurToBook = (state: GameState, currency: string) => (state.fx[currency] ?? 1) / (state.fx.EUR ?? 1);

/**
 * What an EU permit is expected to cost `months` ahead (euros per tonne): before the end of the real data the real
 * yearly prices (what a buyer could read in the market's futures), after it the game's trend (2026-12-13, treasury).
 */
export function expectedEuaEur(state: GameState, months: number): number {
  const later = state.time + months * 30.4 * DAY;
  if (later < REAL_END) return realCarbonPrices(later).euaEur;
  const start = realCarbonPrices(REAL_END).euaEur;
  const now = carbonPrices(state).euaEur;
  const trend = (t: number) => start * (1 + CARBON_WALK.euaDrift) ** (Math.max(0, t - REAL_END) / (365.25 * DAY));
  // Today's price moves back towards the trend slowly (the same pull as the weekly walk).
  const weeks = (later - state.time) / (7 * DAY);
  const gap = Math.log(now / trend(state.time)) * (1 - CARBON_WALK.reversion) ** weeks;
  return trend(later) * Math.exp(gap);
}
