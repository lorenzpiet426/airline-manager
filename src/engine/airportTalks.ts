// Talks with airports (2026-12-27): better terms for a new route's offer, and growth deals (a yearly rebate on all charges
// of an airport for bringing more passengers there). In each round the airline asks for one thing, may promise more, and
// may point to an airport nearby: a real choice helps, a bluff can be noticed. The airport's limit is never shown; the
// head of network guesses it or does the talking. Luck comes from stable hashes.
import { DEAL, GROWTH as G, TALKS as T, TALK_ASKS, type TalkAsk } from '../data/incentives';
import { slotAirport } from '../data/slots';
import type { Airport } from '../data/types';
import { getAircraftType } from '../data/aircraft';
import { stationsOf } from './bases';
import { book, nextId, postMessage } from './core';
import { airportFactor, nearbyAirports } from './economics';
import { bookPnl } from './fleet';
import { unit } from './hash';
import { availability } from './marketCycle';
import { eagerness, euRules, type IncentiveOffer } from './incentives';
import { headsOf } from './managers';
import { money } from './money';
import { yearShare } from './seasons';
import type { Airline, GameState, Route } from './state';
import { MINUTES_PER_DAY, startOfDay, toDate, type SimTime } from './time';
import { conditionsOf } from './worldEvents';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
const YEAR = 365 * DAY;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

export type TalkError = 'talkUnknown' | 'talkNotNow' | 'talkOver' | 'talkAsk' | 'talkRunning' | 'talkSmall' | 'talkTooSoon' | 'talkPledge' | 'talkYear';
export type TalkReason = 'growth' | 'years' | 'big' | 'spare' | 'small' | 'tight' | 'slump';

export interface AirportTalk {
  round: number;
  /** What the airport could still give: route offers as a share of the offer, growth deals in rebate points. Never shown. */
  room: number;
  mood: 'open' | 'final';
  dueAt?: SimTime;
  ask?: TalkAsk;
  more?: boolean;
  press?: boolean;
  /** Already promised more / already pointed to another airport. */
  promised?: boolean;
  pressed?: boolean;
  log: { round: number; ask: TalkAsk; reply: 'gave' | 'final' | 'atLimit' | 'legal' | 'bluff'; from: number; to: number }[];
}

export interface GrowthDeal {
  id: string;
  airportId: string;
  status: 'asked' | 'offered' | 'refused' | 'active' | 'ended' | 'dropped' | 'declined';
  askedAt: SimTime;
  answerAt: SimTime;
  /** Promise: passengers up by this share each year, for these years. */
  growth: number;
  years: number;
  /** Rebate on the airport's charges when a year's promise is kept. */
  off: number;
  /** Today's network over a full year: passengers there, charges (USD). */
  basePax: number;
  baseUsd: number;
  reasons: { key: TalkReason; v: number }[];
  why?: 'era' | 'full';
  talk?: AirportTalk;
  byHead?: boolean;
  validUntil?: SimTime;
  start?: SimTime;
  until?: SimTime;
  /** The running year: passengers and charges so far. */
  yearPax: number;
  yearUsd: number;
  settled: { pax: number; target: number; share: number; usd: number }[];
}

const incOf = (airline: Airline) => (airline.incentives ??= { offers: [], contracts: [] });
export const growthDeals = (airline: Airline): GrowthDeal[] => airline.incentives?.growth ?? [];
const live = (d: GrowthDeal) => d.status === 'asked' || d.status === 'offered' || d.status === 'active';
export const growthDealAt = (airline: Airline, airportId: string): GrowthDeal | undefined => growthDeals(airline).find((d) => d.airportId === airportId && live(d));

const touches = (r: Route, airportId: string) => r.originId === airportId || r.destinationId === airportId;

