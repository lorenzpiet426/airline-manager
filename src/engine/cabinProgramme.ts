// Cabin programmes (2026-12-26): how airlines really change seats or Wi-Fi. A new seat is chosen from a maker, designed
// and ordered; it must be approved on each aircraft type; one aircraft gets it first and is tried out for a few weeks;
// then the fleet follows one by one in hangar lines (or with the heavy checks). It takes one to four years, has a
// budget, and is often late. Moving rows, economy seats, or a cabin or Wi-Fi the airline flies on the type already
// need no programme.
import { getAircraftType, isFreighter, type AircraftType } from '../data/aircraft';
import { ONBOARD_YEARS, WIFI, type IfeLevel, type WifiLevel } from '../data/onboard';
import { CABIN_PROGRAMME as C, FINISH, seatModelById, WIFI_SUPPLIERS, type WifiSupplier } from '../data/seatModels';
import { cabinCode, cleanSection, REFIT_DEPRECIATION_YEARS, refitQuote, seatKey, seatPriceUsd, totalSeats, validateCabin, type CabinError } from './cabins';
import { acmiContractOf } from './charter';
import { fitProblem, fitQuote, hardwareOf, productKind, type Hardware, type OnboardError } from './onboard';
import { book, postMessage, schedule } from './core';
import { priceLevelAt } from './era';
import { bookPnl } from './fleet';
import { unit } from './hash';
import { convert, money } from './money';
import { headAt } from './posts';
import { grounded, pairsOfAircraft } from './schedule';
import type { Aircraft, Airline, CabinLayout, CabinProgramme, CabinSection, GameState } from './state';
import { addMonths, MINUTES_PER_DAY, startOfDay, toDate, yearOf, type SimTime } from './time';

const DAY = MINUTES_PER_DAY;
/** An aircraft leaving within this many days isn't worth new seats. */
const LEAVES_WITHIN = 365;

export type CabinProgrammeError = CabinError | OnboardError | 'airlineUnknown' | 'wrongType' | 'programmeRunning' | 'tooManyProgrammes' | 'programmeUnknown' | 'cabinUnchanged' | 'seatNotSold' | 'noAircraft' | 'allLeaving';

export interface ProgrammeDraft {
  kind: 'seats' | 'wifi';
  typeId: string;
  name?: string;
  cabin?: CabinLayout;
  wifi?: WifiLevel;
  ife?: IfeLevel;
  supplier?: string;
  rollout?: 'lines' | 'checks';
  lines?: number;
  restSummer?: boolean;
  /** Only these aircraft (absent: all of the type, also ones arriving later). */
  aircraftIds?: string[];
}

export const running = (p: CabinProgramme): boolean => p.stage !== 'done' && p.stage !== 'stopped';
export const programmesOf = (airline: Airline | undefined): CabinProgramme[] => airline?.cabinProgrammes ?? [];
export const programmeFor = (airline: Airline | undefined, typeId: string, kind: 'seats' | 'wifi'): CabinProgramme | undefined => programmesOf(airline).find((p) => running(p) && p.typeId === typeId && p.kind === kind);

// ─── What needs a programme ──────────────────────────────────────────────────────

/** Seats the airline may fit to a type at once: plain economy, whatever it flies on the type, and approved programmes. */
function approvedSeats(state: GameState, airline: Airline, typeId: string): Set<string> {
  const out = new Set<string>(['economy']);
  for (const a of Object.values(state.aircraft)) if (a.airlineId === airline.id && a.typeId === typeId && a.status === 'active') for (const s of a.cabin) out.add(seatKey(s));
  for (const p of programmesOf(airline)) {
    const seats = (p.cabin ?? []).map(seatKey);
    if (p.typeId !== typeId || p.kind !== 'seats') continue;
    if (p.stage === 'rollout' || p.stage === 'done') seats.forEach((k) => out.add(k));
    // On trial on the first aircraft: not approved for the others yet.
    if (p.stage === 'first') seats.filter((k) => k !== 'economy' && !flownBesides(state, airline, typeId, k, p.done)).forEach((k) => out.delete(k));
  }
  return out;
}
const flownBesides = (state: GameState, airline: Airline, typeId: string, key: string, ids: string[]) =>
  Object.values(state.aircraft).some((a) => a.airlineId === airline.id && a.typeId === typeId && a.status === 'active' && !ids.includes(a.id) && a.cabin.some((s) => seatKey(s) === key));

