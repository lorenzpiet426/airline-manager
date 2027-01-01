// The crisis plan (2026-12-25). Every Monday the heads compare the travellers on the airline's routes with normal times,
// the fuel price with last year's and the results with those of a year ago. They warn early; when it gets serious they
// bring one joint plan in three sizes (careful, firm, drastic): the weakest flights rest and their aircraft are parked,
// good flights of those aircraft move to others, no hiring and no growth, crews on short-time work, lower overheads,
// deliveries put off, and fresh money from the owners. Crews and aircraft are kept, so when travellers return the heads
// propose bringing the aircraft back, best ones first.
import { getAircraftType, isFreighter } from '../data/aircraft';
import { ratingFamily } from '../data/crews';
import { CREW_SAVING, CRISIS as C, CRISIS_LEVELS, MEASURES, SHORT_TIME_COUNTRIES, type CrisisCause, type CrisisLevel } from '../data/crisis';
import { CHANGE } from '../data/seasonPlan';
import { stationOf } from './bases';
import { boardEvent } from './board';
import { minTurn } from './businessModel';
import { acmiContractOf } from './charter';
import { applyCommand, type CommandResult } from './commands';
import { book, postMessage, schedule } from './core';
import { crewCostPerBlockHourUsd, crewNeeds, crewPayPerDayUsd } from './crews';
import { roundTripHours, totalCosts } from './economics';
import { bookPnl } from './fleet';
import { moveCheck } from './maintenance';
import { weeksFlown } from './weekReview';
import { gauss, headsOf, lightCopy, noiseOf, proposeChoice, propose, routeOutlook, type ChoiceIdea } from './managers';
import { money } from './money';
import { fitsTimetable, specsOf, tryPackage, type Package } from './networkPlanning';
import { planFor } from './operations';
import { aircraftHours, pairsOfAircraft, pairsOfRoute, setRoutePairs, type FlightSpec } from './schedule';
import { planPackage } from './seasonPlan';
import { outOfSeason } from './seasons';
import { issue } from './shares';
import { pnlCosts, type Aircraft, type Airline, type CrisisParked, type CrisisState, type GameState, type Manager, type PackagePart, type PnlLines, type Route } from './state';
import type { Department } from '../data/managers';
import { MINUTES_PER_DAY, startOfDay, weekdayOf, yearOf, type SimTime } from './time';
import { dayCount } from './timetable';
import { monthlyCash } from './treasury';
import { parkUsdMonth } from './winter';
import { conditionsOf, fuelRatio } from './worldEvents';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
const WEEK = 7 * DAY;
const usdPerBook = (state: GameState, airline: Airline) => (state.fx.USD ?? 1) / (state.fx[airline.currency] ?? 1);

export type CrisisError = 'noCrisisPlan' | 'levelInvalid' | 'aircraftUnknown';

// ─── What the heads see ─────────────────────────────────────────────────────────

/** Travellers on the airline's routes against normal times (1 = normal), weighted by the passengers it carries there. */
export function demandIndex(state: GameState, world: EngineWorld, airline: Airline): number {
  const { demand } = conditionsOf(state, world);
  const week = state.finance[airline.id]?.history.at(-1);
  let sum = 0;
  let weight = 0;
  for (const r of Object.values(state.routes)) {
    if (r.airlineId !== airline.id || r.charter || r.freight) continue;
    const a = world.airportById.get(r.originId);
    const b = world.airportById.get(r.destinationId);
    const w = week?.routes[r.id]?.pax ?? 0;
    if (!a || !b || w <= 0) continue;
    sum += w * (0.25 * demand(a, b, 'business') + 0.75 * demand(a, b, 'leisure'));
    weight += w;
  }
  return weight > 0 ? sum / weight : 1;
}

/** Margin of a run of weeks ending `back` weeks ago (null: too few). */
function margin(state: GameState, airline: Airline, weeks: number, back = 0): number | null {
  const h = state.finance[airline.id]?.history ?? [];
  const list = h.slice(Math.max(0, h.length - back - weeks), h.length - back);
  if (list.length < weeks) return null;
  const revenue = list.reduce((n, w) => n + w.lines.revenue, 0);
  return revenue > 0 ? list.reduce((n, w) => n + w.lines.revenue - pnlCosts(w.lines), 0) / revenue : null;
}

/** Weeks the cash lasts at the average loss of the last weeks (Infinity while it earns money). */
function runwayWeeks(state: GameState, airline: Airline, weeks: number): number {
  const list = (state.finance[airline.id]?.history ?? []).slice(-weeks);
  const loss = -list.reduce((n, w) => n + w.lines.revenue - pnlCosts(w.lines), 0) / Math.max(1, list.length);
  return loss > 0 ? airline.cash.amount / loss : Infinity;
}

/** What is behind serious trouble now; null when a plan isn't needed. */
export function planDue(state: GameState, world: EngineWorld, airline: Airline, index: number): CrisisCause | null {
  if (index <= C.severeIndex) return 'market';
  const now = margin(state, airline, 8);
  if (now === null) return null;
  const ago = margin(state, airline, 8, 52);
  const worse = now < C.lossMargin || (ago !== null && ago - now >= C.worseBy);
  if (index <= C.planIndex && worse) return 'market';
  // Dear fuel is a crisis only while the losses go on (not when fares have caught up or it was one week's crew training)
  // and could use up the cash within some years (2026-12-28: a start-up with money for five years was told to stop
  // growing, in a week it earned € 265,000).
  if (now < C.lossMargin && fuelRatio(state, world) >= C.fuelRatio && (margin(state, airline, C.fuelWeeks) ?? 0) < C.lossMargin && runwayWeeks(state, airline, 8) < C.fuelRunwayWeeks) return 'fuel';
  const half = margin(state, airline, 26);
  const { costs, result } = monthlyCash(state, airline);
  if (half !== null && half < C.cashMargin && result < 0 && costs > 0 && airline.cash.amount < Math.max(1.5 * costs, -result * C.cashMonths)) return 'cash';
  return null;
}

/** The trouble has passed: travellers are back, fuel is no dearer than usual, or the airline earns money again. */
function over(state: GameState, world: EngineWorld, airline: Airline, c: CrisisState): boolean {
  if ((c.index.at(-1)?.[1] ?? 1) < C.overIndex) return false;
  if (c.cause === 'fuel') return fuelRatio(state, world) < 1.1 || (margin(state, airline, 8) ?? -1) > 0;
  return c.cause === 'market' || (margin(state, airline, 8) ?? -1) > 0;
}

