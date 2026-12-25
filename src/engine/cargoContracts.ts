// Cargo contracts (Phase 11.5c, 2026-12-10). Three kinds, won in tenders like charter work (charter.ts makes, decides
// and settles all tenders; this file adds the cargo kinds):
// - Hard blocks: a freight forwarder buys a fixed number of tonnes on every outbound flight of a route for a season or a
//   year, below the open-market rate, and pays for it whether it fills it or not. The space is taken out of what the
//   airline sells freely (cargo.ts `cargoBlockOn`).
// - Cargo ACMI: an express integrator (DHL, UPS, FedEx, Amazon …) leases one of the airline's freighters with crews,
//   maintenance and insurance for 1–4 years, paid per guaranteed block hour; it flies the integrator's own network.
// - CMI: the airline supplies crews, maintenance and insurance for the integrator's own freighter (the integrator owns
//   it and pays fuel and fees). The airline needs the type on its certificate (an aircraft of that family) and pilots for it.
// Whoever sells the airline's freight space (its GSA, the group's cargo company or its own head of cargo) bids for
// block requests the player leaves alone.
import { headAt } from './posts';
import { getAircraftType, isFreighter } from '../data/aircraft';
import { CARGO_ACMI_PROVIDERS, CARGO_AIRLINES, CARGO_CONTRACTS, FORWARDERS, INTEGRATORS, MAX_LOAD, type Integrator } from '../data/cargo';
import { CHARTER } from '../data/charter';
import { ratingFamily } from '../data/crews';
import { stationsOf } from './bases';
import { bellyTonnes, cargoChannel, cargoLevel, cargoRateUsd } from './cargo';
import {
  acmiRefUsd,
  addTrust,
  aircraftPerBh,
  between,
  breakContract,
  charge,
  ensureCharter,
  h01,
  inBook,
  newTender,
  pick,
  pickWeighted,
  seasonAt,
  type CharterError,
} from './charter';
import { postMessage } from './core';
import { crewCostPerBlockHourUsd, crewShortages } from './crews';
import { pairsOfRoute, plannedFlights } from './schedule';
import { nextSeasonStart } from './slots';
import type { Airline, CharterContract, CharterTender, GameState, Route } from './state';
import { addMonths, MINUTES_PER_DAY, startOfDay, startOfMonth, toDate, weekdayOf, yearOf, type SimTime } from './time';
import { dayCount, hasDay } from './timetable';
import { conditionsOf } from './worldEvents';
import { inSingleMarket } from '../data/aviationMarkets';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
const C = CARGO_CONTRACTS;

const activeIn = (x: { since: number; until?: number }, year: number) => x.since <= year && (x.until === undefined || year <= x.until);

/** A cargo client's name (forwarder or integrator), or undefined for other clients. */
export function cargoClientName(client: string): string | undefined {
  if (client.startsWith('fwd:')) return FORWARDERS.find((f) => f.id === client.slice(4))?.name;
  if (client.startsWith('int:')) return INTEGRATORS.find((f) => f.id === client.slice(4))?.name;
  return undefined;
}

/** Forwarders with an office in a country in a year. */
export const forwardersIn = (country: string, year: number) => FORWARDERS.filter((f) => activeIn(f, year) && (!f.countries || f.countries.includes(country)));

/** An integrator's hubs in a year. */
const hubsOf = (it: Integrator, year: number) => it.hubs.filter((h) => activeIn(h, year)).map((h) => h.id);

/** A freighter type the integrator uses in a year (the newest in service then), narrow or wide. */
function integratorType(it: Integrator, wide: boolean, year: number): string | undefined {
  const list = wide ? it.wide : it.narrow;
  let found: string | undefined;
  for (const id of list) {
    try {
      const t = getAircraftType(id);
      if (t.eis <= year && (t.retired === null || year < t.retired)) found = id;
    } catch {
      // unknown type: skip
    }
  }
  return found;
}

// ─── Space on a route ───────────────────────────────────────────────────────────

