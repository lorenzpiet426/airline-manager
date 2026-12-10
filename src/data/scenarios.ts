// Goal scenarios (Phase 13.1): rescues of real airlines at their real crisis moments, build-up goals for start-ups,
// and a sandbox. Each goal has bronze / silver / gold levels; the medal at the deadline is the lowest level reached by
// every goal (a failed "survive" means no medal). The game goes on afterwards.

export type GoalMetric =
  /** Still flying (not bankrupt, not dismissed). */
  | 'survive'
  /** Profit margin of the last 12 complete months (per cent). */
  | 'margin'
  /** Routes from the hub longer than 4,000 km. */
  | 'longHaul'
  /** Passengers changing planes at the hub last week. */
  | 'transfers'
  /** Aircraft in service. */
  | 'fleet'
  /** Routes flown. */
  | 'routes'
  /** Departures a week from airports in the hub country, compared with the biggest low-cost rival there (per cent). */
  | 'countryShare';

export interface Goal {
  metric: GoalMetric;
  /** Bronze, silver and gold levels (for "survive": unused). */
  levels: [number, number, number];
}

export interface GoalScenario {
  id: string;
  kind: 'rescue' | 'buildup' | 'sandbox';
  /** Rescues: the real airline (a key of TAKEOVERS) and the start year (games start on 1 January). */
  realId?: string;
  startYear?: number;
  /** Years until the deadline (none for the sandbox). */
  years?: number;
  goals: Goal[];
  /** Build-ups: the business model the start-up must use, and whether the hub must be a small or medium airport. */
  model?: 'network' | 'lowcost' | 'regional';
  smallHub?: boolean;
  /** Rescues: cash at the start in today's euros (crisis cash, lower than a healthy airline's). */
  cashEur?: number;
}

export const GOAL_SCENARIOS: readonly GoalScenario[] = [
  // Austrian in 2008: losses of about €430 m that year, sold to Lufthansa in 2009 (Wikipedia, annual reports).
  { id: 'austrian2008', kind: 'rescue', realId: 'AUA', startYear: 2008, years: 3, cashEur: 250_000_000,
    goals: [{ metric: 'survive', levels: [0, 0, 0] }, { metric: 'margin', levels: [-3, 0, 4] }] },
  // Swissair in 2001: the "Hunter strategy" debts, grounded on 2 October 2001.
  { id: 'swissair2001', kind: 'rescue', realId: 'Q694098', startYear: 2001, years: 3, cashEur: 900_000_000,
    goals: [{ metric: 'survive', levels: [0, 0, 0] }, { metric: 'margin', levels: [-2, 1, 4] }] },
  // Alitalia in 2008: loss-making for years, bankrupt in August 2008, relaunched as CAI in 2009.
  { id: 'alitalia2008', kind: 'rescue', realId: 'Q153975', startYear: 2008, years: 3, cashEur: 700_000_000,
    goals: [{ metric: 'survive', levels: [0, 0, 0] }, { metric: 'margin', levels: [-4, 0, 3] }] },
  // Malév in 2011: state-owned, EU state-aid ruling in January 2012, stopped flying on 3 February 2012.
  { id: 'malev2011', kind: 'rescue', realId: 'Q208372', startYear: 2011, years: 3, cashEur: 40_000_000,
    goals: [{ metric: 'survive', levels: [0, 0, 0] }, { metric: 'margin', levels: [-3, 0, 3] }] },
  // Build-ups (any hub and start year).
  { id: 'longHaulHub', kind: 'buildup', years: 10, model: 'network',
    goals: [{ metric: 'survive', levels: [0, 0, 0] }, { metric: 'longHaul', levels: [4, 8, 12] }, { metric: 'transfers', levels: [2000, 5000, 10000] }, { metric: 'margin', levels: [-2, 2, 5] }] },
  { id: 'lowCostLeader', kind: 'buildup', years: 8, model: 'lowcost',
    goals: [{ metric: 'survive', levels: [0, 0, 0] }, { metric: 'countryShare', levels: [50, 80, 100] }, { metric: 'margin', levels: [0, 5, 10] }] },
  { id: 'regionalSmall', kind: 'buildup', years: 3, model: 'regional', smallHub: true,
    goals: [{ metric: 'survive', levels: [0, 0, 0] }, { metric: 'routes', levels: [4, 6, 8] }, { metric: 'margin', levels: [0, 5, 10] }] },
  { id: 'sandbox', kind: 'sandbox', goals: [] },
];

export const goalScenario = (id: string) => GOAL_SCENARIOS.find((s) => s.id === id);

/** Sandbox: capital at the start (today's euros) and the cash it never falls below (topped up by the "owners"). */
export const SANDBOX = { capitalEur: 10_000_000_000, floorEur: 1_000_000_000 };
