// Transfer passengers (Phase 6.1): travellers who change planes at an airline's hub, e.g. Kyiv → Vienna → New York on
// Austrian. Network airlines fill a large part of their seats with them (Austrian about half). For every pair of the
// airline's destinations at a hub, a share of the travellers between them connect there, if the detour is small enough.
// Fewer of them do when a non-stop flight exists. Each transfer passenger pays a share of the through fare in proportion
// to the distance flown on each leg ("prorate"). AI airlines: fewer connect when the airline's flights are rare. The
// player (Phase 7.1): flight by flight — only where an arrival and a departure at the hub are at least the minimum
// connecting time apart and not too long, and the passengers sit on exactly those flights.
import { outOfSeason } from './seasons';
import { groupIds } from './group';
import { CODESHARE_CONNECT_SHARE, CODESHARE_FEED } from '../data/allianceRules';
import type { Airport } from '../data/types';
import { gravityAnnualPax, marketFareUsd, modelledLegSeats } from './economics';
import { distanceKm } from './geo';
import type { RealAirline } from './realAirlines';
import type { AiState, GameState, Route } from './state';
import { getAircraftType } from '../data/aircraft';
import { pairTimes, pairsByRoute } from './schedule';
import { hasDay, LONG_HAUL_MIN } from './timetable';
import { SHORTEST_MCT } from '../data/facilities';
import { PIER } from '../data/gates';
import { stationWork } from './facilities';
import { gatesOf, hubGatesCached, openPiers, REMOTE_MCT_EXTRA } from './hub';
import type { EngineWorld } from './world';

/** Share of the travellers between two places that fly with a change of planes when no non-stop flight exists
 * (shared between all hubs that connect them). */
const SHARE_NO_NONSTOP = 0.5;
/** The same when somebody flies non-stop (connections are for the price-conscious and for missing times). */
const SHARE_WITH_NONSTOP = 0.08;
/** Calibration: the gravity model counts all travellers between two places, also those who never fly (fitted so that
 * Austrian at Vienna and Lufthansa at Frankfurt carry about as many transfer passengers as they report). */
const TRANSFER_K = 0.3;
/**
 * Travellers always have other ways than the hubs in the data (2026-12-10): two stops, the destination country's main
 * gateway with a domestic flight, other alliances' hubs. A hub that is the only one serving a pair in the data competes
 * with at least this much (as if with OTHER_ROUTES_MIN equally good hubs): without it, a new route to a city few hubs
 * serve (Vienna–Amritsar) drew all of Europe's travellers to it.
 */
const OTHER_ROUTES_MIN = 1.5;
/** Detours up to this ratio (via the hub vs direct) cost nothing; beyond it fewer travellers connect, none from DETOUR_MAX. */
const DETOUR_FREE = 1.15;
const DETOUR_MAX = 1.8;
/** Journeys longer than this are boosted (see longJourney): the gravity model's distance decay is for local markets. */
const LONG_JOURNEY_FROM_KM = 2000;
const LONG_JOURNEY_EXP = 1.1;
const LONG_JOURNEY_MAX = 6;
/** Flights per week from which a leg offers full connectivity (daily); rarer legs connect fewer travellers. */
const FULL_CONNECTIVITY_WEEKLY = 7;
/** Weekly flights assumed on a real leg without official frequencies (the demand model isn't asked here). */
const UNKNOWN_WEEKLY = 7;
/** Travellers between airports closer than this go by train or car rather than flying via a hub. */
const MIN_OD_KM = 300;
/** Business models that sell connections at their hubs. Low-cost and charter airlines fly point to point. */
const CONNECTING_MODELS = new Set<RealAirline['model']>(['legacy']);
/**
 * Connecting passengers share the seats that are really there (2026-12-10): on a leg they can take at most this share
 * of its seats (Austrian's long-haul flights carry 70–80 % transfer passengers, its short ones 30–50 %). With the
 * limit, TRANSFER_K was refitted from 0.07 to 0.3 (2026-12-10) so that Austrian keeps ≈ 46 % transfer passengers. Where the
 * travellers wanting to connect onto a leg are more, every journey using it is cut in proportion — so a new
 * destination wins only its share of the feeder flights, not seats that are already taken.
 */
const TRANSFER_SEAT_SHARE = 0.8;
/** Partners' feed (2026-12-13): seats per partner flight into the hub, and the share of them connecting to the player
 * (group and alliance partners; a plain codeshare brings far fewer: CODESHARE_CONNECT_SHARE). */
const PARTNER_SEATS = 150;
const PARTNER_CONNECT_SHARE = 0.2;
/** Seats per flight assumed on a leg whose aircraft isn't known (as the market model's typical aircraft). */
const typicalSeats = (km: number) => (km < 1500 ? 150 : km < 4000 ? 190 : 280);
/** Weekly transfer seats of a leg flown this often (one direction). */
const legRoom = (weekly: number, km: number, seats: number | null = null) => TRANSFER_SEAT_SHARE * weekly * (seats ?? typicalSeats(km));
/** The share of a leg's would-be transfer passengers that find a seat. */
const fitShare = (wanted: number, room: number) => (wanted > room && wanted > 0 ? room / wanted : 1);

/** Transfer passengers on the leg hub ⇄ destination: per week in each direction, and what they pay relative to the leg's market fare. */
export interface LegTransfers {
  pax: number;
  yield: number;
  /** Player's flights (Phase 7.1): weekly transfer passengers per flight ("pairId:dir") and weekday of its departure. */
  perFlight?: Map<string, number[]>;
}

/** Weekly flights (average of both directions) from a hub to each destination. */
export type HubLegs = ReadonlyMap<string, number>;

const tables = new WeakMap<EngineWorld, Map<string, Map<string, LegTransfers>>>();
const fareRef = new Date(Date.UTC(2025, 6, 1));

const connectivity = (weekly: number) => Math.min(1, weekly / FULL_CONNECTIVITY_WEEKLY) ** 0.5;

/** Every hub where a real network airline connects passengers, by the airports it flies to (real networks). */
const hubIndexes = new WeakMap<EngineWorld, Map<string, string[]>>();
function hubsServing(world: EngineWorld): Map<string, string[]> {
  let index = hubIndexes.get(world);
  if (index) return index;
  index = new Map();
  const real = world.realAirlines;
  if (real) {
    for (const airline of real.byId.values()) {
      for (const hub of airline.hubs) {
        if (!connectsAt(airline, hub)) continue;
        const tag = `${airline.id}@${hub}`;
        for (const r of real.routesOf(airline.id)) {
          if (r.a !== hub && r.b !== hub) continue;
          const other = r.a === hub ? r.b : r.a;
          const list = index.get(other) ?? [];
          if (!list.includes(tag)) list.push(tag);
          index.set(other, list);
        }
      }
    }
  }
  hubIndexes.set(world, index);
  return index;
}

/** Gateways (2026-12-13 play-test): travellers to or from a small airport mostly use the big airport of the same
 * country nearby (by road or a domestic flight), so the hubs serving that gateway compete too — at the extra distance
 * of getting there. Without this, small airports nobody connects to (Ilorin, Gimpo, Doha's old airport) drew connecting
 * passengers from the whole world through the player's hub. */
const GATEWAY_KM = 400;
/** A connecting hub in the country at either end of a journey counts this many times. */
export const HOME_HUB_WEIGHT = 3;
const GATEWAY_EXTRA_KM = 400;
const SAME_CITY_KM = 100;
/** Long journeys need an airport with international flights: one with fewer than this many destinations abroad draws
 * fewer connecting travellers (square root of the share, at least INTL_FLOOR). */