/** Today's routes at an airport over a full year: passengers (both ways) and the airport's charges (USD). */
export function yearAt(state: GameState, world: EngineWorld, airline: Airline, airportId: string): { pax: number; usd: number } {
  const ap = world.airportById.get(airportId);
  const weeks = state.finance[airline.id]?.history.slice(-52) ?? [];
  if (!ap || !weeks.length) return { pax: 0, usd: 0 };
  const lv = conditionsOf(state, world).levels.costs;
  const f = airportFactor(world, ap) * lv;
  // How the year runs here: each week's share of all the airline's passengers on its routes at this airport.
  const here = Object.values(state.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight && touches(r, airportId));
  const full = here.filter((r) => !r.season && weeks.every((w) => w.routes[r.id]?.flights));
  const profile = weeks.map((w) => full.reduce((n, r) => n + (w.routes[r.id]?.pax ?? 0), 0));
  const whole = profile.reduce((n, x) => n + x, 0);
  let pax = 0;
  let usd = 0;
  for (const r of Object.values(state.routes)) {
    if (r.airlineId !== airline.id || r.charter || r.freight || !touches(r, airportId)) continue;
    let p = 0;
    let flights = 0;
    let n = 0;
    let flown = 0;
    for (const [i, w] of weeks.entries()) {
      const s = w.routes[r.id];
      if (!s?.flights) continue;
      p += s.pax;
      flights += s.flights;
      n++;
      flown += profile[i]!;
    }
    if (!n) continue;
    // Newer than a year: what it carried so far, over the weeks of a year it flies; an all-year route by how busy those
    // weeks are here (2026-12-28: a route opened in spring counted a whole year of summer).
    const k = Math.max(1, !r.season && weeks.length >= G.weeks && flown > 0 ? whole / flown : (52 * yearShare(r.season)) / n);
    const type = Object.values(state.flights).find((x) => x.routeId === r.id)?.aircraftId ?? r.aircraftId;
    const mtow = type && state.aircraft[type] ? getAircraftType(state.aircraft[type]!.typeId).mtowKg / 1000 : 75;
    pax += p * k;
    usd += k * f * ((13 * p) / 2 + (6 * mtow * flights) / 2);
  }
  return { pax: Math.round(pax), usd: Math.round(usd) };
}

// ─── Leverage ─────────────────────────────────────────────────────────────────

/** Weeks of the last year in which the airline flew there. */
export function weeksAt(state: GameState, airline: Airline, airportId: string): number {
  const ids = Object.values(state.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight && touches(r, airportId)).map((r) => r.id);
  return (state.finance[airline.id]?.history.slice(-52) ?? []).filter((w) => ids.some((id) => w.routes[id]?.flights)).length;
}

/** An airport close by where the airline could really fly instead (with free slots and a long enough runway). */
export function alternativeTo(world: EngineWorld, airportId: string): Airport | null {
  const ap = world.airportById.get(airportId);
  if (!ap) return null;
  return (
    nearbyAirports(world, ap)
      .filter((n) => (slotAirport(n.airport.id)?.use ?? 0) < 0.95 && n.airport.longestRunwayM >= 1800 && n.s >= 0.15)
      .sort((a, b) => b.s - a.s)[0]?.airport ?? null
  );
}

const headOf = (state: GameState, airline: Airline) => headsOf(state, airline).network;
const skill = (state: GameState, airline: Airline) => T.noHead + T.perStar * (headOf(state, airline)?.skill ?? 0);

/** What the head of network thinks is left (route offers: share of the offer; growth deals: rebate points). */
export function talkGuess(state: GameState, airline: Airline, id: string, room: number, round: number): { low: number; high: number } | null {
  const head = headOf(state, airline);
  if (!head) return null;
  const wide = [0.7, 0.55, 0.4, 0.25, 0.12][clamp(head.skill, 1, 5) - 1]!;
  const mid = room * (1 + (unit(`aguess|${id}|${round}|${head.id}`) * 2 - 1) * wide * 0.8);
  return { low: Math.max(0, mid * (1 - wide)), high: mid * (1 + wide) };
}

// ─── Growth deals ──────────────────────────────────────────────────────────────

type Pledge = { growth: number; years: number };

