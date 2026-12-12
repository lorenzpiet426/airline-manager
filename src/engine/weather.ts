// Detailed weather (2026-12-12). Each airport has its real climate per month (NOAA station records 2015–2024): how
// often it has fog, snow, thunderstorms, strong wind and heavy rain. The day's weather comes from "weather systems":
// smooth random fields over the globe and over time (a front or a fog spell covers a region for a few days), cut at
// each airport's own monthly frequency, so every airport gets its real number of fog or snow days and nearby airports
// share them. Deterministic: the same airport and day always have the same weather.
import type { Airport } from '../data/types';
import { DEICE_USD, FALLBACK_CLIMATE, WX_CANCEL, WX_CONGESTED, WX_DELAY, WX_DIVERT, WX_HOURS, WX_KINDS, WX_SPACE_DEG, WX_TIME_DAYS, type WxKind } from '../data/weather';
import { toDate, type SimTime } from './time';

export type { WxKind } from '../data/weather';

/** The airports' climates (generated/weather.json): per airport 5 kinds × 12 months, per mille of days. */
export interface Climate {
  kinds: readonly string[];
  runLength?: Record<string, number>;
  airports: Record<string, number[]>;
}

let climate: Climate | null = null;
const prepared = new Map<string, number>();
/** The engine worker and the screens set the climate once it has loaded; without it airports use a rough model. */
export function setClimate(c: Climate | null): void {
  climate = c;
  cache.clear();
  prepared.clear();
}
export const climateLoaded = () => climate !== null;

/** The weather of a day at an airport: severity 0 (none) … 1 (the worst) per kind. */
export type DayWeather = Record<WxKind, number>;

const MINUTES_PER_DAY = 1440;

