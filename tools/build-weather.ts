// Builds src/data/generated/weather.json from NOAA GSOD station days (see download-weather.ts, 2026-12-12).
// For every airport and month: the share of days (per mille) with
//   fog   – fog reported and the day's mean visibility under 4 statute miles (≈ 6 km: fog that lasted, not a patch),
//   snow  – snow or ice pellets reported,
//   storm – thunder reported,
//   wind  – a gust of 40 kt or more, or a sustained wind of 28 kt or more (crosswinds, go-arounds),
//   rain  – 25 mm (1 inch) of rain or more.
// Station days with missing values don't count. Airports without a station within 30 km take the nearest airport's
// values within 300 km. Also measured: how many days in a row each kind lasts on average (weather systems).
import { readdirSync, existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pickStations } from './weather-stations.ts';
import { YEARS_LIST } from './weather-years.ts';

const DIR = join(import.meta.dirname, 'raw', 'weather');
const OUT = join(import.meta.dirname, '..', 'src', 'data', 'generated', 'weather.json');
const KINDS = ['fog', 'snow', 'storm', 'wind', 'rain'] as const;

const airports: { id: string; icao: string | null; lat: number; lon: number }[] = JSON.parse(
  await readFile(join(import.meta.dirname, '..', 'src', 'data', 'generated', 'airports.json'), 'utf8'),
);
const stations = pickStations(airports, await readFile(join(DIR, 'isd-history.csv'), 'utf8'));

/** Station → month (0–11) → [days counted, fog, snow, storm, wind, rain]. */
const counts = new Map<string, number[][]>();
/** Runs of consecutive days per kind (for the weather systems' length). */
const runs = KINDS.map(() => ({ days: 0, runs: 0 }));

function parseLine(line: string): string[] {
  return line.split('","').map((x) => x.replace(/"/g, '').trim());
}

const wanted = new Set(Object.values(stations).flat());
for (const year of YEARS_LIST) {
  const dir = join(DIR, String(year));
  if (!existsSync(dir)) continue;
  for (const file of readdirSync(dir)) {
    if (!file.endsWith('.csv')) continue;
    const id = file.replace('.csv', '');
    if (!wanted.has(id)) continue;
    const lines = (await readFile(join(dir, file), 'utf8')).split('\n').slice(1);
    const m = counts.get(id) ?? Array.from({ length: 12 }, () => [0, 0, 0, 0, 0, 0]);
    counts.set(id, m);
    const prev = KINDS.map(() => false);
    let prevDate = '';
    for (const line of lines) {
      const c = parseLine(line);
      if (c.length < 28) continue;
      const date = c[1]!;
      const month = Number(date.slice(5, 7)) - 1;
      const visib = Number(c[14]);
      const mxspd = Number(c[18]);
      const gust = Number(c[19]);
      const prcp = Number(c[24]);
      const flags = c[27]!.padStart(6, '0');
      const has = {
        fog: flags[0] === '1' && visib < 4 && visib < 999,
        snow: flags[2] === '1',
        storm: flags[4] === '1',
        wind: (gust < 999 && gust >= 40) || (mxspd < 999 && mxspd >= 28),
        rain: prcp < 99 && prcp >= 1,
      };
      const row = m[month]!;
      row[0]!++;
      KINDS.forEach((k, i) => {
        if (has[k]) row[i + 1]!++;
        // A run ends when yesterday had it and today hasn't (only on consecutive days).
        const consecutive = prevDate && Date.parse(date) - Date.parse(prevDate) === 86_400_000;
        if (has[k]) {
          runs[i]!.days++;
          if (!(prev[i] && consecutive)) runs[i]!.runs++;
        }
        prev[i] = has[k];
      });
      prevDate = date;
    }
  }
}

const out: Record<string, number[]> = {};
for (const a of airports) {
  const ids = (stations[a.id] ?? []).filter((id) => (counts.get(id)?.reduce((n, r) => n + r[0]!, 0) ?? 0) >= 365 * 3);
  if (!ids.length) continue;
  const id = ids[0]!;
  const m = counts.get(id)!;
  const values: number[] = [];
  for (let k = 0; k < KINDS.length; k++) for (let mo = 0; mo < 12; mo++) values.push(m[mo]![0] ? Math.round((1000 * m[mo]![k + 1]!) / m[mo]![0]!) : 0);
  out[a.id] = values;
}
// Airports without a station: the nearest measured airport within 300 km.
const km = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
  const r = Math.PI / 180;
  return 6371 * Math.hypot((b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r), (b.lat - a.lat) * r);
};
const measured = airports.filter((a) => out[a.id]);
let filled = 0;
for (const a of airports) {
  if (out[a.id]) continue;
  let best: { id: string; d: number } | null = null;
  for (const b of measured) {
    const d = km(a, b);
    if (d < 300 && (!best || d < best.d)) best = { id: b.id, d };
  }
  if (best) {
    out[a.id] = out[best.id]!;
    filled++;
  }
}

const runLength = Object.fromEntries(KINDS.map((k, i) => [k, Math.round((100 * runs[i]!.days) / Math.max(1, runs[i]!.runs)) / 100]));
const result = {
  source: 'NOAA NCEI Global Surface Summary of the Day (GSOD), 2015–2024, public domain; per airport and month: per mille of days with fog (and mean visibility < 4 mi), snow, thunder, gusts ≥ 40 kt (or wind ≥ 28 kt), rain ≥ 25 mm.',
  kinds: KINDS,
  runLength,
  airports: out,
};
await writeFile(OUT, JSON.stringify(result));
console.log(`${measured.length} airports measured, ${filled} from a neighbour, ${airports.length - measured.length - filled} without; runs`, runLength);