// ─── The effects of a plan in force ─────────────────────────────────────────────

/** Overheads kept low by the plan. */
export const crisisOverhead = (airline: Airline): number => (airline.crisis?.plan ? 1 - MEASURES[airline.crisis.plan.level].overhead : 1);
/** No growth, no new routes, no hiring beyond what the timetable needs. */
export const crisisFreeze = (airline: Airline): boolean => !!airline.crisis?.plan;

const crewRate = (level: CrisisLevel, country: string): number => (level === 'careful' ? CREW_SAVING.leave : SHORT_TIME_COUNTRIES.has(country) ? CREW_SAVING.shortTime : CREW_SAVING.furlough);

/** Per station the share of the crews' pay saved by unpaid leave or short-time work (cached per day). */
const savingCache = new WeakMap<GameState, Map<string, { key: string; map: Map<string, number> }>>();
export function crisisCrewSaving(state: GameState, world: EngineWorld, airline: Airline): Map<string, number> {
  const plan = airline.crisis?.plan;
  const map = new Map<string, number>();
  if (!plan || (plan.since ?? plan.start) > state.time || !airline.crew) return map;
  const key = `${Math.floor(state.time / DAY)}|${plan.level}`;
  const cache = savingCache.get(state) ?? savingCache.set(state, new Map()).get(state)!;
  const hit = cache.get(airline.id);
  if (hit?.key === key) return hit.map;
  const needs = crewNeeds(state, airline.id, world);
  for (const [station, s] of Object.entries(airline.crew.stations)) {
    let have = s.cabin;
    for (const p of Object.values(s.pilots)) have += p.captains + p.firstOfficers;
    const n = needs.get(station);
    let need = n?.cabin ?? 0;
    for (const p of n?.pilots.values() ?? []) need += p.captains + p.firstOfficers;
    const country = world.airportById.get(station)?.country ?? '';
    // Those who fly take the agreed pay cut.
    if (have > 0) map.set(station, 1 - (1 - crewRate(plan.level, country) * Math.max(0, 1 - need / have)) * (1 - MEASURES[plan.level].pay));
  }
  cache.set(airline.id, { key, map });
  return map;
}

// ─── Finding the flights and aircraft that rest ─────────────────────────────────

interface Shed {
  parked: CrisisParked;
  pkg: Package;
  /** USD a week: the routes' results, and the crews' hours no longer flown at full pay. */
  gain: number;
  crewUsd: number;
  parkUsd: number;
  cut: number;
  closed: string[];
}

/** What each round trip brings a week before crews (USD), its connecting passengers' share of the fare included. */
function pairValues(state: GameState, world: EngineWorld, route: Route): Map<string, number> {
  const out = new Map<string, number>();
  const o = routeOutlook(state, world, route);
  const flights = planFor(state, world, route, state.time, true)?.flights ?? [];
  if (!o || flights.length !== o.week.byFlight.length) return out;
  o.week.byFlight.forEach((f, i) => {
    const id = flights[i]!.key?.split(':')[0];
    if (id) out.set(id, (out.get(id) ?? 0) + f.revenue - totalCosts(f.costs));
  });
  return out;
}

const SHIFTS = [0, 15, 30, -15, 45, 60, -30, 90];
const days = (specs: readonly { days: number }[]) => specs.reduce((n, s) => n + dayCount(s.days), 0);

/** One aircraft's flights taken off the timetable: weak ones rest, good ones move to others of its family with time, and
 * a route only it flies rests as a whole when it loses money. Null when a good route would be left without flights. */