const INTL_FULL = 10;
const INTL_FLOOR = 0.25;
const intlCache = new WeakMap<EngineWorld, Map<string, number>>();
/** Long journeys (from this distance) between countries start and end mostly at each country's main airports: an
 * airport with a smaller share of its country's busiest airport's routes draws fewer (square root, at least the floor). */
const CONCENTRATE_KM = 4000;
const CONCENTRATE_FLOOR = 0.25;
const topCache = new WeakMap<EngineWorld, Map<string, number>>();
function concentration(world: EngineWorld, e: Airport): number {
  const real = world.realAirlines;
  if (!real) return 1;
  let top = topCache.get(world);
  if (!top) {
    top = new Map();
    for (const a of world.airportById.values()) top.set(a.country, Math.max(top.get(a.country) ?? 0, real.routesAt(a.id).length));
    topCache.set(world, top);
  }
  const most = top.get(e.country) ?? 0;
  return most ? Math.max(CONCENTRATE_FLOOR, Math.min(1, real.routesAt(e.id).length / most) ** 0.5) : 1;
}
/** How well an airport is connected abroad (0.25 … 1), for connecting travellers between countries. */
function intlReach(world: EngineWorld, e: Airport): number {
  let cache = intlCache.get(world);
  if (!cache) intlCache.set(world, (cache = new Map()));
  let v = cache.get(e.id);
  if (v === undefined) {
    const real = world.realAirlines;
    if (!real) v = 1;
    else {
      const abroad = new Set<string>();
      for (const r of real.routesAt(e.id)) {
        const o = world.airportById.get(r.a === e.id ? r.b : r.a);
        if (o && o.country !== e.country) abroad.add(o.id);
      }
      v = Math.max(INTL_FLOOR, Math.min(1, abroad.size / INTL_FULL) ** 0.5);
    }
    cache.set(e.id, v);
  }
  return v;
}
/** A gateway has at least this many times the airport's real routes. */
const GATEWAY_RATIO = 3;
const hubsAtCache = new WeakMap<EngineWorld, Map<string, Map<string, number>>>();
/** The hubs that connect travellers to or from an airport, with how far each is (directly, or via a gateway when
 * `gateways`). */
