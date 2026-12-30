// The airline economics model (Realistic mode): how many people want to fly between two airports,
// what they pay, how long the flight takes and what it costs to operate. All amounts in US dollars;
// they are converted into the airline's book currency when booked.
// Calibration notes and sources: docs/DATA_SOURCES.md ("Economics model").
import { homeCosts } from '../data/homeCosts';
import { FAILURES } from '../data/rivalFailures';
import { extraFuelKgPerHour, productAppeal, productDelta, rivalProduct, seenPoints, type Hardware, type OnboardContext, type ProductDelta } from './onboard';
import { PUNCTUAL_REPUTATION, rivalPunctual } from './rivalLimits';
import { airportCharges, enRouteUsd, fuelFactor, localFactorAt, payloadShare, type HardcoreContext } from './hardcore';
import { noiseChargeFactor, noiseChargesAt, typeMargin } from './noise';
import { benchmarkFreeShare, carbonUsd, climateFareUsd, flightClimate, fx2024, jetUsdPerKg, realCarbonPrices, safPull, taxDemandFactor, type ClimateContext } from './climate';
import type { ModelContext } from './businessModel';
import { CHECK_SHARE } from '../data/maintenance';
import { buildFuelFactor } from '../data/upgrades';
import { curfewAtTime } from '../data/curfews';
import { HANDLING } from '../data/facilities';
import { PIER_RULES } from '../data/gates';
import type { StationWork } from './facilities';
import { BUS_USD_PER_FLIGHT, CONTRACT_LOUNGE_USD, LOUNGE_CHOICE, PARTNER_LOUNGE_EXPERIENCE, REMOTE_EXPERIENCE } from './hub';
import { getAircraftType, TURNAROUND_MIN, type AircraftCategory, type AircraftType } from '../data/aircraft';
import { RECAPTURE } from '../data/specialDays';
import { fuelUsdPerKg, INTO_PLANE_USD_PER_GAL, jetFuelSpot, KG_PER_GALLON } from '../data/fuel';
import type { Conditions } from './worldEvents';
import type { Airport } from '../data/types';
import { distanceKm, greatCirclePoints } from './geo';
import { realLegTransfersWanted, realTransfersOn, type LegTransfers } from './transfers';
import { fleetSize, type BusinessModel, type RealAirline, type SourceTag } from './realAirlines';
import { aircraftFor } from './ai';
import { youthPoints } from './rivalFleets';
import { FEE_DISLIKE_BUSINESS, LONG_HAUL_ANCILLARY, UNNOTICED_LEISURE } from '../data/businessModels';
import { PULL as LOYALTY_PULL } from '../data/loyalty';
import {
  abreast,
  brandAppeal,
  classDemandShare,
  classFareRatio,
  classFit,
  CLASSES,
  economyCabin,
  expectedScore,
  fareFactorOf,
  haul,
  MODEL_REPUTATION,
  modelCabin,
  premiumCrew,
  seatAppeal,
  usualSeat,
  sectionScore,
  seatFuelKgPerHour,
  serviceCostUsd,
  START_REPUTATION,
  totalSeats,
  type Segment,
} from './cabins';
import type { AiState, CabinClass, CabinLayout, CabinSection, ClassFares, ExperienceSums, TravellerMix } from './state';
import { emptyMix } from './travellerMix';
import { longDepartures } from './flightTimes';
import { MIN_BUSINESS_SHARE, RESORT_BUSINESS_CUT, RESORTS } from '../data/resorts';
import { fromDate, utcOffsetMin, yearOf, type SimTime } from './time';
import {
  BLOCK_OVERHEAD_H,
  blockMinutes,
  dailyWeights,
  DAYS_ALL,
  dayShares,
  hasDay,
  homeDepartures,
  LONG_HAUL_MIN,
  ROUTING_FACTOR,
  seedOf,
  shiftDays,
  spreadDays,
  weekdayFactor,
  wrapDay,
  type DayOption,
  type HourShare,
} from './timetable';
import { longestHardRunwayM, type EngineWorld } from './world';
import { cabinAgePoints } from './reputation';
import { bannedInData } from '../data/history';
import { COUNTRY_DEMAND, type CountryDemand } from '../data/countryDemand';

// ─── Flight times ──────────────────────────────────────────────────────────────


/** Gate-to-gate time ("block time") in hours. */
export const blockHours = (type: AircraftType, km: number): number =>
  BLOCK_OVERHEAD_H + (km * ROUTING_FACTOR) / type.cruiseKmh;

/** Time one round trip occupies an aircraft: two flights plus two turnarounds (hours). */
export const roundTripHours = (type: AircraftType, km: number): number =>
  2 * (blockHours(type, km) + TURNAROUND_MIN[type.category] / 60);

/** Hours per week an aircraft can be scheduled (the rest: night stops, checks, buffers). Long-haul jets fly through the night. */
export const WEEKLY_AVAILABLE_HOURS: Record<AircraftCategory, number> = {
  turboprop: 112,
  regional: 119,
  narrowbody: 126,
  widebody: 154,
};

// ─── Route checks: range, runway, ETOPS ─────────────────────────────────────────

export type RouteProblem = 'range' | 'runwayOrigin' | 'runwayDestination' | 'etops';

/** Runway needed to take off for a flight of `km`: full length only at maximum range (less fuel = lighter). */
export function runwayNeededM(type: AircraftType, km: number): number {
  return Math.round(type.takeoffM * (0.6 + 0.4 * Math.min(1, km / type.rangeKm)));
}

/**
 * Twin-engine jets must always stay within a set flying time (on one engine) of a suitable airport:
 * 60 minutes without ETOPS approval, otherwise the type's ETOPS time (e.g. 180 min for an A321neo).
 */
export function diversionRadiusKm(type: AircraftType): number {
  const minutes = type.etopsMin || 60;
  return 0.8 * type.cruiseKmh * (minutes / 60);
}

/** The first rule a route breaks for this aircraft type, or null if it can be flown. */
export function checkRoute(world: EngineWorld, type: AircraftType, from: Airport, to: Airport): RouteProblem | null {
  const km = distanceKm(from, to);
  if (km > type.rangeKm) return 'range';
  const needed = runwayNeededM(type, km);
  if (longestHardRunwayM(from) < needed) return 'runwayOrigin';
  if (longestHardRunwayM(to) < needed) return 'runwayDestination';
  const radius = diversionRadiusKm(type);
  if (km > radius) {
    for (const point of greatCirclePoints(from, to, 150)) {
      if (!world.diversionAirports.some((a) => Math.abs(a.lat - point.lat) * 111 <= radius && distanceKm(a, point) <= radius)) {
        return 'etops';
      }
    }
  }
  return null;
}

// ─── Demand ────────────────────────────────────────────────────────────────────

// Gravity model, fitted to Eurostat 2019 passenger totals on 46 routes from Austrian airports
// (error about ×1.9 on average; hub-transfer and holiday traffic are underestimated).
const DEMAND_K = 44_253;
const POP_EXP = 0.7;
const WEALTH_EXP = 0.2;
const DISTANCE_EXP = 0.8;
const TOURISM_EXP = 0.3;
/** Below this distance (km) trains and cars take most travellers (VIE–BUD, 214 km: hardly anyone flies). */
const GROUND_KM = 400;
const GROUND_EXP = 4;
/** Share of a price cut the existing airlines match. */
const INCUMBENT_PRICE_MATCH = 0.5;
/** How connecting passengers react to the airline's fare level on this leg (fare factor ^ −x): softer than local
 * travellers' choice, since the leg is part of a through fare compared with other hubs' (2026-12-20). */
const TRANSFER_PRICE_EXP = { business: 0.7, leisure: 1.6 } as const;
/** Big airports draw passengers from far away (tourism, transfers): at least this many "market people". */
const LARGE_AIRPORT_FLOOR = 500_000;

export interface Market {
  distanceKm: number;
  /** Passengers per year, both directions together, at the market fare. */
  annualPax: number;
  /** Passengers per week in each direction. */
  weeklyPax: number;
  /** True when the passenger numbers were measured (Eurostat, or US trips) rather than estimated by the gravity model. */
  observed: boolean;
  /** Measured as travellers' trips (US DB1B), not as passengers on the non-stop flights (Eurostat). */
  trips?: boolean;
  /** Passengers a week each way the airports counted on the route, connecting ones included (Wikipedia's "busiest routes"
   * tables, 2026-12-27). */
  counted?: number;
  /** Share of business travellers (pay more, care less about price). */
  businessShare: number;
  /** One-way flights per week by the airlines already flying here (not yet shown as AI airlines). */
  incumbentFlights: number;
  /**
   * The one-stop alternative (e.g. via Frankfurt or New York), counted as if it were this many
   * non-stop flights per week: slower, but there are many of them and they are often cheap.
   */
  connectingFlights: number;
}

/** Appeal of a one-stop connection compared with a non-stop flight at the same price (Phase 6.1 calibration: with 1,
 * routes with one daily non-stop lost half their measured travellers to connections). */
const CONNECTING_PULL = 0.5;
/** One-stop connections compete more on long routes (a stop costs little extra time) than on short ones. */
const connectingEquivalent = (km: number) => 2 + 4 * Math.min(1, km / 3000);

const wealth = (world: EngineWorld, a: Airport) =>
  Math.min(2.5, Math.max(0.05, (world.countries[a.country]?.gdpPerCapitaUsd ?? 10_000) / 40_000));

const marketPeople = (a: Airport) => Math.max(a.marketPop, a.size === 'large' ? LARGE_AIRPORT_FLOOR : 0) / 1e6;

/** Travellers per year between two airports (both directions) by the gravity model: people, wealth, tourism, distance. */
const countryDemand = (c: string): CountryDemand | undefined => COUNTRY_DEMAND[c];
const homeAirportFactor = (d: CountryDemand, x: Airport) => d.airports[x.id] ?? d.other;
/** Countries fitted to real airport totals (2026-12-11, src/data/countryDemand.ts): per airport at home, by region abroad. */
function countryFactor(world: EngineWorld, a: Airport, b: Airport): number {
  const da = countryDemand(a.country);
  const db = countryDemand(b.country);
  if (!da && !db) return 1;
  if (a.country === b.country) return homeAirportFactor(da!, a) * homeAirportFactor(da!, b);
  const abroad = (d: CountryDemand | undefined, o: Airport) => (d ? d.abroad[o.country] ?? d.abroad[demandRegion(o.country, world.countries[o.country]?.continent)] ?? d.abroadOther ?? 1 : 1);
  return abroad(da, b) * abroad(db, a) * (da?.airportsAbroad?.[a.id] ?? 1) * (db?.airportsAbroad?.[b.id] ?? 1);
}

export function gravityAnnualPax(world: EngineWorld, a: Airport, b: Airport, km = Math.max(distanceKm(a, b), 50)): number {
  const tourism = ((1 + world.tourismIntensity(a.country)) * (1 + world.tourismIntensity(b.country))) ** TOURISM_EXP;
  return (
    DEMAND_K *
    (marketPeople(a) * marketPeople(b) * tourism) ** POP_EXP *
    (wealth(world, a) * wealth(world, b)) ** WEALTH_EXP *
    (km / 1000) ** -DISTANCE_EXP /
    (1 + (GROUND_KM / km) ** GROUND_EXP) *
    longHaulWealth(Math.min(wealth(world, a), wealth(world, b)), km) *
    regionDemand(world, a, b) *
    countryFactor(world, a, b)
  );
}

/** Regions whose travel the gravity model scales separately (see REGION_DEMAND). */
export type DemandRegion = 'EU' | 'US' | 'CA' | 'LA' | 'ME' | 'SAS' | 'EAS' | 'SEA' | 'OC' | 'AF';
const LATIN = new Set(['MX', 'GT', 'BZ', 'HN', 'SV', 'NI', 'CR', 'PA', 'CU', 'DO', 'HT', 'JM', 'BS', 'TT', 'BB', 'PR', 'AW', 'CW', 'KY', 'LC', 'VC', 'GD', 'AG', 'KN', 'DM', 'TC', 'VG', 'VI', 'SX', 'MQ', 'GP', 'BQ']);
const MIDEAST = new Set(['AE', 'QA', 'SA', 'OM', 'BH', 'KW', 'JO', 'LB', 'IL', 'IR', 'IQ', 'SY', 'YE', 'PS', 'EG']);
const SOUTH_ASIA = new Set(['IN', 'PK', 'BD', 'LK', 'NP', 'BT', 'MV', 'AF']);
const EAST_ASIA = new Set(['CN', 'HK', 'MO', 'TW', 'JP', 'KR', 'KP', 'MN']);
export function demandRegion(c: string, continent: string | undefined): DemandRegion {
  if (MIDEAST.has(c)) return 'ME';
  if (SOUTH_ASIA.has(c)) return 'SAS';
  if (EAST_ASIA.has(c)) return 'EAS';
  if (c === 'US') return 'US';
  if (c === 'CA') return 'CA';
  if (LATIN.has(c) || continent === 'SA') return 'LA';
  if (continent === 'AS') return 'SEA';
  if (continent === 'OC') return 'OC';
  if (continent === 'AF') return 'AF';
  return 'EU';
}
/**
 * Travel per region relative to the model fitted on Europe (2026-12-10). The gravity model's constants come from
 * Eurostat routes; outside Europe and the US (where measured numbers replace it) it left the real airlines far too
 * small — Emirates 14 m passengers instead of 54 m, Qantas 3 m instead of ≈ 30 m. Each region's factor is fitted so its
 * airlines carry about their reported 2024 passengers (docs/DATA_SOURCES.md "Demand outside Europe and the US"). A pair
 * across two regions takes the geometric mean.
 */
const REGION_DEMAND: Record<DemandRegion, number> = { EU: 1, US: 1, CA: 3.5, LA: 1.2, ME: 3.5, SAS: 1.6, EAS: 1.6, SEA: 2.3, OC: 3, AF: 3 };
/**
 * Fare level by world region on top of the wealth factor (2026-12-11). The wealth factor alone put every poorer country's
 * fares at 60–64 % of Europe's for the same distance, which fits South-East Asia's low-cost markets but not Africa,
 * where fares per km are among the world's highest (little competition, high fees and fuel prices: AFRAA, IATA):
 * Airlink, SAA and CemAir lost ≈ 30 % a year, Kenya Airways 21 %, Ethiopian 3 %, and no network start-up paid at
 * Johannesburg. India's fares stand a little above South-East Asia's (IndiGo ≈ $80 a passenger, model $53).
 * Fitted to the airlines' reported margins (DATA_SOURCES "Fares by world region"); routes between two regions take the
 * geometric mean, as for demand.
 */
const REGION_FARE: Partial<Record<DemandRegion, number>> = { AF: 1.3, SAS: 1.08 };
function regionFare(world: EngineWorld, a: Airport, b: Airport): number {
  const fa = REGION_FARE[demandRegion(a.country, world.countries[a.country]?.continent)] ?? 1;
  const fb = REGION_FARE[demandRegion(b.country, world.countries[b.country]?.continent)] ?? 1;
  const ca = COUNTRY_FARE[a.country] ?? 1;
  const cb = COUNTRY_FARE[b.country] ?? 1;
  const cross = a.country !== b.country && demandRegion(a.country, world.countries[a.country]?.continent) === 'AF' && demandRegion(b.country, world.countries[b.country]?.continent) === 'AF' ? AFRICA_CROSS_FARE : 1;
  return (fa === fb ? fa : Math.sqrt(fa * fb)) * Math.sqrt(ca * cb) * cross;
}
/** Fares between two African countries on top of Africa's (2026-12-11): high taxes and fees and one or two airlines per
 * route keep them far above domestic fares; fitted with AFRICA_CROSS_BORDER so Africa's airlines keep their results. */
const AFRICA_CROSS_FARE = 1.4;
/**
 * Countries whose fares sit above their region's (2026-12-11, DATA_SOURCES "Indonesia"): Indonesia's fares are set
 * between a government floor and ceiling and carry high taxes and fuel prices (AirAsia Indonesia earned ≈ $76 a
 * passenger in 2024, the model ≈ $55). Brazil: three airlines, high taxes and costs keep fares far above what its
 * wealth suggests (Azul and GOL ≈ $115–120 a passenger in 2024, the model $56). Pairs with one end in the country get
 * the square root.
 */
const COUNTRY_FARE: Readonly<Record<string, number>> = { ID: 1.15, BR: 1.25 };
/**
 * Travel between two African countries (2026-12-11): Africa's factor (× 3) was fitted to its airlines' totals, which are
 * mostly domestic and intercontinental. Travel between African countries is small (visas, few links: about a fifth of
 * Africa's traffic, AFRAA) and the factor made it ≈ 3–4× too big (Johannesburg–Francistown 3,900 travellers a week each
 * way, TAAG 5.7 m passengers against a real ≈ 1.25 m); it gets the European level. Fares between African countries are
 * among the world's highest (AFRICA_CROSS_FARE). DATA_SOURCES "Africa between countries".
 */
const AFRICA_CROSS_BORDER = 1;
function regionDemand(world: EngineWorld, a: Airport, b: Airport): number {
  const ra = demandRegion(a.country, world.countries[a.country]?.continent);
  const rb = demandRegion(b.country, world.countries[b.country]?.continent);
  if (ra === 'AF' && rb === 'AF' && a.country !== b.country) return AFRICA_CROSS_BORDER;
  const fa = REGION_DEMAND[ra];
  const fb = REGION_DEMAND[rb];
  return fa === fb ? fa : Math.sqrt(fa * fb);
}

/**
 * Long journeys from poorer countries (2026-12-10): the gravity model's wealth term was fitted to European routes; on
 * flights longer than 2,000–4,000 km few people in poorer countries can afford the ticket. Measured long-haul routes
 * from EU airports (Eurostat S24) carry about 2.5× less, relative to the model, when the far country is below $3,000 GDP
 * per head than when it is above $35,000 (docs/DATA_SOURCES.md). The poorer end's wealth (40,000 = 1) counts once more
 * with this power, phased in between 2,000 and 4,000 km; rich pairs are unchanged.
 */
