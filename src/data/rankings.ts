// Rankings and industry awards (Phase 13.2). AI airlines' figures are modelled from their type, region, real service
// ratings and how they do in the game; the player's come from their accounts. Sources in docs/DATA_SOURCES.md.
import type { BusinessModel } from '../engine/realAirlines';

export type Region = 'EU' | 'NA' | 'LA' | 'ME' | 'AS' | 'AF' | 'OC';
export const REGIONS: readonly Region[] = ['EU', 'NA', 'LA', 'ME', 'AS', 'AF', 'OC'];

/** Countries on the North American continent counted as Latin America (Mexico, Central America, Caribbean). */
const LATIN_NA = new Set(['MX', 'GT', 'BZ', 'HN', 'SV', 'NI', 'CR', 'PA', 'CU', 'DO', 'HT', 'JM', 'BS', 'TT', 'BB', 'PR', 'AW', 'CW', 'KY', 'LC', 'VC', 'GD', 'AG', 'KN', 'DM', 'TC', 'VG', 'VI', 'SX', 'MQ', 'GP', 'BQ']);
/** Middle East (Skytrax's region; Türkiye counted in Europe). */
const MIDDLE_EAST = new Set(['AE', 'QA', 'SA', 'OM', 'BH', 'KW', 'JO', 'LB', 'IL', 'IR', 'IQ', 'SY', 'YE', 'PS']);

export function regionOf(country: string | null | undefined, continent: string | undefined): Region {
  if (country && MIDDLE_EAST.has(country)) return 'ME';
  if (country === 'TR') return 'EU';
  if (continent === 'NA') return country && LATIN_NA.has(country) ? 'LA' : 'NA';
  if (continent === 'SA') return 'LA';
  return (continent as Region) ?? 'EU';
}

/** Typical operating margin by business model (IATA industry ≈ 5–7 % in 2023–24; low-cost leaders higher). */
export const BASE_MARGIN: Record<BusinessModel, number> = { legacy: 0.045, lowcost: 0.1, regional: 0.03, charter: 0.05 };

/** Share of flights within 15 minutes by region (EUROCONTROL 2024 ≈ 72 %, US BTS 2024 ≈ 78 %; others modelled from Cirium's yearly reports). */
export const REGION_ON_TIME: Record<Region, number> = { EU: 0.72, NA: 0.77, LA: 0.8, ME: 0.78, AS: 0.77, AF: 0.68, OC: 0.74 };
/** Japan's airlines are famously punctual (Cirium's lists). */
export const COUNTRY_ON_TIME: Record<string, number> = { JP: 0.82 };
export const MODEL_ON_TIME: Record<BusinessModel, number> = { legacy: 0, lowcost: 0.01, regional: 0.03, charter: -0.05 };

/** Satisfaction bonus for airlines known for their service (Skytrax World Airline Awards 2025, top 20 by rank). */
export const SERVICE_LEADERS: readonly string[] = [
  'QTR', 'SIA', 'CPA', 'UAE', 'ANA', 'THY', 'KAL', 'AFR', 'JAL', 'CHH', 'SWR', 'EVA', 'ETD', 'VIR', 'QFA', 'IBE', 'AUA', 'ANZ', 'SAA', 'DAL',
];
/** Low-cost and regional airlines known for their service (Skytrax low-cost and regional lists of recent years). */
export const LOWCOST_LEADERS: readonly string[] = ['AXM', 'TGW', 'JST', 'VLG', 'EZY', 'IGO', 'SWA', 'EXS', 'APJ', 'VOE'];
export const REGIONAL_LEADERS: readonly string[] = ['POE', 'BKP', 'IBB'];
export const leaderBonus = (rank: number) => (rank < 5 ? 14 : rank < 10 ? 10 : 6);

/** Spread of the modelled figures between airlines of the same kind. */
export const SPREAD = { margin: 0.04, onTime: 0.04, satisfaction: 4, health: 10 };
/** Service follows the home country's wealth a little (points per tenfold GDP per head around US$ 15,000). */
export const WEALTH_SATISFACTION = 6;
/** Rankings by margin, punctuality and satisfaction list airlines with at least this many aircraft (and the player's). */
export const QUALITY_MIN_FLEET = 10;

/** Industry awards (modelled after Skytrax's World Airline Awards, presented in June). */
export const AWARDS_DAY = { month: 6, day: 20 };
export type AwardKind = 'world' | 'region' | 'lowcost' | 'regional' | 'punctual' | 'airlineOfYear';
/** Smallest fleet to be considered. */
export const AWARD_MIN_FLEET: Record<AwardKind, number> = { world: 30, region: 10, lowcost: 10, regional: 5, punctual: 20, airlineOfYear: 20 };
/** A player airline needs this many months of flying to be judged. */
export const AWARD_MIN_MONTHS = 6;
/** Years of awards kept in the save. */
export const AWARD_YEARS = 15;
