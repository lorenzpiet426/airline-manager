// What an own lounge can offer (2026-12-26, product redesign step 4). Real figures behind the prices: about $1,400–1,800 a
// square foot for a modest American lounge, $2,900 for United's new one in Seattle, renovating one easily $20 m; per seat
// and per room they are modelled.
export type LoungeFeature = 'dining' | 'showers' | 'rest' | 'spa' | 'terrace' | 'family';
export const LOUNGE_FEATURES: readonly LoungeFeature[] = ['dining', 'showers', 'rest', 'spa', 'terrace', 'family'];
/** Building (once, and per seat), running per seat and year, per visitor (US$ 2025), and what guests give for it. */
export const LOUNGE_FEATURE: Record<LoungeFeature, { baseUsd: number; perSeatUsd: number; runPerSeat: number; visitorUsd: number; points: number }> = {
  dining: { baseUsd: 400_000, perSeatUsd: 2_500, runPerSeat: 600, visitorUsd: 4, points: 2.2 },
  showers: { baseUsd: 250_000, perSeatUsd: 900, runPerSeat: 220, visitorUsd: 0.8, points: 1.1 },
  rest: { baseUsd: 100_000, perSeatUsd: 1_100, runPerSeat: 120, visitorUsd: 0, points: 0.8 },
  spa: { baseUsd: 500_000, perSeatUsd: 1_800, runPerSeat: 650, visitorUsd: 1.5, points: 0.9 },
  terrace: { baseUsd: 300_000, perSeatUsd: 1_500, runPerSeat: 60, visitorUsd: 0, points: 0.8 },
  family: { baseUsd: 60_000, perSeatUsd: 300, runPerSeat: 90, visitorUsd: 0, points: 0.4 },
};
export const LOUNGE_AGE = { freshYears: 7, perYear: 0.5, max: 4 };
/** Rebuilding: closed for some months; the seats that stay cost this share of a new one. */
export const LOUNGE_REBUILD = { months: 3, refreshShare: 0.35, extra: 1.1 };
/** An own lounge away from the bases needs this many premium guests leaving there a week. */
export const LOUNGE_AWAY_MIN = 250;
