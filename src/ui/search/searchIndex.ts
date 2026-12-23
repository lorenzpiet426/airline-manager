// The quick search (2026-12-23): everything the player can jump to as one list of entries, and how well each fits what was
// typed. Pure functions, no screen code.
import type { IconName } from '../components/Icon';

export type SearchKind = 'screen' | 'route' | 'plane' | 'airport' | 'airline' | 'type' | 'term';

export interface SearchEntry {
  kind: SearchKind;
  /** Unique, e.g. "route:R12". */
  key: string;
  title: string;
  sub?: string;
  href: string;
  icon: IconName;
  /** Codes that find it when typed as such: VIE, LOWW, OE-LBA, OS 235. */
  codes?: string[];
  /** Other names as good as the title, separated by commas. */
  names?: string;
  /** Further words it is found by, worth less than its name. */
  words?: string;
  /** Tie-breaker 0 … 9 (a big airport before a small one). */
  weight?: number;
  /** Own routes and aircraft: the group's airline to switch to. */
  airlineId?: string;
}

/** Lower case, no accents, ß = ss. */
export const plain = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ß/g, 'ss');
const wordsOf = (s: string): string[] => plain(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** Letters and digits only: "OE-LBA" and "oe lba" are the same code. */
const compact = (s: string): string => wordsOf(s).join('');

interface Prepared {
  entry: SearchEntry;
  codes: string[];
  names: string[][];
  words: string[];
}

export const prepare = (entries: readonly SearchEntry[]): Prepared[] =>
  entries.map((entry) => ({
    entry,
    codes: (entry.codes ?? []).map(compact),
    names: [entry.title, ...(entry.names ?? '').split(',')].map(wordsOf).filter((w) => w.length > 0),
    words: wordsOf(`${entry.title} ${entry.names ?? ''} ${entry.words ?? ''} ${(entry.codes ?? []).join(' ')} ${entry.sub ?? ''}`),
  }));

/** Your own things first, then places in the game, then the world's lists. */
const KIND_WEIGHT: Record<SearchKind, number> = { route: 14, plane: 12, screen: 13, airport: 6, airline: 4, type: 5, term: 0 };

/** 0 = no match. */
function score(p: Prepared, typed: string[], joined: string): number {
  let s = 0;
  if (p.codes.includes(joined)) s = 100;
  else if (p.names.some((n) => n.join('') === joined)) s = 95;
  else if (joined.length >= 3 && p.codes.some((c) => c.startsWith(joined))) s = 80;
  else if (p.names.some((n) => n.join('').startsWith(joined))) s = 75;
  else if (p.names.some((n) => typed.every((q) => n.some((w) => w.startsWith(q))))) s = 60;
  else if (typed.every((q) => p.words.some((w) => w.startsWith(q)))) s = 40;
  else if (joined.length >= 3 && typed.every((q) => p.words.some((w) => w.includes(q)))) s = 15;
  // An explanation comes after any place that deals with the word ("hedging" → Finance, then the term).
  if (p.entry.kind === 'term') s /= 2;
  return s && s + KIND_WEIGHT[p.entry.kind] + (p.entry.weight ?? 0) / 10;
}

export interface SearchResult {
  hits: SearchEntry[];
  /** How many more fit than are shown. */
  more: number;
}

const PER_KIND = 6;
const TOTAL = 20;

/** The best matches, at most a few of each kind so one kind never fills the list. */
export function search(index: readonly Prepared[], query: string): SearchResult {
  const typed = wordsOf(query);
  if (!typed.length) return { hits: [], more: 0 };
  const joined = typed.join('');
  const found = index
    .map((p) => ({ entry: p.entry, s: score(p, typed, joined) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.entry.title.localeCompare(b.entry.title));
  const count: Partial<Record<SearchKind, number>> = {};
  const hits: SearchEntry[] = [];
  for (const { entry } of found) {
    if (hits.length >= TOTAL) break;
    const n = count[entry.kind] ?? 0;
    if (n >= PER_KIND) continue;
    count[entry.kind] = n + 1;
    hits.push(entry);
  }
  return { hits, more: found.length - hits.length };
}