/** The classes whose seats this airline has never flown on the type: they need a cabin programme first. */
export function unapprovedSeats(state: GameState, airline: Airline, typeId: string, cabin: CabinLayout): CabinSection[] {
  const ok = approvedSeats(state, airline, typeId);
  return cabin.filter((s) => s.seats > 0 && !ok.has(seatKey(s)));
}

/** Wi-Fi or seat-back screens new to the airline on this type need a programme too (streaming boxes don't). */
export function wifiNeedsProgramme(state: GameState, airline: Airline, a: Aircraft, wanted: Hardware): boolean {
  if (a.status === 'delivering') return false;
  const kind = productKind(airline);
  const y = yearOf(state.time);
  const have = hardwareOf(a, kind, y);
  const newWifi = wanted.wifi !== 'none' && (have.wifi === 'none' || have.tech !== wanted.tech);
  const newScreens = wanted.ife === 'seatback' && have.ife !== 'seatback';
  if (!newWifi && !newScreens) return false;
  const ok = (test: (h: Hardware) => boolean) =>
    Object.values(state.aircraft).some((x) => x.airlineId === airline.id && x.typeId === a.typeId && x.status === 'active' && test(hardwareOf(x, kind, y))) &&
    !programmesOf(airline).some((p) => p.stage === 'first' && p.kind === 'wifi' && p.typeId === a.typeId);
  return (newWifi && !ok((h) => h.wifi !== 'none' && h.tech === wanted.tech)) || (newScreens && !ok((h) => h.ife === 'seatback'));
}

// ─── Plan: time, budget, end ─────────────────────────────────────────────────────

/** Months a maker's customers wait for a place in production now (new every quarter, different in every game). */
export function makerQueue(state: GameState, maker: string, time: SimTime = state.time): number {
  const d = toDate(time);
  return Math.round(unit(`maker|${state.seed}|${maker}|${d.getUTCFullYear()}|${Math.floor(d.getUTCMonth() / 3)}`) * C.queueMonths);
}

export const supplierOf = (id: string | undefined): WifiSupplier | undefined => WIFI_SUPPLIERS.find((s) => s.id === id);
export const suppliersIn = (y: number): WifiSupplier[] => WIFI_SUPPLIERS.filter((s) => s.from <= y);

const isPremium = (s: Pick<CabinSection, 'cls' | 'product'>) => s.cls !== 'Y' && s.product !== 'euro';
type Complexity = 'economy' | 'premium' | 'wifi' | 'screens';

/** What one aircraft of the programme costs (US$ of the day, deposit included) and how many days it is away. */
export function aircraftQuote(state: GameState, airline: Airline, p: Pick<CabinProgramme, 'kind' | 'cabin' | 'hardware' | 'supplier'>, a: Aircraft): { costUsd: number; days: number } {
  const lv = priceLevelAt(state.time);
  if (p.kind === 'seats') return refitQuote(getAircraftType(a.typeId), a.cabin, p.cabin!, lv);
  const hw = p.hardware!;
  const type = getAircraftType(a.typeId);
  const have = hardwareOf(a, productKind(airline), yearOf(state.time));
  const s = supplierOf(p.supplier);
  let costUsd = 0;
  let days = 0;
  if (hw.wifi !== 'none' && hw.tech && (have.wifi === 'none' || have.tech !== hw.tech)) {
    costUsd += WIFI.install[type.category] * WIFI.techCost[hw.tech] * (s?.price ?? 1) * lv;
    days = s?.days ?? WIFI.shopDays;
  }
  const screens = fitQuote(state, airline, a, { ...have, ife: hw.ife });
  return { costUsd: Math.round(costUsd + screens.costUsd), days: Math.max(days, screens.days) };
}

