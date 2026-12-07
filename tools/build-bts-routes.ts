// Builds src/data/generated/routes-bts.json from the DB1B Market files (tools/download-bts-db1b.ts): travellers per
// directional US domestic airport pair (origin → final destination of a trip, connections included) a week, averaged
// over 2024, with their average one-way fare and the share that flew non-stop. DB1B is a 10 % sample of tickets sold by
// US airlines (US DOT/BTS, public domain), so passengers are multiplied by ten. Award tickets and other fares below
// US$ 25 count as travellers but not in the average fare; bulk fares are left out of the fare.
import { spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

const YEAR = 2024;
const RAW = join(import.meta.dirname, 'raw', 'bts');
const OUT = join(import.meta.dirname, '..', 'src', 'data', 'generated', 'routes-bts.json');
/** Pairs with fewer travellers a week (each way) are left out: too few to matter for an airline, and noisy. */
const MIN_WEEKLY = 15;
const SAMPLE = 10;
const MIN_FARE = 25;

interface Airport { id: string; iata: string | null; country: string }
const airports = JSON.parse(await readFile(join(import.meta.dirname, '..', 'src', 'data', 'generated', 'airports.json'), 'utf8')) as Airport[];
const icaoOf = new Map(airports.filter((a) => a.iata && (a.country === 'US' || a.country === 'PR' || a.country === 'VI')).map((a) => [a.iata!, a.id]));

type Acc = { pax: number; farePax: number; fare: number; nonstop: number };
const pairs = new Map<string, Acc>();
let rows = 0;
let skipped = 0;

/** QUARTERS=1,2 builds from fewer quarters (a quick look while the others download); weeks follow. */
const QUARTERS = (process.env.QUARTERS ?? '1,2,3,4').split(',').map(Number);
for (const quarter of QUARTERS) {
  const zip = join(RAW, `Origin_and_Destination_Survey_DB1BMarket_${YEAR}_${quarter}.zip`);
  const child = spawn('unzip', ['-p', zip], { stdio: ['ignore', 'pipe', 'inherit'] });
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
  let col: Record<string, number> | null = null;
  for await (const line of lines) {
    const cells = line.split(',').map((c) => c.replace(/^"|"$/g, ''));
    if (!col) {
      col = Object.fromEntries(cells.map((name, i) => [name, i]));
      for (const need of ['Origin', 'Dest', 'Passengers', 'MktFare', 'BulkFare', 'MktCoupons']) if (col[need] === undefined) throw new Error(`${zip}: no column ${need}`);
      continue;
    }
    rows++;
    const from = icaoOf.get(cells[col.Origin!]!);
    const to = icaoOf.get(cells[col.Dest!]!);
    if (!from || !to || from === to) {
      skipped++;
      continue;
    }
    const pax = Number(cells[col.Passengers!]) * SAMPLE;
    const fare = Number(cells[col.MktFare!]);
    const bulk = Number(cells[col.BulkFare!]) === 1;
    const key = `${from}>${to}`;
    const acc = pairs.get(key) ?? pairs.set(key, { pax: 0, farePax: 0, fare: 0, nonstop: 0 }).get(key)!;
    acc.pax += pax;
    if (!bulk && fare >= MIN_FARE) {
      acc.farePax += pax;
      acc.fare += fare * pax;
    }
    if (Number(cells[col.MktCoupons!]) === 1) acc.nonstop += pax;
  }
  console.log(`${YEAR} Q${quarter}: ${rows} rows so far, ${pairs.size} pairs`);
}

const routes = [...pairs.entries()]
  .map(([key, a]) => {
    const [from, to] = key.split('>') as [string, string];
    return { from, to, weeklyPax: Math.round(a.pax / (13 * QUARTERS.length)), fareUsd: a.farePax > 0 ? Math.round(a.fare / a.farePax) : null, nonstopShare: Math.round((a.nonstop / a.pax) * 100) / 100 };
  })
  .filter((r) => r.weeklyPax >= MIN_WEEKLY)
  .sort((x, y) => (x.from === y.from ? x.to.localeCompare(y.to) : x.from.localeCompare(y.from)));

await writeFile(
  OUT,
  JSON.stringify({ source: `US DOT/BTS DB1B Market (10 % ticket sample), ${YEAR}, weekly average`, year: YEAR, routes: routes.map((r) => [r.from, r.to, r.weeklyPax, r.fareUsd, r.nonstopShare]) }) + '\n',
);
console.log(`${rows} rows (${skipped} outside the US or unknown airports) → ${routes.length} directional pairs ≥ ${MIN_WEEKLY}/week → ${OUT}`);
