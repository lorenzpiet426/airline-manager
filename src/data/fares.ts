// Booking classes ("fare buckets"), booking curves and willingness to pay (Phase 9.3). Every cabin sells its seats in
// buckets: cheap ones with conditions that close weeks before departure, expensive flexible ones until the end. The
// airline sets the buckets (names, price relative to the class's fare, flexibility, when they close) and how many seats
// each may sell per route. Travellers arrive over the weeks before departure — holidaymakers early, business travellers
// late — and buy the cheapest open bucket they are willing to pay for; business travellers want flexibility. Modelled
// after the textbook model of airline revenue management (Talluri & van Ryzin, "The Theory and Practice of Revenue
// Management", 2004; booking curves as in IATA/airline presentations: leisure books 6–10 weeks ahead, business within
// 2–3 weeks).

export interface FareBucket {
  /** Stable id (kept when renamed). */
  id: string;
  name: string;
  /** Price relative to the class's fare (1 = the fare set on the route). */
  factor: number;
  /** Free changes and refunds (what business travellers want). */
  flexible: boolean;
  /** Sales stop this many days before departure (advance purchase). */
  closeDays: number;
  /** Default share of the cabin's seats this bucket may sell (null = no limit); routes can set their own. */
  share: number | null;
  /** Checked bag in this fare or for a fee (2026-12-22); absent = the airline's rule (business model). */
  bag?: import('./ground').BagRule;
}

/** The buckets new airlines start with (every class the same steps around its own fare). Raised on 2026-12-10 (was
 * 0.6/0.8/1.0/1.5): with the old steps most seats went at Saver and Basic, and Austrian's revenue per passenger was
 * ≈ 15 % below its report (docs/DATA_SOURCES.md). */
export const DEFAULT_BUCKETS: readonly FareBucket[] = [
  { id: 'saver', name: 'Saver', factor: 0.7, flexible: false, closeDays: 14, share: 0.2 },
  { id: 'basic', name: 'Basic', factor: 0.9, flexible: false, closeDays: 3, share: 0.3 },
  { id: 'classic', name: 'Classic', factor: 1.1, flexible: false, closeDays: 0, share: null },
  { id: 'flex', name: 'Flex', factor: 1.6, flexible: true, closeDays: 0, share: null },
];
export const MAX_BUCKETS = 6;
/** One flight's fares relative to its route's (per-flight pricing by time of day): −30 % … +30 %. Revenue managers
 * price each flight by its own demand; peak and off-peak fares on the same route commonly differ by this much. */
export const FLIGHT_FARE_RANGE = [0.7, 1.3] as const;
/** Fare levels (of the market fare) planners try for a new route: newcomers usually enter below the established
 * airlines to win travellers (2026-12-07; e.g. Level, Laudamotion and Wizz Air at Vienna, airBaltic at Riga). */
export const ENTRY_FARES = [1, 0.9, 0.8] as const;
/** Low-cost, ultra-low-cost and leisure newcomers go lower (2026-12-09): Ryanair, Wizz Air and Volotea open routes with
 * promotion fares far below the incumbents' and earn the rest from extras. */
export const ENTRY_FARES_LOW = [0.9, 0.8, 0.7] as const;
export const ENTRY_FARES_LEISURE = [0.9, 0.8, 0.7] as const;

/**
 * What travellers would pay at most, relative to the class's fare: log-normal around a median. Business travellers pay
 * more and most of them need a flexible ticket (a fixed one is worth this much less to them).
 */
export const WILLINGNESS = {
  leisure: { median: 0.93, spread: 0.45 },
  business: { median: 1.45, spread: 0.35 },
} as const;
export const BUSINESS_NEEDS_FLEX = 0.6;
export const FIXED_TICKET_PENALTY = 1.4;

/** Typical days before departure by which most travellers have booked (exponential booking curve); long-haul earlier. */
export const BOOKING_DAYS = {
  leisure: { short: 42, long: 70 },
  business: { short: 9, long: 16 },
} as const;
/** Flights open for sale this many days ahead (earlier bookings arrive all on the first day). */
export const SALES_OPEN_DAYS = { short: 60, medium: 75, long: 120 } as const;
export const salesOpenDays = (km: number): number => (km < 1500 ? SALES_OPEN_DAYS.short : km < 4000 ? SALES_OPEN_DAYS.medium : SALES_OPEN_DAYS.long);
/** Booking curve marks (days before departure) kept for the flight page's chart. */
export const CURVE_MARKS = [120, 90, 75, 60, 45, 30, 21, 14, 7, 3, 1, 0] as const;
/** European business: unsold business rows behind the curtain sell as economy (seats of economy per business seat). */
export const CURTAIN_ECONOMY_PER_SEAT = 1.5;

