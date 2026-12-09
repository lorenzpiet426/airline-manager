// The aircraft and job market cycle (2026-12-09): how many aircraft lessors and traders have on offer, and how many
// people look for jobs, follows the airline industry's ups and downs. In downturns airlines park and return aircraft
// (the desert storage fields filled up in 1982, 1991–93, 2001–03, 2009 and 2020–21), rents and prices fall; in booms
// and in the post-pandemic shortage (engine problems and late deliveries, 2023–26) few aircraft are free and rents rise.
import { REAL_DATA_END, eventsOf, intensity } from './worldEvents';
import type { GameState } from './state';
import { toDate, type SimTime } from './time';

/**
 * Aircraft availability by year, 1 = normal, above = plenty (many parked), below = tight. Modelled from the industry's
 * well-known cycles (IATA results, lessors' annual reports on lease rates, reports on stored aircraft); the points are
 * the start of each period.
 */
const AVAILABILITY: readonly (readonly [number, number])[] = [
  [1970, 1.1], [1971, 1.35], [1973, 0.9], [1974.5, 1.3], [1976, 1.0], [1978, 0.8], [1980, 1.1], [1981, 1.5], [1983, 1.4],
  [1984.5, 1.0], [1987, 0.8], [1990, 0.9], [1991, 1.6], [1993, 1.5], [1994.5, 1.1], [1996, 0.9], [1998, 0.85], [2001, 1.0],
  [2001.8, 1.7], [2003.5, 1.4], [2005, 1.0], [2007, 0.8], [2008.7, 1.0], [2009, 1.45], [2010.5, 1.15], [2012, 1.0], [2015, 0.9],
  [2018, 0.85], [2020.15, 0.9], [2020.4, 2.0], [2021.5, 1.6], [2022.3, 1.0], [2023, 0.7], [2024, 0.6], [2026.8, 0.6],
];
/** After the real data: the shortage eases over three years (deliveries catch up). */
const RECOVERY_YEARS = 3;
/** How much a downturn puts on the market: a world recession of depth 0.15 ≈ +0.45; the 2020 pandemic ≈ +2. */
const SLACK_PER_DEPTH = { recession: 3, pandemic: 1.5, pandemicSevere: 2.4 } as const;

const fractionalYear = (time: SimTime) => {
  const d = toDate(time);
  return d.getUTCFullYear() + (d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / (365.25 * 86_400_000);
};

function fromTable(year: number): number {
  if (year <= AVAILABILITY[0]![0]) return AVAILABILITY[0]![1];
  for (let i = 1; i < AVAILABILITY.length; i++) {
    const [y1, v1] = AVAILABILITY[i]!;
    if (year < y1) {
      const [y0, v0] = AVAILABILITY[i - 1]!;
      return v0 + ((v1 - v0) * (year - y0)) / (y1 - y0);
    }
  }
  return AVAILABILITY.at(-1)![1];
}

/** Aircraft availability now (1 = normal; 0.4 … 3). */
export function availability(state: GameState, time = state.time): number {
  if (time < REAL_DATA_END) return fromTable(fractionalYear(time));
  const years = (time - REAL_DATA_END) / (365.25 * 1440);
  const base = fromTable(fractionalYear(REAL_DATA_END));
  let a = base + (1 - base) * Math.min(1, years / RECOVERY_YEARS);
  // Downturns after the real data (the game's own recessions and pandemics); regional ones count by their share.
  for (const e of eventsOf(state)) {
    const k = SLACK_PER_DEPTH[e.kind as keyof typeof SLACK_PER_DEPTH];
    if (!k || e.start > time || e.end <= time || e.start < REAL_DATA_END) continue;
    const share = e.continents ? Math.min(1, e.continents.length / 4) : 1;
    a += k * e.depth * intensity(e, time) * share;
  }
  return Math.min(3, Math.max(0.4, a));
}

/** Rents and prices follow the market: plenty → cheaper, tight → dearer. */
export const rentFactor = (avail: number) => avail ** -0.3;
export const priceFactor = (avail: number) => avail ** -0.35;
