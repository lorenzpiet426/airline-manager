// Rival airlines renew their fleets (2026-12-22). Each airline starts with its real fleet and its real order book. Once a
// quarter new aircraft arrive, old ones leave (used ones fill gaps), and once a year the airline looks nine years ahead and
// orders what it will need: the type that fits best, new programmes included as soon as they are launched.
//
// What a rival's fleet changes: its costs on every route it reviews (newer types and younger aircraft burn less, but cost
// more rent), what passengers think of it, which routes its aircraft can reach, how groundings hit it, its place in the
// rankings, and the waiting time for new types. How many flights it has on its real routes stays with the network model
// (measured, growing with world traffic), so growth isn't counted twice.
import { AIRCRAFT_TYPES, aircraftTypeById, isFreighter, type AircraftType } from '../data/aircraft';
import { ratingFamily } from '../data/crews';
import { backlogYears } from '../data/factory';
import { programmeOfType } from '../data/programmes';
import {
  BIG_CUSTOMER_WAIT,
  BOOK_YEARS,
  CHINESE_MARKET,
  CHOICE,
  DELIVERIES_YEAR,
  DELIVERY_SHARE,
  GROWTH,
  MIN_FLEET,
  MIN_LEAVE_AGE,
  NEWS_FLEET,
  NEWS_PER_DAY,
  ORDER_MAX,
  OVERDUE_YEARS,
  PLAN_YEARS,
  POOR_GDP_USD,
  QUEUE_MAX_YEARS,
  QUEUE_PER_YEAR,
  RETIRE_AGE,
  RETIRE_EXTRA,
  RETIRE_EXTRA_POOR,
  RUSSIAN_MARKET,
  USED_PATIENCE,
  YOUTH_MAX,
  YOUTH_POINTS,
} from '../data/rivalFleets';
import { stationsOf } from './bases';
import { postMessage } from './core';
import { unit } from './hash';
import { earliestDelivery, orderBlockIn, programmeView, typeInService } from './programmes';
import type { FleetLine, RealAirline } from './realAirlines';
import type { AiState, GameState, RivalFleet, RivalOrder } from './state';
import { MINUTES_PER_DAY, yearOf, type SimTime } from './time';
import { conditionsOf, REAL_DATA_END } from './worldEvents';
import type { EngineWorld } from './world';

const YEAR = 365.25 * MINUTES_PER_DAY;
const QUARTER_DAYS = 91;
/** The fleet tables' year. */
const DATA_YEAR = 2026;

/** Aircraft of one type and build year. */
export type Cohort = [type: string, built: number, count: number];

const typeOf = (id: string): AircraftType | null => aircraftTypeById.get(id) ?? null;
const passenger = (id: string): boolean => {
  const t = typeOf(id);
  return !!t && !isFreighter(t);
};

// ─── The fleet at the start ─────────────────────────────────────────────────────

const baseCache = new WeakMap<RealAirline, Cohort[]>();
/** The data's fleet with build years: from the official registers where they know the airline's aircraft, else spread
 * evenly over the years the type was built (at most 24 years back). */
function baseCohorts(airline: RealAirline): Cohort[] {
  let out = baseCache.get(airline);
  if (out) return out;
  out = [];
  for (const line of airline.fleet) {
    const type = typeOf(line.type);
    if (!type || line.inService <= 0) continue;
    const known = airline.registered.filter((r) => r[1] === line.type && r[2] !== null).map((r) => r[2]!).sort((a, b) => a - b);
    const last = Math.min(DATA_YEAR, type.built[1] ?? DATA_YEAR);
    const first = Math.min(last, Math.max(type.built[0], DATA_YEAR - 24));
    const by = new Map<number, number>();
    for (let i = 0; i < line.inService; i++) {
      const p = (i + 0.5) / line.inService;
      const built = known.length >= line.inService / 2 ? known[Math.min(known.length - 1, Math.floor(p * known.length))]! : Math.round(first + p * (last - first));
      // In steps of three years: enough for the ages, and the saves stay small.
      const step = last - Math.round((last - built) / 3) * 3;
      by.set(step, (by.get(step) ?? 0) + 1);
    }
    for (const [built, n] of by) out.push([line.type, built, n]);
  }
  baseCache.set(airline, out);
  return out;
}

