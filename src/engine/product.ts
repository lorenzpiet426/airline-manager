// The head of product (2026-12-08): cabins and on-board product. Once a month they look at each aircraft type the
// airline flies: without standard layouts they propose a few (the cabins that earn most on the routes the type flies
// now, judged with the network department's timetable and the revenue department's fares), and they propose bringing
// non-standard aircraft into a layout — at the next C- or D-check when it is due within about a year (no extra days out
// of service), else now.
import { mealKey, PROGRAMME_FLEET, settled, SETTLED_WEEKS } from './productMemory';
import { plannedCabinWorth } from './fleetPlanning';
import { looks } from './teams';
import { leant } from './directions';
import { LEAN } from '../data/directions';
import { getAircraftType, isFreighter, type AircraftType } from '../data/aircraft';
import { planOf } from './modelPlans';
import { abreast, cabinCode, PRODUCTS, refitQuote, stylesFor, standardCabin, modelCabin, rowsOf, totalSeats, validateCabin, type CabinStyle } from './cabins';
import { planProgramme, programmeFor, suppliersIn, unapprovedSeats, wifiNeedsProgramme, type ProgrammeDraft } from './cabinProgramme';
import { SEAT_MODELS } from '../data/seatModels';
import { refillLast, withRows } from './seatMap';
import { effectiveModel, setupOf } from './businessModel';
import { layoutStatus, layoutsOf, refurbishQuote } from './layouts';
import { dueOf } from './maintenance';
import { gauss, noiseOf, proposeChoice, routeOutlook, type ChoiceIdea } from './managers';
import { pairsOfAircraft } from './schedule';
import type { Aircraft, Airline, CabinClass, CabinLayout, GameState, Manager, SeatProduct } from './state';
import { MINUTES_PER_DAY, toDate, yearOf } from './time';
import { cabinAgePoints } from './reputation';
import { postMessage } from './core';
import { convert, money } from './money';
import { priceLevelAt } from './era';
import type { Command } from './commands';
import { BANDS, MEAL_LEVELS, ONBOARD_YEARS, bandOf, type Band } from '../data/onboard';
import { GROUND_EXTRAS, groundModes, type GroundExtra, type GroundMode } from '../data/ground';
import { SALE_EXTRAS, saleModes, type SaleExtra, type SaleMode } from '../data/onboardSales';
import { extraAvailable, fitProblem, fitQuote, hardwareOf, typicalMeal, onboardFeesPerDayUsd, onboardOf, productKind, targetHardware, type Hardware } from './onboard';
import { distanceKm } from './geo';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
/** A refit waits for the next heavy check when that is due within this many days. */
const WAIT_FOR_CHECK_DAYS = 400;

/** Weekly result (USD) of the routes a type's aircraft fly, if all of them had this cabin (null: they fly nothing). */
export function cabinScore(state: GameState, world: EngineWorld, fleet: Aircraft[], cabin: CabinLayout | null): number | null {
  const ids = new Set(fleet.map((a) => a.id));
  const routes = new Set(Object.values(state.flights).filter((p) => ids.has(p.aircraftId)).map((p) => p.routeId));
  if (!routes.size) return null;
  const saved = fleet.map((a) => ({ a, cabin: a.cabin, seats: a.seats }));
  if (cabin) for (const a of fleet) {
    a.cabin = cabin;
    a.seats = totalSeats(cabin);
  }
  let sum = 0;
  try {
    for (const id of routes) {
      const r = state.routes[id];
      if (!r || r.charter || r.freight) continue;
      sum += routeOutlook(state, world, r)?.result ?? 0;
    }
  } finally {
    for (const s of saved) {
      s.a.cabin = s.cabin;
      s.a.seats = s.seats;
    }
  }
  return sum;
}

const STYLE_NAME: Record<CabinStyle, string> = { dense: 'High density', single: 'Economy', twoShort: 'Europe', twoLong: 'Long-haul', threeLong: 'Long-haul 3-class', fourLong: 'Long-haul 4-class' };

/** Candidate layouts for a type: the cabins flying now, the type's standard styles and the business model's cabin. */
function candidates(airline: Airline, fleet: Aircraft[]): { name: string; cabin: CabinLayout }[] {
  const list = cabinChoices(airline, getAircraftType(fleet[0]!.typeId), fleet);
  // The cabin most of them fly now is always a choice (2026-12-26: every option offered would have lost money).
  const n = new Map<string, { n: number; cabin: CabinLayout }>();
  for (const a of fleet) n.set(JSON.stringify(a.cabin), { n: (n.get(JSON.stringify(a.cabin))?.n ?? 0) + 1, cabin: a.cabin });
  const now = [...n.values()].sort((x, y) => y.n - x.n)[0]!.cabin;
  return list.some((c) => JSON.stringify(c.cabin) === JSON.stringify(now)) ? list : [{ name: cabinCode(now), cabin: now }, ...list];
}
export function cabinChoices(airline: Airline, type: AircraftType, fleet: Aircraft[] = []): { name: string; cabin: CabinLayout }[] {
  const out = new Map<string, { name: string; cabin: CabinLayout }>();
  const add = (name: string, cabin: CabinLayout) => {
    const key = JSON.stringify(cabin);
    if (!out.has(key)) out.set(key, { name, cabin });
  };
  const counts = new Map<string, { n: number; cabin: CabinLayout }>();
  for (const a of fleet) {
    const k = JSON.stringify(a.cabin);
    counts.set(k, { n: (counts.get(k)?.n ?? 0) + 1, cabin: a.cabin });
  }
  for (const { cabin } of [...counts.values()].sort((x, y) => y.n - x.n).slice(0, 2)) add(cabinCode(cabin), cabin);
  for (const s of stylesFor(type)) add(STYLE_NAME[s], standardCabin(type, s));
  const setup = setupOf(airline);
  const m = effectiveModel(setup.levers, setup.model);
  const model = m === 'lowcost' || m === 'ultralowcost' ? 'lowcost' : m === 'leisure' ? 'charter' : m === 'regional' ? 'regional' : 'legacy';
  add(STYLE_NAME[model === 'lowcost' ? 'dense' : 'single'], modelCabin(type, model, type.category === 'widebody'));
  const all = [...out.values()];
  // Low-cost, leisure and regional airlines fly one class on short- and medium-haul aircraft (2026-12-25: a low-cost airline
  // ended up with business seats in all ten of its 737s). The player can still design any cabin by hand.
  // Network airlines always sell business (their A320neos had come all-economy).
  if (type.category === 'widebody') return all;
  const business = planOf(airline).cabin === 'two';
  // The real alternative at a network airline: fewer business rows, more economy.
  if (business) {
    const j = standardCabin(type, 'twoShort').find((s) => s.cls === 'J');
    const rows = j ? Math.round(rowsOf(type, j)) : 0;
    if (rows >= 2) all.push({ name: 'Small business class', cabin: withRows(type, standardCabin(type, 'twoShort'), 'J', Math.floor(rows / 2)) });
  }
  const fitting = all.filter((c) => c.cabin.some((x) => x.cls !== 'Y') === business);
  return fitting.length ? fitting : all;
}

