// How other airlines cut their flights when fewer people travel (2026-12-25). Fitted to what airlines did:
//  - 2009: capacity followed demand with a delay (February: travellers −10.1 %, seats −5.9 %); by October planes were as
//    full as before the recession.
//  - 2020: travellers −65.9 %, seats −56.5 %, planes 64.8 % full; within weeks, not months.
// Low-cost airlines kept growing in 2009 and cut like everybody else in 2020. Sources: docs/DATA_SOURCES.md, "Rivals in a crisis".

export const RIVAL_CUTS = {
  /** Seats = travellers ^ this: in a mild slump they nearly follow, in a collapse planes fly emptier (0.34^0.77 = 0.435). */
  mild: 0.9,
  deep: 0.77,
  mildFrom: 0.8,
  deepFrom: 0.4,
  /** Low-cost airlines cut this share of what others cut while travel stays above `lowcostMild`, all of it below `lowcostDeep`. */
  lowcostShare: 0.5,
  lowcostMild: 0.85,
  lowcostDeep: 0.6,
  /** Weeks ago whose travellers decide today's flights: plans are made months ahead … */
  slowWeeks: [4, 10, 16],
  /** … except in a collapse: below `fastFull` of the normal travellers only these count, above `fastFrom` only the slow ones. */
  fastWeeks: [1, 3, 6],
  fastFrom: 0.8,
  fastFull: 0.6,
  /** Business travellers' share in what airlines plan for. */
  business: 0.35,
  /** Below this share of its normal flights an airline neither opens routes nor adds flights. */
  noGrowth: 0.95,
  /** The player hears about it when the other airlines on their routes pass these shares of normal flights. */
  news: [0.95, 0.85, 0.7, 0.5, 0.3],
} as const;
