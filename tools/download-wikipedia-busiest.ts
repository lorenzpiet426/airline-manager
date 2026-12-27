// Downloads the "busiest routes" tables of the airport articles on English Wikipedia (CC BY-SA 4.0) for the game's large
// and medium airports: 50 articles per request, one request at a time. Only the tables are kept. The numbers in them are
// mostly passengers counted by the airports or their governments (UK CAA, BTS, Statistics Canada, BITRE, Aerocivil, …).
// Output: tools/raw/wikipedia-busiest.json (not in git). Run: node tools/download-wikipedia-busiest.ts
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { airportCodes } from './airport-codes.ts';
import { USER_AGENT } from './wikipedia.ts';

const RAW = join(import.meta.dirname, 'raw');
const ROOT = join(import.meta.dirname, '..');
const TOPIC = /busiest|top\s+\w+|routes|destinations|city pairs|sectors/i;

const titles = (await airportCodes()).titles;
const airports = JSON.parse(await readFile(join(ROOT, 'src/data/generated/airports.json'), 'utf8')) as { id: string; size: string }[];
const titleOf = new Map<string, string>();
for (const [title, icao] of Object.entries(titles)) if (!titleOf.has(icao)) titleOf.set(icao, title);
// Large airports, and medium ones with at least eight airline routes (the others have no such tables worth reading).
const networks = JSON.parse(await readFile(join(ROOT, 'src/data/generated/networks.json'), 'utf8')) as { airlines: { routes: { a: string; b: string }[] }[] };
const served = new Map<string, number>();
for (const x of networks.airlines) for (const r of x.routes) for (const id of [r.a, r.b]) served.set(id, (served.get(id) ?? 0) + 1);
const FILE = join(RAW, 'wikipedia-busiest.json');
type Saved = Record<string, { title: string; revid: number; tables: { heading: string; table: string }[] }>;
// Goes on where an interrupted run stopped (articles without tables are kept as empty, so they aren't asked for again).
const out: Saved = await readFile(FILE, 'utf8').then((t) => (JSON.parse(t) as { airports: Saved }).airports, () => ({}));
const wanted = airports.filter((a) => (a.size === 'large' || (served.get(a.id) ?? 0) >= 8) && titleOf.has(a.id) && !out[a.id]).map((a) => a.id);
console.log(`To read: ${wanted.length}`);

/** One request; when Wikipedia asks to slow down (429, 503) waits as long as it says and tries again. */
async function ask(params: URLSearchParams): Promise<Record<string, never>> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(`https://en.wikipedia.org/w/api.php?${params}`, { headers: { 'User-Agent': USER_AGENT } });
    if (res.ok) return (await res.json()).query ?? {};
    if (res.status !== 429 && res.status !== 503) throw new Error(`Wikipedia: HTTP ${res.status}`);
    const wait = Math.max(Number(res.headers.get('retry-after')) || 0, 20 * (attempt + 1));
    console.log(`asked to wait ${wait} s`);
    await new Promise((r) => setTimeout(r, wait * 1000));
  }
  throw new Error('Wikipedia keeps asking to wait: run again later (it goes on where it stopped)');
}

/** Every {| … |} table with the two headings above it and the text just before it. */
function tables(wikitext: string): { heading: string; table: string }[] {
  const out: { heading: string; table: string }[] = [];
  let pos = 0;
  for (;;) {
    const start = wikitext.indexOf('{|', pos);
    if (start < 0) return out;
    let depth = 0;
    let end = start;
    for (const m of wikitext.slice(start).matchAll(/(?:^|\n)[ :*]*(\{\||\|\}(?!\}))/g)) {
      depth += m[1] === '{|' ? 1 : -1;
      if (depth <= 0) {
        end = start + m.index + m[0].length;
        break;
      }
    }
    if (end <= start) return out;
    const table = wikitext.slice(start, end);
    const before = wikitext.slice(0, start);
    const headings = [...before.matchAll(/\n(={2,5})([^=\n]+)\1/g)].slice(-2).map((m) => m[2]!.trim());
    const lead = before.slice(-300).split('\n').filter(Boolean).at(-1) ?? '';
    const caption = table.match(/\n\|\+([^\n]*)/)?.[1] ?? '';
    const heading = [...headings, lead.startsWith('=') ? '' : lead, caption].join(' § ');
    if (TOPIC.test(heading) || TOPIC.test(table.slice(0, 400))) out.push({ heading, table });
    pos = end;
  }
}

for (let i = 0; i < wanted.length; i += 50) {
  const byTitle = new Map(wanted.slice(i, i + 50).map((id) => [titleOf.get(id)!, id]));
  const params = new URLSearchParams({ action: 'query', prop: 'revisions', rvprop: 'content|ids', rvslots: 'main', titles: [...byTitle.keys()].join('|'), redirects: '1', format: 'json', formatversion: '2' });
  const q = (await ask(params)) as { normalized?: { from: string; to: string }[]; redirects?: { from: string; to: string }[]; pages?: { title: string; revisions?: { revid: number; slots: { main: { content: string } } }[] }[] };
  const back = new Map<string, string>();
  for (const n of [...(q.normalized ?? []), ...(q.redirects ?? [])]) back.set(n.to, back.get(n.from) ?? n.from);
  for (const page of q.pages ?? []) {
    const icao = byTitle.get(page.title) ?? byTitle.get(back.get(page.title) ?? '');
    const rev = page.revisions?.[0];
    if (!icao || !rev) continue;
    out[icao] = { title: page.title, revid: rev.revid, tables: tables(rev.slots.main.content) };
  }
  await writeFile(FILE, JSON.stringify({ downloaded: new Date().toISOString(), airports: out }));
  console.log(`${Math.min(i + 50, wanted.length)} / ${wanted.length}`);
  await new Promise((r) => setTimeout(r, 3000));
}
console.log(`Airports with tables: ${Object.values(out).filter((a) => a.tables.length).length}, tables: ${Object.values(out).reduce((n, a) => n + a.tables.length, 0)}`);
