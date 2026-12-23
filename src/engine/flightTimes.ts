// How good the times of a round trip are (2026-12-23): used by the generated timetables (takeovers, rivals), the head of
// network, simple scheduling and the timeline's hints. Pure sums over local times; money stays with the market model.
import {
  BUSINESS_EVENING,
  BUSINESS_MORNING,
  DAY_ARR,
  DAY_DEP,
  LONG_FLIGHT_MIN,
  LONG_GROUND_MAX,
  LOST_DAY_MIN,
  NIGHT_ARR,
  NIGHT_DEP,
  ODD_MIN,
  SHORT_ARR,
  SHORT_DEP,
  WEST_SHIFT_MIN,
} from '../data/flightTimes';

type Window = readonly [number, number];
const DAY = 1440;
/** Times this close in quality (minutes) are equally good. */
const EQUALLY_GOOD = 15;
const mod = (m: number) => ((m % DAY) + DAY) % DAY;

/** Minutes a time of day lies outside a window (which may run past midnight). */
export function outside(time: number, [from, to]: Window): number {
  const t = mod(time);
  let best = Infinity;
  for (const x of [t - DAY, t, t + DAY]) best = Math.min(best, x < from ? from - x : x > to ? x - to : 0);
  return best;
}

/** One flight: local departure, block time and the clock change to the destination → minutes off a usual time. */
export function legMisfit(dep: number, block: number, shift: number): number {
  const arr = dep + block + shift;
  if (block < LONG_FLIGHT_MIN) return outside(dep, SHORT_DEP) + outside(arr, SHORT_ARR);
  const night = outside(dep, NIGHT_DEP) + outside(arr, NIGHT_ARR);
  const day = outside(dep, DAY_DEP) + outside(arr, DAY_ARR) + (shift <= WEST_SHIFT_MIN ? 0 : LOST_DAY_MIN);
  return Math.min(night, day);
}

export interface TripShape {
  out: number;
  back: number;
  /** Clock at the destination minus clock at the base, minutes. */
  shift: number;
}

/** Both flights of a round trip: [outbound, return]. */
export const tripMisfit = (t: TripShape, dep: number, ground: number): [number, number] => [
  legMisfit(dep, t.out, t.shift),
  legMisfit(dep + t.out + ground + t.shift, t.back, -t.shift),
];

/** Time on the ground at the destination that gives the return a usual time: the shortest that does (short flights turn
 * round at once; long ones may wait for the evening, like Bangkok's afternoon arrivals leaving at midnight). */
export function goodGround(t: TripShape, dep: number, turn: number): number {
  if (t.out < LONG_FLIGHT_MIN) return turn;
  let best = turn;
  let score = Infinity;
  for (let ground = turn; ground <= LONG_GROUND_MAX; ground += 15) {
    // An hour of an idle aircraft weighs like ten minutes off a good time.
    const s = tripMisfit(t, dep, ground)[1] + (ground - turn) / 6;
    if (s < score - 1e-9) {
      score = s;
      best = ground;
    }
  }
  return best;
}

/** Departures of `count` long flights a day from the base, at least three hours apart. Several times are
 * equally good: `seed` picks among them, so airlines don't all leave at the same minute. */
export function longDepartures(t: TripShape, count: number, turn: number, seed = 0): { dep: number; ground: number }[] {
  const all = Array.from({ length: 48 }, (_, i) => {
    const dep = i * 30;
    const ground = goodGround(t, dep, turn);
    const [o, b] = tripMisfit(t, dep, ground);
    return { dep, ground, score: o + b + (ground - turn) / 6 };
  });
  const picked: { dep: number; ground: number }[] = [];
  while (picked.length < count) {
    const scored = all.map((c) => {
      const gap = picked.length ? Math.min(...picked.map((p) => Math.min(mod(p.dep - c.dep), mod(c.dep - p.dep)))) : DAY;
      return { c, s: c.score + Math.max(0, 180 - gap) * 2 };
    });
    const least = Math.min(...scored.map((x) => x.s));
    const good = scored.filter((x) => x.s <= least + EQUALLY_GOOD);
    const { c } = good[(seed + picked.length) % good.length]!;
    picked.push({ dep: c.dep, ground: c.ground });
  }
  return picked;
}

/** How far a business route's k-th daily flight is from the times business travellers want (0 for later flights). */
export function businessMisfit(dep: number, rank: number): number {
  return rank === 0 ? outside(dep, BUSINESS_MORNING) : rank === 1 ? outside(dep, BUSINESS_EVENING) : 0;
}

export type TimeNote = { leg: 0 | 1; end: 'dep' | 'arr'; time: number };

/** What is unusual about a round trip's times: departures or landings (local) far from the hours airlines use. */
export function timeNotes(t: TripShape, dep: number, ground: number): TimeNote[] {
  const notes: TimeNote[] = [];
  const legs = [
    [dep, t.out, t.shift],
    [dep + t.out + ground + t.shift, t.back, -t.shift],
  ] as const;
  legs.forEach(([d, block, shift], i) => {
    if (legMisfit(d, block, shift) < ODD_MIN) return;
    const long = block >= LONG_FLIGHT_MIN;
    const arr = d + block + shift;
    const depOff = long ? Math.min(outside(d, NIGHT_DEP), outside(d, DAY_DEP)) : outside(d, SHORT_DEP);
    const arrOff = long ? Math.min(outside(arr, NIGHT_ARR), outside(arr, DAY_ARR)) : outside(arr, SHORT_ARR);
    // A long day flight that could have been a night flight is no problem to point out.
    if (depOff + arrOff >= ODD_MIN / 2) notes.push({ leg: i as 0 | 1, end: arrOff >= depOff ? 'arr' : 'dep', time: mod(arrOff >= depOff ? arr : d) });
  });
  return notes;
}
