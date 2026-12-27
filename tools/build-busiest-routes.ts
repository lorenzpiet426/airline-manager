// Passengers a year on the world's busy routes, from the "busiest routes" tables of the airport articles on English
// Wikipedia (CC BY-SA 4.0) → src/data/generated/routes-busiest.json. Only counted passengers are read (no seats, no
// flights a week, no market shares). Run: node tools/build-busiest-routes.ts
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { airportCodes } from './airport-codes.ts';
import { linkTargets, resolveTitles } from './wikipedia.ts';
import { readTable } from './wikitable.ts';

const ROOT = join(import.meta.dirname, '..');
const RAW = join(import.meta.dirname, 'raw');
const saved = JSON.parse(await readFile(join(RAW, 'wikipedia-busiest.json'), 'utf8')) as { downloaded: string; airports: Record<string, { title: string; revid: number; tables: { heading: string; table: string }[] }> };
const airports = new Map((JSON.parse(await readFile(join(ROOT, 'src/data/generated/airports.json'), 'utf8')) as { id: string; iata: string | null; country: string; lat: number; lon: number }[]).map((a) => [a.id, a]));
const { titles } = await airportCodes();

export interface Row { from: string; /** Links per cell, nearest to the figures first. */ links: string[][]; pax: number; year: number; heading: string; header: string; country: string }

