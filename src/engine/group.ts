// Own subsidiary airlines (Phase 11.3): the player founds a second airline — own name, codes, colours, certificate,
// crews and union agreements, business model, reputation and accounts — owned by their airline (the parent). The group
// airlines are partners: they share the travellers of a route (no double counting), connect passengers at shared
// stations, share lounges and slots; money and aircraft move between them. Shares, the board and the CEO's career stay
// with the parent, judged on the group's result.
import { SUBSIDIARY } from '../data/subsidiaries';
import { MODELS, type ModelId } from '../data/businessModels';
import { baseRight, stationsOf } from './bases';
import { startModel } from './businessModel';
import { book, nextId, postMessage } from './core';
import { creditView } from './debt';
import type { ExtraSupplier } from './economics';
import { sumPeriods, newPeriod, mergePnl, type PnlPeriod } from './finance';
import { newFinance } from './operations';
import { pairsOfAircraft, plannedFlights } from './schedule';
import { convert, money } from './money';
import { defaultLivery } from './livery';
import { newReputation } from './reputation';
import { addMonths } from './time';
import { priceLevelAt } from './era';
import { pnlCosts, type Airline, type GameState } from './state';
import type { EngineWorld } from './world';

const DAY = 24 * 60;

// ─── Who belongs to the group ───────────────────────────────────────────────────

/** The parent of a player airline (itself when it is the parent). */
export const parentIdOf = (state: GameState, airlineId: string): string => state.airlines[airlineId]?.parentId ?? airlineId;

/** The player's airlines of the same group: the parent first, then its subsidiaries by founding. */
export function groupIds(state: GameState, airlineId: string): string[] {
  const parent = parentIdOf(state, airlineId);
  const ids = Object.values(state.airlines)
    .filter((a) => a.controller === 'human' && (a.id === parent || a.parentId === parent))
    .sort((x, y) => (x.id === parent ? -1 : y.id === parent ? 1 : x.foundedAt - y.foundedAt))
    .map((a) => a.id);
  return ids.length ? ids : [airlineId];
}

export const sameGroup = (state: GameState, a: string, b: string): boolean =>
  a === b || (!!state.airlines[a] && !!state.airlines[b] && state.airlines[a]!.controller === 'human' && state.airlines[b]!.controller === 'human' && parentIdOf(state, a) === parentIdOf(state, b));

/** Own subsidiaries of a parent airline. */
export const subsidiariesOf = (state: GameState, parentId: string): Airline[] => Object.values(state.airlines).filter((a) => a.parentId === parentId);

/** The airline may fly (its air operator certificate is there). */
export const certified = (airline: Airline | undefined, time: number): boolean => !airline?.certificateAt || airline.certificateAt <= time;

// ─── Founding ───────────────────────────────────────────────────────────────────

export type GroupError =
  | 'airlineUnknown'
  | 'notParent'
  | 'nameLength'
  | 'iataFormat'
  | 'icaoFormat'
  | 'codeTaken'
  | 'colorFormat'
  | 'hubUnknown'
  | 'baseNotAllowed'
  | 'airportUnknown'
  | 'capitalTooLow'
  | 'insufficientCash'
  | 'notInGroup'
  | 'amountInvalid'
  | 'aircraftUnknown'
  | 'aircraftFlying'
  | 'modelInvalid';

export interface FoundSubsidiaryPayload {
  name: string;
  iata: string;
  icao: string;
  primary: string;
  secondary: string;
  hubId: string;
  model: ModelId;
  /** Starting capital in the parent's book currency. */
  capital: number;
  /** The parent's routes it takes over when its certificate is ready. */
  routes?: string[];
}

const usdToParent = (state: GameState, airline: Airline, usd: number) => convert(money(usd, 'USD'), airline.currency, state.fx).amount;

/** What founding costs now, in the parent's currency: set-up and the least starting capital. */
export function subsidiaryCosts(state: GameState, parent: Airline): { setup: number; minCapital: number } {
  const level = state.options.startYear !== undefined ? priceLevelAt(state.time) : 1;
  return { setup: Math.round(usdToParent(state, parent, SUBSIDIARY.setupUsd * level)), minCapital: Math.round(usdToParent(state, parent, SUBSIDIARY.minCapitalUsd * level)) };
}