/** Does the aircraft still need what the programme fits? */
function lacks(state: GameState, airline: Airline, p: Pick<CabinProgramme, 'kind' | 'cabin' | 'hardware'>, a: Aircraft): boolean {
  if (p.kind === 'seats') return JSON.stringify(a.cabin.map(cleanSection)) !== JSON.stringify(p.cabin);
  const h = hardwareOf(a, productKind(airline), yearOf(state.time));
  return h.wifi !== p.hardware!.wifi || h.ife !== p.hardware!.ife || (h.wifi !== 'none' && h.tech !== p.hardware!.tech);
}

/** Leaving soon (lease ending, being replaced): no new cabin. */
function leaving(state: GameState, a: Aircraft, by: SimTime): boolean {
  return (a.lease !== undefined && a.lease.endAt < by + LEAVES_WITHIN * DAY) || Object.values(state.aircraft).some((x) => x.plan?.replaces === a.id);
}

function candidatesFor(state: GameState, airline: Airline, p: Pick<CabinProgramme, 'kind' | 'cabin' | 'hardware' | 'typeId'>, ids: string[] | undefined, by: SimTime): Aircraft[] {
  return Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.typeId === p.typeId && a.status === 'active' && (ids ? ids.includes(a.id) : !leaving(state, a, by)) && lacks(state, airline, p, a));
}

export interface ProgrammePlan {
  aircraft: Aircraft[];
  /** Months of design and of approval + production (the slowest seat decides), and the makers' waiting list in it. */
  designMonths: number;
  approvalMonths: number;
  queueMonths: number;
  firstAt: SimTime;
  /** Days out of service per aircraft once it runs, and for the first one. */
  days: number;
  firstDays: number;
  /** About when the last aircraft is done (null: with the heavy checks, as they come due). */
  endAt: SimTime | null;
  engineeringUsd: number;
  aircraftUsd: number;
  upfrontUsd: number;
  budgetUsd: number;
  delayChance: number;
}

