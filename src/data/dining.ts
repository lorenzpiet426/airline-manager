// Food and drink in detail (2026-12-26, product redesign step 3): drinks, menus, how a long-haul premium meal is served,
// and who cooks. Prices and points are modelled (docs/DATA_SOURCES.md "Food, drink and the look of the cabin"); the
// caterers are real companies, their price and quality levels are not published and modelled too.
import type { CabinClass } from '../engine/state';
import type { Band } from './onboard';

export type DrinkLevel = 'sold' | 'soft' | 'bar' | 'fine';
export type MenuLevel = 'standard' | 'regional' | 'chef';
export type ServiceStyle = 'tray' | 'courses' | 'anytime';

export const DRINK_LEVELS: readonly DrinkLevel[] = ['sold', 'soft', 'bar', 'fine'];
export const MENU_LEVELS: readonly MenuLevel[] = ['standard', 'regional', 'chef'];
export const SERVICE_STYLES: readonly ServiceStyle[] = ['tray', 'courses', 'anytime'];

export const drinkLevels = (cls: CabinClass): readonly DrinkLevel[] => (cls === 'Y' ? ['sold', 'soft', 'bar'] : cls === 'F' ? ['bar', 'fine'] : ['soft', 'bar', 'fine']);
export const menuLevels = (cls: CabinClass): readonly MenuLevel[] => (cls === 'J' || cls === 'F' ? MENU_LEVELS : ['standard', 'regional']);

/** Drinks per passenger (US$ 2025); t = 0 short … 1 long haul. Sold drinks bring in a little after their cost. */
export function drinkValue(cls: CabinClass, level: DrinkLevel, t: number): { cost: number; revenue: number } {
  const premium = cls === 'J' || cls === 'F';
  switch (level) {
    case 'sold':
      return { cost: 0, revenue: 0.4 + 0.8 * t };
    case 'soft':
      return { cost: 0.6 + 1.2 * t, revenue: 0 };
    case 'bar':
      return { cost: premium ? 3 + 8 * t : 1.4 + 3 * t, revenue: 0 };
    case 'fine':
      return { cost: cls === 'F' ? 18 + 50 * t : premium ? 8 + 17 * t : 5 + 9 * t, revenue: 0 };
  }
}

export const DINING = {
  /** Rating points per step of the drinks. */
  drinkPoints: (t: number, premium: boolean) => (premium ? 1 + 2 * t : 0.8 + 1.4 * t),
  /** Menus: share on top of the meal's cost, points, and the yearly fee of a star chef's name (US$ 2025, airline-wide). */
  menu: {
    standard: { costShare: 0, points: () => 0 },
    regional: { costShare: 0.025, points: (t: number) => 0.4 + 0.6 * t },
    chef: { costShare: 0.1, points: (t: number) => 1 + 1.8 * t },
  } as Record<MenuLevel, { costShare: number; points: (t: number) => number }>,
  chefFeeUsd: 500_000,
  /** Serving a long-haul premium meal: on one tray, in courses, or whenever the guest likes. Dining at any time needs more
   * food and galley space on board (about a quarter to a third more) and leaves more over. */
  style: { tray: { cost: -7, points: -3 }, courses: { cost: 0, points: 0 }, anytime: { cost: 14, points: 2 } } as Record<ServiceStyle, { cost: number; points: number }>,
  anytimeFrom: 2008,
};

export interface Caterer {
  id: string;
  name: string;
  from: number;
  /** Airline hubs it can cook for: countries, or everywhere. */
  countries: readonly string[] | 'all';
  /** Left these countries from a year on. */
  gone?: { countries: readonly string[]; from: number };
  /** Price against local caterers, and what guests notice (points; premium classes and others). */
  price: number;
  premium: number;
  other: number;
}

const EUROPE = ['AT', 'DE', 'CH', 'IT', 'ES', 'PT', 'FR', 'BE', 'NL', 'LU', 'DK', 'SE', 'NO', 'FI', 'IS', 'IE', 'GB', 'PL', 'CZ', 'SK', 'HU', 'RO', 'BG', 'GR', 'HR', 'SI', 'RS', 'LT', 'LV', 'EE', 'UA', 'TR'] as const;
const AFRICA = ['CI', 'SN', 'CM', 'GA', 'CG', 'CD', 'KE', 'MA', 'DZ', 'TN', 'GH', 'TG', 'BJ', 'ML', 'BF', 'MG', 'MU', 'SC', 'ZA', 'AO', 'TZ', 'UG'] as const;

export const CATERERS: readonly Caterer[] = [
  { id: 'gate', name: 'gategroup', from: 1992, countries: 'all', price: 0.96, premium: 0, other: 0 },
  // Lufthansa sold LSG's European kitchens to gategroup in December 2020.
  { id: 'lsg', name: 'LSG Sky Chefs', from: 1966, countries: 'all', gone: { countries: EUROPE, from: 2021 }, price: 0.95, premium: 0, other: 0 },
  { id: 'doco', name: 'DO & CO', from: 1997, countries: ['AT', 'DE', 'GB', 'TR', 'US', 'ES', 'PL', 'IT', 'UA'], price: 1.14, premium: 2, other: 0.8 },
  { id: 'newrest', name: 'Newrest', from: 2006, countries: ['FR', 'ES', 'PT', 'GB', 'GR', 'HR', 'CH', 'BE', 'US', 'MX', 'PE', 'CL', 'CO', 'BO', 'UY', 'PY', 'CR', ...AFRICA], price: 0.93, premium: -0.4, other: -0.2 },
  { id: 'dnata', name: 'dnata Catering', from: 2010, countries: ['GB', 'IE', 'IT', 'CZ', 'RO', 'BG', 'TR', 'JO', 'AE', 'SG', 'AU', 'NZ', 'US', 'CA'], price: 0.98, premium: 0.3, other: 0.2 },
  { id: 'servair', name: 'Servair', from: 1971, countries: ['FR', ...AFRICA], price: 1.03, premium: 0.9, other: 0.3 },
  { id: 'sats', name: 'SATS', from: 1972, countries: ['SG', 'IN', 'JP', 'CN', 'TH', 'MY', 'ID', 'PH', 'VN'], price: 1.02, premium: 0.8, other: 0.4 },
];
export const catererById = new Map(CATERERS.map((c) => [c.id, c]));

export const CATERING = {
  years: [3, 5, 7] as const,
  /** Longer contracts are cheaper. */
  discount: { 3: 0, 5: 0.02, 7: 0.035 } as Record<number, number>,
  /** Tender, new menus, trolleys and test meals before a new caterer starts. */
  changeMonths: 5,
  /** One-time cost of a change (share of a year's catering). */
  changeShare: 0.03,
  /** Leaving a contract early: this share of what the rest of it would have been worth, at most one year of it. */
  breakShare: 0.25,
  /** The first weeks with a new kitchen go less smoothly. */
  teethingDays: 42,
  teethingPoints: -1,
  /** After a contract has run out it goes on month by month, a little dearer. */
  rollOver: 0.04,
  /** Tenders start this many months before the end. */
  tenderMonths: 9,
};

export type DiningPart = { part: 'drinks'; band: Band } | { part: 'menu' } | { part: 'style' };
