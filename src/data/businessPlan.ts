// The CEO's business plan (2026-12-27): up to three measurable goals for the next one to three years, as airlines publish
// them (Wizz Air "500 aircraft by 2030", Turkish Airlines' ten-year plan, ITA's industrial plan). Steps per year are modelled on how fast real
// airlines grow: young ones double in a few years, established network airlines add a few per cent a year.

export type PlanGoalKind = 'fleet' | 'destinations' | 'longHaul' | 'hubShare' | 'margin' | 'bases';
export const PLAN_GOALS: readonly PlanGoalKind[] = ['fleet', 'destinations', 'longHaul', 'hubShare', 'margin', 'bases'];
/** Goals that need more flying. */
export const GROWTH_GOALS: readonly PlanGoalKind[] = ['fleet', 'destinations', 'longHaul', 'hubShare', 'bases'];

export const BUSINESS_PLAN = {
  maxGoals: 3,
  years: [1, 2, 3] as const,
  /** Routes longer than this count as long-haul (km). */
  longHaulKm: 4000,
  /** Usable range (90 % of the type's) from which an aircraft can fly some of them at all. */
  someLongHaulKm: 4400,
  /** Ahead or behind the straight line from the start to the target by this share of the way. */
  ahead: 0.1,
  behind: 0.15,
  /** Nobody is called behind in the first part of the plan: aircraft and crews take months. */
  grace: 0.2,
  /** How far heads of department lean towards the plan when the CEO gave them no direction of their own (0–1). */
  lean: 0.6,
  /** Growth the plan asks for: accepted from this share of an aircraft's weekly cost (usually 25 %, FLEET_PLAN). */
  minGainShare: 0.1,
  /** A new long-haul route counts for this much more of its revenue when the heads rank destinations. */
  longHaulBonus: 0.06,
  /** The same for an airport not flown to yet from any station (goal: destinations). */
  newPlaceBonus: 0.06,
  /** Aircraft on their way for growth at the same time: at least one, else this share of the fleet. */
  comingShare: 0.25,
  /** New destinations a year at most (share of the network) even when the plan asks for more. */
  maxNewRoutes: 0.4,
  /** Board points when the plan ends: all goals reached, at least half, fewer; dropping it early. */
  points: { all: 5, half: 2, missed: -3, dropped: -2 },
  /** Changing the plan within this many days after setting it costs nothing. */
  freeChangeDays: 60,
} as const;

export type Ambition = 'careful' | 'normal' | 'ambitious';
export const AMBITION_FACTOR: Readonly<Record<Ambition, number>> = { careful: 0.6, normal: 1, ambitious: 1.6 };

/** What a well-run airline of this size adds in a year (`from` = its value today). */
export function normalStep(kind: PlanGoalKind, from: number): number {
  switch (kind) {
    case 'fleet':
      return from < 5 ? 2 : from * (from < 20 ? 0.25 : from < 60 ? 0.12 : 0.06);
    case 'destinations':
      return from < 15 ? 5 : from * (from < 50 ? 0.15 : 0.06);
    case 'longHaul':
      return from < 10 ? 2 : from * 0.1;
    case 'hubShare':
      return from < 10 ? 3 : from < 40 ? 2 : 1;
    case 'margin':
      return from < 0 ? 4 : from < 5 ? 2 : 1;
    case 'bases':
      return 0.7;
  }
}
/** The highest margin worth promising: the best real airlines earn 10–20 %, most 3–8 %. */
export const MARGIN_CAP = 15;
