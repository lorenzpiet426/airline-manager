// The next season's timetable, planned months ahead (2026-12-23): a draft of complete new flights per route, handed in
// for airport slots on the deadline, answered by the coordinators (given, another time offered, refused), put on sale
// four months ahead and flown from the season's first day. Tickets for the new season are sold on the new flights
// (`pairsOnSale`). Changes to flights already on sale, now or in the new season, move or lose their passengers
// (`rebook`), whoever makes them.
import { clonePlain } from './clone';
import { careEur, CLAIM_SHARE, EU261_COUNTRIES, eu261Eur } from '../data/maintenance';
import { CHANGE, OFFER_WITHIN_MIN, SEASON_PLAN } from '../data/seasonPlan';
import { applyCommand, type CommandResult } from './commands';
import { book, nextId, postMessage } from './core';
import { moveTickets } from './dateFlights';
import { priceLevelAt } from './era';
import { bookPnl } from './fleet';
import { money } from './money';
import { addExperience } from './reputation';
import { random } from './rng';
import { extrasOf, freeFlightNumber, pairBlocks, pairDepartureUtc, pairsOfRoute, pairTimes, validateSpecs, type FlightSpec } from './schedule';
import { iataSeasonAt, outOfSeason } from './seasons';
import { ensureSlots, freeSlots, HOURS_OF_WEEK, nextSeasonStart, slotHolding, slotNeeds, type SlotNeeds } from './slots';
import type { Airline, BookingRecord, CabinClass, FlightPair, GameState, Route, SeasonPlan } from './state';
import { MINUTES_PER_DAY, startOfDay, toDate, type SimTime } from './time';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;

/** IATA's name of a season by its first day: S28, W27. */
export const seasonCode = (start: SimTime): string => {
  const d = toDate(start);
  return `${d.getUTCMonth() < 6 ? 'S' : 'W'}${String(d.getUTCFullYear() % 100).padStart(2, '0')}`;
};

export interface SeasonDates {
  start: SimTime;
  kind: 'summer' | 'winter';
  open: SimTime;
  deadline: SimTime;
  answers: SimTime;
  tickets: SimTime;
}
/** Seasons being planned: the next one, and from about 200 days ahead the one after it (in September the winter is on
 * sale while the slots for the summer are due). */
export function seasonsOpen(time: SimTime): SimTime[] {
  const next = nextSeasonStart(time);
  const after = nextSeasonStart(next);
  return after - time <= SEASON_PLAN.open * DAY ? [next, after] : [next];
}
/** The season planners work on: the latest one open. */
export const seasonToPlan = (time: SimTime): SimTime => seasonsOpen(time).at(-1)!;
export const planOf = (airline: Airline | undefined, start: SimTime): SeasonPlan | undefined => airline?.seasonPlans?.find((p) => p.start === start);

/** The planning calendar of a season. */
export function seasonDates(start: SimTime): SeasonDates {
  return { start, kind: iataSeasonAt(start).kind, open: start - SEASON_PLAN.open * DAY, deadline: start - SEASON_PLAN.deadline * DAY, answers: start - SEASON_PLAN.answers * DAY, tickets: start - SEASON_PLAN.tickets * DAY };
}

const bare = (p: FlightPair | FlightSpec) => `${p.aircraftId}|${p.dep}|${p.days}|${p.groundMin}|${p.fares ?? ''}`;
const sameFlights = (a: readonly FlightPair[], b: readonly FlightPair[]) => a.length === b.length && a.every((x) => b.some((y) => y.id === x.id && bare(x) === bare(y)));

/** A route's flights as planned just before a season starts (today's, or an earlier season's plan). */
export const flightsBefore = (state: GameState, route: Route, start: SimTime): FlightPair[] =>
  (state.airlines[route.airlineId]?.seasonPlans ?? []).filter((p) => p.start < start && p.routes[route.id]).at(-1)?.routes[route.id] ?? pairsOfRoute(state, route.id);

/** The game with the timetable as planned just before a season: what its plan starts from. Shares everything else. */
export function beforeSeason(state: GameState, airlineId: string, start: SimTime): GameState {
  const earlier: Record<string, FlightPair[]> = {};
  for (const p of state.airlines[airlineId]?.seasonPlans ?? []) if (p.start < start) Object.assign(earlier, p.routes);
  return withRoutes(state, earlier);
}
function withRoutes(state: GameState, routes: Record<string, FlightPair[]>): GameState {
  const flights: Record<string, FlightPair> = {};
  for (const p of Object.values(state.flights)) if (!routes[p.routeId]) flights[p.id] = p;
  for (const [id, pairs] of Object.entries(routes)) if (state.routes[id]) for (const p of pairs) flights[p.id] = p;
  return { ...state, flights };
}

