// Airport incentives for new routes (2026-12-13).
//
// Big airports publish incentive schemes: a share off their charges for a destination nobody flies yet from there,
// falling over the first years (e.g. Vienna's, Munich's, Budapest's, Prague's "new destination" incentives, typically
// 3 years). Smaller airports negotiate one-off deals: a bigger share off, often marketing money per departing passenger,
// with conditions (flights a week, years of service) and a payback if the airline leaves early — how Ryanair and Wizz Air
// grew (Charleroi 2001 onwards). In the EU, the 2014 guidelines on State aid to airports and airlines (2014/C 99/03)
// allow start-up aid for new routes at airports under 3 million passengers for at most 3 years and at most 50 % of the
// airport charges; before 2014 the 2005 guidelines allowed up to 5 years (Charleroi decision 2004/393/EC). Values here are
// modelled from these rules and published schemes; real deals are confidential.

/** Published schemes (large airports): share off the airport's charges per year of the route, and conditions. */
export const SCHEME = {
  from: 2000,
  off: [0.5, 0.3, 0.15] as const,
  minWeekly: 2,
  /** Slot-coordinated airports this full don't need to attract routes. */
  fullSlots: 0.95,
};

/** Negotiated deals (medium and small airports). */
export const DEAL = {
  from: 1995,
  /** Airports with this many real routes or more have little to gain. */
  routesFull: 60,
  eager: { medium: 0.6, small: 0.95 } as const,
  /** Below this eagerness the airport says no. */
  refuse: 0.15,
  /** The share off airport charges in year 1: base + k × eagerness, capped by the rules. */
  offBase: 0.25,
  offK: 0.6,
  /** EU cap from the 2014 guidelines (else 0.8). */
  euCap: 0.5,
  cap: 0.8,
  euFrom: 2014,
  /** Years: EU from 2014 3, else 5. */
  yearsEu: 3,
  years: 5,
  /** In the last year the share has fallen to this part of the first year's. */
  lastShare: 0.4,
  /** Marketing money per departing passenger (USD, today's prices) × eagerness, in the first two years. */
  marketingUsd: 10,
  marketingYears: 2,
  /** EU rules from 2014 count marketing money as aid too: less of it. */
  marketingEu: 0.6,
  /** A pair others already fly is less interesting to the airport. */
  servedFactor: 0.5,
  /** Answer after these days. */
  answerDays: [14, 28] as const,
  /** An offer stays open this long (the route must start within it). */
  validDays: 84,
  /** Minimum flights a week (each way) by eagerness. */
  minWeekly: (e: number) => (e > 0.6 ? 4 : e > 0.35 ? 3 : 2),
  /** Weeks in a row below the minimum before the contract counts as broken. */
  strikesToBreak: 4,
  /** Asking the same airport again only after this long. */
  askAgainDays: 90,
};

/** Low-cost rivals prefer airports offering deals: their new-route score × (1 + this × eagerness). */
export const RIVAL_PULL = 1.5;
