// Hardcore realism (Phase 12.4). A Hardcore game uses the same engine with more detailed sub-models:
// - en-route charges by the EUROCONTROL formula, country by country along the flight path,
// - each big airport's own charges (per passenger and per tonne),
// - costs on the ground paid in the local currency (exchange-rate swings move them),
// - fuel prices that differ by airport,
// - payload limits at hot, high or short-runway airports and near the edge of the range,
// - corporate income tax with losses carried forward.
// Every sub-model is scaled so a typical airline pays about what the Realistic model charges. Data: src/data/hardcore.ts.
import type { AircraftType } from '../data/aircraft';
import { bookCurrencyFor } from '../data/currencies';
import {
  AIRPORT_CHARGES,
  CONTINENT_FUEL,
  CONTINENT_RATES_USD,
  CORPORATE_TAX,
  DEFAULT_TAX,
  EUR_USD_2024,
  FUEL_DIFF,
  FUEL_SMALL_AIRPORT,
  LOSS_OFFSET,
  NAV_STEP_KM,
  OCEANIC_KM,
  OCEANIC_USD,
  OTHER_RATES_USD,
  PAYLOAD_FLOOR,
  PER_1000FT,
  PER_DEGREE_C,
  RANGE_PAYLOAD_FROM,
  RANGE_PAYLOAD_LOSS,
  RATES_2024,
  SEATS_PER_RUN,
  TEMP,
  UNIT_RATES_EUR,
  US_OVERFLIGHT_USD,
} from '../data/hardcore';
import type { Airport } from '../data/types';
import { book, postMessage } from './core';
import { distanceKm, greatCirclePoints } from './geo';
import { money, type FxRates } from './money';
import type { Airline, GameState } from './state';
import { pnlCosts } from './state';
import { toDate } from './time';
import { longestHardRunwayM, type EngineWorld } from './world';

/** What routeWeek needs to price a Hardcore game (passed in the route context). */
export interface HardcoreContext {
  /** Exchange rates now and when the game became Hardcore (units per EUR). */
  fx: FxRates;
  fxRef: FxRates;
}

export const isHardcore = (state: GameState) => state.options.realism === 'hardcore';

export function hardcoreOf(state: GameState): { hardcore?: HardcoreContext } {
  if (!isHardcore(state)) return {};
  return { hardcore: { fx: state.fx, fxRef: state.options.hardcoreFx ?? state.fx } };
}

// ─── Where a point of the flight path is ──────────────────────────────────────

const zoneCache = new WeakMap<EngineWorld, Map<string, Airport[]>>();

/** Airports in 2° cells, for "which country is this point over" (the country of the nearest airport). */
function grid(world: EngineWorld): Map<string, Airport[]> {
  let g = zoneCache.get(world);
  if (g) return g;
  g = new Map();
  for (const a of world.airportById.values()) {
    const k = `${Math.floor(a.lat / 2)}|${Math.floor(a.lon / 2)}`;
    const list = g.get(k) ?? [];
    list.push(a);
    g.set(k, list);
  }
  zoneCache.set(world, g);
  return g;
}

/** The charging zone of an airport: its country, the Canary Islands as their own zone. */
export const zoneOfAirport = (a: Pick<Airport, 'country' | 'lat' | 'lon'>) => (a.country === 'ES' && a.lat < 30 && a.lon < -12 ? 'IC' : a.country);

/** The zone a point flies over: the nearest airport's country, or the ocean when no airport is near. */
export function zoneAt(world: EngineWorld, lat: number, lon: number): string {
  const g = grid(world);
  const cy = Math.floor(lat / 2);
  const cx = Math.floor(lon / 2);
  let best: Airport | undefined;
  let bestKm = Infinity;
  for (let r = 0; r <= 3 && !best; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dy), Math.abs(dx)) !== r) continue;
        for (const a of g.get(`${cy + dy}|${(((cx + dx + 90) % 180) + 180) % 180 - 90}`) ?? []) {
          const km = distanceKm(a, { lat, lon });
          if (km < bestKm) {
            bestKm = km;
            best = a;
          }
        }
      }
    }
  }
  return best && bestKm <= OCEANIC_KM ? zoneOfAirport(best) : 'OCEAN';
}