function hubsAt(world: EngineWorld, index: Map<string, string[]>, e: Airport, gateways: boolean): Map<string, number> {
  let cache = hubsAtCache.get(world);
  if (!cache) hubsAtCache.set(world, (cache = new Map()));
  const ckey = `${gateways ? 'g' : ''}|${e.id}`;
  const hit = cache.get(ckey);
  if (hit) return hit;
  const out = new Map<string, number>();
  const put = (tag: string, km: number) => {
    const was = out.get(tag);
    if (was === undefined || km < was) out.set(tag, km);
  };
  for (const tag of index.get(e.id) ?? []) {
    const G = world.airportById.get(tag.slice(tag.indexOf('@') + 1));
    if (G) put(tag, distanceKm(e, G));
  }
  const real = world.realAirlines;
  const mine = real?.routesAt(e.id).length ?? 0;
  if (real && gateways) {
    for (const n of world.airportById.values()) {
      if (n.id === e.id || n.country !== e.country || n.size === 'small' || Math.abs(n.lat - e.lat) > 4 || Math.abs(n.lon - e.lon) > 6) continue;
      const km = distanceKm(e, n);
      // Another airport of the same city always counts (Istanbul's two), one further away only when much bigger.
      if (km > GATEWAY_KM || (km >= SAME_CITY_KM && real.routesAt(n.id).length < GATEWAY_RATIO * Math.max(1, mine))) continue;
      for (const tag of index.get(n.id) ?? []) {
        const G = world.airportById.get(tag.slice(tag.indexOf('@') + 1));
        // Another airport of the same city costs little extra; a gateway further away a trip there first.
        if (G && G.id !== e.id) put(tag, distanceKm(n, G) + (km < SAME_CITY_KM ? 0 : GATEWAY_EXTRA_KM) + 1.5 * km);
      }
    }
  }
  cache.set(ckey, out);
  return out;
}
/** The hubs at an airport other than the airline's own (read only; cached per world, as hubsAt). */
const otherHubsCache = new WeakMap<EngineWorld, Map<string, Map<string, number>>>();
const otherHubsAt = (world: EngineWorld, index: Map<string, string[]>, e: Airport, selfTag: string, strict: boolean) => {
  const all = hubsAt(world, index, e, strict);
  if (!all.has(selfTag)) return all;
  let cache = otherHubsCache.get(world);
  if (!cache) otherHubsCache.set(world, (cache = new Map()));
  const key = `${strict ? 'g' : ''}|${selfTag}|${e.id}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const m = new Map(all);
  m.delete(selfTag);
  cache.set(key, m);
  return m;
};

const longJourney = (km: number) => Math.min(LONG_JOURNEY_MAX, Math.max(1, km / LONG_JOURNEY_FROM_KM) ** LONG_JOURNEY_EXP);

const detourFactorOf = (viaKm: number, direct: number) => {
  const detour = viaKm / direct;
  return detour >= DETOUR_MAX ? 0 : detour <= DETOUR_FREE ? 1 : 1 - (detour - DETOUR_FREE) / (DETOUR_MAX - DETOUR_FREE);
};

function nonstopExists(world: EngineWorld, a: string, b: string): boolean {
  const real = world.realAirlines;
  return !!real && (real.on(a, b).length > 0 || real.on(b, a).length > 0);
}

/** An airport and the other sizeable airports of its city. */
const cityCache = new WeakMap<EngineWorld, Map<string, string[]>>();
function cityAirports(world: EngineWorld, e: Airport): string[] {
  let cache = cityCache.get(world);
  if (!cache) cityCache.set(world, (cache = new Map()));
  let list = cache.get(e.id);
  if (!list) {
    list = [e.id];
    for (const n of world.airportById.values()) {
      if (n.id === e.id || n.country !== e.country || n.size === 'small' || Math.abs(n.lat - e.lat) > 1) continue;
      if (distanceKm(e, n) < SAME_CITY_KM) list.push(n.id);
    }
    cache.set(e.id, list);
  }
  return list;
}
/** Somebody flies non-stop between the two cities, from any of their airports (2026-12-23). */
const cityNonstop = (world: EngineWorld, E: Airport, D: Airport) =>
  cityAirports(world, E).some((a) => cityAirports(world, D).some((b) => nonstopExists(world, a, b)));

const servedCache = new WeakMap<EngineWorld, Map<string, ReadonlySet<string>>>();
const NOWHERE: ReadonlySet<string> = new Set();
/**
 * The airports a taken-over airline really serves from this hub (2026-12-25). Between two of them its connecting
 * passengers follow the model fitted to the real airline: the same one that splits the measured passengers of its routes
 * into local and connecting ones. With the strict rules there too, passengers counted out of the local market as
 * connecting never appeared (Austrian: 21–28 % connecting instead of ≈ 46 %, a quarter fewer passengers than in reality).
 */
function reallyServed(world: EngineWorld, realId: string | undefined, hubId: string): ReadonlySet<string> {
  const airline = realId ? world.realAirlines?.byId.get(realId) : undefined;
  if (!airline || !connectsAt(airline, hubId)) return NOWHERE;
  let cache = servedCache.get(world);
  if (!cache) servedCache.set(world, (cache = new Map()));
  const key = `${realId}@${hubId}`;
  let set = cache.get(key);
  if (!set) cache.set(key, (set = new Set(realHubLegs(world, airline, hubId).keys())));
  return set;
}

interface PairData {
  /** Travellers per week in each direction who would connect at this hub if it were the only one. */
  flow: number;
  detour: number;
  /** The other hubs' appeal for these travellers (detour factors added up). */
  others: number;
  /** Through fare E → D (USD, reference fuel price). */
  through: number;
  /** Distance E → D. */
  km: number;
}

/** What doesn't depend on the airline's frequencies, per hub and pair of destinations (cached: AI changes are frequent). */
const pairCaches = new WeakMap<EngineWorld, Map<string, Map<string, Map<string, PairData | null>>>>();
/** `strict` (the player's planning and connections, 2026-12-13): gateways, international reach, concentration on
 * main airports and home hubs count. The real airlines' own tables keep the model they were fitted with (they fly real
 * routes, where these rarely matter). */
function pairData(world: EngineWorld, selfTag: string, E: Airport, D: Airport, dE: number, dD: number, otherHubs: Map<string, Map<string, number>>, strict = false): PairData | null {
  // Nested maps (hub, then each end) instead of one long text key: looked up ~17,000 times per hub per timetable.
  let byHub = pairCaches.get(world);
  if (!byHub) pairCaches.set(world, (byHub = new Map()));
  const tag = strict ? `s|${selfTag}` : selfTag;
  let byE = byHub.get(tag);
  if (!byE) byHub.set(tag, (byE = new Map()));
  let cache = byE.get(E.id);
  if (!cache) byE.set(E.id, (cache = new Map()));
  const hit = cache.get(D.id);
  if (hit !== undefined) return hit;
  let data: PairData | null = null;
  const direct = distanceKm(E, D);
  const detour = direct < MIN_OD_KM ? 0 : detourFactorOf(dE + dD, direct);
  if (detour > 0) {
    // The other hubs that connect E and D compete for these travellers (by their detour).
    let others = 0;
    const atD = otherHubs.get(D.id)!;
    for (const [tag, eg] of otherHubs.get(E.id)!) {
      const gd = atD.get(tag);
      if (gd === undefined) continue;
      // A hub in the country at either end connects its own country's travellers best (domestic feed, brand, flights
      // all day): Istanbul for Gaziantep, Frankfurt for Hamburg (2026-12-13 play-test).
      const G = world.airportById.get(tag.slice(tag.indexOf('@') + 1));
      others += detourFactorOf(eg + gd, direct) * (strict && G && (G.country === E.country || G.country === D.country) ? HOME_HUB_WEIGHT : 1);
    }
    // Long journeys are made via hubs much more often than the gravity model (fitted to short routes) suggests.
    const share = (strict ? cityNonstop(world, E, D) : nonstopExists(world, E.id, D.id)) ? SHARE_WITH_NONSTOP : SHARE_NO_NONSTOP;
    const reach = !strict || E.country === D.country ? 1 : intlReach(world, E) * intlReach(world, D) * (direct >= CONCENTRATE_KM ? concentration(world, E) * concentration(world, D) : 1);
    const flow = (gravityAnnualPax(world, E, D, direct) / 104) * share * TRANSFER_K * longJourney(direct) * reach;
    // The airline's own hub weighs the same way when it is in the country at either end.
    const own = world.airportById.get(selfTag.slice(selfTag.indexOf('@') + 1));
    const home = strict && own && (own.country === E.country || own.country === D.country) ? HOME_HUB_WEIGHT : 1;
    if (flow > 0) data = { flow, detour: detour * home, others: Math.max(others, OTHER_ROUTES_MIN), through: marketFareUsd(world, E, D, fareRef, 2.2), km: direct };
  }
  cache.set(D.id, data);
  return data;
}

/** Transfer passengers on every leg of a hub's network (cached per hub and network). */
export function transferTable(world: EngineWorld, hubId: string, legs: HubLegs, self = '', feed: HubLegs = new Map(), open: ReadonlyMap<string, number> = new Map()): Map<string, LegTransfers> {
  // Only what changes the result goes into the key: legs flown daily or more all connect fully.
  const legKey = (m: HubLegs) => [...m].sort((x, y) => (x[0] < y[0] ? -1 : 1)).map(([d, w]) => (w >= FULL_CONNECTIVITY_WEEKLY ? d : `${d}:${Math.round(w * 2)}`)).join(',');
  const key = `${self}@${hubId}|${open.size}:${Math.round([...open.values()].reduce((n, x) => n + Math.min(x, 1e9), 0))}|${legKey(feed)}|${[...legs].sort((x, y) => (x[0] < y[0] ? -1 : 1)).map(([d, w]) => (w >= FULL_CONNECTIVITY_WEEKLY ? d : `${d}:${Math.round(w * 2)}`)).join(',')}`;
  let cache = tables.get(world);
  if (!cache) tables.set(world, (cache = new Map()));
  const hit = cache.get(key);
  if (hit) return hit;

  const H = world.airportById.get(hubId);
  const ends = [...legs.keys()].map((id) => world.airportById.get(id)).filter((a): a is Airport => !!a && a.id !== hubId);
  // Partners' spokes (Phase 6.2): their passengers can connect onto this airline's flights (only its legs earn).
  const feeders = [...feed.keys()].filter((id) => !legs.has(id)).map((id) => world.airportById.get(id)).filter((a): a is Airport => !!a && a.id !== hubId);
  const pax = new Map<string, number>();
  const revenue = new Map<string, number>(); // in units of the leg's market fare
  const index = hubsServing(world);
  const selfTag = `${self}@${hubId}`;
  // Journeys first (legs, travellers, revenue per leg), then cut to the seats there are.
  const journeys: { legs: string[]; flow: number; rev: number[] }[] = [];
  if (H) {
    const toHub = new Map([...ends, ...feeders].map((e) => [e.id, Math.max(50, distanceKm(e, H))]));
    // The other connecting hubs at each destination, with their distance from it.
    const otherHubs = new Map([...ends, ...feeders].map((e) => [e.id, otherHubsAt(world, index, e, selfTag, false)]));
    const legFare = new Map(ends.map((e) => [e.id, marketFareUsd(world, H, e, fareRef, 2.2)]));
    for (let i = 0; i < ends.length; i++) {
      const E = ends[i]!;
      const dE = toHub.get(E.id)!;
      for (let j = i + 1; j < ends.length; j++) {
        const D = ends[j]!;
        const dD = toHub.get(D.id)!;
        const pair = pairData(world, selfTag, E, D, dE, dD, otherHubs);
        if (!pair) continue;
        const mine = pair.detour * connectivity(Math.min(legs.get(E.id)!, legs.get(D.id)!));
        // Travellers per week in each direction between E and D who connect here, sharing them with the other hubs.
        const flow = (pair.flow * mine) / (mine + pair.others);
        journeys.push({ legs: [E.id, D.id], flow, rev: [(pair.through * (dE / (dE + dD))) / legFare.get(E.id)!, (pair.through * (dD / (dE + dD))) / legFare.get(D.id)!] });
      }
      for (const F of feeders) {
        const dF = toHub.get(F.id)!;
        const pair = pairData(world, selfTag, F, E, dF, dE, otherHubs);
        if (!pair) continue;
        const mine = pair.detour * connectivity(Math.min(feed.get(F.id)!, legs.get(E.id)!));
        const flow = (pair.flow * mine) / (mine + pair.others);
        journeys.push({ legs: [E.id], flow, rev: [(pair.through * (dE / (dE + dF))) / legFare.get(E.id)!] });
      }
    }
    const wanted = new Map<string, number>();
    for (const j of journeys) for (const leg of j.legs) wanted.set(leg, (wanted.get(leg) ?? 0) + j.flow);
    const seatsOn = (leg: string) => world.realAirlines?.observedSeatsPerFlight(hubId, leg) ?? null;
    // Legs without official frequencies (`open`) carry their connecting passengers in the seats the market model gives
    // them (competitorsOn), not in an assumed schedule.
    const fit = new Map([...wanted].map(([leg, w]) => [leg, fitShare(w, open.has(leg) ? open.get(leg)! : legRoom(legs.get(leg)!, toHub.get(leg)!, seatsOn(leg)))]));
    for (const j of journeys) {
      const flow = j.flow * Math.min(...j.legs.map((leg) => fit.get(leg)!));
      j.legs.forEach((leg, k) => {
        pax.set(leg, (pax.get(leg) ?? 0) + flow);
        revenue.set(leg, (revenue.get(leg) ?? 0) + flow * j.rev[k]!);
      });
    }
  }
  const table = new Map<string, LegTransfers>();
  for (const [leg, p] of pax) table.set(leg, { pax: p, yield: p > 0 ? revenue.get(leg)! / p : 0 });
  if (cache.size > 4000) cache.clear();
  cache.set(key, table);
  return table;
}

/** Does this real airline sell connections at this airport? */
export const connectsAt = (airline: RealAirline, airportId: string) => CONNECTING_MODELS.has(airline.model) && airline.hubs.includes(airportId);

/** A real airline's legs at one of its hubs as they are in this game (closed routes left out, AI changes included). */
const hubLegsCache = new WeakMap<EngineWorld, WeakMap<AiState, Map<string, Map<string, number>>>>();
export function realHubLegs(world: EngineWorld, airline: RealAirline, hubId: string, ai?: AiState): Map<string, number> {
  // Worked out again only when the AI changes the airline's network (its revision, as for the hub tables below).
  let byAi = hubLegsCache.get(world);
  if (!byAi) hubLegsCache.set(world, (byAi = new WeakMap()));
  let memo = byAi.get(ai ?? NO_AI);
  if (!memo) byAi.set(ai ?? NO_AI, (memo = new Map()));
  const key = `${airline.id}@${hubId}#${(ai && revisions.get(ai)?.get(airline.id)) ?? 0}|${ai?.airlines[airline.id]?.status ?? ''}`;
  const hit = memo.get(key);
  if (hit) return new Map(hit);
  const legs = computeHubLegs(world, airline, hubId, ai);
  memo.set(key, legs);
  return new Map(legs);
}