function shed(state: GameState, world: EngineWorld, airline: Airline, a: Aircraft, values: Map<string, number>, normal: Map<string, number>, crewHourUsd: number, keepShare: number, isDeep: boolean): Omit<Shed, 'gain' | 'crewUsd' | 'parkUsd'> & { closedUsd: number; hours: number } | null {
  const type = getAircraftType(a.typeId);
  const station = stationOf(airline, a);
  const receivers = Object.values(state.aircraft)
    .filter((x) => x.airlineId === airline.id && x.id !== a.id && x.status === 'active' && !x.winter && !x.spare && ratingFamily(x.typeId) === ratingFamily(a.typeId) && stationOf(airline, x) === station && x.seats >= a.seats * 0.75 && !acmiContractOf(state, x.id))
    .sort((x, y) => aircraftHours(state, x.id) - aircraftHours(state, y.id))
    .slice(0, 6);
  const mine = pairsOfAircraft(state, a.id);
  const placed: Package = new Map([...new Set(mine.map((p) => p.routeId))].map((id) => [id, specsOf(state, id).filter((s) => s.aircraftId !== a.id)]));
  const parked: CrisisParked = { aircraftId: a.id, flights: [], suspended: [] };
  // A flight is worth keeping when it brings more than the crew pay saved without it.
  // (A seasonal route resting now costs and earns nothing.)
  const rests = (routeId: string) => outOfSeason(state.routes[routeId]!, state.time);
  const tripHours = (routeId: string) => (rests(routeId) ? 0 : roundTripHours(type, state.routes[routeId]!.distanceKm));
  const perDay = (p: { id: string; days: number; routeId: string }) => (values.get(p.id) ?? 0) / Math.max(1, dayCount(p.days)) - crewHourUsd * tripHours(p.routeId);
  let cut = 0;
  let hours = 0;
  let closedUsd = 0;
  const lonely = new Map<string, FlightSpec[]>();
  const place = (routeId: string, s: FlightSpec): boolean => {
    const route = state.routes[routeId]!;
    for (const x of receivers) {
      const t = getAircraftType(x.typeId);
      if (route.distanceKm > t.rangeKm * 0.9) continue;
      const groundMin = Math.max(s.groundMin, minTurn(state, airline.id, t.category));
      for (const shift of SHIFTS) {
        const dep = s.dep + shift;
        if (dep < 0 || dep >= 24 * 60) continue;
        const next = [...placed.get(routeId)!, { ...s, aircraftId: x.id, dep, groundMin }];
        if (!fitsTimetable(state, world, new Map([...placed].map(([id, specs]) => [id, id === routeId ? next : specs])))) continue;
        placed.set(routeId, next);
        return true;
      }
    }
    return false;
  };
  for (const p of [...mine].sort((x, y) => perDay(y) - perDay(x))) {
    const s: FlightSpec = { id: p.id, aircraftId: a.id, dep: p.dep, days: p.days, groundMin: p.groundMin };
    const n = dayCount(p.days);
    const others = days(placed.get(p.routeId)!);
    const keeps = others >= Math.max(1, Math.ceil(keepShare * (normal.get(p.routeId) ?? n)));
    const good = perDay(p) > 0;
    // (Deep in a crisis every flight is half empty: its passengers take the route's other flights.)
    if ((good && !isDeep) || !keeps) {
      if (place(p.routeId, s)) continue;
      // Not as a whole: on single days where somebody has time; the other days rest if enough flights are left.
      if (n > 1) {
        const saved = placed.get(p.routeId)!;
        const { id, ...rest } = s;
        let left0 = 0;
        for (let day = 0; day < 7; day++) {
          const bit = 1 << day;
          if (!(p.days & bit)) continue;
          const first = !placed.get(p.routeId)!.some((x) => x.id === id);
          if (!place(p.routeId, { ...rest, ...(first && id ? { id } : {}), days: bit })) left0 |= bit;
        }
        const left = days(placed.get(p.routeId)!);
        if (left > others && left >= Math.max(1, Math.ceil(keepShare * (normal.get(p.routeId) ?? n)))) {
          const k = dayCount(left0);
          if (k) parked.flights.push({ routeId: p.routeId, dep: p.dep, days: left0, groundMin: p.groundMin });
          cut += k;
          hours += k * tripHours(p.routeId);
          continue;
        }
        placed.set(p.routeId, saved);
      }
      if (!keeps) {
        // Nobody else can fly it: a route losing money rests as a whole, a good one keeps its aircraft.
        if (good || others > 0) return null;
        lonely.set(p.routeId, [...(lonely.get(p.routeId) ?? []), s]);
        continue;
      }
    }
    parked.flights.push({ routeId: p.routeId, dep: p.dep, days: p.days, groundMin: p.groundMin });
    cut += n;
    hours += n * tripHours(p.routeId);
  }
  for (const [routeId, flights] of lonely) {
    const route = state.routes[routeId]!;
    const stays = placed.get(routeId)!.length > 0;
    for (const f of flights) {
      cut += dayCount(f.days);
      hours += dayCount(f.days) * tripHours(routeId);
    }
    if (stays) {
      parked.flights.push(...flights.map((f) => ({ routeId, dep: f.dep, days: f.days, groundMin: f.groundMin })));
      continue;
    }
    for (const f of flights) closedUsd -= values.get(f.id!) ?? 0;
    placed.delete(routeId);
    parked.suspended.push({ originId: route.originId, destinationId: route.destinationId, fareFactor: route.fareFactor, ...(route.classFares ? { classFares: { ...route.classFares } } : {}), flights: flights.map((f) => ({ dep: f.dep, days: f.days, groundMin: f.groundMin })), openedAt: route.openedAt, ...(route.season ? { season: { ...route.season } } : {}) });
  }
  return { parked, pkg: placed, cut, hours, closedUsd, closed: [...lonely.keys()].filter((id) => !placed.has(id)) };
}

export interface CrisisProposal {
  level: CrisisLevel;
  routes: { routeId: string; flights: FlightSpec[] }[];
  parked: CrisisParked[];
  close: string[];
  defer: string[];
  /** Fresh money from the owners (book currency). */
  help: number;
  cut: number;
}

interface Found {
  proposal: CrisisProposal;
  gain: number;
  crewUsd: number;
  parkUsd: number;
}

