// The own training centre (2026-12-31): a building with simulator bays, simulators per pilot family, hours for your own and
// your group's pilots and for other airlines, cadet classes and a pilot school. Until now simulator hours were a hidden part
// of what a pilot costs a year: an own simulator takes that part off the crew costs and adds its own costs instead.
import { AIRCRAFT_TYPES, getAircraftType, type AircraftCategory } from '../data/aircraft';
import { ratingFamily, pilotMarket, TYPE_RATING_USD, TYPE_RATING_WEEKS, UPGRADE_USD } from '../data/crews';
import {
  BAYS, CADET_PAYS, CADETS, CENTRE, CLASS_SIZES, HOUR_PRICES, HOUR_USD, NEED, OTHERS, PILOTS_PER_AIRCRAFT, RATING_WEEKS_SAVED, SCHOOL, SIMULATOR,
  type Bays, type CadetPay, type ClassSize, type HourPrice,
} from '../data/training';
import { stationsOf } from './bases';
import { book, postMessage } from './core';
import { priceLevelAt } from './era';
import { bookPnl } from './fleet';
import { distanceKm } from './geo';
import { groupIds } from './group';
import { unit } from './hash';
import { convert, money } from './money';
import { withFleet } from './rivalFleets';
import type { Airline, GameState } from './state';
import { addMonths, MINUTES_PER_DAY, startOfDay, toDate, type SimTime } from './time';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
const YEAR = 365.25 * DAY;
const WEEKS_KEPT = 52;

export interface Simulator {
  id: string;
  family: string;
  used?: boolean;
  readyAt: SimTime;
  open?: boolean;
  /** Rest of the price (USD), and what was paid (books' currency). */
  dueUsd: number;
  price: number;
}
export interface TrainingCentre {
  airportId: string;
  bays: Bays;
  readyAt: SimTime;
  open?: boolean;
  dueUsd: number;
  price: number;
  /** A bigger building under way. */
  next?: { bays: Bays; readyAt: SimTime; dueUsd: number; price: number };
}
export interface CadetClass {
  id: string;
  station: string;
  family: string;
  count: number;
  pay: CadetPay;
  startedAt: SimTime;
  readyAt: SimTime;
  /** The airline's part per month (USD at today's prices). */
  monthUsd: number;
}
export interface PilotSchool {
  readyAt: SimTime;
  open?: boolean;
  price: number;
}
export interface TrainingBook {
  centre?: TrainingCentre;
  sims: Simulator[];
  /** Hours for other airlines, since then. */
  others?: SimTime;
  hourPrice: HourPrice;
  school?: PilotSchool;
  classes: CadetClass[];
  /** First officers from classes the airline paid for: they stay until then. */
  bonds: { station: string; count: number; until: SimTime }[];
  /** The last year, newest last: hours of the week and what the centre brought after its running costs (USD). */
  weeks: { at: SimTime; own: number; others: number; usd: number }[];
}

export type TrainingError =
  | 'trainingGroup' | 'trainingParent' | 'trainingExists' | 'trainingNone' | 'trainingInvalid' | 'trainingFull' | 'baseUnknown' | 'insufficientCash' | 'cadetsTooMany' | 'cadetsNoFamily' | 'schoolExists';

/** The size class of a pilot family: its biggest aircraft. */
const SIZE: Record<AircraftCategory, number> = { turboprop: 0, regional: 1, narrowbody: 2, widebody: 3 };
let categories: Map<string, AircraftCategory> | null = null;
export function familyCategory(family: string): AircraftCategory {
  if (!categories) {
    categories = new Map();
    for (const t of AIRCRAFT_TYPES) {
      const f = ratingFamily(t.id);
      const had = categories.get(f);
      if (!had || SIZE[t.category] > SIZE[had]) categories.set(f, t.category);
    }
  }
  return categories.get(family) ?? 'narrowbody';
}

const canPay = (state: GameState, airline: Airline, usd: number) => airline.cash.amount >= convert(money(usd, 'USD'), airline.currency, state.fx).amount;
const pay = (state: GameState, airline: Airline, usd: number): number => -book(state, airline.id, 'trainingCentre', money(-Math.round(usd), 'USD')).amount;
const bookOf = (airline: Airline): TrainingBook => (airline.training ??= { sims: [], hourPrice: 'usual', classes: [], bonds: [], weeks: [] });
const iata = (world: EngineWorld, id: string) => world.airportById.get(id)?.iata ?? id;

