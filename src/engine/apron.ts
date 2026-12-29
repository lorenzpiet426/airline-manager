// The apron of one of the airline's stations (2026-12-29): which aircraft stands where at every minute of a normal week.
// hub.ts counts the gates (contact gates in order of time, the rest remote); here every visit gets a gate number, and
// aircraft without a gate (towed away, night stops, idle, spare) a parking position. For the drawing only.
import { getAircraftType } from '../data/aircraft';
import { stationOf } from './bases';
import { gatesOf, hubGatesCached, openPiers } from './hub';
import type { Aircraft, GameState } from './state';
import type { EngineWorld } from './world';

export const WEEK_MIN = 7 * 1440;

export type Place = 'contact' | 'remote' | 'parked' | 'hangar';

export interface Stand {
  aircraftId: string;
  /** Minutes of the week, station local; `to` may lie beyond the week's end. */
  from: number;
  to: number;
  place: Place;
  /** Number of the gate, stand or parking position, from 0. */
  no: number;
  /** Flights it serves ("pairId:dir"). */
  keys: string[];
}

export interface Apron {
  stands: Stand[];
  /** Positions by kind; the first `wide` of them are big enough for wide-bodies. */
  contact: { count: number; wide: number };
  /** Own piers that are open: their gates are numbered on after the rented ones. */
  piers: { id: string; first: number; count: number; wide: number }[];
  remote: { count: number; wide: number };
  parked: { count: number; wide: number };
}

const isWide = (a: Aircraft | undefined) => !!a && getAircraftType(a.typeId).category === 'widebody';

/** Is an interval of the week (possibly over its end) on at this minute? */
export const covers = (s: { from: number; to: number }, minute: number): boolean => {
  const at = (((minute - s.from) % WEEK_MIN) + WEEK_MIN) % WEEK_MIN;
  return at < s.to - s.from;
};
const meet = (a: { from: number; to: number }, b: { from: number; to: number }) => covers(a, b.from) || covers(b, a.from);

interface Wanted {
  aircraftId: string;
  from: number;
  to: number;
  keys: string[];
  wide: boolean;
}

/** Most of them at the same time. */
function most(list: readonly Wanted[]): number {
  return list.reduce((n, a) => Math.max(n, list.filter((b) => covers(b, a.from)).length), 0);
}

/**
 * Numbers for a group of positions: wide-bodies on the first ones, the others on the rest (and on a free wide one when
 * those are taken). The week is a ring, so now and then no single gate is free for a whole visit although the count
 * fits: such a visit then shares the gate it overlaps with least.
 */
function assign(list: Wanted[], place: Place, limit?: number): { stands: Stand[]; count: number; wide: number } {
  let wide = most(list.filter((v) => v.wide));
  if (limit !== undefined) wide = Math.min(wide, limit);
  const used: Stand[][] = Array.from({ length: limit ?? wide }, () => []);
  const stands: Stand[] = [];
  const overlap = (at: readonly Stand[], v: Wanted) => at.filter((s) => meet(s, v)).length;
  // Wide-bodies choose first: they fit nowhere else.
  for (const v of [...list].sort((a, b) => Number(b.wide) - Number(a.wide) || a.from - b.from || (a.aircraftId < b.aircraftId ? -1 : 1))) {
    const order = used.map((_, i) => i);
    const tries = v.wide ? order : [...order.slice(wide), ...order.slice(0, wide)];
    let no = tries.find((i) => !overlap(used[i]!, v));
    if (no === undefined && limit === undefined) {
      no = used.length;
      used.push([]);
    }
    if (no === undefined) no = tries.sort((a, b) => overlap(used[a]!, v) - overlap(used[b]!, v))[0] ?? 0;
    const stand: Stand = { aircraftId: v.aircraftId, from: v.from, to: v.to, place, no, keys: v.keys };
    (used[no] ??= []).push(stand);
    stands.push(stand);
  }
  return { stands, count: used.length, wide };
}