/** The smaller timetables for the three plans, one aircraft after the other; each plan contains the smaller one. */
export function findCuts(state: GameState, world: EngineWorld, airline: Airline, levels: readonly CrisisLevel[]): Map<CrisisLevel, Found> {
  const out = new Map<CrisisLevel, Found>();
  const empty = (level: CrisisLevel): CrisisProposal => ({ level, routes: [], parked: [], close: [], defer: [], help: 0, cut: 0 });
  const copy = lightCopy(state);
  const who = copy.airlines[airline.id]!;
  const own = (a: Aircraft) => a.airlineId === airline.id && a.status === 'active' && !isFreighter(getAircraftType(a.typeId));
  const fleet = Object.values(copy.aircraft).filter(own);
  const already = airline.crisis?.plan?.parked.length ?? 0;
  const index = airline.crisis?.index.at(-1)?.[1] ?? 1;
  const isDeep = index < C.deepIndex;
  const keepShare = C.keepShare * Math.min(1, index / C.deepIndex);
  const share = (level: CrisisLevel) => (isDeep ? Math.max(MEASURES[level].park, MEASURES[level].deep * (1 - index)) : MEASURES[level].park);
  const target = (level: CrisisLevel) => Math.min(C.maxParked, Math.max(0, Math.round(share(level) * fleet.length) - already), Math.max(0, fleet.filter((a) => !a.winter).length - 1));
  const normal = new Map(Object.values(copy.routes).filter((r) => r.airlineId === airline.id).map((r) => [r.id, days(pairsOfRoute(copy, r.id))]));
  const cost = conditionsOf(copy, world).levels.costs;
  const values = new Map<string, Map<string, number>>();
  const valueOf = (routeId: string) => values.get(routeId) ?? values.set(routeId, pairValues(copy, world, copy.routes[routeId]!)).get(routeId)!;
  /** Crew pay saved for each block hour not flown (USD). */
  const hoursOf = (a: Aircraft, routeId: string) => (outOfSeason(copy.routes[routeId]!, state.time) ? 0 : roundTripHours(getAircraftType(a.typeId), copy.routes[routeId]!.distanceKm));
  const crewHourOf = (a: Aircraft): number => {
    const station = stationOf(who, a);
    return crewCostPerBlockHourUsd(world, who, getAircraftType(a.typeId), a.seats, a.cabin, station, undefined, false) * cost * crewRate('firm', world.airportById.get(station)?.country ?? '');
  };
  const list: Shed[] = [];
  const changed = new Set<string>();
  const failed = new Set<string>();
  const most = state.options.scheduling === 'detailed' ? Math.max(...levels.map(target)) : 0;
  const snapshot = () => {
    for (const level of levels) {
      if (out.has(level) || (list.length < target(level) && list.length < most)) continue;
      const routes = [...changed].filter((id) => copy.routes[id]).map((routeId) => ({ routeId, flights: specsOf(copy, routeId) }));
      out.set(level, {
        proposal: { ...empty(level), routes, parked: list.map((x) => x.parked), close: list.flatMap((x) => x.closed), cut: list.reduce((n, x) => n + x.cut, 0) },
        gain: list.reduce((n, x) => n + x.gain, 0),
        crewUsd: list.reduce((n, x) => n + x.crewUsd, 0),
        parkUsd: list.reduce((n, x) => n + x.parkUsd, 0),
      });
    }
  };
  while (list.length < most) {
    snapshot();
    const candidates = fleet
      .filter((a) => !a.winter && !a.spare && !failed.has(a.id) && !acmiContractOf(copy, a.id) && !(a.maint?.inCheck && a.maint.inCheck.until > state.time))
      .map((a) => ({ a, pairs: pairsOfAircraft(copy, a.id) }))
      .filter((x) => x.pairs.length && x.pairs.every((p) => { const r = copy.routes[p.routeId]; return r && !r.charter && !r.freight && r.closesAt === undefined; }))
      .map((x) => ({ a: x.a, value: x.pairs.reduce((n, p) => n + (valueOf(p.routeId).get(p.id) ?? 0) - crewHourOf(x.a) * dayCount(p.days) * hoursOf(x.a, p.routeId), 0) / x.a.seats }))
      .sort((x, y) => x.value - y.value)
      .slice(0, isDeep ? 1 : C.tries);
    if (!candidates.length || failed.size >= C.maxFailed) break;
    let best: Shed | null = null;
    for (const { a } of candidates) {
      const all = new Map(pairsOfAircraft(copy, a.id).flatMap((p) => [...valueOf(p.routeId)]));
      const crewHour = crewHourOf(a);
      const s = shed(copy, world, who, a, all, normal, crewHour, keepShare, isDeep);
      const gain = s && (s.pkg.size ? tryPackage(copy, world, who, s.pkg, undefined, { ignoreCrew: true }) : 0);
      const crewUsd = s ? s.hours * crewHour : 0;
      const parkUsd = (parkUsdMonth(a) * cost * 12) / 52;
      if (!s || gain === null || gain + s.closedUsd + crewUsd - parkUsd <= 0) {
        failed.add(a.id);
        continue;
      }
      const x: Shed = { parked: s.parked, pkg: s.pkg, closed: s.closed, cut: s.cut, gain: gain + s.closedUsd, crewUsd, parkUsd };
      if (!best || x.gain + x.crewUsd - x.parkUsd > best.gain + best.crewUsd - best.parkUsd) best = x;
    }
    if (!best) continue;
    // Taken into the copy: the next aircraft is looked at with these flights gone.
    for (const id of best.closed) {
      for (const p of pairsOfRoute(copy, id)) delete copy.flights[p.id];
      delete copy.routes[id];
      changed.delete(id);
    }
    for (const [routeId, specs] of best.pkg) {
      setRoutePairs(copy, copy.routes[routeId]!, specs);
      changed.add(routeId);
      values.delete(routeId);
    }
    copy.aircraft[best.parked.aircraftId]!.winter = { kind: 'park', from: state.time, until: state.time + 365 * DAY };
    list.push(best);
  }
  // No more aircraft pays: the bigger plans park as many.
  for (const level of levels) {
    if (out.has(level)) continue;
    const routes = [...changed].filter((id) => copy.routes[id]).map((routeId) => ({ routeId, flights: specsOf(copy, routeId) }));
    const n = Math.min(list.length, target(level));
    if (n < list.length) {
      out.set(level, { proposal: empty(level), gain: 0, crewUsd: 0, parkUsd: 0 });
      continue;
    }
    out.set(level, {
      proposal: { ...empty(level), routes, parked: list.map((x) => x.parked), close: list.flatMap((x) => x.closed), cut: list.reduce((k, x) => k + x.cut, 0) },
      gain: list.reduce((k, x) => k + x.gain, 0),
      crewUsd: list.reduce((k, x) => k + x.crewUsd, 0),
      parkUsd: list.reduce((k, x) => k + x.parkUsd, 0),
    });
  }
  return out;
}

// ─── Deliveries put off, and the owners' money ──────────────────────────────────

/** Aircraft on their way whose delivery can wait a year: factory orders, and leases from the owning group. Not one that
 * replaces an aircraft whose lease ends before. */
export function deferrable(state: GameState, airline: Airline): Aircraft[] {
  const group = airline.equity?.holders.find((h) => h.kind === 'group')?.name;
  return Object.values(state.aircraft).filter((a) => {
    if (a.airlineId !== airline.id || a.status !== 'delivering' || a.deliveryAt < state.time + C.deferFrom * DAY || a.deliveryAt > state.time + C.deferUntil * DAY) return false;
    if (!a.order && !(group && a.lease?.lessor === group && !a.plan?.replaces)) return false;
    const old = a.plan?.replaces ? state.aircraft[a.plan.replaces] : undefined;
    return !old?.lease || old.lease.endAt > a.deliveryAt + C.deferDays * DAY;
  });
}

const deferFeeUsd = (a: Aircraft): number => (a.order ? a.order.payments.reduce((n, p) => n + p.usd, 0) * C.deferFee : 0);

function defer(state: GameState, airline: Airline, ids: string[]): void {
  const list = deferrable(state, airline).filter((a) => ids.includes(a.id));
  if (!list.length) return;
  const by = C.deferDays * DAY;
  let fee = 0;
  for (const a of list) {
    fee += deferFeeUsd(a);
    a.deliveryAt += by;
    a.builtYear = yearOf(a.deliveryAt);
    for (const p of a.order?.payments ?? []) if (p.paid === undefined) p.due = p.kind === 'balance' ? a.deliveryAt : p.due + by;
    if (a.lease) Object.assign(a.lease, { startAt: a.lease.startAt + by, endAt: a.lease.endAt + by });
    state.queue = state.queue.filter((e) => !(e.kind === 'delivery' && e.aircraftId === a.id));
    schedule(state, { at: a.deliveryAt, kind: 'delivery', aircraftId: a.id });
  }
  if (fee > 0) bookPnl(state, airline.id, 'disposals', -book(state, airline.id, 'orderPayment', money(-Math.round(fee), 'USD')).amount);
  postMessage(state, { airlineId: airline.id, kind: 'ordersDeferred', level: 'info', params: { count: list.length, first: Math.min(...list.map((a) => a.deliveryAt)) } });
}