// ─── How many hours pilots need ─────────────────────────────────────────────────

export interface FamilyNeed {
  family: string;
  pilots: number;
  /** Of them based at a certain airport. */
  here: number;
  /** Simulator hours a year: checks, training, type ratings, upgrades. */
  hours: number;
}
/** The airline's own pilots (without contract crews) by family and the simulator hours they need. */
export function simulatorNeeds(airline: Airline, airportId?: string): FamilyNeed[] {
  const by = new Map<string, FamilyNeed>();
  for (const [station, s] of Object.entries(airline.crew?.stations ?? {})) {
    for (const [family, p] of Object.entries(s.pilots)) {
      const c = s.contract?.pilots[family];
      const n = Math.max(0, p.captains + p.firstOfficers - (c ? c.captains + c.firstOfficers : 0));
      if (!n) continue;
      const x = by.get(family) ?? by.set(family, { family, pilots: 0, here: 0, hours: 0 }).get(family)!;
      x.pilots += n;
      if (station === airportId) x.here += n;
      x.hours += n * (NEED.pilotYear + NEED.ratingsPerPilot * NEED.rating);
    }
  }
  return [...by.values()].sort((a, b) => b.hours - a.hours);
}

export const hourUsd = (family: string, time: SimTime): number => HOUR_USD[familyCategory(family)] * priceLevelAt(time);

/** What renting costs the airline a year today (part of the pilots' yearly costs). */
export const rentedYearUsd = (airline: Airline, time: SimTime): number =>
  simulatorNeeds(airline).reduce((n, x) => n + x.hours * hourUsd(x.family, time) + x.pilots * NEED.travelUsdYear * priceLevelAt(time), 0);

/** Simulator hours a year the airlines around an airport need for a family and would rent. */
const poolCache = new WeakMap<EngineWorld, Map<string, number>>();
export function othersHours(state: GameState, world: EngineWorld, airline: Airline, airportId: string, family: string): number {
  const key = `${airportId}|${family}|${airline.realId ?? ''}|${Math.floor(state.time / (91 * DAY))}|${state.seed}`;
  const cache = poolCache.get(world) ?? poolCache.set(world, new Map()).get(world)!;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const here = world.airportById.get(airportId);
  const per = PILOTS_PER_AIRCRAFT[familyCategory(family)] * (NEED.pilotYear + NEED.ratingsPerPilot * NEED.rating);
  let hours = 0;
  if (here)
    for (const r of world.realAirlines?.byId.values() ?? []) {
      if (r.id === airline.realId || (state.ai?.airlines[r.id]?.status ?? 'active') !== 'active') continue;
      const hub = r.hubs.map((h) => world.airportById.get(h)).find((h) => h && distanceKm(here, h) <= OTHERS.km);
      if (!hub) continue;
      let n = 0;
      for (const f of withFleet(state.ai, r).fleet) if (f.inService && ratingFamily(f.type) === family) n += f.inService;
      hours += n * per * (n >= OTHERS.ownFrom ? OTHERS.ownShare : 1);
    }
  cache.set(key, hours);
  return hours;
}

// ─── A year of a centre ──────────────────────────────────────────────────────────