const LONG_WEALTH_EXP = 0.35;
const longHaulWealth = (poorer: number, km: number) =>
  poorer >= 1 || km <= 2000 ? 1 : Math.min(1, poorer) ** (LONG_WEALTH_EXP * Math.min(1, (km - 2000) / 2000));

// ─── Routes nobody flies (2026-12-07) ─────────────────────────────────────────────

/**
 * Travellers a route nobody flies can expect at most (per week and direction): the model's estimate g shrinks to
 * g / (1 + g / K). In Europe's open market low-cost airlines try almost every pair with enough travellers, so a pair
 * missing from a whole measured summer (Eurostat) is a pair below what a few weekly flights need. Measured against
 * Eurostat S24 from 24 big EU airports: of the pairs the gravity model rates at 1,200–5,000 travellers a week, only 30–70 %
 * have flights, and where they fly the real numbers are 0.6–0.8 of the estimate (docs/DATA_SOURCES.md). K grows with
 * distance: longer routes need more travellers for a viable schedule (bigger aircraft, a few flights a week).
 */
// 2026-12-20: the same for every distance (was 450 / 700 / 1,000): a long pair nobody flies isn't busier than a short one
// — a two-year play-test's Barcelona leisure airline flew Abidjan and Brazzaville (nobody flies them) at ≈ 50 % margins.
const UNSERVED_K = { short: 450, medium: 450, long: 450 };
/** Airports with at least this many real routes have complete destination lists (Wikipedia), so a pair missing from
 * such a list is not flown. Checked against the US DOT's ticket sample (2026-12-10): of 938 US pairs with ≥ 1,000
 * travellers a week, 80 % or more of them non-stop, 924 (99 %) are on a list at one end; of 1,612 with ≥ 300, 97 %. One
 * long list is enough (Tokyo Haneda's 220 routes don't include Tsushima), and two short lists together (both airports
 * have scheduled flights and name each other nowhere). */
const LISTED_ROUTES_MIN = 15;
/** Pairs missing from the data for politics, not for lack of travellers (EU and Russia/Belarus close their skies to
 * each other since 2022): not reduced. */
const BANNED_COUNTRIES = new Set(['RU', 'BY']);

/** True when the real data shows nobody (or hardly anybody) flying between two airports although it would show them
 * (see UNSERVED_K). */
export function knownUnserved(world: EngineWorld, a: Airport, b: Airport): boolean {
  const real = world.realAirlines;
  if (!real || BANNED_COUNTRIES.has(a.country) || BANNED_COUNTRIES.has(b.country)) return false;
  if (real.observedWeeklyPax(a.id, b.id) !== null || real.observedWeeklyPax(b.id, a.id) !== null) return false;
  if (real.travellers?.(a.id, b.id) || real.travellers?.(b.id, a.id) || real.countedPax?.(a.id, b.id)) return false;
  // Missing at an airport Eurostat measures: no flights in the measured summer, even if a list names an airline (new
  // since, winter-only or outdated — those fly a thin schedule, see competitorsOn).
  if (real.measuredAt(a.id) || real.measuredAt(b.id)) return true;
  if (real.on(a.id, b.id).length || real.on(b.id, a.id).length) return false;
  const na = real.routesAt(a.id).length;
  const nb = real.routesAt(b.id).length;
  return Math.max(na, nb) >= LISTED_ROUTES_MIN || Math.min(na, nb) > 0;
}

/** The weekly travellers of a route estimated by the gravity model, reduced when nobody flies it in reality. */
function unservedDemand(world: EngineWorld, a: Airport, b: Airport, km: number, weekly: number): number {
  if (!knownUnserved(world, a, b)) return weekly;
  const k = km < 1500 ? UNSERVED_K.short : km < 4000 ? UNSERVED_K.medium : UNSERVED_K.long;
  return weekly / (1 + weekly / k);
}

/** Travellers per week and direction between two airports by the US DOT's ticket sample (both directions averaged, as
 * the market is symmetric), or null without such data. */
function tripsBetween(world: EngineWorld, a: Airport, b: Airport): number | null {
  const real = world.realAirlines;
  const ab = real?.travellers?.(a.id, b.id) ?? null;
  const ba = real?.travellers?.(b.id, a.id) ?? null;
  if (!ab && !ba) return null;
  return ((ab?.weekly ?? 0) + (ba?.weekly ?? 0)) / (ab && ba ? 2 : 1);
}
/** Passengers a week each way counted by the airports on a busy route (both kinds of travellers), or null. Where Eurostat
 * or the US ticket sample measured the route, those count. */
function countedOn(world: EngineWorld, a: Airport, b: Airport): number | null {
  const real = world.realAirlines;
  const n = real?.countedPax?.(a.id, b.id) ?? null;
  return n === null || real!.observedWeeklyPax(a.id, b.id) !== null || tripsBetween(world, a, b) !== null ? null : n;
}
/** Counted passengers → the market's travellers, as MEASURED_DEMAND_FACTOR for Eurostat's (their numbers are a year's
 * average already), and the least share of them that are local travellers. */
const COUNTED_DEMAND_FACTOR = 1.2;
const COUNTED_LOCAL_SHARE = 0.6;
/** Measured trips → the market's travellers (calibrated against the real US airlines, see docs/DATA_SOURCES.md). */
const TRIPS_DEMAND_FACTOR = 1;

const marketCache = new WeakMap<EngineWorld, Map<string, Market>>();

/** The market between two airports (depends only on the world's data, so it is kept per world). */
export function market(world: EngineWorld, a: Airport, b: Airport): Market {
  let cache = marketCache.get(world);
  if (!cache) marketCache.set(world, (cache = new Map()));
  const key = `${a.id}|${b.id}`;
  let m = cache.get(key);
  if (!m) cache.set(key, (m = computeMarket(world, a, b)));
  return m;
}

function computeMarket(world: EngineWorld, a: Airport, b: Airport): Market {
  const km = Math.max(distanceKm(a, b), 50);
  const annualPax = gravityAnnualPax(world, a, b, km);
  // Where real passenger numbers were measured (Eurostat, summer), they replace the model's estimate: they include
  // package holidays and transfer passengers the model misses. Summer weeks are busier than the yearly average.
  const observed = world.realAirlines?.observedWeeklyPax(a.id, b.id) ?? null;
  // Some of them change planes at a hub on the way (Phase 6.1): those belong to the hub airlines' networks (see
  // transfers.ts), so only the local travellers count as this market.
  const local = observed !== null ? Math.max(observed * MIN_LOCAL_SHARE, observed - realTransfersOn(world, a.id, b.id)) : 0;
  // Unmeasured routes between cities that are measured from their other airports (Vienna–Orly next to Vienna–CDG):
  // the measured passengers already include travellers from around this airport, so only part of the estimate is new.
  const counted = observed === null ? measuredNearby(world, a, b) : 0;
  // US domestic trips (DB1B ticket sample, 2026-12-08): the travellers themselves, a year's average — they already are
  // local travellers (a trip's origin and final destination), whichever way they flew.
  const trips = observed === null ? tripsBetween(world, a, b) : null;
  // Busy routes elsewhere, counted by the airports (2026-12-27): a year's average, with those changing planes.
  const carried = observed === null && trips === null ? countedOn(world, a, b) : null;
  const countedLocal = carried === null ? 0 : Math.max(carried * COUNTED_LOCAL_SHARE, carried - (world.realAirlines?.on(a.id, b.id) ?? []).reduce((n, c) => n + (realLegTransfersWanted(world, c.airline, a.id, b.id)?.pax ?? 0), 0));
  const weeklyPax =
    observed !== null
      ? (local * MEASURED_DEMAND_FACTOR) / SUMMER_AVERAGE_SEASON
      : trips !== null
        ? trips * TRIPS_DEMAND_FACTOR
        : carried !== null
          ? countedLocal * COUNTED_DEMAND_FACTOR
          : unservedDemand(world, a, b, km, (annualPax / 52 / 2) * Math.max(0.25, 1 - counted));
  // Fewer business travellers fly to holiday resorts (2026-12-22, src/data/resorts.ts).
  const businessShare = Math.max(
    MIN_BUSINESS_SHARE,
    Math.min(0.4, Math.max(0.1, 0.1 + 0.15 * Math.min(wealth(world, a), wealth(world, b)))) * (1 - RESORT_BUSINESS_CUT * Math.max(RESORTS[a.id] ?? 0, RESORTS[b.id] ?? 0)),
  );
  // Who serves this market today? Typical aircraft size grows with distance; ~80 % of seats filled.
  const typicalSeats = km < 1500 ? 150 : km < 4000 ? 190 : 280;
  const flights = weeklyPax / (typicalSeats * 0.8);
  return {
    distanceKm: km,
    annualPax: observed !== null || trips !== null || carried !== null ? weeklyPax * 2 * 52 : annualPax,
    weeklyPax,
    observed: observed !== null || trips !== null || carried !== null,
    ...(carried !== null ? { counted: carried } : {}),
    ...(trips !== null ? { trips: true } : {}),
    businessShare,
    incumbentFlights: flights >= 3 ? Math.round(flights) : 0,
    connectingFlights: connectingEquivalent(km),
  };
}

// ─── Seasons ───────────────────────────────────────────────────────────────────

// Monthly demand relative to the yearly average (northern hemisphere), from typical European airport
// traffic patterns: holidaymakers peak in July/August, business travellers dip in August and at Christmas.
/** Average season factor of the months April–September (the Eurostat S24 window), to turn summer numbers into a yearly average. */
const SUMMER_AVERAGE_SEASON = 1.12;
/** At least this share of the measured passengers on a route are local travellers, however big the hubs at its ends. */
const MIN_LOCAL_SHARE = 0.45;
/**
 * Measured passengers are what the airlines carried at their fares and times; the choice model loses some travellers
 * to price, connections via other hubs and full flights. This brings the totals back to the measured ones when the
 * real airlines fly their real schedules (Phase 6.1 calibration; 1.15 → 1.5 on 2026-12-10, when the booking classes and
 * the seat limit for connecting passengers left Austrian's measured routes ≈ 25 % short: docs/DATA_SOURCES.md; then 1.35).
 */
const MEASURED_DEMAND_FACTOR = 1.35;
const LEISURE_SEASON = [0.75, 0.8, 0.9, 1.0, 1.05, 1.15, 1.3, 1.3, 1.1, 1.0, 0.8, 0.85];
const BUSINESS_SEASON = [0.95, 1.05, 1.1, 1.05, 1.05, 1.0, 0.85, 0.75, 1.05, 1.1, 1.1, 0.9];

/** How busy a month is at this airport for holidaymakers: southern hemisphere reversed, tropics flatter. */
function leisureSeason(a: Airport, month: number): number {
  const shifted = a.lat < -10 ? (month + 6) % 12 : month;
  const tropics = Math.abs(a.lat) < 15 ? 0.5 : 1;
  return 1 + (LEISURE_SEASON[shifted]! - 1) * tropics;
}

/** Demand this month relative to the yearly average (1 = average month). */
export function seasonFactor(a: Airport, b: Airport, businessShare: number, date: Date): number {
  const month = date.getUTCMonth();
  const leisure = (leisureSeason(a, month) + leisureSeason(b, month)) / 2;
  return businessShare * BUSINESS_SEASON[month]! + (1 - businessShare) * leisure;
}

/**
 * Other airlines' flights this month relative to their summer schedule (the frequencies in the data): airlines fly
 * fewer flights in quiet months, though not as many fewer as passengers (Phase 6.1).
 */
export function capacitySeason(a: Airport, b: Airport, date: Date): number {
  const m = (wealth: number) => Math.min(0.4, Math.max(0.1, 0.1 + 0.15 * wealth));
  return Math.min(1.15, (seasonFactor(a, b, m(1), date) / SUMMER_AVERAGE_SEASON) ** CAPACITY_SEASON_EXP);
}
/** How strongly capacity follows the seasons (1 = as strongly as demand). */
const CAPACITY_SEASON_EXP = 0.8;

/** Lowest winter demand relative to the summer on a measured route (few travellers still go when nobody flies). */
const WINTER_DEMAND_FLOOR = 0.1;
const WINTER_MONTHS = [10, 11, 0, 1, 2];

/**
 * Demand this month relative to the yearly average (2026-12-10): in winter on routes Eurostat measured in both seasons,
 * the measured winter travellers against the summer's (a Greek island ≈ 5 %, Innsbruck from London ≈ 5×), shaped over
 * the winter months by the seasonal model; otherwise (summer, unmeasured routes, past years' worlds) the model alone.
 */
export function demandSeason(world: EngineWorld, a: Airport, b: Airport, businessShare: number, date: Date): number {
  const model = seasonFactor(a, b, businessShare, date);
  if (!isWinterMonth(date)) return model;
  const f = world.realAirlines?.seasonFlights?.(a.id, b.id);
  if (!f || f.summerPax <= 0 || (f.winterPax <= 0 && f.winter <= 0 && f.summer <= 0)) return model;
  const ratio = Math.min(6, Math.max(WINTER_DEMAND_FLOOR, f.winterPax / f.summerPax));
  const winterAverage = WINTER_MONTHS.reduce((n, m) => n + seasonFactor(a, b, businessShare, new Date(Date.UTC(2001, m, 15))), 0) / WINTER_MONTHS.length;
  return SUMMER_AVERAGE_SEASON * ratio * (model / winterAverage);
}

/** IATA winter (roughly November to March): the real airlines fly their winter network. */
export const isWinterMonth = (date: Date) => date.getUTCMonth() >= 10 || date.getUTCMonth() <= 2;
const winterOnlyBase = new WeakMap<EngineWorld, Map<string, number>>();

/**
 * Other airlines' flights now relative to the frequencies in the data (2026-12-10): in summer the measured summer
 * schedule following the months; in winter the measured winter schedule (Eurostat winter 2023/24) — summer-only routes
 * rest, ski and winter-sun routes fly more. Without winter data (other regions, past years) the seasonal model.
 */
export function seasonCapacity(world: EngineWorld, a: Airport, b: Airport, date: Date): number {
  const f = world.realAirlines?.seasonFlights?.(a.id, b.id);
  if (!f || (!f.summer && !f.winter)) return capacitySeason(a, b, date);
  if (!isWinterMonth(date)) return f.summer > 0 ? capacitySeason(a, b, date) : 0;
  if (f.summer > 0) return Math.min(4, f.winter / f.summer);
  // Flown only in winter: the winter flights against the schedule the data gives these airlines.
  let byPair = winterOnlyBase.get(world);
  if (!byPair) winterOnlyBase.set(world, (byPair = new Map()));
  const key = `${a.id}>${b.id}`;
  let base = byPair.get(key);
  if (base === undefined) byPair.set(key, (base = (competitorsOn(world, a, b) ?? []).reduce((n, c) => n + c.weekly, 0)));
  return base > 0 ? Math.min(6, f.winter / 2 / base) : 0;
}

/** Weekly flights of a real route that the official statistics should show but don't (see competitorsOn). */
const THIN_ROUTE_WEEKLY = 3;

// ─── Real competitors (Phase 2.1a) ───────────────────────────────────────────────

/** Typical fare level of each airline type relative to the market fare. */
export const MODEL_FARE: Record<BusinessModel, number> = { legacy: 1.05, lowcost: 0.6, regional: 1.0, charter: 0.85 };
/**
 * Fare level of China's network airlines against the market fare (2026-12-11). Since 2023 Air China, China Eastern,
 * China Southern and Hainan have sold far below the usual network-airline premium (price wars on an oversupplied home
 * market; yields ≈ CNY 0.5 per passenger-km) and barely break even, while Spring Airlines (low-cost) earns ≈ 12 %. The
 * model had the big three at +22 … +27 % before overheads; cheaper fares for all of China instead pushed Spring to −14 %.
 * 0.75 brings them to +3 … +8 % before overheads at about their reported revenue per passenger (DATA_SOURCES).
 */
const CHINA_NETWORK_FARE = 0.75;
/** An airline's usual fare level (× the market fare): by its business model, for China's network airlines lower. */
/**
 * US low-cost airlines (2026-12-11, DATA_SOURCES "US low-cost airlines"): US market fares come from the DB1B ticket
 * sample, an average that already includes the low-cost airlines' own tickets, so 60 % of it (fitted to Ryanair in
 * Europe) was about half of what Southwest, JetBlue and Sun Country really earn. They sell at 72 % of it; the
 * ultra-low-cost airlines (Frontier, Spirit) stay at the low-cost level.
 */
export const US_ULCC: ReadonlySet<string> = new Set(['FFT', 'NKS']);
const US_LOWCOST_FARE = 0.72;
export const usLowcost = (airline: { id?: string; model: BusinessModel; country: string | null }) =>
  airline.model === 'lowcost' && airline.country === 'US' && !US_ULCC.has(airline.id ?? '');
/**
 * India's low-cost airlines (2026-12-11): IndiGo, Air India Express, SpiceJet and Akasa carry about 80 % of India's domestic
 * travellers and set its fares; full-service fares are barely higher. At 60 % of the market fare IndiGo took $55 a
 * passenger (real ≈ $80, FY 2024-25) and nearly every traveller, so its flights flew 91 % full and a Delhi start-up
 * filled at once. 0.7 of it, with India's fuel taxes (domesticFuelTax) (DATA_SOURCES "India's full flights").
 */