/** Freight space of a route's outbound flights: the smallest per flight (tonnes) and flights a week. */
export function outboundSpace(state: GameState, route: Route): { perFlight: number; perWeek: number; days: number } {
  let perFlight = Infinity;
  let perWeek = 0;
  let days = 0;
  for (const p of pairsOfRoute(state, route.id)) {
    const a = state.aircraft[p.aircraftId];
    if (!a) continue;
    const type = getAircraftType(a.typeId);
    const space = route.freight ? (type.payloadT ?? 0) : bellyTonnes(type, a.seats, a.seats * 0.8, route.distanceKm);
    perFlight = Math.min(perFlight, space);
    perWeek += dayCount(p.days);
    days |= p.days;
  }
  return { perFlight: perWeek ? perFlight : 0, perWeek, days };
}

// ─── Reference prices ───────────────────────────────────────────────────────────

/** A forwarder's block rate (USD/kg): the open-market rate less the volume discount. */
export function cargoBlockRefUsd(state: GameState, world: EngineWorld, route: Route, time: SimTime): number {
  const a = world.airportById.get(route.originId);
  const b = world.airportById.get(route.freight?.viaId ?? route.destinationId);
  const far = world.airportById.get(route.destinationId);
  if (!a || !b || !far) return 0;
  const levels = conditionsOf(state, world, time).levels;
  return Math.round(cargoRateUsd(world, a, far) * cargoLevel(levels) * C.blockRate * 100) / 100;
}

/** What a typical freighter ACMI provider asks per block hour (USD). */
export function cargoAcmiRefUsd(state: GameState, world: EngineWorld, airline: Airline, wide: boolean, base: Parameters<typeof acmiRefUsd>[4], time: SimTime): number {
  // Freighters burn the same, carry no cabin crew; ownership of a converted freighter is about that of a passenger
  // aircraft of the same size. Taken as the passenger ACMI rate less the cabin crew.
  const type = getAircraftType(wide ? 'A332' : 'B738');
  const levels = conditionsOf(state, world, time).levels;
  const withCabin = crewCostPerBlockHourUsd(world, airline, type, type.seats.typical, undefined, airline.hubId, undefined, false);
  const cockpit = crewCostPerBlockHourUsd(world, airline, getAircraftType(wide ? 'A332-F' : 'B738-F'), 0, undefined, airline.hubId, undefined, false);
  return acmiRefUsd(state, world, airline, wide, base, time) - (withCabin - cockpit) * levels.costs * CHARTER.acmiMarkup;
}

/** Costs of CMI per block hour for the airline (USD): crews' hotels and allowances, line maintenance, insurance. */
export function cmiCostsPerBh(state: GameState, world: EngineWorld, typeId: string, time: SimTime): number {
  const type = getAircraftType(typeId);
  const levels = conditionsOf(state, world, time).levels;
  const maint = type.maintUsdPerBlockHour * C.cmiMaintShare * levels.prices;
  const { insurance } = aircraftPerBh(type, yearOf(time));
  return maint + insurance + CHARTER.acmiCrewTravelUsdPerBh * levels.costs;
}

/** What a typical CMI provider asks per block hour (USD): crews, line maintenance, insurance and a margin. */
export function cmiRefUsd(state: GameState, world: EngineWorld, airline: Airline, typeId: string, time: SimTime): number {
  const type = getAircraftType(typeId);
  const levels = conditionsOf(state, world, time).levels;
  const crew = crewCostPerBlockHourUsd(world, airline, type, 0, undefined, airline.hubId, undefined, false) * levels.costs;
  return (crew + cmiCostsPerBh(state, world, typeId, time)) * CHARTER.acmiMarkup;
}

// ─── Making tenders ─────────────────────────────────────────────────────────────