const plain = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/\{\{(?:sort|nts|number|formatnum)[:|]([^{}]*)\}\}/gi, (_, x: string) => x.split('|').at(-1)!).replace(/'''?/g, '').replace(/&nbsp;|\{\{nbsp\}\}/g, ' ');
const number = (s: string): number | null => {
  const m = plain(s).replace(/\{\{[^{}]*\}\}/g, '').match(/\d{1,3}(?:[,. \u00a0']\d{3})+|\d{4,}/);
  return m ? Number(m[0].replace(/\D/g, '')) : null;
};
const yearsIn = (s: string) => [...s.replace(/\{\{[\s\S]*$/, '').matchAll(/\b(20[012]\d)\b/g)].map((m) => Number(m[1]));

const rows: Row[] = [];
for (const [from, article] of Object.entries(saved.airports)) {
  for (const { heading, table } of article.tables) {
    if (/dest-list/i.test(table)) continue;
    const t = readTable(table);
    const heads = t.rows.filter((r, i) => r.header || i === 0).slice(0, 3);
    const width = Math.max(...t.rows.map((r) => r.cells.length), 0);
    const head = Array.from({ length: width }, (_, i) => heads.filter((h) => h.header || h === heads[0]).map((h) => plain(h.cells[i] ?? '')).join(' '));
    // The newest column of counted passengers.
    let best = -1;
    let bestYear = 0;
    const captionYears = yearsIn(plain(`${heading} ${t.caption}`));
    for (const [i, h] of head.entries()) {
      const own = yearsIn(h);
      const about = /passenger|pax|travell?ers/i.test(h) || (own.length === 1 && /passenger/i.test(heading + t.caption + head.join(' ')));
      if (!about || /change|%|share|per week|seats|rank|frequency|flights/i.test(h.replace(/passengers?/gi, ''))) continue;
      const year = own.length ? Math.max(...own) : captionYears.length ? Math.max(...captionYears) : 0;
      // Next to an "Airport" column the figures are the airport's, further left the whole city's (Taipei).
      const byAirport = i > 0 && /^\s*airport\s*$/i.test(head[i - 1]!);
      if (best < 0 || year > bestYear || (year === bestYear && byAirport)) [best, bestYear] = [i, year];
    }
    if (best < 0 || /airlines? (by|at)|cargo|freight/i.test(heading.split('§').at(-1)!)) continue;
    for (const r of t.rows) {
      if (r.header) continue;
      const pax = number(r.cells[best] ?? '');
      if (!pax || pax < 3000) continue;
      // The destination: the linked cell nearest to the figures (city names and airline lists don't lead to an airport).
      const cells = [...r.cells.slice(0, best + 1).reverse(), ...r.cells.slice(best + 1, best + 3)];
      const links = cells.map((c) => linkTargets(c.replace(/\{\{flagicon[^}]*\}\}/gi, ''))).filter((l) => l.length);
      if (!links.length) continue;
      rows.push({ from, links, pax, year: bestYear, heading: plain(heading).slice(0, 220), header: head[best]!, country: airports.get(from)?.country ?? '' });
    }
  }
}
const unknown = [...new Set(rows.flatMap((r) => r.links.flat()).filter((l) => !titles[l]))];
const resolved = await resolveTitles(unknown);
const idOf = (l: string) => titles[l] ?? titles[resolved.get(l) ?? l];
const read = rows.flatMap((r) => {
  for (const cell of r.links) {
    const ids = [...new Set(cell.map(idOf).filter((x): x is string => !!x && airports.has(x) && x !== r.from))];
    if (ids.length === 1) return [{ ...r, to: ids[0]! }];
    if (ids.length) return []; // two airports counted together
  }
  return [];
});
await writeFile(join(RAW, 'busiest-read.json'), JSON.stringify({ read, lost: [] }));

// ─── Cleaning ────────────────────────────────────────────────────────────────
/** Countries whose tables count one direction only (compared on 2026-12-27 with the other end's table and Eurostat). */
const ONE_WAY = new Set(['MX', 'ID']);
/** Counted by the authorities themselves and missing in the articles (passengers a year, both ways). */
const OFFICIAL: [string, string, number, number, string][] = [
  ['RKPC', 'RKSS', 13_200_000, 2024, 'IATA press release 4 Aug 2025 (World Air Transport Statistics 2024)'],
  ['VVNB', 'VVTS', 9_000_000, 2023, 'Civil Aviation Authority of Vietnam: over 9 million'],
  ['HECA', 'OEJN', 4_400_000, 2024, 'GACA Air Traffic Report 2024'],
  ['OERK', 'OMDB', 3_200_000, 2024, 'GACA Air Traffic Report 2024'],
  ['HECA', 'OERK', 2_700_000, 2024, 'GACA Air Traffic Report 2024'],
];
/** A year's travel compared with 2024 (demand of both countries; the game's own history). */
const history = JSON.parse(await readFile(join(ROOT, 'src/data/generated/economy-history.json'), 'utf8')) as { years: [number, number]; demandIndex: Record<string, number[]> };
const growth = (a: string, b: string, year: number) => {
  const one = (c: string) => {
    const x = history.demandIndex[c];
    return x ? x.at(-1)! / x[Math.min(year, history.years[1]) - history.years[0]]! : 1;
  };
  return Math.sqrt(one(a) * one(b));
};
const pairs = new Map<string, { a: string; b: string; seen: { pax: number; year: number }[] }>();
const add = (from: string, to: string, pax: number, year: number) => {
  const [a, b] = from < to ? [from, to] : [to, from];
  const key = `${a}|${b}`;
  (pairs.get(key) ?? pairs.set(key, { a, b, seen: [] }).get(key)!).seen.push({ pax, year });
};
for (const r of read) {
  const year = r.year || 2024;
  // The pandemic years say nothing; before 2015 too much has changed.
  if (year === 2020 || year === 2021 || year < 2015) continue;
  add(r.from, r.to, r.pax * (ONE_WAY.has(r.country) ? 2 : 1), Math.min(year, 2025));
}
for (const [a, b, pax, year] of OFFICIAL) add(a, b, pax, year + 1000);
const eurostat = new Set((JSON.parse(await readFile(join(ROOT, 'src/data/generated/routes-eurostat.json'), 'utf8')) as { routes: { from: string; to: string }[] }).routes.map((r) => (r.from < r.to ? `${r.from}|${r.to}` : `${r.to}|${r.from}`)));
const US = new Set(['US', 'PR', 'VI']);
const routes: [string, string, number, number][] = [];
for (const [key, { a, b, seen }] of pairs) {
  const A = airports.get(a)!.country;
  const B = airports.get(b)!.country;
  // Already measured: Eurostat and the US ticket sample.
  if (eurostat.has(key) || (US.has(A) && US.has(B))) continue;
  const newest = Math.max(...seen.map((s) => s.year));
  const same = seen.filter((s) => s.year === newest).map((s) => s.pax).sort((x, y) => x - y);
  const year = newest > 3000 ? newest - 1000 : newest;
  const pax = same[Math.floor(same.length / 2)]! * (year < 2023 ? growth(A, B, year) : 1);
  if (pax < 20_000) continue;
  routes.push([a, b, Math.round(pax / 104), year]);
}
routes.sort((x, y) => (x[0] + x[1] < y[0] + y[1] ? -1 : 1));
await writeFile(
  join(ROOT, 'src/data/generated/routes-busiest.json'),
  `${JSON.stringify({ source: 'English Wikipedia, "busiest routes" tables of the airport articles (CC BY-SA 4.0); five routes from IATA, CAAV and GACA', downloaded: saved.downloaded, routes })}\n`,
);
console.log(`rows ${rows.length}, read ${read.length}, airport pairs ${pairs.size}, new for the game ${routes.length}`);