/** The game as it will be in the season: the plan's flights in place of those before, a month into the season. Shares
 * everything else with the game: read only. */
export function inSeason(state: GameState, airlineId: string, plan: Pick<SeasonPlan, 'start' | 'routes' | 'slots'>): GameState {
  const slots = state.slots && clonePlain(state.slots);
  if (slots) for (const [id, hours] of Object.entries(plan.slots ?? {})) hours.forEach((n, h) => ((slots[id] ??= slotHolding()).held[h]! += n));
  return { ...withRoutes(beforeSeason(state, airlineId, plan.start), plan.routes), time: plan.start + 30 * DAY, ...(slots ? { slots } : {}) };
}

/** Flights of a route that are sold for a day: the new season's from its first day once it is on sale. */
export function pairsOnSale(state: GameState, route: Route, day: SimTime): FlightPair[] {
  return changesOnSale(state, route).filter((c) => c.at <= day).at(-1)?.pairs ?? pairsOfRoute(state, route.id);
}

/** Later timetables of a route whose flights are already sold, by their first day. */
export function changesOnSale(state: GameState, route: Route): { at: SimTime; pairs: FlightPair[] }[] {
  const airline = state.airlines[route.airlineId];
  const out: { at: SimTime; pairs: FlightPair[] }[] = [];
  for (const p of airline?.plannedTimetables ?? []) {
    const pairs = p.routes.find((r) => r.routeId === route.id)?.flights;
    // (Packages approved before flights had numbers in advance are sold from their first day.)
    if (pairs?.every((x) => 'flightNumber' in x && x.id)) out.push({ at: p.at, pairs: pairs as FlightPair[] });
  }
  for (const plan of airline?.seasonPlans ?? []) if (plan.publishedAt !== undefined && plan.routes[route.id]) out.push({ at: plan.start, pairs: plan.routes[route.id]! });
  return out.sort((a, b) => a.at - b.at);
}

/** Complete flights with ids and numbers of their own, so they can be sold before they are in the timetable. */
function numbered(state: GameState, route: Route, flights: readonly FlightSpec[], known: readonly FlightPair[], used: Set<number>): FlightPair[] {
  const byId = new Map(known.map((p) => [p.id, p]));
  return flights.map((s): FlightPair => {
    const was = s.id ? byId.get(s.id) : undefined;
    let flightNumber = was?.flightNumber ?? freeFlightNumber(state, route.airlineId, route.flightNumber + 2);
    while (!was && used.has(flightNumber)) flightNumber = freeFlightNumber(state, route.airlineId, flightNumber + 2);
    used.add(flightNumber);
    const fares = s.fares ?? was?.fares;
    return { id: was?.id ?? nextId(state, 'F'), airlineId: route.airlineId, routeId: route.id, aircraftId: s.aircraftId, flightNumber, dep: s.dep, days: s.days, groundMin: s.groundMin, ...(fares ? { fares } : {}) };
  });
}
const numbersPlanned = (airline: Airline): Set<number> =>
  new Set([...(airline.seasonPlans ?? []).flatMap((p) => Object.values(p.routes).flat()), ...(airline.plannedTimetables ?? []).flatMap((p) => p.routes.flatMap((r) => r.flights))].flatMap((p) => p.flightNumber ?? []));

/** A timetable change announced for a later day: checked now, sold from that day on, flown from it. */
export function planPackage(state: GameState, world: EngineWorld, airlineId: string, p: { at: SimTime; routes: { routeId: string; flights: FlightSpec[] }[]; label: string; historic?: boolean; partial?: boolean }): CommandResult {
  const airline = state.airlines[airlineId]!;
  const used = numbersPlanned(airline);
  const routes = p.routes.map(({ routeId, flights }) => ({ routeId, flights: numbered(state, state.routes[routeId]!, flights, pairsOfRoute(state, routeId), used) }));
  const later = { ...inSeason(state, airlineId, { start: p.at, routes: Object.fromEntries(routes.map((r) => [r.routeId, r.flights])) }), time: p.at };
  if (!p.partial) for (const r of routes) {
    const problem = validateSpecs(later, world, state.routes[r.routeId]!, r.flights);
    if (problem) return { ok: false, error: problem.error };
  }
  (airline.plannedTimetables ??= []).push({ ...p, routes });
  settleChanges(state, world, airline, rebook(state, world, airline, routes.map((r) => r.routeId)));
  return { ok: true };
}

/** A season already on sale whose flights these routes' present ones would collide with: those routes would fly on into
 * the season unchanged, on aircraft the plan uses otherwise. */