/** What the owners would put in now (book currency, 0 = nothing): cash up to three months of costs, asked once a year. */
export function ownerHelp(state: GameState, airline: Airline): number {
  const b = airline.board;
  const e = airline.equity;
  if (!b || !e || airline.parentId || state.options.sandbox || b.confidence < C.helpConfidence) return 0;
  if (b.events.some((x) => (x.kind === 'ownerHelp' || x.kind === 'capitalInjection') && state.time - x.at < C.helpDays * DAY)) return 0;
  const { costs } = monthlyCash(state, airline);
  let amount = C.helpMonths * costs - airline.cash.amount;
  // Investors and the stock market get new shares for it: at most half as many again.
  if (b.owner === 'investors' || b.owner === 'public') amount = Math.min(amount, e.shares * 0.5 * e.price * (1 - C.helpDiscount));
  const step = 10 ** Math.max(3, Math.floor(Math.log10(Math.max(1, amount))) - 1);
  amount = Math.floor(amount / step) * step;
  return amount > 0.25 * costs ? amount : 0;
}

function takeHelp(state: GameState, airline: Airline, wanted: number): void {
  const amount = Math.min(wanted, ownerHelp(state, airline));
  if (amount <= 0) return;
  const e = airline.equity!;
  const owner = airline.board!.owner;
  if (owner === 'investors' || owner === 'public') {
    const n = Math.round(amount / (e.price * (1 - C.helpDiscount)));
    issue(e, owner, owner, n);
    // The old shares are worth that much less for the discount given.
    e.price *= 1 - (C.helpDiscount * n) / e.shares;
  }
  book(state, airline.id, 'shares', money(amount, airline.currency));
  e.paidIn += amount;
  boardEvent(state, airline, 'ownerHelp', C.helpPoints);
  postMessage(state, { airlineId: airline.id, kind: 'ownerHelp', level: 'info', params: { amount, currency: airline.currency, owner: e.holders.find((h) => h.kind === owner)?.name ?? '', ownerKind: owner } });
}

// ─── The CEO's decisions ────────────────────────────────────────────────────────

/** The chosen plan starts: tickets are changed now, the smaller timetable and the parking begin after the notice. */
export function startCrisisPlan(state: GameState, world: EngineWorld, airlineId: string, p: CrisisProposal): CommandResult {
  const airline = state.airlines[airlineId];
  if (!airline) return { ok: false, error: 'airlineUnknown' };
  if (!CRISIS_LEVELS.includes(p.level)) return { ok: false, error: 'levelInvalid' };
  if (p.parked.some((x) => state.aircraft[x.aircraftId]?.airlineId !== airlineId || state.aircraft[x.aircraftId]!.winter)) return { ok: false, error: 'aircraftUnknown' };
  const start = startOfDay(state.time) + CHANGE.announceDays * DAY;
  const routes = p.routes.filter((r) => state.routes[r.routeId]);
  const before = Object.values(state.routes).filter((r) => r.airlineId === airlineId && !r.charter && !r.freight).reduce((n, r) => n + r.frequency, 0);
  // A timetable decided for the coming season would bring the flights straight back.
  const touched = new Set([...routes.map((r) => r.routeId), ...p.close]);
  for (const plan of airline.seasonPlans ?? []) plan.routes = Object.fromEntries(Object.entries(plan.routes).filter(([id]) => !touched.has(id)));
  if (airline.plannedTimetables) airline.plannedTimetables = airline.plannedTimetables.map((x) => ({ ...x, routes: x.routes.filter((r) => !touched.has(r.routeId)) })).filter((x) => x.routes.length);
  if (routes.length) {
    const r = planPackage(state, world, airlineId, { at: start, routes, label: airline.iata, partial: true });
    if (!r.ok) return r;
  }
  for (const id of p.close) if (state.routes[id]) applyCommand(state, world, { type: 'CloseRoute', airlineId, payload: { routeId: id, at: start } });
  const measures = MEASURES[p.level];
  const old = airline.crisis?.plan;
  const mood = measures.mood - (old ? MEASURES[old.level].mood : 0);
  if (mood > 0) for (const g of Object.values(airline.labour ?? {})) g.mood = Math.max(-1, g.mood - mood);
  const c = (airline.crisis ??= { cause: 'cash', since: state.time, index: [], low: 1 });
  c.plan = {
    level: p.level,
    at: state.time,
    start,
    ...(old ? { since: old.since ?? old.start } : {}),
    index: c.index.at(-1)?.[1] ?? 1,
    parking: p.parked.map((x) => x.aircraftId),
    parked: [...(old?.parked ?? []), ...structuredClone(p.parked)],
    before: old?.before ?? before,
    cut: (old?.cut ?? 0) + p.cut,
  };
  c.lookedAt = state.time;
  if (measures.defer) defer(state, airline, p.defer);
  if (measures.help && p.help > 0) takeHelp(state, airline, p.help);
  postMessage(state, { airlineId, kind: 'crisisStarted', level: 'info', params: { level: p.level, parked: p.parked.length, cut: p.cut, date: start } });
  return { ok: true };
}

/** A parked aircraft flies again: its old flights where they still fit, and the routes that rested with it. Returns the
 * round trips a week that are back. */