/**
 * Aircraft on their way whose type has no standard cabin yet (2026-12-24: ordered, leased or bought by hand): the head of
 * product proposes one at once, valued on what the aircraft will fly, so it goes in free before delivery.
 */
export function arrivalCabinReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const mg = airline.mgmt!;
  const types = new Map<string, Aircraft[]>();
  for (const a of Object.values(state.aircraft)) if (a.airlineId === airline.id && a.status === 'delivering' && !isFreighter(getAircraftType(a.typeId)) && !layoutsOf(airline, a.typeId).length) (types.get(a.typeId) ?? types.set(a.typeId, []).get(a.typeId)!).push(a);
  for (const [typeId, fleet] of types) {
    const key = `cabinFor|${typeId}`;
    if (state.time - (mg.reviewed[key] ?? -Infinity) < 60 * DAY) continue;
    mg.reviewed[key] = state.time;
    const type = getAircraftType(typeId);
    const first = fleet.sort((x, y) => x.deliveryAt - y.deliveryAt)[0]!;
    const base = plannedCabinWorth(state, world, airline, first, first.cabin);
    const sigma = noiseOf(m);
    const ideas: ChoiceIdea[] = [];
    for (const c of cabinChoices(airline, type, fleet)) {
      const worth = plannedCabinWorth(state, world, airline, first, c.cabin);
      const truth = base === null || worth === null ? 0 : (worth - base) * fleet.length;
      const est = truth + gauss(`cabinFor|${airline.id}|${typeId}|${c.name}|${state.time}`) * sigma * 3000 * fleet.length;
      ideas.push({
        kind: 'arrivalCabin',
        target: `layout|${typeId}`,
        params: { type: type.name, name: c.name, cabin: cabinCode(c.cabin), count: fleet.length, date: new Date(Date.UTC(1950, 0, 1) + first.deliveryAt * 60_000).toISOString().slice(0, 10) },
        command: { type: 'SetLayout', airlineId: airline.id, payload: { typeId, name: `${type.name} ${c.name}`.slice(0, 30), cabin: c.cabin } },
        forecastUsd: Math.round(est),
        actualUsd: Math.round(truth),
        memo: { low: Math.round(est - sigma * 5000 * fleet.length), high: Math.round(est + sigma * 5000 * fleet.length), cashNowUsd: 0, startAt: first.deliveryAt, facts: { cabin: cabinCode(c.cabin), seats: totalSeats(c.cabin), refitUsd: 0 } },
      });
    }
    proposeChoice(state, world, airline, 'product', m, ideas, true);
  }
}

/** The monthly review of the head of product. */
export function productReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const byType = new Map<string, Aircraft[]>();
  for (const a of Object.values(state.aircraft)) if (a.airlineId === airline.id && a.status === 'active' && !isFreighter(getAircraftType(a.typeId))) (byType.get(a.typeId) ?? byType.set(a.typeId, []).get(a.typeId)!).push(a);
  const sigma = noiseOf(m);
  let refits = looks(m, 1 + m.skill);
  for (const [typeId, fleet] of byType) {
    const flying = fleet.filter((a) => pairsOfAircraft(state, a.id).length);
    if (!flying.length) continue;
    const type = getAircraftType(typeId);
    const base = cabinScore(state, world, flying, null) ?? 0;
    const layouts = layoutsOf(airline, typeId);
    // A cabin programme for the type is running: it takes care of the seats.
    if (programmeFor(airline, typeId, 'seats')) continue;
    if (!layouts.length) {
      // Standard layouts: the candidates that earn most on the type's routes (refit costs shown next to them).
      const ideas: ChoiceIdea[] = [];
      for (const c of candidates(airline, flying)) {
        const score = cabinScore(state, world, flying, c.cabin) ?? 0;
        const truth = score - base;
        const est = truth + gauss(`layout|${airline.id}|${typeId}|${c.name}|${state.time}`) * sigma * 0.15 * Math.max(1000, Math.abs(base));
        const refitUsd = fleet.reduce((n, a) => n + refitQuote(type, a.cabin, c.cabin).costUsd, 0);
        ideas.push({
          kind: 'createLayout',
          target: `layout|${typeId}`,
          params: { type: type.name, name: c.name, cabin: cabinCode(c.cabin), aircraft: fleet.length },
          command: { type: 'SetLayout', airlineId: airline.id, payload: { typeId, name: `${type.name} ${c.name}`.slice(0, 30), cabin: c.cabin } },
          forecastUsd: Math.round(est),
          actualUsd: Math.round(truth),
          memo: { low: Math.round(est - sigma * 0.2 * Math.abs(base)), high: Math.round(est + sigma * 0.2 * Math.abs(base)), cashNowUsd: 0, startAt: state.time, facts: { cabin: cabinCode(c.cabin), seats: totalSeats(c.cabin), refitAllUsd: Math.round(refitUsd) } },
        });
      }
      proposeChoice(state, world, airline, 'product', m, ideas, true);
      continue;
    }
    // Aircraft not (yet) in a layout: the best layout for them, at the next heavy check if due within about a year.
    const scores = layouts.map((l) => ({ l, gain: (cabinScore(state, world, flying, l.cabin) ?? base) - base }));
    // A standard cabin with seats the airline has never flown on the type: one programme for all, not a refit each.
    const known = scores.filter(({ l }) => !unapprovedSeats(state, airline, typeId, l.cabin).length);
    if (!known.length) {
      const odd = flying.filter((a) => layoutStatus(airline, a) !== 'standard');
      if (odd.length) {
        proposeChoice(state, world, airline, 'product', m, scores.flatMap(({ l, gain }) => programmeIdea(state, airline, m, { kind: 'seats', typeId, name: l.name, cabin: l.cabin }, (gain * odd.length) / Math.max(1, flying.length), Math.abs(base))), true);
      }
      continue;
    }
    for (const a of fleet) {
      if (refits <= 0) break;
      const status = layoutStatus(airline, a);
      // (No new seats for an aircraft without work: it may be sold.)
      if (status === 'standard' || a.refitAtCheck || !pairsOfAircraft(state, a.id).length) continue;
      const due = dueOf(state, world, a);
      const atCheck = !!due && due.next.due - state.time < WAIT_FOR_CHECK_DAYS * DAY;
      const ideas: ChoiceIdea[] = known.map(({ l, gain }) => {
        const truth = gain / Math.max(1, flying.length);
        const est = truth + gauss(`refit|${a.id}|${l.id}|${state.time}`) * sigma * 0.15 * Math.max(500, Math.abs(base) / Math.max(1, flying.length));
        const q = refitQuote(type, a.cabin, l.cabin);
        return {
          kind: atCheck ? 'refitAtCheck' : 'refitNow',
          target: `refit|${a.id}`,
          params: { registration: a.registration, layout: l.name, cabin: cabinCode(l.cabin), days: q.days, ...(due ? { due: new Date(Date.UTC(1950, 0, 1) + due.next.due * 60_000).toISOString().slice(0, 10) } : {}) },
          command: { type: 'AssignLayout', airlineId: airline.id, payload: { aircraftId: a.id, layoutId: l.id, when: atCheck ? 'atCheck' : 'now' } },
          forecastUsd: Math.round(est),
          actualUsd: Math.round(truth),
          memo: { low: Math.round(est * 0.6), high: Math.round(est * 1.4), cashNowUsd: atCheck ? 0 : q.costUsd, startAt: atCheck && due ? due.next.due : state.time + (q.days + 1) * DAY, facts: { cabin: cabinCode(l.cabin), seats: totalSeats(l.cabin), refitUsd: q.costUsd, days: atCheck ? 0 : q.days } },
        };
      });
      proposeChoice(state, world, airline, 'product', m, ideas, true);
      refits--;
    }
  }
}