const IN_LOWCOST_FARE = 0.7;
/** Brazil's low-cost airlines (Azul, GOL) sell close to LATAM's fares (DATA_SOURCES "Brazil and São Paulo start-ups"). */
const BR_LOWCOST_FARE = 0.65;
/**
 * Airlines selling well above (or below) their type's usual fare level (2026-12-11), × their model's level. Thai Airways:
 * 2024 revenue THB 188 bn on 16.1 m passengers (≈ $330 a passenger with freight); at the network level the model gave
 * $220, about a quarter under its passenger revenue (Thailand's wealth sets the market fare, but most of Thai's
 * passengers are foreign tourists and long-haul travellers). × 1.3 gives $289 (DATA_SOURCES "Thai Airways").
 */
const AIRLINE_FARE: Readonly<Record<string, number>> = {
  THA: 1.3,
  // Cathay Pacific 2024: 56.0 HK cents of passenger revenue per seat-km (≈ 7.2 US cents), 22.8 m passengers, 83 % full;
  // with Hong Kong's travel fitted to its airport (2026-12-23) the model gave 5.3 US cents.
  CPA: 1.2,
  // Virgin Australia (year to June 2025): 84.9 % full, A$ 281 of revenue a passenger, between Jetstar and Qantas. At a low-cost
  // airline's level it flew 94 % full and its overflow filled every newcomer's flights (2026-12-30).
  VOZ: 1.3,
};
export function homeFare(airline: { id?: string; model: BusinessModel; country: string | null }): number {
  if (usLowcost(airline)) return US_LOWCOST_FARE;
  if (airline.model === 'lowcost' && airline.country === 'IN') return IN_LOWCOST_FARE;
  if (airline.model === 'lowcost' && airline.country === 'BR') return BR_LOWCOST_FARE;
  return MODEL_FARE[airline.model] * (airline.model === 'legacy' && airline.country === 'CN' ? CHINA_NETWORK_FARE : 1) * (AIRLINE_FARE[airline.id ?? ''] ?? 1);
}

export interface Competitor {
  airlineId: string;
  name: string;
  model: BusinessModel;
  /** Flights per week in this direction. */
  weekly: number;
  /** Where the weekly number comes from: official totals split between airlines, or the demand model. */
  source: SourceTag;
  fareFactor: number;
  seasonal: boolean;
  /** The AI changed this route in this game (frequency, fare, or it is new). */
  changed: boolean;
}

/** A non-stop offer on a route from the passengers' point of view (for the market share calculation). */
export interface Supplier {
  /** Flights per week in this direction. */
  weekly: number;
  /** Fare relative to the market fare. */
  fareFactor: number;
  /** 0…1: slow aircraft (turboprops on long routes) attract fewer travellers. */
  speed?: number;
}

/**
 * Paid extras of rival airlines by business model (2026-12-10), as the player's presets in businessModels.ts: low-cost
 * airlines charge for bags, seats, food and online booking (€19.50 a short trip, 2024 euros), charter/leisure airlines
 * for bags, seats and food (€17.50). Travellers count them as for the player's own extras (half for holidaymakers, all
 * and some dislike for business travellers): compared at the bare ticket price, low-cost rivals won nearly everyone —
 * Sydney–Melbourne gave Jetstar eight times Qantas's travellers.
 */
const RIVAL_EXTRAS_EUR: Record<BusinessModel, number> = { legacy: 0, regional: 0, lowcost: 19.5, charter: 17.5 };
const RIVAL_COUNTED = { leisure: 1 - UNNOTICED_LEISURE, business: 1 + FEE_DISLIKE_BUSINESS } as const;
/** Network rivals' frequent-flyer programmes: the pull of an established programme (as the player's, loyalty.ts PULL). */
const RIVAL_LOYALTY = { business: LOYALTY_PULL.business, leisure: LOYALTY_PULL.leisure } as const;
export const rivalExtrasUsd = (model: BusinessModel, longHaul: boolean, fareLevel: number) =>
  RIVAL_EXTRAS_EUR[model] * 1.08 * fareLevel * (longHaul ? LONG_HAUL_ANCILLARY : 1);

/**
 * How many travellers (the model's year average, each way) a route has for every seat its airlines fly in the summer, on
 * routes whose flights are modelled (2026-12-10). Measured on Eurostat's routes with at least 14 flights a week (S24):
 * the middle route has 0.81 (under 800 km) to 0.97 (1,500–3,000 km) travellers per seat, a quarter of the routes more
 * than 1.0 (full flights, room for newcomers), a tenth below 0.5 (half-empty flights). Modelled routes draw their place in
 * that spread from a stable hash of the airport pair, so a world outside Europe has over- and under-supplied routes like
 * Europe's (before: everywhere 0.71, so a newcomer found no route where travellers were left over). Long-haul keeps the
 * earlier 0.71: Europe's long-haul seats carry many connecting passengers the model adds separately.
 */
const SUPPLY_QUANTILES = [0.1, 0.25, 0.5, 0.75, 0.9];
const SUPPLY_RATIO: Record<'short' | 'medium' | 'long', number[]> = {
  short: [0.41, 0.56, 0.81, 1.0, 1.08],
  medium: [0.49, 0.68, 0.92, 1.07, 1.11],
  long: [0.56, 0.76, 0.97, 1.07, 1.11],
};
const LONG_HAUL_SUPPLY = 0.8 / SUMMER_AVERAGE_SEASON;
/**
 * Busy routes vary much less (2026-12-12): on Eurostat's routes with 5,000+ passengers a week the real load factor is
 * 0.77–0.92 for 80 % of them (0.79–0.91 from 10,000), on routes under 2,000 0.59–0.87. The table's wide spread mostly
 * holds small routes (and the gravity estimate's own error there); drawn on a country's trunk route it made Durban–
 * Johannesburg (20,000 travellers a week) a 44 %-full route and South African Airways' biggest loss. From BUSY_FROM
 * travellers a week the draw keeps BUSY_SPREAD of its distance from the middle.
 */
const BUSY_FROM = 5000;
const BUSY_SPREAD = 0.25;
function supplyRatio(a: string, b: string, km: number, weeklyPax = 0): number {
  if (km >= 3000) return LONG_HAUL_SUPPLY;
  const table = SUPPLY_RATIO[km < 800 ? 'short' : km < 1500 ? 'medium' : 'long'];
  const drawn = drawSupply(table, a, b);
  return weeklyPax >= BUSY_FROM ? table[2]! + (drawn - table[2]!) * BUSY_SPREAD : drawn;
}
function drawSupply(table: number[], a: string, b: string): number {
  const key = a < b ? a + b : b + a;
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  const u = Math.min(0.9, Math.max(0.1, (h >>> 0) / 4294967296));
  let i = 1;
  while (i < SUPPLY_QUANTILES.length - 1 && u > SUPPLY_QUANTILES[i]!) i++;
  const q0 = SUPPLY_QUANTILES[i - 1]!;
  const q1 = SUPPLY_QUANTILES[i]!;
  return table[i - 1]! + ((table[i]! - table[i - 1]!) * (u - q0)) / (q1 - q0);
}

/**
 * Full rivals pass their overflow on (2026-12-10): travellers choose flights by their appeal, but a rival whose flights
 * would carry more than they hold can't take them all — the rest book the other flights on the route (at a network
 * airline next to full low-cost flights, the "spill"). Estimated in a first pass of the travellers' choice
 * (economy travellers, day by day): each overfull rival's weight is cut so its passengers fit SPILL_LOAD of its seats;
 * the shares the choice model then gives the others grow accordingly. Without it, Sydney–Melbourne's low-cost flights
 * ran at 99 % and Qantas at 45 %, the overflow simply lost.
 */
const SPILL_LOAD = 0.92;

/** Key of an AI route in the save: "airline|A|B" with A < B. */
export const aiRouteKey = (airline: string, x: string, y: string) => (x < y ? `${airline}|${x}|${y}` : `${airline}|${y}|${x}`);

/**
 * An airline's weekly flights (one direction) on a route without official numbers, before the fleet check: its share of
 * the seats the market gets (supplyRatio), with its own aircraft, plus seats for the passengers changing planes at its
 * hub onto this route (2026-12-10: sized for local travellers only, Emirates flew a third of what its 270 aircraft
 * fly; on measured routes the real frequencies carry both).
 */
function modelledWeekly(world: EngineWorld, airline: RealAirline, from: Airport, to: Airport, m: Market, share: number, seasonal: boolean, charter: boolean): number {
  // Frequencies are the summer schedule, like the official ones (the winter one is smaller, see capacitySeason).
  // Trip-measured markets (US) count only the local travellers: the airlines' flights also carry those changing planes.
  const onboard = m.counted ?? (m.trips ? m.weeklyPax + (world.realAirlines?.on(from.id, to.id) ?? []).reduce((n, c) => n + (realLegTransfersWanted(world, c.airline, from.id, to.id)?.pax ?? 0), 0) : m.weeklyPax);
  // Seats the market gets, as on Europe's measured routes (supplyRatio). Each airline flies its share with its own
  // aircraft (2026-12-10: counting ordinary 150–280-seat aircraft gave wide-body airlines like Emirates twice the flights
  // their passengers fill).
  const seats = modelledSeatsPerFlight(world, airline, from, to, m);
  const local = (onboard / supplyRatio(from.id, to.id, m.distanceKm, onboard)) * share;
  const transfer = m.trips || m.counted ? 0 : (realLegTransfersWanted(world, airline, from.id, to.id)?.pax ?? 0) / TRANSFER_LOAD;
  return ((local + transfer) / seats) * (seasonal ? 0.5 : 1) * (charter ? 0.5 : 1);
}
/**
 * An airline's share of a modelled route's seats (2026-12-11): by the flying hours its fleet has per route it flies
 * (ROUTE_WEIGHT_POWER softens it), instead of an equal split. With equal shares the small airlines on a route were cut
 * back by their fleets (fleetFactor) and their seats simply went missing: India's domestic flights flew 91–99 % full,
 * IndiGo (425 aircraft) got as many travellers on a Delhi route as SpiceJet (54), and start-ups at Delhi filled at once.
 * Airlines without a known fleet count as the route's average.
 */
const ROUTE_WEIGHT_POWER = 1;
const routeWeights = new WeakMap<EngineWorld, Map<string, number | null>>();
function routeWeight(world: EngineWorld, airline: RealAirline): number | null {
  let cache = routeWeights.get(world);
  if (!cache) routeWeights.set(world, (cache = new Map()));
  const hit = cache.get(airline.id);
  if (hit !== undefined) return hit;
  let w: number | null = null;
  if (airline.fleet.length && !airline.era && !airline.modelled && !airline.startup) {
    let hours = 0;
    for (const f of airline.fleet) {
      let type: AircraftType | undefined;
      try {
        type = getAircraftType(f.type);
      } catch {
        type = undefined;
      }
      if (type && type.payloadT === undefined) hours += f.inService * WEEKLY_AVAILABLE_HOURS[type.category];
    }
    const routes = world.realAirlines?.routesOf(airline.id).length ?? 0;
    if (hours > 0 && routes > 0) w = Math.pow(hours / routes, ROUTE_WEIGHT_POWER);
  }
  cache.set(airline.id, w);
  return w;
}
export function routeShare(world: EngineWorld, airline: RealAirline, list: readonly RealAirline[]): number {
  if (list.length <= 1) return 1;
  const ws = list.map((a) => routeWeight(world, a));
  const known = ws.filter((w): w is number => w !== null);
  if (!known.length) return 1 / list.length;
  const avg = known.reduce((a, b) => a + b, 0) / known.length;
  const total = ws.reduce<number>((a, w) => a + (w ?? avg), 0);
  const mine = routeWeight(world, airline) ?? avg;
  return list.some((a) => a.id === airline.id) ? mine / total : mine / (total + mine);
}
/** Seats per flight of an airline on a route (its own aircraft; an ordinary one for airlines without a known fleet). */
function modelledSeatsPerFlight(world: EngineWorld, airline: RealAirline, from: Airport, to: Airport, m: Market): number {
  const typicalSeats = m.distanceKm < 1500 ? 150 : m.distanceKm < 4000 ? 190 : 280;
  const observed = world.realAirlines?.observedSeatsPerFlight(from.id, to.id) ?? null;
  return (airline.fleet.length && !airline.era && !airline.modelled && !airline.startup ? aircraftFor(airline, m.distanceKm, 2025, observed, { world, a: from, b: to })?.seats : null) ?? typicalSeats;
}

/** Weekly seats (one direction) of a real airline on a route without official frequencies, as competitorsOn flies it. */
export function modelledLegSeats(world: EngineWorld, airline: RealAirline, from: Airport, to: Airport): number {
  const m = market(world, from, to);
  const share = routeShare(world, airline, (world.realAirlines?.on(from.id, to.id) ?? []).map((c) => c.airline));
  const weekly = Math.max(1, modelledWeekly(world, airline, from, to, m, share, false, false) * fleetFactor(world, airline, from, to));
  return weekly * modelledSeatsPerFlight(world, airline, from, to, m);
}

/**
 * Routes with measured travellers but no airline in the destination lists (2026-12-11): Istanbul–Tehran carries ≈ 21,800
 * passengers a week each way (Eurostat) but neither airport's list names Turkish Airlines, so the player had it to
 * itself (100 % full at 1.4 × the fare). Such routes get the biggest airline with a hub at each end (modelled).
 *
 * The same for countries whose flights are banned while the data was measured (2026-12-22, EU–Russia since 2022,
 * India–Pakistan since 2025): once the ban ends in the game, those airlines come back. Before, a newcomer had
 * London–Moscow or Berlin–Moscow to itself at 50 % margins. The travellers are the model's estimate there.
 */
const UNLISTED_MIN_WEEKLY = 300;
/** Not tiny ones (Private Wings' few turboprops are the only airline with a hub at Berlin in the data). */
const UNLISTED_MIN_FLEET = 15;
const hubAirlineCache = new WeakMap<EngineWorld, Map<string, RealAirline | null>>();
function biggestHubAirline(world: EngineWorld, airportId: string): RealAirline | null {
  let cache = hubAirlineCache.get(world);
  if (!cache) hubAirlineCache.set(world, (cache = new Map()));
  if (cache.has(airportId)) return cache.get(airportId)!;
  let best: RealAirline | null = null;
  for (const a of world.realAirlines?.byId.values() ?? []) {
    if (!a.hubs.includes(airportId) || a.era || a.startup || a.model === 'charter' || fleetSize(a) < UNLISTED_MIN_FLEET) continue;
    if (!best || fleetSize(a) > fleetSize(best)) best = a;
  }
  cache.set(airportId, best);
  return best;
}
function unlistedFlyers(world: EngineWorld, from: Airport, to: Airport): { airline: RealAirline; weekly: number | null; seasonal: boolean; charter: boolean }[] {
  const real = world.realAirlines;
  if (!real) return [];
  const weekly = real.observedWeeklyPax(from.id, to.id)
    ?? countedOn(world, from, to)
    ?? (bannedInData(from.country, to.country) ? market(world, from, to).weeklyPax : 0);
  if (weekly < UNLISTED_MIN_WEEKLY) return [];
  const out = new Map<string, RealAirline>();
  for (const id of [from.id, to.id]) {
    const a = biggestHubAirline(world, id);
    if (a) out.set(a.id, a);
  }
  return [...out.values()].map((airline) => ({ airline, weekly: null, seasonal: false, charter: false }));
}
/** At most this much more than its own share an airline with aircraft to spare flies for fleet-limited rivals (see competitorsOn). */
const SPARE_TAKE = 0.25;
/**
 * Travellers the route's airlines have no aircraft for (2026-12-20). Where the model has more travellers than the
 * region's fleets can fly (South-East Asia, after its demand was fitted to the airlines' real passengers), the seats a
 * fleet-limited airline can't fly and nobody takes over were still counted as travellers, so a newcomer filled its flights
 * with them at full fares (a Singapore start-up: Singapore–Saigon 97 % full at a 63 % route margin, the airline +27 %).
 * In reality those trips don't happen at that price: fares rise and the market is smaller. Their share of the seats the
 * airlines would fly is taken out of the route's travellers on routes whose numbers are modelled (for the player's
 * airlines; the AI's own sums keep them).
 */
const unseatedCache = new WeakMap<EngineWorld, Map<string, number>>();
function unseatedOf(world: EngineWorld): Map<string, number> {
  let c = unseatedCache.get(world);
  if (!c) unseatedCache.set(world, (c = new Map()));
  return c;
}
export function unseatedShare(world: EngineWorld, from: Airport, to: Airport): number {
  const c = unseatedOf(world);
  const key = `${from.id}>${to.id}`;
  if (!c.has(key)) competitorsOn(world, from, to);
  return c.get(key) ?? 0;
}
/** Load of the seats added for an airline's own connecting passengers (as Europe's hub airlines' long-haul flights). */
const TRANSFER_LOAD = 0.85;

/**
 * The share of its modelled flights an airline can really fly with its fleet (2026-12-10). Outside Europe and the US most
 * frequencies are modelled from the demand of the city pair, given to whichever airlines are listed for it; Cathay
 * Pacific came to 1.16 times the hours its 151 aircraft can fly (Hong Kong–Zhengzhou 140 times a week), China Eastern
 * 1.89 times, all half empty. The modelled flights are cut so the airline flies at most FLEET_USE of the weekly hours
 * its fleet could fly — what Austrian, KLM and Ryanair reach on their measured networks (0.75–0.82). Airlines flying mostly
 * measured routes keep theirs (their fleet lists are often incomplete: Wizz Air's lists 118 of its ≈ 230 aircraft).
 */
const FLEET_USE = 0.8;
/** Share of modelled flying from which the limit begins to count (fully from half). */
const FLEET_LIMIT_FROM = 1 / 3;
const fleetFactors = new WeakMap<EngineWorld, Map<string, Map<string, number>>>();
/**
 * Per aircraft category (2026-12-11): hours of one size can't fly another size's routes. Counting the whole fleet let
 * South African Airways' spare A320 hours stand in for its four wide-bodies, which were given ≈ 40 long-haul round trips a
 * week (São Paulo 16, Perth 11.5) and flew half empty (−18 % against a real +4 %). With `from`/`to` the factor of the
 * category the route's aircraft belongs to, else the whole fleet's.
 */