export function clashesWithPlan(state: GameState, world: EngineWorld, airline: Airline, routeIds: Iterable<string>): boolean {
  const plans = (airline.seasonPlans ?? []).filter((p) => p.publishedAt !== undefined && p.start > state.time);
  if (!plans.length) return false;
  const ids = [...routeIds].filter((id) => state.routes[id] && !state.routes[id]!.charter);
  return plans.some((plan) => {
    const then = inSeason(state, airline.id, plan);
    return ids.some((id) => !plan.routes[id] && !!validateSpecs(then, world, state.routes[id]!, flightsBefore(state, state.routes[id]!, plan.start)));
  });
}

/** Puts complete new flights of some routes into the plan (flights as today: the route leaves the plan). */
export function planSeason(state: GameState, world: EngineWorld, airlineId: string, routes: { routeId: string; flights: FlightSpec[] }[], historic = false, start = seasonToPlan(state.time), partial = false): CommandResult {
  const airline = state.airlines[airlineId];
  if (!airline) return { ok: false, error: 'airlineUnknown' };
  if (state.options.scheduling !== 'detailed') return { ok: false, error: 'notDetailed' };
  if (!routes.length || routes.some((r) => state.routes[r.routeId]?.airlineId !== airlineId || !r.flights.length)) return { ok: false, error: 'routeUnknown' };
  if (routes.some((r) => state.routes[r.routeId]!.charter)) return { ok: false, error: 'charterRoute' };
  if (!seasonsOpen(state.time).includes(start)) return { ok: false, error: 'dateInvalid' };
  const old = planOf(airline, start);
  const plan: SeasonPlan = old ? { ...old, routes: { ...old.routes } } : { start, routes: {} };
  const used = numbersPlanned(airline);
  for (const { routeId, flights } of routes) {
    const pairs = numbered(state, state.routes[routeId]!, flights, [...pairsOfRoute(state, routeId), ...flightsBefore(state, state.routes[routeId]!, start), ...(plan.routes[routeId] ?? [])], used);
    if (sameFlights(pairs, flightsBefore(state, state.routes[routeId]!, start))) delete plan.routes[routeId];
    else plan.routes[routeId] = pairs;
  }
  // Every route must be flyable with all the others as planned.
  if (partial) {
    trimToFit(state, world, airlineId, plan);
    if (!routes.some((r) => plan.routes[r.routeId])) return { ok: false, error: 'overlap' };
  }
  const later = inSeason(state, airlineId, plan);
  for (const { routeId } of routes) {
    const problem = validateSpecs(later, world, state.routes[routeId]!, plan.routes[routeId] ?? flightsBefore(state, state.routes[routeId]!, start));
    if (problem) return { ok: false, error: problem.error };
  }
  if (historic) plan.historic = true;
  if (!Object.keys(plan.routes).length && plan.publishedAt === undefined) {
    setPlan(airline, start, null);
    return { ok: true };
  }
  // On sale already: the airport must have room now, and booked passengers are moved.
  if (plan.publishedAt !== undefined) {
    const got = allocate(state, world, airline, plan, true);
    if (got.refused.length) return { ok: false, error: 'noSlot', slots: { airportId: got.refused[0]!.airportId, hours: [] } };
    setPlan(airline, start, plan);
    settleChanges(state, world, airline, rebook(state, world, airline, routes.map((r) => r.routeId)));
    return { ok: true };
  }
  setPlan(airline, start, plan);
  // Drafts after the ticket day go on sale at once: flights of the season are being sold already.
  if (state.time >= seasonDates(start).tickets) return publishSeason(state, world, airlineId, start);
  return { ok: true };
}

function setPlan(airline: Airline, start: SimTime, plan: SeasonPlan | null): void {
  const list = (airline.seasonPlans ?? []).filter((p) => p.start !== start);
  if (plan) list.push(plan);
  if (list.length) airline.seasonPlans = list.sort((a, b) => a.start - b.start);
  else delete airline.seasonPlans;
}

interface Allocation {
  /** Flights that got no slot (`offered`: moved to the time offered instead). */
  offered: { pairId: string; airportId: string; from: number; to: number }[];
  refused: { pairId: string; airportId: string }[];
  granted: number;
}

/**
 * The coordinators' answers: reserves slots for the plan's needs beyond what the airline holds, first the free ones,
 * then (requests handed in on time) with some luck from the pool of returned slots. Where an hour stays full, the
 * nearest time with a slot is offered, else the flight stays as it is today. Changes the plan, not the game.
 */
