// How rival airlines renew their fleets (2026-12-22). Their fleets and order books at the start are real (Wikipedia's
// fleet tables, src/data/generated/airline-details.json); how fast the orders arrive, when aircraft leave and what the
// airlines order themselves later is modelled with the figures here (docs/DATA_SOURCES.md).
import type { BusinessModel } from '../engine/realAirlines';
import type { AircraftCategory } from './aircraft';

/** Airlines with fewer aircraft than this keep the fleet of the data (a handful of aircraft tells nothing). */
export const MIN_FLEET = 10;

/** Years after which an airline replaces an aircraft (network airlines ≈ 23, low-cost airlines sell at ≈ 18). */
export const RETIRE_AGE: Record<BusinessModel, number> = { legacy: 23, lowcost: 18, charter: 24, regional: 23 };
/** Turboprops and airlines from poorer countries keep aircraft longer. */
export const RETIRE_EXTRA: Partial<Record<AircraftCategory, number>> = { turboprop: 4 };
export const RETIRE_EXTRA_POOR = 5;
export const POOR_GDP_USD = 8000;
/** This much beyond that age an aircraft goes even if no new one has come (a used one takes its place). */
export const OVERDUE_YEARS = 9;
/** Aircraft younger than this never leave to make room for new ones. */
export const MIN_LEAVE_AGE = 11;

/** An airline with new aircraft on order takes used ones only when short of more than this share of its fleet. */
export const USED_PATIENCE = 0.03;

/** Fleet growth a year when nothing else is known, and at most (airlines with big order books). */
export const GROWTH: Record<BusinessModel, { normal: number; max: number }> = {
  legacy: { normal: 0.015, max: 0.05 },
  lowcost: { normal: 0.035, max: 0.12 },
  charter: { normal: 0.01, max: 0.04 },
  regional: { normal: 0.01, max: 0.04 },
};

/** New aircraft a year: at most this share of the fleet (and at most / at least this many). */
export const DELIVERY_SHARE: Record<BusinessModel, number> = { legacy: 0.09, lowcost: 0.18, charter: 0.12, regional: 0.12 };
export const DELIVERIES_YEAR = { min: 3, max: 90 };
/** An order book is spread over at least this many years (today's sold-out production lines). */
export const BOOK_YEARS = { real: 7, own: 4 };

/** Airlines plan this many years ahead when they order. */
export const PLAN_YEARS = 9;
/** Big customers get earlier slots than a small airline (share of the usual wait). */
export const BIG_CUSTOMER_WAIT = 0.65;
/** One order at most: share of the fleet and aircraft. */
export const ORDER_MAX = { share: 0.4, count: 150 };

/** What decides between types: a family the airline knows, its usual maker, and the airline's own taste (± share of fuel
 * per seat). */
export const CHOICE = { family: 0.06, maker: 0.02, taste: 0.05 };

/** Where the types of one country's makers are sold: Russian types in Russia and Belarus (which get no Western ones since
 * the 2022 sanctions), Chinese types in China and a few partner countries. */
export const RUSSIAN_MARKET: ReadonlySet<string> = new Set(['RU', 'BY']);
export const CHINESE_MARKET: ReadonlySet<string> = new Set(['CN', 'LA', 'KH', 'ID', 'MM']);

/** Passengers' view of a rival per year its fleet is younger than at the start, and at most. */
export const YOUTH_POINTS = 0.3;
export const YOUTH_MAX = 3;

/** Rivals' own orders of a new type lengthen the queue for everyone: orders a year of extra waiting takes, by category. */
export const QUEUE_PER_YEAR: Record<AircraftCategory, number> = { narrowbody: 400, widebody: 80, regional: 80, turboprop: 60 };
export const QUEUE_MAX_YEARS = 3;

/** News: only airlines with at least this many aircraft (or based at one of your stations), at most this many a day. */
export const NEWS_FLEET = 150;
export const NEWS_PER_DAY = 1;
