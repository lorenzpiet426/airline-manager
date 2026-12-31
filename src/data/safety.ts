// Safety and compliance, and how small airlines share posts (2026-12-24). Every airline needs a head of safety who answers
// to the CEO alone, and a head of flight operations (14 CFR 119.65; EU: ORO.GEN.210, ORO.AOC.135). One person may hold
// several posts if the size of the operation allows it (AMC to ORO.AOC.135(a)); audits stay with someone independent.
// Rates: the Flight Safety Foundation counts about one ramp accident or incident per 1,000 departures, most of them small;
// here only those that ground an aircraft (about 1 in 6,000 departures, modelled). Nobody is hurt in the game.
import type { Department } from './managers';

export type SafetyEvent = 'ground' | 'hardLanding' | 'tailstrike' | 'bird' | 'lightning';
export type SafetyMeasure = 'ramp' | 'flightData' | 'simulator';
export const MEASURES: readonly SafetyMeasure[] = ['ramp', 'flightData', 'simulator'];

export const SAFETY = {
  /** Damage that grounds an aircraft, per departure at the usual safety level. */
  perDeparture: 1 / 6000,
  /** Share of all events, repair cost against a usual technical failure, hours out of service. */
  events: {
    ground: { share: 0.42, repair: 1.5, hours: [10, 60] },
    hardLanding: { share: 0.12, repair: 1.2, hours: [12, 40] },
    tailstrike: { share: 0.05, repair: 4, hours: [72, 240] },
    bird: { share: 0.28, repair: 1.3, hours: [5, 36] },
    lightning: { share: 0.13, repair: 0.8, hours: [4, 20] },
  } as Readonly<Record<SafetyEvent, { share: number; repair: number; hours: readonly [number, number] }>>,
  /** Nobody can prevent these, and passengers get no compensation for them (EU: Pešková, C-315/15, for birds). */
  natural: new Set<SafetyEvent>(['bird', 'lightning']) as ReadonlySet<SafetyEvent>,
  /** Safety level 0–100: usual, without a head of safety (a consultant does the legal minimum), per star around 3. */
  usual: 70, noHead: 62, perStar: 4,
  /** This many points fewer double the events people cause. */
  doubling: 25,
  /** What else moves it. */
  flightOps: 2, ownSimulators: 2, crewsShort: -4, newFamily: -3, leanMaintenance: -3, tiredCrews: -4, rushed: -3,
  /** Share of a week's flights flown on the captain's discretion that counts as tired crews. */
  tiredFrom: 0.01,
  /** How far it moves to its target each week. */
  speed: 0.06,
  /** Measures: points, events they cut, yearly cost per aircraft (2025 USD), how long they run. */
  measures: {
    ramp: { points: 3, cuts: ['ground'], factor: 0.65, usd: 14_000 },
    flightData: { points: 4, cuts: ['hardLanding', 'tailstrike'], factor: 0.55, usd: 9_000 },
    simulator: { points: 5, cuts: ['hardLanding', 'tailstrike'], factor: 0.8, usd: 26_000 },
  } as Readonly<Record<SafetyMeasure, { points: number; cuts: readonly SafetyEvent[]; factor: number; usd: number }>>,
  measureDays: 730,
  /** The authority's yearly audit: findings around (from − level) / per; days to close them; cost each (2025 USD) for
   * a one-off fix with a base part, and what happens when the date passes. */
  audit: { from: 82, per: 6, max: 8, days: 91, fixUsd: 15_000, fixPerAircraftUsd: 1_500, lateFactor: 2.5, latePoints: -6, warnDays: 30 },
  /** Told to do more or only the minimum: points and yearly cost per aircraft (2025 USD). */
  vigilant: { points: 6, usd: 9_000 }, minimum: { points: -7, usd: -5_000 },
  log: 12,
} as const;

/** The fuel-saving way of flying a head of flight operations can introduce: taxiing on one engine, continuous descents,
 * less extra fuel, best cruise speeds (IATA and airlines report 1–3 %): software and training per aircraft (2025 USD),
 * and the share of the fuel saved, with a little more for each star. */
export const EFFICIENT_FLYING = { usdPerAircraft: 30_000, usdBase: 60_000, saving: 0.007, perStar: 0.002 } as const;

/** Posts one person can combine: neighbouring jobs only. The head of safety always does only that. */
export const POST_GROUPS: readonly (readonly Department[])[] = [
  ['network', 'revenue', 'charter', 'cargo', 'product'],
  ['flightops', 'operations', 'maintenance', 'fleet'],
  ['finance', 'hr'],
];
export const canShare = (holder: Department, post: Department): boolean => holder !== post && POST_GROUPS.some((g) => g.includes(holder) && g.includes(post));
/** Extra posts one head may hold, by aircraft. */
export const extraPosts = (aircraft: number): number => (aircraft <= 5 ? 4 : aircraft <= 10 ? 2 : aircraft <= 25 ? 1 : 0);
export const POSTS = {
  /** Per extra post: more pay, rougher estimates, fewer things looked at. */
  pay: 0.08, noise: 0.1, reach: 0.15,
  /** Outgrown: this long until the extra posts end. */
  graceDays: 182,
} as const;
