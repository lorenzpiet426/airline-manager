// The real airlines of the world (Phase 2.1a): read-only data built from Wikipedia, Wikidata, Eurostat and official
// registers (see src/data/generated/README.md). In 2.1a they fly their networks as they are; reacting to the player
// (new routes, price wars, fleet changes) comes in 2.1b.
import { AIRLINE_COLORS, generatedColors } from '../data/airlineColors';
import { fromParts } from './era';
import type { AirlineChange, AirlineHistory } from './eraAirlines';

export type BusinessModel = 'legacy' | 'lowcost' | 'regional' | 'charter';
/** Where a number comes from (shown in the game). */
export type SourceTag = 'official' | 'wikipedia' | 'hand-checked' | 'modelled';

export interface FleetLine {
  type: string;
  inService: number;
  orders: number;
  seats: number | null;
}

export interface RealAirline {
  id: string;
  name: string;
  iata: string | null;
  icao: string | null;
  country: string | null;
  model: BusinessModel;
  hubs: string[];
  bases: string[];
  alliance: string | null;
  parent: string | null;
  brand: boolean;
  wikipedia: string | null;
  fleet: FleetLine[];
  /** Individual aircraft from official registers: [registration, type, build year]. */
  registered: [string, string, number | null][];
  colors: { primary: string; secondary: string; source: 'known' | 'generated' };
  /** A modelled carrier of a historical start year (Phase 5.3): the state it belongs to and its kind
   * (N = national carrier, C = charter airline, L = low-cost airline). Its name is made by the screens. */
  modelled?: { state: string; kind: 'N' | 'C' | 'L' };
  /** An airline of a past year (Phase 6.3): founding and closing day (YYYY-MM-DD), successor, and where the fleet of
   * that year comes from (Wikipedia's fleet tables, today's fleet, or typical types of the time). */
  era?: { founded: string | null; ceased: string | null; successor: string | null; fleet: 'wikipedia' | 'today' | 'typical' };
  /** A fictional airline founded during the game (Phase 6.4): its founding day. */
  startup?: { founded: string; /** Run by the player until this day. */ former?: string };
}

export interface Travellers {
  weekly: number;
  fareUsd: number | null;
  nonstop: number;
}

export interface RealRoute {
  airline: string;
  a: string;
  b: string;
  seasonal: boolean;
  charter: boolean;
  /** Weekly flights a→b and b→a; null = no official number (the demand model fills it in). */
  weeklyAB: number | null;
  weeklyBA: number | null;
}

export interface RealAirlines {
  /** Season of the official frequencies, e.g. "S24". */
  season: string;
  byId: ReadonlyMap<string, RealAirline>;
  routesOf(airlineId: string): readonly RealRoute[];
  /** The real airlines flying from `from` to `to`, with their weekly flights in that direction (null = unknown). */
  on(from: string, to: string): { airline: RealAirline; weekly: number | null; seasonal: boolean; charter: boolean }[];
  /** Passengers per week measured on this route in this direction (Eurostat, summer season), or null. */
  observedWeeklyPax(from: string, to: string): number | null;
  /** Every measured airport pair with its passengers a week, once per pair (today's data only). */
  observedPairs?(): Iterable<[string, string, number]>;
  /** True when Eurostat measured this airport's routes (so a route missing there didn't fly in the measured season). */
  measuredAt(airport: string): boolean;
  /** Travellers a week from `from` to the final destination `to` (connections included), their average one-way fare
   * (US$) and the share flying non-stop — US domestic trips from the US DOT's DB1B ticket sample; null elsewhere. */
  travellers?(from: string, to: string): Travellers | null;
  /** Passengers a week (each way, a year's average, connecting ones included) the airports themselves counted on a busy
   * route — Wikipedia's "busiest routes" tables (2026-12-27); null elsewhere and where Eurostat or the DB1B measured it. */
  countedPax?(from: string, to: string): number | null;
  /** All destinations with measured travellers from an airport (US DB1B), most travellers first. */
  travellersFrom?(from: string): readonly [string, Travellers][];
  /** Average seats per flight measured on this route in this direction (all airlines, Eurostat), or null. */
  observedSeatsPerFlight(from: string, to: string): number | null;
  /** All real-world routes touching an airport (any airline). */
  routesAt(airport: string): readonly RealRoute[];
  /** Weekly flights between two airports (both directions, all airlines) in the measured summer (S24) and winter (W23,
   * Eurostat), or null where Eurostat measures neither airport (2026-12-10; today's data only). */
  seasonFlights?(a: string, b: string): { summer: number; winter: number; summerPax: number; winterPax: number } | null;
  /** Phase 6.3: closed airlines, founding days and historical fleets (today's data only). */
  history?: AirlineHistory;
  /** Phase 6.3: the airlines founded or closed in the year of a historical world (for the news). */
  eraChanges?: AirlineChange[];
  /** Founding year and fame (Wikipedia language versions) per airline (Wikidata), today's data only. */
  facts?: (id: string) => { founded: number | null; fame: number } | undefined;
}