function allocate(state: GameState, world: EngineWorld, airline: Airline, plan: SeasonPlan, late: boolean): Allocation {
  const out: Allocation = { offered: [], refused: [], granted: 0 };
  ensureSlots(state, world);
  const today: SlotNeeds = slotNeeds(inSeason(state, airline.id, { start: plan.start, routes: {} }), world, airline.id);
  const reserved: Record<string, number[]> = {};
  const lucky: Record<string, number[]> = {};
  const luck = (id: string, h: number, n: number) => {
    if (late) return 0;
    const row = (lucky[id] ??= new Array(HOURS_OF_WEEK).fill(-1));
    if (row[h] === -1) {
      const perDay = (state.slots![id]?.held.reduce((a, b) => a + b, 0) ?? 0) / 7;
      row[h] = Array.from({ length: n }).filter(() => random(state) < (perDay < 5 ? 0.35 : 0.1)).length;
    }
    return row[h]!;
  };
  /** Hours without a slot for a set of flights (also notes what has to be reserved). */
  const missing = (reserve: boolean): Map<string, Set<number>> => {
    const list = new Map<string, Set<number>>();
    for (const [id, need] of slotNeeds(inSeason(state, airline.id, { start: plan.start, routes: plan.routes }), world, airline.id)) {
      need.forEach((n, h) => {
        const held = state.slots![id]?.held[h] ?? 0;
        const short = n - Math.max(held, today.get(id)?.[h] ?? 0);
        if (short <= 0) return;
        const free = plan.historic ? short : Math.min(short, freeSlots(state, world, id, h));
        const got = Math.min(short, free + (short > free ? luck(id, h, short - free) : 0) + (plan.slots?.[id]?.[h] ?? 0));
        if (reserve && got > 0) {
          (reserved[id] ??= new Array(HOURS_OF_WEEK).fill(0))[h] = got;
          out.granted += got;
        }
        if (got < short) (list.get(id) ?? list.set(id, new Set()).get(id)!).add(h);
      });
    }
    return list;
  };
  let open = missing(false);
  for (const [routeId, pairs] of Object.entries(plan.routes)) {
    if (!open.size) break;
    const route = state.routes[routeId];
    if (!route || ![route.originId, route.destinationId].some((id) => open.has(id))) continue;
    const now = new Map(flightsBefore(state, route, plan.start).map((p) => [p.id, p]));
    for (let i = 0; i < pairs.length && open.size; i++) {
      const p = plan.routes[routeId]![i]!;
      const old = now.get(p.id);
      if (old && bare(old) === bare(p)) continue;
      const airportId = hitBy(state, world, route, p, open);
      if (!airportId) continue;
      const put = (pair: FlightPair) => (plan.routes[routeId] = plan.routes[routeId]!.map((x, j) => (j === i ? pair : x)));
      let best: FlightPair | null = null;
      for (let m = 15; m <= OFFER_WITHIN_MIN && !best; m += 15) {
        for (const dep of [p.dep + m, p.dep - m]) {
          if (dep < 0 || dep >= DAY) continue;
          put({ ...p, dep });
          if (validateSpecs(inSeason(state, airline.id, plan), world, route, plan.routes[routeId]!)) continue;
          if (hitBy(state, world, route, { ...p, dep }, missing(false))) continue;
          best = { ...p, dep };
          break;
        }
      }
      if (best) {
        put(best);
        out.offered.push({ pairId: p.id, airportId, from: p.dep, to: best.dep });
      } else {
        out.refused.push({ pairId: p.id, airportId });
        if (old) put({ ...old });
        else {
          plan.routes[routeId] = plan.routes[routeId]!.filter((_, j) => j !== i);
          i--;
        }
      }
      open = missing(false);
    }
    // Nothing left of the change, or today's times collide with the rest of the plan: the route stays as it is.
    const left = plan.routes[routeId]!;
    if (!left.length || sameFlights(left, [...now.values()]) || validateSpecs(inSeason(state, airline.id, plan), world, route, left)) {
      delete plan.routes[routeId];
      open = missing(false);
    }
  }
  missing(true);
  if (Object.keys(reserved).length) plan.slots = reserved;
  else delete plan.slots;
  return out;
}

/** The airport where a flight falls into one of these full hours. */
function hitBy(state: GameState, world: EngineWorld, route: Route, p: FlightPair, open: Map<string, Set<number>>): string | null {
  const a = state.aircraft[p.aircraftId];
  if (!a || !open.size) return null;
  const t = pairTimes(world, a.typeId, route, p, state.time);
  for (const [id, min] of [[route.originId, t.outDep], [route.destinationId, t.outArr], [route.destinationId, t.backDep], [route.originId, t.backArr]] as const) {
    const hours = open.get(id);
    if (!hours) continue;
    for (let d = 0; d < 7; d++) if (p.days & (1 << d) && hours.has(Math.floor(((((d * DAY + min) % (7 * DAY)) + 7 * DAY) % (7 * DAY)) / 60))) return id;
  }
  return null;
}