export interface TrainingPlan {
  airportId: string;
  bays: Bays;
  sims: { family: string; used?: boolean }[];
  others: boolean;
  hourPrice: HourPrice;
}
export interface FamilyYear {
  family: string;
  sims: number;
  capacity: number;
  /** Hours of your own pilots, of your other airlines, sold to others. */
  own: number;
  group: number;
  others: number;
  /** Share of your own need that fits. */
  cover: number;
}
export interface TrainingYear {
  families: FamilyYear[];
  /** Rent, trips and hotels saved; paid by your other airlines; earned with others after the cost of serving them (USD). */
  saved: number;
  group: number;
  others: number;
  run: number;
  net: number;
}
/** A year with these simulators; `known` = how far other airlines have found their way there (0–1). */
export function trainingYear(state: GameState, world: EngineWorld, airline: Airline, plan: TrainingPlan, known: number | ((family: string) => number)): TrainingYear {
  const level = priceLevelAt(state.time);
  const needs = new Map(simulatorNeeds(airline, plan.airportId).map((n) => [n.family, n]));
  const siblings = groupIds(state, airline.id).filter((id) => id !== airline.id).map((id) => state.airlines[id]!);
  const out: TrainingYear = { families: [], saved: 0, group: 0, others: 0, run: CENTRE.runYear[plan.bays] * level, net: 0 };
  for (const family of new Set(plan.sims.map((s) => s.family))) {
    const sims = plan.sims.filter((s) => s.family === family);
    const cat = familyCategory(family);
    const capacity = sims.length * SIMULATOR.hoursYear;
    const need = needs.get(family);
    const own = Math.min(capacity, need?.hours ?? 0);
    const cover = need?.hours ? own / need.hours : 1;
    const wanted = siblings.reduce((n, a) => n + (simulatorNeeds(a).find((x) => x.family === family)?.hours ?? 0), 0);
    const group = Math.min(capacity - own, wanted);
    const k = typeof known === 'number' ? known : known(family);
    const others = plan.others ? Math.min((capacity - own - group) * OTHERS.sellable, othersHours(state, world, airline, plan.airportId, family) * OTHERS.share * OTHERS.demand[plan.hourPrice] * k) : 0;
    const price = HOUR_USD[cat] * level;
    // (Hours for type ratings and upgrades are saved when a course is paid: `courseTerms`.)
    const checks = (need?.pilots ?? 0) * NEED.pilotYear * cover;
    out.saved += checks * price + (need?.here ?? 0) * cover * NEED.travelUsdYear * level;
    out.group += group * price;
    out.others += others * (price * OTHERS.price[plan.hourPrice] - OTHERS.costHour * level);
    for (const s of sims) out.run += SIMULATOR.runYear[cat] * (s.used ? SIMULATOR.used.run : 1) * level;
    out.families.push({ family, sims: sims.length, capacity, own, group, others, cover });
  }
  out.net = out.saved + out.group + out.others - out.run;
  return out;
}

/** The centre as it is today (null without an open one). */
export function planOf(airline: Airline): TrainingPlan | null {
  const t = airline.training;
  if (!t?.centre?.open) return null;
  return { airportId: t.centre.airportId, bays: t.centre.bays, sims: t.sims.filter((s) => s.open), others: t.others !== undefined, hourPrice: t.hourPrice };
}
const ramp = (from: SimTime, time: SimTime, months: number): number => Math.min(1, Math.max(0, (time - from) / ((months / 12) * YEAR)));
export function trainingNow(state: GameState, world: EngineWorld, airline: Airline): TrainingYear | null {
  const plan = planOf(airline);
  if (!plan) return null;
  const t = airline.training!;
  // Customers of a family come once its first simulator runs.
  return trainingYear(state, world, airline, plan, (family) => ramp(Math.max(t.others ?? state.time, Math.min(...t.sims.filter((s) => s.open && s.family === family).map((s) => s.readyAt))), state.time, OTHERS.rampMonths));
}

/** What a type rating or an upgrade costs one pilot's airline, and how long a rating takes: less with an own simulator. */
export function courseTerms(airline: Airline, family: string): { ratingUsd: number; upgradeUsd: number; ratingWeeks: number } {
  const sims = airline.training?.centre?.open ? airline.training.sims.filter((s) => s.open && s.family === family).length : 0;
  if (!sims) return { ratingUsd: TYPE_RATING_USD, upgradeUsd: UPGRADE_USD, ratingWeeks: TYPE_RATING_WEEKS };
  const need = simulatorNeeds(airline).find((n) => n.family === family)?.hours ?? 0;
  const cover = Math.min(1, (sims * SIMULATOR.hoursYear) / Math.max(1, need));
  const hour = HOUR_USD[familyCategory(family)] * cover;
  return { ratingUsd: TYPE_RATING_USD - NEED.rating * hour, upgradeUsd: UPGRADE_USD - NEED.upgrade * hour, ratingWeeks: TYPE_RATING_WEEKS - (cover >= 0.8 ? RATING_WEEKS_SAVED : 0) };
}
/** At least this share of your pilots train on your own simulators (shown to the head of safety). */
export function trainedAtHome(airline: Airline): number {
  const open = new Set(airline.training?.centre?.open ? airline.training.sims.filter((s) => s.open).map((s) => s.family) : []);
  const needs = simulatorNeeds(airline);
  const all = needs.reduce((n, x) => n + x.pilots, 0);
  return all ? needs.reduce((n, x) => n + (open.has(x.family) ? x.pilots : 0), 0) / all : 0;
}

