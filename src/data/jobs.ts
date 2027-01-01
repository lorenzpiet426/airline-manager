// The career ladder (2027-01-01): real airlines that hire the player as CEO once their record is good enough. Fleet, order
// book, routes, alliance and sister companies come from the game's data on the airline; what open data doesn't say is
// here. Revenue and operating margin: annual reports and press releases named in docs/DATA_SOURCES.md ("Career
// ladder"); owners rounded; ratings, lounge seats and `legacy` are modelled. Kept are airlines whose first months in the
// game come out close to those figures; small airlines on thin routes (Croatia Airlines, airBaltic, Fiji Airways …) lost
// far more than they do in reality and were left out.

export type Rung = 1 | 2 | 3 | 4;

export interface JobAirline {
  /** The real airline's id in airlines.json. */
  id: string;
  rung: Rung;
  hubId: string;
  /** Revenue (euro) and operating margin of the year `fy` (margin missing: not confirmed). */
  revenueEur: number;
  margin?: number;
  fy: string;
  /** The biggest shareholder, and their share where the rest is on the stock exchange. */
  owner: 'group' | 'state' | 'public';
  ownerName: string;
  stake?: number;
  /** What lenders think of whoever stands behind it. */
  rating: string;
  /** Seats in its own lounges at the hub. */
  lounge: number;
  /** Costs beyond the game's model as a share of revenue: older agreements, bigger head offices. Fitted so that a calm
   * year comes out as far above the real margin as it does for Austrian. */
  legacy?: number;
  /** The group's frequent-flyer programme. */
  loyalty?: string;
}

const LH = { owner: 'group', ownerName: 'Lufthansa Group', rating: 'BBB', loyalty: 'Miles & More' } as const;
const IAG = { owner: 'group', ownerName: 'International Airlines Group', rating: 'BBB' } as const;

export const JOB_AIRLINES: readonly JobAirline[] = [
  // ─── 1: smaller airlines ───
  { id: 'ICE', rung: 1, hubId: 'BIKF', revenueEur: 1_450e6, margin: -0.01, fy: '2024', owner: 'public', ownerName: '', rating: 'BB', lounge: 250 },
  { id: 'BEL', rung: 1, hubId: 'EBBR', revenueEur: 1_544e6, margin: 0.038, fy: '2024', lounge: 400, ...LH },
  { id: 'AEA', rung: 1, hubId: 'LEMD', revenueEur: 2_900e6, margin: 0.04, fy: '2024', owner: 'group', ownerName: 'Globalia', rating: 'BB', lounge: 250 },
  { id: 'ELY', rung: 1, hubId: 'LLBG', revenueEur: 3_170e6, margin: 0.225, fy: '2024', owner: 'public', ownerName: '', rating: 'BB', lounge: 400 },
  // ─── 2: national airlines ───
  { id: 'FIN', rung: 2, hubId: 'EFHK', revenueEur: 3_070e6, margin: 0.05, fy: '2024', owner: 'state', ownerName: 'Republic of Finland', stake: 0.56, rating: 'BBB', lounge: 400 },
  { id: 'EIN', rung: 2, hubId: 'EIDW', revenueEur: 2_380e6, margin: 0.086, fy: '2024', lounge: 300, legacy: 0.06, ...IAG },
  { id: 'VIR', rung: 2, hubId: 'EGLL', revenueEur: 3_900e6, margin: 0.07, fy: '2024', owner: 'group', ownerName: 'Virgin Group', rating: 'BB', lounge: 300 },
  // ─── 3: big networks ───
  { id: 'SWR', rung: 3, hubId: 'LSZH', revenueEur: 6_472e6, margin: 0.124, fy: '2024', lounge: 1_000, ...LH },
  { id: 'TAP', rung: 3, hubId: 'LPPT', revenueEur: 4_240e6, margin: 0.09, fy: '2024', owner: 'state', ownerName: 'Portuguese Republic', rating: 'BB', lounge: 400, legacy: 0.02 },
  { id: 'LOT', rung: 3, hubId: 'EPWA', revenueEur: 2_400e6, margin: 0.081, fy: '2024', owner: 'state', ownerName: 'Republic of Poland', rating: 'BBB', lounge: 300 },
  { id: 'AEE', rung: 3, hubId: 'LGAV', revenueEur: 1_777e6, margin: 0.128, fy: '2024', owner: 'public', ownerName: '', rating: 'BB', lounge: 300 },
  { id: 'SAS', rung: 3, hubId: 'EKCH', revenueEur: 4_400e6, fy: '2024/25', owner: 'group', ownerName: 'Air France-KLM', rating: 'BB', lounge: 500 },
  { id: 'CAL', rung: 3, hubId: 'RCTP', revenueEur: 5_900e6, margin: 0.09, fy: '2024', owner: 'public', ownerName: '', rating: 'BBB', lounge: 500 },
  // ─── 4: the biggest ───
  { id: 'IBE', rung: 4, hubId: 'LEMD', revenueEur: 7_550e6, margin: 0.136, fy: '2024', lounge: 1_200, ...IAG },
  { id: 'KLM', rung: 4, hubId: 'EHAM', revenueEur: 12_700e6, margin: 0.033, fy: '2024', owner: 'group', ownerName: 'Air France-KLM', rating: 'BBB', lounge: 1_500, legacy: 0.08, loyalty: 'Flying Blue' },
];
/** Austrian has its own scenario (takeovers.ts). */
export const AUSTRIAN_RUNG: Rung = 2;
export const AUSTRIAN = { revenueEur: 2_457e6, margin: 0.031, fy: '2024' } as const;