/** How much an airport wants the growth (0…1), and why. */
function wants(state: GameState, world: EngineWorld, airline: Airline, ap: Airport, p: Pledge): { value: number; reasons: GrowthDeal['reasons'] } {
  const E = G.eager;
  const r: GrowthDeal['reasons'] = [];
  const add = (key: TalkReason, v: number) => Math.abs(v) > 0.004 && r.push({ key, v });
  add('growth', E.growth * Math.min(1, p.growth / E.growthFull));
  add('years', E.years * clamp((p.years - 2) / 3, 0, 1));
  const own = Object.values(state.routes).filter((x) => x.airlineId === airline.id && !x.charter && !x.freight && touches(x, ap.id)).length;
  const others = world.realAirlines?.routesAt(ap.id).length ?? 0;
  add('big', E.big * Math.min(1, own / Math.max(1, own + others) / E.bigShare));
  const use = slotAirport(ap.id)?.use;
  if (use === undefined || use < 0.7) add('spare', E.spare);
  else if (use > 0.85) add('tight', E.tight);
  if (others < DEAL.routesFull) add('small', E.small);
  const plenty = availability(state);
  if (plenty > 1.1) add('slump', E.slump * Math.min(1, plenty - 1));
  const luck = (unit(`growth|${state.seed}|${ap.id}|${toDate(state.time).getUTCFullYear()}`) * 2 - 1) * E.luck;
  return { value: clamp(E.base + luck + r.reduce((n, x) => n + x.v, 0), 0, 1), reasons: r.sort((a, b) => Math.abs(b.v) - Math.abs(a.v)) };
}
const rebateFor = (v: number) => G.rebate[0] + (G.rebate[1] - G.rebate[0]) * v;

export function growthProblem(state: GameState, world: EngineWorld, airline: Airline, airportId: string, p: Pledge): TalkError | null {
  if (!world.airportById.has(airportId)) return 'talkUnknown';
  if (!(G.steps as readonly number[]).includes(p.growth) || !(G.years as readonly number[]).includes(p.years)) return 'talkPledge';
  if (growthDealAt(airline, airportId)) return 'talkRunning';
  const last = growthDeals(airline).filter((d) => d.airportId === airportId && ['refused', 'declined', 'dropped'].includes(d.status)).at(-1);
  if (last && state.time - Math.max(last.askedAt, last.until ?? 0) < G.againDays * DAY) return 'talkTooSoon';
  if (yearAt(state, world, airline, airportId).pax < G.minPax) return 'talkSmall';
  // Without a year of traffic nobody knows what growth is (2026-12-28: a deal signed after two winter months paid for summer).
  if (weeksAt(state, airline, airportId) < G.weeks) return 'talkYear';
  return null;
}

export function askGrowth(state: GameState, world: EngineWorld, airline: Airline, p: { airportId: string; growth: number; years: number; byHead?: boolean }): TalkError | null {
  const problem = growthProblem(state, world, airline, p.airportId, p);
  if (problem) return problem;
  (incOf(airline).growth ??= []).push({
    id: nextId(state, 'GRO'),
    airportId: p.airportId,
    status: 'asked',
    askedAt: state.time,
    answerAt: startOfDay(state.time) + T.answerDays * DAY,
    growth: p.growth,
    years: p.years,
    off: 0,
    basePax: 0,
    baseUsd: 0,
    reasons: [],
    yearPax: 0,
    yearUsd: 0,
    settled: [],
    ...(p.byHead && headOf(state, airline) ? { byHead: true } : {}),
  });
  return null;
}

const codeOf = (world: EngineWorld, id: string) => world.airportById.get(id)?.iata ?? id;
const tenths = (x: number) => Math.round(x * 1000) / 10;

function answerGrowth(state: GameState, world: EngineWorld, airline: Airline, d: GrowthDeal): void {
  const ap = world.airportById.get(d.airportId)!;
  const why = toDate(state.time).getUTCFullYear() < G.from ? 'era' : (slotAirport(ap.id)?.use ?? 0) >= G.full ? 'full' : null;
  if (why) {
    d.status = 'refused';
    d.why = why;
    postMessage(state, { airlineId: airline.id, kind: 'growthRefused', level: 'info', params: { airport: codeOf(world, d.airportId), why } });
    return;
  }
  const w = wants(state, world, airline, ap, d);
  const base = yearAt(state, world, airline, d.airportId);
  const most = rebateFor(w.value);
  Object.assign(d, { status: 'offered', off: most * G.opening, basePax: base.pax, baseUsd: base.usd, reasons: w.reasons.slice(0, 4), validUntil: state.time + T.validDays * DAY });
  d.talk = { round: 0, room: most * (1 - G.opening), mood: 'open', log: [] };
}