/** A cabin programme as a proposal (none if it can't be signed): the gain a week less the write-off. */
function programmeIdea(state: GameState, airline: Airline, m: Manager, draft: ProgrammeDraft, gainUsd: number, size: number, extra: Record<string, string | number> = {}): ChoiceIdea[] {
  const plan = planProgramme(state, airline, draft);
  if ('error' in plan) return [];
  // One or two aircraft don't carry the engineering and approval (2026-12-27: one-aircraft airlines ordered programmes).
  if (plan.aircraft.length < PROGRAMME_FLEET[draft.kind]) return [];
  // Nobody orders seats with the last of the cash.
  if (convert(money(plan.upfrontUsd, 'USD'), airline.currency, state.fx).amount > airline.cash.amount * 0.25) return [];
  const sigma = noiseOf(m);
  const what = draft.kind === 'seats' ? cabinCode(draft.cabin!) : `${draft.wifi}|${draft.ife}|${draft.supplier ?? ''}`;
  const truth = gainUsd - plan.budgetUsd / (PROGRAMME_YEARS * 52);
  const est = truth + gauss(`programme|${airline.id}|${draft.typeId}|${what}|${state.time}`) * sigma * 0.15 * Math.max(1000, size * 0.1);
  if (est <= 0) return [];
  const type = getAircraftType(draft.typeId);
  return [{
    kind: draft.kind === 'seats' ? 'cabinProgramme' : 'wifiProgramme',
    target: `programme|${draft.kind}|${draft.typeId}`,
    params: { type: type.name, count: plan.aircraft.length, months: plan.designMonths + plan.approvalMonths, first: plan.firstAt, ...(draft.kind === 'seats' ? { cabin: what, name: draft.name ?? what, seats: draft.cabin!.map((s) => s.model).filter(Boolean).join(',') } : { wifi: draft.wifi ?? 'none', ife: draft.ife ?? 'none', supplier: draft.supplier ?? '' }), ...extra },
    command: { type: 'StartCabinProgramme', airlineId: airline.id, payload: draft },
    forecastUsd: Math.round(est),
    actualUsd: Math.round(truth),
    memo: { low: Math.round(est * 0.5), high: Math.round(est * 1.5), cashNowUsd: plan.upfrontUsd, startAt: plan.firstAt, facts: { count: plan.aircraft.length, refitAllUsd: plan.budgetUsd, days: plan.days, ...(draft.kind === 'seats' ? { cabin: what, seats: totalSeats(draft.cabin!) } : {}) } },
  }];
}

/** New seats are judged over this many years (cabins live 8 to 12). */
const PROGRAMME_YEARS = 8;
/** The head of product thinks about new seats for cabins at least this old, each type at most every two years. */
const NEW_SEATS_AGE = 7;
const BETTER: Partial<Record<SeatProduct, SeatProduct[]>> = { angled: ['flat'], flatClose: ['flat', 'door'], flat: ['door'], premium: ['cradle'] };

/** Better seats for a cabin: named seats of the same kind, or the next kind up, with as many rows. */
export function betterCabins(state: GameState, type: AircraftType, cabin: CabinLayout, lean: boolean): { cabin: CabinLayout }[] {
  const y = yearOf(state.time);
  const named = (product: SeatProduct) => SEAT_MODELS.filter((x) => x.product === product && x.from <= y).sort((a, b) => (b.comfort[1] + b.comfort[0]) / b.price - (a.comfort[1] + a.comfort[0]) / a.price)[0];
  const swap = (cls: CabinClass, product: SeatProduct): CabinLayout | null => {
    if (abreast(type, product) === 0) return null;
    const s = cabin.find((x) => x.cls === cls)!;
    const [lo, hi] = PRODUCTS[product].pitch;
    const model = named(product);
    const next = cabin.map((x) => (x.cls === cls ? { cls, product, pitch: Math.min(hi, Math.max(lo, x.pitch)), seats: rowsOf(type, s) * abreast(type, product), ...(model ? { model: model.id } : {}) } : cls === 'Y' && x.product === 'euro' && model ? { ...x, model: model.id } : { ...x }));
    const out = next.at(-1)!.cls === cls ? next : refillLast(type, next);
    return validateCabin(type, out) ? null : out;
  };
  const out: CabinLayout[] = [];
  for (const s of cabin) {
    if (s.product !== 'euro' && s.cls !== 'Y') for (const p of [s.product, ...(BETTER[s.product] ?? [])]) {
      const c = swap(s.cls, p);
      if (c) out.push(c);
    }
    if (s.cls === 'Y') for (const p of (lean ? ['slim'] : ['economy']) as SeatProduct[]) {
      const c = swap('Y', p);
      if (c) out.push(c);
    }
  }
  return out.filter((c) => JSON.stringify(c) !== JSON.stringify(cabin)).slice(0, 6).map((c) => ({ cabin: c }));
}