const size = (c: readonly Cohort[]) => c.reduce((n, x) => n + x[2], 0);
const averageAge = (c: readonly Cohort[], year: number) => {
  const p = c.filter((x) => passenger(x[0]));
  return p.length ? p.reduce((n, x) => n + x[2] * Math.max(0, year - x[1]), 0) / Math.max(1, size(p)) : 0;
};

/** Airlines whose fleets develop: real airlines with a known fleet of some size. */
const develops = (airline: RealAirline): boolean =>
  !airline.startup && !airline.modelled && airline.fleet.reduce((n, f) => n + (passenger(f.type) ? f.inService : 0), 0) >= MIN_FLEET;

// ─── Looking at a rival's fleet ─────────────────────────────────────────────────

const views = new WeakMap<RivalFleet, RealAirline>();
/** The airline with the fleet it has in this game now (its data fleet until its first review). */
export function withFleet(ai: AiState | undefined, airline: RealAirline): RealAirline {
  const f = ai?.fleets?.[airline.id];
  if (!f) return airline;
  let v = views.get(f);
  if (!v || v.hubs !== airline.hubs) {
    const seats = new Map(airline.fleet.map((l) => [l.type, l.seats]));
    const lines = new Map<string, FleetLine>();
    const line = (type: string) => lines.get(type) ?? lines.set(type, { type, inService: 0, orders: 0, seats: seats.get(type) ?? null }).get(type)!;
    for (const [type, , n] of f.fleet) line(type).inService += n;
    for (const o of f.book) line(o.type).orders += o.count - o.done;
    views.set(f, (v = { ...airline, fleet: [...lines.values()] }));
  }
  return v;
}

/** Aircraft in service now. */
export const fleetNow = (ai: AiState | undefined, airline: RealAirline): number => withFleet(ai, airline).fleet.reduce((n, f) => n + f.inService, 0);

/** Age for the AI's cost sums: 10 years at the start (as calibrated), then following the fleet's real average age. */
export function costAge(ai: AiState | undefined, airlineId: string, year: number): number {
  const f = ai?.fleets?.[airlineId];
  return f ? Math.min(25, Math.max(1, 10 + averageAge(f.fleet, year) - f.age0)) : 10;
}

/** Passengers' view of the fleet's age against the start (points of reputation). */
export const youthPoints = (ai: AiState | undefined, airlineId: string): number => ai?.fleets?.[airlineId]?.youth ?? 0;

/** Fleet per type for the screens: aircraft, average age, orders with the first year they come. */
export interface FleetRow {
  type: string;
  count: number;
  age: number | null;
  orders: number;
  /** Orders placed during the game (the rest are the real order book). */
  own: number;
  from: number | null;
  seats: number | null;
}
export function fleetRows(state: GameState, airline: RealAirline): FleetRow[] | null {
  const f = state.ai?.fleets?.[airline.id];
  if (!f) return null;
  const year = yearOf(state.time);
  const view = withFleet(state.ai, airline);
  return view.fleet
    .map((l) => {
      const c = f.fleet.filter((x) => x[0] === l.type);
      const book = f.book.filter((o) => o.type === l.type);
      const type = typeOf(l.type);
      const starts = book.map((o) => yearOf(Math.max(o.from, type ? earliestDelivery(state, type) : o.from, state.time)));
      return {
        type: l.type,
        count: l.inService,
        age: c.length ? c.reduce((n, x) => n + x[2] * Math.max(0, year - x[1]), 0) / size(c) : null,
        orders: l.orders,
        own: book.filter((o) => o.own).reduce((n, o) => n + o.count - o.done, 0),
        from: starts.length ? Math.min(...starts) : null,
        seats: l.seats,
      };
    })
    .sort((a, b) => b.count - a.count || b.orders - a.orders);
}

