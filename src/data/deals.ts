// Aircraft deals (2026-12-27): airlines don't buy big orders off a price list. They invite two or three makers, let
// them compete and negotiate price, delivery positions, payments and support. All numbers are modelled: contracts are
// secret, press reports speak of 20–60 % off the list price, half on average, 50–60 % for big orders
// (docs/DATA_SOURCES.md "Aircraft deals").
import type { AircraftCategory } from './aircraft';

/** What the airline can ask a maker for in a round. */
export const DEAL_ASKS = ['price', 'earlier', 'payments', 'support'] as const;
export type DealAsk = (typeof DEAL_ASKS)[number];

export const DEALS = {
  /** Smaller purchases are made at the usual price: no maker sends a sales team for one aircraft. */
  minFirm: 2,
  minTotal: 3,
  maxEach: 20,
  /** Makers at the table at most. */
  maxMakers: 3,
  /** Days until the first offers, and until the answers in each round. */
  firstDays: 21,
  answerDays: 14,
  rounds: 3,
  /** Offers stay on the table this long after the last answers. */
  validDays: 60,
  /** Asking all the makers again so soon wastes their time. */
  againDays: 180,
  /** The seats of a comparable type (share of the first type's). */
  seatRange: [0.72, 1.4] as const,

  /** How far a maker can go below the usual price for the order size (share of it): from … to. */
  room: [0.02, 0.15] as const,
  /** What it already gives away in its first offer. */
  opening: 0.3,
  /** Share of what is left it gives up in a round (least … most); more for a skilled negotiator. */
  give: [0.45, 0.7] as const,
  /** Without a head of fleet the airline gets this share of it; each star adds. */
  noHead: 0.85,
  perStar: 0.05,
  /** Below this the maker says "final offer". */
  finalRoom: 0.006,

  /** What a term costs the maker (share of the price). */
  monthCost: 0.0025,
  /** Earlier positions: at most this share of the wait, and this many months; never sooner than minWait. */
  earlierShare: 0.3,
  earlierMax: 18,
  minWaitMonths: 12,
  /** Payments before delivery: the usual share, the lowest, the lowest for weak ratings, a step and its cost. */
  pdp: 0.3,
  pdpMin: 0.12,
  pdpMinWeak: 0.24,
  pdpStep: 0.06,
  pdpStepCost: 0.004,
  /** Support (pilot training, spare parts) costs the maker less than it is worth; most of it matters for a new family. */
  supportWorth: 1.3,
  supportMax: 0.02,
  supportMaxKnown: 0.008,

  /** Telling a maker that a rival is ahead: what it adds when true, how often a bluff is noticed, what it then costs. */
  pressTrue: 0.02,
  pressBluff: 0.008,
  bluffSeen: 0.6,
  bluffCost: 0.7,
  /** Ahead = cheaper per seat and year by at least this. */
  aheadBy: 0.005,
  /** A chance each round that another airline takes the early positions, and how far that sets the order back. */
  slotLostChance: 0.12,
  slotLostMonths: 3,

  /** Goodwill with a maker (−1 … 1): signing, walking away from its offers, cancelling an ordered aircraft; heals a year. */
  signed: 0.3,
  walked: -0.3,
  cancelled: -0.1,
  healPerYear: 0.2,
} as const;

/** A big order for the maker (aircraft; options count a third). */
export const BIG_ORDER: Record<AircraftCategory, number> = { narrowbody: 30, widebody: 12, regional: 20, turboprop: 15 };

/** What makes a maker want the order (added up to 0…1 of its room). */
export const EAGER = {
  base: 0.1,
  size: 0.35,
  rival: 0.25,
  alone: -0.05,
  /** Winning a customer that flies the rival's aircraft. */
  conquest: 0.12,
  /** The airline flies its aircraft and nobody else is asked. */
  captive: -0.08,
  /** Sales targets at the end of the year. */
  yearEnd: 0.08,
  slump: 0.2,
  /** Sold out for years. */
  fullBook: -0.12,
  weakRating: -0.1,
  goodwill: 0.15,
  /** How the maker's own year goes (nobody outside knows). */
  luck: 0.1,
} as const;

/** Flying hours a year used to compare the offers' costs. */
export const COMPARE_HOURS: Record<AircraftCategory, number> = { narrowbody: 3200, widebody: 4500, regional: 2600, turboprop: 2300 };
