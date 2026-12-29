// Changes made on the aircraft timeline (2026-12-23), kept apart from the game until they are saved. Pure functions:
// moving a round trip (all its days or one day only), the complete new timetable of the routes touched, and the round
// trips that collide on one aircraft.
import { getAircraftType } from '../../data/aircraft';
import { minTurn } from '../../engine/businessModel';
import { busyIntervals, clashesItself, type FlightSpec } from '../../engine/schedule';
import { periodsOverlap } from '../../engine/seasons';
import type { GameState } from '../../engine/state';
import type { EngineWorld } from '../../engine/world';

const WEEK = 7 * 1440;

/** A round trip on the timeline: one of the game's, or a day split off from one. */
export interface DraftPair extends FlightSpec {
  key: string;
  routeId: string;
  /** Shown while a day split off has no number of its own yet: the flight it came from. */
  flightNumber: number;
}
/** Changed and new round trips by key. */
export type Draft = Record<string, DraftPair>;
export type PairChange = Partial<Pick<FlightSpec, 'dep' | 'groundMin' | 'aircraftId' | 'days'>>;

/** The airline's round trips with the draft's changes. */
export function pairsWith(game: GameState, airlineId: string, draft: Draft): DraftPair[] {
  const own: DraftPair[] = [];
  for (const p of Object.values(game.flights)) {
    if (p.airlineId !== airlineId || !game.routes[p.routeId]) continue;
    own.push(draft[p.id] ?? { key: p.id, id: p.id, routeId: p.routeId, aircraftId: p.aircraftId, dep: p.dep, days: p.days, groundMin: p.groundMin, flightNumber: p.flightNumber, ...(p.fares ? { fares: p.fares } : {}) });
  }
  // Days split off (without an id), as long as their route still exists.
  for (const d of Object.values(draft)) if (!d.id && game.routes[d.routeId]) own.push(d);
  return own;
}

const isSame = (game: GameState, d: DraftPair) => {
  const p = d.id ? game.flights[d.id] : undefined;
  return !!p && p.dep === d.dep && p.days === d.days && p.groundMin === d.groundMin && p.aircraftId === d.aircraftId;
};

/** Changes a round trip on all its days, or on one weekday only (that day becomes a flight of its own). Returns the new
 * draft and the key of the round trip that was changed. */
export function changePair(game: GameState, draft: Draft, pair: DraftPair, change: PairChange, onlyDay: number | null): { draft: Draft; key: string } {
  const bit = onlyDay === null ? 0 : 1 << onlyDay;
  const next = { ...draft };
  if (bit && pair.days !== bit && pair.days & bit) {
    const base = `${pair.key}#${onlyDay}`;
    let key = base;
    for (let n = 2; next[key]; n++) key = `${base}.${n}`;
    const { id: _id, ...rest } = pair;
    void _id;
    next[pair.key] = { ...pair, days: pair.days & ~bit };
    next[key] = { ...rest, key, ...change, days: bit };
    return { draft: next, key };
  }
  const changed = { ...pair, ...change };
  if (isSame(game, changed)) delete next[pair.key];
  else next[pair.key] = changed;
  return { draft: next, key: pair.key };
}

/** The complete new flights of every route the draft touches. */
export function packageOf(game: GameState, airlineId: string, draft: Draft): Map<string, DraftPair[]> {
  const touched = new Set(Object.values(draft).map((d) => d.routeId));
  const out = new Map<string, DraftPair[]>();
  for (const p of pairsWith(game, airlineId, draft)) if (touched.has(p.routeId)) out.set(p.routeId, [...(out.get(p.routeId) ?? []), p]);
  return out;
}

/** The flights of a package as the engine wants them. */
export const toSpecs = (pairs: DraftPair[]): FlightSpec[] =>
  pairs.map(({ id, aircraftId, dep, days, groundMin, fares }) => ({ ...(id ? { id } : {}), aircraftId, dep, days, groundMin, ...(fares ? { fares } : {}) }));

/** Keys of the round trips that overlap another one of the same aircraft (turnaround at the base included). */
export function collisions(game: GameState, world: EngineWorld, pairs: readonly DraftPair[]): Set<string> {
  const byAircraft = new Map<string, DraftPair[]>();
  for (const p of pairs) (byAircraft.get(p.aircraftId) ?? byAircraft.set(p.aircraftId, []).get(p.aircraftId)!).push(p);
  const out = new Set<string>();
  for (const [aircraftId, list] of byAircraft) {
    const a = game.aircraft[aircraftId];
    if (!a || list.length === 0) continue;
    const turn = minTurn(game, a.airlineId, getAircraftType(a.typeId).category);
    const busy = list.map((p) => busyIntervals(world, a.typeId, game.routes[p.routeId]!, p, turn));
    const hit = (x: readonly [number, number], y: readonly [number, number]) => [-WEEK, 0, WEEK].some((s) => x[0] < y[1] + s && y[0] + s < x[1]);
    for (let i = 0; i < list.length; i++) {
      if (clashesItself(busy[i]!)) out.add(list[i]!.key);
      for (let j = i + 1; j < list.length; j++) {
        if (!periodsOverlap(game.routes[list[i]!.routeId]?.season, game.routes[list[j]!.routeId]?.season)) continue;
        if (busy[i]!.some((x) => busy[j]!.some((y) => hit(x, y)))) out.add(list[i]!.key).add(list[j]!.key);
      }
    }
  }
  return out;
}

/** Spare minutes between a round trip (with its turnarounds) and the aircraft's trips next to it; null = none within
 * half a day. A few are needed so that a small delay doesn't make the next flight late. */
export function spareMinutes(game: GameState, world: EngineWorld, pairs: readonly DraftPair[], pair: DraftPair): number | null {
  const typeId = game.aircraft[pair.aircraftId]?.typeId;
  if (!typeId) return null;
  const route = game.routes[pair.routeId]!;
  const turn = minTurn(game, route.airlineId, getAircraftType(typeId).category);
  const own = busyIntervals(world, typeId, route, pair, turn);
  let least = Infinity;
  for (const p of pairs) {
    const other = game.routes[p.routeId]!;
    if (p.aircraftId !== pair.aircraftId || p.key === pair.key || !periodsOverlap(route.season, other.season)) continue;
    for (const [a, b] of busyIntervals(world, typeId, other, p, turn)) {
      for (const [x, y] of own) for (const s of [-WEEK, 0, WEEK]) {
        if (a + s >= y) least = Math.min(least, a + s - y);
        if (b + s <= x) least = Math.min(least, x - b - s);
      }
    }
  }
  return least < 720 ? least : null;
}