/** When the certificate would be ready for a subsidiary at this hub (home country quicker). */
export function certificateDate(state: GameState, world: EngineWorld, parent: Airline, hubId: string): number {
  const home = world.airportById.get(parent.hubId)?.country === world.airportById.get(hubId)?.country;
  return addMonths(state.time, home ? SUBSIDIARY.certificateMonths.home : SUBSIDIARY.certificateMonths.abroad);
}

export function foundSubsidiary(state: GameState, world: EngineWorld, parentId: string, p: FoundSubsidiaryPayload): { error: GroupError } | { id: string } {
  const parent = state.airlines[parentId];
  if (!parent || parent.controller !== 'human') return { error: 'airlineUnknown' };
  if (parent.parentId) return { error: 'notParent' };
  const name = p.name.trim();
  if (name.length < 2 || name.length > 40) return { error: 'nameLength' };
  const iata = p.iata.trim().toUpperCase();
  const icao = p.icao.trim().toUpperCase();
  if (!/^[A-Z0-9]{2}$/.test(iata) || /^\d\d$/.test(iata)) return { error: 'iataFormat' };
  if (!/^[A-Z]{3}$/.test(icao)) return { error: 'icaoFormat' };
  if (Object.values(state.airlines).some((a) => a.iata === iata || a.icao === icao)) return { error: 'codeTaken' };
  if (![p.primary, p.secondary].every((c) => /^#[0-9a-f]{6}$/i.test(c))) return { error: 'colorFormat' };
  if (!MODELS.includes(p.model)) return { error: 'modelInvalid' };
  const hub = world.airportById.get(p.hubId);
  if (!hub) return { error: 'hubUnknown' };
  // Where the parent may open a base (own country, the EU single aviation market) it may found an airline.
  const right = baseRight(state, world, parent, hub.id);
  if (right) return { error: right };
  const { setup, minCapital } = subsidiaryCosts(state, parent);
  if (!(p.capital >= minCapital)) return { error: 'capitalTooLow' };
  if (parent.cash.amount < p.capital + setup) return { error: 'insufficientCash' };

  const id = nextId(state, 'AL');
  const currency = parent.currency;
  const certificateAt = certificateDate(state, world, parent, hub.id);
  state.airlines[id] = {
    id,
    name,
    iata,
    icao,
    controller: 'human',
    parentId: parent.id,
    certificateAt,
    hubId: hub.id,
    colors: { primary: p.primary.toLowerCase(), secondary: p.secondary.toLowerCase() },
    currency,
    cash: money(0, currency),
    foundedAt: state.time,
    crew: { stations: {}, auto: true, hired: {} },
    // Lenders count on the parent behind it.
    parentRating: creditView(state, parent).rating,
  };
  const sub = state.airlines[id]!;
  if (p.routes?.length) sub.handover = { routes: [...p.routes], at: certificateAt };
  sub.liveries = [defaultLivery(sub.colors, name, iata)];
  startModel(sub, p.model);
  state.finance[id] = newFinance(state.time);
  state.reputation[id] = newReputation();
  book(state, parent.id, 'group', money(-Math.round(p.capital), currency), id);
  book(state, id, 'capital', money(Math.round(p.capital), currency));
  const paid = -book(state, parent.id, 'group', money(-setup, currency), id).amount;
  bookPnlLine(state, parent.id, paid);
  postMessage(state, { airlineId: id, kind: 'subsidiaryFounded', level: 'info', params: { name, hub: hub.iata ?? hub.id, capital: Math.round(p.capital), currency, date: certificateAt } });
  return { id };
}

function bookPnlLine(state: GameState, airlineId: string, amount: number): void {
  const fin = state.finance[airlineId];
  if (!fin) return;
  fin.week.lines.overhead = (fin.week.lines.overhead ?? 0) + amount;
  fin.month.lines.overhead = (fin.month.lines.overhead ?? 0) + amount;
}

// ─── Money and aircraft between the group's airlines ─────────────────────────────

/** Capital from the parent to a subsidiary, or a dividend back (only from cash the subsidiary has). */
export function transferCapital(state: GameState, fromId: string, toId: string, amount: number): GroupError | null {
  const from = state.airlines[fromId];
  const to = state.airlines[toId];
  if (!from || !to) return 'airlineUnknown';
  if (fromId === toId || !sameGroup(state, fromId, toId)) return 'notInGroup';
  if (!(amount > 0) || !Number.isFinite(amount)) return 'amountInvalid';
  if (from.cash.amount < amount) return 'insufficientCash';
  const sent = book(state, fromId, 'group', money(-Math.round(amount), from.currency), toId);
  book(state, toId, 'group', money(-sent.amount, from.currency), fromId);
  postMessage(state, { airlineId: toId, kind: 'groupTransfer', level: 'info', params: { from: from.name, amount: Math.round(amount), currency: from.currency } });
  return null;
}

/**
 * An aircraft moves to another airline of the group (its lease or ownership goes with it, within the group's books):
 * its flights end, it goes to its new airline's hub and is painted in that airline's colours there.
 */
export function transferAircraft(state: GameState, aircraftId: string, toId: string): GroupError | null {
  const a = state.aircraft[aircraftId];
  const to = state.airlines[toId];
  if (!a) return 'aircraftUnknown';
  if (!to) return 'airlineUnknown';
  if (a.airlineId === toId || !sameGroup(state, a.airlineId, toId)) return 'notInGroup';
  if (pairsOfAircraft(state, aircraftId).length) return 'aircraftFlying';
  const from = state.airlines[a.airlineId]!;
  a.airlineId = toId;
  delete a.baseId;
  delete a.plan;
  if (a.status === 'active') a.locationId = to.hubId;
  // The new airline's current livery (the paint shop is part of the hand-over).
  a.paint = Math.max(0, (to.liveries?.length ?? 1) - 1);
  delete a.repaintAtCheck;
  postMessage(state, { airlineId: toId, kind: 'groupAircraft', level: 'info', params: { registration: a.registration, from: from.name } });
  return null;
}

// ─── Daily ──────────────────────────────────────────────────────────────────────

/** Certificates arriving; a subsidiary without money gets it from its parent (as groups do rather than let it fail). */
export function groupDailyStep(state: GameState): void {
  for (const sub of Object.values(state.airlines)) {
    if (!sub.parentId || sub.controller !== 'human') continue;
    if (sub.certificateAt && sub.certificateAt <= state.time && sub.certificateAt > state.time - DAY) {
      postMessage(state, { airlineId: sub.id, kind: 'certificateReady', level: 'info', params: { name: sub.name } });
    }
    const parent = state.airlines[sub.parentId];
    if (!parent || sub.cash.amount >= 0 || sub.bankruptAt) continue;
    if (sub.cashNegativeSince === undefined || state.time - sub.cashNegativeSince < SUBSIDIARY.supportAfterDays * DAY) continue;
    const fin = state.finance[sub.id];
    const recent = fin?.months.length ? fin.months.slice(-3) : fin ? [fin.month] : [];
    const costs = recent.reduce((n, m) => n + pnlCosts(m.lines), 0) / Math.max(1, recent.length);
    const need = Math.round(-sub.cash.amount + SUBSIDIARY.supportMonths * costs);
    const amount = Math.min(need, Math.max(0, parent.cash.amount));
    if (amount <= 0) continue;
    if (transferCapital(state, parent.id, sub.id, amount)) continue;
    if (sub.cash.amount >= 0) delete sub.cashNegativeSince;
    postMessage(state, { airlineId: parent.id, kind: 'groupSupport', level: 'caution', params: { name: sub.name, amount, currency: parent.currency } });
  }
}

// ─── The market: group airlines share a route's travellers ──────────────────────

/** The other group airlines' flights on a route (seen from airport a), as competitors in the travellers' choice. */
export function siblingSuppliers(state: GameState, world: EngineWorld, airlineId: string, a: string, b: string): ExtraSupplier[] {
  const out: ExtraSupplier[] = [];
  for (const r of Object.values(state.routes)) {
    if (r.airlineId === airlineId || r.charter || r.freight || !((r.originId === a && r.destinationId === b) || (r.originId === b && r.destinationId === a))) continue;
    if (!sameGroup(state, r.airlineId, airlineId)) continue;
    const flights = plannedFlights(state, world, r, state.time).map((f) => ({ dir: (r.originId === a ? f.dir : 1 - f.dir) as 0 | 1, days: f.days, dep: f.dep, cabin: f.cabin, ...(f.fare ? { fare: f.fare } : {}) }));
    const rep = state.reputation[r.airlineId];
    if (flights.length) out.push({ weekly: r.frequency, fareFactor: r.fareFactor, classFares: r.classFares, flights, ...(rep ? { brand: { reputation: rep.score, awareness: rep.awareness } } : {}) });
  }
  return out;
}

/** For a route calculation: the other group airlines' flights on the pair as `extra` suppliers (none: nothing). */
export function groupExtra(state: GameState, world: EngineWorld, airlineId: string, a: string, b: string): { extra?: ExtraSupplier[] } {
  if (!state.airlines[airlineId] || groupIds(state, airlineId).length < 2) return {};
  const extra = siblingSuppliers(state, world, airlineId, a, b);
  return extra.length ? { extra } : {};
}

/** True when another group airline flies the airport pair (then its flights join the travellers' choice). */
export function siblingOnPair(state: GameState, airlineId: string, a: string, b: string): boolean {
  return Object.values(state.routes).some(
    (r) => r.airlineId !== airlineId && !r.charter && !r.freight && ((r.originId === a && r.destinationId === b) || (r.originId === b && r.destinationId === a)) && sameGroup(state, r.airlineId, airlineId),
  );
}

// ─── Group accounts ─────────────────────────────────────────────────────────────

/** A period's lines in another currency (today's rates). */
function inCurrency(state: GameState, p: PnlPeriod, from: string, to: string): PnlPeriod {
  if (from === to) return p;
  const f = convert(money(1_000_000, from), to, state.fx).amount / 1_000_000;
  const out = newPeriod(p.start);
  mergePnl(out, p);
  const lines = out.lines as unknown as Record<string, number>;
  for (const k of Object.keys(lines)) lines[k] = (lines[k] ?? 0) * f;
  for (const r of Object.values(out.routes)) {
    r.revenue *= f;
    r.directCosts *= f;
  }
  return out;
}

/** The group's completed months (all its airlines added up, in the parent's currency), oldest first. */
export function groupMonths(state: GameState, airline: Airline): PnlPeriod[] {
  const ids = airline.controller === 'human' ? groupIds(state, airline.id) : [airline.id];
  if (ids.length <= 1) return state.finance[airline.id]?.months ?? [];
  const byStart = new Map<number, PnlPeriod[]>();
  for (const id of ids) {
    const a = state.airlines[id]!;
    for (const m of state.finance[id]?.months ?? []) {
      const list = byStart.get(m.start) ?? byStart.set(m.start, []).get(m.start)!;
      list.push(inCurrency(state, m, a.currency, airline.currency));
    }
  }
  return [...byStart.entries()].sort((x, y) => x[0] - y[0]).map(([start, list]) => sumPeriods(start, list));
}

/** Book value of the parent's own subsidiaries (their equity, never below zero), in the parent's currency. */
export function subsidiariesValue(state: GameState, parent: Airline, equityOf: (a: Airline) => number): number {
  let n = 0;
  for (const sub of subsidiariesOf(state, parent.id)) n += Math.max(0, convert(money(equityOf(sub), sub.currency), parent.currency, state.fx).amount);
  return n;
}

/** The parent's stations and its subsidiaries' (the AI's home rivals defend all of them). */
export function groupStations(state: GameState, airlineId: string): string[] {
  return [...new Set(groupIds(state, airlineId).flatMap((id) => stationsOf(state.airlines[id]!)))];
}
