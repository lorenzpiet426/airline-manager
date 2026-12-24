// Directions (2026-12-24): what the CEO asks of a head of department beyond this year's goal: which way to lean when they
// decide. Each direction has a price, as in a real airline: fuller planes at lower fares, punctuality for more ground
// staff, a young fleet for more rent. The heads answer from the airline's figures and may object.
import type { Department } from './managers';

export type Direction =
  | 'grow' | 'profit' | 'hub'
  | 'fill' | 'yield'
  | 'volume' | 'margin'
  | 'young' | 'cheap'
  | 'premium' | 'save'
  | 'reliable' | 'lean'
  | 'punctual' | 'thrifty'
  | 'reserve' | 'slim'
  | 'safety' | 'invest'
  | 'generous' | 'firm'
  | 'vigilant' | 'minimum';

export const DIRECTIONS: Readonly<Record<Department, readonly Direction[]>> = {
  network: ['grow', 'profit', 'hub'],
  revenue: ['fill', 'yield'],
  charter: ['volume', 'margin'],
  cargo: ['volume', 'margin'],
  fleet: ['young', 'cheap'],
  product: ['premium', 'save'],
  maintenance: ['reliable', 'lean'],
  operations: ['punctual', 'thrifty'],
  flightops: ['reserve', 'slim'],
  hr: ['generous', 'firm'],
  safety: ['vigilant', 'minimum'],
  finance: ['safety', 'invest'],
};

/** Directions that pull against the department's own yearly goal (data/budget.ts): the goal is eased by one step. */
export const AGAINST_GOAL: ReadonlySet<string> = new Set(['network|grow', 'revenue|fill', 'cargo|volume', 'fleet|young', 'product|save', 'maintenance|reliable', 'operations|thrifty', 'flightops|reserve', 'hr|generous', 'safety|minimum']);

/** The figure that shows whether a direction works. */
export type WatchKind = 'pax' | 'routeMargin' | 'transfer' | 'load' | 'rask' | 'charter' | 'cargoT' | 'cargoRate' | 'fleetAge' | 'aircraftCost' | 'brand' | 'onTime' | 'maintPerHour' | 'handling' | 'crewPerHour' | 'disruption' | 'cashMonths' | 'safety' | 'crewMood';
export const WATCH: Readonly<Record<string, { kind: WatchKind; up: boolean }>> = {
  'network|grow': { kind: 'pax', up: true },
  'network|profit': { kind: 'routeMargin', up: true },
  'network|hub': { kind: 'transfer', up: true },
  'revenue|fill': { kind: 'load', up: true },
  'revenue|yield': { kind: 'rask', up: true },
  'charter|volume': { kind: 'charter', up: true },
  'charter|margin': { kind: 'charter', up: true },
  'cargo|volume': { kind: 'cargoT', up: true },
  'cargo|margin': { kind: 'cargoRate', up: true },
  'fleet|young': { kind: 'fleetAge', up: false },
  'fleet|cheap': { kind: 'aircraftCost', up: false },
  'product|premium': { kind: 'brand', up: true },
  'product|save': { kind: 'brand', up: true },
  'maintenance|reliable': { kind: 'onTime', up: true },
  'maintenance|lean': { kind: 'maintPerHour', up: false },
  'operations|punctual': { kind: 'onTime', up: true },
  'operations|thrifty': { kind: 'handling', up: false },
  'flightops|reserve': { kind: 'disruption', up: false },
  'flightops|slim': { kind: 'crewPerHour', up: false },
  'hr|generous': { kind: 'crewMood', up: true },
  'hr|firm': { kind: 'crewPerHour', up: false },
  'safety|vigilant': { kind: 'safety', up: true },
  'safety|minimum': { kind: 'safety', up: true },
  'finance|safety': { kind: 'cashMonths', up: true },
  'finance|invest': { kind: 'cashMonths', up: false },
};

export const DIRECTION = {
  /** How far a head goes: convinced, halfway (a compromise), or told to against their advice. */
  strength: { agreed: 1, halfway: 0.5, insisted: 0.8 },
  /** Told to against their advice: a little less care, and likelier to look for another job. */
  grudge: 1.08,
  grudgeRestless: 1.3,
  /** A direction needs time: changing it again within this many days is a reason to object. */
  settleDays: 91,
  /** The head reports how it went after this many weeks. */
  reportWeeks: 13,
  /** Weeks of accounts before figures count as a reason. */
  minWeeks: 6,
} as const;

/** What a direction changes, at full strength. */
export const LEAN = {
  /** Network: prudence on new routes (0.75 usually), the margin a new route must show, when a route closes. */
  growPrudence: 0.95, profitPrudence: 0.6, profitMargin: 0.05, growClose: -0.08, profitClose: 0.02, hubFeed: 0.3,
  /** Revenue and cargo: how much a 1 % cheaper (dearer) fare is worth to the head, as a share of the route's revenue. */
  fare: 0.0035, cargoRate: 0.004,
  /** Fleet: years earlier or later to renew, and the pull of each year of age when comparing aircraft (share of the cost). */
  renewYears: 5, ageWeight: 0.015,
  /** Oldest aircraft taken for a young fleet (years; more when only halfway). */
  youngMaxAge: 10,
  /** Product: what a brand point counts for, against its worked-out value. */
  premium: 3, save: 0,
  /** Maintenance: failures and cost of the work. */
  reliableFailures: 0.82, reliableCost: 1.06, leanFailures: 1.2, leanCost: 0.95,
  /** Operations: ground staff and buffers: airline-caused delays, handling cost, minutes until a swap. */
  punctualDelays: 0.8, punctualCost: 1.05, thriftyDelays: 1.18, thriftyCost: 0.96, swapMin: 25,
  /** HR: what the head offers the unions against their own guess (points of pay), and the crews' mood a month. */
  generousOffer: 0.004, firmOffer: -0.004, generousMood: 0.03, firmMood: -0.03,
  /** Flight operations: crew reserve added (or cut) on top of the usual 6 %. */
  reserve: 0.04, slim: -0.03,
  /** Finance: months of costs kept (factor on the treasury's limits and on the reserve kept when buying aircraft). */
  safety: 1.6, invest: 0.65,
} as const;

/** Watched figures in money. */
export const MONEY_WATCH: ReadonlySet<WatchKind> = new Set(['rask', 'charter', 'cargoRate', 'aircraftCost', 'maintPerHour', 'handling', 'crewPerHour']);