export function signGrowth(state: GameState, world: EngineWorld, airline: Airline, id: string): TalkError | null {
  const d = growthDeals(airline).find((x) => x.id === id);
  if (!d) return 'talkUnknown';
  if (d.status !== 'offered' || d.talk?.dueAt !== undefined) return 'talkNotNow';
  // Measured from the network as it is on signing.
  const base = yearAt(state, world, airline, d.airportId);
  if (base.pax < G.minPax) return 'talkSmall';
  const start = startOfDay(state.time);
  Object.assign(d, { status: 'active', basePax: base.pax, baseUsd: base.usd, start, until: start + d.years * YEAR, yearPax: 0, yearUsd: 0 });
  delete d.validUntil;
  postMessage(state, { airlineId: airline.id, kind: 'growthSigned', level: 'normal', params: { airport: codeOf(world, d.airportId), off: tenths(d.off), growth: tenths(d.growth), count: d.years } });
  return null;
}

/** Ends talks without a deal (a growth offer, or one still being prepared). */
export function endTalk(state: GameState, airline: Airline, id: string): TalkError | null {
  const d = growthDeals(airline).find((x) => x.id === id);
  if (!d || (d.status !== 'asked' && d.status !== 'offered')) return 'talkUnknown';
  if (d.status === 'asked') airline.incentives!.growth = growthDeals(airline).filter((x) => x !== d);
  else {
    d.status = 'declined';
    d.until = state.time;
  }
  return null;
}

/** The passengers promised for the running year of a deal. */
export const targetPax = (d: GrowthDeal, year = d.settled.length + 1): number => Math.round(d.basePax * (1 + d.growth) ** year);
/** The share of the rebate a year's traffic earns: none at today's level, all at the promise. */
export const earnedShare = (d: GrowthDeal, pax: number, target = targetPax(d)): number => clamp((pax - d.basePax) / Math.max(1, target - d.basePax), 0, 1);

/** The day's passengers and charges of a route count for its growth deals (from the daily booking). */
export function addTraffic(airline: Airline, route: Pick<Route, 'originId' | 'destinationId'>, pax: number, charges: Record<string, number> | undefined): void {
  for (const d of growthDeals(airline)) {
    if (d.status !== 'active' || (d.airportId !== route.originId && d.airportId !== route.destinationId)) continue;
    d.yearPax += pax;
    d.yearUsd += charges?.[d.airportId] ?? 0;
  }
}

function settleYear(state: GameState, world: EngineWorld, airline: Airline, d: GrowthDeal): void {
  const target = targetPax(d);
  const share = earnedShare(d, d.yearPax, target);
  const usd = Math.round(d.yearUsd * d.off * share);
  const pax = Math.round(d.yearPax);
  d.settled.push({ pax, target, share, usd });
  let amount = 0;
  if (usd > 0) {
    amount = book(state, airline.id, 'airportRebate', money(usd, 'USD')).amount;
    bookPnl(state, airline.id, 'airport', -amount);
    bookPnl(state, airline.id, 'incentives', amount);
  }
  const airport = codeOf(world, d.airportId);
  const level = share >= 1 ? ('normal' as const) : ('caution' as const);
  if (d.yearPax < d.basePax * G.endBelow) {
    d.status = 'dropped';
    d.until = state.time;
    postMessage(state, { airlineId: airline.id, kind: 'growthDropped', level: 'caution', params: { airport, pax, target } });
    return;
  }
  postMessage(state, { airlineId: airline.id, kind: usd > 0 ? 'growthPaid' : 'growthMissed', level, params: { airport, pax, target, share: Math.round(share * 100), amount: Math.round(amount), currency: airline.currency } });
  d.yearPax = 0;
  d.yearUsd = 0;
  if (d.settled.length >= d.years) {
    d.status = 'ended';
    postMessage(state, { airlineId: airline.id, kind: 'growthEnded', level: 'info', params: { airport } });
  }
}

