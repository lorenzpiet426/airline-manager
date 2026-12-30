// Used-aircraft auctions (2026-12-30). How they really work (docs/DATA_SOURCES.md "Used-aircraft auctions"):
//  - a bankrupt airline's own aircraft go to auction with a first offer others must beat (Spirit Airlines 2026: 27 Airbus,
//    first offer US$ 630 m, eight groups bid, sold for US$ 668 m; 20 more with a first offer of US$ 533.5 m);
//  - results spread widely: Jet Airways' Boeing 777s brought 1.6 times their reserve in 2026, six of Ravn Air's Dash 8s
//    found no buyer in 2020 and went later for less than half of what was asked;
//  - leasing companies collect secret bids until a date; aircraft are sold "as is, where is".
// All numbers below are modelled.
import type { AircraftCategory } from './aircraft';

/** What an inspection can find. */
export const FINDINGS = ['engines', 'records', 'corrosion', 'gear', 'parts'] as const;
export type Finding = (typeof FINDINGS)[number];

export const AUCTIONS = {
  /** Secret-bid sales by lessors and airlines a month in a normal market. */
  perMonth: 1,
  /** At most this many sales at once. */
  maxOpen: 10,
  /** Days a secret-bid sale stays open: from … to. */
  sealedDays: [28, 49] as const,
  /** Days from an airline's end to the auction of its aircraft (then the next Monday). */
  failedDays: [35, 63] as const,
  /** The room is open for this many days (weekly games: until the week goes on). */
  liveDays: 2,
  /** A closed airline owned this share of its aircraft (the others go back to their lessors): from … to. */
  ownedShare: [0.2, 0.5] as const,
  /** Sales per failed airline at most; two when it only shrinks in court. */
  lotsPerAirline: 4,
  /** Airlines with fewer aircraft than this: no auction worth reporting. */
  minFleet: 5,
  /** Smaller aircraft than this are sold privately (US$ each). */
  minValueUsd: 1_500_000,
  /** Aircraft per sale: [up to this chance, number]. */
  lotSizes: [[0.55, 1], [0.8, 2], [0.93, 3], [1, 4]] as readonly (readonly [number, number])[],

  /** The first offer (or the seller's minimum), share of the market value less most of the repairs: from … to. */
  floor: [0.66, 0.8] as const,
  /** What other bidders pay at most, share of the value: middle and spread (as they stand, aircraft sell below the market). */
  bidder: { mid: 0.88, spread: 0.2 },
  /** Bidders: from … to; one more in a tight market, fewer when many aircraft are parked. */
  bidders: [2, 5] as const,
  /** Professionals inspect: this much of the repairs is in their price. */
  bidderKnows: 0.85,
  /** A secret bid stays a little below what the bidder would pay at most: from … to. */
  shade: [0.92, 0.99] as const,
  /** A raise: share of the first offer. A jump is this many raises and makes nervous bidders give up this much earlier. */
  step: 0.025,
  jumpSteps: 3,
  jumpScare: 0.04,

  /** Paid with a secret bid or a limit; back when somebody else wins. */
  deposit: 0.1,
  /** Inspection: price for the first aircraft (2025 US$), each further one half; days it takes. */
  inspectUsd: { turboprop: 40_000, regional: 55_000, narrowbody: 75_000, widebody: 140_000 } as Record<AircraftCategory, number>,
  inspectDays: 9,
  /** Chances: nothing wrong; heavy check just done (worth a little more). Otherwise one or two findings. */
  clean: 0.3,
  fresh: 0.15,
  second: 0.35,
  freshWorth: 0.03,
  /** Repair cost per aircraft, share of the price of a new one: from … to (never more than half its value in all). */
  repair: {
    engines: [0.025, 0.06],
    records: [0.006, 0.02],
    corrosion: [0.006, 0.018],
    gear: [0.005, 0.01],
    parts: [0.004, 0.02],
  } as Record<Finding, readonly [number, number]>,
  repairMost: 0.5,
  /** What to expect without an inspection (share of the value), for advice. */
  repairUsual: 0.09,
  /** Extra days before it flies, per finding. */
  repairDays: 14,

  /** Selling your own: the auction house's fee, days until the bids are opened, days before trying again; not within a
   * year of buying it (buyers know what you paid). */
  sellFee: 0.03,
  sellDays: 35,
  sellAgainDays: 60,
  sellAfterDays: 365,
  /** The head of fleet's highest price: this share of what it is worth, off by this much per missing star. */
  advise: 0.97,
  adviseError: 0.025,
} as const;

/** Companies that buy aircraft for their parts (names used as facts only; years from their own histories). */
export const BREAKERS: readonly { name: string; from: number }[] = [
  { name: 'GA Telesis', from: 2002 },
  { name: 'AerSale', from: 2008 },
  { name: 'AAR', from: 1955 },
  { name: 'Unical Aviation', from: 1990 },
];