// ─── Building and buying ─────────────────────────────────────────────────────────

export const simUsd = (family: string, used: boolean | undefined, time: SimTime): number => SIMULATOR.usd[familyCategory(family)] * (used ? SIMULATOR.used.price : 1) * priceLevelAt(time);
export const simReadyAt = (airline: Airline, used: boolean | undefined, time: SimTime, centreAt?: SimTime): SimTime =>
  Math.max(centreAt ?? airline.training?.centre?.readyAt ?? time, startOfDay(addMonths(time, used ? SIMULATOR.used.months : SIMULATOR.months)));

export interface TrainingQuote { usd: number; now: number; readyAt: SimTime; writeOffYear: number; interestYear: number }
const INTEREST = 0.05;
export function centreQuote(state: GameState, airline: Airline, plan: Pick<TrainingPlan, 'bays' | 'sims'>): TrainingQuote {
  const building = CENTRE.usd[plan.bays] * priceLevelAt(state.time);
  const sims = plan.sims.map((s) => ({ usd: simUsd(s.family, s.used, state.time), life: s.used ? SIMULATOR.used.lifeYears : SIMULATOR.lifeYears }));
  const usd = building + sims.reduce((n, s) => n + s.usd, 0);
  void airline;
  return { usd, now: usd * CENTRE.firstPayment, readyAt: startOfDay(addMonths(state.time, CENTRE.months)), writeOffYear: building / CENTRE.lifeYears + sims.reduce((n, s) => n + s.usd / s.life, 0), interestYear: (usd / 2) * INTEREST };
}
/** The next size of the building. */
export const nextBays = (bays: Bays): Bays | undefined => BAYS[BAYS.indexOf(bays) + 1];
export const extendUsd = (from: Bays, to: Bays, time: SimTime): number => (CENTRE.usd[to] - CENTRE.usd[from]) * CENTRE.extendDearer * priceLevelAt(time);

/** Why this airline can't have an own centre at all. */
export function centreRefusal(state: GameState, airline: Airline): TrainingError | null {
  if (airline.parentId && state.airlines[airline.parentId]) return 'trainingParent';
  return airline.board?.owner === 'group' ? 'trainingGroup' : null;
}
const validSims = (sims: TrainingPlan['sims']): boolean => Array.isArray(sims) && sims.every((s) => AIRCRAFT_TYPES.some((t) => ratingFamily(t.id) === s.family));

export function buildCentre(state: GameState, world: EngineWorld, airlineId: string, p: { airportId: string; bays: Bays; sims: TrainingPlan['sims'] }): TrainingError | null {
  const airline = state.airlines[airlineId]!;
  const refusal = centreRefusal(state, airline);
  if (refusal) return refusal;
  if (airline.training?.centre) return 'trainingExists';
  if (!stationsOf(airline).includes(p.airportId)) return 'baseUnknown';
  if (!BAYS.includes(p.bays) || !validSims(p.sims) || p.sims.length > p.bays) return 'trainingInvalid';
  const q = centreQuote(state, airline, p);
  if (!canPay(state, airline, q.now)) return 'insufficientCash';
  const t = bookOf(airline);
  const usd = CENTRE.usd[p.bays] * priceLevelAt(state.time);
  t.centre = { airportId: p.airportId, bays: p.bays, readyAt: q.readyAt, dueUsd: usd * (1 - CENTRE.firstPayment), price: pay(state, airline, usd * CENTRE.firstPayment) };
  for (const s of p.sims) addSim(state, airline, s.family, s.used);
  t.others ??= state.time;
  postMessage(state, { airlineId, kind: 'trainingStarted', level: 'info', params: { airport: iata(world, p.airportId), at: q.readyAt } });
  return null;
}
function addSim(state: GameState, airline: Airline, family: string, used?: boolean): void {
  const t = bookOf(airline);
  const usd = simUsd(family, used, state.time);
  const n = t.sims.length;
  t.sims.push({ id: `S${state.time}${family}${n}`, family, ...(used ? { used: true } : {}), readyAt: simReadyAt(airline, used, state.time), dueUsd: usd * (1 - CENTRE.firstPayment), price: pay(state, airline, usd * CENTRE.firstPayment) });
}
export function buySimulator(state: GameState, airlineId: string, p: { family: string; used?: boolean }): TrainingError | null {
  const airline = state.airlines[airlineId]!;
  const c = airline.training?.centre;
  if (!c) return 'trainingNone';
  if (!validSims([p])) return 'trainingInvalid';
  if (airline.training!.sims.length >= (c.next?.bays ?? c.bays)) return 'trainingFull';
  if (!canPay(state, airline, simUsd(p.family, p.used, state.time) * CENTRE.firstPayment)) return 'insufficientCash';
  addSim(state, airline, p.family, p.used);
  // One bay more than there is today: it waits for the bigger building.
  if (c.next && airline.training!.sims.length > c.bays) airline.training!.sims.at(-1)!.readyAt = Math.max(airline.training!.sims.at(-1)!.readyAt, c.next.readyAt);
  return null;
}
export function extendCentre(state: GameState, airlineId: string): TrainingError | null {
  const airline = state.airlines[airlineId]!;
  const c = airline.training?.centre;
  if (!c) return 'trainingNone';
  const bays = nextBays(c.bays);
  if (!bays || c.next || !c.open) return 'trainingInvalid';
  const usd = extendUsd(c.bays, bays, state.time);
  if (!canPay(state, airline, usd * CENTRE.firstPayment)) return 'insufficientCash';
  c.next = { bays, readyAt: startOfDay(addMonths(state.time, CENTRE.extendMonths)), dueUsd: usd * (1 - CENTRE.firstPayment), price: pay(state, airline, usd * CENTRE.firstPayment) };
  return null;
}