/** Once a quarter, one type whose cabins are getting old: would new seats earn more than they cost? */
export function newSeatsReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  if (airline.crisis || toDate(state.time).getUTCMonth() % 3 !== 0) return;
  const mg = airline.mgmt!;
  const byType = new Map<string, Aircraft[]>();
  for (const a of Object.values(state.aircraft)) if (a.airlineId === airline.id && a.status === 'active' && !isFreighter(getAircraftType(a.typeId)) && pairsOfAircraft(state, a.id).length) (byType.get(a.typeId) ?? byType.set(a.typeId, []).get(a.typeId)!).push(a);
  const next = [...byType].filter(([id, f]) => state.time - (mg.reviewed[`seats|${id}`] ?? -Infinity) >= 730 * DAY && !programmeFor(airline, id, 'seats') && f.reduce((n, a) => n + cabinAge(state, a), 0) / f.length >= NEW_SEATS_AGE).sort((a, b) => b[1].length - a[1].length)[0];
  if (!next) return;
  const [typeId, fleet] = next;
  mg.reviewed[`seats|${typeId}`] = state.time;
  const type = getAircraftType(typeId);
  const counts = new Map<string, { n: number; cabin: CabinLayout }>();
  for (const a of fleet) {
    const k = JSON.stringify(a.cabin);
    counts.set(k, { n: (counts.get(k)?.n ?? 0) + 1, cabin: a.cabin });
  }
  const now = [...counts.values()].sort((a, b) => b.n - a.n)[0]!.cabin;
  const routes = new Set(Object.values(state.flights).filter((p) => fleet.some((a) => a.id === p.aircraftId)).map((p) => p.routeId));
  const base = routesScore(state, world, routes);
  const m0 = effectiveModel(setupOf(airline).levers, setupOf(airline).model);
  const ideas: ChoiceIdea[] = [];
  for (const { cabin } of betterCabins(state, type, now, m0 === 'lowcost' || m0 === 'ultralowcost' || m0 === 'leisure')) {
    const saved = fleet.map((a) => ({ a, cabin: a.cabin, seats: a.seats, year: a.cabinYear }));
    let score: Score;
    try {
      for (const a of fleet) {
        a.cabin = cabin;
        a.seats = totalSeats(cabin);
        a.cabinYear = yearOf(state.time);
      }
      score = routesScore(state, world, routes);
    } finally {
      for (const s of saved) {
        s.a.cabin = s.cabin;
        s.a.seats = s.seats;
        if (s.year === undefined) delete s.a.cabinYear;
        else s.a.cabinYear = s.year;
      }
    }
    const changed = cabin.find((s) => { const o = now.find((x) => x.cls === s.cls); return o?.product !== s.product || o?.model !== s.model; });
    ideas.push(...programmeIdea(state, airline, m, { kind: 'seats', typeId, name: `${type.name} ${cabinCode(cabin)}`.slice(0, 30), cabin }, score.usd - base.usd, Math.abs(base.usd), changed ? { cls: changed.cls, product: changed.product } : {}));
  }
  proposeChoice(state, world, airline, 'product', m, ideas, true);
}

// ─── Onboard product (2026-12-13) ────────────────────────────────────────────────

/** The result of some routes incl. what the brand is worth, and what a direction adds to it in the head's eyes. */
type Score = { usd: number; lean: number };
/** Weekly result (USD) of routes, optionally with every aircraft of a fleet given this hardware, plus what it does to
 * the brand once passengers' ratings have worked through (2026-12-19). */
export function routesScore(state: GameState, world: EngineWorld, routeIds: Iterable<string>, fleet: Aircraft[] = [], hw?: Hardware): Score {
  const saved = fleet.map((a) => ({ a, onboard: a.onboard }));
  if (hw) for (const a of fleet) a.onboard = hw;
  let sum = 0;
  let pax = 0;
  let rating = 0;
  try {
    for (const id of routeIds) {
      const r = state.routes[id];
      if (!r || r.charter || r.freight) continue;
      const o = routeOutlook(state, world, r);
      sum += o?.result ?? 0;
      pax += o?.ratingPax ?? 0;
      rating += o?.ratingSum ?? 0;
    }
  } finally {
    for (const s of saved) {
      if (s.onboard) s.a.onboard = s.onboard;
      else delete s.a.onboard;
    }
  }
  const airline = state.airlines[state.routes[[...routeIds][0] ?? '']?.airlineId ?? ''];
  if (!airline || pax <= 0) return { usd: sum, lean: 0 };
  const all = weeklyPax(state, airline);
  // Brand points: the average rating of these passengers, weighted by their share of the airline's passengers.
  const brand = all > 0 ? (rating / pax) * (pax / all) * brandPointUsd(state, world, airline) * BRAND_SETTLES : 0;
  // Told to better the product or to save on it: the brand counts for more or less than it is worth (directions, 2026-12-24).
  return { usd: sum + brand, lean: brand * (leant(airline, 'product', 1, { premium: LEAN.premium, save: LEAN.save }) - 1) };
}

// ─── The brand (2026-12-19) ──────────────────────────────────────────────────────

/** Share of a lasting brand change counted in a week's sums (it takes about a year to work through). */
export const BRAND_SETTLES = 0.75;
/** A cabin older than this many years is worth refurbishing (most airlines: every 10–15 years, often with a D-check). */
const REFURBISH_AGE = 15;
/** Refurbished cabins are written off over this many years. */
const REFURBISH_YEARS = 10;
/** The head of product warns when the brand fell this many points in a quarter. */
const BRAND_FALL = 1.5;