function bringBack(state: GameState, world: EngineWorld, airline: Airline, x: CrisisParked): number {
  const a = state.aircraft[x.aircraftId];
  if (!a || a.airlineId !== airline.id) return 0;
  delete a.winter;
  let back = 0;
  const byRoute = new Map<string, FlightSpec[]>();
  for (const f of x.flights) if (state.routes[f.routeId]) byRoute.set(f.routeId, [...(byRoute.get(f.routeId) ?? []), { aircraftId: a.id, dep: f.dep, days: f.days, groundMin: f.groundMin }]);
  for (const [routeId, flights] of byRoute) {
    const put = (list: FlightSpec[]) => applyCommand(state, world, { type: 'UpdateTimetable', airlineId: airline.id, payload: { routes: [{ routeId, flights: [...specsOf(state, routeId), ...list] }] } }).ok;
    if (put(flights)) back += days(flights);
    else for (const f of flights) if (flights.length > 1 && put([f])) back += dayCount(f.days);
  }
  for (const s of x.suspended) {
    const flights = s.flights.map((f) => ({ ...f, aircraftId: a.id }));
    const r = applyCommand(state, world, { type: 'OpenRoute', airlineId: airline.id, payload: { originId: s.originId, destinationId: s.destinationId, aircraftId: a.id, frequency: days(flights), fareFactor: s.fareFactor, ...(s.classFares ? { classFares: s.classFares } : {}), ...(s.season ? { season: s.season } : {}), flights } });
    if (!r.ok) continue;
    back += days(flights);
    // Not a new route: travellers know it.
    const route = Object.values(state.routes).find((y) => y.airlineId === airline.id && y.originId === s.originId && y.destinationId === s.destinationId && !y.charter && !y.freight);
    if (route) route.openedAt = s.openedAt;
  }
  return back;
}

/** Aircraft come back into service; with the last of them (or `end`) the whole plan ends. */
export function returnFromCrisis(state: GameState, world: EngineWorld, airlineId: string, ids: string[], end: boolean): CommandResult {
  const airline = state.airlines[airlineId];
  const plan = airline?.crisis?.plan;
  if (!airline || !plan) return { ok: false, error: 'noCrisisPlan' };
  // Ended before it began: the smaller timetable is called off.
  const notYet = plan.start > state.time;
  if (notYet && end) {
    airline.plannedTimetables = airline.plannedTimetables?.filter((x) => !(x.at === plan.start && x.label === airline.iata));
    for (const r of Object.values(state.routes)) if (r.airlineId === airlineId && r.closesAt === plan.start) delete r.closesAt;
  }
  const list = plan.parked.filter((x) => end || ids.includes(x.aircraftId));
  let flights = 0;
  for (const x of list) if (!(notYet && plan.parking?.includes(x.aircraftId))) flights += bringBack(state, world, airline, x);
  plan.parked = plan.parked.filter((x) => !list.includes(x));
  plan.cut = Math.max(0, plan.cut - flights);
  airline.crisis!.lookedAt = state.time;
  if (list.length) postMessage(state, { airlineId, kind: 'crisisReturned', level: 'info', params: { count: list.length, flights } });
  if (end || !plan.parked.length) {
    delete airline.crisis!.plan;
    postMessage(state, { airlineId, kind: 'crisisOver', level: 'info', params: {} });
  }
  return { ok: true };
}

// ─── Daily: watching, and parking on the day ────────────────────────────────────

export function crisisDailyStep(state: GameState, world: EngineWorld): void {
  for (const airline of Object.values(state.airlines)) {
    if (airline.controller !== 'human' || airline.bankruptAt) continue;
    const plan = airline.crisis?.plan;
    if (plan?.parking && plan.start <= state.time) {
      let n = 0;
      for (const id of plan.parking) {
        const a = state.aircraft[id];
        // One that still has flights (its package failed on the day) keeps flying.
        if (!a || a.airlineId !== airline.id || pairsOfAircraft(state, id).length) {
          plan.parked = plan.parked.filter((x) => x.aircraftId !== id);
          continue;
        }
        a.winter = { kind: 'park', crisis: true, from: state.time, until: state.time + 3 * 365 * DAY };
        const check = a.maint?.plan;
        if (check && check.start < state.time + 300 * DAY && check.start > state.time + 2 * DAY) moveCheck(state, world, airline.id, id, state.time + 2 * DAY);
        n++;
      }
      delete plan.parking;
      if (n) postMessage(state, { airlineId: airline.id, kind: 'crisisParked', level: 'info', params: { count: n } });
    }
    if (plan) plan.parked = plan.parked.filter((x) => state.aircraft[x.aircraftId]?.airlineId === airline.id);
    if (weekdayOf(state.time) !== 0) continue;
    const index = Math.round(demandIndex(state, world, airline) * 1000) / 1000;
    const due = planDue(state, world, airline, index);
    if (!airline.crisis) {
      if (!due && index > C.warnIndex) continue;
      // A new airline's losses are its start, not a crisis: no alarm in its first weeks of flying unless travellers
      // really stay away or the cash runs out (2026-12-28).
      if (weeksFlown(state, airline.id) < C.newAirlineWeeks && due !== 'cash' && index > C.severeIndex) continue;
      airline.crisis = { cause: due ?? 'market', since: state.time, index: [], low: index };
      postMessage(state, { airlineId: airline.id, kind: 'crisisWarning', level: 'warning', params: { cause: due ?? 'market', drop: Math.round((1 - index) * 100), heads: Object.values(headsOf(state, airline)).some(Boolean) ? 1 : 0 } });
    }
    const c = airline.crisis;
    c.index = [...c.index, [state.time, index] as [SimTime, number]].slice(-60);
    c.low = Math.min(c.low, index);
    if (due) c.cause = due;
    if (!c.plan && !due && over(state, world, airline, c)) delete airline.crisis;
  }
}

// ─── The heads' proposals ───────────────────────────────────────────────────────

const lineAverage = (state: GameState, airline: Airline, line: keyof PnlLines): number => {
  const h = state.finance[airline.id]?.history.slice(-4) ?? [];
  return h.length ? h.reduce((n, w) => n + (w.lines[line] ?? 0), 0) / h.length : 0;
};

type Heads = Partial<Record<Department, Manager>>;