/** Block-space requests from forwarders at a station: a batch for the next season, and now and then for this one. */
function blockTenders(state: GameState, world: EngineWorld, airline: Airline, station: string): number {
  const ch = ensureCharter(state);
  const ap = world.airportById.get(station);
  if (!ap) return 0;
  const routes = Object.values(state.routes)
    .filter((r) => r.airlineId === airline.id && !r.charter && r.originId === station)
    .map((r) => ({ r, s: outboundSpace(state, r) }))
    .filter((x) => x.s.perWeek > 0 && x.s.perFlight >= C.minSpaceT);
  if (!routes.length) return 0;
  // Which season: the next one while it is being sold, otherwise (now and then) what is left of this one.
  const next = seasonAt(nextSeasonStart(state.time));
  const daysTo = (next.start - state.time) / DAY;
  let from: SimTime;
  let end: SimTime;
  let key: string;
  if (daysTo <= 150 && daysTo >= 45) {
    key = `cblock|${airline.id}|${station}|${next.start}`;
    from = next.start;
    end = h01(state, `${key}|year`) < C.yearShare ? nextSeasonStart(next.end) : next.end;
  } else {
    key = `cblock|${airline.id}|${station}|m${startOfMonth(state.time)}`;
    if (daysTo < 75 || h01(state, `${key}|spot`) > 0.35) {
      ch.made[key] ??= state.time;
      return 0;
    }
    from = startOfMonth(addMonths(state.time, 1));
    end = next.start;
  }
  if (ch.made[key]) return 0;
  ch.made[key] = state.time;
  const year = yearOf(from);
  const fwds = forwardersIn(ap.country, year);
  if (!fwds.length) return 0;
  const space = routes.reduce((s, x) => s + x.s.perFlight * x.s.perWeek, 0);
  const per = key.includes('|m') ? 1 : Math.min(C.blocksPerSeason.max, C.blocksPerSeason.base + space / C.blocksPerSeason.perT);
  const count = Math.floor(per + h01(state, `${key}|n`));
  let made = 0;
  const used = new Set<string>();
  for (let i = 0; i < count; i++) {
    const k = `${key}|${i}`;
    const x = pickWeighted(state, `${k}|route`, routes.filter((y) => !used.has(y.r.id)).map((y) => ({ item: y, w: y.s.perFlight * y.s.perWeek })));
    if (!x) break;
    used.add(x.r.id);
    const fwd = pickWeighted(state, `${k}|fwd`, fwds.map((f) => ({ item: f, w: f.size })))!;
    const tonnes = Math.max(C.blockMinT, Math.round(x.s.perFlight * between(state, `${k}|share`, C.blockShare) * 2) / 2);
    const ref = cargoBlockRefUsd(state, world, x.r, from);
    if (!(ref > 0)) continue;
    newTender(state, world, {
      kind: 'cargoBlock', client: `fwd:${fwd.id}`, airlineId: airline.id, originId: station, destinationId: x.r.destinationId, routeId: x.r.id,
      days: x.s.days, from, until: end, seats: 0, tonnes, perWeek: x.s.perWeek, refUsd: ref,
      closesAt: startOfDay(state.time) + Math.round(between(state, `${k}|open`, C.openDays)) * DAY,
    });
    made++;
  }
  return made;
}