/** Passengers last week (the airline's own flights). */
export function weeklyPax(state: GameState, airline: Airline): number {
  const w = state.finance[airline.id]?.history.at(-1);
  return w ? Object.values(w.routes).reduce((n, s) => n + s.pax, 0) : 0;
}

const pointCache = new Map<string, number>();
/** What one point of brand reputation is worth a week (USD): all routes with the brand two points higher, halved. */
export function brandPointUsd(state: GameState, world: EngineWorld, airline: Airline): number {
  // Worked out once every four weeks (it values every route twice; revenue reviews ask for it weekly).
  const key = `${state.seed}|${airline.id}|${Math.floor(state.time / (28 * 1440))}`;
  const hit = pointCache.get(key);
  if (hit !== undefined) return hit;
  const rep = state.reputation[airline.id];
  let value = 0;
  if (rep) {
    const routes = Object.values(state.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight);
    const sum = () => routes.reduce((n, r) => n + (routeOutlook(state, world, r)?.result ?? 0), 0);
    const base = sum();
    rep.score += 2;
    try {
      value = Math.max(0, (sum() - base) / 2);
    } finally {
      rep.score -= 2;
    }
  }
  if (pointCache.size > 200) pointCache.clear();
  pointCache.set(key, value);
  return value;
}

/** Years since an aircraft's cabin was new or refurbished. */
const cabinAge = (state: GameState, a: Aircraft) => Math.max(0, yearOf(state.time) - Math.max(a.builtYear, a.cabinYear ?? a.builtYear));

/** What pulls the brand down most: the rating parts of last week's passengers, worst first (points per passenger). */
export function brandDrags(state: GameState, airline: Airline): { part: string; points: number }[] {
  const rep = state.reputation[airline.id];
  if (!rep) return [];
  let pax = 0;
  const parts: Record<string, number> = { product: 0, age: 0, value: 0, crowd: 0, disruption: 0, ground: 0 };
  for (const e of Object.values(rep.lastWeek)) {
    if (!e) continue;
    pax += e.pax;
    parts.product! += e.product;
    parts.age! += e.age;
    parts.value! += e.value;
    parts.crowd! += e.crowd;
    parts.disruption! += e.disruption ?? 0;
    parts.ground! += e.ground ?? 0;
  }
  if (pax <= 0) return [];
  return Object.entries(parts).map(([part, v]) => ({ part, points: Math.round((v / pax) * 10) / 10 })).sort((x, y) => x.points - y.points);
}

/**
 * The brand review (monthly with the product review): a warning when the brand has fallen, naming what pulls it down;
 * and once a quarter cabin refurbishments for aircraft whose cabins look tired, done with their next heavy checks.
 */
export function brandReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const rep = state.reputation[airline.id];
  if (!rep) return;
  const then = rep.history.at(-14);
  const mg = airline.mgmt!;
  if (then && then.score - rep.score >= BRAND_FALL && state.time - (mg.reviewed.brandWarned ?? -Infinity) >= 85 * DAY) {
    mg.reviewed.brandWarned = state.time;
    const drags = brandDrags(state, airline).filter((d) => d.points < 0).slice(0, 2);
    postMessage(state, { airlineId: airline.id, kind: 'brandFalling', level: 'caution', params: { from: Math.round(then.score * 10) / 10, to: Math.round(rep.score * 10) / 10, drags: drags.map((d) => d.part).join(','), points: drags.map((d) => d.points).join(',') } });
  }
  if (toDate(state.time).getUTCMonth() % 3 !== 1) return;
  const flying = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'active' && !isFreighter(getAircraftType(a.typeId)) && pairsOfAircraft(state, a.id).length);
  if (!flying.length) return;
  const point = brandPointUsd(state, world, airline);
  const sigma = noiseOf(m);
  const byType = new Map<string, Aircraft[]>();
  for (const a of flying) if (cabinAge(state, a) >= REFURBISH_AGE && !a.refurbishAtCheck && !a.refitAtCheck && !programmeFor(airline, a.typeId, 'seats')) (byType.get(a.typeId) ?? byType.set(a.typeId, []).get(a.typeId)!).push(a);
  for (const [typeId, tired] of byType) {
    const type = getAircraftType(typeId);
    // Each tired aircraft's passengers rate the cabin as new again; their share of all passengers moves the brand.
    const gain = tired.reduce((n, a) => n + 2 - cabinAgePoints(cabinAge(state, a)), 0) / flying.length;
    const truth0 = gain * point * BRAND_SETTLES;
    const costUsd = tired.reduce((n, a) => n + refurbishQuote(type, a.cabin, priceLevelAt(state.time)).costUsd, 0);
    const truth = truth0 - costUsd / (REFURBISH_YEARS * 52);
    const est = truth + gauss(`refurbish|${airline.id}|${typeId}|${state.time}`) * sigma * 0.2 * Math.max(1000, truth0);
    if (est < SERVICE_MIN_USD) continue;
    proposeChoice(state, world, airline, 'product', m, [{
      kind: 'refurbish',
      target: `refurbish|${typeId}`,
      params: { type: type.name, count: tired.length, age: Math.round(tired.reduce((n, a) => n + cabinAge(state, a), 0) / tired.length) },
      command: { type: 'ApplyPlan', airlineId: airline.id, payload: { commands: tired.map((a) => ({ type: 'RefurbishCabin', airlineId: airline.id, payload: { aircraftId: a.id, when: 'atCheck' } }) as Command) } },
      forecastUsd: Math.round(est),
      actualUsd: Math.round(truth),
      memo: { low: Math.round(est * 0.6), high: Math.round(est * 1.4), cashNowUsd: 0, startAt: state.time, facts: { count: tired.length, refitAllUsd: Math.round(costUsd), brandPoints: Math.round(gain * 10) / 10, pointWeekUsd: Math.round(point) } },
    }], true);
  }
}

const sameHw = (x: Hardware, y: Hardware) => x.wifi === y.wifi && x.ife === y.ife;