function h01(text: string): number {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/** A standard normal number for a lattice point (Box–Muller from two hashes). */
function gauss(kind: string, x: number, y: number, t: number): number {
  const u = Math.max(1e-9, h01(`wxn|${kind}|${x}|${y}|${t}`));
  const v = h01(`wxm|${kind}|${x}|${y}|${t}`);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Normal distribution function (Abramowitz–Stegun 7.1.26). */
function phi(z: number): number {
  const s = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return 0.5 * (1 + s * y);
}

/** The weather field of a kind at a place and day: uniform on 0…1 at every point, smooth in space and time. */
export function wxField(kind: WxKind, lat: number, lon: number, dayIndex: number): number {
  const fx = (lon + 180) / WX_SPACE_DEG;
  const fy = (lat + 90) / WX_SPACE_DEG;
  const ft = dayIndex / WX_TIME_DAYS[kind];
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const t0 = Math.floor(ft);
  const wrap = Math.round(360 / WX_SPACE_DEG);
  let sum = 0;
  let sq = 0;
  for (let dx = 0; dx < 2; dx++)
    for (let dy = 0; dy < 2; dy++)
      for (let dt = 0; dt < 2; dt++) {
        // Smoothstep weights: no visible lattice edges.
        const s = (v: number) => v * v * (3 - 2 * v);
        const w = (dx ? s(fx - x0) : 1 - s(fx - x0)) * (dy ? s(fy - y0) : 1 - s(fy - y0)) * (dt ? s(ft - t0) : 1 - s(ft - t0));
        if (w === 0) continue;
        sum += w * gauss(kind, (x0 + dx) % wrap, y0 + dy, t0 + dt);
        sq += w * w;
      }
  // A weighted sum of independent normals is normal with variance Σw²: standardise, then map to 0…1.
  return phi(sum / Math.sqrt(sq));
}

/** Per mille of days with each kind in a month (real climate, else a rough model by latitude). */
export function monthlyShare(airport: Pick<Airport, 'id' | 'lat'>, kind: WxKind, month: number): number {
  const row = climate?.airports[airport.id];
  const k = WX_KINDS.indexOf(kind);
  if (row) return row[k * 12 + month]!;
  // Rough model: seasons flip south of the equator.
  const m = airport.lat < 0 ? (month + 6) % 12 : month;
  const lat = Math.abs(airport.lat);
  const winter = m <= 1 || m === 11;
  const summer = m >= 5 && m <= 8;
  const autumn = m >= 9 && m <= 11;
  switch (kind) {
    case 'snow':
      return winter && lat > 38 ? FALLBACK_CLIMATE.snowWinter * Math.min(2, (lat - 30) / 15) : 0;
    case 'storm':
      return lat < 50 ? (summer ? FALLBACK_CLIMATE.stormSummer : lat < 25 ? FALLBACK_CLIMATE.stormSummer / 2 : 10) : summer ? 20 : 0;
    case 'fog':
      return autumn || winter ? FALLBACK_CLIMATE.fogAutumn : 10;
    case 'wind':
      return FALLBACK_CLIMATE.wind;
    case 'rain':
      return FALLBACK_CLIMATE.rain;
  }
}

/** Share of days in a month with a kind, blended between months (no jump on the 1st). */
function shareOn(airport: Pick<Airport, 'id' | 'lat'>, kind: WxKind, date: Date): number {
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  const toward = day < 15 ? (month + 11) % 12 : (month + 1) % 12;
  const w = Math.abs(day - 15) / 30;
  return ((1 - w) * monthlyShare(airport, kind, month) + w * monthlyShare(airport, kind, toward)) / 1000;
}

const cache = new Map<string, DayWeather>();

/** The weather at an airport on a day (any time of that UTC day). */
export function weatherOn(airport: Pick<Airport, 'id' | 'lat' | 'lon'>, day: SimTime): DayWeather {
  const index = Math.floor(day / MINUTES_PER_DAY);
  const key = `${airport.id}|${index}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const date = toDate(index * MINUTES_PER_DAY);
  const out = {} as DayWeather;
  for (const kind of WX_KINDS) {
    const p = Math.min(0.9, shareOn(airport, kind, date));
    const u = wxField(kind, airport.lat, airport.lon, index);
    out[kind] = p > 0 && u > 1 - p ? Math.min(1, (u - (1 - p)) / p) : 0;
  }
  if (cache.size > 50_000) cache.clear();
  cache.set(key, out);
  return out;
}

/** The kind that matters most on a day (null = nothing notable). */
export function mainKind(w: DayWeather): WxKind | null {
  let best: WxKind | null = null;
  for (const k of WX_KINDS) if (w[k] > 0 && (!best || w[k] > w[best])) best = k;
  return best;
}

/** One number for the day (0 fine … 1 very bad): the worst kind. */
export const badness = (w: DayWeather): number => Math.max(...WX_KINDS.map((k) => w[k]));

/** Airports with a lot of snow are equipped for it (ploughs, de-icing pads, crews used to it): snow hurts less there.
 * Annual snow days / 60, at most 0.7 (Moscow, Helsinki ≈ 0.7; Vienna ≈ 0.4; London ≈ 0.1). */
export function snowPrepared(airport: Pick<Airport, 'id' | 'lat'>): number {
  let v = prepared.get(airport.id);
  if (v === undefined) {
    let days = 0;
    for (let m = 0; m < 12; m++) days += (monthlyShare(airport, 'snow', m) / 1000) * 30.4;
    v = Math.min(0.7, days / 60);
    prepared.set(airport.id, v);
  }
  return v;
}

/** How much a kind hurts at a local hour (its worst hours = 1). */
function hourFactor(kind: WxKind, localHour: number): number {
  const [from, to, outside] = WX_HOURS[kind];
  return localHour >= from && localHour < to ? 1 : outside;
}

export interface FlightWeather {
  /** Delay minutes caused by the weather (departure end and arrival end together). */
  minutes: number;
  /** The kind that mattered at each end (null = none). */
  kinds: [WxKind | null, WxKind | null];
  severity: [number, number];
  cancel: boolean;
  divert: boolean;
  deice: boolean;
}

/** What the weather does to one flight: `draw(key, chance, mean)` gives delay minutes, `roll(key)` a number 0…1. */
export function flightWeather(
  from: Pick<Airport, 'id' | 'lat' | 'lon'>,
  to: Pick<Airport, 'id' | 'lat' | 'lon'>,
  depUtc: SimTime,
  arrUtc: SimTime,
  depLocalHour: number,
  arrLocalHour: number,
  busy: [boolean, boolean],
  draw: (key: string, chance: number, mean: number) => number,
  roll: (key: string) => number,
): FlightWeather {
  const ends = [
    { w: weatherOn(from, depUtc), hour: depLocalHour, side: 'dep' as const, busy: busy[0] },
    { w: weatherOn(to, arrUtc), hour: arrLocalHour, side: 'arr' as const, busy: busy[1] },
  ];
  let minutes = 0;
  let cancel = false;
  let divert = false;
  const kinds: [WxKind | null, WxKind | null] = [null, null];
  const severity: [number, number] = [0, 0];
  ends.forEach((end, i) => {
    let worst = 0;
    for (const kind of WX_KINDS) {
      const airport = i === 0 ? from : to;
      const sev = end.w[kind] * hourFactor(kind, end.hour) * (kind === 'snow' ? 1 - snowPrepared(airport) : 1);
      if (sev <= 0) continue;
      const [chance, mean] = WX_DELAY[kind][end.side];
      const m = draw(`${kind}|${end.side}`, Math.min(0.95, chance * sev), mean * (1 + sev) * (end.busy ? WX_CONGESTED : 1));
      minutes = Math.max(minutes, m) + 0.3 * Math.min(minutes, m);
      const c = WX_CANCEL[kind];
      if (c && sev > c.from && (!c.busyOnly || end.busy) && roll(`${kind}|c|${end.side}`) < (c.share * (sev - c.from)) / (1 - c.from)) cancel = true;
      const d = WX_DIVERT[kind];
      if (end.side === 'arr' && d && sev > d.from && roll(`${kind}|d`) < (d.chance * (sev - d.from)) / (1 - d.from)) divert = true;
      if (sev > worst) {
        worst = sev;
        kinds[i] = kind;
        severity[i] = sev;
      }
    }
  });
  return { minutes: Math.round(minutes), kinds, severity, cancel, divert, deice: ends[0]!.w.snow > 0 };
}

/** De-icing one departure (US dollars of the price-level year; scaled by the caller). */
export const deiceUsd = (seats: number) => DEICE_USD.base + DEICE_USD.perSeat * seats;

export interface ForecastItem {
  kind: WxKind;
  /** likely = expected; possible = the weather may come (forecasts further ahead are less sure). */
  chance: 'likely' | 'possible';
  severity: number;
}

/** The forecast for an airport `ahead` days after `today` (0 = today: what is happening). Forecasts one or two days
 * ahead are good, as real ones are: what will happen shows as likely; near misses show as possible. */
export function forecast(airport: Pick<Airport, 'id' | 'lat' | 'lon'>, today: SimTime, ahead: number): ForecastItem[] {
  const index = Math.floor(today / MINUTES_PER_DAY) + ahead;
  const w = weatherOn(airport, index * MINUTES_PER_DAY);
  const date = toDate(index * MINUTES_PER_DAY);
  const out: ForecastItem[] = [];
  for (const kind of WX_KINDS) {
    if (kind === 'snow' ? w.snow * (1 - snowPrepared(airport)) > 0.15 : w[kind] > 0.15) {
      out.push({ kind, chance: 'likely', severity: w[kind] });
      continue;
    }
    if (ahead === 0) continue;
    const p = Math.min(0.9, shareOn(airport, kind, date));
    const u = wxField(kind, airport.lat, airport.lon, index);
    if (p > 0.01 && u > 1 - p * (1 + 0.6 * ahead)) out.push({ kind, chance: 'possible', severity: 0.3 });
  }
  return out.sort((a, b) => (a.chance === b.chance ? b.severity - a.severity : a.chance === 'likely' ? -1 : 1));
}