/** Integrators asking for a freighter with crew (airlines with freighters) or crews for their own freighter (CMI). */
function integratorTenders(state: GameState, world: EngineWorld, airline: Airline): number {
  const ch = ensureCharter(state);
  const key = `cint|${airline.id}|${startOfMonth(state.time)}`;
  if (ch.made[key]) return 0;
  ch.made[key] = state.time;
  const year = yearOf(state.time);
  const ints = INTEGRATORS.filter((it) => activeIn(it, year) && hubsOf(it, year).length);
  if (!ints.length) return 0;
  const fleet = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && (a.status === 'active' || a.status === 'delivering'));
  const freighters = fleet.filter((a) => isFreighter(getAircraftType(a.typeId)));
  const families = new Set(fleet.map((a) => ratingFamily(a.typeId)));
  let made = 0;
  // Freighter ACMI: only airlines that have freighters are asked.
  if (freighters.length) {
    const n = Math.floor(C.acmiPerMonth + h01(state, `${key}|acmi`));
    for (let i = 0; i < n; i++) {
      const k = `${key}|a${i}`;
      const it = pickWeighted(state, `${k}|who`, ints.map((x) => ({ item: x, w: x.size })))!;
      const own = pick(state, `${k}|own`, freighters);
      const wide = getAircraftType(own.typeId).category === 'widebody';
      const hub = world.airportById.get(pick(state, `${k}|hub`, hubsOf(it, year)));
      if (!hub) continue;
      const from = startOfMonth(addMonths(state.time, 1 + Math.floor(h01(state, `${k}|start`) * 3)));
      const until = startOfMonth(addMonths(from, Math.round(between(state, `${k}|len`, C.acmiMonths) / 6) * 6));
      newTender(state, world, {
        kind: 'cargoAcmi', client: `int:${it.id}`, airlineId: airline.id, originId: hub.id, days: 0b1111111, from, until, seats: 0, wide,
        hoursPerMonth: Math.round(between(state, `${k}|h`, wide ? C.acmiHours.wide : C.acmiHours.narrow) / 10) * 10,
        refUsd: Math.round(cargoAcmiRefUsd(state, world, airline, wide, hub, from)),
        closesAt: startOfDay(state.time) + Math.round(between(state, `${k}|open`, C.openDays)) * DAY,
      });
      made++;
    }
  }
  // CMI: integrators flying a family the airline's pilots fly.
  const options = ints.flatMap((it) =>
    [false, true].flatMap((wide) => {
      const typeId = integratorType(it, wide, year);
      return typeId && families.has(ratingFamily(typeId)) ? [{ item: { it, typeId }, w: it.size }] : [];
    }),
  );
  const crewed = Object.values(ch.contracts).filter((c) => c.kind === 'cmi' && c.airlineId === airline.id && (c.status === 'live' || c.status === 'upcoming')).length;
  const active = fleet.filter((a) => a.status === 'active').length;
  if (options.length && active >= C.cmiMinFleet && crewed < Math.floor(active / C.cmiPerFleet)) {
    const n = Math.floor(C.cmiPerMonth + h01(state, `${key}|cmi`));
    for (let i = 0; i < n; i++) {
      const k = `${key}|c${i}`;
      const o = pickWeighted(state, `${k}|who`, options)!;
      // Only from hubs where the airline may fly at home: its own country or single market.
      const near = hubsOf(o.it, year).filter((id) => homeMarket(world, airline, id, state.time));
      const hub = near.length ? world.airportById.get(pick(state, `${k}|hub`, near)) : undefined;
      if (!hub) continue;
      const from = startOfMonth(addMonths(state.time, 2 + Math.floor(h01(state, `${k}|start`) * 3)));
      const until = startOfMonth(addMonths(from, Math.round(between(state, `${k}|len`, C.cmiMonths) / 6) * 6));
      newTender(state, world, {
        kind: 'cmi', client: `int:${o.it.id}`, airlineId: airline.id, originId: hub.id, days: 0b1111111, from, until, seats: 0,
        wide: getAircraftType(o.typeId).category === 'widebody', typeId: o.typeId,
        hoursPerMonth: Math.round(between(state, `${k}|h`, C.cmiHours) / 10) * 10,
        refUsd: Math.round(cmiRefUsd(state, world, airline, o.typeId, from)),
        closesAt: startOfDay(state.time) + Math.round(between(state, `${k}|open`, C.openDays)) * DAY,
      });
      made++;
    }
  }
  return made;
}

/** Is an airport in the airline's own country or its single aviation market? */
function homeMarket(world: EngineWorld, airline: Airline, airportId: string, time: SimTime): boolean {
  const home = world.airportById.get(airline.hubId)?.country;
  const there = world.airportById.get(airportId)?.country;
  const day = toDate(time).toISOString().slice(0, 10);
  return !!home && !!there && (home === there || (inSingleMarket(home, day) && inSingleMarket(there, day)));
}

/** New cargo requests for an airline (called daily by charter.ts). */
export function cargoTenders(state: GameState, world: EngineWorld, airline: Airline): number {
  let made = 0;
  for (const station of stationsOf(airline)) made += blockTenders(state, world, airline, station);
  made += integratorTenders(state, world, airline);
  return made;
}

// ─── Bids ───────────────────────────────────────────────────────────────────────