/** Twice a year (January, July): Wi-Fi and entertainment per aircraft type, fitted with the next heavy checks. */
function hardwareReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager, byType: Map<string, Aircraft[]>): void {
  const sigma = noiseOf(m);
  const kind = productKind(airline);
  const y = toDate(state.time).getUTCFullYear();
  for (const [typeId, fleet] of byType) {
    const flying = fleet.filter((a) => pairsOfAircraft(state, a.id).length);
    if (!flying.length) continue;
    const type = getAircraftType(typeId);
    const now = hardwareOf(flying[0]!, kind, y);
    // Already decided and waiting for the next heavy check: nothing to decide again (2026-12-24: Wi-Fi for the same two
    // aircraft was proposed every four months).
    if (fleet.some((a) => a.onboardAtCheck) || programmeFor(airline, typeId, 'wifi')) continue;
    const routes = new Set(Object.values(state.flights).filter((p) => flying.some((a) => a.id === p.aircraftId)).map((p) => p.routeId));
    const base = routesScore(state, world, routes);
    // Wi-Fi and entertainment are decided together, and stand for two years; aircraft that joined since get the same.
    const has = fleet.map((a) => hardwareOf(a, kind, y));
    const done = settled(airline, `hardware|${typeId}`, state.time, SETTLED_WEEKS.equipment);
    if (done && has.every((h) => sameHw(h, now))) continue;
    const screens: Hardware['ife'][] = type.category === 'widebody' ? [...new Set([now.ife, 'stream', 'seatback'] as const)] : ['none', 'stream'];
    const wanted: Pick<Hardware, 'wifi' | 'ife'>[] = (['none', 'paid', 'free'] as const).flatMap((wifi) => screens.map((ife) => ({ wifi, ife }))).filter((w) => !done || has.some((h) => h.wifi === w.wifi && h.ife === w.ife));
    const ideas: ChoiceIdea[] = [];
    for (const w of wanted) {
      if (fitProblem(state, flying[0]!, w)) continue;
      const hw = targetHardware(state, airline, flying[0]!, w);
      const change = fleet.filter((_, i) => !sameHw(hw, has[i]!));
      if (!change.length) continue;
      const fitUsd = fleet.reduce((n, a) => n + fitQuote(state, airline, a, targetHardware(state, airline, a, w)).costUsd, 0);
      const feesWeek = fleet.reduce((n, a) => {
        const was = a.onboard;
        a.onboard = targetHardware(state, airline, a, w);
        const after = onboardFeesPerDayUsd(state, airline, a);
        if (was) a.onboard = was;
        else delete a.onboard;
        return n + (after - onboardFeesPerDayUsd(state, airline, a)) * 7;
      }, 0);
      const score = routesScore(state, world, routes, flying, hw);
      const pull = score.lean - base.lean;
      const truth = score.usd - base.usd - feesWeek - fitUsd / (ONBOARD_YEARS * 52);
      const est = truth + gauss(`onboard|${airline.id}|${typeId}|${w.wifi}|${w.ife}|${state.time}`) * sigma * 0.15 * Math.max(1000, Math.abs(base.usd) * 0.05);
      // New to the airline on this type: a programme with approval and a first aircraft (2026-12-26).
      if (wifiNeedsProgramme(state, airline, flying[0]!, hw)) {
        const supplier = suppliersIn(y).filter((x) => x.tech === hw.tech).sort((a, b) => a.price - b.price || a.months - b.months)[0];
        ideas.push(...programmeIdea(state, airline, m, { kind: 'wifi', typeId, wifi: w.wifi, ife: w.ife, ...(supplier ? { supplier: supplier.id } : {}) }, score.usd - base.usd - feesWeek + pull, Math.abs(base.usd)).map((i) => ({ ...i, target: `onboard|${typeId}` })));
        continue;
      }
      if (est + pull < SERVICE_MIN_USD) continue;
      ideas.push({
        rank: est + pull,
        kind: 'onboardFit',
        target: `onboard|${typeId}`,
        params: { type: type.name, aircraft: change.length, wifi: w.wifi, ife: w.ife },
        command: { type: 'ApplyPlan', airlineId: airline.id, payload: { commands: change.map((a) => ({ type: 'SetOnboard', airlineId: airline.id, payload: { aircraftId: a.id, wifi: w.wifi, ife: w.ife, when: 'atCheck' } })) } },
        forecastUsd: Math.round(est),
        actualUsd: Math.round(truth),
        memo: { low: Math.round(est * 0.6), high: Math.round(est * 1.4), cashNowUsd: 0, startAt: state.time, facts: { fitAllUsd: Math.round(fitUsd), feesYearUsd: Math.round(feesWeek * 52) } },
      });
    }
    proposeChoice(state, world, airline, 'product', m, ideas, true);
  }
}

/** Twice a year (April, October): meals for one class and flight length at a time, one step up or down. */
function serviceReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const sigma = noiseOf(m);
  const ctx = onboardOf(state, airline).onboard;
  if (!ctx) return;
  // Routes by flight length and the classes flown on them.
  const byBand = new Map<Band, Set<string>>();
  const classes = new Set<CabinClass>();
  for (const r of Object.values(state.routes)) {
    if (r.airlineId !== airline.id || r.charter || r.freight) continue;
    const a = world.airportById.get(r.originId ?? airline.hubId);
    const b = world.airportById.get(r.destinationId);
    if (!a || !b) continue;
    const band = bandOf(distanceKm(a, b));
    (byBand.get(band) ?? byBand.set(band, new Set()).get(band)!).add(r.id);
  }
  for (const a of Object.values(state.aircraft)) if (a.airlineId === airline.id) for (const s of a.cabin) if (s.seats > 0) classes.add(s.cls);
  const combos: [CabinClass, Band][] = [];
  for (const cls of ['Y', 'W', 'J', 'F'] as const) if (classes.has(cls) && !(cls === 'Y' && ctx.cateringPaid)) for (const band of BANDS) if (byBand.has(band)) combos.push([cls, band]);
  if (!combos.length) return;
  // One class and flight length per review, in turn.
  const reviews = (airline.mgmt!.serviceReviews ?? 0) % combos.length;
  airline.mgmt!.serviceReviews = reviews + 1;
  const [cls, band] = combos[reviews]!;
  if (settled(airline, mealKey(cls, band), state.time)) return;
  const routes = byBand.get(band)!;
  const now = ctx.meal(cls, band);
  const at = MEAL_LEVELS.indexOf(now);
  const base = routesScore(state, world, routes);
  const ideas: ChoiceIdea[] = [];
  const s = (airline.service ??= {});
  const was = s.meals?.[cls]?.[band];
  for (const step of [-1, 1]) {
    const meal = MEAL_LEVELS[at + step];
    if (!meal || (cls !== 'Y' && meal === 'bob')) continue;
    // Below what passengers expect on long flights hurts the brand for years (reviews, the rating), which a week's
    // forecast on full flights can't show: the head of product doesn't go there (2026-12-13 play-test); nor in business
    // and first class on any flight (2026-12-27: a snack in business from New York to Los Angeles).
    if ((band === 'long' || cls === 'J' || cls === 'F') && step < 0 && at + step < MEAL_LEVELS.indexOf(typicalMeal(ctx.kind, ctx.cateringPaid, cls, band))) continue;
    ((s.meals ??= {})[cls] ??= {})[band] = meal;
    const score = routesScore(state, world, routes);
    const pull = score.lean - base.lean;
    const truth = score.usd - base.usd;
    const est = truth + gauss(`service|${airline.id}|${cls}|${band}|${meal}|${state.time}`) * sigma * 0.2 * Math.max(1000, Math.abs(truth));
    if (truth !== 0 && est + pull >= SERVICE_MIN_USD)
      ideas.push({
        rank: est + pull,
        kind: 'serviceChange',
        target: `service|${cls}|${band}`,
        params: { cls, band, from: now, to: meal },
        command: { type: 'SetService', airlineId: airline.id, payload: { cls, band, meal } },
        forecastUsd: Math.round(est),
        actualUsd: Math.round(truth),
        memo: { low: Math.round(est * 0.6), high: Math.round(est * 1.4), cashNowUsd: 0, startAt: state.time, facts: { routes: routes.size } },
      });
  }
  if (was) s.meals![cls]![band] = was;
  else {
    delete s.meals?.[cls]?.[band];
    if (s.meals?.[cls] && !Object.keys(s.meals[cls]!).length) delete s.meals[cls];
  }
  proposeChoice(state, world, airline, 'product', m, ideas, true);
}