/** Extra years of waiting for a new type because rivals ordered it too. */
export function rivalQueueYears(state: Pick<GameState, 'ai'>, type: AircraftType): number {
  if (!programmeOfType.has(type.id)) return 0;
  let n = 0;
  for (const f of Object.values(state.ai?.fleets ?? {})) for (const o of f.book) if (o.own && o.type === type.id) n += o.count - o.done;
  return Math.min(QUEUE_MAX_YEARS, n / QUEUE_PER_YEAR[type.category]);
}

// ─── A quarter in an airline's fleet ────────────────────────────────────────────

interface Step {
  seed: number;
  time: SimTime;
  world: EngineWorld;
  /** Demand at home against normal (recessions, pandemics); 1 while catching up. */
  mood: number;
  health: number;
}
interface News {
  kind: 'rivalOrder' | 'rivalNewType' | 'rivalLastOf';
  type: string;
  count: number;
  year?: number;
}

function retireAge(world: EngineWorld, airline: RealAirline, type: AircraftType): number {
  const gdp = airline.country ? world.countries[airline.country]?.gdpPerCapitaUsd : null;
  return RETIRE_AGE[airline.model] + (RETIRE_EXTRA[type.category] ?? 0) + (gdp && gdp < POOR_GDP_USD ? RETIRE_EXTRA_POOR : 0);
}

const deliveriesAYear = (airline: RealAirline, fleet: number) =>
  Math.min(DELIVERIES_YEAR.max, Math.max(DELIVERIES_YEAR.min, fleet * DELIVERY_SHARE[airline.model]));

/** The airline's record at the start: the data's fleet and its real orders of types still built. */
function start(airline: RealAirline, quarter: number): RivalFleet {
  const fleet = baseCohorts(airline).map((c) => [...c] as Cohort);
  const n = size(fleet);
  const orders = airline.fleet.filter((f) => f.orders > 0 && typeOf(f.type)?.built[1] === null);
  const total = orders.reduce((s, f) => s + f.orders, 0);
  const years = Math.max(BOOK_YEARS.real, total / deliveriesAYear(airline, n));
  return {
    quarter,
    age0: Math.round(averageAge(fleet, DATA_YEAR) * 10) / 10,
    target: n,
    fleet,
    book: orders.map((f) => ({ type: f.type, count: f.orders, done: 0, from: REAL_DATA_END, years: Math.round(Math.min(years, Math.max(2, f.orders / 2)) * 10) / 10 })),
  };
}

/** The fleet and order book of October 2026 (for an airline the player takes over before its first review). */
export const firstRecord = (airline: RealAirline): RivalFleet => start(airline, 0);

/** May an airline of this country order the type now? */
function mayOrder(at: { seed: number; time: SimTime }, type: AircraftType, country: string | null): boolean {
  const block = orderBlockIn(at, type);
  if (country && RUSSIAN_MARKET.has(country)) return block === 'sanctions';
  if (block === 'chinaOnly') return !!country && CHINESE_MARKET.has(country);
  return block === null;
}

const fuelPerSeat = (t: AircraftType) => t.fuelKgPerHour / t.seats.typical / t.cruiseKmh;
/** Regional jets and narrow-bodies compete with each other; wide-bodies and turboprops only among themselves. */
const sizeClass = (t: AircraftType) => (t.category === 'regional' ? 'narrowbody' : t.category);
const replaces = (t: AircraftType, old: AircraftType) =>
  !isFreighter(t) && sizeClass(t) === sizeClass(old) && t.seats.typical >= old.seats.typical * 0.8 && t.seats.typical <= old.seats.typical * 1.45 && t.rangeKm >= old.rangeKm * 0.75;