export function fleetFactor(world: EngineWorld, airline: RealAirline, from?: Airport, to?: Airport): number {
  // Counted routes are really flown: an airline short of aircraft flies less elsewhere (computeFleetFactors).
  if (from && to && countedOn(world, from, to) !== null) return 1;
  if (!airline.fleet.length || airline.era || airline.modelled || airline.startup) return 1;
  let cache = fleetFactors.get(world);
  if (!cache) fleetFactors.set(world, (cache = new Map()));
  let factors = cache.get(airline.id);
  if (!factors) {
    cache.set(airline.id, (factors = new Map([['all', 1]]))); // while working it out
    computeFleetFactors(world, airline, factors);
  }
  if (from && to && factors.size > 1) {
    const key = `${from.id}>${to.id}`;
    let f = factors.get(key);
    if (f === undefined) {
      const ac = aircraftFor(airline, Math.max(distanceKm(from, to), 50), 2025, world.realAirlines?.observedSeatsPerFlight(from.id, to.id) ?? null, { world, a: from, b: to });
      f = (ac ? factors.get(ac.type.category) : undefined) ?? factors.get('all') ?? 1;
      factors.set(key, f);
    }
    return f;
  }
  return factors.get('all') ?? 1;
}
function computeFleetFactors(world: EngineWorld, airline: RealAirline, out: Map<string, number>): void {
  const real = world.realAirlines!;
  const available = new Map<string, number>();
  let all = 0;
  for (const f of airline.fleet) {
    let type: AircraftType | undefined;
    try {
      type = getAircraftType(f.type);
    } catch {
      type = undefined;
    }
    // Passenger aircraft only (Qatar's and Emirates' fleet lists include their freighters).
    if (type && type.payloadT === undefined) {
      const h = f.inService * WEEKLY_AVAILABLE_HOURS[type.category];
      available.set(type.category, (available.get(type.category) ?? 0) + h);
      all += h;
    }
  }
  const measured = new Map<string, number>();
  const modelled = new Map<string, number>();
  const routeCats: [string, string, string][] = [];
  let measuredAll = 0;
  let modelledAll = 0;
  for (const r of real.routesOf(airline.id)) {
    const A = world.airportById.get(r.a);
    const B = world.airportById.get(r.b);
    if (!A || !B) continue;
    // Measured routes need only their length: their market would ask for other airlines' connecting passengers, built
    // on fleet factors still being worked out (2026-12-11: results then depended on which airline was looked at first).
    const isMeasured = r.weeklyAB !== null || r.weeklyBA !== null;
    const km = Math.max(distanceKm(A, B), 50);
    const ac = aircraftFor(airline, km, 2025, real.observedSeatsPerFlight(A.id, B.id), { world, a: A, b: B });
    if (!ac) continue;
    const hours = roundTripHours(ac.type, km);
    const cat = ac.type.category;
    routeCats.push([A.id, B.id, cat]);
    const isCounted = !isMeasured && countedOn(world, A, B) !== null;
    if (isMeasured || isCounted) {
      const h = hours * (isCounted ? modelledWeekly(world, airline, A, B, market(world, A, B), routeShare(world, airline, real.on(A.id, B.id).map((c) => c.airline)), r.seasonal, r.charter) : ((r.weeklyAB ?? r.weeklyBA)! + (r.weeklyBA ?? r.weeklyAB)!) / 2);
      measured.set(cat, (measured.get(cat) ?? 0) + h);
      measuredAll += h;
    } else {
      const h = hours * modelledWeekly(world, airline, A, B, market(world, A, B), routeShare(world, airline, real.on(A.id, B.id).map((c) => c.airline)), r.seasonal, r.charter);
      modelled.set(cat, (modelled.get(cat) ?? 0) + h);
      modelledAll += h;
    }
  }
  // Fully from half modelled flying, fading out down to a third (2026-12-30). As a hard limit British Airways, at almost
  // exactly half, tripled its long-haul flights when Canada's demand was fitted (59 instead of 42 m passengers).
  const factor = (avail: number, meas: number, mod: number) => {
    const share = mod > 0 ? mod / (mod + meas) : 0;
    const weight = Math.min(1, Math.max(0, (share - FLEET_LIMIT_FROM) / (0.5 - FLEET_LIMIT_FROM)));
    return avail > 0 ? 1 - weight * (1 - Math.min(1, Math.max(0.25, (FLEET_USE * avail - meas) / (mod || 1)))) : 1;
  };
  out.set('all', factor(all, measuredAll, modelledAll));
  // A category only where the airline flies mostly modelled routes (as for the whole fleet above).
  // Only for airlines whose fleet as a whole has hours to spare (where one size's spare hours hid another's shortage).
  // Airlines already cut back as a whole keep that: applying sizes to them too moved Ethiopian, Thai, Delta and United by
  // 3–20 % of their passengers, more than their fleet lists are exact.
  if (modelledAll > measuredAll && out.get('all')! >= 1) {
    for (const [cat, mod] of modelled) out.set(cat, factor(available.get(cat) ?? 0, measured.get(cat) ?? 0, mod));
    // The airline's own routes looked up once (fleetFactor is asked for every rival on every route).
    for (const [a, b, cat] of routeCats) {
      const f = out.get(cat) ?? 1;
      out.set(`${a}>${b}`, f);
      out.set(`${b}>${a}`, f);
    }
  }
}

/**
 * The real airlines on a route (in this direction), including the AI's changes in this game (2.1b): new and closed
 * routes, changed frequencies and fares, bankrupt airlines. Routes without official numbers get frequencies from the
 * demand model: the flights the market needs at ~80 % load, shared between the airlines listed for the route.
 * Returns null when the game runs without real airline data.
 */
export function competitorsOn(
  world: EngineWorld,
  from: Airport,
  to: Airport,
  m = market(world, from, to),
  ai?: AiState,
): Competitor[] | null {
  const real = world.realAirlines;
  if (!real) return null;
  const base = real.on(from.id, to.id);
  const [a] = from.id < to.id ? [from.id, to.id] : [to.id, from.id];
  const forward = from.id === a;
  const added = (ai?.added[from.id < to.id ? `${from.id}|${to.id}` : `${to.id}|${from.id}`] ?? [])
    .filter((id) => !base.some((b) => b.airline.id === id))
    .flatMap((id) => {
      const airline = real.byId.get(id);
      return airline ? [{ airline, weekly: null as number | null, seasonal: false, charter: false }] : [];
    });
  // An airline that came later doesn't replace those that fly there in reality (2026-12-23: after the Russia ban, the first
  // newcomer on Berlin–Moscow made the home airlines vanish and left twice as many travellers as seats).
  const unlisted = base.length ? [] : unlistedFlyers(world, from, to).filter((u) => !added.some((x) => x.airline.id === u.airline.id));
  const list = [...base, ...added, ...unlisted];
  if (!list.length) return [];
  // The airlines that share the market's flights: those already there. A newcomer (the AI's own routes, with their own
  // frequency) flies on top (2026-12-23: counted here too, every new route took modelled flights away from the others and
  // mostly put fewer back, so seats went missing on thousands of routes in long games).
  const airlines = [...base, ...unlisted].map((c) => c.airline);
  // Routes at airports Eurostat measures that are missing there didn't fly in the measured summer: new routes since,
  // winter-only routes or outdated lists. They get a thin schedule (Phase 6.1).
  // (Not for unlisted airlines on a measured route: the measurement shows the flights are there.)
  const unmeasured = !unlisted.length && !m.counted && (real.measuredAt(from.id) || real.measuredAt(to.id));
  // Seats the market should get but an airline's fleet can't fly go to the airlines on the route that have aircraft to
  // spare (2026-12-11, at most SPARE_TAKE more than their own share): before, they simply went missing, and India's
  // domestic flights flew 91–99 % full next to fleet-limited Air India, SpiceJet and Akasa.
  const raw = new Map<string, number>();
  let lost = 0;
  let spareSeats = 0;
  for (const c of [...base, ...unlisted]) {
    if (c.weekly !== null) continue;
    const w = modelledWeekly(world, c.airline, from, to, m, routeShare(world, c.airline, airlines), c.seasonal, c.charter);
    raw.set(c.airline.id, w);
    const ff = fleetFactor(world, c.airline, from, to);
    const seats = modelledSeatsPerFlight(world, c.airline, from, to, m);
    if (ff < 1) lost += w * (1 - ff) * seats;
    else spareSeats += w * seats;
  }
  const extra = spareSeats > 0 ? Math.min(SPARE_TAKE, lost / spareSeats) : 0;
  // Seats nobody can fly (2026-12-20): their travellers leave the market (see unseatedShare).
  if (!m.observed && !unmeasured && list.every((c) => c.weekly === null)) {
    let wanted = 0;
    for (const c of list) wanted += (raw.get(c.airline.id) ?? 0) * modelledSeatsPerFlight(world, c.airline, from, to, m);
    unseatedOf(world).set(`${from.id}>${to.id}`, wanted > 0 ? Math.max(0, lost - extra * spareSeats) / wanted : 0);
  }
  const modelled = (airline: RealAirline, seasonal: boolean, charter: boolean) => {
    const ff = fleetFactor(world, airline, from, to);
    const w = (raw.get(airline.id) ?? modelledWeekly(world, airline, from, to, m, routeShare(world, airline, airlines), seasonal, charter)) * ff * (ff >= 1 ? 1 + extra : 1);
    return Math.max(1, Math.min(unmeasured ? THIN_ROUTE_WEEKLY : Infinity, Math.round(w * 2) / 2));
  };
  const result: Competitor[] = [];
  let orphaned = 0;
  for (const c of list) {
    const status = ai?.airlines[c.airline.id];
    const change = ai?.routes[aiRouteKey(c.airline.id, from.id, to.id)];
    if (change?.closed) continue;
    // Bankrupt (the others take over part of its flights in time, 2026-12-26), or taken over by the player (whose own
    // flights are the supply then).
    if (status && status.status !== 'active' && !(status.status === 'bankrupt' && status.refilled)) continue;
    const full = change ? (forward ? change.weeklyAB : change.weeklyBA) : (c.weekly ?? modelled(c.airline, c.seasonal, c.charter));
    // Part of its fleet grounded (2026-12-13): fewer flights while it lasts.
    // In court protection: flights given up (2026-12-26).
    const down = 1 - (1 - (ai?.grounded?.[c.airline.id] ?? 0)) * (1 - (status?.cut ?? 0));
    if (status?.status === 'bankrupt') {
      orphaned += full * status.refilled!;
      continue;
    }
    const weekly = down > 0 ? Math.round(full * (1 - down) * 2) / 2 : full;
    if (weekly <= 0) continue;
    result.push({
      airlineId: c.airline.id,
      name: c.airline.name,
      model: c.airline.model,
      weekly,
      // Official only if unchanged and the airline is alone on the route; a split of the route total is an estimate.
      source: !change && c.weekly !== null && list.length === 1 ? 'official' : 'modelled',
      fareFactor: change?.fare ?? homeFare(c.airline),
      seasonal: c.seasonal,
      changed: !!change,
    });
  }
  if (orphaned > 0 && result.length) {
    const more = Math.min(FAILURES.refillMost, 1 + orphaned / result.reduce((n, c) => n + c.weekly, 0));
    for (const c of result) Object.assign(c, { weekly: Math.round(c.weekly * more * 2) / 2, source: 'modelled', changed: true });
  }
  return result;
}

// ─── Cities with several airports ───────────────────────────────────────────────

/** Airports this close together serve the same city (Paris CDG/Orly, London's five, Milan, Vienna/Bratislava …). */
export const NEARBY_KM = 100;
/**
 * How readily travellers use another airport of the same city instead (0…1): less the further apart they are
 * (CDG–Orly 35 km ≈ 0.58, Heathrow–Stansted 64 km ≈ 0.41, Vienna–Bratislava 49 km ≈ 0.5).
 */
export const substitution = (km: number): number => (km >= NEARBY_KM ? 0 : 0.8 * (1 - km / 130));

/**
 * Share of the other airports' travellers who would consider this airport at all (calibrated so that Austrian, Ryanair,
 * Wizz Air and easyJet keep their Phase 6.1 results within about a point; the others stay with their own airport).
 */
export const NEARBY_DEMAND_SHARE = 0.5;
/** At most this many other airport pairs of the same two cities count (the closest ones), each with at least this weight. */
const MIN_NEARBY_WEIGHT = 0.15;
const MAX_NEARBY_MARKETS = 3;
/** How readily a traveller living around airport `home` uses airport `x` (1 if it is the same). */
const sideWeight = (x: Airport, home: Airport) => (x.id === home.id ? 1 : substitution(distanceKm(x, home)));

const nearbyCache = new WeakMap<EngineWorld, Map<string, { airport: Airport; s: number }[]>>();
/** Other airports of the same city with how readily travellers switch to them. */
export function nearbyAirports(world: EngineWorld, a: Airport): { airport: Airport; s: number }[] {
  let cache = nearbyCache.get(world);
  if (!cache) nearbyCache.set(world, (cache = new Map()));
  let list = cache.get(a.id);
  if (!list) {
    list = [];
    for (const b of world.airportById.values()) {
      if (b.id === a.id || b.size === 'small' || Math.abs(b.lat - a.lat) > 1 || Math.abs(b.lon - a.lon) > 3) continue;
      const km = distanceKm(a, b);
      if (km < NEARBY_KM) list.push({ airport: b, s: substitution(km) });
    }
    cache.set(a.id, list);
  }
  return list;
}

/** The other airports' routes that count for a route (the closest few with a real weight). */
export const nearbyCounted = (world: EngineWorld, from: Airport, to: Airport, ai?: AiState) =>
  nearbyCompetitors(world, from, to, ai).filter((n) => n.s >= MIN_NEARBY_WEIGHT).slice(0, MAX_NEARBY_MARKETS);

/** A typical share of local travellers on a measured route (the rest change planes at a hub; see market()). */
const TYPICAL_LOCAL_SHARE = 0.75;
/** Travellers a week of the same cities' other airports who would fly from this one too. */
export const nearbyTravellers = (world: EngineWorld, near: readonly { from: Airport; to: Airport; s: number }[]): number =>
  near.reduce((n, x) => n + x.s * nearbyMarket(world, x.from, x.to).weeklyPax, 0) * NEARBY_DEMAND_SHARE;

const nearbyMarketCache = new WeakMap<EngineWorld, Map<string, { weeklyPax: number; connectingFlights: number }>>();
/** The travellers of another airport pair of the same cities: a quicker estimate than market() (no hub transfer tables). */
function nearbyMarket(world: EngineWorld, a: Airport, b: Airport): { weeklyPax: number; connectingFlights: number } {
  let cache = nearbyMarketCache.get(world);
  if (!cache) nearbyMarketCache.set(world, (cache = new Map()));
  const key = `${a.id}|${b.id}`;
  let m = cache.get(key);
  if (!m) {
    const km = Math.max(distanceKm(a, b), 50);
    const observed = world.realAirlines?.observedWeeklyPax(a.id, b.id) ?? null;
    const weeklyPax =
      observed !== null
        ? (observed * TYPICAL_LOCAL_SHARE * MEASURED_DEMAND_FACTOR) / SUMMER_AVERAGE_SEASON
        : (tripsBetween(world, a, b) ?? 0) * TRIPS_DEMAND_FACTOR || (countedOn(world, a, b) ?? 0) * TYPICAL_LOCAL_SHARE * COUNTED_DEMAND_FACTOR || unservedDemand(world, a, b, km, (gravityAnnualPax(world, a, b, km) / 52 / 2) * Math.max(0.25, 1 - measuredNearby(world, a, b)));
    cache.set(key, (m = { weeklyPax, connectingFlights: connectingEquivalent(km) }));
  }
  return m;
}

const pairCache = new WeakMap<EngineWorld, Map<string, { from: Airport; to: Airport; s: number }[]>>();
/** The other airport pairs between the same two cities (weight ≥ 0.05), closest first; kept per world. */
function nearbyPairs(world: EngineWorld, from: Airport, to: Airport): { from: Airport; to: Airport; s: number }[] {
  let cache = pairCache.get(world);
  if (!cache) pairCache.set(world, (cache = new Map()));
  const key = `${from.id}|${to.id}`;
  let list = cache.get(key);
  if (!list) {
    list = [];
    const ends = (x: Airport) => [{ airport: x, s: 1 }, ...nearbyAirports(world, x)];
    for (const a of ends(from)) {
      for (const b of ends(to)) {
        if ((a.airport.id === from.id && b.airport.id === to.id) || a.airport.id === b.airport.id) continue;
        const s = a.s * b.s;
        if (s >= 0.05) list.push({ from: a.airport, to: b.airport, s });
      }
    }
    list.sort((x, y) => y.s - x.s);
    cache.set(key, list);
  }
  return list;
}

/** The largest substitution weight of a measured route between the same two cities from other airports (0 = none). */
function measuredNearby(world: EngineWorld, from: Airport, to: Airport): number {
  const real = world.realAirlines;
  if (!real) return 0;
  return nearbyPairs(world, from, to).find((p) => real.observedWeeklyPax(p.from.id, p.to.id) !== null || !!real.countedPax?.(p.from.id, p.to.id))?.s ?? 0;
}

/**
 * Competitors flying between the same two cities from other airports (e.g. Vienna–Paris CDG for a Vienna–Orly route),
 * with the weight travellers give them (the product of both ends' substitution).
 */