/** Puts the plan on sale: tickets for the new season are sold on its flights from now on. */
export function publishSeason(state: GameState, world: EngineWorld, airlineId: string, start?: SimTime): CommandResult {
  const airline = state.airlines[airlineId];
  const plan = airline?.seasonPlans?.find((p) => (start === undefined ? p.publishedAt === undefined : p.start === start));
  if (!airline || !plan || plan.publishedAt !== undefined) return { ok: false, error: 'noSeasonPlan' };
  dropBroken(state, world, airline, plan);
  const got = allocate(state, world, airline, plan, true);
  plan.answers = [...(plan.answers ?? []), ...answersOf(got)].slice(-40);
  if (!Object.keys(plan.routes).length) {
    setPlan(airline, plan.start, null);
    return { ok: false, error: 'noSeasonPlan' };
  }
  plan.publishedAt = state.time;
  settleChanges(state, world, airline, rebook(state, world, airline, Object.keys(plan.routes)));
  postMessage(state, { airlineId, kind: 'seasonOnSale', level: 'info', params: { season: seasonCode(plan.start), routes: Object.keys(plan.routes).length, start: plan.start } });
  return { ok: true };
}

const answersOf = (a: Allocation): NonNullable<SeasonPlan['answers']> => [...a.offered, ...a.refused];

/** Routes closed meanwhile, aircraft that have left (their flights go to the aircraft flying them now) and flights that
 * no longer fit are taken out of the plan. Returns how many routes were lost. */
function dropBroken(state: GameState, world: EngineWorld, airline: Airline, plan: SeasonPlan): number {
  for (const [routeId, pairs] of Object.entries(plan.routes)) {
    if (!state.routes[routeId]) {
      delete plan.routes[routeId];
      continue;
    }
    plan.routes[routeId] = pairs.map((p) => (state.aircraft[p.aircraftId] ? p : { ...p, aircraftId: state.flights[p.id]?.aircraftId ?? pairsOfRoute(state, routeId)[0]?.aircraftId ?? p.aircraftId }));
  }
  return trimToFit(state, world, airline.id, plan);
}

/**
 * Takes out of a season's plan what no longer fits: first only the days that clash (another route now has the aircraft then),
 * and where even the rest doesn't fit, the route's whole change. Before (2026-12-25), one new route approved first made
 * Austrian's whole summer schedule of 40 routes impossible, and its long-haul aircraft stood half idle all summer.
 * Returns how many routes lost their whole change.
 */
function trimToFit(state: GameState, world: EngineWorld, airlineId: string, plan: SeasonPlan): number {
  let lost = 0;
  for (const routeId of Object.keys(plan.routes)) {
    const route = state.routes[routeId]!;
    const wanted = plan.routes[routeId]!;
    const fits = (pairs: FlightPair[]) => pairs.length > 0 && !validateSpecs(inSeason(state, airlineId, { ...plan, routes: { ...plan.routes, [routeId]: pairs } }), world, route, pairs);
    if (fits(wanted)) continue;
    const before = new Map(flightsBefore(state, route, plan.start).map((p) => [p.id, p]));
    // The flights that stay as they are, then the new days one by one.
    const stays = (p: FlightPair) => {
      const was = before.get(p.id);
      return was && was.aircraftId === p.aircraftId && was.dep === p.dep ? was.days & p.days : 0;
    };
    let kept = wanted.map((p) => ({ ...p, days: stays(p) })).filter((p) => p.days);
    if (fits(kept)) {
      for (const p of wanted) {
        for (let d = 0; d < 7; d++) {
          if (!(p.days & (1 << d)) || stays(p) & (1 << d)) continue;
          const next = kept.some((k) => k.id === p.id) ? kept.map((k) => (k.id === p.id ? { ...k, days: k.days | (1 << d) } : k)) : [...kept, { ...p, days: 1 << d }];
          if (fits(next)) kept = next;
        }
      }
      if (!sameFlights(kept, [...before.values()])) {
        plan.routes[routeId] = kept;
        continue;
      }
    }
    delete plan.routes[routeId];
    lost++;
  }
  return lost;
}

/** A package over many routes on the day it starts, without the days that clash with what was decided meanwhile. */
export function trimPackage(state: GameState, world: EngineWorld, airlineId: string, routes: { routeId: string; flights: FlightPair[] }[]): { routeId: string; flights: FlightPair[] }[] {
  const plan: SeasonPlan = { start: state.time, routes: Object.fromEntries(routes.map((r) => [r.routeId, r.flights])) };
  trimToFit(state, world, airlineId, plan);
  return Object.entries(plan.routes).map(([routeId, flights]) => ({ routeId, flights }));
}

