// Planning an IATA season ahead (2026-12-23). Dates follow the IATA calendar of coordination activities, simplified:
// airlines hand in their slot requests about 24 weeks before a season (early October for summer, mid-May for winter),
// hear from the coordinators some three weeks later, and long-haul tickets open about four months ahead.
export const SEASON_PLAN = {
  /** Days before the season's first day. */
  open: 200,
  deadline: 170,
  answers: 147,
  tickets: 120,
} as const;

/** What a change to flights already on sale costs (modelled; compensation is EU 261's real scale). */
export const CHANGE = {
  /** Smaller moves need no contact with passengers. */
  freeMin: 15,
  /** Share of the booked passengers who take their money back: base, per hour moved, at most. */
  leaveBase: 0.05,
  leavePerHour: 0.1,
  leaveMax: 0.5,
  /** Informing and rebooking a passenger: call centre, new ticket (EUR of today). */
  handlingEur: 12,
  /** From this shift a flight counts as another one: passengers are moved or refunded. */
  goneMin: 12 * 60,
  /** Told later than this many days ahead, passengers are owed compensation for a cancellation. */
  noticeDays: 14,
  /** Announced changes and closures take effect after this many days (just beyond the compensation limit). */
  announceDays: 15,
  /** What it does to their opinion (points of the 0–100 rating): time moved, flight gone. */
  moodMoved: -4,
  moodGone: -15,
} as const;

/** Moved times a coordinator offers when an hour is full: at most this far from what was asked (minutes). */
export const OFFER_WITHIN_MIN = 180;
/** Aim of a season draft: seats filled, and the load from which a route gets more flights or fewer. */
export const DRAFT_LOAD = { aim: 0.8, more: 0.88, fewer: 0.6 } as const;
