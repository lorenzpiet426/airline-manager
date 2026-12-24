// Yearly goals and budgets for the heads of department (2026-12-23), as airlines agree them each autumn: every head hands
// in a goal for the coming calendar year, the CEO accepts it, asks for more or settles for less, and part of the
// salary depends on it. Goals are measured against the same months of the year before, corrected for what nobody in the
// department decides (fuel price, demand in the market, inflation). Shares and amounts are modelled on published
// remuneration reports of European airlines (variable pay of managers below the board: roughly 10–40 % of salary).
import type { Department } from './managers';

export type GoalKind = 'routeMargin' | 'rask' | 'charter' | 'cargoPerFlight' | 'aircraftCost' | 'brand' | 'maintPerHour' | 'onTime' | 'crewPerHour' | 'margin' | 'crewShare' | 'safety';
export type Ambition = 'safe' | 'agreed' | 'stretch';
export const AMBITIONS: readonly Ambition[] = ['safe', 'agreed', 'stretch'];

export interface GoalRule {
  kind: GoalKind;
  /** Higher is better. */
  up: boolean;
  /** 'rel': the step is a share of last year's figure; 'abs': points (0.01 = one percentage point; brand in points). */
  scale: 'rel' | 'abs';
  /** A year's normal improvement: a head who beats last year by this much did well. Also the measure for scoring. */
  step: number;
}
export const GOALS: Readonly<Record<Department, GoalRule>> = {
  network: { kind: 'routeMargin', up: true, scale: 'abs', step: 0.02 },
  revenue: { kind: 'rask', up: true, scale: 'rel', step: 0.03 },
  charter: { kind: 'charter', up: true, scale: 'rel', step: 0.15 },
  cargo: { kind: 'cargoPerFlight', up: true, scale: 'rel', step: 0.06 },
  fleet: { kind: 'aircraftCost', up: false, scale: 'rel', step: 0.04 },
  product: { kind: 'brand', up: true, scale: 'abs', step: 1.5 },
  maintenance: { kind: 'maintPerHour', up: false, scale: 'rel', step: 0.04 },
  operations: { kind: 'onTime', up: true, scale: 'abs', step: 0.02 },
  // The chief pilot answers for how well crews are used, HR for what they cost the airline (since 2026-12-24).
  flightops: { kind: 'crewPerHour', up: false, scale: 'rel', step: 0.03 },
  hr: { kind: 'crewShare', up: false, scale: 'abs', step: 0.005 },
  safety: { kind: 'safety', up: true, scale: 'abs', step: 3 },
  finance: { kind: 'margin', up: true, scale: 'abs', step: 0.02 },
};

/** The rule of a goal: HR's goals agreed before 2026-12-24 were the crew cost per flight hour. */
export const ruleOf = (g: { dept: Department; kind?: GoalKind }): GoalRule => (g.dept === 'hr' && !g.kind ? GOALS.flightops : GOALS[g.dept]);

export const BUDGET = {
  /** Heads hand in their goals (month 0–11, day), the CEO approves by, else they count as they stand. */
  proposed: { month: 9, day: 15 },
  approved: { month: 11, day: 15 },
  /** Months of accounts needed for a first budget. */
  minMonths: 4,
  /** How far an ambition moves the head's own goal, in steps. */
  shift: { safe: -0.6, agreed: 0, stretch: 0.8 } as Readonly<Record<Ambition, number>>,
  /** Bonus at a goal exactly met, as a share of the yearly salary (times the score, up to 1.5). */
  bonus: { safe: 0.1, agreed: 0.2, stretch: 0.35 } as Readonly<Record<Ambition, number>>,
  /** How much they put into it: factor on the errors in their judgement. */
  focus: { safe: 1.06, agreed: 1, stretch: 0.93 } as Readonly<Record<Ambition, number>>,
  /** Steps between a goal met (score 1) and a score of 0. */
  scoreSteps: 3,
  scoreMax: 1.5,
  /** From this score there is a bonus; below `missed` it was a bad year. */
  bonusFrom: 0.5,
  missed: 0.3,
  /** Months in office before a head is judged. */
  minTenure: 6,
  /** A formal warning: effort, unrest, how long it stands, and the shorter severance if the goals stay out of reach. */
  warning: { focus: 0.9, restless: 1.6, days: 365, severanceMonths: 3, graceDays: 90 },
  /** Chance of leaving after a good or a bad year (factor). */
  restless: { good: 0.6, bad: 1.5 },
} as const;

/** Goals measured in money. */
export const MONEY_GOALS: ReadonlySet<GoalKind> = new Set(['rask', 'charter', 'cargoPerFlight', 'aircraftCost', 'maintPerHour', 'crewPerHour']);