/** Mondays: a plan when one is due, a harder one when the first isn't enough, aircraft back when they would earn money. */
export function crisisReview(state: GameState, world: EngineWorld, airline: Airline, h: Heads): void {
  const c = airline.crisis;
  const dept = (['finance', 'network', 'fleet', 'revenue'] as const).find((d) => h[d]);
  if (!c || !dept || airline.mgmt!.proposals.some((p) => p.target === 'crisis' && !p.held)) return;
  const m = h[dept]!;
  const last = c.index.at(-1)?.[1] ?? 1;
  const due = planDue(state, world, airline, last);
  if (!c.plan) {
    if (due && state.time - (c.lookedAt ?? -Infinity) >= C.settleWeeks * WEEK) {
      c.lookedAt = state.time;
      proposePlans(state, world, airline, h, dept, m, [...CRISIS_LEVELS]);
    }
    return;
  }
  // Travellers have fallen much further since the plan (a pandemic on top of a recession): no waiting.
  if (last <= c.plan.index - C.fellBy && !c.plan.parking && state.time - (c.lookedAt ?? -Infinity) >= 2 * WEEK) {
    c.lookedAt = state.time;
    c.plan.index = last;
    const more = CRISIS_LEVELS.slice(CRISIS_LEVELS.indexOf(c.plan.level) + 1);
    proposePlans(state, world, airline, h, dept, m, more.length ? more : ['drastic']);
    return;
  }
  if (c.plan.parking || state.time - c.plan.start < C.settleWeeks * WEEK || state.time - (c.lookedAt ?? -Infinity) < C.reviewWeeks * WEEK) return;
  c.lookedAt = state.time;
  const before = c.index.at(-5)?.[1] ?? last;
  if (last >= before - 0.005 && wayBack(state, world, airline, h, dept, m)) return;
  // Nothing parked and money earned for two months although travellers are still few: the plan only holds the airline
  // back (2027-01-01; a Manchester start-up stood still for a year at a 14 % margin).
  if (!c.plan.parked.length && !due && last >= before - 0.005 && (margin(state, airline, 8) ?? 0) > C.calmMargin) {
    const target: Department = h.network ? 'network' : dept;
    propose(state, world, airline, target, {
      kind: 'crisisEnd',
      target: 'crisis',
      params: { count: 0, flights: 0, left: 0, level: Math.round(last * 100), list: '' },
      command: { type: 'ReturnFromCrisis', airlineId: airline.id, payload: { aircraft: [], end: true } },
      forecastUsd: null,
      actualUsd: null,
    });
    return;
  }
  const harder = CRISIS_LEVELS.slice(CRISIS_LEVELS.indexOf(c.plan.level) + 1);
  if (due && harder.length && (margin(state, airline, 8) ?? 0) < C.lossMargin && last <= before + 0.01) proposePlans(state, world, airline, h, dept, m, harder);
}

function proposePlans(state: GameState, world: EngineWorld, airline: Airline, h: Heads, dept: Department, m: Manager, levels: CrisisLevel[]): void {
  const usd = usdPerBook(state, airline);
  const cuts = findCuts(state, world, airline, levels);
  const late = deferrable(state, airline);
  const help = ownerHelp(state, airline);
  const c = airline.crisis!;
  // Dear fuel, but every flight still earns more than leaving it out would save: nothing to plan (2026-12-28).
  if (c.cause === 'fuel' && !c.plan && !late.length && [...cuts.values()].every((x) => !x.proposal.cut && !x.proposal.parked.length)) return;
  const last = c.index.at(-1)?.[1] ?? 1;
  const old = c.plan ? MEASURES[c.plan.level].overhead : 0;
  const flights = Object.values(state.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight).reduce((n, r) => n + r.frequency, 0);
  const country = world.airportById.get(airline.hubId)?.country ?? '';
  const code = (id: string) => world.airportById.get(id)?.iata ?? id;
  const { costs } = conditionsOf(state, world).levels;
  const ideas = levels.map((level): ChoiceIdea => {
    const f = cuts.get(level)!;
    const x = MEASURES[level];
    const p: CrisisProposal = { ...f.proposal, defer: x.defer ? late.map((a) => a.id) : [], help: x.help ? help : 0 };
    const crewUsd = (f.crewUsd * crewRate(level, country)) / crewRate('firm', country);
    const overheadUsd = lineAverage(state, airline, 'overhead') * usd * (x.overhead - old);
    // Crews not needed even today work less too, and the rest take the agreed pay cut.
    const sim = lightCopy(state);
    sim.airlines[airline.id]!.crisis!.plan = { level, at: 0, start: 0, index: 1, parked: [], before: 0, cut: 0 };
    const payUsd = airline.crew ? (crewPayPerDayUsd(state, world, airline) - crewPayPerDayUsd(sim, world, sim.airlines[airline.id]!)) * 7 * costs : 0;
    const truth = f.gain + crewUsd - f.parkUsd + overheadUsd + payUsd;
    const est = truth * (1 + gauss(`crisis|${airline.id}|${level}|${state.time}`) * noiseOf(m) * 0.4);
    const spread = Math.max(0.1, noiseOf(m)) * Math.abs(truth);
    const part = (d: Department, key: string, params: PackagePart['params']): PackagePart => ({ dept: d, ...(h[d] ? { name: h[d]!.name } : {}), key, params });
    const resting = p.parked.flatMap((y) => y.suspended.map((s) => `${code(s.originId)}–${code(s.destinationId)}`));
    return {
      kind: 'crisisPlan',
      target: 'crisis',
      params: { level, cause: c.cause, drop: Math.round((1 - last) * 100), more: c.plan ? 1 : 0 },
      command: { type: 'StartCrisisPlan', airlineId: airline.id, payload: p },
      forecastUsd: Math.round(est),
      actualUsd: Math.round(truth),
      memo: {
        low: Math.round(est - spread),
        high: Math.round(est + spread),
        cashNowUsd: Math.round(x.defer ? late.reduce((n, a) => n + deferFeeUsd(a), 0) : 0),
        startAt: startOfDay(state.time) + CHANGE.announceDays * DAY,
        facts: {
          flightsUsd: Math.round(f.gain),
          crewSavedUsd: Math.round(crewUsd + payUsd),
          overheadSavedUsd: Math.round(overheadUsd),
          ...(p.help ? { ownersUsd: Math.round(p.help * usd) } : {}),
        },
      },
      parts: [
        p.cut
          ? part('network', 'crisisCut', { count: p.cut, share: Math.round((p.cut / Math.max(1, flights)) * 100) })
          : part('network', 'crisisNoCut', {}),
        ...(resting.length ? [part('network', 'crisisRest', { count: resting.length, routes: resting.slice(0, 6).join(', ') + (resting.length > 6 ? ' …' : '') })] : []),
        ...(p.parked.length ? [part('fleet', 'crisisPark', { count: p.parked.length, list: p.parked.map((y) => state.aircraft[y.aircraftId]!.registration).slice(0, 8).join(', ') + (p.parked.length > 8 ? ' …' : '') })] : []),
        ...(p.defer.length ? [part('fleet', 'crisisDefer', { count: p.defer.length })] : []),
        part('hr', level === 'careful' ? 'crisisLeave' : SHORT_TIME_COUNTRIES.has(country) ? 'crisisShortTime' : 'crisisFurlough', {}),
        ...(x.pay ? [part('hr', 'crisisPay', { pct: Math.round(x.pay * 100) })] : []),
        part('finance', 'crisisOverhead', { pct: Math.round(x.overhead * 100) }),
        ...(p.help ? [part('finance', `crisisHelp_${airline.board!.owner}`, { cost: Math.round(p.help * usd) })] : []),
      ],
    };
  });
  // The heads' pick first: by how far travellers have fallen, a step harder when the cash is short.
  const month = monthlyCash(state, airline).costs;
  const want = Math.min(2, (last > C.planIndex ? 0 : last > 0.82 ? 1 : 2) + (month > 0 && airline.cash.amount < 2 * month ? 1 : 0));
  const pick = levels.reduce((b, l, i) => (Math.abs(CRISIS_LEVELS.indexOf(l) - want) < Math.abs(CRISIS_LEVELS.indexOf(levels[b]!) - want) ? i : b), 0);
  proposeChoice(state, world, airline, dept, m, [ideas[pick]!, ...ideas.filter((_, i) => i !== pick)], true, true);
}