/** Aircraft in service according to the fleet table. */
export const fleetSize = (a: RealAirline) => a.fleet.reduce((s, f) => s + f.inService, 0);

interface AirlinesJson { airlines: { id: string; name: string; iata: string | null; icao: string | null; country: string | null; alliance: string | null; parent: string | null; brand?: boolean; wikipedia: string | null; founded?: number | null; fame?: number }[] }
interface NetworksJson { season: string; airlines: { id: string; hubs: string[]; bases: string[]; routes: Omit<RealRoute, 'airline'>[] }[] }
interface DetailsJson { airlines: { id: string; model: BusinessModel; fleet: FleetLine[] }[] }
interface RegistersJson { aircraft: Record<string, [string, string, number | null][]> }
/** routes-bts.json: [from, to, travellers a week, average fare US$ | null, non-stop share]. */
interface TravellersJson { routes: [string, string, number, number | null, number][] }
/** routes-busiest.json: [airport, airport (a < b), passengers a week each way, year counted]. */
interface CountedJson { routes: [string, string, number, number][] }
interface EurostatJson { routes: { from: string; to: string; weeklyPax: number; weeklySeats?: number; weeklyFlights?: number }[] }

/**
 * ICAO prefixes of the countries that report their airports' routes to Eurostat (tools/download-eurostat-routes.ts:
 * EU, Iceland, Norway, Switzerland, Montenegro, North Macedonia, Serbia, Turkey; incl. the Canaries, Azores, Madeira
 * and France's overseas departments). Only there does a route missing from the data mean nobody flew it: airports
 * elsewhere appear only with their flights to and from Europe (2026-12-08: Chicago counted as measured, so every US
 * domestic route looked unflown).
 */
const EUROSTAT_PREFIXES = ['LO', 'EB', 'LB', 'LS', 'LC', 'LK', 'ED', 'ET', 'EK', 'EE', 'LG', 'LE', 'GC', 'GE', 'EF', 'LF', 'TF', 'FM', 'SO', 'LD', 'LH', 'EI', 'BI', 'LI', 'EY', 'EL', 'EV', 'LY', 'LW', 'LM', 'EH', 'EN', 'EP', 'LP', 'LR', 'ES', 'LJ', 'LZ', 'LT'];
export const reportsToEurostat = (icao: string): boolean => EUROSTAT_PREFIXES.includes(icao.slice(0, 2));

