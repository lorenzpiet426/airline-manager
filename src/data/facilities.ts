// What an airline runs itself at its stations (2026-12-29, step 3 of the own airports), 2025 USD: ground handling, the way of
// connecting passengers and bags, a cargo centre, and its hangar for others. Prices modelled; what shaped them: 41 % of
// mishandled bags go wrong on connections, about $ 260 each, in Europe 12 per 1,000 passengers (SITA 2025/2026); Finnair's
// cargo terminal € 80 m for 450,000 t a year, dnata's in Sydney A$ 32 m for 60,000 t; EU airports open to own handling
// since 1998 (directive 96/67/EC).
export const FACILITY_KINDS = ['handling', 'transferTeam', 'transferSystem', 'cargo'] as const;
export type FacilityKind = (typeof FACILITY_KINDS)[number];

export const HANDLING = {
  /** Equipment: loaders, tugs, steps. */
  baseUsd: 1.5e6,
  perStandUsd: 0.6e6,
  months: 6,
  lifeYears: 10,
  /** Staff and equipment for the busiest moment, per aircraft at once and year (at average European wages). */
  fixedPerStandYear: 0.75e6,
  /** Managers, training, licence, however small. */
  fixedYear: 1.2e6,
  /** What a flight costs on top, of a handling company's price. */
  variable: 0.62,
  /** Fewer delays the airline causes itself (boarding, loading) at that station. */
  delays: 0.88,
  /** Other airlines' flights: margin of the price, at most this share of your own flights and of theirs. */
  priceUsd: 1_900,
  othersMargin: 0.12,
  othersOfOwn: 0.8,
  othersOfTheirs: 0.15,
  euFrom: 1998,
} as const;

/** Per connecting passenger: running cost, saved bag costs; minutes off the connecting time; missed connections left. */
export const TRANSFER = {
  transferTeam: { baseUsd: 1e6, perPaxUsd: 0, months: 3, lifeYears: 5, runPerPax: 0.9, bagsPerPax: 0.9, fasterMin: 0, missed: 0.75 },
  transferSystem: { baseUsd: 15e6, perPaxUsd: 25, months: 24, lifeYears: 20, runPerPax: 0.8, bagsPerPax: 1.8, fasterMin: 5, missed: 0.55 },
} as const;
/** No connection is planned shorter than this. */
export const SHORTEST_MCT = 20;
/** Connecting passengers a week before a team, and before a sorting system, makes sense to an airport. */
export const TRANSFER_MIN_PAX = { transferTeam: 500, transferSystem: 5_000 } as const;

export const CARGO_SIZES = [50, 150, 400] as const;
export type CargoSize = (typeof CARGO_SIZES)[number];
export const CARGO_CENTRE = {
  usd: { 50: 18e6, 150: 42e6, 400: 90e6 } as Record<CargoSize, number>,
  months: 24,
  lifeYears: 30,
  /** Running it, per thousand tonnes it can handle and year. */
  runPerKt: 25_000,
  /** Off the handling of your own freight at this end, and better rates (cooled rooms: medicine, fresh food). */
  saves: 0.45,
  rate: 0.02,
  /** Others' freight: margin per tonne, at most this share of the airport's other freight. */
  othersPerTonne: 45,
  othersShare: 0.15,
  /** Own freight an airport wants to see first: share of what the hall can take. */
  minOwn: 0.05,
} as const;

/** Free hangar bays for other airlines: margin per bay and day, how many are filled in winter and summer. */
export const HANGAR_OTHERS = { perBayDay: { narrow: 5_500, wide: 10_000 }, winter: 0.8, summer: 0.45 } as const;

/** Customers come little by little. */
export const OTHERS_RAMP_MONTHS = 24;
export const FACILITY_FIRST_PAYMENT = 0.3;
/** What is left of the value when it is given up. */
export const FACILITY_RESALE: Record<FacilityKind, number> = { handling: 0.5, transferTeam: 0, transferSystem: 0.1, cargo: 0.6 };
