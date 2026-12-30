// Passenger flows (2026-12-30): who flies between two airports, whom they choose and why, what would win more of them, and
// where the passengers at a hub come from and go. Reads the same choice the game books every day (routeWeek writes it into
// `ctx.trace`); nothing here changes a result.
import { getAircraftType } from '../data/aircraft';
import type { Airport } from '../data/types';
import { MODEL_REPUTATION } from './cabins';
import { modelContext } from './businessModel';
import { carried, competitorsOn, marketFareUsd, nearbyCounted, newTrace, rivalExtrasUsd, routeWeek, seasonCapacity, type FlowTrace, type PlannedFlight, type RoutePlan } from './economics';
import { distanceKm } from './geo';
import { groupExtra, groupIds } from './group';
import { routeOutlook } from './managers';
import { youthPoints } from './rivalFleets';
import { PUNCTUAL_REPUTATION, rivalPunctual } from './rivalLimits';
import { pairsOfRoute } from './schedule';
import { outOfSeason } from './seasons';
import type { Airline, GameState, Route } from './state';
import { toDate } from './time';
import { DAYS_ALL, dayCount } from './timetable';
import { playerConnections } from './transfers';
import type { EngineWorld } from './world';
import { conditionsOf } from './worldEvents';

/** Why travellers prefer another airline to the player's (or the other way round). */
export type FlowReason = 'cheaper' | 'moreFlights' | 'betterLiked' | 'frequentFlyers' | 'otherAirport';

export interface FlowChoice {
  id: string;
  name: string;
  kind: 'own' | 'group' | 'rival' | 'nearby' | 'connecting' | 'noSeat' | 'rivalsFull';
  /** People a week each way, and how many of them travel on business (0–1). */
  pax: number;
  business: number;
  /** Round trips a week, the price they see (USD, economy one way with the extras they pay for). */
  weekly?: number;
  priceUsd?: number;
  rating?: number;
  /** A rival whose flights are as good as full. */
  full?: boolean;
  /** What speaks for this airline against the player's. */
  why: FlowReason[];
}

export interface FlowIdea {
  kind: 'cheaper' | 'extraFlight' | 'moreSeats' | 'betterLiked' | 'known';
  /** More passengers a week each way: at once, and once the rivals have answered. */
  pax: number;
  later: number;
  /** Result a week once the rivals have answered (USD, before crews and the aircraft). */
  usd: number;
  /** Departure of the extra flight (minutes after midnight). */
  dep?: number;
}

export interface MarketFlow {
  /** People who want to fly, a week each way (with those who found no seat). */
  total: number;
  choices: FlowChoice[];
  /** Passengers on the player's flights who change planes (a week each way). */
  through: number;
  /** Of the people who connect: those who change planes at one of the player's airports. */
  viaYou: number;
  /** By the hour people would like to leave (a week, both ways): everybody, and who chooses the player. */
  hours: { wish: number[]; mine: number[] };
  ideas: FlowIdea[];
  route?: Route;
}

/** From here an airline sells its long-haul extras (about six hours' flight). */
const LONG_KM = 4500;
const EXTRA_AT = [7 * 60, 9 * 60, 12 * 60, 15 * 60, 18 * 60, 20 * 60];
/** The fare cut tried, the seats added, the points of rating. */
export const FLOW_TRY = { fare: 0.9, seats: 1.25, rating: 5, known: 0.95, full: 0.85 };

/** The player's scheduled route between two airports (either way round), flying now. */
export const routeBetween = (state: GameState, airlineId: string, a: string, b: string): Route | undefined =>
  Object.values(state.routes).find((r) => r.airlineId === airlineId && !r.charter && !r.freight && ((r.originId === a && r.destinationId === b) || (r.originId === b && r.destinationId === a)));