/** 00:00 UTC (after the season's slots changed hands): deadline, answers, sales, first day. */
export function seasonPlanDailyStep(state: GameState, world: EngineWorld): void {
  // Routes whose announced last day has passed.
  for (const r of Object.values(state.routes)) if (r.closesAt !== undefined && r.closesAt <= state.time) applyCommand(state, world, { type: 'CloseRoute', airlineId: r.airlineId, payload: { routeId: r.id } });
  for (const [airline, plan] of Object.values(state.airlines).flatMap((a) => (a.seasonPlans ?? []).map((p) => [a, p] as const))) {
    const code = seasonCode(plan.start);
    const before = plan.start - state.time;
    if (before <= 0) {
      startSeason(state, world, airline, plan);
      continue;
    }
    if (plan.publishedAt !== undefined) continue;
    if (plan.submittedAt === undefined && before <= SEASON_PLAN.deadline * DAY && before > SEASON_PLAN.answers * DAY) {
      plan.submittedAt = state.time;
      postMessage(state, { airlineId: airline.id, kind: 'seasonSubmitted', level: 'info', params: { season: code, routes: Object.keys(plan.routes).length, at: plan.start - SEASON_PLAN.answers * DAY } });
    }
    if (plan.submittedAt !== undefined && plan.answeredAt === undefined && before <= SEASON_PLAN.answers * DAY) {
      dropBroken(state, world, airline, plan);
      const got = allocate(state, world, airline, plan, false);
      plan.answeredAt = state.time;
      plan.answers = answersOf(got).slice(-40);
      postMessage(state, { airlineId: airline.id, kind: 'seasonAnswers', level: got.refused.length ? 'caution' : 'info', params: { season: code, granted: got.granted, offered: got.offered.length, refused: got.refused.length } });
    }
    if (before <= SEASON_PLAN.tickets * DAY) publishSeason(state, world, airline.id, plan.start);
  }
}

/** The season's first day: the plan becomes the timetable. */
function startSeason(state: GameState, world: EngineWorld, airline: Airline, plan: SeasonPlan): void {
  const label = seasonCode(plan.start);
  const asked = Object.keys(plan.routes);
  dropBroken(state, world, airline, plan);
  for (const [id, hours] of Object.entries(plan.slots ?? {})) hours.forEach((n, h) => ((state.slots ??= {})[id] ??= slotHolding()).held[h]! += n);
  const send = (ids: string[]) =>
    applyCommand(state, world, {
      type: 'UpdateTimetable',
      airlineId: airline.id,
      payload: { routes: ids.map((routeId) => ({ routeId, flights: plan.routes[routeId]!.map(({ id, flightNumber, aircraftId, dep, days, groundMin, fares }) => ({ id, flightNumber, aircraftId, dep, days, groundMin, ...(fares ? { fares } : {}) })) })), ...(plan.historic ? { historic: true } : {}) },
    }).ok;
  const ids = Object.keys(plan.routes);
  let done = ids.length && send(ids) ? ids : [];
  // One flight in the way must not stop the whole season: route by route.
  if (!done.length) done = ids.filter((id) => send([id]));
  setPlan(airline, plan.start, null);
  const failed = asked.filter((id) => !done.includes(id) && state.routes[id]);
  if (failed.length) settleChanges(state, world, airline, rebook(state, world, airline, failed));
  if (asked.length) postMessage(state, { airlineId: airline.id, kind: done.length ? 'timetableApplied' : 'timetableFailed', level: failed.length ? 'caution' : 'info', params: { label, routes: done.length } });
}

// ─── Changing flights already on sale ───────────────────────────────────────────

export interface Rebooked {
  /** Flights with passengers whose time moved, or that are gone. */
  moved: number;
  gone: number;
  /** Passengers told about it, and those who took their money back. */
  pax: number;
  refunded: number;
  /** Informing, rebooking and compensation (EUR of today). */
  eur: number;
  mood: number;
}

const total = (rec: BookingRecord) => Object.values(rec.sold).reduce((n, b) => n + Object.values(b ?? {}).reduce((x, y) => x + y, 0), 0);
/** Keeps a share of a flight's tickets. */
function scale(rec: BookingRecord, k: number): void {
  for (const b of Object.values(rec.sold)) for (const id of Object.keys(b ?? {})) b![id]! *= k;
  for (const o of [rec.transfer, rec.business, rec.businessValue, rec.transferValue, rec.value]) for (const c of Object.keys(o ?? {}) as CabinClass[]) o![c]! *= k;
}