export function buildRealAirlines(
  airlines: AirlinesJson,
  networks: NetworksJson,
  details: DetailsJson,
  registers: RegistersJson,
  eurostat?: EurostatJson,
  history?: AirlineHistory,
  od?: TravellersJson,
  winter?: EurostatJson,
  busiest?: CountedJson,
): RealAirlines {
  const observed = new Map((eurostat?.routes ?? []).filter((r) => r.weeklyPax > 0).map((r) => [`${r.from}>${r.to}`, r.weeklyPax]));
  const seatsPerFlight = new Map(
    (eurostat?.routes ?? []).filter((r) => (r.weeklyFlights ?? 0) > 0 && (r.weeklySeats ?? 0) > 0).map((r) => [`${r.from}>${r.to}`, r.weeklySeats! / r.weeklyFlights!]),
  );
  const detail = new Map(details.airlines.map((d) => [d.id, d]));
  const byId = new Map<string, RealAirline>();
  const routesBy = new Map<string, RealRoute[]>();
  const info = new Map(airlines.airlines.map((a) => [a.id, a]));
  for (const net of networks.airlines) {
    const a = info.get(net.id);
    if (!a) continue;
    const known = AIRLINE_COLORS[net.id];
    const [primary, secondary] = known ?? generatedColors(net.id);
    byId.set(net.id, {
      id: net.id,
      // Wikidata carries a few company names.
      name: a.name.replace(/ (Co\., Ltd\.?|Ltd\.?)$/, ''),
      iata: a.iata,
      icao: a.icao,
      country: a.country,
      model: detail.get(net.id)?.model ?? 'legacy',
      hubs: net.hubs,
      bases: net.bases,
      alliance: a.alliance,
      parent: a.parent,
      brand: !!a.brand,
      wikipedia: a.wikipedia,
      fleet: detail.get(net.id)?.fleet ?? [],
      registered: registers.aircraft[net.id] ?? [],
      colors: { primary, secondary, source: known ? 'known' : 'generated' },
    });
    routesBy.set(net.id, net.routes.map((r) => ({ ...r, airline: net.id })));
  }
  const trips = new Map((od?.routes ?? []).map(([from, to, weekly, fareUsd, nonstop]) => [`${from}>${to}`, { weekly, fareUsd, nonstop }]));
  const tripsFrom = new Map<string, [string, Travellers][]>();
  for (const [from, to, weekly, fareUsd, nonstop] of od?.routes ?? []) (tripsFrom.get(from) ?? tripsFrom.set(from, []).get(from)!).push([to, { weekly, fareUsd, nonstop }]);
  for (const list of tripsFrom.values()) list.sort((x, y) => y[1].weekly - x[1].weekly);
  const counted = new Map((busiest?.routes ?? []).map(([a, b, weekly]) => [`${a}|${b}`, weekly]));
  const base = fromParts(networks.season, [...byId.values()], routesBy, (from, to) => observed.get(`${from}>${to}`) ?? null, (from, to) => seatsPerFlight.get(`${from}>${to}`) ?? null, new Set((eurostat?.routes ?? []).map((r) => r.from).filter(reportsToEurostat)), trips.size ? (from, to) => trips.get(`${from}>${to}`) ?? null : undefined, counted.size ? (from, to) => counted.get(from < to ? `${from}|${to}` : `${to}|${from}`) ?? null : undefined);
  // Summer and winter flights per airport pair (both directions), for the real airlines' winter networks.
  const pairKey = (x: string, y: string) => (x < y ? `${x}|${y}` : `${y}|${x}`);
  const seasonal = new Map<string, { summer: number; winter: number; summerPax: number; winterPax: number }>();
  if (winter) {
    for (const [list, kind] of [[eurostat?.routes ?? [], 'summer'], [winter.routes, 'winter']] as const) {
      for (const r of list) {
        const k = pairKey(r.from, r.to);
        const e = seasonal.get(k) ?? seasonal.set(k, { summer: 0, winter: 0, summerPax: 0, winterPax: 0 }).get(k)!;
        e[kind] += r.weeklyFlights ?? 0;
        e[`${kind}Pax`] += r.weeklyPax;
      }
    }
  }
  return {
    ...base,
    ...(winter
      ? {
          seasonFlights: (a: string, b: string) => seasonal.get(pairKey(a, b)) ?? (reportsToEurostat(a) || reportsToEurostat(b) ? { summer: 0, winter: 0, summerPax: 0, winterPax: 0 } : null),
        }
      : {}),
    observedPairs: function* () {
      for (const [k, pax] of observed) {
        const [from, to] = k.split('>') as [string, string];
        if (from < to) yield [from, to, pax];
      }
    },
    ...(tripsFrom.size ? { travellersFrom: (from: string) => tripsFrom.get(from) ?? [] } : {}),
    ...(history ? { history } : {}),
    facts: (id) => {
      const a = info.get(id);
      return a ? { founded: a.founded ?? null, fame: a.fame ?? 0 } : undefined;
    },
  };
}