/** Everything the player (or the head of product) sees before signing. */
export function planProgramme(state: GameState, airline: Airline, d: ProgrammeDraft): ProgrammePlan | { error: CabinProgrammeError } {
  let type: AircraftType;
  try {
    type = getAircraftType(d.typeId);
  } catch {
    return { error: 'wrongType' };
  }
  if (isFreighter(type)) return { error: 'wrongType' };
  const y = yearOf(state.time);
  const lv = priceLevelAt(state.time);
  const slow = y >= C.slowFrom && y < C.slowUntil ? C.slowFactor : 1;
  let design = 0;
  let approval = 0;
  let queue = 0;
  let engineering = 0;
  let risk = 0;
  const part = (kind: Complexity, wait: number, finish: keyof typeof FINISH = 'catalogue') => {
    const f = FINISH[finish];
    design = Math.max(design, C.design[kind] + f.months / 3);
    const a = (C.approval[kind] + (f.months * 2) / 3) * slow + wait;
    if (a > approval) {
      approval = a;
      queue = wait;
    }
    engineering += C.engineering[kind] * f.engineering * lv;
    risk = Math.max(risk, Math.min(0.9, C.delay[kind] * f.risk));
  };
  let draft: Pick<CabinProgramme, 'kind' | 'cabin' | 'hardware' | 'typeId' | 'supplier'>;
  if (d.kind === 'seats') {
    const cabin = (d.cabin ?? []).map(cleanSection);
    const problem = validateCabin(type, cabin);
    if (problem) return { error: problem };
    const fresh = unapprovedSeats(state, airline, d.typeId, cabin);
    for (const s of cabin) if (s.model && (seatModelById.get(s.model)?.from ?? 0) > y) return { error: 'seatNotSold' };
    for (const s of fresh) part(isPremium(s) ? 'premium' : 'economy', makerQueue(state, s.model ? seatModelById.get(s.model)!.maker : 'usual'), s.finish ?? 'catalogue');
    // Seats known on the type: only ordering and planning the work.
    if (!fresh.length) {
      design = 1;
      approval = 3;
      engineering = 50_000 * lv;
    }
    draft = { kind: 'seats', typeId: d.typeId, cabin };
  } else {
    const any = Object.values(state.aircraft).find((a) => a.airlineId === airline.id && a.typeId === d.typeId && a.status === 'active');
    if (!any) return { error: 'noAircraft' };
    const wifi = d.wifi ?? 'none';
    const ife = d.ife ?? 'none';
    const problem = fitProblem(state, any, { wifi, ife });
    if (problem) return { error: problem };
    const s = supplierOf(d.supplier) ?? suppliersIn(y).at(-1);
    if (wifi !== 'none' && (!s || s.from > y)) return { error: 'notYetAvailable' };
    const hardware: Hardware = { wifi, ...(wifi !== 'none' ? { tech: s!.tech } : {}), ife };
    const have = hardwareOf(any, productKind(airline), y);
    if (wifi !== 'none' && (have.wifi === 'none' || have.tech !== s!.tech)) part('wifi', Math.round(s!.months + makerQueue(state, s!.name) / 2));
    if (ife === 'seatback' && have.ife !== 'seatback') part('screens', makerQueue(state, 'screens') / 2);
    if (!design) {
      design = 1;
      approval = 1;
    }
    draft = { kind: 'wifi', typeId: d.typeId, hardware, ...(s ? { supplier: s.id } : {}) };
  }
  const designMonths = Math.round(design);
  const approvalMonths = Math.round(approval);
  const firstAt = addMonths(startOfDay(state.time), designMonths + approvalMonths);
  const aircraft = candidatesFor(state, airline, draft, d.aircraftIds, firstAt);
  if (!aircraft.length) {
    const fleet = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.typeId === d.typeId && a.status === 'active');
    // All leave before it would pay, or have it already?
    return { error: !fleet.length ? 'noAircraft' : fleet.some((a) => lacks(state, airline, draft, a)) ? 'allLeaving' : 'cabinUnchanged' };
  }
  const quotes = aircraft.map((a) => aircraftQuote(state, airline, draft, a));
  const aircraftUsd = quotes.reduce((n, q) => n + q.costUsd, 0);
  if (aircraftUsd <= 0) return { error: 'cabinUnchanged' };
  const days = Math.max(1, ...quotes.map((q) => q.days));
  const firstDays = Math.ceil(days * C.firstFactor);
  let endAt: SimTime | null = null;
  if ((d.rollout ?? 'lines') === 'lines') {
    const lines = clampLines(d.lines);
    const at = Array.from({ length: lines }, () => firstAt + (firstDays + C.trialDays) * DAY);
    endAt = firstAt + firstDays * DAY;
    for (let i = 1; i < aircraft.length; i++) {
      const k = at.indexOf(Math.min(...at));
      while ((d.restSummer ?? true) && inPeak(at[k]!)) at[k]! += DAY;
      const out = at[k]! + Math.ceil(days * (i < 3 ? C.secondFactor : 1)) * DAY;
      endAt = Math.max(endAt, out);
      at[k] = out + C.gapDays * DAY;
    }
  }
  engineering = Math.round(engineering);
  return {
    aircraft, designMonths, approvalMonths, queueMonths: Math.round(queue), firstAt, days, firstDays, endAt,
    engineeringUsd: engineering, aircraftUsd, upfrontUsd: Math.round(engineering + aircraftUsd * C.deposit), budgetUsd: Math.round(engineering + aircraftUsd),
    delayChance: Math.min(0.95, risk * headFactor(airline)),
  };
}