/**
 * Brings the tickets sold in line with the flights as they are now planned: tickets of a retimed flight move with it (a
 * few passengers give up), those of a cancelled one go to the route's other flights within a day where there is room,
 * the rest are refunded. Changes only the bookings; the costs are returned (`settleChanges` books them).
 */
export function rebook(state: GameState, world: EngineWorld, airline: Airline, routeIds: readonly string[]): Rebooked {
  const out: Rebooked = { moved: 0, gone: 0, pax: 0, refunded: 0, eur: 0, mood: 0 };
  const all = state.bookings;
  if (!all || !routeIds.length) return out;
  const wanted = new Set(routeIds);
  const byRoute = new Map<string, [string, BookingRecord][]>();
  for (const id in all) {
    const r = all[id]!;
    if (wanted.has(r.routeId) && r.dep > state.time) (byRoute.get(r.routeId) ?? byRoute.set(r.routeId, []).get(r.routeId)!).push([id, r]);
  }
  for (const [routeId, records] of byRoute) {
    const route = state.routes[routeId];
    const gone: BookingRecord[] = [];
    const eu = [airline.hubId, route?.originId ?? ''].some((id) => EU261_COUNTRIES.has(world.airportById.get(id)?.country ?? '')) && toDate(state.time).getUTCFullYear() >= 2005;
    const claim = pax261(eu, route?.distanceKm ?? 1000);
    const flown = route ? departuresOf(state, world, route) : () => [];
    const leaving = (shift: number) => Math.min(CHANGE.leaveMax, CHANGE.leaveBase + (CHANGE.leavePerHour * shift) / 60);
    // First the flights that still fly under their number, so the others find them in place.
    for (const [id, rec] of records) {
      const [pairId, dir] = rec.key.split(':');
      const at = flown(rec.dep, dir!).find((f) => f.pairId === pairId)?.at;
      const shift = at === undefined ? Infinity : Math.abs(at - rec.dep);
      if (shift === 0) continue;
      delete all[id];
      if (at === undefined || shift >= CHANGE.goneMin) {
        gone.push(rec);
        continue;
      }
      const early = rec.dep - at;
      const soon = at - state.time < CHANGE.noticeDays * DAY;
      rec.dep = at;
      all[`${rec.key}:${at}`] = rec;
      if (shift <= CHANGE.freeMin) continue;
      const pax = total(rec);
      if (pax < 0.5) continue;
      scale(rec, 1 - leaving(shift));
      out.moved++;
      out.pax += pax;
      out.refunded += pax * leaving(shift);
      // More than an hour earlier at short notice counts as a cancellation (EU 261).
      out.eur += pax * CHANGE.handlingEur + (soon && early > 60 ? pax * claim : 0);
      out.mood += pax * CHANGE.moodMoved;
    }
    // Cancelled flights: their passengers go to the route's nearest flights with room.
    for (const rec of gone) {
      const pax = total(rec);
      const dir = rec.key.split(':')[1]!;
      const was = rec.dep;
      let left = pax;
      let nearest = Infinity;
      for (const f of flown(was, dir)) {
        if (left < 0.5) break;
        const shift = Math.abs(f.at - was);
        const key = `${f.pairId}:${dir}`;
        const there = all[`${key}:${f.at}`];
        if (nearest === Infinity) {
          nearest = shift;
          scale(rec, 1 - leaving(shift));
        }
        const before = total(rec);
        if (!there) {
          all[`${key}:${f.at}`] = { ...rec, key, dep: f.at };
          left -= before;
          break;
        }
        const rest = moveTickets(rec, [there]);
        left -= before - rest;
        if (rest < 0.5) break;
        scale(rec, rest / before);
      }
      if (pax < 0.5) continue;
      const soon = was - state.time < CHANGE.noticeDays * DAY;
      const close = nearest <= 120;
      out.gone++;
      out.pax += pax;
      out.refunded += left;
      out.eur += pax * CHANGE.handlingEur + (soon && !close ? pax * ((was - state.time < 2 * DAY ? careEur(4) : 0) + claim) : 0);
      out.mood += pax * (close ? CHANGE.moodMoved : CHANGE.moodGone);
    }
  }
  return out;
}
const pax261 = (eu: boolean, km: number) => (eu ? CLAIM_SHARE * eu261Eur(km) : 0);