// ─── Negotiating ──────────────────────────────────────────────────────────────

export type Wish = { ask: TalkAsk; more?: boolean; press?: boolean };
const openRoute = (state: GameState, o: IncentiveOffer) => o.status === 'offered' && (o.validUntil ?? 0) > state.time;

function newRouteTalk(state: GameState, world: EngineWorld, o: IncentiveOffer): AirportTalk {
  const ap = world.airportById.get(o.airportId)!;
  const e = clamp(eagerness(world, ap, state.time) + (unit(`rtalk|${state.seed}|${o.id}`) - 0.5) * 0.3, 0, 1);
  return { round: 0, room: T.routeRoom[0] + (T.routeRoom[1] - T.routeRoom[0]) * e, mood: 'open', log: [] };
}

/** The airline answers an offer with one wish (route offers and growth deals). */
export function talkToAirport(state: GameState, world: EngineWorld, airline: Airline, id: string, w: Wish): TalkError | null {
  if (!TALK_ASKS.includes(w.ask)) return 'talkAsk';
  const o = airline.incentives?.offers.find((x) => x.id === id);
  const d = growthDeals(airline).find((x) => x.id === id);
  if (o ? !openRoute(state, o) || o.kind !== 'deal' : !d || d.status !== 'offered') return 'talkUnknown';
  if (d && w.ask === 'marketing') return 'talkAsk';
  const talk = o ? (o.talk ??= newRouteTalk(state, world, o)) : d!.talk!;
  if (talk.dueAt !== undefined) return 'talkNotNow';
  if (talk.mood === 'final' || talk.round >= T.rounds[o ? 'route' : 'growth']) return 'talkOver';
  talk.ask = w.ask;
  if (w.more) talk.more = true;
  if (w.press) talk.press = true;
  talk.dueAt = startOfDay(state.time) + T.answerDays * DAY;
  // The offer stays open while the airport thinks.
  if (o) o.validUntil = Math.max(o.validUntil ?? 0, talk.dueAt + DAY);
  else d!.validUntil = Math.max(d!.validUntil ?? 0, talk.dueAt + DAY);
  return null;
}

/** The next higher growth step and longer term a growth deal could promise. */
export function morePledge(d: Pick<GrowthDeal, 'growth' | 'years'>): Pledge | null {
  const years = G.years.find((y) => y > d.years);
  if (years) return { growth: d.growth, years };
  const growth = G.steps.find((g) => g > d.growth + 0.001);
  return growth ? { growth, years: d.years } : null;
}