/** Everybody who flies between two airports this week, and whom they choose. */
export function marketFlow(state: GameState, world: EngineWorld, airline: Airline, a: Airport, b: Airport): MarketFlow {
  const found = routeBetween(state, airline.id, a.id, b.id);
  const route = found && !outOfSeason(found, state.time) && pairsOfRoute(state, found.id).length ? found : undefined;
  const from = route ? world.airportById.get(route.originId)! : a;
  const to = route ? world.airportById.get(route.destinationId)! : b;
  const conditions = conditionsOf(state, world);
  const date = toDate(state.time);
  const trace: FlowTrace = newTrace();
  // As the route is once people know it (a new route starts with fewer).
  const now = route ? routeOutlook(state, world, route, 1, 1, state.time, { ctx: { trace }, rivalsWait: true }) : null;
  if (!now) {
    const plan: RoutePlan = { type: getAircraftType('A20N'), seats: 180, frequency: 0, fareFactor: 1, ageYears: 5, rampUp: 1, flights: [] };
    routeWeek(world, from, to, plan, date, { trace, ai: state.ai, conditions, checksSeparate: true, ...groupExtra(state, world, airline.id, from.id, to.id) });
  }
  const week = now?.week;
  const long = distanceKm(from, to) > LONG_KM;
  const fares = conditions.levels?.fares ?? 1;
  const market = week?.byClass.Y?.marketFareUsd ?? marketFareUsd(world, from, to, date, conditions.fuelSpot / (conditions.levels?.prices ?? 1)) * fares;

  const choices: FlowChoice[] = [];
  const me = trace.groups.get('me');
  const extrasOwn = modelContext(state, world, airline)?.ancillaryUsd[long ? 'long' : 'short'] ?? 0;
  const own = route ? { price: market * route.fareFactor + extrasOwn, weekly: pairsOfRoute(state, route.id).reduce((n, p) => n + dayCount(p.days), 0), rating: state.reputation[airline.id]?.score ?? 50 } : null;
  let through = 0;
  if (route && week && own) {
    const noSeat = Math.max(0, week.demand - week.pax) / 2;
    through = week.transferPax / 2;
    const local = Math.max(0, week.pax - week.transferPax) / 2;
    choices.push({ id: airline.id, name: airline.name, kind: 'own', pax: local, business: me && me.pax > 0 ? me.business / me.pax : 0, weekly: own.weekly, priceUsd: own.price, rating: own.rating, why: [] });
    if (noSeat >= 1) choices.push({ id: '_noSeat', name: '', kind: 'noSeat', pax: noSeat, business: me && me.pax > 0 ? me.business / me.pax : 0, why: [] });
  }

  const real = world.realAirlines;
  const rivals = competitorsOn(world, from, to, undefined, state.ai) ?? [];
  const near = nearbyCounted(world, from, to, state.ai);
  const nearby: FlowChoice = { id: '_nearby', name: '', kind: 'nearby', pax: 0, business: 0, why: ['otherAirport'] };
  const siblings = groupIds(state, airline.id).filter((id) => id !== airline.id && routeBetween(state, id, from.id, to.id));
  // Rivals fill up too: whoever finds no seat with the airline they wanted.
  let turnedAway = 0;
  let turnedBusiness = 0;
  for (const [group, n] of trace.groups) {
    if (group === 'me' || n.pax <= 0) continue;
    if (group.includes('@') || group.startsWith('incumbent')) {
      nearby.business += n.business / 2;
      nearby.pax += n.pax / 2;
      continue;
    }
    if (group.startsWith('extra')) {
      const id = siblings[Number(group.slice(5))] ?? siblings[0] ?? '';
      choices.push({ id, name: state.airlines[id]?.name ?? '', kind: 'group', pax: n.pax / 2, business: n.business / n.pax, why: [] });
      continue;
    }
    const c = rivals.find((x) => x.airlineId === group);
    const info = real?.byId.get(group);
    if (!c) continue;
    const weekly = c.weekly * conditions.growth(from, to) * conditions.capacity(from, to, c.model) * seasonCapacity(world, from, to, date);
    const price = market * c.fareFactor + rivalExtrasUsd(c.model, long, fares);
    const rating = MODEL_REPUTATION[c.model] + PUNCTUAL_REPUTATION * rivalPunctual(state, group) + youthPoints(state.ai, group);
    const why: FlowReason[] = [];
    if (own) {
      if (price < own.price * 0.95) why.push('cheaper');
      if (weekly > own.weekly * 1.25) why.push('moreFlights');
      if (rating > own.rating + 3) why.push('betterLiked');
      if (c.model === 'legacy' && !airline.loyalty) why.push('frequentFlyers');
    }
    const seats = trace.seats.get(group);
    const flown = seats ? carried(n.pax, seats) : n.pax;
    turnedAway += (n.pax - flown) / 2;
    turnedBusiness += ((n.pax - flown) / 2) * (n.business / n.pax);
    choices.push({ id: group, name: info?.name ?? c.name, kind: 'rival', pax: flown / 2, ...(seats && flown > seats * 0.9 ? { full: true } : {}), business: n.business / n.pax, weekly, priceUsd: price, rating, why });
  }
  if (turnedAway >= 1) choices.push({ id: '_rivalsFull', name: '', kind: 'rivalsFull', pax: turnedAway, business: turnedBusiness / turnedAway, why: [] });
  if (nearby.pax >= 1) choices.push({ ...nearby, business: nearby.business / nearby.pax, name: near.map((x) => `${x.from.iata ?? x.from.id}–${x.to.iata ?? x.to.id}`).join(', ') });
  const connecting = trace.connecting.pax / 2;
  if (connecting >= 1) choices.push({ id: '_connecting', name: '', kind: 'connecting', pax: connecting, business: trace.connecting.business / trace.connecting.pax, why: [] });
  const order = { own: 0, noSeat: 1, group: 2, rival: 3, rivalsFull: 4, nearby: 5, connecting: 6 };
  choices.sort((x, y) => order[x.kind] - order[y.kind] || y.pax - x.pax);

  // Changing planes at the player's own airports between these two (not on the non-stop route).
  let viaYou = 0;
  for (const hub of [airline.hubId, ...(airline.bases ?? []).map((x) => x.airportId)]) {
    if (hub === a.id || hub === b.id) continue;
    for (const c of playerConnections(world, state, airline.id, hub).connections) if ((c.from === a.id && c.to === b.id) || (c.from === b.id && c.to === a.id)) viaYou += c.pax / 2;
  }
  return {
    total: choices.reduce((n, c) => n + c.pax, 0),
    choices,
    through,
    viaYou: Math.min(viaYou, connecting),
    hours: trace.hours,
    ideas: route ? ideasFor(state, world, airline, route) : [],
    ...(route ? { route } : {}),
  };
}