/** The best type to order in place of `old`: fuel per seat, families and makers the airline knows, its own taste. */
function chooseNew(s: Step, airline: RealAirline, f: RivalFleet, old: AircraftType): AircraftType | null {
  const known = new Set([...f.fleet.map((c) => c[0]), ...f.book.map((o) => o.type)].map((id) => typeOf(id)).filter((t): t is AircraftType => !!t).map((t) => ratingFamily(t.id)));
  let best: { type: AircraftType; score: number } | null = null;
  for (const type of AIRCRAFT_TYPES) {
    if (!replaces(type, old) || !mayOrder(s, type, airline.country)) continue;
    const score =
      fuelPerSeat(type) / fuelPerSeat(old) -
      (known.has(ratingFamily(type.id)) ? CHOICE.family : 0) -
      (type.manufacturer === old.manufacturer ? CHOICE.maker : 0) +
      CHOICE.taste * (2 * unit(`${s.seed}|${airline.id}|taste|${type.id}`) - 1);
    if (!best || score < best.score) best = { type, score };
  }
  return best?.type ?? null;
}

/** A used aircraft (about ten years old) that can stand in for `old`: the same type if still young enough on the market. */
function chooseUsed(s: Step, old: AircraftType): Cohort | null {
  const year = yearOf(s.time);
  // Nobody buys used four-engine aircraft any more.
  const ok = (t: AircraftType) => t.etopsMin < 420 && t.built[0] <= year - 9 && (t.built[1] ?? 9999) >= year - 14 && typeInService(s.seed, t, s.time);
  const list = ok(old) ? [old] : AIRCRAFT_TYPES.filter((t) => replaces(t, old) && ok(t)).sort((a, b) => Number(b.manufacturer === old.manufacturer) - Number(a.manufacturer === old.manufacturer) || b.fleetWeight - a.fleetWeight);
  const t = list[0];
  return t ? [t.id, Math.min(year - 10, t.built[1] ?? year - 10), 1] : null;
}

function add(fleet: Cohort[], type: string, built: number, n: number): void {
  const c = fleet.find((x) => x[0] === type && x[1] === built);
  if (c) c[2] += n;
  else fleet.push([type, built, n]);
}

