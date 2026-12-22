// The game's airport ids come from OurAirports' `ident`, which keeps an airport's first code. Some airports have a new
// ICAO code since (Lima SPIM → SPJC, Lusaka, Harare, Tashkent …) and Wikipedia/Wikidata use that one: without this
// lookup their airlines and routes were lost (about 100 airports, found in the 2026-12-22 play-test).
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const RAW = join(import.meta.dirname, 'raw');
const OUT = join(import.meta.dirname, '..', 'src/data/generated');

/** One line of a CSV file into its fields (quotes, doubled quotes). */
function fields(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out;
}

/** New codes OurAirports doesn't list yet. */
const BY_HAND: Record<string, string> = { VIBN: 'VEBN' }; // Varanasi

export interface AirportCodes {
  /** The game's id of an ICAO code (old or new); unknown codes come back unchanged. */
  idOf(icao: string): string;
  /** Wikipedia article title → the game's id (or the ICAO code of an airport outside the game). */
  titles: Record<string, string>;
}

export async function airportCodes(): Promise<AirportCodes> {
  const game = new Set((JSON.parse(await readFile(join(OUT, 'airports.json'), 'utf8')) as { id: string }[]).map((a) => a.id));
  const raw = JSON.parse(await readFile(join(RAW, 'wikidata-airport-titles.json'), 'utf8')) as Record<string, string>;
  const [head, ...lines] = (await readFile(join(RAW, 'airports.csv'), 'utf8')).split(/\r?\n/).filter(Boolean);
  const col = fields(head!);
  const at = (name: string) => col.indexOf(name);
  const [ident, icao, gps, link] = [at('ident'), at('icao_code'), at('gps_code'), at('wikipedia_link')];
  const alias = new Map<string, string>(Object.entries(BY_HAND));
  const links: [string, string][] = [];
  for (const line of lines) {
    const f = fields(line);
    const id = f[ident]!;
    if (!game.has(id)) continue;
    for (const code of [f[icao], f[gps]]) if (code && code !== id && !game.has(code) && !alias.has(code)) alias.set(code, id);
    const m = /en\.wikipedia\.org\/wiki\/([^#?]+)/.exec(f[link] ?? '');
    if (m) links.push([decodeURIComponent(m[1]!).replace(/_/g, ' '), id]);
  }
  const idOf = (code: string) => (game.has(code) ? code : (alias.get(code) ?? code));
  const titles: Record<string, string> = {};
  // Articles under the new code first (Lima's current airport before the closed Limatambo, which had the old code).
  for (const [title, code] of Object.entries(raw)) if (idOf(code) !== code) titles[title] = idOf(code);
  for (const [title, code] of Object.entries(raw)) titles[title] ??= code;
  // Airports without any article under their codes: the article OurAirports links to.
  const known = new Set(Object.values(titles));
  for (const [title, id] of links) if (!known.has(id) && !(title in titles)) titles[title] = id;
  return { idOf, titles };
}
