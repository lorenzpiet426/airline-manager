// Onboard product (2026-12-13): Wi-Fi, entertainment, meals and drinks, amenity kits and bedding. Modelled from public
// figures (sources in docs/DATA_SOURCES.md "Onboard product"):
// - Wi-Fi: Gogo/Panasonic/Viasat/Inmarsat GX fittings US$ 0.2–0.5 m per narrow-body, 0.4–1 m per wide-body, 100–350 kg
//   (older Ku systems heavier); Starlink (from 2023) about 70 kg, cheaper to fit and to run; airlines' paid Wi-Fi is
//   bought by 5–20 % of passengers at US$ 5–25 (more on long flights).
// - Seat-back screens: about US$ 3,000–5,000 a seat to fit, 3–6 kg a seat with boxes and wiring; streaming to own
//   devices about US$ 100–150 k an aircraft and a few tens of kg (United, Air Canada, Lufthansa Group short-haul).
// - Extra weight costs roughly 3–4 % of itself in fuel per hour flown.
// - Catering per passenger: buy-on-board about US$ 0.5 to the airline, a short-haul snack 2–4, an economy hot meal 6–15,
//   business 40–120, first 100–300 (airline cost disclosures and catering-industry reports).
// Points are rating points like the seat score (cabins.ts): what passengers notice compared with what they expect
// from that kind of airline.

export type WifiLevel = 'none' | 'paid' | 'free';
export type WifiTech = 'ku' | 'ka' | 'leo';
export type IfeLevel = 'none' | 'stream' | 'seatback';
export type MealLevel = 'bob' | 'snack' | 'meal' | 'premium';
export type KitLevel = 'none' | 'standard' | 'premium';
export type Band = 'short' | 'medium' | 'long';

export const WIFI_LEVELS: readonly WifiLevel[] = ['none', 'paid', 'free'];
export const IFE_LEVELS: readonly IfeLevel[] = ['none', 'stream', 'seatback'];
export const MEAL_LEVELS: readonly MealLevel[] = ['bob', 'snack', 'meal', 'premium'];
export const KIT_LEVELS: readonly KitLevel[] = ['none', 'standard', 'premium'];
export const BANDS: readonly Band[] = ['short', 'medium', 'long'];

/** Flight length bands (km): short < 1,500, medium < 4,000, long above. */
export const bandOf = (km: number): Band => (km < 1500 ? 'short' : km < 4000 ? 'medium' : 'long');

/** Wi-Fi technology available from these years (the newest is fitted). */
export const WIFI_TECH_FROM: Record<WifiTech, number> = { ku: 2010, ka: 2016, leo: 2023 };
export const WIFI = {
  /** Fitting cost (US$ 2025) by size. */
  install: { turboprop: 0, regional: 200_000, narrowbody: 250_000, widebody: 450_000 },
  techCost: { ku: 1.4, ka: 1, leo: 0.6 } as Record<WifiTech, number>,
  weightKg: { ku: 300, ka: 160, leo: 70 } as Record<WifiTech, number>,
  /** Connection fees a month (US$ 2025). */
  monthly: { turboprop: 0, regional: 4_000, narrowbody: 6_000, widebody: 12_000 },
  monthlyTech: { ku: 1.1, ka: 1, leo: 0.8 } as Record<WifiTech, number>,
  /** Free Wi-Fi: more people use it, more data. */
  freeFactor: 1.4,
  /** Quality of the connection (scales the points). */
  quality: { ku: 0.6, ka: 0.8, leo: 1 } as Record<WifiTech, number>,
  /** Paid Wi-Fi: share of passengers buying × price (t = 0 short … 1 long haul). */
  takeRate: (t: number) => 0.06 + 0.12 * t,
  priceUsd: (t: number) => 7 + 13 * t,
  shopDays: 3,
};
export const IFE = {
  seatback: { installPerSeat: 4_000, kgPerSeat: 4.5, monthlyPerSeat: 25, shopDays: { narrow: 8, wide: 12 } },
  stream: { install: 120_000, kg: 30, monthly: 3_000, shopDays: 2 },
  /** Seat-back screens possible from, streaming from. */
  seatbackFrom: 1988,
  streamFrom: 2012,
};
/** Fuel for extra weight: kg of fuel per kg carried per block hour. */
export const FUEL_PER_KG_HOUR = 0.035;
/** Fitting costs are written off over this many years. */
export const ONBOARD_YEARS = 6;

/** Cost of each meal level (US$ 2025 per passenger) by class; t = 0 short … 1 long haul. */
export function mealCostUsd(cls: 'Y' | 'W' | 'J' | 'F', level: MealLevel, t: number): number {
  const y = { bob: 0.5, snack: 2.5 + 1.5 * t, meal: 8 + 7 * t, premium: 15 + 13 * t };
  const w = { bob: 0.5, snack: 4 + 2 * t, meal: 12 + 12 * t, premium: 20 + 20 * t };
  const j = { bob: 0.5, snack: 12 + 8 * t, meal: 35 + 55 * t, premium: 70 + 110 * t };
  const f = { bob: 0.5, snack: 25, meal: 60 + 90 * t, premium: 110 + 230 * t };
  return { Y: y, W: w, J: j, F: f }[cls][level];
}
/** Kits and bedding (US$ 2025 per passenger, long flights). */
export const KIT_COST_USD: Record<'J' | 'F', Record<KitLevel, number>> = { J: { none: 0, standard: 22, premium: 55 }, F: { none: 0, standard: 50, premium: 140 } };

/** Points (vs. none) by part; t = 0 short … 1 long haul. */
export const POINTS = {
  wifi: { paid: (t: number) => 2 + 4 * t, free: (t: number) => 4 + 7 * t },
  ife: {
    stream: (t: number) => 1 + 3 * t,
    seatback: (t: number, premium: boolean) => (premium ? 1 + 10 * t : 1.5 + 8 * t),
  },
  /** Per meal level step. */
  meal: (t: number, premium: boolean) => (premium ? 3 + 5 * t : 2 + 3 * t),
  /** Per kit level step (only matters on long, overnight flights). */
  kit: (t: number) => 6 * t,
  /** Less than expected counts this many times as much as more (2026-12-13 play-test: managers cut long-haul meals). */
  belowFactor: 1.6,
  /** Extra points lost without a hot meal on a long flight where one is expected. */
  noMealLong: 6,
  /** Business travellers notice the product more. */
  businessFactor: 1.4,
  /** Share of extra points that low-cost airlines' leisure travellers count when they book. */
  priceFirst: 0.4,
  /** Rating points → appeal: like a seat (1 + k × points / 100). */
  appealK: 0.8,
};

/** Service leaders' product (Skytrax top 20): points over a typical airline of their kind by rank. */
export const leaderProduct = (rank: number, t: number): number => (rank < 5 ? 3 + 5 * t : rank < 10 ? 2 + 4 * t : 1 + 3 * t);