export function nearbyCompetitors(world: EngineWorld, from: Airport, to: Airport, ai?: AiState): { from: Airport; to: Airport; s: number; competitors: Competitor[] }[] {
  const real = world.realAirlines;
  if (!real) return [];
  const result: { from: Airport; to: Airport; s: number; competitors: Competitor[] }[] = [];
  for (const p of nearbyPairs(world, from, to)) {
    // Quick check before the full list: anybody in the data or added by the AI on that pair?
    const key = p.from.id < p.to.id ? `${p.from.id}|${p.to.id}` : `${p.to.id}|${p.from.id}`;
    if (!real.on(p.from.id, p.to.id).length && !ai?.added[key]?.length) continue;
    const competitors = competitorsOn(world, p.from, p.to, undefined, ai) ?? [];
    if (competitors.length) result.push({ ...p, competitors });
  }
  return result;
}

/**
 * Taxes on jet fuel for domestic flights (2026-12-11), paid by every airline. India: central excise (11 %) plus state
 * VAT of up to 25–30 % on aviation turbine fuel for domestic flights (international flights are exempt), so Indian
 * airlines pay about 1.3–1.5 × the world price; fuel is ≈ 40 % of IndiGo's costs. Without it IndiGo needed 0.6 × the
 * network fare and its flights flew 91 % full (DATA_SOURCES "India's full flights"). Brazil: state ICMS and federal
 * taxes on jet fuel for domestic flights put it at ≈ 1.35 × the US price (DATA_SOURCES "Brazil and São Paulo start-ups").
 */
const DOMESTIC_FUEL_TAX: Readonly<Record<string, number>> = { IN: 1.3, BR: 1.35 };
export const domesticFuelTax = (a: Airport, b: Airport): number => (a.country === b.country ? DOMESTIC_FUEL_TAX[a.country] ?? 1 : 1);
/** Fuel price at which fares were calibrated; fares follow fuel partly (fuel surcharges). */
const FARE_FUEL_REFERENCE = 2.2;

/** Average one-way fare in USD on this market (all passengers, economy and business mixed). */
export function marketFareUsd(world: EngineWorld, a: Airport, b: Airport, date: Date, fuelSpot = jetFuelSpot(date)): number {
  const km = Math.max(distanceKm(a, b), 50);
  // Within South-East Asia the geometric mean (2026-12-23): low-cost airlines from the poorer end set the prices there. The
  // plain mean put Singapore–Vietnam at Europe's level, a quarter above what Scoot earns per passenger-km.
  const [wa, wb] = [wealth(world, a), wealth(world, b)];
  const sea = (x: Airport) => demandRegion(x.country, world.countries[x.country]?.continent) === 'SEA';
  const meanWealth = sea(a) && sea(b) ? Math.sqrt(wa * wb) : (wa + wb) / 2;
  const fuelIndex = 1 + 0.35 * (fuelSpot / FARE_FUEL_REFERENCE - 1);
  // US domestic routes: the fares travellers really paid (DB1B 2024), without the US ticket taxes and fees, at the
  // 2024 fuel price (2026-12-08). Elsewhere the formula fitted to European routes.
  const paid = tripFareUsd(world, a, b);
  if (paid !== null) return ((paid * US_FARE_NET) / (1 + 0.35 * (FUEL_2024 / FARE_FUEL_REFERENCE - 1))) * fuelIndex;
  return (55 + 0.13 * km ** 0.92) * longHaulFare(km) * Math.min(1.25, Math.max(0.6, meanWealth ** 0.25)) * regionFare(world, a, b) * fuelIndex;
}

/**
 * Long-haul fares above the curve fitted to European routes (2026-12-10). Without it every network airline earned on short
 * flights and lost on long ones (British Airways −13 % on flights over 8,000 km, Emirates and Qatar −9 … −13 % in all),
 * the reverse of their reports, and earned 20–25 % less per long-haul passenger than they report. Rises from 5,000 km to
 * +20 % at 11,000 km and beyond (also on connecting passengers' through fares). More (+25…35 %) brought the Gulf airlines
 * closer to their reports but made the player's Austrian takeover far more profitable than the real Austrian.
 */
const LONG_FARE_UPLIFT = 0.2;
const LONG_FARE_FROM = 5000;
const LONG_FARE_TO = 11000;
const longHaulFare = (km: number): number => 1 + LONG_FARE_UPLIFT * Math.min(1, Math.max(0, (km - LONG_FARE_FROM) / (LONG_FARE_TO - LONG_FARE_FROM)));

/** Share of a US ticket's price the airline keeps: about 15 % are taxes and fees (7.5 % excise tax, segment fee,
 * passenger facility charge, September 11 security fee). */
const US_FARE_NET = 0.85;
/** Average US Gulf Coast jet fuel price in 2024 (US$ per gallon, EIA): the fuel price of the DB1B fares. */
const FUEL_2024 = 2.5;

/** Average one-way fare travellers paid between two US airports (both directions), or null without data. */
function tripFareUsd(world: EngineWorld, a: Airport, b: Airport): number | null {
  const real = world.realAirlines;
  const ab = real?.travellers?.(a.id, b.id) ?? null;
  const ba = real?.travellers?.(b.id, a.id) ?? null;
  const fares = [ab, ba].filter((t) => t?.fareUsd).map((t) => [t!.fareUsd!, t!.weekly] as const);
  if (!fares.length) return null;
  return fares.reduce((n, [f, w]) => n + f * w, 0) / fares.reduce((n, [, w]) => n + w, 0);
}

// ─── Costs ─────────────────────────────────────────────────────────────────────

/** Salary level of a country relative to Austria (where our salary figures come from). */
export function wageFactor(world: EngineWorld, country: string): number {
  const gdp = world.countries[country]?.gdpPerCapitaUsd ?? 10_000;
  return Math.min(1.25, Math.max(0.35, Math.sqrt(gdp / 62_930)));
}

/** Airport fee level: big, rich airports charge more. */
export function airportFactor(world: EngineWorld, a: Airport): number {
  const size = { large: 1, medium: 0.65, small: 0.45 }[a.size];
  const gdp = world.countries[a.country]?.gdpPerCapitaUsd ?? 10_000;
  return size * Math.min(1.4, Math.max(0.4, (gdp / 40_000) ** 0.4));
}

/** Employer cost per year (USD) at Austrian salary level. */
export const PILOT_COST_USD = { short: 135_000, long: 175_000 };
export const CABIN_CREW_COST_USD = 45_000;

/** Crew needed to keep one aircraft flying all week (several crews take turns). */
export function crewPerAircraft(type: AircraftType, seats: number, cabin?: CabinLayout) {
  const wide = type.category === 'widebody';
  // EU rules: at least one cabin crew member per 50 seats; long-haul service needs more, premium cabins even more.
  const cabinPerFlight = type.payloadT !== undefined ? 0 : Math.max(1, Math.ceil(seats / (wide ? 35 : 50))) + (cabin ? premiumCrew(type, cabin) : 0);
  return { pilots: wide ? 18 : 10, cabin: cabinPerFlight * (wide ? 8 : 5) };
}

/** Crew salaries for one aircraft per day (USD), paid whether it flies or not. */
export function crewCostPerDayUsd(world: EngineWorld, type: AircraftType, seats: number, hubCountry: string, cabin?: CabinLayout): number {
  const crew = crewPerAircraft(type, seats, cabin);
  const pilot = type.category === 'widebody' ? PILOT_COST_USD.long : PILOT_COST_USD.short;
  return ((crew.pilots * pilot + crew.cabin * CABIN_CREW_COST_USD) * wageFactor(world, hubCountry)) / 365;
}

/**
 * Overheads ("G&A"): head office, IT, marketing, insurance. A base for running an airline at all
 * plus an amount per aircraft in service (USD per year, Austrian salary level).
 */
const OVERHEAD_BASE_USD = 1_500_000;
const OVERHEAD_PER_AIRCRAFT_USD = 900_000;

export function overheadPerDayUsd(world: EngineWorld, hubCountry: string, activeAircraft: number): number {
  return ((OVERHEAD_BASE_USD + OVERHEAD_PER_AIRCRAFT_USD * activeAircraft) * wageFactor(world, hubCountry) * homeCosts(hubCountry).office) / 365;
}

/** EUROCONTROL-style en-route charge per flight: distance × weight factor × unit rate. */
function navigationChargeUsd(world: EngineWorld, type: AircraftType, from: Airport, to: Airport, km: number): number {
  // European unit rates (~€70–100) are among the world's highest; elsewhere charges are lower.
  const europe = world.countries[from.country]?.continent === 'EU' || world.countries[to.country]?.continent === 'EU';
  const unitRate = europe ? 80 : 45;
  return unitRate * (km / 100) * Math.sqrt(type.mtowKg / 1000 / 50);
}

// ─── A route week ──────────────────────────────────────────────────────────────

/** One flight of a timetable on this route, as the economics model sees it. */
export interface PlannedFlight {
  /** 0 = outbound (from → to), 1 = return. */
  dir: 0 | 1;
  /** Weekdays it departs (local time at its departure airport), bit 0 = Monday. */
  days: number;
  /** Local departure, minutes after midnight. */
  dep: number;
  type: AircraftType;
  seats: number;
  /** The aircraft's cabin (seats per class, products, pitch). */
  cabin: CabinLayout;
  /** The cabin's look against the usual one (2026-12-26). */
  look?: import('./cabinLook').LookDelta;
  ageYears: number;
  /** Years since the cabin was new or last refurbished (absent = the aircraft's age). */
  cabinAgeYears?: number;
  /** The saved flight ("pairId:dir"), for connecting passengers booked flight by flight (Phase 7.1). */
  key?: string;
  /** This flight's fares relative to the route's fares (default 1). */
  fare?: number;
  /** The aircraft's Wi-Fi and entertainment if fitted by the player (absent = typical; 2026-12-13). */
  onboard?: Hardware;
  /** Fuel and maintenance against the type's figures from upgrade kits (absent = none; 2026-12-22). */
  tech?: { fuel: number; maint: number };
}

export interface RoutePlan {
  type: AircraftType;
  seats: number;
  /** Cabin of the assumed aircraft (default: all economy). */
  cabin?: CabinLayout;
  /** Round trips per week. */
  frequency: number;
  /** Your economy fare relative to the market fare (1 = market fare). */
  fareFactor: number;
  /** Premium classes' fares relative to their market fares (default: market fare). */
  classFares?: ClassFares;
  ageYears: number;
  /** Years since the cabin was new or last refurbished (absent = the aircraft's age). */
  cabinAgeYears?: number;
  /** New routes take a few weeks until everybody knows them (0…1). */
  rampUp: number;
  /** The timetable; without it, a typical timetable for `frequency` round trips of `type` is assumed. */
  flights?: PlannedFlight[];
}

export interface RouteCosts {
  fuel: number;
  maintenance: number;
  airport: number;
  handling: number;
  navigation: number;
  distribution: number;
  /** Catering, amenities and lounges. */
  service: number;
  /** Emissions trading, CORSIA offsets, SAF premium (Phase 12.2). */
  climate: number;
}

/** Result per timetable flight (summed over its weekdays). */
export interface FlightResult {
  flights: number;
  seats: number;
  pax: number;
  /** Revenue, transfer passengers, classes and costs of this flight (all its days together; Phase 9.2). */
  revenue: number;
  transferPax: number;
  classes: Partial<Record<CabinClass, FlightClass>>;
  costs: RouteCosts;
  /** Seats sold per class and fare bucket, and the booking curve (Phase 9.3; the player's flights). */
  bookings?: { sold: Partial<Record<CabinClass, Record<string, number>>>; curve: Record<string, number> };
  /** Local arrival time, minutes after the departure day's midnight at the arrival airport. */
  arr: number;
  blockMin: number;
  /** Extras bought per economy passenger (USD; Phase 11.2 business model). */
  ancillaryPerPax?: number;
  /** Freight carried (Phase 11.5; added after the passengers, see cargo.ts): tonnes, space, revenue (USD, in `revenue`). */
  cargo?: { tonnes: number; capacity: number; revenue: number };
  /** Boarding of the player's flights (2026-12-12; cost in USD). */
  boarding?: import('./state').Boarding;
  /** Passengers and ticket revenue (USD) by kind of traveller (2026-12-22; not on charter flights). */
  mix?: TravellerMix;
}

/** One class of one flight (all its days together): seats, passengers carried, revenue, and the demand behind it. */
export interface FlightClass {
  seats: number;
  pax: number;
  revenue: number;
  /** Travellers who want this flight at its fares: in all, of them local business travellers and transfer passengers. */
  demand: number;
  business: number;
  transfer: number;
  /** The class's fare on this flight (USD, one way) and what transfer passengers pay of it. */
  fareUsd: number;
  transferYield: number;
}

export interface ClassResult {
  seats: number;
  pax: number;
  demand: number;
  revenue: number;
  /** Market fare of the class and your fare (USD, one way). */
  marketFareUsd: number;
  fareUsd: number;
}

export interface RouteWeek {
  /** Saved by airport incentives (USD), by the airport giving them (2026-12-13). */
  incentives?: Record<string, number>;
  /** Charges paid at each end (USD, after incentives; for growth deals, 2026-12-27). */
  charges?: Record<string, number>;
  /** Boarding of the player's flights (2026-12-12; cost in USD, booked as passenger compensation). */
  boarding?: import('./state').Boarding;
  /** Climate costs by scheme (USD) and the EU ETS tonnes paid for (Phase 12.2). */
  climateDetail?: { ets: number; corsia: number; saf: number; euTonnes: number; co2: number };
  /** Extras sold (USD; included in revenue; Phase 11.2). */
  ancillary?: number;
  flights: number;
  seats: number;
  demand: number;
  /** Demand this week relative to an average week (summer peak > 1, winter low < 1). */
  season: number;
  pax: number;
  loadFactor: number;
  /** Of the passengers, those changing planes at the hub (Phase 6.1). */
  transferPax: number;
  /** Your economy fare (USD). */
  fareUsd: number;
  revenue: number;
  costs: RouteCosts;
  blockHours: number;
  /** The timetable used (the plan's own, or the assumed typical one). */
  timetable: PlannedFlight[];
  /** Per timetable flight, in the same order. */
  byFlight: FlightResult[];
  /** Per cabin class (only classes you offer). */
  byClass: Partial<Record<CabinClass, ClassResult>>;
  /** Passengers' experience per class (for the reputation). */
  experience: Partial<Record<CabinClass, ExperienceSums>>;
  /** Of the revenue: paid by tour operators for seat blocks (Phase 11.4, set when bookings are applied). */
  charter?: number;
  /** Of the revenue: freight (Phase 11.5, see cargo.ts addCargo). */
  cargo?: { tonnes: number; capacity: number; revenue: number };
}

/** "Smooth minimum": passengers carried approach the seats offered without a hard edge (some flights fill, some don't). */
export const carried = (demand: number, seats: number) => (seats <= 0 ? 0 : (demand * seats) / (demand ** 4 + seats ** 4) ** 0.25);

/** A timed non-stop offer by somebody else, e.g. the player's flights when an AI airline does its sums. */
export interface TimedSupplierFlight {
  dir: 0 | 1;
  days: number;
  dep: number;
  cabin?: CabinLayout;
  /** This flight's fares relative to the supplier's fares (default 1). */
  fare?: number;
}

/** Brand reputation (0–100) and awareness (0–1) of an airline. */
export interface Brand {
  reputation: number;
  awareness: number;
}

/** Another airline's offer described in full (the player's, seen by an AI airline). */
export type ExtraSupplier = Supplier & { flights?: TimedSupplierFlight[]; cabin?: CabinLayout; classFares?: ClassFares; brand?: Brand };

/** The travellers' choice in one week, as the route model made it (both directions together). */
export interface FlowTrace {
  /** People flying a week: with the airline itself ('me'), each rival, `airline@airports` from the cities' other airports. */
  groups: Map<string, { pax: number; business: number }>;
  /** Seats a week of each rival on the route itself (both directions). */
  seats: Map<string, number>;
  /** People who take a connection with a stop. */
  connecting: { pax: number; business: number };
  /** By the hour they would like to leave: all of them, and those who choose the airline's own flights. */
  hours: { wish: number[]; mine: number[] };
}
export const newTrace = (): FlowTrace => ({ groups: new Map(), seats: new Map(), connecting: { pax: 0, business: 0 }, hours: { wish: new Array<number>(24).fill(0), mine: new Array<number>(24).fill(0) } });

/** Who else is on the route, seen from the airline being calculated. */
export interface RouteContext {
  /** Filled with who chose which airline (passenger flows, 2026-12-30); changes nothing. */
  trace?: FlowTrace;
  /** Airport incentives at each end (2026-12-13): share off the airport's charges, marketing money per departing passenger. */
  incentives?: (airportId: string, otherId: string) => { off: number; perPaxUsd: number } | null;
  /** The airline's free allowances and voluntary SAF (Phase 12.2). Default: an established airline, no extra SAF. */
  climate?: ClimateContext;
  /** Hardcore realism (Phase 12.4): detailed charges, local money, fuel by airport, payload limits. */
  hardcore?: HardcoreContext;
  /** The AI's changes in this game. */
  ai?: AiState;
  /** Leave this real airline out of the competitors (when calculating that airline's own route). */
  exclude?: string;
  /** More non-stop offers on the route, e.g. the player's flights when an AI airline does its sums. */
  extra?: ExtraSupplier[];
  /** Only these weekdays (bit 0 = Monday), e.g. to book a single day; default: the whole week. */
  days?: number;
  /** The calculated airline's reputation and awareness (default: neutral and well known). */
  brand?: Brand;
  /** Its frequent-flyer programme's pull on business travellers and holidaymakers (Phase 9.4; default none). */
  loyalty?: { business: number; leisure: number };
  /** The player's aircraft pay their airframe checks separately (Phase 4.2): hourly maintenance without them. */
  checksSeparate?: boolean;
  /** The world's state (Phase 5.1): fuel price, traffic growth, recessions and pandemics. Default: the real 2026 data. */
  conditions?: Conditions;
  /** Transfer passengers at the calculated airline's hub (Phase 6.1), per direction (0 = from → to). */
  transfer?: readonly [LegTransfers | null, LegTransfers | null];
  /** The player on the ground (Phase 7.3): contact gate or bus per hub flight, own lounge at the hub, partners' lounges. */
  ground?: GroundContext;
  /** The player's business model (Phase 11.2): extras, how prices are seen, sales channels, catering, airport deals. */
  model?: ModelContext;
  /** The player's onboard product against what is typical (2026-12-13, see onboard.ts). */
  onboard?: OnboardContext;
  /**
   * Planners' forecasts (2026-12-08): the fare a competitor will settle at once it has reacted to the calculated
   * airline's fare `own` (see managers.ts `rivalsSettle`); without it, competitors keep today's fares.
   */
  anticipate?: (c: Competitor, own: number, A: Airport, B: Airport) => number;
  /** Planners' forecasts: how many times today's flights a competitor will fly once it has answered the calculated
   * airline's arrival (a home rival defends its hub routes with more flights; see managers.ts `rivalsDefend`). */
  anticipateWeekly?: (c: Competitor, A: Airport, B: Airport) => number;
  /** A charter flight (Phase 11.4): the tour operator fills this share of every seat and pays this per flight (USD);
   * no ticket sales, no competitors, no connecting passengers, no sales costs. */
  charter?: { loadFactor: number; perFlightUsd: number };
}