// ─── No-shows and overbooking (2026-12-12) ─────────────────────────────────────
// Booked passengers who don't turn up: flexible (refundable, changeable) tickets far more often than cheap fixed ones,
// connecting passengers more (late inbound flights, missed connections), long-haul travellers less. Airlines sell a
// share of the expected no-shows on top of the seats; when more turn up than there are seats, passengers are first
// moved up into free seats of a higher cabin, then volunteers are asked to take a later flight for a voucher, and only
// then are passengers denied boarding (EU 261: compensation €250/400/600 by distance plus care). Rates modelled after
// published revenue-management figures (IATA/airline RM presentations: no-shows ≈ 5–15 % on flexible fares, 2–4 % on
// non-refundable; US DOT 2024: ≈ 0.3 involuntary denied boardings per 10,000 passengers, volunteers ≈ 20× more).

export type OverbookLevel = 'off' | 'cautious' | 'normal' | 'aggressive';
export const OVERBOOK_LEVELS: readonly OverbookLevel[] = ['off', 'cautious', 'normal', 'aggressive'];
/** Share of the expected no-shows sold on top of a cabin's seats. */
export const OVERBOOK_SHARE: Record<OverbookLevel, number> = { off: 0, cautious: 0.4, normal: 0.7, aggressive: 1.1 };
/** No-show rates of a booked passenger by ticket (short-haul; long-haul × `NO_SHOW_LONG`). */
export const NO_SHOW = { fixed: 0.03, flexible: 0.12 } as const;
export const NO_SHOW_LONG = 0.75;
/** Extra no-show rate of connecting passengers (late inbound flights). */
export const NO_SHOW_TRANSFER = 0.03;
/** No-shows before sales start to show the mix (a cabin's expected rate until it has bookings). */
export const NO_SHOW_DEFAULT = 0.05;
/** Of the passengers who can't board, this share volunteer (a voucher and a later flight). */
export const VOLUNTEER_SHARE = 0.85;
/** Voucher for a volunteer (EUR; long-haul more). */
export const VOLUNTEER_EUR = { short: 150, long: 400 } as const;
/** Before EU 261 (Feb 2005) denied boarding paid about half (Regulation 295/91: ECU 150/300). */
export const DENIED_OLD_FACTOR = 0.5;
/** Reputation: how much a denied (or volunteering) passenger's experience counts against the brand. */
export const DENIED_UNHAPPY = 70;
export const VOLUNTEER_UNHAPPY = 3;
/** The revenue manager's review: lower overbooking when denied boardings pass this share of passengers, raise it when
 * full flights left seats empty from no-shows (share of seats) without denied boardings. */
export const DENIED_TOO_MANY = 0.0015;
export const EMPTY_FROM_NO_SHOWS = 0.025;

// ─── Head of revenue: buckets and seat limits (2026-12-13) ─────────────────────
/** What one more passenger costs on top of the flight (passenger charges, handling, catering, sales): a rough average of
 * the game's own route costs, used only to weigh more passengers at lower prices against fewer at higher ones. */
export const PAX_COST_USD = { short: 25, long: 70 } as const;
/** Changes the head of revenue tries for a cheap bucket's seat limit (× today's) and for a bucket's price. */
export const LIMIT_STEPS = [0, 0.5, 0.75, 1.5, 2] as const;
export const PRICE_STEPS = [-0.1, -0.05, 0.05, 0.1] as const;
/** Minimum gain worth a proposal (share of the class's weekly revenue). */
export const RM_MIN_GAIN = 0.005;

/**
 * Fares per flight from who flies it (2026-12-22): the head of revenue tilts each flight's fare by how far its share of
 * business travellers is from the route's (business-heavy morning and evening flights dearer, holiday-heavy ones
 * cheaper), trying these strengths: fare = 1 + strength × (flight's business share − route's), within ±FLIGHT_TILT_MAX.
 */
export const FLIGHT_TILT_STEPS = [0.5, 1, 2] as const;
export const FLIGHT_TILT_MAX = 0.2;
/** Flights within this of the route's business share keep the route fare. */
export const FLIGHT_TILT_MIN_GAP = 0.03;
/** Weeks before the head looks at a route's flight fares again. */
export const FLIGHT_TILT_WEEKS = 12;