/** One quarter; returns the new record (records are never changed in place: views are cached by record). */
function quarterStep(s: Step, airline: RealAirline, old: RivalFleet, news: News[]): RivalFleet {
  const year = yearOf(s.time);
  const f: RivalFleet = { ...old, quarter: old.quarter + 1, fleet: old.fleet.map((c) => [...c] as Cohort), book: old.book.map((o) => ({ ...o })) };
  const before = size(f.fleet);
  const had = new Set(f.fleet.map((c) => c[0]));
  const crisis = s.mood < 0.85;

  // a) New aircraft from the factory. In a crisis airlines put deliveries off.
  let arrived = 0;
  for (const o of f.book) {
    const type = typeOf(o.type)!;
    if (crisis) {
      o.from += 60 * MINUTES_PER_DAY;
      continue;
    }
    if (s.time < o.from || !typeInService(s.seed, type, s.time)) continue;
    // The first ones of a late programme: the schedule starts with its entry into service.
    const programme = programmeView(s.seed, o.type, s.time);
    if (!o.done && programme) o.from = Math.max(o.from, programme.timeline.eis);
    const due = Math.min(o.count, Math.floor((o.count * (s.time - o.from)) / (o.years * YEAR)));
    const n = due - o.done;
    if (n <= 0) continue;
    o.done = due;
    arrived += n;
    add(f.fleet, o.type, year, n);
    if (!had.has(o.type)) news.push({ kind: 'rivalNewType', type: o.type, count: n });
  }
  // Orders of a programme the maker gave up are gone; the next look ahead replaces them.
  f.book = f.book.filter((o) => o.done < o.count && programmeView(s.seed, o.type, s.time)?.stage !== 'cancelled');

  // b) The size the airline wants: its usual growth, or as fast as its order book allows.
  const g = GROWTH[airline.model];
  const usual = crisis || s.health < -0.05 ? 0 : g.normal;
  const steady = f.target * (1 + usual / 4);
  // Only the real order books are big enough to outgrow that; own orders are made to measure.
  f.target = old.book.some((o) => !o.own) ? Math.max(steady, Math.min(before + arrived, before * (1 + g.max / 4))) : steady;

  // c) Old aircraft leave: those past their age as far as new ones came, overdue ones anyway, and more if the airline
  //    would grow faster than it can.
  const passengerOldest = f.fleet.filter((c) => passenger(c[0])).sort((a, b) => a[1] - b[1]);
  const gone = new Map<string, number>();
  let room = before + arrived - Math.round(f.target);
  let overdue = 0;
  for (const c of passengerOldest) {
    const type = typeOf(c[0])!;
    const age = year - c[1];
    const limit = retireAge(s.world, airline, type);
    if (age >= limit + OVERDUE_YEARS) {
      // A few a year, each replaced below.
      const n = Math.min(c[2], Math.max(1, Math.round(c[2] / 6)));
      if (room <= 0 && overdue + n <= Math.max(1, before * 0.02)) {
        overdue += n;
        c[2] -= n;
        gone.set(c[0], (gone.get(c[0]) ?? 0) + n);
        continue;
      }
    }
    if (room <= 0 || age < MIN_LEAVE_AGE) continue;
    const n = Math.min(c[2], room);
    room -= n;
    c[2] -= n;
    gone.set(c[0], (gone.get(c[0]) ?? 0) + n);
  }
  f.fleet = f.fleet.filter((c) => c[2] > 0);

  // d) Short of aircraft: used ones, like those that left (or like most of its fleet).
  let short = Math.round(f.target) - size(f.fleet);
  // With new aircraft on order an airline waits for them unless it is really short.
  const patience = f.book.length ? before * USED_PATIENCE : 0;
  if (short > patience && !crisis) {
    const like = [...gone.keys()][0] ?? [...f.fleet].filter((c) => passenger(c[0])).sort((a, b) => b[2] - a[2])[0]?.[0];
    const used = like ? chooseUsed(s, typeOf(like)!) : null;
    short = Math.min(short, Math.max(1, Math.ceil(before * 0.03)));
    if (used) add(f.fleet, used[0], used[1], short);
  }
  const left = new Set(f.fleet.map((c) => c[0]));
  for (const type of gone.keys()) if (!left.has(type) && !f.book.some((o) => o.type === type)) news.push({ kind: 'rivalLastOf', type, count: 0 });

  // e) Once a year: what will be needed in the next nine years, and an order for the biggest gap.
  if (!crisis && s.health > -0.1 && f.quarter % 4 === Math.floor(unit(`${airline.id}|plan`) * 4)) {
    const order = planOrder(s, airline, f);
    if (order) {
      f.book.push(order);
      news.push({ kind: 'rivalOrder', type: order.type, count: order.count, year: yearOf(order.from) });
    }
  }
  const youth = Math.max(-YOUTH_MAX, Math.min(YOUTH_MAX, (f.age0 - averageAge(f.fleet, year)) * YOUTH_POINTS));
  f.youth = Math.round(youth * 10) / 10;
  f.target = Math.round(f.target * 100) / 100;
  return f;
}

function planOrder(s: Step, airline: RealAirline, f: RivalFleet): RivalOrder | null {
  const year = yearOf(s.time);
  const n = size(f.fleet);
  // Small airlines mostly live on used aircraft.
  if (n < 40 && unit(`${s.seed}|${airline.id}|new|${year}`) > n / 40) return null;
  // Per old type: aircraft past their age within the planning time.
  const due = new Map<string, number>();
  for (const [id, built, count] of f.fleet) {
    if (!passenger(id)) continue;
    if (year + PLAN_YEARS - built >= retireAge(s.world, airline, typeOf(id)!)) due.set(id, (due.get(id) ?? 0) + count);
  }
  // The order book already covers part of it, size class by size class.
  const covered = new Map<string, number>();
  for (const o of f.book) covered.set(sizeClass(typeOf(o.type)!), (covered.get(sizeClass(typeOf(o.type)!)) ?? 0) + o.count - o.done);
  const growth = n * GROWTH[airline.model].normal * PLAN_YEARS;
  const main = [...f.fleet].filter((c) => passenger(c[0])).sort((a, b) => b[2] - a[2])[0]?.[0];
  if (main) due.set(main, (due.get(main) ?? 0) + growth);
  let best: { id: string; need: number } | null = null;
  for (const [id, count] of [...due].sort((a, b) => b[1] - a[1])) {
    const cls = sizeClass(typeOf(id)!);
    const have = covered.get(cls) ?? 0;
    const need = count - have;
    covered.set(cls, Math.max(0, have - count));
    if (!best || need > best.need) best = { id, need };
  }
  if (!best || best.need < Math.max(3, n * 0.06)) return null;
  const old = typeOf(best.id)!;
  const type = chooseNew(s, airline, f, old);
  if (!type) return null;
  let count = Math.min(best.need, n * ORDER_MAX.share, ORDER_MAX.count);
  count = count >= 20 ? Math.round(count / 5) * 5 : Math.max(1, Math.round(count));
  const from = Math.max(s.time + backlogYears(type, year) * (n >= 60 ? BIG_CUSTOMER_WAIT : 1) * YEAR, earliestDelivery(s, type));
  const years = Math.max(Math.min(BOOK_YEARS.own, Math.max(1, count / 3)), count / deliveriesAYear(airline, n));
  return { type: type.id, count, done: 0, from: Math.round(from), years: Math.round(years * 10) / 10, own: true };
}

