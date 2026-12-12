// Downloads real airport weather observations (2026-12-12, detailed weather): NOAA NCEI "Global Surface Summary of the
// Day" (GSOD), the daily summary of each weather station's reports: mean visibility, highest gust, snow depth, and
// flags for fog, rain, snow, hail, thunder and tornado (FRSHTT). US government data, public domain; some non-US
// stations' data may not be redistributed for commercial use (WMO Resolution 40): the game is non-commercial and ships
// only monthly frequencies derived from it.
//  - isd-history.csv: every station with its ICAO code, position and years.
//  - archive/<year>.tar.gz (~100 MB a year): all stations' daily files; only the stations at or near the game's airports
//    are kept (tools/raw/weather/<year>/<station>.csv), the archive is deleted afterwards.
// Output: tools/raw/weather/… (not in git). Run: node tools/download-weather.ts, then node tools/build-weather.ts
import { execFileSync } from 'node:child_process';
import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { pickStations } from './weather-stations.ts';
import { YEARS_LIST as YEARS } from './weather-years.ts';

const DIR = join(import.meta.dirname, 'raw', 'weather');
await mkdir(DIR, { recursive: true });

async function download(url: string, file: string) {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`${url}: HTTP ${res.status}`);
  await pipeline(Readable.fromWeb(res.body as never), createWriteStream(file));
}

const historyFile = join(DIR, 'isd-history.csv');
if (!existsSync(historyFile)) await download('https://www.ncei.noaa.gov/pub/data/noaa/isd-history.csv', historyFile);
const airports = JSON.parse(await readFile(join(import.meta.dirname, '..', 'src', 'data', 'generated', 'airports.json'), 'utf8'));
const stations = pickStations(airports, await readFile(historyFile, 'utf8'));
const wanted = [...new Set(Object.values(stations).flat())];
console.log(`${Object.keys(stations).length} airports, ${wanted.length} stations`);

for (const year of YEARS) {
  const out = join(DIR, String(year));
  if (existsSync(join(out, '.done'))) continue;
  await mkdir(out, { recursive: true });
  const archive = join(DIR, `${year}.tar.gz`);
  console.log(`GSOD ${year}: downloading`);
  await download(`https://www.ncei.noaa.gov/data/global-summary-of-the-day/archive/${year}.tar.gz`, archive);
  const list = join(DIR, `list-${year}.txt`);
  const names = execFileSync('tar', ['-tzf', archive], { maxBuffer: 64 * 1024 * 1024 }).toString().split('\n');
  const want = new Set(wanted);
  const keep = names.filter((n) => want.has(n.replace(/^.*\//, '').replace('.csv', '')));
  await writeFile(list, keep.join('\n'));
  execFileSync('tar', ['-xzf', archive, '-C', out, '-T', list]);
  await rm(archive);
  await rm(list);
  await writeFile(join(out, '.done'), String(keep.length));
  console.log(`GSOD ${year}: ${keep.length} stations kept`);
}