/** A good head of product keeps makers and authorities to their dates. */
function headFactor(airline: Airline): number {
  const head = headAt(airline, 'product');
  return head ? 1.25 - 0.1 * head.skill : 1.25;
}
const clampLines = (n: number | undefined) => Math.max(1, Math.min(C.maxLines, Math.round(n ?? 1)));
/** The summer peak, when airlines keep every aircraft flying. */
const inPeak = (t: SimTime): boolean => {
  const d = toDate(t);
  const md = (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
  return md >= 615 && md < 915;
};

// ─── Signing and changing ────────────────────────────────────────────────────────

export function startCabinProgramme(state: GameState, airlineId: string, d: ProgrammeDraft): { id: string } | { error: CabinProgrammeError } {
  const airline = state.airlines[airlineId];
  if (!airline) return { error: 'airlineUnknown' };
  if (programmeFor(airline, d.typeId, d.kind)) return { error: 'programmeRunning' };
  if (programmesOf(airline).filter(running).length >= C.max) return { error: 'tooManyProgrammes' };
  const plan = planProgramme(state, airline, d);
  if ('error' in plan) return plan;
  if (airline.cash.amount < convert(money(plan.upfrontUsd, 'USD'), airline.currency, state.fx).amount) return { error: 'insufficientCash' };
  const id = `CP${state.nextId++}`;
  const today = startOfDay(state.time);
  const late = unit(`cabdelay|${state.seed}|${id}`) < plan.delayChance;
  const complex: Complexity = d.kind === 'wifi' ? 'wifi' : d.cabin!.some(isPremium) ? 'premium' : 'economy';
  const [lo, hi] = C.delayMonths[complex];
  const own = d.kind === 'seats' && d.cabin!.some((s) => s.finish === 'own') ? 1.6 : 1;
  const delayDays = late ? Math.round((lo + (hi - lo) * unit(`cabdelaylen|${state.seed}|${id}`)) * own * 30) : 0;
  const designUntil = addMonths(today, plan.designMonths);
  const paid = -book(state, airlineId, 'refit', money(-plan.upfrontUsd, 'USD'), id).amount;
  const type = getAircraftType(d.typeId);
  const s = d.kind === 'wifi' ? (supplierOf(d.supplier) ?? suppliersIn(yearOf(state.time)).at(-1)) : undefined;
  const p: CabinProgramme = {
    id,
    kind: d.kind,
    typeId: d.typeId,
    name: (d.name?.trim() || `${type.name} ${d.kind === 'seats' ? cabinCode(d.cabin!) : 'Wi-Fi'}`).slice(0, 30),
    ...(d.kind === 'seats' ? { cabin: d.cabin!.map(cleanSection) } : { hardware: { wifi: d.wifi ?? 'none', ...((d.wifi ?? 'none') !== 'none' ? { tech: s!.tech } : {}), ife: d.ife ?? 'none' }, ...(s ? { supplier: s.id } : {}) }),
    ...(d.aircraftIds ? {} : { all: true }),
    stage: 'design',
    startedAt: today,
    designUntil,
    plannedFirst: plan.firstAt,
    expectedFirst: plan.firstAt,
    delayDays,
    // The makers admit it somewhere between a third and four fifths of the way.
    delayKnownAt: today + Math.round(((plan.firstAt - today) / DAY) * (0.35 + 0.45 * unit(`cabdelayat|${state.seed}|${id}`))) * DAY,
    rollout: d.rollout ?? 'lines',
    lines: clampLines(d.lines),
    restSummer: d.restSummer ?? true,
    queue: plan.aircraft.map((a) => a.id),
    done: [],
    nextAt: [],
    sharedLeft: paid,
    budgetUsd: plan.budgetUsd,
    spentUsd: plan.upfrontUsd,
  };
  (airline.cabinProgrammes ??= []).push(p);
  say(state, airline, p, 'cabinProgStart', 'info', { count: plan.aircraft.length, first: p.plannedFirst, amount: Math.round(paid), currency: airline.currency });
  return { id };
}

const say = (state: GameState, airline: Airline, p: CabinProgramme, kind: 'cabinProgStart' | 'cabinProgDelay' | 'cabinProgFirst' | 'cabinProgApproved' | 'cabinProgAircraft' | 'cabinProgLate' | 'cabinProgShort' | 'cabinProgDone' | 'cabinProgStopped', level: 'info' | 'normal' | 'caution', params: Record<string, string | number> = {}) =>
  postMessage(state, { airlineId: airline.id, kind, level, params: { name: p.name, programme: p.id, ...params } });

export function changeCabinProgramme(state: GameState, airlineId: string, c: { id: string; rollout?: 'lines' | 'checks'; lines?: number; restSummer?: boolean; paused?: boolean; stop?: boolean }): CabinProgrammeError | null {
  const airline = state.airlines[airlineId];
  const p = programmesOf(airline).find((x) => x.id === c.id && running(x));
  if (!airline || !p) return 'programmeUnknown';
  if (c.stop) {
    writeOffRest(state, airline, p);
    p.stage = 'stopped';
    p.endedAt = state.time;
    p.queue = [];
    say(state, airline, p, 'cabinProgStopped', 'caution', { count: p.done.length });
    return null;
  }
  if (c.rollout) p.rollout = c.rollout;
  if (c.lines !== undefined) p.lines = clampLines(c.lines);
  if (c.restSummer !== undefined) p.restSummer = c.restSummer;
  if (c.paused !== undefined) {
    if (c.paused) p.paused = true;
    else delete p.paused;
  }
  if (p.stage === 'rollout') p.nextAt = Array.from({ length: p.lines }, (_, i) => p.nextAt[i] ?? state.time);
  return null;
}

/** One-off costs and deposits no aircraft will carry any more. */
function writeOffRest(state: GameState, airline: Airline, p: CabinProgramme): void {
  if (p.sharedLeft > 0) bookPnl(state, airline.id, 'disposals', Math.round(p.sharedLeft));
  p.sharedLeft = 0;
}

// ─── Every day ───────────────────────────────────────────────────────────────────

function refreshQueue(state: GameState, airline: Airline, p: CabinProgramme): Aircraft[] {
  const list = candidatesFor(state, airline, p, p.all ? undefined : p.queue, state.time).filter((a) => !p.done.includes(a.id));
  p.queue = list.map((a) => a.id);
  return list;
}

/** Next aircraft for the hangar: ones without flights first, then the oldest cabins; not one that is away. */
function nextAircraft(state: GameState, list: Aircraft[]): Aircraft | undefined {
  return list
    .filter((a) => !grounded(a, state.time) && !acmiContractOf(state, a.id))
    .sort((x, y) => Number(pairsOfAircraft(state, x.id).length > 0) - Number(pairsOfAircraft(state, y.id).length > 0) || (x.cabinYear ?? x.builtYear) - (y.cabinYear ?? y.builtYear) || (x.id < y.id ? -1 : 1))[0];
}

/** Puts the new seats or Wi-Fi in: the rest of the price is paid, the aircraft carries its share of the one-off costs.
 * Returns the days in the hangar, or null when the money isn't there. */
function fit(state: GameState, airline: Airline, p: CabinProgramme, a: Aircraft): number | null {
  const q = aircraftQuote(state, airline, p, a);
  const dueUsd = Math.round(q.costUsd * (1 - C.deposit));
  if (airline.cash.amount < convert(money(dueUsd, 'USD'), airline.currency, state.fx).amount) {
    if (!p.short) say(state, airline, p, 'cabinProgShort', 'caution', { registration: a.registration });
    p.short = true;
    return null;
  }
  delete p.short;
  const paid = dueUsd > 0 ? -book(state, airline.id, 'refit', money(-dueUsd, 'USD'), a.id).amount : 0;
  p.spentUsd += dueUsd;
  const left = p.queue.filter((id) => id !== a.id).length;
  const share = p.sharedLeft / (left + 1);
  p.sharedLeft -= share;
  const today = startOfDay(state.time);
  const years = p.kind === 'seats' ? REFIT_DEPRECIATION_YEARS : ONBOARD_YEARS;
  const until = Math.max(today + 30 * DAY, Math.min(a.lease?.endAt ?? Infinity, today + years * 365 * DAY));
  const old = p.kind === 'seats' ? a.cabinDepreciation : a.onboardDepreciation;
  const rest = old && old.until > today ? (old.perDay * (old.until - today)) / DAY : 0;
  const dep = { perDay: (paid + share + rest) / ((until - today) / DAY), until };
  if (p.kind === 'seats') {
    a.cabinDepreciation = dep;
    a.cabin = p.cabin!.map((s) => ({ ...s }));
    a.seats = totalSeats(a.cabin);
    a.cabinYear = yearOf(state.time);
    if (p.layoutId) a.layoutId = p.layoutId;
    else delete a.layoutId;
    delete a.refitAtCheck;
    delete a.refurbishAtCheck;
  } else {
    a.onboardDepreciation = dep;
    a.onboard = { ...p.hardware! };
    delete a.onboardAtCheck;
  }
  const n = p.done.length;
  p.done.push(a.id);
  p.queue = p.queue.filter((id) => id !== a.id);
  return Math.max(1, Math.ceil(q.days * (n === 0 ? C.firstFactor : n < 3 ? C.secondFactor : 1)));
}

function intoHangar(state: GameState, airline: Airline, p: CabinProgramme, a: Aircraft): boolean {
  const days = fit(state, airline, p, a);
  if (days === null) return false;
  a.refitUntil = startOfDay(state.time) + days * DAY;
  schedule(state, { at: a.refitUntil, kind: p.kind === 'seats' ? 'refitDone' : 'shopDone', aircraftId: a.id });
  return true;
}

/** The first aircraft has proved itself: the cabin becomes the type's standard, and new arrivals come with it. */
function approve(state: GameState, airline: Airline, p: CabinProgramme): void {
  p.stage = 'rollout';
  p.nextAt = Array.from({ length: p.lines }, () => state.time);
  if (p.kind === 'seats') {
    const all = (airline.layouts ??= []);
    const same = all.find((l) => l.typeId === p.typeId && JSON.stringify(l.cabin) === JSON.stringify(p.cabin));
    const layout = same ?? { id: `LY${state.nextId++}`, typeId: p.typeId, name: p.name, cabin: p.cabin!.map((s) => ({ ...s })) };
    p.layoutId = layout.id;
    // First in the list: what aircraft arriving from now on get (only when the whole fleet changes).
    const others = all.filter((l) => l !== layout);
    airline.layouts = p.all ? [layout, ...others] : [...others, layout];
    for (const a of Object.values(state.aircraft)) {
      if (a.airlineId !== airline.id || a.typeId !== p.typeId) continue;
      if (p.done.includes(a.id) || (p.all && a.status === 'delivering')) a.layoutId = layout.id;
    }
  }
  say(state, airline, p, 'cabinProgApproved', 'normal', { count: refreshQueue(state, airline, p).length });
}

function finish(state: GameState, airline: Airline, p: CabinProgramme): void {
  p.stage = 'done';
  p.endedAt = state.time;
  writeOffRest(state, airline, p);
  // Old layouts nobody flies any more leave the books.
  if (p.kind === 'seats' && p.all) {
    const worn = new Set(Object.values(state.aircraft).filter((a) => a.airlineId === airline.id).map((a) => a.layoutId));
    airline.layouts = (airline.layouts ?? []).filter((l) => l.typeId !== p.typeId || l.id === p.layoutId || worn.has(l.id));
  }
  say(state, airline, p, 'cabinProgDone', 'normal', { count: p.done.length });
}

export function cabinProgrammesDailyStep(state: GameState): void {
  for (const airline of Object.values(state.airlines)) {
    for (const p of programmesOf(airline)) {
      if (!running(p)) continue;
      if (p.stage === 'design' && state.time >= p.designUntil) p.stage = 'approval';
      if (p.delayDays > 0 && state.time >= p.delayKnownAt && p.expectedFirst === p.plannedFirst && (p.stage === 'design' || p.stage === 'approval')) {
        p.expectedFirst += p.delayDays * DAY;
        say(state, airline, p, 'cabinProgDelay', 'caution', { months: Math.max(1, Math.round(p.delayDays / 30)), first: p.expectedFirst });
      }
      if (p.paused) continue;
      if (p.stage === 'approval' && state.time >= p.expectedFirst) {
        const list = refreshQueue(state, airline, p);
        if (!list.length) {
          finish(state, airline, p);
          continue;
        }
        const a = nextAircraft(state, list);
        if (!a || !intoHangar(state, airline, p, a)) continue;
        p.stage = 'first';
        p.nextAt = [a.refitUntil! + C.trialDays * DAY];
        say(state, airline, p, 'cabinProgFirst', 'info', { registration: a.registration, until: a.refitUntil! });
        continue;
      }
      if (p.stage === 'first' && state.time >= p.nextAt[0]!) approve(state, airline, p);
      if (p.stage !== 'rollout') continue;
      let list = refreshQueue(state, airline, p);
      if (!list.length) {
        if (!p.done.some((id) => (state.aircraft[id]?.refitUntil ?? 0) > state.time)) finish(state, airline, p);
        continue;
      }
      if (p.rollout === 'checks' || (p.restSummer && inPeak(state.time))) continue;
      for (let i = 0; i < p.lines; i++) {
        if ((p.nextAt[i] ?? 0) > state.time) continue;
        const a = nextAircraft(state, list);
        if (!a) break;
        // Now and then parts come late: the line waits.
        const luck = unit(`cablate|${p.id}|${a.id}`);
        if (luck < C.lateChance && p.late !== a.id) {
          p.late = a.id;
          const days = Math.round(C.lateDays[0] + (C.lateDays[1] - C.lateDays[0]) * (luck / C.lateChance));
          p.nextAt[i] = state.time + days * DAY;
          say(state, airline, p, 'cabinProgLate', 'info', { days });
          continue;
        }
        if (!intoHangar(state, airline, p, a)) {
          p.nextAt[i] = state.time + 7 * DAY;
          break;
        }
        p.nextAt[i] = a.refitUntil! + C.gapDays * DAY;
        say(state, airline, p, 'cabinProgAircraft', 'info', { registration: a.registration, until: a.refitUntil!, done: p.done.length, total: p.done.length + p.queue.length });
        list = list.filter((x) => x !== a);
      }
    }
  }
}

/** A heavy check starts: an aircraft waiting in an approved programme gets its new cabin in the same visit. */
export function programmesWithCheck(state: GameState, a: Aircraft): number {
  const airline = state.airlines[a.airlineId];
  let days = 0;
  for (const p of programmesOf(airline)) {
    if (p.stage !== 'rollout' || p.paused || p.typeId !== a.typeId || !refreshQueue(state, airline!, p).includes(a)) continue;
    const d = fit(state, airline!, p, a);
    if (d === null) continue;
    days = Math.max(days, d);
    say(state, airline!, p, 'cabinProgAircraft', 'info', { registration: a.registration, until: 0, done: p.done.length, total: p.done.length + p.queue.length });
  }
  return days;
}

/** Price of a shipset for one aircraft (US$ of the day), for the seat cards. */
export const shipsetUsd = (state: GameState, s: CabinSection): number => Math.round(seatPriceUsd(s) * s.seats * priceLevelAt(state.time));