/** What would bring the route more passengers, each tried on the route model with everything else as it is. */
function ideasFor(state: GameState, world: EngineWorld, airline: Airline, route: Route): FlowIdea[] {
  type Tweak = NonNullable<Parameters<typeof routeOutlook>[6]>;
  const run = (mult: number, tweak: Tweak) => routeOutlook(state, world, route, mult, 1, state.time, tweak);
  const before = run(1, { rivalsWait: true });
  const settled = run(1, {});
  if (!before || !settled) return [];
  const out: FlowIdea[] = [];
  const add = (kind: FlowIdea['kind'], mult: number, tweak: Tweak, dep?: number) => {
    const soon = run(mult, { ...tweak, rivalsWait: true });
    const later = run(mult, tweak);
    if (!soon || !later) return null;
    const idea: FlowIdea = { kind, pax: (soon.week.pax - before.week.pax) / 2, later: (later.week.pax - settled.week.pax) / 2, usd: later.result - settled.result, ...(dep !== undefined ? { dep } : {}) };
    return idea;
  };
  const push = (i: FlowIdea | null) => { if (i) out.push(i); };

  push(add('cheaper', FLOW_TRY.fare, {}));

  // One more flight a day at the hour that brings the most: the first flight's aircraft, back an hour after landing.
  const flights = before.week.timetable;
  const o = flights.findIndex((f) => f.dir === 0);
  const r = flights.findIndex((f) => f.dir === 1);
  if (o >= 0 && r >= 0) {
    const there = before.week.byFlight[o]!.arr - flights[o]!.dep;
    let best: FlowIdea | null = null;
    for (const dep of EXTRA_AT) {
      const back = (((dep + there + 60) % 1440) + 1440) % 1440;
      const extra: PlannedFlight[] = [{ ...flights[o]!, dep, days: DAYS_ALL }, { ...flights[r]!, dep: back, days: DAYS_ALL }].map(({ key: _key, fare: _fare, ...f }) => f);
      const idea = add('extraFlight', 1, { plan: (p) => ({ ...p, frequency: p.frequency + 7, flights: [...(p.flights ?? []), ...extra] }) }, dep);
      if (idea && (!best || idea.later > best.later)) best = idea;
    }
    push(best);
  }

  if (before.week.loadFactor >= FLOW_TRY.full) {
    const bigger = (f: PlannedFlight): PlannedFlight => ({ ...f, seats: Math.round(f.seats * FLOW_TRY.seats), cabin: f.cabin.map((s) => ({ ...s, seats: Math.round(s.seats * FLOW_TRY.seats) })) });
    push(add('moreSeats', 1, { plan: (p) => ({ ...p, flights: (p.flights ?? []).map(bigger) }) }));
  }
  const rep = state.reputation[airline.id];
  if (rep) {
    push(add('betterLiked', 1, { ctx: { brand: { reputation: Math.min(100, rep.score + FLOW_TRY.rating), awareness: rep.awareness } } }));
    if (rep.awareness < FLOW_TRY.known) push(add('known', 1, { ctx: { brand: { reputation: rep.score, awareness: 1 } } }));
  }
  return out.sort((x, y) => y.later - x.later);
}