function answerTalk(state: GameState, world: EngineWorld, airline: Airline, talk: AirportTalk, o: IncentiveOffer | undefined, d: GrowthDeal | undefined): void {
  const id = (o ?? d)!.id;
  const airportId = (o ?? d)!.airportId;
  const ask = talk.ask ?? 'off';
  const roll = (what: string) => unit(`atalk|${state.seed}|${id}|${talk.round}|${what}`);
  talk.round++;
  const whole = d ? rebateFor(1) : 1;
  const value = () => (ask === 'marketing' ? (o?.marketingUsd[0] ?? 0) : ask === 'easier' ? (o ? o.minWeekly : d!.growth) : o ? (o.off[0] ?? 0) : d!.off);
  const from = value();
  const done = (reply: AirportTalk['log'][number]['reply']) => {
    talk.log.push({ round: talk.round, ask, reply, from, to: value() });
    delete talk.ask;
    delete talk.more;
    delete talk.press;
  };
  // A bigger promise opens new room.
  if (talk.more && !talk.promised) {
    if (o) {
      o.minWeekly += T.moreFlights;
      talk.room += T.moreRoom;
      talk.promised = true;
    } else {
      const next = morePledge(d!);
      if (next) {
        const ap = world.airportById.get(airportId)!;
        const gain = rebateFor(wants(state, world, airline, ap, next).value) - rebateFor(wants(state, world, airline, ap, d!).value);
        Object.assign(d!, next);
        talk.room += Math.max(0, gain);
        talk.promised = true;
      }
    }
  }
  const last = talk.round >= T.rounds[o ? 'route' : 'growth'];
  if (talk.press) {
    if (alternativeTo(world, airportId)) {
      if (!talk.pressed) talk.room += d ? talk.room * T.pressTrue : T.pressTrue * T.routeRoom[1];
    } else if (roll('bluff') < T.bluffSeen) {
      talk.room *= T.bluffCost;
      if (last) talk.mood = 'final';
      return done('bluff');
    } else if (!talk.pressed) talk.room += d ? talk.room * T.pressBluff : T.pressBluff * T.routeRoom[1];
    talk.pressed = true;
  }
  const give = last ? 1 : T.give[0] + (T.give[1] - T.give[0]) * roll('give');
  const budget = talk.room * Math.min(1, give * skill(state, airline));
  let spent = 0;
  let legal = false;
  if (o) {
    const ap = world.airportById.get(airportId)!;
    const eu = euRules(ap, state.time);
    if (ask === 'off') {
      const cap = eu ? DEAL.euCap : DEAL.cap;
      const first = o.off[0] ?? 0;
      const next = Math.min(cap, first * (1 + budget));
      legal = eu && first >= cap - 0.001;
      if (next > first + 0.004) {
        o.off = o.off.map((x) => Math.round(((x * next) / first) * 100) / 100);
        spent = next / first - 1;
      }
    } else if (ask === 'marketing') {
      const now = o.marketingUsd[0] ?? 0;
      const base = talk.log.find((l) => l.ask === 'marketing')?.from ?? now;
      const cap = base * T.marketingMax[eu ? 'eu' : 'other'];
      const next = Math.min(cap, now * (1 + budget * T.marketingEase));
      legal = eu && now >= cap * 0.99;
      if (now > 0 && next > now * 1.005) {
        o.marketingUsd = o.marketingUsd.map((x) => Math.round(((x * next) / now) * 100) / 100);
        spent = (next / now - 1) / T.marketingEase;
      }
    } else {
      const n = Math.min(o.minWeekly - 1, Math.floor(budget / T.flightCost));
      if (n > 0) {
        o.minWeekly -= n;
        spent = n * T.flightCost;
      }
    }
  } else if (ask === 'off') {
    d!.off += budget;
    spent = budget;
  } else {
    // A lower promise at the same rebate: what the airport would normally give less for it.
    const ap = world.airportById.get(airportId)!;
    const lower = { growth: Math.round(d!.growth * G.easier * 1000) / 1000, years: d!.years };
    const cost = rebateFor(wants(state, world, airline, ap, d!).value) - rebateFor(wants(state, world, airline, ap, lower).value);
    if (lower.growth >= 0.02 && budget >= cost) {
      d!.growth = lower.growth;
      spent = cost;
    }
  }
  talk.room = Math.max(0, talk.room - spent);
  if (last || talk.room < T.finalShare * (d ? whole * 0.35 : T.routeRoom[1])) talk.mood = 'final';
  done(spent > 0 ? (talk.mood === 'final' ? 'final' : 'gave') : legal ? 'legal' : 'atLimit');
}

/** What the head of network asks for. */
function headWish(state: GameState, world: EngineWorld, airline: Airline, airportId: string, o: IncentiveOffer | undefined, talk: AirportTalk | undefined): Wish {
  const ap = world.airportById.get(airportId)!;
  const capped = !!o && (o.off[0] ?? 0) >= (euRules(ap, state.time) ? DEAL.euCap : DEAL.cap) - 0.005;
  const real = !!alternativeTo(world, airportId);
  const press = real ? !talk?.pressed : (headOf(state, airline)?.skill ?? 0) < 3 && unit(`ahead|${airportId}|${state.time}`) < 0.25;
  return { ask: capped ? 'marketing' : 'off', ...(press ? { press: true } : {}) };
}