const worth = (price: number, readyAt: SimTime, life: number, time: SimTime): number => price * Math.max(0, 1 - Math.max(0, time - readyAt) / YEAR / life);
export const simValue = (s: Simulator, time: SimTime): number => worth(s.price, s.readyAt, s.used ? SIMULATOR.used.lifeYears : SIMULATOR.lifeYears, time);
export const centreValue = (c: TrainingCentre, time: SimTime): number => worth(c.price, c.readyAt, CENTRE.lifeYears, time) + (c.next?.price ?? 0);
export const schoolValue = (s: PilotSchool, time: SimTime): number => worth(s.price, s.readyAt, SCHOOL.lifeYears, time);
/** All of it in the books (books' currency). */
export function trainingValue(airline: Airline, time: SimTime): number {
  const t = airline.training;
  if (!t) return 0;
  return (t.centre ? centreValue(t.centre, time) : 0) + t.sims.reduce((n, s) => n + simValue(s, time), 0) + (t.school ? schoolValue(t.school, time) : 0);
}
/** What selling brings: something that isn't finished yet only a third of what was paid. */
const saleShare = (open: boolean | undefined, share: number) => (open ? share : 0.33);
export const simSale = (s: Simulator, time: SimTime): number => Math.round(simValue(s, time) * saleShare(s.open, SIMULATOR.resale));
export const centreSale = (t: TrainingBook, time: SimTime): number => (t.centre ? Math.round(centreValue(t.centre, time) * saleShare(t.centre.open, CENTRE.resale)) : 0) + t.sims.reduce((n, s) => n + simSale(s, time), 0);
export const schoolSale = (s: PilotSchool, time: SimTime): number => Math.round(schoolValue(s, time) * saleShare(s.open, SCHOOL.resale));

function sell(state: GameState, airline: Airline, value: number, got: number): void {
  if (got > 0) book(state, airline.id, 'trainingCentre', { amount: got, currency: airline.currency });
  bookPnl(state, airline.id, 'disposals', Math.round(value - got));
}
export function sellSimulator(state: GameState, airlineId: string, id: string): TrainingError | null {
  const airline = state.airlines[airlineId]!;
  const t = airline.training;
  const s = t?.sims.find((x) => x.id === id);
  if (!t || !s) return 'trainingInvalid';
  sell(state, airline, simValue(s, state.time), simSale(s, state.time));
  t.sims = t.sims.filter((x) => x !== s);
  return null;
}
export function sellCentre(state: GameState, airlineId: string): TrainingError | null {
  const airline = state.airlines[airlineId]!;
  const t = airline.training;
  if (!t?.centre) return 'trainingNone';
  sell(state, airline, centreValue(t.centre, state.time) + t.sims.reduce((n, s) => n + simValue(s, state.time), 0), centreSale(t, state.time));
  delete t.centre;
  delete t.others;
  t.sims = [];
  return null;
}
export function setHours(state: GameState, airlineId: string, p: { others?: boolean; price?: HourPrice }): TrainingError | null {
  const t = state.airlines[airlineId]!.training;
  if (!t?.centre) return 'trainingNone';
  if (p.price !== undefined) {
    if (!HOUR_PRICES.includes(p.price)) return 'trainingInvalid';
    t.hourPrice = p.price;
  }
  if (p.others === true) t.others ??= state.time;
  if (p.others === false) delete t.others;
  return null;
}

