// How each business model starts and grows (2026-12-09, owner: start-ups "more personalized to the model and
// realistic"). Real start-ups of each kind look alike:
// - Ultra-low-cost (Wizz Air 2004, Ryanair's model): one narrow-body family with the most seats it holds (A320/A321,
//   737-800/8-200), all-economy at 28–29", bases at big cities and cheap secondary airports, aircraft flown 12–13 h a day.
// - Low-cost (easyJet, Norwegian, Volotea): one family, dense single class, a mix of big cities and leisure, morning
//   and evening rotations.
// - Leisure (Condor, SunExpress, TUI fly, Jet2, Corendon): A320/A321/737, weekend-heavy flights to the Mediterranean and
//   the Canaries, a large part of the flying sold to tour operators as charter series.
// - Regional (Austrian's Tyrolean, Loganair, Air Dolomiti, Widerøe): turboprops and regional jets of 50–120 seats on
//   thin routes of 200–1,200 km, business times morning and evening.
// - Network (start-ups are rare: e.g. ITA, Air Montenegro): two-class narrow-bodies to business cities, timed to connect
//   at the hub, long haul later.
import type { AircraftCategory } from './aircraft';
import type { ModelId } from './businessModels';

/** The kinds of destinations a strategy looks at. */
export type DestinationKind =
  /** The biggest markets (population). */
  | 'big'
  /** Business cities: the biggest markets weighted by wealth, no holiday airports. */
  | 'business'
  /** The busiest routes measured from the station (real travellers). */
  | 'busy'
  /** Holiday airports of the coming season (charter.ts list). */
  | 'holiday'
  /** Airports where low-cost airlines get deals (medium airports, or next to a much busier one). */
  | 'secondary'
  /** Smaller cities 200–1,200 km away that few airlines serve. */
  | 'thin'
  /** Long haul (over 3,500 km). */
  | 'long'
  /** Many travellers today but no non-stop flight (US ticket data). */
  | 'unflown';

export type StrategyId =
  | 'focus' | 'spread' | 'secondary'
  | 'sun' | 'charter' | 'cityBreaks'
  | 'shuttle' | 'thin' | 'islands'
  | 'business' | 'connections' | 'longHaul';

export interface Strategy {
  id: StrategyId;
  /** Where the founders look (in this order of priority). */
  destinations: DestinationKind[];
  /** Round trips a week tried per route. */
  frequencies: number[];
  /** Routes per aircraft at most. */
  routesPerAircraft: number;
  /** Aircraft categories for this strategy (overrides the model's). */
  categories?: AircraftCategory[];
  /** Tour operators' charter series are bid for with the aircraft (leisure). */
  charter?: boolean;
}

export interface ModelPlan {
  /** Aircraft categories the model flies and the seats an aircraft should have in its cabin. */
  categories: AircraftCategory[];
  seats: [number, number];
  /** Cabin: dense all-economy, single-class at normal pitch, or two classes. */
  cabin: 'dense' | 'single' | 'two';
  /** One aircraft family for the whole fleet (low-cost rule: one type rating, one spares pool). */
  singleFamily: boolean;
  /** Timetable: the departure times the model prefers (first wave early, business peaks, holiday weekends). */
  timetable: 'early' | 'business' | 'weekend' | 'waves';
  /** Destinations the later heads add to their search (on top of the biggest markets and busiest routes). */
  destinations: DestinationKind[];
  /** Three ways to start. */
  strategies: [Strategy, Strategy, Strategy];
}

export const MODEL_PLANS: Record<ModelId, ModelPlan> = {
  ultralowcost: {
    categories: ['narrowbody'],
    seats: [180, 240],
    cabin: 'dense',
    singleFamily: true,
    timetable: 'early',
    destinations: ['secondary', 'busy', 'holiday'],
    strategies: [
      { id: 'focus', destinations: ['busy'], frequencies: [7, 14], routesPerAircraft: 2 },
      { id: 'spread', destinations: ['busy', 'holiday', 'big'], frequencies: [2, 3, 4], routesPerAircraft: 6 },
      { id: 'secondary', destinations: ['secondary'], frequencies: [3, 4, 7], routesPerAircraft: 4 },
    ],
  },
  lowcost: {
    categories: ['narrowbody'],
    seats: [150, 240],
    cabin: 'dense',
    singleFamily: true,
    timetable: 'early',
    destinations: ['busy', 'secondary', 'holiday'],
    strategies: [
      { id: 'focus', destinations: ['busy'], frequencies: [7, 14], routesPerAircraft: 2 },
      { id: 'spread', destinations: ['busy', 'holiday', 'big'], frequencies: [2, 3, 4], routesPerAircraft: 6 },
      { id: 'secondary', destinations: ['secondary'], frequencies: [3, 4, 7], routesPerAircraft: 4 },
    ],
  },
  leisure: {
    categories: ['narrowbody'],
    seats: [150, 240],
    cabin: 'dense',
    singleFamily: true,
    timetable: 'weekend',
    destinations: ['holiday', 'busy'],
    strategies: [
      { id: 'sun', destinations: ['holiday'], frequencies: [2, 3, 4, 7], routesPerAircraft: 5 },
      { id: 'charter', destinations: ['holiday'], frequencies: [2, 3, 4], routesPerAircraft: 4, charter: true },
      { id: 'cityBreaks', destinations: ['holiday', 'busy'], frequencies: [3, 4, 7], routesPerAircraft: 4 },
    ],
  },
  regional: {
    categories: ['turboprop', 'regional'],
    seats: [40, 125],
    cabin: 'single',
    singleFamily: false,
    timetable: 'business',
    destinations: ['thin', 'busy'],
    strategies: [
      { id: 'shuttle', destinations: ['business'], frequencies: [7, 14], routesPerAircraft: 2 },
      { id: 'thin', destinations: ['thin', 'unflown'], frequencies: [5, 7, 14], routesPerAircraft: 3 },
      { id: 'islands', destinations: ['thin', 'holiday', 'secondary'], frequencies: [3, 5, 7], routesPerAircraft: 4 },
    ],
  },
  network: {
    categories: ['narrowbody', 'regional'],
    seats: [90, 200],
    cabin: 'two',
    singleFamily: false,
    timetable: 'waves',
    destinations: ['business', 'busy', 'long'],
    strategies: [
      { id: 'business', destinations: ['business'], frequencies: [7, 14], routesPerAircraft: 2 },
      { id: 'connections', destinations: ['business', 'thin', 'busy'], frequencies: [5, 7], routesPerAircraft: 3 },
      { id: 'longHaul', destinations: ['long', 'big'], frequencies: [3, 4, 7], routesPerAircraft: 2, categories: ['widebody'] },
    ],
  },
};

/** Long haul starts here (km). */
export const LONG_HAUL_KM = 3500;
/** Thin routes: this range (km), cities with fewer than this many real routes. */
export const THIN_KM: [number, number] = [200, 1200];
export const THIN_MAX_ROUTES = 25;
/** Abroad only this far (km): regional airlines fly at home and to the nearby cities across the border. */
export const THIN_ABROAD_KM = 600;
/** A start-up plan's charter series bid: share of the tour operator's reference price, and the chance to win counted in
 * the plan (rivals bid 90–112 % of it; a newcomer has average trust). */
export const PLAN_CHARTER_BID = 0.96;
export const PLAN_CHARTER_WIN = 0.55;
/** Charter series bid for per aircraft in a plan at most. */
export const PLAN_CHARTERS_PER_AIRCRAFT = 2;