/** Which parked aircraft would earn money again now? Returns whether something was proposed. */
function wayBack(state: GameState, world: EngineWorld, airline: Airline, h: Heads, dept: Department, m: Manager): boolean {
  const c = airline.crisis!;
  const plan = c.plan!;
  const cost = conditionsOf(state, world).levels.costs;
  const back: { x: CrisisParked; usd: number; n: number }[] = [];
  const copy = lightCopy(state);
  const who = copy.airlines[airline.id]!;
  for (const x of plan.parked) {
    const a = copy.aircraft[x.aircraftId];
    if (!a) continue;
    const away = a.winter;
    delete a.winter;
    const type = getAircraftType(a.typeId);
    const station = stationOf(who, a);
    const pkg: Package = new Map();
    let trips = 0;
    let hours = 0;
    for (const f of x.flights) {
      const r = copy.routes[f.routeId];
      if (!r) continue;
      pkg.set(r.id, [...(pkg.get(r.id) ?? specsOf(copy, r.id)), { aircraftId: a.id, dep: f.dep, days: f.days, groundMin: f.groundMin }]);
      trips += dayCount(f.days);
      if (!outOfSeason(r, state.time)) hours += dayCount(f.days) * roundTripHours(type, r.distanceKm);
    }
    let gain = pkg.size ? tryPackage(copy, world, who, pkg, undefined, { ignoreCrew: true }) : 0;
    if (gain !== null) {
      for (const [routeId, specs] of pkg) setRoutePairs(copy, copy.routes[routeId]!, specs);
      for (const s of x.suspended) {
        const flights = s.flights.map((f) => ({ ...f, aircraftId: a.id }));
        const r = applyCommand(copy, world, { type: 'OpenRoute', airlineId: airline.id, payload: { originId: s.originId, destinationId: s.destinationId, aircraftId: a.id, frequency: days(flights), fareFactor: s.fareFactor, ...(s.classFares ? { classFares: s.classFares } : {}), ...(s.season ? { season: s.season } : {}), flights } });
        const route = r.ok ? Object.values(copy.routes).find((y) => y.airlineId === airline.id && y.originId === s.originId && y.destinationId === s.destinationId && !y.charter && !y.freight) : undefined;
        if (!route) continue;
        gain += routeOutlook(copy, world, route, 1, 1)?.result ?? 0;
        trips += days(flights);
        if (!outOfSeason(route, state.time)) hours += days(flights) * roundTripHours(type, route.distanceKm);
      }
      gain -= hours * crewCostPerBlockHourUsd(world, who, type, a.seats, a.cabin, station, undefined, false) * cost * crewRate(plan.level, world.airportById.get(station)?.country ?? '');
      gain += (parkUsdMonth(a) * cost * 12) / 52;
    }
    if (gain !== null && gain > 0 && trips > 0) {
      back.push({ x, usd: gain, n: trips });
      continue;
    }
    if (away) a.winter = away;
    if (gain !== null) for (const p of pairsOfAircraft(copy, a.id)) delete copy.flights[p.id];
  }
  back.sort((p, q) => q.usd - p.usd);
  const done = over(state, world, airline, c);
  if (!back.length && !done) return false;
  const last = c.index.at(-1)?.[1] ?? 1;
  const idea = (list: typeof back, key: 'all' | 'half' | 'rest'): ChoiceIdea => {
    const truth = list.reduce((n, x) => n + x.usd, 0);
    const est = truth * (1 + gauss(`crisisBack|${airline.id}|${key}|${state.time}`) * noiseOf(m) * 0.4);
    const spread = Math.max(0.1, noiseOf(m)) * Math.abs(truth);
    const end = key === 'rest' || (done && key === 'all');
    return {
      kind: end ? 'crisisEnd' : 'crisisReturn',
      target: 'crisis',
      params: { count: end ? plan.parked.length : list.length, flights: list.reduce((n, x) => n + x.n, 0), left: plan.parked.length - list.length, level: Math.round(last * 100), list: list.map((x) => state.aircraft[x.x.aircraftId]!.registration).slice(0, 8).join(', ') },
      command: { type: 'ReturnFromCrisis', airlineId: airline.id, payload: { aircraft: list.map((x) => x.x.aircraftId), end } },
      forecastUsd: list.length ? Math.round(est) : null,
      actualUsd: list.length ? Math.round(truth) : null,
      memo: { low: Math.round(est - spread), high: Math.round(est + spread), cashNowUsd: 0, startAt: state.time, facts: { flightsBack: list.reduce((n, x) => n + x.n, 0), stillParked: end ? 0 : plan.parked.length - list.length } },
    };
  };
  const target: Department = h.network ? 'network' : dept;
  const by = h[target] ?? m;
  if (!back.length) {
    const { memo: _memo, ...only } = idea([], 'rest');
    void _memo;
    propose(state, world, airline, target, only);
    return true;
  }
  proposeChoice(state, world, airline, target, by, [idea(back, 'all'), ...(back.length >= 2 ? [idea(back.slice(0, Math.ceil(back.length / 2)), 'half')] : [])], true, true);
  return true;
}