// ─── Cadets and the pilot school ─────────────────────────────────────────────────

/** What a class costs the airline: a cadet's course (its part), a month, all of it (USD). */
export function classQuote(state: GameState, airline: Airline, size: number, payBy: CadetPay): { count: number; perCadet: number; month: number; total: number; readyAt: SimTime; pilots: number } {
  const own = !!airline.training?.school?.open;
  const count = Math.round(size * CADETS.filled[payBy]);
  // At the own school the airline also carries what cadets don't pay; with cadets paying, their fee covers their costs.
  const perCadet = (own ? CADETS.ownCourseUsd : CADETS.courseUsd) * CADETS.share[payBy] * priceLevelAt(state.time);
  const total = perCadet * count;
  return { count, perCadet, month: total / CADETS.months, total, readyAt: startOfDay(addMonths(state.time, CADETS.months)), pilots: Math.round(count * (1 - CADETS.dropOut)) };
}
export const cadetsNow = (airline: Airline): number => (airline.training?.classes ?? []).reduce((n, c) => n + c.count, 0);
export const cadetsMost = (airline: Airline): number => Math.max(CADETS.most, Math.floor(simulatorNeeds(airline).reduce((n, x) => n + x.pilots, 0) * CADETS.mostShare));

export function startClass(state: GameState, world: EngineWorld, airlineId: string, p: { station: string; family: string; size: ClassSize; pay: CadetPay }): TrainingError | null {
  const airline = state.airlines[airlineId]!;
  if (!stationsOf(airline).includes(p.station)) return 'baseUnknown';
  if (!CLASS_SIZES.includes(p.size) || !CADET_PAYS.includes(p.pay)) return 'trainingInvalid';
  if (!Object.values(state.aircraft).some((a) => a.airlineId === airlineId && ratingFamily(a.typeId) === p.family)) return 'cadetsNoFamily';
  if (cadetsNow(airline) + p.size > cadetsMost(airline)) return 'cadetsTooMany';
  const q = classQuote(state, airline, p.size, p.pay);
  if (!canPay(state, airline, q.month * CADETS.stopMonths)) return 'insufficientCash';
  const t = bookOf(airline);
  t.classes.push({ id: `K${state.time}${t.classes.length}`, station: p.station, family: p.family, count: q.count, pay: p.pay, startedAt: state.time, readyAt: q.readyAt, monthUsd: q.month });
  postMessage(state, { airlineId, kind: 'cadetsStarted', level: 'info', params: { count: q.count, airport: iata(world, p.station), at: q.readyAt } });
  return null;
}
const courseCost = (state: GameState, airline: Airline, usd: number) => {
  if (usd > 0) bookPnl(state, airline.id, 'crew', -book(state, airline.id, 'training', money(-Math.round(usd), 'USD')).amount);
};
/** Ends a class early: three more months are paid, the cadets go elsewhere. */
export function stopClass(state: GameState, airlineId: string, id: string): TrainingError | null {
  const airline = state.airlines[airlineId]!;
  const c = airline.training?.classes.find((x) => x.id === id);
  if (!c) return 'trainingInvalid';
  courseCost(state, airline, c.monthUsd * CADETS.stopMonths);
  airline.training!.classes = airline.training!.classes.filter((x) => x !== c);
  return null;
}

