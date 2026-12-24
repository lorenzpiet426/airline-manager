// The yearly forecast and what follows from it (2026-12-24). Listed airlines publish a range for the year's result with
// the annual report, confirm or change it each quarter, and have to warn the market when it can't be met. Yardsticks:
// Lufthansa 2024 aimed at € 2.2 bn, cut to 1.4–1.8 bn in July (≈ 1.6 points of margin) and the shares lost 2–4 % that
// day; its quarters made −11, +7, +12 and +5 % margin on 20, 27, 28 and 25 % of the year's revenue (4.4 % over the
// year). Delta 2024: 4.5, 13.6, 8.9 and 11 % (9.7 %). Sources in docs/DATA_SOURCES.md; points and shares are modelled.

export type Stance = 'cautious' | 'agreed' | 'ambitious';
export const STANCES: readonly Stance[] = ['cautious', 'agreed', 'ambitious'];

export const OUTLOOK = {
  /** Full months of accounts finance needs for a forecast, and how long the CEO has to decide. */
  minMonths: 3,
  decideDays: 14,
  /** Half the width of the range over a whole year (share of revenue), more with fewer stars; it narrows with the
   * months left, but never below the floor. */
  width: 0.012,
  widthPerStar: 0.002,
  widthFloor: 0.004,
  /** Wider for airlines that change fast (doubled in a year, or no year of accounts yet: this much more): measured on
   * simulated young airlines, the best estimate in spring is 3–9 points of margin off. */
  widthGrowth: 0.045,
  /** Finance leaves a forecast alone until its estimate is this many half-widths outside the range. */
  patience: 0.5,
  /** How far finance's estimate can be off (margin, one standard deviation per missing star; 5 stars still a little). */
  noise: 0.004,
  /** The CEO's stance moves the range by this many half-widths. */
  shift: { cautious: -1, agreed: 0, ambitious: 1 },
  keep: 8,
} as const;

/** Share price: moved by this × the change in the expected margin, at most `max` a day. */
export const MARKET = {
  perMargin: 2,
  max: 0.1,
  /** On the day of the results the price closes this share of the gap to what the shares are now worth. */
  resultsGap: 0.25,
  /** Between reports the market only guesses: the weekly step towards the value (private airlines: PRICE_ADJUST). */
  weekly: 0.12,
  /** A forecast's effect on the price fades by this share a week, as real figures replace it. */
  fade: 0.05,
} as const;

/** How far the market and the owners believe the forecasts (0–100). */
export const TRUST = { start: 60, met: 8, beaten: 5, missed: -12, missedKept: -20, lowered: -6, raised: 3 } as const;
/** The board's confidence: small steps next to its own targets. */
export const OUTLOOK_POINTS = { met: 2, beaten: 3, missed: -4, missedKept: -7, lowered: -2, cautious: -1, ambitious: 1 } as const;

/** Real companies' seasons: each quarter's share of the year's revenue and its margin against the year's. */
export const QUARTERS = {
  europe: { share: [0.2, 0.265, 0.29, 0.245], margin: [-0.13, 0.025, 0.08, 0.0] },
  other: { share: [0.23, 0.265, 0.26, 0.245], margin: [-0.045, 0.03, 0.005, 0.005] },
} as const;
/** Listed rivals shown in a report. */
export const RIVALS_SHOWN = 5;