const pathCache = new Map<string, Map<string, number>>();

/** Kilometres flown in each zone (great circle), the 20 km of each terminal area left out. */
export function kmByZone(world: EngineWorld, from: Airport, to: Airport): Map<string, number> {
  const key = `${from.id}|${to.id}`;
  const hit = pathCache.get(key);
  if (hit) return hit;
  const pts = greatCirclePoints(from, to, NAV_STEP_KM);
  const step = distanceKm(from, to) / Math.max(1, pts.length - 1);
  const out = new Map<string, number>();
  for (let i = 1; i < pts.length; i++) {
    const mid = { lat: (pts[i - 1]!.lat + pts[i]!.lat) / 2, lon: (pts[i - 1]!.lon + pts[i]!.lon) / 2 };
    const z = i === 1 ? zoneOfAirport(from) : i === pts.length - 1 ? zoneOfAirport(to) : zoneAt(world, mid.lat, mid.lon);
    out.set(z, (out.get(z) ?? 0) + step);
  }
  const a = zoneOfAirport(from);
  const b = zoneOfAirport(to);
  out.set(a, Math.max(0, (out.get(a) ?? 0) - 20));
  out.set(b, Math.max(0, (out.get(b) ?? 0) - 20));
  if (pathCache.size > 50_000) pathCache.clear();
  pathCache.set(key, out);
  return out;
}

/** USD per service unit in a zone (EUROCONTROL zones converted at today's exchange rate in Hardcore). */
function rateUsd(world: EngineWorld, zone: string, from: Airport, to: Airport, eurFactor: number): number {
  const eur = UNIT_RATES_EUR[zone];
  if (eur !== undefined) return eur * EUR_USD_2024 * eurFactor;
  if (zone === 'OCEAN') return OCEANIC_USD;
  if (zone === 'US') return from.country === 'US' || to.country === 'US' ? 0 : US_OVERFLIGHT_USD;
  return OTHER_RATES_USD[zone] ?? CONTINENT_RATES_USD[world.countries[zone]?.continent ?? 'EU'] ?? 30;
}

/** En-route charges of one flight by the EUROCONTROL formula: Σ zones km/100 × √(MTOW/50) × unit rate (USD). */
export function enRouteUsd(world: EngineWorld, type: AircraftType, from: Airport, to: Airport, hc?: HardcoreContext): number {
  const weight = Math.sqrt(type.mtowKg / 1000 / 50);
  const eurFactor = hc ? localFactor('EUR', hc) : 1;
  let usd = 0;
  // A domestic flight is charged by its own country (the coarse nearest-airport map can stray over a border).
  const domestic = from.country === to.country && zoneOfAirport(from) === zoneOfAirport(to);
  for (const [zone, km] of kmByZone(world, from, to)) usd += (km / 100) * weight * rateUsd(world, domestic && zone !== 'OCEAN' ? zoneOfAirport(from) : zone, from, to, eurFactor);
  return usd;
}

// ─── Local currency ───────────────────────────────────────────────────────────

/**
 * Ground costs are paid in the local currency: in dollars they move with the exchange rate since the game became
 * Hardcore (in the local currency they stay the same).
 */
export function localFactor(currency: string, hc: HardcoreContext): number {
  if (currency === 'USD') return 1;
  const now = hc.fx[currency];
  const ref = hc.fxRef[currency];
  if (!now || !ref || !hc.fx.USD || !hc.fxRef.USD) return 1;
  return hc.fx.USD / now / (hc.fxRef.USD / ref);
}

export const localFactorAt = (a: Airport, hc: HardcoreContext) => localFactor(bookCurrencyFor(a.country), hc);

// ─── Airport charges ──────────────────────────────────────────────────────────