/** A change of service must be worth at least this much a week (USD). */
const SERVICE_MIN_USD = 500;
/** Weeks before the head of product looks at a route's own product again. */
const ROUTE_SERVICE_WEEKS = 16;
/** A route's own product must be worth at least this much a week (USD) to be proposed. */
const ROUTE_SERVICE_MIN_USD = 300;

/**
 * A route's own product (2026-12-22): on the busiest routes, a meal one step better or simpler for one class than the
 * route has now (e.g. a hot meal in business on a busy business route, a snack instead of a meal on a holiday route),
 * valued on that route alone (passengers' choice, catering, rating).
 */
export function routeServiceReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const sigma = noiseOf(m);
  const ctx = onboardOf(state, airline).onboard;
  if (!ctx) return;
  const mg = airline.mgmt!;
  const history = state.finance[airline.id]?.history ?? [];
  const last = history[history.length - 1];
  if (!last) return;
  const routes = Object.values(state.routes)
    .filter((r) => r.airlineId === airline.id && !r.charter && !r.freight && last.routes[r.id] && !settled(airline, `route|${r.id}`, state.time) && state.time - (mg.reviewed[`rs|${r.id}`] ?? -Infinity) >= ROUTE_SERVICE_WEEKS * 7 * DAY)
    .sort((a, b) => (last.routes[b.id]?.pax ?? 0) - (last.routes[a.id]?.pax ?? 0))
    .slice(0, looks(m, 2 + m.skill));
  for (const r of routes) {
    mg.reviewed[`rs|${r.id}`] = state.time;
    const stats = last.routes[r.id]!;
    const band = bandOf(r.distanceKm);
    const classes = (['F', 'J', 'W', 'Y'] as const).filter((c) => (stats.classes?.[c]?.pax ?? 0) > 0 && !(c === 'Y' && ctx.cateringPaid));
    if (!classes.length) continue;
    const route = ctx.forRoute?.(r.originId ?? airline.hubId, r.destinationId) ?? ctx;
    const base = routesScore(state, world, [r.id]);
    const saved = r.service;
    const ideas: ChoiceIdea[] = [];
    try {
      for (const cls of classes) {
        const now = route.meal(cls, band);
        const at = MEAL_LEVELS.indexOf(now);
        for (const step of [-1, 1]) {
          const meal = MEAL_LEVELS[at + step];
          if (!meal || (cls !== 'Y' && meal === 'bob')) continue;
          // Not below what passengers expect on long flights (see serviceReview).
          if ((band === 'long' || cls === 'J' || cls === 'F') && step < 0 && at + step < MEAL_LEVELS.indexOf(typicalMeal(ctx.kind, ctx.cateringPaid, cls, band))) continue;
          r.service = { ...saved, meals: { ...(saved?.meals ?? {}), [cls]: meal } };
          const score = routesScore(state, world, [r.id]);
          const pull = score.lean - base.lean;
          const truth = score.usd - base.usd;
          const est = truth + gauss(`routeService|${r.id}|${cls}|${meal}|${state.time}`) * sigma * 0.2 * Math.max(1000, Math.abs(truth));
          if (truth === 0 || est + pull < ROUTE_SERVICE_MIN_USD) continue;
          ideas.push({
            rank: est + pull,
            kind: 'routeService',
            target: `routeService|${r.id}`,
            params: { route: `${world.airportById.get(r.originId ?? airline.hubId)?.iata ?? r.originId}–${world.airportById.get(r.destinationId)?.iata ?? r.destinationId}`, cls, from: now, to: meal },
            command: { type: 'SetRouteService', airlineId: airline.id, payload: { routeId: r.id, cls, meal } },
            forecastUsd: Math.round(est),
            actualUsd: Math.round(truth),
            memo: { low: Math.round(est * 0.6), high: Math.round(est * 1.4), cashNowUsd: 0, startAt: state.time, facts: { pax: stats.pax } },
          });
        }
      }
    } finally {
      if (saved) r.service = saved;
      else delete r.service;
    }
    if (ideas.length) proposeChoice(state, world, airline, 'product', m, ideas, true);
  }
}

/**
 * Ground and travel extras and paid extras on board (2026-12-22): a few extras for one class each, in turn (2 + half
 * the head's stars); every other mode is tried on the busiest routes (up to 12, scaled up to all passengers), and the
 * best changes that pay are proposed as a choice.
 */