function computeHubLegs(world: EngineWorld, airline: RealAirline, hubId: string, ai?: AiState): Map<string, number> {
  const legs = new Map<string, number>();
  if (ai?.airlines[airline.id] && ai.airlines[airline.id]!.status !== 'active') return legs;
  const key = (x: string, y: string) => (x < y ? `${airline.id}|${x}|${y}` : `${airline.id}|${y}|${x}`);
  for (const r of world.realAirlines?.routesOf(airline.id) ?? []) {
    if (r.a !== hubId && r.b !== hubId) continue;
    const other = r.a === hubId ? r.b : r.a;
    const change = ai?.routes[key(r.a, r.b)];
    if (change?.closed) continue;
    const weekly = change ? (change.weeklyAB + change.weeklyBA) / 2 : r.weeklyAB !== null || r.weeklyBA !== null ? ((r.weeklyAB ?? r.weeklyBA)! + (r.weeklyBA ?? r.weeklyAB)!) / 2 : UNKNOWN_WEEKLY * (r.seasonal ? 0.5 : 1);
    if (weekly > 0) legs.set(other, weekly);
  }
  for (const [k, change] of Object.entries(ai?.routes ?? {})) {
    if (!change.added || change.closed || !k.startsWith(`${airline.id}|`)) continue;
    const [, a, b] = k.split('|') as [string, string, string];
    if (a !== hubId && b !== hubId) continue;
    legs.set(a === hubId ? b : a, (change.weeklyAB + change.weeklyBA) / 2);
  }
  return legs;
}

/** The legs at a hub whose frequencies the data doesn't give (modelled from demand; unchanged by the AI). */
function unknownLegs(world: EngineWorld, airline: RealAirline, hubId: string, ai?: AiState): Set<string> {
  const out = new Set<string>();
  const key = (x: string, y: string) => (x < y ? `${airline.id}|${x}|${y}` : `${airline.id}|${y}|${x}`);
  for (const r of world.realAirlines?.routesOf(airline.id) ?? []) {
    if ((r.a !== hubId && r.b !== hubId) || r.weeklyAB !== null || r.weeklyBA !== null || ai?.routes[key(r.a, r.b)]) continue;
    out.add(r.a === hubId ? r.b : r.a);
  }
  return out;
}

const revisions = new WeakMap<AiState, Map<string, number>>();
/** The AI changed an airline's network (routes, frequencies, bankruptcy): its hub tables must be worked out again. */
export function networkChanged(ai: AiState, airlineId: string): void {
  let revs = revisions.get(ai);
  if (!revs) revisions.set(ai, (revs = new Map()));
  revs.set(airlineId, (revs.get(airlineId) ?? 0) + 1);
}

const NO_AI = {} as AiState;
const tablesNow = new WeakMap<EngineWorld, WeakMap<AiState, Map<string, Map<string, LegTransfers>>>>();

/** Transfer passengers of a real airline on its route a–b (the end that is its hub), as the game is now. */
export function realLegTransfers(world: EngineWorld, airline: RealAirline, a: string, b: string, ai?: AiState): LegTransfers | null {
  return legTransfers(world, airline, a, b, ai, false);
}

/**
 * The connecting passengers who would like to fly a real airline's leg if its seats were no limit, on legs without
 * official frequencies — used to size those frequencies (competitorsOn); on the other legs as realLegTransfers.
 */
export function realLegTransfersWanted(world: EngineWorld, airline: RealAirline, a: string, b: string): LegTransfers | null {
  return legTransfers(world, airline, a, b, undefined, true);
}

/** Tables being built (see legTransfers). */
const building = new Set<string>();

function legTransfers(world: EngineWorld, airline: RealAirline, a: string, b: string, ai: AiState | undefined, wanted: boolean): LegTransfers | null {
  const hub = connectsAt(airline, a) ? a : connectsAt(airline, b) ? b : null;
  if (!hub) return null;
  let byAi = tablesNow.get(world);
  if (!byAi) tablesNow.set(world, (byAi = new WeakMap()));
  let memo = byAi.get(ai ?? NO_AI);
  if (!memo) byAi.set(ai ?? NO_AI, (memo = new Map()));
  const key = `${airline.id}@${hub}#${(ai && revisions.get(ai)?.get(airline.id)) ?? 0}${wanted ? '+' : ''}`;
  let table = memo.get(key);
  if (!table) {
    // The seats on modelled legs come from the market model, which itself asks for connecting passengers: while this
    // table is being built, the unlimited one stands in.
    if (!wanted && building.has(key)) return legTransfers(world, airline, a, b, ai, true);
    building.add(key);
    // Legs without official frequencies: unlimited (wanted), or a share of the seats the market model gives them.
    const H = world.airportById.get(hub);
    const open = new Map<string, number>();
    try {
      for (const leg of unknownLegs(world, airline, hub, ai)) {
        const D = world.airportById.get(leg);
        open.set(leg, wanted || !H || !D ? Infinity : TRANSFER_SEAT_SHARE * modelledLegSeats(world, airline, H, D));
      }
    } finally {
      building.delete(key);
    }
    table = transferTable(world, hub, realHubLegs(world, airline, hub, ai), airline.id, undefined, open);
    memo.set(key, table);
  }
  return table.get(hub === a ? b : a) ?? null;
}

