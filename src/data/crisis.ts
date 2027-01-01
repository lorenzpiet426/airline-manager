// The crisis plan (2026-12-25): when the heads warn, what the three plans hold, and when they plan the way back.
// How airlines react is taken from 2001, 2009 and 2020 (sources in docs/DATA_SOURCES.md, "Crisis plan"); the numbers
// are modelled.

export type CrisisLevel = 'careful' | 'firm' | 'drastic';
export type CrisisCause = 'market' | 'fuel' | 'cash';
export const CRISIS_LEVELS: readonly CrisisLevel[] = ['careful', 'firm', 'drastic'];

export const CRISIS = {
  /** Travellers against normal times on the airline's own routes: the heads warn, call for a plan, or see it is over. */
  warnIndex: 0.95,
  planIndex: 0.92,
  overIndex: 0.98,
  /** So few travellers that a plan is due whatever the results still say. */
  severeIndex: 0.75,
  /** From here down airports keep an airline's unused slots for it. */
  slotWaiver: 0.85,
  /** Fuel price against its own average of the last year. */
  fuelRatio: 1.25,
  /** … and the last weeks still lose money, and the cash wouldn't last this long at that rate. */
  fuelWeeks: 3,
  fuelRunwayWeeks: 104,
  /** The last eight weeks against the same weeks a year ago (points of margin), or simply a loss this big. */
  worseBy: 0.05,
  lossMargin: -0.03,
  /** Losing money over half a year with cash for fewer months than this (no crisis outside needed). */
  cashMonths: 4,
  cashMargin: -0.05,
  /** A plan with nothing parked ends at this margin over two months, however few travellers there are. */
  calmMargin: 0.05,
  /** Weeks of flying before a new airline is warned. */
  newAirlineWeeks: 26,
  /** Weeks between two looks at a plan (first plan, going further, the way back). */
  reviewWeeks: 4,
  /** Weeks a plan is given before the heads ask for more or start bringing aircraft back. */
  settleWeeks: 8,
  /** Travellers falling this much further since the plan bring the heads back at once. */
  fellBy: 0.07,
  /** A route keeps at least this share of its flights. */
  keepShare: 0.4,
  /** Never more than this many aircraft worked out at once (the search costs time). */
  maxParked: 45,
  /** Deeper than this (share of normal travellers), the cuts follow the depth: as many aircraft may be parked as
   * travellers are missing, times the plan's `deep`, and routes may keep fewer flights (2020: 90 % of fleets parked). */
  deepIndex: 0.8,
  /** Aircraft tried for each place among the parked. */
  tries: 3,
  /** Aircraft that can't be spared before the search ends. */
  maxFailed: 25,
  /** An aircraft parked this old isn't kept for the upturn: the head of fleet may sell it. */
  retireAge: 20,
  /** Orders due within this window are put off by a year; the maker charges a share of the price. */
  deferFrom: 90,
  deferUntil: 730,
  deferDays: 365,
  deferFee: 0.005,
  /** Owners: a cash injection fills the cash up to so many months of costs, if there is less; once a year, and only
   * while they still trust the CEO. Asked early it costs less trust than running out of money (−8). */
  helpMonths: 3,
  helpConfidence: 30,
  helpPoints: -4,
  helpDays: 365,
  /** New shares for that money are sold below today's price. */
  helpDiscount: 0.2,
} as const;

export interface CrisisMeasures {
  /** Share of the fleet that may be parked. */
  park: number;
  deep: number;
  /** Overheads (travel, consultants, marketing, open office jobs) cut by this share. */
  overhead: number;
  /** Pay cut the unions accept for the time of the plan, in return for no redundancies. */
  pay: number;
  /** Drop in the unions' mood. */
  mood: number;
  defer: boolean;
  help: boolean;
}
export const MEASURES: Readonly<Record<CrisisLevel, CrisisMeasures>> = {
  careful: { park: 0.06, deep: 0.4, overhead: 0.03, pay: 0, mood: 0, defer: false, help: false },
  firm: { park: 0.14, deep: 0.8, overhead: 0.07, pay: 0, mood: 0.1, defer: true, help: true },
  drastic: { park: 0.28, deep: 1.05, overhead: 0.12, pay: 0.08, mood: 0.25, defer: true, help: true },
};

/**
 * Crews the smaller timetable doesn't need: the share of their pay the airline saves. A careful plan asks for unpaid
 * leave and part-time work; the others use short-time work where the state pays most of the lost wages (Kurzarbeit and
 * its relatives), elsewhere unpaid leave (furlough). Everybody keeps the job, so they are there when demand returns.
 */
export const CREW_SAVING = { leave: 0.3, shortTime: 0.8, furlough: 0.5 } as const;
export const SHORT_TIME_COUNTRIES: ReadonlySet<string> = new Set(['AT', 'DE', 'CH', 'FR', 'IT', 'ES', 'BE', 'NL', 'LU', 'PT', 'CZ', 'SK', 'HU', 'SI', 'HR', 'DK', 'SE', 'NO', 'FI', 'PL', 'RO', 'BG', 'JP', 'KR']);
