// Turns the OpenStreetMap downloads (download-airport-layouts.ts) into one small drawing per airport in metres
// (src/data/generated/layouts/<ICAO>.json) and the number of gates and stands of each (layout-counts.json).
//   node tools/build-airport-layouts.ts
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { LAYOUT_AIRPORTS } from '../src/data/layoutAirports.ts';
import type { AirportLayout, LayoutStand } from '../src/data/layoutTypes.ts';
import { mostStands, NARROW, standBox, WIDE } from '../src/data/stands.ts';

type P = [number, number];
interface Geo { lat: number; lon: number }
interface El {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  tags?: Record<string, string>;
  geometry?: Geo[];
  members?: { type: string; role: string; geometry?: Geo[] }[];
  bounds?: { minlat: number; minlon: number; maxlat: number; maxlon: number };
}

const OUT = 'src/data/generated/layouts';
mkdirSync(OUT, { recursive: true });

const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function toSegment(p: P, a: P, b: P): number {
  const l = dist(a, b) ** 2;
  const k = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l)) : 0;
  return dist(p, [a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1])]);
}
/** Douglas–Peucker: leaves out points that change a line by less than `tol` metres. */
function simplify(line: P[], tol: number): P[] {
  if (line.length < 3) return line;
  let worst = 0;
  let at = 0;
  for (let i = 1; i < line.length - 1; i++) {
    const d = toSegment(line[i]!, line[0]!, line[line.length - 1]!);
    if (d > worst) [worst, at] = [d, i];
  }
  if (worst <= tol) return [line[0]!, line[line.length - 1]!];
  return [...simplify(line.slice(0, at + 1), tol).slice(0, -1), ...simplify(line.slice(at), tol)];
}
const round = (l: P[]): number[] => l.flatMap(([x, y]) => [Math.round(x), Math.round(y)]);
const inside = (p: P, ring: P[]) => {
  let on = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = [ring[i]!, ring[j]!];
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) on = !on;
  }
  return on;
};
const toRing = (p: P, ring: P[]) => (inside(p, ring) ? 0 : ring.reduce((d, a, i) => Math.min(d, toSegment(p, a, ring[(i + 1) % ring.length]!)), Infinity));
const area = (ring: P[]) => Math.abs(ring.reduce((s, a, i) => s + a[0] * ring[(i + 1) % ring.length]![1] - ring[(i + 1) % ring.length]![0] * a[1], 0)) / 2;

/** The outer rings of an area: a closed way, or a relation's outer ways put together. */
function rings(e: El, xy: (g: Geo) => P): P[][] {
  if (e.type === 'way') return e.geometry && e.geometry.length > 3 ? [e.geometry.map(xy)] : [];
  const parts = (e.members ?? []).filter((m) => m.type === 'way' && m.role !== 'inner' && m.geometry?.length).map((m) => m.geometry!.map(xy));
  const out: P[][] = [];
  while (parts.length) {
    const ring = parts.shift()!;
    for (let found = true; found && dist(ring[0]!, ring[ring.length - 1]!) > 0.5; ) {
      found = false;
      for (const [i, p] of parts.entries()) {
        const end = ring[ring.length - 1]!;
        if (dist(p[0]!, end) < 0.5) ring.push(...p.slice(1));
        else if (dist(p[p.length - 1]!, end) < 0.5) ring.push(...[...p].reverse().slice(1));
        else continue;
        parts.splice(i, 1);
        found = true;
        break;
      }
    }
    if (ring.length > 3) out.push(ring);
  }
  return out;
}