// ─── Every day ──────────────────────────────────────────────────────────────────

const day = (t: SimTime) => Math.floor(t / MINUTES_PER_DAY);
/** Each airline's quarters start on its own day. */
const quarterOf = (id: string, t: SimTime) => Math.floor((day(t) - day(REAL_DATA_END) + Math.floor(unit(`${id}|quarter`) * QUARTER_DAYS)) / QUARTER_DAYS);

export function rivalFleetsDailyStep(state: GameState, world: EngineWorld): void {
  const real = world.realAirlines;
  if (!real || state.time < REAL_DATA_END) return;
  const fleets = (state.ai.fleets ??= {});
  const players = Object.values(state.airlines).filter((a) => a.controller === 'human');
  const stations = new Set(players.flatMap((a) => stationsOf(a)));
  let demand: ReturnType<typeof conditionsOf>['demand'] | null = null;
  let said = 0;
  for (const airline of real.byId.values()) {
    const status = state.ai.airlines[airline.id];
    if (status && status.status !== 'active') {
      delete fleets[airline.id];
      continue;
    }
    let f = fleets[airline.id];
    if (!f && !develops(airline)) continue;
    const now = quarterOf(airline.id, state.time);
    if (!f) {
      f = start(airline, quarterOf(airline.id, REAL_DATA_END));
      // Games already further on: the years since are caught up quietly.
      while (f.quarter < now) f = quarterStep({ seed: state.seed, time: state.time - (now - f.quarter - 1) * QUARTER_DAYS * MINUTES_PER_DAY, world, mood: 1, health: 0 }, airline, f, []);
      fleets[airline.id] = f;
      continue;
    }
    if (f.quarter >= now) continue;
    const hub = world.airportById.get(airline.hubs[0] ?? airline.bases[0] ?? '');
    demand ??= conditionsOf(state, world).demand;
    const news: News[] = [];
    fleets[airline.id] = f = quarterStep({ seed: state.seed, time: state.time, world, mood: hub ? demand(hub, hub, 'leisure') : 1, health: status?.court ? -1 : (status?.health ?? 0) }, airline, f, news);
    // The most telling piece of news, from big airlines and those based where the player is.
    const near = [...airline.hubs, ...airline.bases].some((h) => stations.has(h));
    if (!news.length || said >= NEWS_PER_DAY || !(near || size(f.fleet) >= NEWS_FLEET)) continue;
    const order = news.find((x) => x.kind === 'rivalOrder' && x.count >= (near ? 5 : 30));
    const item = order ?? news.find((x) => x.kind === 'rivalNewType') ?? news.find((x) => x.kind === 'rivalLastOf');
    if (!item) continue;
    said++;
    postMessage(state, {
      airlineId: null,
      kind: item.kind,
      level: 'info',
      params: { airline: airline.name, type: typeOf(item.type)!.name, count: item.count, ...(item.year ? { year: item.year } : {}) },
    });
  }
}