/** Part of the fleet on lease, the youngest aircraft first (IATA: about half of the world's fleet; modelled). */
export const LEASED_SHARE = 0.45;
/** Orders due within this many years come with the job. */
export const JOB_ORDERS_YEARS = 3;

/**
 * What a supervisory board looks at, in points of a CEO's standing (0–100): years in charge, the profit margin, the
 * size of the airline led, what the present board thinks, prizes, and dismissals that wear off over the years (modelled).
 */
export const STANDING = {
  /** Points a year as CEO, at most. */
  year: 5, yearsMax: 30,
  /** Full points from this average margin, none at `marginZero`; the last `recentYears` count. */
  margin: 35, marginZero: -0.05, marginFull: 0.08, recentYears: 5,
  /** Full points for the biggest airline led so far (aircraft). */
  size: 20, sizeFull: 120,
  /** Up or down with the present board's confidence (50 = neutral). */
  board: 10,
  /** Each industry award won, at most. */
  award: 2, awardMax: 5,
  dismissed: -20, bankrupt: -30, fadeYears: 4,
} as const;

/** What each step asks for: standing, aircraft led so far, years as CEO. */
export const RUNGS: Readonly<Record<Rung, { standing: number; aircraft: number; years: number }>> = {
  1: { standing: 40, aircraft: 0, years: 2 },
  2: { standing: 50, aircraft: 15, years: 3 },
  3: { standing: 60, aircraft: 40, years: 4 },
  4: { standing: 70, aircraft: 65, years: 6 },
};

/** How often a post falls vacant: airline CEOs stay 6.7 years on average, half of them under three (FlightGlobal survey of
 * the 100 biggest airlines, 2021); here once in five years per airline, and the post stays open for some months. */
export const VACANCY = { perMonth: 1 / 60, openMonths: 4 } as const;
export const OFFER = {
  /** Days to answer a headhunter's call, until the board decides after the interview, and to sign. */
  answerDays: 42, decideDays: 21, signDays: 42,
  /** Chance at the interview when you just meet what they ask for, more per point above, at most. */
  chance: 0.45, perPoint: 0.03, chanceMax: 0.95,
  /** Talks that get out: chance, and what it costs with your own board. */
  leak: 0.15, leakPoints: -4,
  /** At most this many at a time; after a no, the same airline doesn't call for a year. */
  open: 2, restDays: 365,
} as const;
/** A CEO's pay grows with the airline: (revenue ÷ Austrian's) to this power, times the usual pay (shares.ts). */
export const PAY_EXPONENT = 0.35;

const byId = new Map(JOB_AIRLINES.map((j) => [j.id, j]));
export const jobAirline = (id: string | undefined): JobAirline | undefined => (id ? byId.get(id) : undefined);
export const jobFacts = (id: string): Pick<JobAirline, 'revenueEur' | 'margin' | 'fy'> => byId.get(id) ?? AUSTRIAN;
/** The CEO's pay at an airline, as a multiple of the usual one. */
export const payFactor = (id: string | undefined): number => (id && byId.has(id) ? (jobFacts(id).revenueEur / AUSTRIAN.revenueEur) ** PAY_EXPONENT : 1);
/** Older agreements and bigger offices (euro a day, money of 2025). */
export const legacyPerDayEur = (id: string | undefined): number => ((jobAirline(id)?.legacy ?? 0) * (jobAirline(id)?.revenueEur ?? 0)) / 365;