export function groundReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const sigma = noiseOf(m);
  const ctx = onboardOf(state, airline).onboard;
  if (!ctx) return;
  const history = state.finance[airline.id]?.history ?? [];
  const last = history[history.length - 1];
  if (!last) return;
  // Classes somebody flew in last week (a leased aircraft may still have its last airline's business class).
  const classes = new Set<CabinClass>();
  for (const r of Object.values(last.routes)) for (const cls of ['F', 'J', 'W', 'Y'] as const) if ((r.classes?.[cls]?.pax ?? 0) >= 1) classes.add(cls);
  type Combo = { kind: 'ground'; extra: GroundExtra; cls: CabinClass } | { kind: 'sale'; extra: SaleExtra; cls: CabinClass };
  // Extras the player set apart for long flights (named products, 2026-12-26) are left as they are.
  const combos: Combo[] = [];
  for (const extra of GROUND_EXTRAS) for (const cls of ['F', 'J', 'W', 'Y'] as const) if (classes.has(cls) && !airline.service?.long?.ground?.[extra]?.[cls] && groundModes(extra, cls).length > 1) combos.push({ kind: 'ground', extra, cls });
  for (const extra of SALE_EXTRAS)
    for (const cls of ['F', 'J', 'W', 'Y'] as const) if (classes.has(cls) && !airline.service?.long?.extras?.[extra]?.[cls] && extraAvailable(extra, ctx.year) && saleModes(extra, cls, ctx.seatsPaid).length > 1) combos.push({ kind: 'sale', extra, cls });
  if (!combos.length) return;
  const all = Object.values(state.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight && last.routes[r.id]);
  const busiest = [...all].sort((a, b) => (last.routes[b.id]?.pax ?? 0) - (last.routes[a.id]?.pax ?? 0)).slice(0, 12);
  if (!busiest.length) return;
  const paxAll = all.reduce((n, r) => n + (last.routes[r.id]?.pax ?? 0), 0);
  const paxSome = busiest.reduce((n, r) => n + (last.routes[r.id]?.pax ?? 0), 0);
  const scale = paxSome > 0 ? paxAll / paxSome : 1;
  const ids = busiest.map((r) => r.id);
  const mg = airline.mgmt!;
  const base = routesScore(state, world, ids);
  const service = (airline.service ??= {});
  const ideas: ChoiceIdea[] = [];
  const rounds = Math.min(combos.length, looks(m, 2 + Math.floor(m.skill / 2)));
  for (let i = 0; i < rounds; i++) {
    const turn = (mg.groundReviews ?? 0) % combos.length;
    mg.groundReviews = turn + 1;
    const c = combos[turn]!;
    if (settled(airline, `${c.kind === 'ground' ? 'ground' : 'extra'}|${c.extra}|${c.cls}`, state.time)) continue;
    const bag = c.kind === 'ground' ? ((service.ground ??= {})[c.extra] ??= {}) : ((service.extras ??= {})[c.extra] ??= {});
    const had = bag[c.cls];
    const now = c.kind === 'ground' ? ctx.ground(c.cls, c.extra) : ctx.extra(c.cls, c.extra);
    const modes: readonly string[] = c.kind === 'ground' ? groundModes(c.extra, c.cls) : saleModes(c.extra, c.cls, ctx.seatsPaid);
    let best: ChoiceIdea | null = null;
    try {
      for (const mode of modes) {
        if (mode === now) continue;
        (bag as Record<string, string>)[c.cls] = mode;
        const score = routesScore(state, world, ids);
        const pull = (score.lean - base.lean) * scale;
        const truth = (score.usd - base.usd) * scale;
        const est = truth + gauss(`${c.kind}|${airline.id}|${c.extra}|${c.cls}|${mode}|${state.time}`) * sigma * 0.2 * Math.max(1000, Math.abs(truth));
        if (truth === 0 || est + pull < SERVICE_MIN_USD || (best && est + pull <= (best.rank ?? 0))) continue;
        best = {
          rank: est + pull,
          kind: c.kind === 'ground' ? 'groundChange' : 'extraChange',
          target: `${c.kind}|${c.extra}|${c.cls}`,
          params: { extra: c.extra, cls: c.cls, from: now, to: mode },
          command: c.kind === 'ground' ? { type: 'SetGround', airlineId: airline.id, payload: { extra: c.extra, cls: c.cls, mode: mode as GroundMode } } : { type: 'SetExtra', airlineId: airline.id, payload: { extra: c.extra, cls: c.cls, mode: mode as SaleMode } },
          forecastUsd: Math.round(est),
          actualUsd: Math.round(truth),
          memo: { low: Math.round(est * 0.6), high: Math.round(est * 1.4), cashNowUsd: 0, startAt: state.time, facts: { routes: all.length } },
        };
      }
    } finally {
      if (best) ideas.push(best);
      if (had) (bag as Record<string, string>)[c.cls] = had;
      else delete bag[c.cls];
    }
  }
  for (const key of ['ground', 'extras'] as const) {
    const g = service[key] as Record<string, Record<string, string>> | undefined;
    if (!g) continue;
    for (const e of Object.keys(g)) if (!Object.keys(g[e]!).length) delete g[e];
    if (!Object.keys(g).length) delete service[key];
  }
  if (!Object.keys(service).length) delete airline.service;
  // Different extras can all be taken (not exclusive); each option is one change.
  if (ideas.length) proposeChoice(state, world, airline, 'product', m, ideas, false);
}

/** The onboard part of the head of product's monthly review. */
export function onboardReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const month = toDate(state.time).getUTCMonth();
  // Hardware every four months, the service menu in the other months (was twice a year each until 2026-12-13: the
  // owner hardly ever saw the head of product's onboard advice).
  if (month % 4 === 0) {
    const byType = new Map<string, Aircraft[]>();
    for (const a of Object.values(state.aircraft)) if (a.airlineId === airline.id && a.status === 'active' && !isFreighter(getAircraftType(a.typeId))) (byType.get(a.typeId) ?? byType.set(a.typeId, []).get(a.typeId)!).push(a);
    hardwareReview(state, world, airline, m, byType);
  }
  // Routes' own products in February, June and October (2026-12-22), the airline's menu in the other months.
  else if (month % 4 === 1) routeServiceReview(state, world, airline, m);
  // Ground and travel extras and paid extras on board in April, August and December (2026-12-22).
  else if (month % 4 === 3) groundReview(state, world, airline, m);
  else serviceReview(state, world, airline, m);
}