// ─── A hub's passengers ─────────────────────────────────────────────────────────

export interface HubFlow {
  hub: string;
  /** Passengers a week arriving from and leaving to each airport: starting or ending their journey at the hub, or changing. */
  ends: { id: string; local: number; through: number; partner: number }[];
  /** Journeys through the hub (a week, one direction). */
  links: { from: string; to: string; pax: number }[];
  /** All passengers changing planes a week (each counted once). */
  through: number;
  local: number;
  /** From last week's accounts; else the timetable's expectation. */
  counted: boolean;
}

/** Where the passengers at one of the player's airports come from and go to in a week. */
export function hubFlow(state: GameState, world: EngineWorld, airline: Airline, hub: string): HubFlow {
  const members = new Set(groupIds(state, airline.id));
  const pc = playerConnections(world, state, airline.id, hub);
  const routes = Object.values(state.routes).filter((r) => members.has(r.airlineId) && r.originId === hub && !r.charter && !r.freight);
  const last = (r: Route) => state.finance[r.airlineId]?.history.at(-1)?.routes[r.id];
  const expected = routes.reduce((n, r) => n + (pc.legs.get(r.id)?.[0].pax ?? 0) + (pc.legs.get(r.id)?.[1].pax ?? 0), 0);
  const flown = routes.reduce((n, r) => n + (last(r)?.transfer ?? 0), 0);
  const counted = routes.some((r) => (last(r)?.pax ?? 0) > 0);
  // The timetable says who connects where; last week's accounts say how many there were in all.
  const k = counted && expected > 0 ? flown / expected : counted ? 0 : 1;
  const ends = new Map<string, HubFlow['ends'][number]>();
  const at = (id: string) => ends.get(id) ?? ends.set(id, { id, local: 0, through: 0, partner: 0 }).get(id)!;
  for (const r of routes) {
    const st = last(r);
    const e = at(r.destinationId);
    if (st) e.local += Math.max(0, st.pax - (st.transfer ?? 0)) / 2;
    e.partner += ((pc.legs.get(r.id)?.[0].pax ?? 0) * k);
  }
  const links = new Map<string, { from: string; to: string; pax: number }>();
  for (const c of pc.connections) {
    const key = `${c.from}>${c.to}`;
    const l = links.get(key) ?? links.set(key, { from: c.from, to: c.to, pax: 0 }).get(key)!;
    l.pax += c.pax * k;
  }
  for (const l of links.values()) at(l.to).through += l.pax;
  // What isn't from the player's own flights comes from partner airlines.
  for (const e of ends.values()) e.partner = Math.max(0, e.partner - e.through);
  const list = [...ends.values()].filter((e) => e.local + e.through + e.partner > 0.5).sort((x, y) => y.local + y.through + y.partner - (x.local + x.through + x.partner));
  return {
    hub,
    ends: list,
    links: [...links.values()].filter((l) => l.pax > 0.05).sort((x, y) => y.pax - x.pax),
    through: [...links.values()].reduce((n, l) => n + l.pax, 0),
    local: list.reduce((n, e) => n + e.local, 0),
    counted,
  };
}
