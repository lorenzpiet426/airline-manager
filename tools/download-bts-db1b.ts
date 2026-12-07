// Downloads the US DOT/BTS Airline Origin and Destination Survey (DB1B), Market table, for the four quarters of 2024:
// a 10 % sample of the tickets sold by US airlines, one row per directional market (origin → destination of a trip,
// including connections), with passengers and fare. Public domain (US government work, BTS TranStats PREZIP files).
// Files go to tools/raw/bts/ (git-ignored, ≈ 100 MB each). Build with tools/build-bts-routes.ts.
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const YEAR = 2024;
const DIR = join(import.meta.dirname, 'raw', 'bts');
await mkdir(DIR, { recursive: true });

for (const quarter of [1, 2, 3, 4]) {
  const name = `Origin_and_Destination_Survey_DB1BMarket_${YEAR}_${quarter}.zip`;
  const file = join(DIR, name);
  const have = await stat(file).catch(() => null);
  if (have && have.size > 1_000_000) {
    console.log(`${name}: already there (${Math.round(have.size / 1e6)} MB)`);
    continue;
  }
  const url = `https://www.transtats.bts.gov/PREZIP/${name}`;
  console.log(`Downloading ${url} …`);
  const res = await fetch(url, { headers: { 'User-Agent': 'airline-manager data pipeline (non-commercial game)' } });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  await writeFile(file, bytes);
  console.log(`  ${Math.round(bytes.length / 1e6)} MB`);
}