/** Daily: answers arrive, the head of network talks, offers run out, a deal's year is settled. */
export function airportTalksDailyStep(state: GameState, world: EngineWorld): void {
  for (const airline of Object.values(state.airlines)) {
    const inc = airline.incentives;
    if (!inc) continue;
    for (const o of inc.offers) {
      if (!openRoute(state, o)) continue;
      const head = o.byHead && headOf(state, airline);
      if (o.talk?.dueAt !== undefined) {
        if (state.time < o.talk.dueAt) continue;
        delete o.talk.dueAt;
        answerTalk(state, world, airline, o.talk, o, undefined);
        o.validUntil = state.time + T.validDays * DAY;
        const over = o.talk.mood === 'final' || o.talk.round >= T.rounds.route;
        if (head && !over) talkToAirport(state, world, airline, o.id, headWish(state, world, airline, o.airportId, o, o.talk));
        else postMessage(state, { airlineId: airline.id, kind: 'talkAnswer', level: 'info', params: { airport: codeOf(world, o.airportId), other: codeOf(world, o.otherId), off: Math.round((o.off[0] ?? 0) * 100), marketing: o.marketingUsd[0] ?? 0, minWeekly: o.minWeekly, until: o.validUntil } });
      } else if (head && !o.talk) talkToAirport(state, world, airline, o.id, headWish(state, world, airline, o.airportId, o, undefined));
    }
    for (const d of inc.growth ?? []) {
      if (d.status === 'asked' && state.time >= d.answerAt) answerGrowth(state, world, airline, d);
      else if (d.status === 'offered' && d.talk?.dueAt !== undefined && state.time >= d.talk.dueAt) {
        delete d.talk.dueAt;
        answerTalk(state, world, airline, d.talk, undefined, d);
        d.validUntil = state.time + T.validDays * DAY;
      } else if (d.status === 'offered' && d.talk?.dueAt === undefined && state.time >= (d.validUntil ?? Infinity)) {
        d.status = 'declined';
        d.until = state.time;
        postMessage(state, { airlineId: airline.id, kind: 'growthExpired', level: 'info', params: { airport: codeOf(world, d.airportId) } });
        continue;
      } else {
        if (d.status === 'active' && d.start !== undefined && state.time >= d.start + (d.settled.length + 1) * YEAR) settleYear(state, world, airline, d);
        continue;
      }
      if ((d.status as string) !== 'offered') continue;
      const over = d.talk!.mood === 'final' || d.talk!.round >= T.rounds.growth;
      if (d.byHead && !over && headOf(state, airline)) talkToAirport(state, world, airline, d.id, headWish(state, world, airline, d.airportId, undefined, d.talk));
      else postMessage(state, { airlineId: airline.id, kind: over ? 'growthFinal' : 'growthOffer', level: 'info', params: { airport: codeOf(world, d.airportId), off: tenths(d.off), growth: tenths(d.growth), count: d.years } });
    }
    // Old talks leave the list after two years.
    if (inc.growth) inc.growth = inc.growth.filter((d) => live(d) || state.time - (d.until ?? d.askedAt) < 2 * YEAR);
  }
}

/** Airports where a growth deal could be asked for, the biggest first. */
export function growthAirports(state: GameState, world: EngineWorld, airline: Airline): { airportId: string; pax: number; usd: number }[] {
  const ids = new Set([...stationsOf(airline), ...Object.values(state.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight).flatMap((r) => [r.originId, r.destinationId])]);
  return [...ids]
    .map((airportId) => ({ airportId, ...yearAt(state, world, airline, airportId) }))
    .filter((x) => x.pax >= G.minPax)
    .sort((a, b) => b.pax - a.pax);
}

/** The head of network suggests a growth deal at a station without one: a promise the airline is likely to keep. */
export function growthIdea(state: GameState, world: EngineWorld, airline: Airline, plansGrowth: boolean): { airportId: string; growth: number; years: number; usdYear: number } | null {
  for (const id of stationsOf(airline)) {
    const p = { growth: plansGrowth ? 0.15 : 0.08, years: 3 };
    if (growthProblem(state, world, airline, id, p) || (slotAirport(id)?.use ?? 0) >= G.full || toDate(state.time).getUTCFullYear() < G.from) continue;
    const w = wants(state, world, airline, world.airportById.get(id)!, p);
    const base = yearAt(state, world, airline, id);
    // About three quarters of what the airport would give, and a year in which most of the promise is kept.
    return { airportId: id, ...p, usdYear: base.usd * rebateFor(w.value) * 0.75 * 0.6 };
  }
  return null;
}