const realTotals = new WeakMap<EngineWorld, Map<string, number>>();

/**
 * Transfer passengers per week a→b carried by the real airlines with the real networks (no changes in a game): the part
 * of the measured passengers on the route that are not local travellers.
 */
export function realTransfersOn(world: EngineWorld, a: string, b: string): number {
  let cache = realTotals.get(world);
  if (!cache) realTotals.set(world, (cache = new Map()));
  const key = `${a}>${b}`;
  let total = cache.get(key);
  if (total === undefined) {
    total = 0;
    for (const { airline } of world.realAirlines?.on(a, b) ?? []) total += realLegTransfers(world, airline, a, b)?.pax ?? 0;
    cache.set(key, total);
  }
  return total;
}

/** The player's legs at their hub: every route's destination with its weekly round trips. */
export function playerHubLegs(state: GameState, airlineId: string): Map<string, number> {
  const legs = new Map<string, number>();
  for (const r of Object.values(state.routes)) if (r.airlineId === airlineId && !r.charter && !r.freight && !outOfSeason(r, state.time)) legs.set(r.destinationId, (legs.get(r.destinationId) ?? 0) + r.frequency);
  return legs;
}

/**
 * Planners' estimate for a route not flown yet (2026-12-08): travellers who would change planes at the station between
 * it and the airline's other routes from there (and its partners' feed), from the frequency-based table — the flight-by-
 * flight connections only exist once the timetable does. Without it planners left out a network airline's main source
 * of long-haul passengers and never proposed long-haul routes.
 */
export function plannedTransfers(world: EngineWorld, state: GameState, airlineId: string, station: string, destination: string, weekly: number): [LegTransfers, LegTransfers] | undefined {
  const airline = state.airlines[airlineId];
  const H = world.airportById.get(station);
  const D = world.airportById.get(destination);
  if (!airline || !H || !D) return undefined;
  const legs = new Map<string, number>();
  for (const r of Object.values(state.routes)) if (r.airlineId === airlineId && !r.charter && !r.freight && !outOfSeason(r, state.time) && r.originId === station && r.destinationId !== destination) legs.set(r.destinationId, (legs.get(r.destinationId) ?? 0) + r.frequency);
  const feed = airline.partners?.length ? partnerFeed(world, state, airlineId, station) : new Map<string, number>();
  if (!legs.size && !feed.size) return undefined;
  // Only the pairs through the new route (the whole table would be rebuilt for every destination tried).
  const index = hubsServing(world);
  const selfTag = `${airline.realId ?? airlineId}@${station}`;
  const served = reallyServed(world, airline.realId, station);
  const others = new Map<string, Map<string, number>>();
  const otherHubsOf = (e: Airport, strict: boolean) => {
    const k = `${strict ? 's' : ''}${e.id}`;
    return others.get(k) ?? others.set(k, otherHubsAt(world, index, e, selfTag, strict)).get(k)!;
  };
  const dD = Math.max(50, distanceKm(D, H));
  const fare = marketFareUsd(world, H, D, fareRef, 2.2);
  // The feeder flights' seats for connecting passengers (TRANSFER_SEAT_SHARE): a new destination gets its share of them.
  const now = playerConnections(world, state, airlineId, station);
  const feederFit = new Map<string, [number, number]>(); // destination → [wanted, room], both directions averaged
  for (const r of Object.values(state.routes)) {
    if (r.airlineId !== airlineId || r.originId !== station) continue;
    const w = now.wanted?.get(r.id);
    const room = now.room?.get(r.id);
    if (!room) continue;
    const f = feederFit.get(r.destinationId) ?? [0, 0];
    feederFit.set(r.destinationId, [f[0] + ((w?.[0] ?? 0) + (w?.[1] ?? 0)) / 2, f[1] + (room[0] + room[1]) / 2]);
  }
  let pax = 0;
  let revenue = 0;
  const add = (id: string, theirs: number) => {
    const E = world.airportById.get(id);
    if (!E || E.id === station || E.id === destination) return;
    const dE = Math.max(50, distanceKm(E, H));
    const strict = !(served.has(E.id) && served.has(D.id));
    const map = new Map([[E.id, otherHubsOf(E, strict)], [D.id, otherHubsOf(D, strict)]]);
    const pair = pairData(world, selfTag, E, D, dE, dD, map, strict);
    if (!pair) return;
    const mine = pair.detour * connectivity(Math.min(theirs, weekly));
    const wanted = (pair.flow * mine) / (mine + pair.others);
    const fit = feederFit.get(E.id);
    // A partner's flights bring only so many connecting passengers (2026-12-23: forecasts counted them without limit).
    const partner = fit ? undefined : now.partnerRoom?.get(E.id);
    const flow = fit
      ? wanted * fitShare(fit[0] + wanted, fit[1])
      : partner !== undefined && !legs.has(id)
        ? wanted * fitShare((now.partnerWanted?.get(E.id) ?? 0) + wanted, partner)
        : wanted;
    pax += flow;
    revenue += (flow * pair.through * (dD / (dE + dD))) / fare;
  };
  for (const [id, w] of legs) add(id, w);
  for (const [id, w] of feed) if (!legs.has(id)) add(id, w);
  if (pax <= 0) return undefined;
  // …and the new flights' own seats.
  const own = fitShare(pax, legRoom(weekly, dD));
  pax *= own;
  revenue *= own;
  const t: LegTransfers = { pax, yield: revenue / pax };
  return [t, t];
}

/** The player's group partners' spokes at a hub (weekly flights per airport), whose passengers connect onto the player. */
export function partnerFeed(world: EngineWorld, state: GameState, airlineId: string, hubId: string): Map<string, number> {
  const feed = new Map<string, number>();
  const airline = state.airlines[airlineId];
  const codeshare = new Set((airline?.codeshares ?? []).map((c) => c.partnerId));
  for (const id of airline?.partners ?? []) {
    const partner = world.realAirlines?.byId.get(id);
    if (!partner) continue;
    // A codeshare shows the connection as one airline's in booking systems: more passengers take it (Phase 11.1).
    const weight = codeshare.has(id) ? CODESHARE_FEED : 1;
    for (const [dest, weekly] of realHubLegs(world, partner, hubId, state.ai)) feed.set(dest, (feed.get(dest) ?? 0) + weekly * weight);
  }
  return feed;
}

/** Connecting passengers a week (each way) the partners' flights can bring per airport they fly to from the hub. */
export function partnerRoom(world: EngineWorld, state: GameState, airlineId: string, hubId: string): Map<string, number> {
  const room = new Map<string, number>();
  const airline = state.airlines[airlineId];
  const codeshare = new Set((airline?.codeshares ?? []).map((c) => c.partnerId));
  for (const id of airline?.partners ?? []) {
    const partner = world.realAirlines?.byId.get(id);
    if (!partner) continue;
    const share = codeshare.has(id) ? CODESHARE_CONNECT_SHARE : PARTNER_CONNECT_SHARE;
    for (const [dest, weekly] of realHubLegs(world, partner, hubId, state.ai)) room.set(dest, (room.get(dest) ?? 0) + share * weekly * PARTNER_SEATS);
  }
  return room;
}

