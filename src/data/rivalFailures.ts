// Which other airlines get into trouble, and what becomes of them (2026-12-26). Fitted to what happened:
//  - airlines that closed (our Wikidata set of ≈ 1,400): about 2–3 % in a normal year, 2.8 % in 2001 (1.6 % the year before),
//    6.0 % in 2008 (2.8 %), but only 2.1 % in 2020 (1.9 %), because governments paid;
//  - big airlines rarely vanish: they go into court protection, shrink and fly on (United, Delta, LATAM, Avianca, SAS);
//  - state aid in 2020: 25 % of a year's revenue in North America, 15 % in Europe, 10 % in Asia-Pacific, hardly any in
//    Latin America and Africa.
// Sources: docs/DATA_SOURCES.md, "Airlines that fail".

export const FAILURES = {
  /** Chance a year that an average airline gets into serious trouble in normal times. */
  perYear: 0.017,
  /** By fleet: [up to so many aircraft, factor]. Small airlines have thin reserves. */
  size: [[10, 1.5], [30, 1.2], [80, 0.9], [Infinity, 0.7]] as [number, number][],
  model: { legacy: 0.95, regional: 1, charter: 1.2, lowcost: 1.25 } as Record<string, number>,
  /** Part of a bigger group: the parent helps. */
  hasParent: 0.6,
  /** Pressure: missing travellers (share), and jet fuel this much dearer than its yearly average, weighted by fuel's share of costs. */
  fuelFrom: 1.2,
  fuelWeight: 0.3,
  /** How much of last month's strain remains (reserves melt over about half a year, and fill up again as slowly). */
  memory: 0.78,
  /** Chance × (1 + this × strain), strain at most `maxStrain`. */
  strainFactor: 16,
  maxStrain: 0.2,
  /** From this many aircraft an airline can be saved in court (Chapter 11, administration) … */
  courtFrom: 30,
  /** … and this share of them is; the rest closes. */
  courtShare: 0.75,
  bigFrom: 80,
  bigCourtShare: 0.95,
  /** Governments step in when travel collapses below this share of normal … */
  aidBelow: 0.7,
  /** … and go on after such a collapse (strain above this) until travellers are back to this share. */
  aidStrain: 0.18,
  aidUntil: 0.92,
  /** (then wage subsidies, payment holidays and suspended insolvency rules keep everybody alive longer: chance × this) */
  relief: 0.55,
  /** … in rich countries nearly always, in poor ones rarely: [GDP a head from, share of airlines helped]. */
  aid: [[30_000, 0.85], [10_000, 0.5], [4_000, 0.25], [0, 0.12]] as [number, number][],
  /** Latin American governments left their airlines to the courts in 2020. */
  aidLatinAmerica: 0.1,
  /** Small airlines get help less often. */
  aidSmall: 0.75,
  /** A country's biggest network airline is saved by the state this often, crisis or not. */
  flagSaved: 0.5,
  /** Months in court (LATAM 29, Avianca 19, SAS 26, US Airways 8), aircraft given up, flights cut meanwhile. */
  courtMonths: [10, 26] as [number, number],
  courtFleetCut: 0.2,
  courtCut: 0.22,
  /** Share that is wound up at the end of the court case after all. */
  courtFails: 0.12,
  /** After court or state aid an airline is out of danger for this many days; its flights come back this much a month. */
  safeDays: 730,
  regrow: 0.02,
  /** The other airlines on its routes take over this share of a closed airline's flights, so much a month, and fly at most
   * this much more than before. */
  refillShare: 0.75,
  refillMonthly: 0.075,
  refillMost: 1.6,
  /** World news leaves out airlines with fewer aircraft than this (unless they fly where the player does). */
  newsFrom: 8,
  /** Shareholders of an airline saved in court keep this share: the creditors get the new shares. */
  oldShares: 0.1,
  /** What the airline's page calls it: yearly chance from which its finances look strained, and in danger. */
  strained: 0.035,
  danger: 0.08,
} as const;