const box = (p: P, h: number, w: number, d: number): P[] => standBox(p[0], p[1], h, w, d);
/** Does a building reach into the rectangle? (Points every 4 m.) */
const hits = (b: P[], list: P[][]) => {
  const near = list.filter((r) => r.some((p) => dist(p, b[0]!) < 400));
  if (!near.length) return false;
  const [o, u, , v] = b as [P, P, P, P];
  const [n, m] = [Math.ceil(dist(o, u) / 4), Math.ceil(dist(o, v) / 4)];
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= m; j++) {
      const p: P = [o[0] + ((u[0] - o[0]) * i) / n + ((v[0] - o[0]) * j) / m, o[1] + ((u[1] - o[1]) * i) / n + ((v[1] - o[1]) * j) / m];
      if (near.some((r) => inside(p, r))) return true;
    }
  return false;
};

/** A nose this close to a terminal stands at the building. */
const CONTACT_M = 48;

const counts: Record<string, { contact: number; remote: number }> = {};
for (const id of LAYOUT_AIRPORTS) {
  const file = `tools/raw/osm/${id}.json`;
  if (!existsSync(file)) throw new Error(`${file} missing: run download-airport-layouts.ts`);
  const all = (JSON.parse(readFileSync(file, 'utf8')) as { elements: El[] }).elements;
  const field = all.find((e) => e.tags?.aeroway === 'aerodrome')!;
  const b = field.bounds!;
  const mid = { lat: (b.minlat + b.maxlat) / 2, lon: (b.minlon + b.maxlon) / 2 };
  const east = 111_320 * Math.cos((mid.lat * Math.PI) / 180);
  const xy = (g: Geo): P => [(g.lon - mid.lon) * east, (mid.lat - g.lat) * 110_950];
  const kind = (e: El) => e.tags?.aeroway;
  const lines = (k: string, tol: number) => all.filter((e) => e.type === 'way' && kind(e) === k).map((e) => simplify(e.geometry!.map(xy), tol));

  // Every building with a gate in or at it is a terminal, whatever it is marked as.
  const gatePoints = all.filter((e) => e.type === 'node' && kind(e) === 'gate').map((e) => xy(e as Geo));
  const hasGate = (e: El) => !!e.tags?.building && e.tags.building !== 'hangar' && rings(e, xy).some((r) => gatePoints.some((g) => toRing(g, r) < 4));
  const isTerminal = (e: El) => e.type !== 'node' && e.tags?.building !== 'construction' && !e.tags?.['disused:aeroway'] && (kind(e) === 'terminal' || ['terminal', 'airport_terminal'].includes(e.tags?.building ?? '') || (e.tags?.building === 'transportation' && !kind(e)) || hasGate(e));
  let terminals = all.filter(isTerminal).flatMap((e) => rings(e, xy).map((ring) => ({ name: e.tags?.name ?? '', ring, area: area(ring), marked: kind(e) === 'terminal' }))).filter((t) => t.area > 400);
  // The same building twice (a relation around its parts): keep the parts only when the whole isn't there.
  terminals = terminals.sort((x, y) => y.area - x.area).filter((t, i) => !terminals.slice(0, i).some((u) => t.ring.every((p) => toRing(p, u.ring) < 1)));
  const hangars = all.filter((e) => e.type !== 'node' && (kind(e) === 'hangar' || e.tags?.building === 'hangar')).flatMap((e) => rings(e, xy)).filter((r) => area(r) > 500);
  const buildings = [...terminals.map((t) => t.ring), ...hangars];
  const taxi = [...lines('taxiway', 0.1), ...lines('taxilane', 0.1)];
  const gates = all.filter((e) => e.type === 'node' && kind(e) === 'gate' && e.tags?.ref).map((e) => ({ ref: e.tags!.ref!, p: xy(e as Geo) }));
  // (The catering hall and the business jets' terminal also stand next to aircraft: not meant.)
  const forAirlines = terminals.filter((t) => !/general aviation|business|\bvip\b|\bgat\b|cargo|freight|\bfret\b|carga|fedex|\bups\b|^fdx|teca|primeair|janet|hydro|presidential|emiri|الملكي|ビジネス|貴賓|american eagle/i.test(t.name) && (t.marked || gatePoints.some((g) => toRing(g, t.ring) < 4)));
  const near = (p: P) => forAirlines.reduce((d, t) => Math.min(d, toRing(p, t.ring)), Infinity);

  const buildingOf = (p: P) => forAirlines.reduce<{ d: number; i: number }>((b, t) => { const d = toRing(p, t.ring); return d < b.d ? { d, i: terminals.indexOf(t) } : b; }, { d: Infinity, i: -1 }).i;

  interface Draft { ref: string; p: P; h: number; near: number }
  // Many stands have their nose-wheel mark (a point) besides the lead-in line, which may come in several pieces.
  const marks = new Map(all.filter((e) => e.type === 'node' && kind(e) === 'parking_position' && e.tags?.ref).map((e) => [e.tags!.ref!, xy(e as Geo)]));
  const onTaxi = (p: P) => taxi.some((t) => t.some((_, i) => i > 0 && toSegment(p, t[i - 1]!, t[i]!) < 4));
  const byRef = new Map<string, Draft & { rank: number }>();
  let nameless = 0;
  for (const e of all) {
    if (e.type !== 'way' || kind(e) !== 'parking_position') continue;
    // (Without a number: "?1" and so on; the game then shows none, or the gate's.)
    const ref = e.tags?.ref ?? `?${++nameless}`;
    if (ref.includes(';') || e.tags!.de_icing === 'yes' || e.tags!['disused:aeroway']) continue;
    let line = e.geometry!.map(xy);
    const [start, end] = [line[0]!, line[line.length - 1]!];
    const mark = marks.get(ref);
    // The entry hangs on a taxiway; else the nose is the end nearer to the mark or the building.
    const [first, last] = [onTaxi(start), onTaxi(end)];
    if (mark ? dist(start, mark) < dist(end, mark) : last !== first ? last : near(start) < near(end) - 3) line = [...line].reverse();
    const nose = line[line.length - 1]!;
    let back = line[0]!;
    for (let i = line.length - 2; i >= 0; i--)
      if (dist(line[i]!, nose) > 12) {
        back = line[i]!;
        break;
      }
    const rank = mark ? dist(nose, mark) : near(nose);
    const h = Math.atan2(nose[1] - back[1], nose[0] - back[0]);
    // The nose is about 5 m ahead of its wheel.
    const p: P = mark && dist(nose, mark) < 25 ? [mark[0] + Math.cos(h) * 5, mark[1] + Math.sin(h) * 5] : nose;
    const had = byRef.get(ref);
    if (!had || rank < had.rank) byRef.set(ref, { ref, p, h, near: near(p), rank });
  }
  // Only a mark, no line (Berlin): the aircraft points straight at the building's nearest long wall.
  for (const [ref, mark] of marks) {
    if (byRef.has(ref) || ref.includes(';')) continue;
    let best: { d: number; p: P } | undefined;
    for (const t of forAirlines)
      t.ring.forEach((a, i) => {
        const b = t.ring[(i + 1) % t.ring.length]!;
        const l = dist(a, b) ** 2;
        if (l < 900) return;
        const k = l ? Math.max(0, Math.min(1, ((mark[0] - a[0]) * (b[0] - a[0]) + (mark[1] - a[1]) * (b[1] - a[1])) / l)) : 0;
        const p: P = [a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1])];
        if (!best || dist(p, mark) < best.d) best = { d: dist(p, mark), p };
      });
    if (!best || best.d > 75 || best.d < 2) continue;
    const h = Math.atan2(best.p[1] - mark[1], best.p[0] - mark[0]);
    const p: P = [mark[0] + Math.cos(h) * Math.min(5, best.d - 1), mark[1] + Math.sin(h) * Math.min(5, best.d - 1)];
    byRef.set(ref, { ref, p, h, near: near(p), rank: 0 });
  }
  /** Is a building where the aircraft would be? Its front is narrow: bridges and corners may reach past the nose. */
  const blocked = (d: Draft, size: { w: number; d: number }) => {
    const wing = size.w * 0.4;
    const at: P = [d.p[0] - Math.cos(d.h) * wing, d.p[1] - Math.sin(d.h) * wing];
    return hits(box(d.p, d.h, 6, wing), buildings) || hits(box(at, d.h, size.w, size.d - wing), buildings);
  };
  const fits = [...byRef.values()]
    .map((d) => ({ ...d, narrow: !blocked(d, NARROW), wide: !blocked(d, WIDE) }))
    .filter((d) => d.narrow);
  // (At the building: close to it, or a gate of the same name not far away.)
  const atBuilding = (d: Draft) => d.near < CONTACT_M || (d.near < 90 && gates.some((g) => g.ref === d.ref && dist(g.p, d.p) < 150));
  // (A nameless line right behind another stand is a piece of that one's lead-in line.)
  const behind = (d: Draft) => d.ref.startsWith('?') && fits.some((o) => {
    if (o === d || Math.cos(o.h - d.h) < 0.94) return false;
    const [x, y] = [o.p[0] - d.p[0], o.p[1] - d.p[1]];
    return x * Math.cos(d.h) + y * Math.sin(d.h) > 5 && x * Math.cos(d.h) + y * Math.sin(d.h) < 130 && Math.abs(y * Math.cos(d.h) - x * Math.sin(d.h)) < 12;
  });
  const stands: LayoutStand[] = fits
    .filter((d) => !behind(d))
    .filter((d, i) => !fits.slice(0, i).some((o) => dist(o.p, d.p) < 5 && Math.abs(Math.sin(o.h - d.h)) < 0.2))
    .map((c): LayoutStand => {
      const contact = atBuilding(c);
      const gate = contact && !gates.some((g) => g.ref === c.ref) ? gates.map((g) => ({ ...g, d: dist(g.p, c.p) })).filter((g) => g.d < 60).sort((x, y) => x.d - y.d)[0]?.ref : undefined;
      return { ref: c.ref, x: Math.round(c.p[0]), y: Math.round(c.p[1]), h: Math.round((c.h * 180) / Math.PI), ...(c.wide ? { wide: true } : {}), ...(contact ? { contact: true, b: buildingOf(c.p) } : {}), ...(gate ? { gate } : {}) };
    })
    .sort((x, y) => x.ref.localeCompare(y.ref, 'en', { numeric: true }));
  const layout: AirportLayout = {
    id,
    size: [Math.round((b.maxlon - b.minlon) * east), Math.round((b.maxlat - b.minlat) * 110_950)],
    field: rings(field, xy).map((r) => round(simplify(r, 8))),
    runways: all.filter((e) => e.type === 'way' && kind(e) === 'runway').map((e) => ({ ref: e.tags?.ref ?? '', w: Math.round(Number.parseFloat(e.tags?.width ?? '') || 45), line: round(simplify(e.geometry!.map(xy), 1)) })),
    taxi: taxi.map((l) => round(simplify(l, 1.5))),
    aprons: all.filter((e) => e.type !== 'node' && kind(e) === 'apron').flatMap((e) => rings(e, xy)).map((r) => round(simplify(r, 2))),
    terminals: terminals.map((t) => ({ name: t.name, ring: round(simplify(t.ring, 1)) })),
    hangars: hangars.sort((x, y) => area(y) - area(x)).map((r) => round(simplify(r, 1))),
    bridges: lines('jet_bridge', 0.5).map(round),
    stands,
  };
  const text = JSON.stringify(layout);
  writeFileSync(`${OUT}/${id}.json`, `${text}\n`);
  const [contact, remote] = [mostStands(stands.filter((s) => s.contact)), mostStands(stands.filter((s) => !s.contact))];
  counts[id] = { contact: contact.length, remote: remote.length };
  console.log(id, Math.round(text.length / 1024), 'KB', counts[id], 'of', byRef.size, 'wide-body gates', mostStands(stands.filter((s) => s.contact && s.wide), true).length);
}
writeFileSync('src/data/generated/layout-counts.json', `${JSON.stringify(counts, null, 1)}\n`);
