// Leasing out your own aircraft (2027-01-01). Airlines do this with aircraft they don't need: Southwest passed all 88
// Boeing 717s of AirTran on to Delta (2012–2015, about US$ 1.1 m each to prepare them), Norwegian's own leasing company
// leased twelve A320neos to HK Express (2015). The other airline pays rent and everything that flying costs (a "dry
// lease"); the owner carries the loss in value, and the risk that the airline stops paying. Getting aircraft back took a few
// weeks to a year (Go First in India: May 2023 to April 2024). Sources: docs/DATA_SOURCES.md, "Leasing out aircraft".

export type RentLevel = 'low' | 'usual' | 'high';
export type LeaseYears = 3 | 5 | 8;
export const RENT_LEVELS: readonly RentLevel[] = ['low', 'usual', 'high'];
export const LEASE_YEARS: readonly LeaseYears[] = [3, 5, 8];

/** Nobody may lease them Western aircraft, from this year (sanctions). */
export const NO_LEASES: Readonly<Record<string, number>> = { RU: 2022, BY: 2022, IR: 1995, KP: 1970, SY: 2011, CU: 1970 };

export const LEASE_OUT = {
  /** An airline gets this share of what the big leasing companies get: fewer customers, one aircraft at a time. */
  rentShare: 0.8,
  /** A year's usual rent is at most this share of the aircraft's value. */
  mostRentYear: 0.18,
  /** What you ask for: rent, and how many airlines answer. */
  level: { low: { rent: 0.9, answers: 1.6 }, usual: { rent: 1, answers: 1 }, high: { rent: 1.1, answers: 0.45 } },
  /** Chance a week that an airline makes an offer, in a normal market with plenty of airlines flying the type. */
  offersWeek: 0.3,
  /** So many airlines flying the family count as plenty. */
  plenty: 25,
  maxOffers: 3,
  offerDays: 42,
  /** Nobody takes an aircraft that would be older than this at the end of the lease. */
  maxAge: 25,
  /** From this age only airlines from poorer countries (GDP a head below `poorGdp`) still want it. */
  oldAge: 17,
  poorGdp: 25_000,
  /** The smallest airline that leases one. */
  minFleet: 3,
  /** Deposit in months of rent; airlines in poor shape pay more rent and can put down less. */
  deposit: { solid: 3, strained: 2, danger: 1 },
  risk: { solid: 1, strained: 1.05, danger: 1.1 },
  /** Each time you ask for more: rent up by this share, or one more month of deposit (costs the airline `depositStep`). */
  rentStep: 0.03,
  depositStep: 0.015,
  maxRoom: 0.08,
  /** Asked for too much, the airline walks away this often. */
  walkAway: 0.35,
  /** Checks, cabin and paint for the new airline (US$ of today), and this share of it again when it comes back. */
  handoverUsd: { turboprop: 250_000, regional: 400_000, narrowbody: 800_000, widebody: 2_000_000 },
  returnShare: 0.4,
  handoverDays: 30,
  returnDays: 21,
  /** Insurance of your own interest, inspections, lawyers: share of the rent. */
  costShare: 0.03,
  /** The airline says this long before the end whether it wants to go on, and waits this long for your answer. */
  endAskDays: 270,
  answerDays: 42,
  staysChance: 0.55,
  staysYears: 3,
  /** In court protection an airline asks to pay less: by this share. */
  cut: [0.15, 0.35] as [number, number],
  cutAnswerDays: 21,
  /** Months until you have the aircraft back from an airline that closed: in rich countries, elsewhere, and where courts
   * protected the airline for long (India until its new law of April 2025). */
  recoverMonths: { rich: [1, 3], other: [3, 8], slow: [8, 13] } as Record<'rich' | 'other' | 'slow', [number, number]>,
  /** After a court case the judge hands it over quickly. */
  courtReturnMonths: 1.5,
  /** Lawyers, flight home and missing maintenance, as a multiple of the handover. */
  recoverCost: 1.5,
  /** Sold with its lease: a fee, and rents above or below the market count at most this much of the price. */
  sellFee: 0.03,
  sellAdjust: 0.12,
} as const;