/** The departures of a route as planned now, within a day and a half of a time in one direction, nearest first. */
function departuresOf(state: GameState, world: EngineWorld, route: Route): (dep: SimTime, dir: string) => { pairId: string; at: SimTime }[] {
  const byDay = new Map<SimTime, { pairId: string; at: SimTime; back: SimTime }[]>();
  const onDay = (date: SimTime) => {
    const known = byDay.get(date);
    if (known) return known;
    const list: { pairId: string; at: SimTime; back: SimTime }[] = [];
    if (!outOfSeason(route, date) && (route.closesAt === undefined || date < route.closesAt)) {
      for (const pair of [...pairsOnSale(state, route, date), ...extrasOf(state, route.id)]) {
        const a = state.aircraft[pair.aircraftId];
        const at = a ? pairDepartureUtc(world, route, pair, date) : null;
        if (a && at !== null) list.push({ pairId: pair.id, at, back: at + pairBlocks(world, a.typeId, route).out + pair.groundMin });
      }
    }
    byDay.set(date, list);
    return list;
  };
  return (dep, dir) => {
    const day = startOfDay(dep);
    return [-3, -2, -1, 0, 1, 2]
      .flatMap((d) => onDay(day + d * DAY))
      .map((f) => ({ pairId: f.pairId, at: dir === '1' ? f.back : f.at }))
      .filter((f) => f.at > state.time && Math.abs(f.at - dep) <= 1.25 * DAY)
      .sort((x, y) => Math.abs(x.at - dep) - Math.abs(y.at - dep));
  };
}

/** Books what a change cost and tells the player. */
export function settleChanges(state: GameState, world: EngineWorld, airline: Airline, r: Rebooked): void {
  void world;
  if (r.pax < 1) return;
  const eur = Math.round(r.eur * priceLevelAt(state.time));
  const cost = eur > 0 ? -book(state, airline.id, 'compensation', money(-eur, 'EUR')).amount : 0;
  if (cost) bookPnl(state, airline.id, 'disruption', cost);
  const rep = state.reputation[airline.id];
  if (rep) addExperience(rep, { Y: { pax: r.pax, product: 0, age: 0, value: 0, crowd: 0, disruption: r.mood } });
  postMessage(state, { airlineId: airline.id, kind: 'scheduleChanged', level: r.gone ? 'caution' : 'info', params: { flights: r.moved + r.gone, pax: Math.round(r.pax), refunded: Math.round(r.refunded), amount: Math.round(cost), currency: airline.currency } });
}

/**
 * What a change of routes' flights would mean for passengers already booked; nothing is changed. `when`: the first day
 * of a season on sale, an announced day, or at once.
 */
export function changeCost(state: GameState, world: EngineWorld, airlineId: string, routes: { routeId: string; flights: FlightSpec[] }[], when: { season?: SimTime; at?: SimTime } = {}): Rebooked {
  const airline = state.airlines[airlineId]!;
  const wanted = new Set(routes.map((r) => r.routeId));
  const bookings = clonePlain(Object.fromEntries(Object.entries(state.bookings ?? {}).filter(([, r]) => wanted.has(r.routeId))));
  const plan = when.season === undefined ? undefined : planOf(airline, when.season);
  if (plan && plan.publishedAt === undefined) return { moved: 0, gone: 0, pax: 0, refunded: 0, eur: 0, mood: 0 };
  let n = 0;
  const pairs = Object.fromEntries(
    routes.map(({ routeId, flights }) => {
      const route = state.routes[routeId]!;
      return [routeId, flights.map((f): FlightPair => ({ ...f, id: f.id ?? `try${n++}`, airlineId, routeId, flightNumber: route.flightNumber }))];
    }),
  );
  const changed: Airline = plan
    ? { ...airline, seasonPlans: airline.seasonPlans!.map((p) => (p === plan ? { ...p, routes: { ...p.routes, ...pairs } } : p)) }
    : when.at !== undefined
      ? { ...airline, plannedTimetables: [...(airline.plannedTimetables ?? []), { at: when.at, label: '', routes: Object.entries(pairs).map(([routeId, flights]) => ({ routeId, flights })) }] }
      : airline;
  const next: GameState = { ...(plan || when.at !== undefined ? state : withRoutes(state, pairs)), bookings, airlines: { ...state.airlines, [airlineId]: changed } };
  return rebook(next, world, changed, [...wanted]);
}

/** The same for closing a route, at once or from an announced day. */
export function closingCost(state: GameState, world: EngineWorld, route: Route, at: SimTime): Rebooked {
  const bookings = clonePlain(Object.fromEntries(Object.entries(state.bookings ?? {}).filter(([, r]) => r.routeId === route.id)));
  const next: GameState = { ...state, bookings, routes: { ...state.routes, [route.id]: { ...route, closesAt: at } } };
  return rebook(next, world, state.airlines[route.airlineId]!, [route.id]);
}