interface Feed { feed: Map<string, number>; room: Map<string, number> }
const feedCache = new WeakMap<GameState, { key: string } & Feed>();
/** The partners' feed changes at most once a day (their monthly reviews): worked out once per day and hub. */
function dailyFeed(world: EngineWorld, state: GameState, airlineId: string, hubId: string): Feed {
  const a = state.airlines[airlineId];
  const key = `${airlineId}@${hubId}#${Math.floor(state.time / 1440)}|${a?.partners?.join(',')}|${a?.codeshares?.length ?? 0}`;
  const hit = feedCache.get(state);
  if (hit?.key === key) return hit;
  const feed = partnerFeed(world, state, airlineId, hubId);
  const entry = { key, feed, room: partnerRoom(world, state, airlineId, hubId) };
  feedCache.set(state, entry);
  return entry;
}

// ─── The player's hub, flight by flight (Phase 7.1) ────────────────────────────────

/**
 * Minimum connecting times (minutes) as the airports or their home airlines publish them (read 2026-10-29: Aviation
 * Week / Austrian Airlines for Vienna, Business Traveller and airline pages for the others). Other airports: a large
 * one 60 min, a medium one 45 min. Connections with a long-haul flight need LONG_HAUL_EXTRA_MIN more (other terminal
 * or pier, passport control).
 */
export const MCT_MIN: Readonly<Record<string, number>> = {
  LOWW: 25, // Vienna (the shortest of Europe's big hubs)
  EDDM: 30, // Munich
  LSZH: 40, // Zurich
  EHAM: 40, // Amsterdam (short-haul)
  EDDF: 45, // Frankfurt (Lufthansa: 60 from 2025)
  EGLL: 60, // London Heathrow (British Airways T5: 60–75)
  LFPG: 60, // Paris Charles de Gaulle
};
const LONG_HAUL_EXTRA_MIN = 10;
/** Waits up to this suit everybody; longer ones lose travellers (other routings are faster). */
const GOOD_WAIT_MIN = 150;
/** No one waits longer than this for a connection (journeys of several thousand km: LONG_WAIT_MIN). */
const MAX_WAIT_MIN = 420;
const LONG_WAIT_MIN = 720;
const LONG_JOURNEY_KM = 4000;
const WEEK = 7 * 1440;

export const mctAt = (hub: Airport, longHaul: boolean): number =>
  (MCT_MIN[hub.id] ?? (hub.size === 'large' ? 60 : 45)) + (longHaul ? LONG_HAUL_EXTRA_MIN : 0);

/** Minutes saved on a connecting time, which never gets shorter than SHORTEST_MCT. */
const shorter = (mct: number, minutes: number): number => Math.max(Math.min(mct, SHORTEST_MCT), mct - minutes);

/** How good a connection with this wait is for the travellers (0 = impossible or useless, 1 = good). */
export function connectionQuality(wait: number, mct: number, journeyKm: number): number {
  if (wait < mct) return 0;
  if (wait <= Math.max(GOOD_WAIT_MIN, mct)) return 1;
  const max = journeyKm >= LONG_JOURNEY_KM ? LONG_WAIT_MIN : MAX_WAIT_MIN;
  return Math.max(0, 1 - (wait - GOOD_WAIT_MIN) / (max - GOOD_WAIT_MIN));
}

/** A flight of the player at the hub: its key ("pairId:dir"), the time at the hub (minute of the week, hub local) and
 * the weekday of its departure (the departure from the destination for flights into the hub). */
export interface HubFlight {
  key: string;
  routeId: string;
  dest: string;
  at: number;
  day: number;
  longHaul: boolean;
  /** Seats of the aircraft flying it. */
  seats: number;
  /** Its number while the connections are worked out (playerConnections). */
  i?: number;
}

/** The player's departures from and arrivals at the hub, per destination. */
export function hubFlights(world: EngineWorld, state: GameState, airlineId: string, hubId: string): { out: Map<string, HubFlight[]>; in: Map<string, HubFlight[]> } {
  const out = new Map<string, HubFlight[]>();
  const inbound = new Map<string, HubFlight[]>();
  // The player's group: the parent's and its own subsidiaries' flights connect (Phase 11.3).
  const group = new Set(groupIds(state, airlineId));
  const pairsOf = pairsByRoute(state);
  for (const route of Object.values(state.routes)) {
    // Charter flights (Phase 11.4) carry tour operators' passengers only.
    if (!group.has(route.airlineId) || route.charter || route.freight || route.originId !== hubId || !world.airportById.has(route.destinationId) || outOfSeason(route, state.time)) continue;
    for (const pair of pairsOf.get(route.id) ?? []) {
      const aircraft = state.aircraft[pair.aircraftId];
      if (!aircraft) continue;
      const t = pairTimes(world, aircraft.typeId, route, pair, state.time);
      const longHaul = t.outArr - t.outDep > LONG_HAUL_MIN || getAircraftType(aircraft.typeId).category === 'widebody';
      for (let d = 0; d < 7; d++) {
        if (!hasDay(pair.days, d)) continue;
        const dep = d * 1440 + pair.dep;
        (out.get(route.destinationId) ?? out.set(route.destinationId, []).get(route.destinationId)!).push({ key: `${pair.id}:0`, routeId: route.id, dest: route.destinationId, at: dep % WEEK, day: d, longHaul, seats: aircraft.seats });
        const backDay = (((d + Math.floor(t.backDep / 1440)) % 7) + 7) % 7;
        (inbound.get(route.destinationId) ?? inbound.set(route.destinationId, []).get(route.destinationId)!).push({ key: `${pair.id}:1`, routeId: route.id, dest: route.destinationId, at: (d * 1440 + t.backArr) % WEEK, day: backDay, longHaul, seats: aircraft.seats });
      }
    }
  }
  return { out, in: inbound };
}

/** One connection the player offers (for the screens): passengers per week from an arrival onto a departure. */
export interface Connection {
  from: string;
  to: string;
  arrival: string;
  departure: string;
  wait: number;
  pax: number;
}

export interface PlayerConnections {
  /** Per route: [outbound (hub → destination), inbound (destination → hub)]. */
  legs: Map<string, [LegTransfers, LegTransfers]>;
  connections: Connection[];
  /** Journeys E → D via the hub that have travellers but no workable connection: passengers per week possible. */
  missed: { from: string; to: string; pax: number }[];
  /** Per route [outbound, inbound]: connecting passengers who would like to fly it, and the seats they can have. */
  wanted?: Map<string, [number, number]>;
  room?: Map<string, [number, number]>;
  /** Partners' airports: connecting passengers who would come (each way), and how many the partners' flights can bring. */
  partnerWanted?: Map<string, number>;
  partnerRoom?: Map<string, number>;
}

/** The timetables worked out today, the last ones used at the end (2026-12-29: planners try one change after another and
 * come back to the timetable flown each time; more than half of the calculations were repeats). */
const playerCache = new WeakMap<GameState, Map<string, PlayerConnections>>();
const PLAYER_CACHE_SIZE = 8;
/** A copy of the game made to try something starts with what is known about the original. */
export function shareConnections(from: GameState, to: GameState): void {
  const known = playerCache.get(from);
  if (known) playerCache.set(to, new Map(known));
}

/**
 * Transfer passengers at the player's hub, flight by flight: for every pair of destinations E → D, the travellers who
 * would connect here (as in transferTable) — but only as far as the player's arrivals from E meet departures to D within
 * a good connecting time, and they sit on exactly those flights. Partners' passengers (no timetable known) are spread
 * over the player's flights as before. Cached until the timetable changes (and once per day for the partners).
 */