/** Can this cargo block or CMI bid be flown? (cargo ACMI is checked like passenger ACMI) */
export function checkCargoBid(state: GameState, world: EngineWorld, tender: CharterTender): CharterError | null {
  void world;
  const airline = state.airlines[tender.airlineId];
  if (!airline) return 'tenderUnknown';
  if (tender.kind === 'cargoBlock') {
    const route = tender.routeId ? state.routes[tender.routeId] : undefined;
    if (!route || route.airlineId !== airline.id) return 'routeNotFlown';
    const space = outboundSpace(state, route);
    if (!space.perWeek) return 'routeNotFlown';
    if ((tender.tonnes ?? 0) > 0.6 * space.perFlight) return 'blockTooBig';
    return null;
  }
  // CMI: the airline must fly the family (the type on its certificate, pilots that can be rated on it).
  const family = tender.typeId ? ratingFamily(tender.typeId) : '';
  const flies = Object.values(state.aircraft).some((a) => a.airlineId === airline.id && (a.status === 'active' || a.status === 'delivering') && ratingFamily(a.typeId) === family);
  return flies ? null : 'noTypeRating';
}

/**
 * Block requests the player hasn't bid for get a bid from whoever sells the airline's space, two days before the
 * decision: a GSA or the group's cargo company at the client's reference rate, an own head of cargo a little below
 * (more with more stars).
 */
export function autoCargoBids(state: GameState, world: EngineWorld): void {
  for (const t of Object.values(state.charter?.tenders ?? {})) {
    if (t.kind !== 'cargoBlock' || t.bid || t.noAuto || t.closesAt - state.time > 2 * DAY) continue;
    const airline = state.airlines[t.airlineId];
    if (!airline || checkCargoBid(state, world, t)) continue;
    const channel = cargoChannel(state, airline);
    const skill = channel.kind === 'own' ? (headAt(airline, 'cargo')?.skill ?? 1) : 0;
    const priceUsd = Math.round(t.refUsd * (1 - 0.02 * skill) * 100) / 100;
    t.bid = { airlineId: airline.id, priceUsd, at: state.time, by: channel.kind };
  }
}

/** Who else bid for a cargo request: real cargo airlines / ACMI providers of the time, or a network airline of the country. */
export function cargoRivalName(state: GameState, world: EngineWorld, tender: CharterTender): string {
  const year = yearOf(state.time);
  if (tender.kind !== 'cargoBlock') {
    const list = CARGO_ACMI_PROVIDERS.filter((p) => activeIn(p, year));
    return list.length ? pick(state, `${tender.id}|rivalname`, list).name : '';
  }
  const origin = world.airportById.get(tender.originId);
  const cargo = CARGO_AIRLINES.filter((c) => {
    const hub = world.airportById.get(c.hub);
    return hub && origin && world.countries[hub.country]?.continent === world.countries[origin.country]?.continent && c.from <= year && (c.to === undefined || year <= c.to);
  }).map((c) => c.name);
  const legacy = [...(world.realAirlines?.byId.values() ?? [])].filter((r) => r.model === 'legacy' && r.country === origin?.country && !r.modelled && r.fleet.length > 0).map((r) => r.name);
  const list = [...cargo, ...legacy];
  return list.length ? pick(state, `${tender.id}|rivalname`, list) : '';
}

// ─── Contracts flying ───────────────────────────────────────────────────────────

/** Yesterday's flights of a block contract: the forwarder pays for each flight flown (booked with the route's
 * freight, cargo.ts); a cancelled flight earns nothing and costs trust. Closing the route breaks the contract. */
export function settleCargoBlock(state: GameState, world: EngineWorld, c: CharterContract, day: SimTime): void {
  if (day < c.from || day >= c.until) return;
  const route = c.routeId ? state.routes[c.routeId] : undefined;
  if (!route) {
    breakContract(state, c.id, c.airlineId);
    return;
  }
  const wd = weekdayOf(day);
  const scheduled = pairsOfRoute(state, route.id).filter((p) => hasDay(p.days, wd)).length;
  if (!scheduled) return;
  const flights = plannedFlights(state, world, route, day).filter((f) => f.dir === 0 && hasDay(f.days, wd));
  for (const f of flights) {
    const space = route.freight ? (f.type.payloadT ?? 0) : bellyTonnes(f.type, f.seats, f.seats * 0.8, route.distanceKm);
    c.flown++;
    c.revenue += inBook(state, c.airlineId, Math.min(c.tonnes ?? 0, MAX_LOAD * space) * 1000 * c.priceUsd);
    addTrust(state, c.airlineId, c.client, CHARTER.trustPerFlight / 2);
  }
  const lost = Math.max(0, scheduled - flights.length);
  if (lost) {
    c.cancelled += lost;
    addTrust(state, c.airlineId, c.client, (-CHARTER.trustPerCancel / 2) * lost);
  }
}