const cache = new WeakMap<GameState, Map<string, Apron>>();

export function apronOf(state: GameState, world: EngineWorld, airlineId: string, airportId: string): Apron {
  let byKey = cache.get(state);
  if (!byKey) cache.set(state, (byKey = new Map()));
  const key = `${airlineId}|${airportId}|${state.time}`;
  const hit = byKey.get(key);
  if (hit) return hit;
  const airline = state.airlines[airlineId]!;
  const rented = gatesOf(airline, airportId) ?? { contact: 0, remote: 0 };
  const g = hubGatesCached(state, world, airlineId, airportId);
  const wanted = (v: { aircraftId: string; from: number; to: number; keys?: string[] }): Wanted => ({ aircraftId: v.aircraftId, from: v.from, to: v.to, keys: v.keys ?? [], wide: isWide(state.aircraft[v.aircraftId]) });
  const contact = assign(g.visits.filter((v) => v.kind === 'contact' && !v.pier).map(wanted), 'contact', rented.contact);
  let first = rented.contact;
  const pierStands: Stand[] = [];
  const piers = openPiers(airline, airportId).map((p) => {
    const at = assign(g.visits.filter((v) => v.pier?.id === p.id).map(wanted), 'contact', p.gates);
    for (const s of at.stands) pierStands.push({ ...s, no: s.no + first });
    first += p.gates;
    return { id: p.id, first: first - p.gates, count: p.gates, wide: at.wide };
  });
  const remote = assign(g.visits.filter((v) => v.kind !== 'contact').map(wanted), 'remote', Math.max(rented.remote, rented.contact || piers.length ? 0 : 1));

  // Parked: on the ground between two flights but away from the gate, or without any flights at all.
  const rest: Wanted[] = [];
  for (const s of g.stays) {
    const at = g.visits.filter((v) => v.aircraftId === s.aircraftId && covers(s, v.from)).sort((a, b) => (((a.from - s.from) % WEEK_MIN) + WEEK_MIN) % WEEK_MIN - (((b.from - s.from) % WEEK_MIN) + WEEK_MIN) % WEEK_MIN);
    let from = s.from;
    for (const v of at) {
      const start = s.from + ((((v.from - s.from) % WEEK_MIN) + WEEK_MIN) % WEEK_MIN);
      if (start > from) rest.push(wanted({ aircraftId: s.aircraftId, from, to: start }));
      from = Math.max(from, start + (v.to - v.from));
    }
    if (s.to > from) rest.push(wanted({ aircraftId: s.aircraftId, from, to: s.to }));
  }
  const flying = new Set(Object.values(state.flights).map((p) => p.aircraftId));
  const hangar: Stand[] = [];
  for (const a of Object.values(state.aircraft)) {
    if (a.airlineId !== airlineId || a.status !== 'active' || stationOf(airline, a) !== airportId) continue;
    // In a check: in the own hangar, or away at a maintenance company.
    const inCheck = a.maint?.inCheck;
    if (inCheck?.where === 'hangar') hangar.push({ aircraftId: a.id, from: 0, to: WEEK_MIN, place: 'hangar', no: hangar.length, keys: [] });
    else if (!inCheck && !flying.has(a.id)) rest.push(wanted({ aircraftId: a.id, from: 0, to: WEEK_MIN }));
  }
  const parked = assign(rest, 'parked');
  const apron: Apron = {
    // (The normal week: while an aircraft is in a check, another one flies its rotation.)
    stands: [...contact.stands, ...pierStands, ...remote.stands, ...parked.stands, ...hangar],
    contact: { count: contact.count, wide: contact.wide },
    piers,
    remote: { count: remote.count, wide: remote.wide },
    parked: { count: parked.count, wide: parked.wide },
  };
  byKey.set(key, apron);
  return apron;
}

/** Everything on the ground at a minute of the week. */
export const onGround = (apron: Apron, minute: number): Stand[] => apron.stands.filter((s) => covers(s, minute));