export function playerConnections(world: EngineWorld, state: GameState, airlineId: string, hubId: string): PlayerConnections {
  // Worked out for the whole group at once (Phase 11.3): each airline's routes take their own legs from it.
  const group = groupIds(state, airlineId);
  const members = new Set(group);
  // The timetable's fingerprint, hashed as it goes (2026-12-20: building one long text of all pairs for every route
  // booked each day was a tenth of a big airline's day).
  let h1 = 2166136261;
  let h2 = 0;
  let n = 0;
  for (const p of Object.values(state.flights)) {
    if (!members.has(p.airlineId)) continue;
    n++;
    h1 = hashText(h1, p.id);
    h1 = hashText(h1, p.aircraftId);
    h1 = Math.imul(h1 ^ p.dep, 16777619);
    h1 = Math.imul(h1 ^ p.days, 16777619);
    h1 = Math.imul(h1 ^ p.groundMin, 16777619);
    h1 = Math.imul(h1 ^ (state.aircraft[p.aircraftId]?.seats ?? 0), 16777619);
    h2 = (Math.imul(h2, 31) + p.dep * 7 + p.days * 1441 + p.groundMin) | 0;
  }
  // A transfer team or a baggage system of the group (2026-12-29).
  const faster = Math.max(0, ...group.map((id) => stationWork(state.airlines[id], state.time).get(hubId)?.fasterMin ?? 0));
  const gates = group.map((id) => gatesOf(state.airlines[id], hubId));
  const key = `${group.join(',')}@${hubId}#${Math.floor(state.time / 1440)}#${n}#${h1 >>> 0}#${h2}#${gates.map((g) => `${g?.contact ?? '-'}/${g?.remote ?? '-'}`).join(',')}#${group.flatMap((id) => openPiers(state.airlines[id], hubId).map((p) => p.id)).join(',')}#${faster}`;
  let known = playerCache.get(state);
  if (!known) playerCache.set(state, (known = new Map()));
  const hit = known.get(key);
  if (hit) {
    known.delete(key);
    known.set(key, hit);
    return hit;
  }

  const parent = state.airlines[group[0]!];
  const self = parent?.realId ?? group[0]!;
  // Partners' feed: every group airline's partners (the larger number where two have the same partner).
  const feed = new Map<string, number>();
  const feedRoom = new Map<string, number>();
  for (const id of group) {
    if (!state.airlines[id]?.partners?.length) continue;
    const theirs = dailyFeed(world, state, id, hubId);
    for (const [dest, weekly] of theirs.feed) feed.set(dest, Math.max(feed.get(dest) ?? 0, weekly));
    for (const [dest, n] of theirs.room) feedRoom.set(dest, Math.max(feedRoom.get(dest) ?? 0, n));
  }
  const H = world.airportById.get(hubId);
  const flights = hubFlights(world, state, airlineId, hubId);
  let gateOf: Map<string, 'contact' | 'remote'> | null = null;
  // Both flights at the same own pier: a shorter way (2026-12-29).
  const quick = new Map<string, string>();
  for (const id of group) {
    if (!gatesOf(state.airlines[id], hubId)) continue;
    gateOf ??= new Map();
    const g = hubGatesCached(state, world, id, hubId);
    for (const [k, v] of g.gateOf) gateOf.set(k, v);
    for (const [k, p] of g.pierOf) if (PIER[p.style].fasterMin) quick.set(k, p.id);
  }
  const dests = [...new Set([...flights.out.keys(), ...flights.in.keys()])].map((id) => world.airportById.get(id)).filter((a): a is Airport => !!a);
  const feeders = [...feed.keys()].filter((id) => !flights.out.has(id)).map((id) => world.airportById.get(id)).filter((a): a is Airport => !!a && a.id !== hubId);
  const per = new Map<string, number[]>();
  const legPax = new Map<string, [number, number]>();
  const legRev = new Map<string, [number, number]>();
  const pairFor = (map: Map<string, [number, number]>, routeId: string) => map.get(routeId) ?? map.set(routeId, [0, 0]).get(routeId)!;
  const connections: Connection[] = [];
  const missed: PlayerConnections['missed'] = [];
  // Journeys first (flights used, travellers, revenue per passenger on each), then cut to the seats there are.
  const pending: { n: number; on: [HubFlight, 0 | 1, number][]; conn?: Omit<Connection, 'pax'> }[] = [];
  const feedOf = new Map<string, { n: number; on: [HubFlight, 0 | 1, number][] }[]>();
  const feedFlow = new Map<string, number>();
  const legWanted = new Map<string, [number, number]>();
  const legRoomOf = new Map<string, [number, number]>();
  for (const [dir, map] of [[0, flights.out], [1, flights.in]] as const)
    for (const list of map.values()) for (const f of list) (legRoomOf.get(f.routeId) ?? legRoomOf.set(f.routeId, [0, 0]).get(f.routeId)!)[dir] += TRANSFER_SEAT_SHARE * f.seats;
  if (H) {
    const index = hubsServing(world);
    const selfTag = `${self}@${hubId}`;
    const all = [...dests, ...feeders];
    const toHub = new Map(all.map((e) => [e.id, Math.max(50, distanceKm(e, H))]));
    const otherHubs = new Map(all.map((e) => [e.id, otherHubsAt(world, index, e, selfTag, true)]));
    const served = reallyServed(world, parent?.realId, hubId);
    const servedHubs = new Map(all.filter((e) => served.has(e.id)).map((e) => [e.id, otherHubsAt(world, index, e, selfTag, false)]));
    const pairOf = (E: Airport, D: Airport) => {
      const fitted = served.has(E.id) && served.has(D.id);
      return pairData(world, selfTag, E, D, toHub.get(E.id)!, toHub.get(D.id)!, fitted ? servedHubs : otherHubs, !fitted);
    };
    const legFare = new Map(dests.map((e) => [e.id, marketFareUsd(world, H, e, fareRef, 2.2)]));
    // Departures per destination in order of their minute of the week (ties kept in timetable order).
    const byTime = new Map([...flights.out].map(([id, list]) => [id, [...list].sort((x, y) => x.at - y.at)]));
    const mctMin = shorter(mctAt(H, false), faster + (quick.size ? PIER.modern.fasterMin : 0));
    for (const E of dests) {
      const arrivals = flights.in.get(E.id) ?? [];
      for (const D of dests) {
        if (D.id === E.id) continue;
        const departures = flights.out.get(D.id) ?? [];
        if (!arrivals.length || !departures.length) continue;
        const pair = pairOf(E, D);
        if (!pair) continue;
        const km = pair.km;
        const sorted = byTime.get(D.id)!;
        // Each arrival from E with its best departure to D: the first one it can make (a connection's quality only
        // falls with a longer wait, so the earliest workable departure is the best; of several at the same minute, the
        // first in the timetable, as before). Departures are walked in order of time from the shortest possible wait.
        let total = 0;
        const best: [HubFlight, HubFlight, number, number][] = [];
        for (const a of arrivals) {
          const arrRemote = gateOf?.get(a.key) === 'remote';
          let i = firstAtOrAfter(sorted, (a.at + mctMin) % WEEK);
          for (let n = 0; n < sorted.length; n++, i = (i + 1) % sorted.length) {
            const d = sorted[i]!;
            const wait = (((d.at - a.at) % WEEK) + WEEK) % WEEK;
            // A remote stand (bus) at either end of the change takes longer (Phase 7.3).
            const bus = gateOf && (arrRemote || gateOf.get(d.key) === 'remote') ? REMOTE_MCT_EXTRA : quick.size && quick.has(a.key) && quick.get(a.key) === quick.get(d.key) ? -PIER.modern.fasterMin : 0;
            const mct = shorter(mctAt(H, a.longHaul || d.longHaul) + Math.max(0, bus), faster + Math.max(0, -bus));
            if (wait < mct) continue;
            const q = connectionQuality(wait, mct, km);
            if (q > 0) {
              best.push([a, d, q, wait]);
              total += q;
            }
            break;
          }
        }
        if (total <= 0) {
          missed.push({ from: E.id, to: D.id, pax: (pair.flow * pair.detour) / (pair.detour + pair.others) });
          continue;
        }
        // Good connections on every day of the week connect fully (as daily flights did before).
        const mine = pair.detour * Math.min(1, total / FULL_CONNECTIVITY_WEEKLY) ** 0.5;
        const flow = (pair.flow * mine) / (mine + pair.others);
        const dE = toHub.get(E.id)!;
        const dD = toHub.get(D.id)!;
        const revE = pair.through * (dE / (dE + dD)) / legFare.get(E.id)!;
        const revD = pair.through * (dD / (dE + dD)) / legFare.get(D.id)!;
        for (const [a, d, q, wait] of best) {
          const n = (flow * q) / total;
          pending.push({ n, on: [[a, 1, revE], [d, 0, revD]], conn: { from: E.id, to: D.id, arrival: a.key, departure: d.key, wait } });
        }
      }
      // Partners' passengers onto (and off) the player's flights to E: spread over them.
      for (const F of feeders) {
        const dF = toHub.get(F.id)!;
        const dE = toHub.get(E.id)!;
        const pair = pairOf(F, E);
        if (!pair) continue;
        const weeklyE = (flights.out.get(E.id)?.length ?? 0);
        const mine = pair.detour * connectivity(Math.min(feed.get(F.id)!, weeklyE));
        const flow = (pair.flow * mine) / (mine + pair.others);
        const rev = (pair.through * (dE / (dE + dF))) / legFare.get(E.id)!;
        for (const [dir, list] of [[0, flights.out.get(E.id) ?? []], [1, arrivals]] as const) {
          if (!list.length) continue;
          const items = feedOf.get(F.id) ?? feedOf.set(F.id, []).get(F.id)!;
          for (const f of list) items.push({ n: flow / list.length, on: [[f, dir, rev]] });
          feedFlow.set(F.id, (feedFlow.get(F.id) ?? 0) + flow / 2);
        }
      }
    }
    // Partners' passengers come on the partners' own flights (2026-12-13): at most a fifth of their seats into the hub
    // (each way; a twentieth for a plain codeshare) connect onto the player's flights, however many destinations the player offers.
    for (const [F, items] of feedOf) {
      const cap = feedRoom.get(F) ?? 0;
      const k = Math.min(1, cap / Math.max(1e-9, feedFlow.get(F) ?? 0));
      for (const j of items) pending.push({ ...j, n: j.n * k });
    }
    // Every flight's connecting passengers fit into its seats (TRANSFER_SEAT_SHARE): journeys over full flights are cut.
    // Flights numbered, their sums in plain lists (2026-12-29: text keys for ~100,000 journeys took most of the time).
    const used: HubFlight[] = [];
    const wanted: number[] = [];
    for (const map of [flights.out, flights.in]) for (const list of map.values()) for (const f of list) {
      f.i = used.length;
      used.push(f);
      wanted.push(0);
    }
    for (const j of pending) for (const [f] of j.on) wanted[f.i!]! += j.n;
    // Each flight's sums: per weekday, and per route (two group airlines may fly to the same destination).
    const sums: { days: number[]; pax: [number, number]; rev: [number, number] }[] = [];
    const wantedOn = used.map((f) => pairFor(legWanted, f.routeId));
    const share = used.map((f, i) => fitShare(wanted[i]!, TRANSFER_SEAT_SHARE * f.seats));
    for (const j of pending) {
      for (const [f, dir] of j.on) wantedOn[f.i!]![dir] += j.n;
      let fit = share[j.on[0]![0].i!]!;
      for (let k = 1; k < j.on.length; k++) fit = Math.min(fit, share[j.on[k]![0].i!]!);
      const n = j.n * fit;
      for (const [f, dir, rev] of j.on) {
        const t = (sums[f.i!] ??= {
          days: per.get(f.key) ?? per.set(f.key, [0, 0, 0, 0, 0, 0, 0]).get(f.key)!,
          pax: pairFor(legPax, f.routeId),
          rev: pairFor(legRev, f.routeId),
        });
        t.days[f.day]! += n;
        t.pax[dir] += n;
        t.rev[dir] += n * rev;
      }
      if (j.conn) connections.push(Object.assign(j.conn, { pax: n }));
    }
  }
  const legs = new Map<string, [LegTransfers, LegTransfers]>();
  // Each flight's passengers grouped by route and direction once (in the order they were added, as before).
  const perRoute = new Map<string, [Map<string, number[]>, Map<string, number[]>]>();
  for (const [k, v] of per) {
    const routeId = state.flights[k.slice(0, k.lastIndexOf(':'))]?.routeId;
    if (!routeId) continue;
    const dir = k.endsWith(':0') ? 0 : k.endsWith(':1') ? 1 : null;
    if (dir === null) continue;
    (perRoute.get(routeId) ?? perRoute.set(routeId, [new Map(), new Map()]).get(routeId)!)[dir]!.set(k, v);
  }
  for (const route of Object.values(state.routes)) {
    if (!members.has(route.airlineId) || route.charter || route.freight || route.originId !== hubId) continue;
    const p = legPax.get(route.id) ?? [0, 0];
    const r = legRev.get(route.id) ?? [0, 0];
    const leg = (dir: 0 | 1): LegTransfers => ({
      pax: p[dir],
      yield: p[dir] > 0 ? r[dir] / p[dir] : 0,
      perFlight: perRoute.get(route.id)?.[dir] ?? new Map(),
    });
    legs.set(route.id, [leg(0), leg(1)]);
  }
  const result = { legs, connections, missed: missed.sort((x, y) => y.pax - x.pax), wanted: legWanted, room: legRoomOf, partnerWanted: feedFlow, partnerRoom: feedRoom };
  known.set(key, result);
  if (known.size > PLAYER_CACHE_SIZE) known.delete(known.keys().next().value!);
  return result;
}

/** Index of the first flight at or after minute `at` of the week (0 when all are earlier: the week wraps). */
function firstAtOrAfter(sorted: HubFlight[], at: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid]!.at < at) lo = mid + 1;
    else hi = mid;
  }
  return lo % sorted.length;
}

function hashText(h: number, text: string): number {
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return Math.imul(h ^ 124, 16777619); // a separator, so "ab"+"c" and "a"+"bc" differ
}

/**
 * Transfer passengers on one of the player's routes, per direction ([hub → destination, destination → hub]): flight by
 * flight between their own flights at the hub (Phase 7.1), plus those from group partners' flights (Phase 6.2). A
 * taken-over airline doesn't compete with its own real hub.
 */
export function routeTransfers(world: EngineWorld, state: GameState, route: Route): [LegTransfers | null, LegTransfers | null] {
  const legs = playerConnections(world, state, route.airlineId, route.originId).legs.get(route.id);
  return legs ? [legs[0], legs[1]] : [null, null];
}