export const schoolUsd = (time: SimTime): number => SCHOOL.usd * priceLevelAt(time);
/** More people want to become pilots when airlines are hiring. */
const studentMood = (time: SimTime): number => Math.min(1, 0.8 / pilotMarket(toDate(time).getUTCFullYear()));
export interface SchoolYear { cadets: number; students: number; saved: number; earned: number; run: number; net: number }
/** A year of the school: your cadets' courses cost less, other students pay for the free places. */
export function schoolYear(state: GameState, airline: Airline, cadets = (cadetsNow(airline) * 12) / CADETS.months, known = airline.training?.school ? ramp(airline.training.school.readyAt, state.time, SCHOOL.rampMonths) : 1): SchoolYear {
  const level = priceLevelAt(state.time);
  const students = Math.min(Math.max(0, SCHOOL.placesYear - cadets), SCHOOL.othersYear * studentMood(state.time) * known);
  // (Only what the airline itself pays is saved: about the average of its classes.)
  const classes = airline.training?.classes ?? [];
  const share = classes.length ? classes.reduce((n, c) => n + c.count * CADETS.share[c.pay], 0) / cadetsNow(airline) : CADETS.share.half;
  const saved = cadets * share * (CADETS.courseUsd - CADETS.ownCourseUsd) * level;
  const earned = students * SCHOOL.othersMargin * level;
  const run = SCHOOL.runYear * level;
  return { cadets, students, saved, earned, run, net: saved + earned - run };
}
export function openSchool(state: GameState, airlineId: string): TrainingError | null {
  const airline = state.airlines[airlineId]!;
  const refusal = centreRefusal(state, airline);
  if (refusal) return refusal;
  if (airline.training?.school) return 'schoolExists';
  const usd = schoolUsd(state.time);
  if (!canPay(state, airline, usd)) return 'insufficientCash';
  bookOf(airline).school = { readyAt: startOfDay(addMonths(state.time, SCHOOL.months)), price: pay(state, airline, usd) };
  return null;
}
export function closeSchool(state: GameState, airlineId: string): TrainingError | null {
  const airline = state.airlines[airlineId]!;
  const s = airline.training?.school;
  if (!s) return 'trainingInvalid';
  sell(state, airline, schoolValue(s, state.time), schoolSale(s, state.time));
  delete airline.training!.school;
  // Running classes move to a partner school at its price.
  for (const c of airline.training!.classes) c.monthUsd = (CADETS.courseUsd * CADETS.share[c.pay] * priceLevelAt(state.time) * c.count) / CADETS.months;
  return null;
}

/** First officers at a station who stay because the airline paid their course. */
export const bondedAt = (airline: Airline, station: string, time: SimTime): number =>
  (airline.training?.bonds ?? []).reduce((n, b) => n + (b.station === station && b.until > time ? b.count : 0), 0);

// ─── Every day ───────────────────────────────────────────────────────────────────

/** 00:00 UTC: openings with the rest of the price, classes that finish, the month's course fees, the week's record. */
export function trainingDailyStep(state: GameState, world: EngineWorld): void {
  const date = toDate(state.time);
  for (const airline of Object.values(state.airlines)) {
    const t = airline.training;
    if (!t) continue;
    const c = t.centre;
    if (c && !c.open && c.readyAt <= state.time) {
      c.open = true;
      if (c.dueUsd > 0) c.price += pay(state, airline, c.dueUsd);
      c.dueUsd = 0;
      postMessage(state, { airlineId: airline.id, kind: 'trainingOpen', level: 'normal', params: { airport: iata(world, c.airportId) } });
    }
    if (c?.next && c.next.readyAt <= state.time) {
      c.price += c.next.price + pay(state, airline, c.next.dueUsd);
      c.bays = c.next.bays;
      delete c.next;
    }
    for (const s of t.sims) {
      if (s.open || s.readyAt > state.time) continue;
      s.open = true;
      if (s.dueUsd > 0) s.price += pay(state, airline, s.dueUsd);
      s.dueUsd = 0;
      postMessage(state, { airlineId: airline.id, kind: 'simulatorReady', level: 'normal', params: { family: s.family } });
    }
    if (t.school && !t.school.open && t.school.readyAt <= state.time) {
      t.school.open = true;
      for (const k of t.classes) k.monthUsd *= CADETS.ownCourseUsd / CADETS.courseUsd;
      postMessage(state, { airlineId: airline.id, kind: 'schoolOpen', level: 'normal', params: {} });
    }
    const done = t.classes.filter((k) => k.readyAt <= state.time);
    if (done.length) t.classes = t.classes.filter((k) => k.readyAt > state.time);
    for (const k of done) graduate(state, world, airline, k);
    if (date.getUTCDate() === 1) {
      courseCost(state, airline, t.classes.reduce((n, k) => n + k.monthUsd, 0));
      t.bonds = t.bonds.filter((b) => b.until > state.time);
    }
    if (date.getUTCDay() === 1 && c?.open) {
      const y = trainingNow(state, world, airline)!;
      t.weeks.push({ at: state.time, own: y.families.reduce((n, f) => n + f.own + f.group, 0) / 52, others: y.families.reduce((n, f) => n + f.others, 0) / 52, usd: y.net / 52 });
      if (t.weeks.length > WEEKS_KEPT) t.weeks.shift();
    }
  }
}

