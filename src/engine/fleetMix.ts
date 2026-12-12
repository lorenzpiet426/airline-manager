// Fleet commonality (2026-12-13): every aircraft family an airline flies beyond its main one costs money every year —
// its own spare parts stock and rotable pool, engineering and maintenance programme, tooling and ground equipment,
// a separate pilot pool with its own training, simulator time and standby crews. Airlines name this as the reason they
// keep to one or two families (Ryanair, easyJet, Wizz Air: one; Southwest: one for 50 years). Modelled amounts in
// 2025 dollars per extra family and year, by the family's biggest aircraft (rule of thumb from airline-economics
// texts: about $1–3 m a year for a narrow-body fleet type; see DATA_SOURCES "Fleet commonality").
import { getAircraftType, type AircraftCategory } from '../data/aircraft';
import { ratingFamily } from '../data/crews';
import { priceLevelAt } from './era';
import type { Airline, GameState } from './state';

export const FAMILY_COST_USD_YEAR: Record<AircraftCategory, number> = { turboprop: 500_000, regional: 800_000, narrowbody: 1_500_000, widebody: 2_500_000 };
const SIZE: Record<AircraftCategory, number> = { turboprop: 0, regional: 1, narrowbody: 2, widebody: 3 };

export interface FamilyView {
  family: string;
  count: number;
  category: AircraftCategory;
  /** The family with the most aircraft carries no extra cost. */
  main: boolean;
  /** Extra cost a year (USD, today's prices; 0 for the main family). */
  usdYear: number;
}

/** The airline's aircraft families (in service, coming or ordered), biggest first. */
export function familiesOf(state: GameState, airline: Airline): FamilyView[] {
  const by = new Map<string, { count: number; category: AircraftCategory }>();
  for (const a of Object.values(state.aircraft)) {
    if (a.airlineId !== airline.id) continue;
    const type = getAircraftType(a.typeId);
    const f = ratingFamily(a.typeId);
    const cur = by.get(f) ?? { count: 0, category: type.category };
    cur.count++;
    if (SIZE[type.category] > SIZE[cur.category]) cur.category = type.category;
    by.set(f, cur);
  }
  const level = priceLevelAt(state.time);
  const list = [...by].map(([family, v]) => ({ family, ...v })).sort((x, y) => y.count - x.count || SIZE[y.category] - SIZE[x.category]);
  return list.map((f, i) => ({ ...f, main: i === 0, usdYear: i === 0 ? 0 : Math.round(FAMILY_COST_USD_YEAR[f.category] * level) }));
}

/** What the extra families cost a day (USD). */
export function fleetComplexityPerDayUsd(state: GameState, airline: Airline): number {
  return familiesOf(state, airline).reduce((n, f) => n + f.usdYear, 0) / 365;
}

/** What one aircraft's share of its family's extra cost is a week (USD): saved when it is replaced by a main-family one. */
export function familyShareUsdWeek(state: GameState, airline: Airline, typeId: string): number {
  const f = familiesOf(state, airline).find((x) => x.family === ratingFamily(typeId));
  return f && !f.main ? f.usdYear / f.count / 52 : 0;
}

/** The extra yearly cost (USD) a family the airline doesn't fly yet would add. */
export function newFamilyUsdYear(state: GameState, airline: Airline, typeId: string): number {
  if (familiesOf(state, airline).some((f) => f.family === ratingFamily(typeId))) return 0;
  return FAMILY_COST_USD_YEAR[getAircraftType(typeId).category] * priceLevelAt(state.time);
}
