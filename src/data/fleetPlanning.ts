// Fleet planning (head of fleet, 2026-12-06): when to look for aircraft and how to weigh them. Thresholds follow common
// airline practice: routes above ~85 % load turn travellers away (spill), below ~55 % an aircraft is too big; narrow-
// and wide-bodies are usually replaced at 20–25 years; airlines keep a few months of costs as cash (IATA: the median
// airline holds about 2–3 months of revenue, groups pool cash for their airlines). A new fleet type costs pilot type ratings, a spare-parts pool, tooling,
// engineering and training staff (industry estimates: a few million dollars to set up, about $1 m a year to keep).
// Ownership costs: 7 % cost of capital, straight-line depreciation over 25 years to 10 %. See docs/DATA_SOURCES.md.

export const FLEET_PLAN = {
  /** Routes this full need more seats; aircraft this empty are too big. */
  fullLoad: 0.85,
  emptyLoad: 0.55,
  /** An aircraft using this share of its weekly hours has no room for more flights (the network head looks for work
   * only with 30 % free). */
  busyShare: 0.7,
  /** … or this share when the head of network found nothing that pays for the rest. */
  busyShareFull: 0.5,
  /** Owned aircraft are replaced at this age; replacement orders are looked at this many years ahead. */
  renewAge: 25,
  renewLookYears: 8,
  /** Leases ending within this many days are looked at (a replacement arriving up to 90 days before the end). */
  leaseLookDays: 365,
  leaseEarlyDays: 90,
  /** Leased aircraft this old are replaced like owned ones at their age limit, also from factory orders years ahead
   * (2026-12-22): their lease is only extended to bridge the wait, or year by year in its last months. */
  leaseOldAge: 18,
  leaseOldExtendDays: 120,
  /** Growth and resizing: the aircraft must arrive within this many days. */
  growthDays: 270,
  /** Ownership: cost of capital a year, life in years, value left at the end. */
  capitalRate: 0.07,
  lifeYears: 25,
  residual: 0.1,
  /** A new licence family: setup (US$ 2025) and running cost a year, pilots per aircraft to rate, years to spread it. */
  newFamilySetupUsd: 2_000_000,
  newFamilyYearlyUsd: 1_000_000,
  newFamilyPilots: 12,
  /** A family with at most this many aircraft, next to a bigger family of the same size, is worth replacing (2026-12-13). */
  oddFamilyMax: 3,
  newFamilyYears: 5,
  /** Cash kept back: this many weeks of costs (about two months, like most airlines); half for an airline whose group
   * stands behind it. With these ratings banks don't lend: purchases only from plenty of own cash. */
  reserveWeeks: 8,
  groupReserveWeeks: 4,
  weakRatings: ['B', 'CCC'] as readonly string[],
  /** With a weak rating, a factory order needs this share of its price to spare (its payments before delivery). */
  weakOrderShare: 0.3,
  /** Fleet proposals wait this many days for an answer (big decisions take longer than a fare change). */
  proposalDays: 42,
  /** Early-return fees of a replaced aircraft are spread over this many weeks in the comparison. */
  feeWeeks: 156,
  /** New routes: planners count on less than the first forecast (rivals react, the best-looking destination is often
   * over-estimated). */
  newRoutePrudence: 0.75,
  /** A proposal must gain at least this share of the new aircraft's weekly cost. */
  minGainShare: 0.25,
  /** Growth fleet plans: the category grows this share a year (three years ordered); later aircraft earn this share of
   * the best new route's value on average. */
  growthPerYear: 0.15,
  growthLaterShare: 0.7,
  /** Options looked at per kind (lease, used, new) and needs per review. */
  optionsPerKind: 3,
  needsPerReview: 4,
} as const;