/** The Realistic model's charges at an airport (USD 2024): per departing passenger and per landing tonne. */
export const genericCharges = (factor: number) => ({ pax: 13 * factor, perTonne: 6 * factor });

let scale: { pax: number; perTonne: number } | null = null;

/** Mean of real / generic charges over the listed airports, so the tables keep the Realistic average. */
function chargeScale(world: EngineWorld, factorOf: (a: Airport) => number): { pax: number; perTonne: number } {
  if (scale) return scale;
  let pax = 0;
  let tonne = 0;
  let n = 0;
  for (const [id, c] of Object.entries(AIRPORT_CHARGES)) {
    const a = world.airportById.get(id);
    if (!a) continue;
    const g = genericCharges(factorOf(a));
    const usd = EUR_USD_2024 / (RATES_2024[c.currency] ?? 1) * (RATES_2024.EUR ?? 1);
    pax += ((c.pax[0] + c.pax[1]) / 2) * usd / g.pax;
    tonne += c.perTonne * usd / g.perTonne;
    n += 1;
  }
  scale = n ? { pax: pax / n, perTonne: tonne / n } : { pax: 1, perTonne: 1 };
  return scale;
}

/**
 * Charges at an airport in a Hardcore game (USD 2024 level): its own table where listed (scaled to the Realistic
 * average, in its currency), else the Realistic formula; both paid in local money.
 */
export function airportCharges(world: EngineWorld, a: Airport, longHaul: boolean, factor: number, factorOf: (a: Airport) => number, hc: HardcoreContext): { pax: number; perTonne: number } {
  const c = AIRPORT_CHARGES[a.id];
  const g = genericCharges(factor);
  if (!c) {
    const k = localFactorAt(a, hc);
    return { pax: g.pax * k, perTonne: g.perTonne * k };
  }
  const s = chargeScale(world, factorOf);
  const usd = (EUR_USD_2024 / (RATES_2024[c.currency] ?? 1)) * localFactor(c.currency, hc);
  return { pax: (c.pax[longHaul ? 1 : 0] * usd) / s.pax, perTonne: (c.perTonne * usd) / s.perTonne };
}

// ─── Fuel ─────────────────────────────────────────────────────────────────────

/** Fuel price factor at a departure airport (1 = big European hub). */
export function fuelFactor(world: EngineWorld, a: Airport): number {
  const zone = zoneOfAirport(a);
  const base = FUEL_DIFF[zone] ?? CONTINENT_FUEL[world.countries[a.country]?.continent ?? 'EU'] ?? 1;
  return base * (a.size === 'large' ? 1 : FUEL_SMALL_AIRPORT[a.size]);
}

// ─── Payload ──────────────────────────────────────────────────────────────────

/** Typical daily high (°C) at an airport in a month (0 = January): latitude band, season, a little cooler higher up. */
export function dailyHighC(a: Airport, month: number): number {
  const lat = Math.abs(a.lat);
  const summer = a.lat >= 0 ? Math.cos(((month - 6) / 12) * 2 * Math.PI) : Math.cos((month / 12) * 2 * Math.PI);
  const mean = TEMP.equator - TEMP.perDegree * lat - 0.002 * (a.elevationFt ?? 0);
  return mean + summer * TEMP.swingPerDegree * lat * 0.5;
}

/**
 * Share of seats a flight can sell (≤ 1): hot, high or short runways make the take-off run longer than the runway and
 * passengers must stay behind; near the edge of the range fuel takes the place of payload.
 */
export function payloadShare(type: AircraftType, from: Airport, km: number, month: number): number {
  let share = 1;
  const runway = longestHardRunwayM(from);
  if (runway > 0) {
    const needed =
      type.takeoffM * (0.6 + 0.4 * Math.min(1, km / type.rangeKm)) *
      (1 + PER_1000FT * Math.max(0, (from.elevationFt ?? 0) / 1000)) *
      (1 + PER_DEGREE_C * Math.max(0, dailyHighC(from, month) - 15));
    if (needed > runway) share -= ((needed / runway - 1) * 100 * SEATS_PER_RUN) / 100;
  }
  const r = km / type.rangeKm;
  if (r > RANGE_PAYLOAD_FROM) share -= ((r - RANGE_PAYLOAD_FROM) / (1 - RANGE_PAYLOAD_FROM)) * RANGE_PAYLOAD_LOSS;
  return Math.max(PAYLOAD_FLOOR, Math.min(1, share));
}

