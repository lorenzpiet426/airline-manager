// The own training centre (2026-12-31), 2025 USD: flight simulators for your pilots, hours sold to other airlines, cadets
// and a pilot school. What shaped the numbers (DATA_SOURCES "Training centre"): Wizz Air's centre in Budapest cost € 30 m
// with two simulators (3,800 m²), a third one € 7.7 m, one simulator serves about 1,700 pilot visits a year; renting an
// A320 or 737 simulator costs about € 390 an hour without instructor, a 777 € 490; CAE's simulators are used 64–76 % of the
// time; a pilot course costs $ 73,000–136,000 and takes 18–24 months. The rest is modelled.
import type { AircraftCategory } from './aircraft';

export const BAYS = [2, 4, 8] as const;
export type Bays = (typeof BAYS)[number];
export type HourPrice = 'low' | 'usual' | 'high';
export const HOUR_PRICES: readonly HourPrice[] = ['low', 'usual', 'high'];

export const CENTRE = {
  usd: { 2: 12e6, 4: 19e6, 8: 30e6 } as Record<Bays, number>,
  runYear: { 2: 0.45e6, 4: 0.75e6, 8: 1.2e6 } as Record<Bays, number>,
  months: 18,
  /** A bigger building later: the difference in price, a little dearer. */
  extendMonths: 12,
  extendDearer: 1.15,
  lifeYears: 30,
  resale: 0.6,
  /** Paid on signing (building and simulators), the rest when it opens. */
  firstPayment: 0.3,
} as const;

export const SIMULATOR = {
  usd: { turboprop: 8e6, regional: 9e6, narrowbody: 10e6, widebody: 13e6 } as Record<AircraftCategory, number>,
  /** Technicians, power, parts, the yearly approval by the authority. */
  runYear: { turboprop: 0.5e6, regional: 0.55e6, narrowbody: 0.6e6, widebody: 0.75e6 } as Record<AircraftCategory, number>,
  months: 14,
  lifeYears: 20,
  resale: 0.6,
  used: { price: 0.45, run: 1.25, months: 5, lifeYears: 9 },
  /** Hours a year it can be used, day and night, less checks and repairs. */
  hoursYear: 6_000,
} as const;

/** What a simulator hour costs to rent, without instructor. */
export const HOUR_USD: Record<AircraftCategory, number> = { turboprop: 340, regional: 390, narrowbody: 430, widebody: 540 };
export const NEED = {
  /** Two visits a year for checks and training, four hours each for a crew of two on both seats. */
  pilotYear: 8,
  rating: 20,
  upgrade: 10,
  /** Type ratings a year for each pilot (people leave, change type, join). */
  ratingsPerPilot: 0.08,
  /** Trips, hotels and lost working days for the two visits, saved by pilots based where the centre is. */
  travelUsdYear: 1_500,
} as const;
/** With your own simulator a type rating needs no waiting for a free one. */
export const RATING_WEEKS_SAVED = 1;

export const OTHERS = {
  /** Airlines with a hub within this distance send their pilots. */
  km: 2_500,
  /** Airlines with this many aircraft of the family have simulators of their own and rent only at busy times. */
  ownFrom: 60,
  ownShare: 0.12,
  /** Share of the others' hours a new centre wins at the usual price once it is known; what the price does to it. */
  share: 0.08,
  price: { low: 0.85, usual: 1, high: 1.15 } as Record<HourPrice, number>,
  demand: { low: 1.4, usual: 1, high: 0.55 } as Record<HourPrice, number>,
  /** Customer service and wear per hour sold, less what courses with your instructors bring. */
  costHour: 20,
  /** At most this share of the free hours can be sold (nights, weekends). */
  sellable: 0.85,
  rampMonths: 24,
} as const;
export const PILOTS_PER_AIRCRAFT: Record<AircraftCategory, number> = { turboprop: 8, regional: 9, narrowbody: 10, widebody: 16 };

export const CLASS_SIZES = [12, 24, 48] as const;
export type ClassSize = (typeof CLASS_SIZES)[number];
/** Who pays the course: the airline (cadets then stay five years), half each (three years), the cadets. */
export type CadetPay = 'airline' | 'half' | 'cadet';
export const CADET_PAYS: readonly CadetPay[] = ['airline', 'half', 'cadet'];
export const CADETS = {
  months: 18,
  courseUsd: 105_000,
  /** At your own school: what a cadet costs on top of running it. */
  ownCourseUsd: 62_000,
  share: { airline: 1, half: 0.5, cadet: 0.08 } as Record<CadetPay, number>,
  /** Places filled: fewer can pay for it themselves. */
  filled: { airline: 1, half: 0.95, cadet: 0.7 } as Record<CadetPay, number>,
  dropOut: 0.08,
  bondYears: { airline: 5, half: 3, cadet: 0 } as Record<CadetPay, number>,
  /** Cadets in training at once: at least this many, or this share of your pilots. */
  most: 48,
  mostShare: 0.3,
  stopMonths: 3,
} as const;
export const SCHOOL = {
  usd: 9e6,
  runYear: 2.2e6,
  months: 12,
  lifeYears: 15,
  resale: 0.5,
  /** Students starting a year; others pay for the places your cadets leave free. */
  placesYear: 120,
  othersYear: 65,
  othersMargin: 40_000,
  rampMonths: 24,
} as const;
