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

// ─── Talks with airports (2026-12-27) ───────────────────────────────────────────
//
// Offers for new routes can be negotiated, and an airport where the airline already flies a lot can be asked for a growth
// deal: a yearly rebate on all its charges for bringing more passengers (e.g. Ryanair at Shannon in 2004–05: fees rising
// slowly if traffic grows; volume rebates in many airports' charges). The strongest argument is another airport nearby.
// Growth deals are ordinary business for the airport (no start-up aid), so the EU caps don't apply. All numbers modelled.

export const TALK_ASKS = ['off', 'marketing', 'easier'] as const;
export type TalkAsk = (typeof TALK_ASKS)[number];

export const TALKS = {
  answerDays: 14,
  rounds: { route: 2, growth: 3 },
  /** An offer stays open this long after the last answer. */
  validDays: 84,
  /** What an airport gives up of its room in a round (least … most). */
  give: [0.45, 0.7] as const,
  /** Without a head of network the airline gets this share of it; each star adds. */
  noHead: 0.85,
  perStar: 0.05,
  finalShare: 0.08,
  /** Naming a nearby airport: added when it is a real choice, when it isn't; how often a bluff is noticed; what it costs. */
  pressTrue: 0.25,
  pressBluff: 0.08,
  bluffSeen: 0.6,
  bluffCost: 0.7,

  /** Route offers: how much better they can still get (share of the offer): from … to by eagerness. */
  routeRoom: [0.08, 0.35] as const,
  /** Marketing money is easier to give than lower fees; at most this times the first offer (EU rules / elsewhere). */
  marketingEase: 2,
  marketingMax: { eu: 1.4, other: 2 },
  /** One flight a week less in the minimum costs the airport this share. */
  flightCost: 0.08,
  /** Promising more flights: how many a week, and what that adds. */
  moreFlights: 3,
  moreRoom: 0.12,
} as const;

export const GROWTH = {
  from: 1995,
  /** Passengers a year (both ways) from which an airport talks about growth deals. */
  minPax: 40_000,
  /** Weeks of the last year the airline must have flown there: growth is measured against a whole year. */
  weeks: 48,
  /** Growth promised a year, and years. */
  steps: [0.03, 0.08, 0.15, 0.3] as const,
  years: [2, 3, 5] as const,
  /** Rebate on the airport's charges when the promise is kept: from … to by how much the airport wants it. */
  rebate: [0.01, 0.16] as const,
  opening: 0.45,
  /** An airport this full has no reason to pay for growth. */
  full: 0.93,
  /** What makes an airport want the deal (added up to 0…1). */
  eager: { base: 0.08, growth: 0.4, growthFull: 0.3, years: 0.12, big: 0.2, bigShare: 0.3, spare: 0.15, small: 0.12, tight: -0.15, slump: 0.15, luck: 0.08 },
  /** One step easier: this share of the promised growth. */
  easier: 0.75,
  /** Traffic below this share of today's: the airport ends the deal. */
  endBelow: 0.85,
  /** After an ended or refused deal, ask again after. */
  againDays: 180,
} as const;