/** The class passes its exams: type rating next, then first officers. */
function graduate(state: GameState, world: EngineWorld, airline: Airline, k: CadetClass): void {
  let count = 0;
  for (let i = 0; i < k.count; i++) if (unit(`${state.seed}|${k.id}|${i}`) >= CADETS.dropOut) count++;
  const crew = airline.crew;
  if (!count || !crew) return;
  // A family that has left the fleet meanwhile: they train for the one most aircraft belong to.
  const fleet = new Map<string, number>();
  for (const a of Object.values(state.aircraft)) if (a.airlineId === airline.id) fleet.set(ratingFamily(a.typeId), (fleet.get(ratingFamily(a.typeId)) ?? 0) + 1);
  const family = fleet.has(k.family) ? k.family : [...fleet].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!family) return;
  const station = stationsOf(airline).includes(k.station) ? k.station : airline.hubId;
  const terms = courseTerms(airline, family);
  const s = (crew.stations[station] ??= { pilots: {}, cabin: 0, pay: 1, pipeline: [] });
  s.pipeline.push({ role: 'firstOfficer', family, count, readyAt: state.time + terms.ratingWeeks * 7 * DAY, source: 'cadet' });
  courseCost(state, airline, count * terms.ratingUsd * priceLevelAt(state.time));
  const years = CADETS.bondYears[k.pay];
  if (years) airline.training!.bonds.push({ station, count, until: startOfDay(addMonths(state.time, years * 12)) });
  postMessage(state, { airlineId: airline.id, kind: 'cadetsDone', level: 'normal', params: { count, started: k.count, airport: iata(world, station), at: state.time + terms.ratingWeeks * 7 * DAY } });
}

/** A day's money: running costs less what is saved and earned (USD, negative = it brings money), and the write-off. */
export function trainingPerDay(state: GameState, world: EngineWorld, airline: Airline): { usd: number; writeOff: number } {
  const t = airline.training;
  if (!t) return { usd: 0, writeOff: 0 };
  let usd = -(trainingNow(state, world, airline)?.net ?? 0) / 365;
  if (t.school?.open) {
    const y = schoolYear(state, airline);
    usd += (y.run - y.earned) / 365;
  }
  let writeOff = 0;
  const add = (x: { price: number; readyAt: SimTime; open?: boolean } | undefined, life: number) => {
    if (x?.open && state.time - x.readyAt < life * YEAR) writeOff += x.price / (life * 365.25);
  };
  add(t.centre, CENTRE.lifeYears);
  for (const s of t.sims) add(s, s.used ? SIMULATOR.used.lifeYears : SIMULATOR.lifeYears);
  add(t.school, SCHOOL.lifeYears);
  return { usd, writeOff };
}

/** What a centre is worth against its price (USD a year, customers known): the screen's and the heads' sum. */
export function centreOutlook(state: GameState, world: EngineWorld, airline: Airline, plan: TrainingPlan): { quote: TrainingQuote; year: TrainingYear; courses: number; net: number } {
  const quote = centreQuote(state, airline, plan);
  const year = trainingYear(state, world, airline, plan, 1);
  // Type ratings and upgrades cost less, too.
  const needs = new Map(simulatorNeeds(airline).map((n) => [n.family, n.pilots]));
  const courses = year.families.reduce((n, f) => n + (needs.get(f.family) ?? 0) * NEED.ratingsPerPilot * NEED.rating * f.cover * hourUsd(f.family, state.time), 0);
  return { quote, year, courses, net: year.net + courses - quote.writeOffYear - quote.interestYear };
}
export const familyExample = (family: string): string => AIRCRAFT_TYPES.find((t) => ratingFamily(t.id) === family)?.name ?? family;
export const familyOf = (typeId: string): string => ratingFamily(getAircraftType(typeId).id);
