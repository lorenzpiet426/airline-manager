// Gate contracts and own piers (2026-12-29), 2025 USD. Shapes follow real ones: gates held with priority must be used enough
// (Nashville 6 departures a day, Philadelphia 5; hubs with waves here less), Munich's Terminal 2 belongs 60 % to the
// airport and 40 % to Lufthansa. Costs per gate from projects: Frankfurt's simple Pier G up to € 200 m for 13 positions,
// JetBlue's Terminal 5 US$ 750–875 m for 26 gates (2008), Munich's satellite about € 900 m for 27 (2016). Rates modelled.
export const GATE_DEAL_YEARS = [3, 5, 10] as const;
export type GateDealYears = (typeof GATE_DEAL_YEARS)[number];
/** The first year's rent against renting from year to year; it then stays the same until the contract ends. */
export const GATE_DEAL_RENT: Record<GateDealYears, number> = { 3: 0.95, 5: 0.9, 10: 0.82 };
/** Departures a day each contracted gate needs on average, and what leaving early costs at most. */
export const GATE_DEAL = { minTurns: 2.5, exitYears: 1 } as const;
/** From this share of its capacity an airport takes back contact gates that stand empty even at the peak. */
export const BUSY_AIRPORT = 0.8;

export const PIER_STYLES = ['simple', 'modern', 'flagship'] as const;
export type PierStyle = (typeof PIER_STYLES)[number];
export const PIER: Record<PierStyle, { usdPerGate: number; runPerGateYear: number; shopsPerPax: number; points: number; fasterMin: number }> = {
  // Bare hall, short ways, few shops: what low-cost airlines ask for.
  simple: { usdPerGate: 18e6, runPerGateYear: 0.35e6, shopsPerPax: 2, points: -0.5, fasterMin: 0 },
  modern: { usdPerGate: 36e6, runPerGateYear: 0.7e6, shopsPerPax: 4.5, points: 1.5, fasterMin: 10 },
  flagship: { usdPerGate: 52e6, runPerGateYear: 1e6, shopsPerPax: 6.5, points: 3, fasterMin: 10 },
};
export const PIER_RULES = {
  /** Per passenger leaving from it: the part of the airport's charge that pays for its terminals. */
  chargePerPax: 8,
  /** ... but at most this share of the charge. */
  chargeCap: 0.5,
  minGates: 4,
  /** Own piers together: share of the airport's contact gates (small airports: a fixed few). */
  maxShare: 0.4,
  smallMax: 6,
  /** Departures a day before an airport talks about a pier of your own. */
  minDepartures: 8,
  /** Your part when you build it with the airport, and the smallest such pier. */
  jointShare: 0.4,
  jointMinGates: 8,
  /** Months: planning and permits, building, and more per gate. */
  planMonths: 18,
  buildMonths: 18,
  monthsPerGate: 0.75,
  firstPayment: 0.1,
  lifeYears: 30,
  /** Share of projects on time and on budget; the others run late (months) and cost more. */
  onTime: 0.45,
  late: [3, 18],
  dearer: [0.04, 0.25],
  /** What the airport pays for your pier, of its value in the books. */
  resale: 0.8,
} as const;