export interface GroundContext {
  gateOf?: ReadonlyMap<string, 'contact' | 'remote'>;
  /** Flights at the airline's own piers: comfort, its share of them, and what passengers spend there (USD). */
  piers?: ReadonlyMap<string, { points: number; share: number; shops: number }>;
  /** Charges you are spared because you helped pay a project, by airport (airportWorks.ts). */
  waived?: ReadonlyMap<string, number>;
  /** Own handling and baggage work, by station (facilities.ts). */
  work?: ReadonlyMap<string, StationWork>;
  /** Own lounges (hub, bases) by airport: what one adds to a premium passenger's experience, and food and drinks per
   * visitor (USD). */
  lounges?: ReadonlyMap<string, { experience: number; visitorUsd: number }>;
  /** Airports where a partner's lounge is used. */
  partnerLounges?: ReadonlySet<string>;
}

/** Cruise speed assumed for other airlines' jets when generating their timetables. */
const GENERIC_CRUISE_KMH = 830;
const genericTurnMin = (longHaul: boolean) => (longHaul ? 120 : 45);

/** Is `a` the home end of this airline's route a–b (hub/base, else home country)? */
function homeAt(world: EngineWorld, airlineId: string, a: Airport, b: Airport): boolean {
  const airline = world.realAirlines?.byId.get(airlineId);
  if (!airline) return a.id < b.id;
  const bases = [...airline.hubs, ...airline.bases];
  if (bases.includes(a.id)) return true;
  if (bases.includes(b.id)) return false;
  if (airline.country === a.country) return true;
  if (airline.country === b.country) return false;
  return a.id < b.id;
}

/**
 * The generated timetable of another airline in one direction (local departure minutes and the share of days each
 * flight operates). Flights from its home airport leave in typical waves; flights from the other end are the
 * return legs after a turnaround.
 */
export function competitorDepartures(world: EngineWorld, airlineId: string, A: Airport, B: Airport, weekly: number, time: SimTime): { dep: number; arr: number; weight: number }[] {
  const weights = dailyWeights(weekly);
  if (!weights.length) return [];
  const km = Math.max(distanceKm(A, B), 50);
  const blockAB = blockMinutes(GENERIC_CRUISE_KMH, A, B, km);
  const long = blockAB > LONG_HAUL_MIN;
  const offA = utcOffsetMin(A.tz, time);
  const offB = utcOffsetMin(B.tz, time);
  let deps: number[];
  if (homeAt(world, airlineId, A, B)) {
    deps = long
      ? longTrips(blockAB, blockMinutes(GENERIC_CRUISE_KMH, B, A, km), offB - offA, weights.length, genericTurnMin(true), seedOf(airlineId + B.id)).map((x) => x.dep)
      : homeDepartures(weights.length, seedOf(airlineId + B.id));
  } else {
    const blockBA = blockMinutes(GENERIC_CRUISE_KMH, B, A, km);
    const seed = seedOf(airlineId + A.id);
    const home = blockBA > LONG_HAUL_MIN ? longTrips(blockBA, blockAB, offA - offB, weights.length, genericTurnMin(true), seed) : homeDepartures(weights.length, seed).map((dep) => ({ dep, ground: genericTurnMin(long) }));
    deps = home.map((x) => wrapDay(x.dep - offB + blockBA + x.ground + offA).min);
  }
  // Night curfews (Phase 7.2): flights leave when the airport opens, or early enough to land before the other one closes.
  const year = yearOf(time);
  return deps.map((dep, i) => {
    let d = dep;
    for (let k = 0; k < 16 && curfewAtTime(A.id, d, year)?.kind === 'ban'; k++) d += 30;
    for (let k = 0; k < 16 && curfewAtTime(B.id, d - offA + blockAB + offB, year)?.kind === 'ban'; k++) d -= 30;
    d = ((d % 1440) + 1440) % 1440;
    return { dep: d, arr: d - offA + blockAB + offB, weight: weights[i]! };
  });
}

const longTripCache = new Map<string, { dep: number; ground: number }[]>();
/** Usual departures of long round trips (2026-12-23), kept: they depend only on block times, clocks and the seed. */
function longTrips(out: number, back: number, shift: number, count: number, turn: number, seed: number): { dep: number; ground: number }[] {
  const key = `${out}|${back}|${shift}|${count}|${turn}|${seed % 60}`;
  let v = longTripCache.get(key);
  if (!v) longTripCache.set(key, (v = longDepartures({ out, back, shift }, count, turn, seed % 60)));
  return v;
}

/** A typical timetable for `frequency` round trips (used when a plan has none, e.g. for the AI's own sums). */
export function typicalTimetable(plan: RoutePlan, from: Airport, to: Airport, time: SimTime): PlannedFlight[] {
  const km = Math.max(distanceKm(from, to), 50);
  const out = blockMinutes(plan.type.cruiseKmh, from, to, km);
  const long = out > LONG_HAUL_MIN;
  const slots = Math.ceil(plan.frequency / 7);
  const offFrom = utcOffsetMin(from.tz, time);
  const offTo = utcOffsetMin(to.tz, time);
  const turn = Math.max(TURNAROUND_MIN[plan.type.category], genericTurnMin(long));
  const seed = seedOf(from.id + to.id);
  const deps = long ? longTrips(out, blockMinutes(plan.type.cruiseKmh, to, from, km), offTo - offFrom, slots, turn, seed) : homeDepartures(slots, seed).map((dep) => ({ dep, ground: turn }));
  const cabin = plan.cabin ?? economyCabin(plan.type, plan.seats);
  const flights: PlannedFlight[] = [];
  deps.forEach(({ dep, ground }, i) => {
    const days = i < slots - 1 ? DAYS_ALL : spreadDays(plan.frequency - 7 * (slots - 1));
    const back = wrapDay(dep - offFrom + out + ground + offTo);
    const common = { type: plan.type, seats: plan.seats, cabin, ageYears: plan.ageYears };
    flights.push({ dir: 0, days, dep, ...common }, { dir: 1, days: shiftDays(days, back.shift), dep: back.min, ...common });
  });
  return flights;
}

/** Aircraft assumed for other airlines' cabins: a typical short-haul and a typical long-haul type. */
const GENERIC_TYPES = { short: 'A20N', long: 'B789' } as const;
const modelCabins = new Map<string, CabinLayout>();
/** The cabin other airlines of this type usually offer on short or long routes (modelled). */
export function competitorCabin(model: BusinessModel, longHaul: boolean): CabinLayout {
  const key = `${model}|${longHaul}`;
  let cabin = modelCabins.get(key);
  if (!cabin) {
    cabin = modelCabin(getAircraftType(longHaul ? GENERIC_TYPES.long : GENERIC_TYPES.short), model, longHaul);
    modelCabins.set(key, cabin);
  }
  return cabin;
}

const CLASS_INDEX: Record<CabinClass, number> = { F: 0, J: 1, W: 2, Y: 3 };

/** Which class of a cabin suits a traveller wanting `wanted` best, and how appealing that is. */
function bestClass(
  cabin: readonly CabinSection[],
  wanted: CabinClass,
  segment: Segment,
  t: number,
  fare: (cls: CabinClass) => number,
  pull: (x: number) => number,
  product?: (cls: CabinClass) => number,
): { cls: CabinClass; appeal: number } | null {
  let best: { cls: CabinClass; appeal: number } | null = null;
  for (const s of cabin) {
    if (s.seats <= 0) continue;
    const appeal = classFit(wanted, s.cls, t) * pull(fare(s.cls)) * seatAppeal(segment, s, t) * (product ? product(s.cls) : 1);
    if (!best || appeal > best.appeal) best = { cls: s.cls, appeal };
  }
  return best;
}

/** The cabin's class closest to the one wanted: the same, else the next lower one, else the lowest there is. */
function nearestClass(cabin: readonly CabinSection[], wanted: CabinClass): CabinClass {
  const have = cabin.filter((s) => s.seats > 0).map((s) => CLASS_INDEX[s.cls]);
  const lower = have.filter((x) => x >= CLASS_INDEX[wanted]).sort((x, y) => x - y)[0];
  return CLASSES[lower ?? Math.max(...have)]!;
}

const NEUTRAL_BRAND: Brand = { reputation: START_REPUTATION, awareness: 1 };

/** A flight takes passengers from the airline's full ones up to this load. */
const RECAPTURE_LOAD = 0.92;
const RECAPTURE_MAX_MIN = 12 * 60;
/**
 * Travellers whose flight is full take another flight of the same airline that day (2026-12-25): RECAPTURE of them, fewer
 * the further away it leaves, as far as it has seats in their class. Before, they were lost even with an empty flight an
 * hour later: a taken-over Austrian turned away a fifth of its summer travellers and flew 70 % full. Connecting
 * passengers stay on the flights that connect. The real airlines' own sums (ctx.exclude) were fitted without it.
 */
function recapture(timetable: readonly PlannedFlight[], demand: number[][][], transfer: readonly number[][][], business: number[][][]): void {
  if (timetable.length < 3) return;
  const seats = timetable.map((f) => CLASSES.map((c) => f.cabin.reduce((n, s) => n + (s.cls === c ? s.seats : 0), 0)));
  for (const dir of [0, 1] as const) {
    for (let day = 0; day < 7; day++) {
      const today: number[] = [];
      timetable.forEach((f, i) => { if (f.dir === dir && hasDay(f.days, day)) today.push(i); });
      if (today.length < 2) continue;
      for (const cls of CLASSES) {
        const c = CLASS_INDEX[cls];
        const k = CLASSES.indexOf(cls);
        const room = today.map((i) => Math.max(0, RECAPTURE_LOAD * seats[i]![k]! - demand[i]![day]![c]!));
        if (!room.some((r) => r > 0)) continue;
        const gain = today.map(() => 0);
        const gainBusiness = today.map(() => 0);
        for (const i of today) {
          const d = demand[i]![day]![c]!;
          const n = seats[i]![k]!;
          const over = n > 0 ? d - Math.min(carried(d, n), n) : 0;
          if (over <= 0) continue;
          const local = over * (1 - transfer[i]![day]![c]! / d);
          const near = today.map((j) => (j === i ? 0 : Math.max(0, 1 - Math.abs(timetable[j]!.dep - timetable[i]!.dep) / RECAPTURE_MAX_MIN)));
          const weight = near.map((x, j) => x * room[j]!);
          const sum = weight.reduce((x, y) => x + y, 0);
          if (sum <= 0) continue;
          const moved = local * RECAPTURE * Math.max(...near.filter((_, j) => room[j]! > 0));
          const share = business[i]![day]![c]! / Math.max(1e-9, d - transfer[i]![day]![c]!);
          weight.forEach((w, j) => {
            gain[j]! += (moved * w) / sum;
            gainBusiness[j]! += (moved * share * w) / sum;
          });
        }
        today.forEach((i, j) => {
          if (gain[j]! <= 0) return;
          const fits = Math.min(1, room[j]! / gain[j]!);
          demand[i]![day]![c]! += gain[j]! * fits;
          business[i]![day]![c]! += gainBusiness[j]! * fits;
        });
      }
    }
  }
}