// ─── Corporate income tax ─────────────────────────────────────────────────────

export function taxRate(country: string, year: number): number {
  const steps = CORPORATE_TAX[country];
  if (!steps) return DEFAULT_TAX;
  let rate = steps[0]![1];
  for (const [from, r] of steps) if (year >= from) rate = r;
  return rate;
}

/** Profit before tax of a period's lines (the tax line itself left out). */
const beforeTax = (l: { revenue: number }) => l.revenue - pnlCosts(l as never);

/**
 * At each month's end: tax on the year's profit so far (losses of earlier years offset part of it), minus the tax
 * already booked this year. A loss year adds to the losses carried forward on 1 January.
 */
export function taxMonthEnd(state: GameState, world: EngineWorld): void {
  if (!isHardcore(state)) return;
  const year = toDate(state.time - 1).getUTCFullYear();
  for (const airline of Object.values(state.airlines)) {
    if (airline.controller !== 'human') continue;
    const fin = state.finance[airline.id];
    if (!fin) continue;
    const hub = world.airportById.get(airline.hubId);
    const country = hub?.country ?? 'AT';
    const t = (airline.tax ??= { year, booked: 0, losses: 0, paidYear: 0 });
    if (t.year !== year) {
      // A new year: last year's result moves the losses carried forward.
      t.losses = Math.max(0, t.losses - t.usedLastYear!) + (t.lastResult! < 0 ? -t.lastResult! : 0);
      t.year = year;
      t.booked = 0;
    }
    const months = [...fin.months.filter((m) => toDate(m.start).getUTCFullYear() === year), fin.month].filter((m) => toDate(m.start).getUTCFullYear() === year);
    const result = months.reduce((s, m) => s + beforeTax(m.lines), 0);
    const offset = Math.min(t.losses, Math.max(0, result) * (LOSS_OFFSET[country] ?? 1));
    const due = Math.max(0, result - offset) * taxRate(country, year);
    const change = Math.round(due - t.booked);
    t.lastResult = result;
    t.usedLastYear = offset;
    t.rate = taxRate(country, year);
    if (!change) continue;
    book(state, airline.id, 'tax', money(-change, airline.currency));
    fin.month.lines.tax = (fin.month.lines.tax ?? 0) + change;
    fin.week.lines.tax = (fin.week.lines.tax ?? 0) + change;
    t.booked += change;
    t.paidYear = t.booked;
  }
}

/** Taxes owed for the year so far and losses carried forward (for the Finance screen). */
export function taxView(state: GameState, world: EngineWorld, airline: Airline) {
  const hub = world.airportById.get(airline.hubId);
  const country = hub?.country ?? 'AT';
  const year = toDate(state.time).getUTCFullYear();
  return {
    rate: taxRate(country, year),
    offset: LOSS_OFFSET[country] ?? 1,
    booked: airline.tax?.year === year ? airline.tax.booked : 0,
    losses: airline.tax?.losses ?? 0,
  };
}

/** Make an existing game Hardcore (one way): costs keep today's exchange rates as their starting point. */
export function switchToHardcore(state: GameState): 'alreadyHardcore' | null {
  if (isHardcore(state)) return 'alreadyHardcore';
  state.options.realism = 'hardcore';
  state.options.hardcoreFx = { ...state.fx };
  for (const airline of Object.values(state.airlines)) {
    if (airline.controller === 'human') postMessage(state, { airlineId: airline.id, kind: 'hardcoreOn', level: 'info', params: {} });
  }
  return null;
}