/** Yesterday under a CMI contract: the guaranteed hours are paid for the share of the crews the airline could supply. */
export function settleCmi(state: GameState, world: EngineWorld, c: CharterContract, day: SimTime): void {
  if (day < c.from || day >= c.until || !c.typeId) return;
  const airline = state.airlines[c.airlineId];
  if (!airline) return;
  const hours = ((c.hoursPerMonth ?? 0) * 12) / 365;
  const short = airline.crew ? (crewShortages(state, world, airline.id).get(`${airline.hubId}|${ratingFamily(c.typeId)}`) ?? 0) : 1;
  const flown = Math.max(0, 1 - short);
  if (flown < 0.999) {
    c.cancelled++;
    addTrust(state, c.airlineId, c.client, (-CHARTER.trustPerCancel / 4) * (1 - flown));
    if (c.cancelled === 1 || c.cancelled % 7 === 0) postMessage(state, { airlineId: c.airlineId, kind: 'cmiShort', level: 'caution', params: { client: c.client, who: c.who ?? '', share: Math.round(short * 100) } });
  }
  if (flown <= 0) return;
  c.flown++;
  c.revenue += charge(state, c.airlineId, 'revenue', c.priceUsd * hours * flown, 'cargo');
  // Pilots' salaries are in the crew line already (they count in the crew needs); hotels and allowances, line
  // maintenance and insurance are paid here.
  const costs = cmiCostsPerBh(state, world, c.typeId, day);
  const levels = conditionsOf(state, world, day).levels;
  const travel = CHARTER.acmiCrewTravelUsdPerBh * levels.costs;
  charge(state, c.airlineId, 'crew', travel * hours * flown);
  charge(state, c.airlineId, 'maintenance', (costs - travel) * hours * flown);
  addTrust(state, c.airlineId, c.client, CHARTER.trustPerFlight / 2);
}

/** CMI contracts' weekly block hours (for the crew needs): pilots of the family at the airline's hub. */
export function cmiCrewHours(state: GameState, airlineId: string, horizon: SimTime): { family: string; weekly: number; wide: boolean; live: boolean }[] {
  const out: { family: string; weekly: number; wide: boolean; live: boolean }[] = [];
  for (const c of Object.values(state.charter?.contracts ?? {})) {
    if (c.kind !== 'cmi' || c.airlineId !== airlineId || !c.typeId || (c.status !== 'live' && c.status !== 'upcoming')) continue;
    const live = c.status === 'live';
    if (!live && c.from > horizon) continue;
    out.push({ family: ratingFamily(c.typeId), weekly: ((c.hoursPerMonth ?? 0) * 12) / 52, wide: getAircraftType(c.typeId).category === 'widebody', live });
  }
  return out;
}

/** The bid form's estimate for CMI per block hour (USD): costs and pilots. */
export function cmiEstimate(state: GameState, world: EngineWorld, tender: CharterTender): { costsUsd: number; crewUsd: number } | null {
  const airline = state.airlines[tender.airlineId];
  if (!airline || !tender.typeId) return null;
  const levels = conditionsOf(state, world, tender.from).levels;
  const crew = crewCostPerBlockHourUsd(world, airline, getAircraftType(tender.typeId), 0, undefined, airline.hubId, undefined, false) * levels.costs;
  return { costsUsd: cmiCostsPerBh(state, world, tender.typeId, tender.from), crewUsd: crew };
}

/** For the bid form of a block: what the space would earn sold freely over the term (USD), at today's load. */
export function blockTermUsd(tender: Pick<CharterTender, 'from' | 'until' | 'perWeek' | 'tonnes'>, priceUsd: number): number {
  return (((tender.until - tender.from) / (7 * DAY)) * (tender.perWeek ?? 0) * (tender.tonnes ?? 0) * 1000 * priceUsd);
}