/** Forecast of one week on a route (both directions), in USD, flight by flight and class by class. */
export function routeWeek(world: EngineWorld, from: Airport, to: Airport, plan: RoutePlan, date: Date, ctx: RouteContext = {}): RouteWeek {
  const m = market(world, from, to);
  const time = fromDate(date);
  const t = haul(m.distanceKm);
  const cond = ctx.conditions;
  // In bad times airlines discount: fares follow demand a little (a 20 % drop in leisure demand ≈ 6 % lower fares).
  // Historical years: fares and the airline's own costs in the money of the time (fuel prices already are; for the
  // fare's fuel surcharge the price is turned into today's money first). Fuel burn and maintenance per hour come from
  // each aircraft type, so old types already cost more: they only follow consumer prices.
  const lv = cond?.levels ?? { prices: 1, fares: 1, costs: 1 };
  // Climate costs (Phase 12.2): carbon prices, and fares following the climate costs of a typical airline partly.
  const carbon = cond?.carbon ?? carbonUsd(realCarbonPrices(time), fx2024);
  const jetKg = jetUsdPerKg(cond ? cond.fuelSpot : jetFuelSpot(date));
  const climateCtx = ctx.climate ?? { free: benchmarkFreeShare(time), safExtra: 0 };
  const average =
    marketFareUsd(world, from, to, date, cond ? cond.fuelSpot / lv.prices : undefined) * (cond ? cond.demand(from, to, 'leisure') ** 0.3 : 1) * lv.fares +
    Math.max(0, climateFareUsd(from, to, m.distanceKm, time, carbon, jetKg, world.countries));
  // Ticket taxes travellers pay on top (Phase 12.2), against the calibration year's.
  const perUsd = cond?.perUsd ?? fx2024;
  const taxFactor = [0, 1].map((d) => {
    const [x, y] = d === 0 ? [from, to] : [to, from];
    return {
      business: taxDemandFactor(x, y, m.distanceKm, time, average, lv.fares, perUsd, 'business'),
      leisure: taxDemandFactor(x, y, m.distanceKm, time, average, lv.fares, perUsd, 'leisure'),
    };
  });
  const marketFare = (cls: CabinClass) => average * classFareRatio(cls, t);
  const myFactor = (cls: CabinClass) => fareFactorOf(cls, plan.fareFactor, plan.classFares);
  const biz = m.businessShare;
  const season = demandSeason(world, from, to, biz, date);
  const timetable = plan.flights ?? typicalTimetable(plan, from, to, time);
  // Onboard product (2026-12-13): each flight's product per class against what is typical for the airline.
  const deltas = new Map<string, ProductDelta>();
  // A route can have its own meals and kits (2026-12-22).
  const routeOnboard = ctx.onboard?.forRoute ? ctx.onboard.forRoute(from.id, to.id) : ctx.onboard;
  const deltaOf = (i: number, cls: CabinClass): ProductDelta | null => {
    const ob = routeOnboard;
    if (!ob) return null;
    const key = `${i}|${cls}`;
    let d = deltas.get(key);
    if (!d) {
      const f = timetable[i]!;
      d = productDelta(ob, { typeId: f.type.id, ...(f.onboard ? { onboard: f.onboard } : {}), ...(f.look ? { look: f.look } : {}), cabin: f.cabin }, f.type, cls, m.distanceKm, t);
      deltas.set(key, d);
    }
    return d;
  };
  // Business and first class guests choose a little by the lounge they wait in, too (2026-12-26; a contract lounge = 0).
  const loungePts = (i: number, cls: CabinClass): number => {
    if (!ctx.ground || (cls !== 'J' && cls !== 'F')) return 0;
    const at = (timetable[i]!.dir === 0 ? from : to).id;
    return LOUNGE_CHOICE * (ctx.ground.lounges?.get(at)?.experience ?? (ctx.ground.partnerLounges?.has(at) ? PARTNER_LOUNGE_EXPERIENCE : 0));
  };
  const onboardPull = (i: number, segment: Segment) => (ctx.onboard ? (cls: CabinClass) => productAppeal(seenPoints(ctx.onboard!.kind, deltaOf(i, cls)!.points + loungePts(i, cls), segment === 'business'), segment === 'business') : undefined);
  const longHaul = blockMinutes(GENERIC_CRUISE_KMH, from, to, m.distanceKm) > LONG_HAUL_MIN;
  const jetBlock = BLOCK_OVERHEAD_H + (m.distanceKm * ROUTING_FACTOR) / 830;
  const ends = [from, to] as const;
  const offsets = ends.map((a) => utcOffsetMin(a.tz, time));
  const days = ctx.days ?? DAYS_ALL;
  const myBrand = ctx.brand ?? NEUTRAL_BRAND;

  // Per timetable flight: block time, arrival, appeal from speed (slow aircraft lose travellers on long routes).
  const info = timetable.map((f) => {
    const A = ends[f.dir];
    const B = ends[1 - f.dir]!;
    const blockMin = blockMinutes(f.type.cruiseKmh, A, B, m.distanceKm);
    return {
      blockMin,
      arr: f.dep - offsets[f.dir]! + blockMin + offsets[1 - f.dir]!,
      speed: Math.min(1, jetBlock / blockHours(f.type, m.distanceKm)) ** 2,
    };
  });
  // Demand per flight, weekday and class (F, J, W, Y), and the part of it that are transfer passengers.
  const demand = timetable.map(() => Array.from({ length: 7 }, () => [0, 0, 0, 0]));
  const transferDemand = timetable.map(() => Array.from({ length: 7 }, () => [0, 0, 0, 0]));
  // Of the local travellers, those on business (they book late and pay more; Phase 9.3 booking classes).
  const businessDemand = timetable.map(() => Array.from({ length: 7 }, () => [0, 0, 0, 0]));

  // Charter flights (Phase 11.4): the tour operator fills the aircraft.
  if (ctx.charter) {
    timetable.forEach((f, i) => {
      for (let day = 0; day < 7; day++) {
        if (!hasDay(days, day) || !hasDay(f.days, day)) continue;
        for (const s of f.cabin) if (s.seats > 0) demand[i]![day]![CLASS_INDEX[s.cls]]! += s.seats * ctx.charter!.loadFactor;
      }
    });
  }
  for (const dir of [0, 1] as const) {
    if (ctx.charter) continue;
    const A = ends[dir];
    const B = ends[1 - dir]!;
    // Competition: the real airlines on this route with their current frequencies and fares (they react to price cuts
    // themselves, month by month, see ai.ts) or, without real airline data, "invisible incumbents" that are assumed to
    // match about half of any price cut right away.
    const competitors = competitorsOn(world, A, B, undefined, ctx.ai)?.filter((c) => c.airlineId !== ctx.exclude) ?? null;
    const capSeason = seasonCapacity(world, A, B, date);
    const relative = (x: number) => (!competitors && x < 1 ? 1 - INCUMBENT_PRICE_MATCH * (1 - x) : x);
    type Other = { dep: number; arr: number; weight: number; fare: (cls: CabinClass) => number; speed: number; group: string; days?: number; cabin: CabinLayout; brand: Brand; pf?: Airport; pt?: Airport; extras?: number; model?: BusinessModel; seats?: number };
    const others: Other[] = [];
    // Cities with several airports: the other airports' routes between the same two cities (see nearbyCompetitors).
    const near = competitors ? nearbyCounted(world, A, B, ctx.ai) : [];
    if (competitors) {
      for (const c of competitors) {
        const cabin = competitorCabin(c.model, longHaul);
        const brand = { reputation: MODEL_REPUTATION[c.model] + PUNCTUAL_REPUTATION * rivalPunctual(ctx, c.airlineId) + youthPoints(ctx.ai, c.airlineId), awareness: 1 };
        // Competitors' capacity grows with the market over the years, follows the seasons and is cut in a slump.
        const weekly = c.weekly * (cond?.growth(A, B) ?? 1) * (cond?.capacity(A, B, c.model) ?? 1) * capSeason * (ctx.anticipateWeekly ? ctx.anticipateWeekly(c, A, B) : 1);
        const cf = ctx.anticipate ? ctx.anticipate(c, plan.fareFactor, A, B) : c.fareFactor;
        const extras = rivalExtrasUsd(c.model, longHaul, lv.fares) / Math.max(1, marketFare('Y') * cf);
        const rival = world.realAirlines?.byId.get(c.airlineId);
        const seats = rival ? aircraftFor(rival, m.distanceKm, date.getUTCFullYear(), world.realAirlines!.observedSeatsPerFlight(A.id, B.id), { world, a: A, b: B })?.seats : undefined;
        for (const d of competitorDepartures(world, c.airlineId, A, B, weekly, time)) others.push({ ...d, fare: () => cf, speed: 1, group: c.airlineId, cabin, brand, extras, model: c.model, seats });
      }
      // Flights between the same cities from their other airports (weighed per market below).
      for (const n of near) {
        for (const c of n.competitors) {
          if (c.airlineId === ctx.exclude) continue;
          const cabin = competitorCabin(c.model, longHaul);
          const brand = { reputation: MODEL_REPUTATION[c.model] + PUNCTUAL_REPUTATION * rivalPunctual(ctx, c.airlineId) + youthPoints(ctx.ai, c.airlineId), awareness: 1 };
          const weekly = c.weekly * (cond?.growth(n.from, n.to) ?? 1) * (cond?.capacity(n.from, n.to, c.model) ?? 1) * seasonCapacity(world, n.from, n.to, date);
          for (const d of competitorDepartures(world, c.airlineId, n.from, n.to, weekly, time)) {
            others.push({ ...d, fare: () => c.fareFactor, speed: 1, group: `${c.airlineId}@${n.from.id}${n.to.id}`, cabin, brand, pf: n.from, pt: n.to, extras: rivalExtrasUsd(c.model, longHaul, lv.fares) / Math.max(1, marketFare('Y') * c.fareFactor), model: c.model });
          }
        }
      }
    } else {
      const cabin = competitorCabin('legacy', longHaul);
      for (const d of competitorDepartures(world, 'incumbent', A, B, m.incumbentFlights * (cond?.growth(A, B) ?? 1) * (cond?.capacity(A, B, 'legacy') ?? 1), time)) {
        others.push({ ...d, fare: () => 1, speed: 1, group: 'incumbent', cabin, brand: NEUTRAL_BRAND });
      }
    }
    (ctx.extra ?? []).forEach((x, i) => {
      const fare = (cls: CabinClass) => fareFactorOf(cls, x.fareFactor, x.classFares);
      const brand = x.brand ?? NEUTRAL_BRAND;
      const cabin = x.cabin ?? competitorCabin('legacy', longHaul);
      if (x.flights) {
        for (const f of x.flights.filter((f) => f.dir === dir)) {
          const arr = f.dep - offsets[dir]! + blockMinutes(GENERIC_CRUISE_KMH, A, B, m.distanceKm) + offsets[1 - dir]!;
          const own = f.fare ?? 1;
          others.push({ dep: f.dep, arr, weight: 1, fare: own === 1 ? fare : (cls) => fare(cls) * own, speed: x.speed ?? 1, group: `extra${i}`, days: f.days, cabin: f.cabin ?? cabin, brand });
        }
      } else {
        for (const d of competitorDepartures(world, `extra${i}`, A, B, x.weekly, time)) others.push({ ...d, fare, speed: x.speed ?? 1, group: `extra${i}`, cabin, brand });
      }
    });
    const mineIdx = timetable.map((f, i) => (f.dir === dir ? i : -1)).filter((i) => i >= 0);
    if (!mineIdx.length && !ctx.trace) continue;

    // Travellers living near the same cities' other airports who would use this airport too: they join this route's
    // travellers, counted by how readily they would come here (Phase 8.3 fix for cities with several airports).
    const nearbyPax = nearbyTravellers(world, near);
    // Travellers no airline has seats for leave the market for a newcomer (2026-12-20, see unseatedShare). The real
    // airlines' own sums (exclude = themselves) keep them: their results were fitted with their flights full of them.
    const unseated = ctx.exclude ? 0 : unseatedShare(world, A, B);
    const M = { m: { weeklyPax: m.weeklyPax * (1 - unseated) + nearbyPax, connectingFlights: m.connectingFlights } };
    const mineWeight = 1;
    const otherWeight = others.map((o) => o.weight * (o.pf ? sideWeight(o.pf, A) * sideWeight(o.pt!, B) : 1));
    // Full rivals pass their overflow on (2026-12-10, see SPILL_LOAD): a first, economy-only pass counts each rival's
    // travellers per day; the second pass cuts the weight of rivals with more than SPILL_LOAD of their seats wanted.
    const rivalWanted = new Map<string, number>();
    const rivalScale = new Map<string, number>();
    for (let pass = 0; pass < (others.length ? 2 : 1); pass++) {
    const estimate = others.length > 0 && pass === 0;
    if (pass === 1) {
      const cap = new Map<string, number>();
      others.forEach((o, j) => {
        if (o.pf) return;
        const flying = o.days === undefined ? 7 : [0, 1, 2, 3, 4, 5, 6].filter((d) => hasDay(o.days!, d) && hasDay(days, d)).length;
        cap.set(o.group, (cap.get(o.group) ?? 0) + (o.seats ?? totalSeats(o.cabin)) * otherWeight[j]! * flying);
      });
      if (ctx.trace) for (const [g, c] of cap) ctx.trace.seats.set(g, (ctx.trace.seats.get(g) ?? 0) + c);
      for (const [g, want] of rivalWanted) {
        const c = cap.get(g);
        if (c && want > c * SPILL_LOAD) rivalScale.set(g, (c * SPILL_LOAD) / want);
      }
      if (!rivalScale.size && !mineIdx.length && !ctx.trace) break;
    }
    for (const segment of ['business', 'leisure'] as const) {
      // The first pass looks at holidaymakers only (the bulk of travellers), counted for everybody.
      if (estimate && segment === 'business') continue;
      const segShare = estimate ? 1 : segment === 'business' ? biz : 1 - biz;
      // Holidaymakers react much more strongly to price than business travellers; cheaper fares also make more
      // people fly at all ("stimulation").
      const pull = (x: number) => Math.max(0.3, x) ** (segment === 'business' ? -1.2 : -2.6);
      // Business model (Phase 11.2): travellers compare the ticket price plus the extras they count (holidaymakers about
      // half, business travellers all and more), and business travellers book through agents (an airline selling only
      // on its website reaches fewer of them).
      const md = ctx.model;
      const extrasShare = md ? md.ancillaryUsd[longHaul ? 'long' : 'short'] / Math.max(1, marketFare('Y') * myFactor('Y')) : 0;
      const seen = md ? 1 + md.counted[segment] * extrasShare : 1;
      const myBrandAppeal =
        brandAppeal(segment, myBrand.reputation, myBrand.awareness) * (ctx.loyalty?.[segment] ?? 1) * (md && segment === 'business' ? md.businessReach : 1) * safPull(ctx.climate, segment);
      for (const wanted of CLASSES) {
        if (estimate && wanted !== 'Y') continue;
        const classShare = estimate ? 1 : classDemandShare(segment, wanted, t);
        if (classShare < 1e-4) continue;
        // Each flight's best class for these travellers, and its appeal (class, seat, price, brand, speed).
        // Each flight can be priced above or below the route's fares (by its time of day, Phase 9.3 per-flight fares).
        const mine = mineIdx.map((i) => bestClass(timetable[i]!.cabin, wanted, segment, t, (c) => relative(myFactor(c) * (timetable[i]!.fare ?? 1) * (c === 'Y' || c === 'W' ? seen : 1)), pull, onboardPull(i, segment)));
        // Rivals with paid extras are compared at their ticket price plus the extras travellers count (as the player's
        // own extras above); network rivals' frequent flyers prefer them (2026-12-10, see RIVAL_EXTRAS_EUR).
        const theirs = others.map((o) => {
          const seenO = o.extras ? 1 + RIVAL_COUNTED[segment] * o.extras : 1;
          // Rivals known for their service (Skytrax top 20) offer more than the typical product the player is compared with.
          const lead = ctx.onboard ? rivalProduct(o.group, t) : 0;
          return bestClass(o.cabin, wanted, segment, t, seenO === 1 ? o.fare : (c) => o.fare(c) * (c === 'Y' || c === 'W' ? seenO : 1), pull, lead ? () => productAppeal(lead, segment === 'business') : undefined)?.appeal ?? 0;
        });
        const theirBrand = others.map((o) => brandAppeal(segment, o.brand.reputation, o.brand.awareness) * (o.model === 'legacy' ? 1 + RIVAL_LOYALTY[segment] : 1));
        const firstClass = mine.find(Boolean)?.cls ?? 'Y';
        // Cheaper fares make more people fly at all, flight by flight (each flight's own fare level).
        const stimulation = mineIdx.map((i) => Math.max(0.3, myFactor(firstClass) * (timetable[i]!.fare ?? 1) * seen) ** (segment === 'business' ? -0.6 : -1.6));
        const cache = new Map<string, number[]>();
        const hourCache = new Map<string, HourShare[]>();
        for (let day = 0; day < 7; day++) {
          if (!hasDay(days, day)) continue;
          const today = mineIdx.map((i, k) => (hasDay(timetable[i]!.days, day) && mine[k] ? k : -1)).filter((k) => k >= 0);
          if (!today.length && !(ctx.trace && !estimate)) continue;
          const otherIdx = others.map((o, j) => ((o.days === undefined || hasDay(o.days, day)) && otherWeight[j]! > 0 ? j : -1)).filter((j) => j >= 0);
          const scaleOf = (g: string) => rivalScale.get(g) ?? 1;
          const key = `${today.join(',')}|${otherIdx.length}`;
          let shares = cache.get(key);
          if (!shares) {
            const options: DayOption[] = [
              ...today.map((k) => {
                const i = mineIdx[k]!;
                return { dep: timetable[i]!.dep, arr: info[i]!.arr, pull: mine[k]!.appeal * info[i]!.speed * myBrandAppeal, weight: mineWeight, group: 'me' };
              }),
              ...otherIdx.map((j) => {
                const o = others[j]!;
                return { dep: o.dep, arr: o.arr, pull: theirs[j]! * o.speed * theirBrand[j]!, weight: otherWeight[j]! * scaleOf(o.group), group: o.group };
              }),
            ];
            shares = dayShares(options, segment, longHaul, M.m.connectingFlights / 7, CONNECTING_PULL, ctx.trace && !estimate ? hourCache.set(key, []).get(key) : undefined);
            cache.set(key, shares);
          }
          const world5 = (cond ? cond.growth(A, B) * cond.demand(A, B, segment) : 1) * taxFactor[dir]![segment];
          const travellers = (M.m.weeklyPax / 7) * segShare * classShare * weekdayFactor(segment, day) * season * plan.rampUp * world5;
          if (estimate) {
            otherIdx.forEach((j, n) => {
              const g = others[j]!.group;
              // Their cheap fares make more people fly too (stimulation, as for the airline's own flights).
              const o = others[j]!;
              const stim = Math.max(0.3, o.fare('Y') * (o.extras ? 1 + RIVAL_COUNTED[segment] * o.extras : 1)) ** (segment === 'business' ? -0.6 : -1.6);
              rivalWanted.set(g, (rivalWanted.get(g) ?? 0) + (travellers / Math.max(0.05, plan.rampUp)) * stim * shares![today.length + n]!);
            });
            continue;
          }
          if (ctx.trace) {
            const isBusiness = segment === 'business';
            const note = (g: string, pax: number) => {
              const at = ctx.trace!.groups.get(g) ?? ctx.trace!.groups.set(g, { pax: 0, business: 0 }).get(g)!;
              at.pax += pax;
              if (isBusiness) at.business += pax;
            };
            let left = 1;
            today.forEach((k, n) => { note('me', travellers * stimulation[k]! * shares![n]!); left -= shares![n]!; });
            otherIdx.forEach((j, n) => {
              const o = others[j]!;
              // Rivals' cheap fares make more people fly too, as in the first pass.
              const stim = Math.max(0.3, o.fare('Y') * (o.extras ? 1 + RIVAL_COUNTED[segment] * o.extras : 1)) ** (isBusiness ? -0.6 : -1.6);
              note(o.group, travellers * stim * shares![today.length + n]!);
              left -= shares![today.length + n]!;
            });
            ctx.trace.connecting.pax += travellers * Math.max(0, left);
            if (isBusiness) ctx.trace.connecting.business += travellers * Math.max(0, left);
            for (const h of hourCache.get(key) ?? []) {
              ctx.trace.hours.wish[h.hour]! += travellers * h.wish;
              for (let n = 0; n < today.length; n++) ctx.trace.hours.mine[h.hour]! += travellers * h.taken[n]!;
            }
          }
          today.forEach((k, n) => {
            const pax = travellers * stimulation[k]! * shares[n]!;
            demand[mineIdx[k]!]![day]![CLASS_INDEX[mine[k]!.cls]]! += pax;
            if (segment === 'business') businessDemand[mineIdx[k]!]![day]![CLASS_INDEX[mine[k]!.cls]]! += pax;
          });
        }
      }
    }


    }

    // Transfer passengers connect to the airline's own flights only: on the flights that really connect (Phase 7.1,
    // the player's saved timetable), otherwise spread over the day's flights in this direction.
    const tr = ctx.transfer?.[dir];
    if (tr && tr.pax > 0) {
      // Selling only on the own website keeps few of them (2026-12-12, SALES.connections).
      const world5 = (cond ? cond.growth(A, B) * cond.demand(A, B, 'leisure') : 1) * (ctx.model?.connections ?? 1);
      for (let day = 0; day < 7; day++) {
        if (!hasDay(days, day)) continue;
        const today = mineIdx.filter((i) => hasDay(timetable[i]!.days, day));
        if (!today.length) continue;
        const even = tr.pax / 7 / today.length;
        for (const i of today) {
          const key = timetable[i]!.key;
          const weekly = tr.perFlight && key ? (tr.perFlight.get(key)?.[day] ?? 0) : even;
          const perFlight = weekly * season * plan.rampUp * world5;
          if (perFlight <= 0) continue;
          for (const segment of ['business', 'leisure'] as const) {
            const segShare = segment === 'business' ? biz : 1 - biz;
            for (const wanted of CLASSES) {
              const cls = nearestClass(timetable[i]!.cabin, wanted);
              // They compare the whole journey's price with other hubs': dearer fares lose some of them (2026-12-20: they
              // paid every raise without leaving, so the head of revenue raised long-haul fares to 149 % in two years).
              // Real airlines' sums (ctx.exclude) keep their fitted fare levels (Thai × 1.3, China × 0.75) as they are.
              const priced = ctx.exclude ? 1 : Math.max(0.5, myFactor(cls) * (timetable[i]!.fare ?? 1)) ** -TRANSFER_PRICE_EXP[segment];
              // … and the product (2026-12-26): a sandwich in long-haul business loses them to other hubs. A usual product = 1.
              const liked = ctx.exclude || !ctx.onboard ? 1 : productAppeal(seenPoints(ctx.onboard.kind, deltaOf(i, cls)!.points + loungePts(i, cls), segment === 'business'), segment === 'business');
              // … and the seat (2026-12-26), against what other hubs fly on such an aircraft: the usual seat = 1.
              const seat = timetable[i]!.cabin.find((s) => s.cls === cls);
              const sits = ctx.exclude || !seat ? 1 : seatAppeal(segment, seat, t) / seatAppeal(segment, usualSeat(cls, timetable[i]!.type), t);
              const n = perFlight * segShare * classDemandShare(segment, wanted, t) * priced * liked * sits;
              if (n <= 0) continue;
              demand[i]![day]![CLASS_INDEX[cls]]! += n;
              transferDemand[i]![day]![CLASS_INDEX[cls]]! += n;
            }
          }
        }
      }
    }
  }

  if (!ctx.exclude && !ctx.charter) recapture(timetable, demand, transferDemand, businessDemand);

  // Passengers, revenue and costs flight by flight.
  const costs: RouteCosts = { fuel: 0, maintenance: 0, airport: 0, handling: 0, navigation: 0, distribution: 0, service: 0, climate: 0 };
  const climateDetail = { ets: 0, corsia: 0, saf: 0, euTonnes: 0, co2: 0 };
  const incentiveSaved: Record<string, number> = {};
  const charges: Record<string, number> = {};
  const fuelPrice = cond ? (cond.fuelSpot + INTO_PLANE_USD_PER_GAL * lv.prices) / KG_PER_GALLON : fuelUsdPerKg(date);
  const nav = new Map<string, number>();
  const hc = ctx.hardcore;
  const byClass: Partial<Record<CabinClass, ClassResult>> = {};
  const experience: Partial<Record<CabinClass, ExperienceSums>> = {};
  let flights = 0;
  let seats = 0;
  let pax = 0;
  let transferPax = 0;
  let revenue = 0;
  let ancillary = 0;
  let totalDemand = 0;
  let block = 0;
  const byFlight: FlightResult[] = timetable.map((f, i) => {
    const A = ends[f.dir];
    const B = ends[1 - f.dir]!;
    const result: FlightResult = { flights: 0, seats: 0, pax: 0, revenue: 0, transferPax: 0, classes: {}, costs: { ...NO_COSTS }, arr: info[i]!.arr, blockMin: info[i]!.blockMin };
    const before = { ...costs };
    const payload = hc && !f.type.payloadT ? payloadShare(f.type, A, m.distanceKm, date.getUTCMonth()) : 1;
    for (let day = 0; day < 7; day++) {
      if (!hasDay(days, day) || !hasDay(f.days, day)) continue;
      result.flights += 1;
      // European business has a movable curtain: rows business doesn't need that day are sold as economy.
      let freedRows = 0;
      for (const s of f.cabin) {
        if (s.seats <= 0) continue;
        const d = demand[i]![day]![CLASS_INDEX[s.cls]]!;
        let seatsToday = s.seats;
        if (s.cls === 'Y') seatsToday += freedRows * abreast(f.type, 'economy');
        // Hardcore: hot, high or short runways and long stages leave seats empty (economy first).
        if (payload < 1 && (s.cls === 'Y' || s.cls === 'W')) seatsToday = Math.floor(seatsToday * payload);
        const p = ctx.charter ? Math.min(d, seatsToday) : Math.min(carried(d, seatsToday), seatsToday);
        if (s.product === 'euro') {
          const per = abreast(f.type, 'euro');
          const rows = Math.ceil(s.seats / per);
          const needed = Math.min(rows, Math.max(1, Math.ceil(p / per)));
          freedRows = f.cabin.some((x) => x.cls === 'Y') ? rows - needed : 0;
          seatsToday = Math.min(s.seats, needed * per);
        }
        const factor = myFactor(s.cls) * (f.fare ?? 1);
        const fareUsd = marketFare(s.cls) * factor;
        // Transfer passengers pay their share of the through fare (usually less than a local fare on this leg).
        const transferShare = d > 0 ? transferDemand[i]![day]![CLASS_INDEX[s.cls]]! / d : 0;
        const paid = ctx.charter
          ? ctx.charter.perFlightUsd / Math.max(1, f.seats * ctx.charter.loadFactor)
          : fareUsd * (1 - transferShare + transferShare * (ctx.transfer?.[f.dir]?.yield ?? 1));
        const c = (byClass[s.cls] ??= { seats: 0, pax: 0, demand: 0, revenue: 0, marketFareUsd: marketFare(s.cls), fareUsd });
        c.seats += seatsToday;
        c.pax += p;
        c.demand += d;
        c.revenue += p * paid;
        transferPax += p * transferShare;
        result.transferPax += p * transferShare;
        result.revenue += p * paid;
        // Extras bought by economy passengers (Phase 11.2).
        const extras = ctx.model && (s.cls === 'Y' || s.cls === 'W') ? ctx.model.ancillaryUsd[longHaul ? 'long' : 'short'] : 0;
        if (extras) {
          result.revenue += p * extras;
          revenue += p * extras;
          ancillary += p * extras;
          result.ancillaryPerPax = extras;
        }
        // Onboard product: catering and kits against typical, paid Wi-Fi bought on board.
        const od = ctx.charter ? null : deltaOf(i, s.cls);
        if (od) {
          costs.service += p * od.costPerPaxUsd;
          if (od.revenuePerPaxUsd) {
            result.revenue += p * od.revenuePerPaxUsd;
            revenue += p * od.revenuePerPaxUsd;
            ancillary += p * od.revenuePerPaxUsd;
          }
        }
        // Who these passengers are (2026-12-22): business travellers and connecting passengers in the share they want
        // the flight; the rest travel on holiday or to see friends and family.
        if (!ctx.charter && p > 0) {
          const bShare = d > 0 ? Math.min(1 - transferShare, businessDemand[i]![day]![CLASS_INDEX[s.cls]]! / d) : 0;
          const lShare = Math.max(0, 1 - bShare - transferShare);
          const mx = (result.mix ??= emptyMix());
          mx.pax.business += p * bShare;
          mx.pax.transfer += p * transferShare;
          mx.pax.leisure += p * lShare;
          mx.revenue.business += p * bShare * fareUsd;
          mx.revenue.transfer += p * transferShare * fareUsd * (ctx.transfer?.[f.dir]?.yield ?? 1);
          mx.revenue.leisure += p * lShare * fareUsd;
        }
        const rc = (result.classes[s.cls] ??= { seats: 0, pax: 0, revenue: 0, demand: 0, business: 0, transfer: 0, fareUsd, transferYield: ctx.transfer?.[f.dir]?.yield ?? 1 });
        rc.seats += seatsToday;
        rc.pax += p;
        rc.revenue += p * paid;
        rc.demand += d;
        rc.business += businessDemand[i]![day]![CLASS_INDEX[s.cls]]!;
        rc.transfer += transferDemand[i]![day]![CLASS_INDEX[s.cls]]!;
        result.seats += seatsToday;
        result.pax += p;
        revenue += p * paid;
        totalDemand += d;
        costs.service += p * serviceCostUsd(s.cls, t) * lv.costs * (ctx.model && s.cls === 'Y' ? ctx.model.cateringCost : 1);
        // What these passengers will tell others: their seat, the aircraft's age, the price and how full it was.
        // (Charter passengers travel with their tour operator's package: they judge the holiday, not the airline.)
        if (ctx.charter) continue;
        const e = (experience[s.cls] ??= { pax: 0, product: 0, age: 0, value: 0, crowd: 0 });
        // On the ground (Phase 7.3): a bus to a remote stand at the hub; an own or a partner's lounge for business and first.
        const g = ctx.ground;
        if (g) {
          let ground = g.gateOf && f.key && g.gateOf.get(f.key) === 'remote' ? REMOTE_EXPERIENCE : ((f.key && g.piers?.get(f.key)?.points) ?? 0) || 0;
          if (s.cls === 'J' || s.cls === 'F') {
            const from = ends[f.dir].id;
            const own = g.lounges?.get(from);
            if (own) {
              ground += own.experience;
              costs.service += p * (own.visitorUsd * lv.prices - CONTRACT_LOUNGE_USD[s.cls] * lv.costs);
            } else if (g.partnerLounges?.has(from)) ground += PARTNER_LOUNGE_EXPERIENCE;
          }
          if (ground) e.ground = (e.ground ?? 0) + p * ground;
        }
        const lf = p / seatsToday;
        e.pax += p;
        e.product += p * (sectionScore(s, t) - expectedScore(s.cls, t) - (ctx.model && (s.cls === 'Y' || s.cls === 'W') ? ctx.model.experience : 0) + (od?.points ?? 0));
        // What passengers see is the cabin, not the airframe (2026-12-19): a refurbished old aircraft looks new inside;
        // only cabins well past their usual 10–15 years look tired. Full flights are normal until about 90 %.
        const cabinAge = f.cabinAgeYears ?? f.ageYears;
        e.age += p * cabinAgePoints(cabinAge);
        e.value += p * Math.min(8, Math.max(-10, (1 - factor) * 20));
        e.crowd += p * (lf > 0.9 ? -(lf - 0.9) * 40 : 0);
      }
    }
    const n = result.flights;
    if (!n) {
      result.costs.service = costs.service - before.service;
      return result;
    }
    const h = info[i]!.blockMin / 60;
    const mtowT = f.type.mtowKg / 1000;
    // Extra weight of Wi-Fi and seat-back screens against typical burns fuel (2026-12-13).
    // Seats heavier or lighter than usual too (2026-12-22).
    // Newer-built aircraft burn a little less, and upgrade kits save fuel and maintenance (2026-12-22).
    const burn = f.type.fuelKgPerHour * buildFuelFactor(f.type, date.getUTCFullYear() - f.ageYears) * (f.tech?.fuel ?? 1);
    const fuelKg = (burn * (h + 0.15) + (ctx.onboard && (f.onboard || f.look) ? extraFuelKgPerHour(ctx.onboard, { typeId: f.type.id, ...(f.onboard ? { onboard: f.onboard } : {}), ...(f.look ? { look: f.look } : {}), seats: f.seats }, f.type) * h : 0) + seatFuelKgPerHour(f.cabin) * h) * n;
    costs.fuel += fuelKg * fuelPrice * (hc ? fuelFactor(world, A) : 1) * domesticFuelTax(A, B);
    const cl = flightClimate(A, B, fuelKg, time, carbon, jetKg, climateCtx, world.countries);
    costs.climate += cl.usd;
    climateDetail.ets += cl.ets;
    climateDetail.corsia += cl.corsia;
    climateDetail.saf += cl.saf;
    climateDetail.euTonnes += cl.euTonnes;
    climateDetail.co2 += cl.co2;
    costs.maintenance += f.type.maintUsdPerBlockHour * (1 + 0.01 * f.ageYears) * (ctx.checksSeparate ? 1 - CHECK_SHARE : 1) * (f.tech?.maint ?? 1) * (ctx.climate ? homeCosts(from.country).maintenance : 1) * h * n * lv.prices;
    // Landing fee per tonne of MTOW at the arrival airport, passenger fee at the departure airport; take-offs and
    // landings in a night quota period pay double landing fees (night noise charges, Phase 7.2).
    const year = date.getUTCFullYear();
    // Noise-based charges (Phase 12.3): the landing fee by the aircraft's noise class at airports that charge by noise,
    // and their own night surcharges (else the double fee of a quota period).
    const margin = typeMargin(f.type);
    const nightOf = (x: Airport, minute: number) => {
      const c = noiseChargesAt(x.id, time);
      if (c) return (noiseChargeFactor(x.id, 10, minute, time) ?? 1) / c.factors[2]!;
      return curfewAtTime(x.id, minute, year)?.kind === 'quota' ? 2 : 1;
    };
    const classB = noiseChargesAt(B.id, time) ? (noiseChargeFactor(B.id, margin, 720, time) ?? 1) : 1;
    const night = classB * Math.max(nightOf(A, f.dep), nightOf(B, info[i]!.arr));
    // Low-cost airlines get deals at secondary airports (Phase 11.2): a share off charges and handling.
    const offA = ctx.model?.airportDiscount(A) ?? 0;
    const offB = ctx.model?.airportDiscount(B) ?? 0;
    // Airport incentives for new routes (2026-12-13): a further share off each end's charges, and marketing money per
    // passenger departing from an airport that pays it.
    const incA = ctx.incentives?.(A.id, B.id) ?? null;
    const incB = ctx.incentives?.(B.id, A.id) ?? null;
    const ownA = ctx.ground?.work?.get(A.id);
    const ownB = ctx.ground?.work?.get(B.id);
    const turnB = ownB?.handling ? HANDLING.variable : 1;
    // Ground staff's real pay (homeCosts.ts) only for the player's airlines, whose sums always bring the climate context.
    const wagesB = wageFactor(world, B.country) * (ctx.climate ? homeCosts(B.country).ground : 1);
    const deskA = (ownA?.handling ? HANDLING.variable : 1) * (ctx.climate ? homeCosts(A.country).ground : 1);
    let landingB: number;
    let paxA: number;
    if (hc) {
      // Hardcore: each big airport's own charges, ground costs in local money (Phase 12.4).
      const long = m.distanceKm > 4000;
      const cA = airportCharges(world, A, long, airportFactor(world, A), (x) => airportFactor(world, x), hc);
      const cB = airportCharges(world, B, long, airportFactor(world, B), (x) => airportFactor(world, x), hc);
      landingB = cB.perTonne * mtowT * n * night * (1 - offB) * lv.costs;
      paxA = cA.pax * result.pax * (1 - offA) * lv.costs;
      costs.handling += ((250 + 7 * f.seats) * wagesB * n * localFactorAt(B, hc) * turnB + result.pax * (1.5 + 0.0025 * m.distanceKm) * localFactorAt(A, hc) * deskA) * lv.costs * (1 - 0.5 * offB);
    } else {
      landingB = 6 * mtowT * n * airportFactor(world, B) * night * (1 - offB) * lv.costs;
      paxA = 13 * result.pax * airportFactor(world, A) * (1 - offA) * lv.costs;
      costs.handling += ((250 + 7 * f.seats) * wagesB * n * turnB + result.pax * (1.5 + 0.0025 * m.distanceKm) * deskA) * lv.costs * (1 - 0.5 * offB);
    }
    // Fewer bags lost on the way between two flights (counted where the passengers arrive to change).
    if (ownB?.bags) costs.handling -= ownB.bags * result.transferPax * lv.costs;
    // Dearer where the airport has built (less for who helped pay).
    const dearer = ctx.conditions?.charges;
    if (dearer) {
      landingB *= Math.max(1, dearer(B.id) - (ctx.ground?.waived?.get(B.id) ?? 0));
      paxA *= Math.max(1, dearer(A.id) - (ctx.ground?.waived?.get(A.id) ?? 0));
    }
    costs.airport += landingB + paxA;
    charges[A.id] = (charges[A.id] ?? 0) + paxA * (1 - (incA?.off ?? 0));
    charges[B.id] = (charges[B.id] ?? 0) + landingB * (1 - (incB?.off ?? 0));
    if (incA || incB) {
      const savedA = paxA * (incA?.off ?? 0) + (incA?.perPaxUsd ?? 0) * result.pax * lv.costs;
      const savedB = landingB * (incB?.off ?? 0);
      costs.airport -= savedA + savedB;
      if (savedA) incentiveSaved[A.id] = (incentiveSaved[A.id] ?? 0) + savedA;
      if (savedB) incentiveSaved[B.id] = (incentiveSaved[B.id] ?? 0) + savedB;
    }
    // Leaving from the airline's own pier: its part of the terminal charge and of the shops' rent (2026-12-29).
    const pier = f.dir === 0 && f.key ? ctx.ground?.piers?.get(f.key) : undefined;
    if (pier) costs.airport -= pier.share * (Math.min(PIER_RULES.chargePerPax * result.pax * lv.costs, PIER_RULES.chargeCap * paxA) + pier.shops * result.pax * lv.prices);
    // Buses to and from a remote stand at the hub (Phase 7.3).
    if (ctx.ground?.gateOf && f.key && ctx.ground.gateOf.get(f.key) === 'remote') costs.handling += BUS_USD_PER_FLIGHT * n * lv.costs;
    const navKey = `${f.type.id}|${f.dir}`;
    if (!nav.has(navKey)) nav.set(navKey, hc ? enRouteUsd(world, f.type, A, B, hc) : navigationChargeUsd(world, f.type, A, B, m.distanceKm));
    costs.navigation += nav.get(navKey)! * n * lv.costs;
    flights += n;
    seats += result.seats;
    pax += result.pax;
    block += h * n;
    for (const k of Object.keys(costs) as (keyof RouteCosts)[]) result.costs[k] = costs[k] - before[k];
    result.costs.distribution = (ctx.charter ? 0 : (ctx.model?.distribution ?? 0.05)) * result.revenue;
    return result;
  });
  costs.distribution = (ctx.charter ? 0 : (ctx.model?.distribution ?? 0.05)) * revenue;

  return {
    flights,
    seats,
    demand: totalDemand,
    season,
    pax,
    transferPax,
    ...(climateDetail.co2 ? { climateDetail } : {}),
    ...(Object.keys(incentiveSaved).length ? { incentives: incentiveSaved } : {}),
    charges,
    loadFactor: seats > 0 ? pax / seats : 0,
    fareUsd: marketFare('Y') * myFactor('Y'),
    ...(ancillary ? { ancillary } : {}),
    revenue,
    costs,
    blockHours: block,
    timetable,
    byFlight,
    byClass,
    experience,
  };
}

const NO_COSTS: RouteCosts = { fuel: 0, maintenance: 0, airport: 0, handling: 0, navigation: 0, distribution: 0, service: 0, climate: 0 };

export const totalCosts = (c: RouteCosts): number =>
  c.fuel + c.maintenance + c.airport + c.handling + c.navigation + c.distribution + c.service + (c.climate ?? 0);
