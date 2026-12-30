// Marketing campaigns (2026-12-30): people hear about a campaign over some days and forget it over some weeks. While they
// remember it they prefer the airline a little more, know it better, and (route launches) book a new route sooner. Sales
// take fares off for tickets bought during the campaign. Only sales of tickets and the day's flights ask this file:
// forecasts and managers' sums stay those of a normal week.
import { ANSWERS, CAMPAIGN, FOCUS, GAIN, REACH, SPONSOR, SPONSOR_EXIT, THEME_FIT, type Campaign, type CampaignSpec } from '../data/marketing';
import { RESORTS } from '../data/resorts';
import { answering, answersDaily, drawAnswers, likelyAnswers, type LikelyAnswer } from './rivalAnswers';
import { rivalAdEffect } from './rivalAds';
import { stationsOf } from './bases';
import { book, postMessage } from './core';
import { wageFactor } from './economics';
import { regulatedRange } from '../data/eras';
import { bookPnl } from './fleet';
import { routeOutlook } from './managers';
import { money } from './money';
import { rampUp } from './operations';
import { outOfSeason } from './seasons';
import type { Airline, GameState, Route } from './state';
import { MINUTES_PER_DAY, startOfDay, toDate, weekdayOf, type SimTime } from './time';
import type { EngineWorld } from './world';
import { conditionsOf } from './worldEvents';

const DAY = MINUTES_PER_DAY;
const WEEK = 7 * DAY;
/** Finished campaigns kept for the list. */
const KEEP = 24;

export type CampaignError = 'campaignMany' | 'campaignWhere' | 'campaignRoutes' | 'campaignWeeks' | 'campaignStart' | 'campaignCash' | 'campaignSale' | 'campaignRegulated' | 'campaignUnknown';

export const running = (c: Campaign, time: SimTime): boolean => !c.done && !c.stopped && time >= c.startAt && time < c.endAt;
const activeOf = (airline: Airline | undefined) => (airline?.adverts ?? []).filter((c) => !c.done);

/** Passenger routes a campaign can speak about: from the station, flying now or later. */
export const campaignRoutes = (state: GameState, airline: Airline, stationId: string): Route[] =>
  Object.values(state.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight && r.originId === stationId);

/** Does the campaign speak to this route's travellers? Half of a brand campaign's effect is lost where people live at the other end. */
function speaksTo(c: CampaignSpec, route: Pick<Route, 'id' | 'originId'>): number {
  if (c.routeIds) return c.routeIds.includes(route.id) ? 1 : 0;
  return route.originId === c.stationId ? 0.6 : 0;
}

const focus = (c: CampaignSpec, segment: 'business' | 'leisure') => (c.audience === 'all' ? 1 : c.audience === segment ? FOCUS.on : FOCUS.off);

/** People who had a bad flight don't believe the advert (reputation 60 = as expected). */
const believed = (state: GameState, airlineId: string) => Math.min(1.15, Math.max(0.5, (state.reputation[airlineId]?.score ?? 60) / 60));

export interface CampaignEffect {
  /** Travellers' preference (1 = none). */
  business: number;
  leisure: number;
  /** Average fare reduction on tickets sold now (0–1). */
  off: number;
  /** Share of what a new route still lacks that it gets sooner. */
  ramp: number;
}

/** What a rival's answer does: from the drawn answers, or in a forecast each weighted by its chance. */
type Answer = { how: 'match' | 'ads'; off?: number; shares: Record<string, number>; weight?: number };

function effectOf(list: { c: CampaignSpec & { tired?: boolean }; heard: number; selling: boolean; dip: number; answers?: readonly Answer[] }[], state: GameState, route: Pick<Route, 'id' | 'originId' | 'airlineId'>): CampaignEffect | null {
  const out: CampaignEffect = { business: 1, leisure: 1, off: 0, ramp: 0 };
  let any = false;
  for (const { c, heard, selling, dip, answers } of list) {
    const here = speaksTo(c, route);
    if (!here || (heard < 0.005 && !selling && !dip && !answers?.length)) continue;
    any = true;
    const weak = c.tired ? CAMPAIGN.tired : 1;
    const fit = c.theme ? THEME_FIT[c.theme] : { business: 1, leisure: 1 };
    for (const s of ['business', 'leisure'] as const) out[s] *= 1 + GAIN[c.kind][s] * heard * here * focus(c, s) * fit[s] * weak * believed(state, route.airlineId);
    if (selling && c.off) out.off = Math.max(out.off, c.off * CAMPAIGN.saleShare);
    if (dip) out.leisure *= 1 - CAMPAIGN.dip * dip;
    if (c.kind === 'launch') out.ramp = Math.max(out.ramp, CAMPAIGN.launchRamp * heard);
    // Rivals' answers (2026-12-30): cheaper tickets on part of their seats too, or adverts that draw people back to them.
    for (const a of answers ?? []) {
      const share = (a.shares[route.id] ?? 0) * (a.weight ?? 1);
      if (!share) continue;
      // Cheaper rivals win travellers back by their share of the flights. Not done with their fares in the route model: there
      // a cheaper rival overfills and its overflow would come to this airline, so an answer could even help.
      for (const s of ['business', 'leisure'] as const) out[s] *= a.how === 'match' ? (1 - (a.off ?? 0) * CAMPAIGN.saleShare) ** (ANSWERS.price[s] * share * here) : 1 - ANSWERS.pull[s] * share * here;
    }
  }
  return any ? out : null;
}

/** What the airline's campaigns and rivals' (2026-12-30) do on a route now, or null. */
export function campaignEffect(state: GameState, route: Pick<Route, 'id' | 'originId' | 'airlineId'>): CampaignEffect | null {
  const own = ownEffect(state, route);
  const theirs = rivalAdEffect(state, route);
  if (!theirs) return own;
  return { business: (own?.business ?? 1) * theirs.business, leisure: (own?.leisure ?? 1) * theirs.leisure, off: Math.max(own?.off ?? 0, theirs.off), ramp: own?.ramp ?? 0 };
}

function ownEffect(state: GameState, route: Pick<Route, 'id' | 'originId' | 'airlineId'>): CampaignEffect | null {
  const list = activeOf(state.airlines[route.airlineId]);
  if (!list.length) return null;
  return effectOf(
    list.map((c) => ({ c, heard: c.heard, selling: c.kind === 'sale' && running(c, state.time), dip: c.kind === 'sale' && !running(c, state.time) && state.time >= c.endAt ? Math.max(0, 1 - (state.time - c.endAt) / (CAMPAIGN.dipDays * DAY)) : 0, answers: answering(c, state.time) })),
    state,
    route,
  );
}

/** Travellers' preference from a programme and the campaigns together. */
export function withCampaign<T extends { business: number; leisure: number }>(pull: T | undefined, e: CampaignEffect | null): { business: number; leisure: number } | undefined {
  if (!e) return pull;
  return { business: (pull?.business ?? 1) * e.business, leisure: (pull?.leisure ?? 1) * e.leisure };
}

// ─── Cost ───────────────────────────────────────────────────────────────────────

const levelsOf = (state: GameState, world: EngineWorld) => conditionsOf(state, world).levels?.prices ?? 1;

/** People around the airports the campaign addresses, and what one costs to reach (rich countries are dearer). */
function peopleOf(state: GameState, world: EngineWorld, spec: CampaignSpec): { people: number; price: number } {
  const ids = new Set([spec.stationId]);
  // New routes and sales are advertised at both ends; a destination and a brand at home.
  if (spec.kind === 'launch' || spec.kind === 'sale') for (const id of spec.routeIds ?? []) if (state.routes[id]) ids.add(state.routes[id]!.destinationId);
  let people = 0;
  let cost = 0;
  for (const id of ids) {
    const a = world.airportById.get(id);
    if (!a) continue;
    people += a.marketPop;
    cost += a.marketPop * wageFactor(world, a.country);
  }
  return { people, price: people > 0 ? cost / people : 1 };
}

export interface CampaignQuote {
  /** The airline's cost and the tourist board's share (US$). */
  costUsd: number;
  boardUsd: number;
  people: number;
  routes: number;
  /** Over the campaign and the weeks people remember it: extra passengers and result (US$, before the campaign's cost). */
  pax: number;
  usd: number;
  tired: boolean;
  /** Share of travellers who know the airline: now, and more by the end (0–1). */
  known: number;
  learn: number;
  /** Rivals who may answer (the likeliest first), counted in the result by their chance; and the result if nobody does. */
  answers: LikelyAnswer[];
  quietUsd?: number;
}

export function campaignCost(state: GameState, world: EngineWorld, spec: CampaignSpec): { costUsd: number; boardUsd: number; people: number } {
  const { people, price } = peopleOf(state, world, spec);
  const level = levelsOf(state, world);
  if (spec.kind === 'sponsor') return { costUsd: Math.round((people * SPONSOR[spec.size].perPersonYear * price * level * spec.weeks) / 52 / 1000) * 1000, boardUsd: 0, people: Math.round(people * SPONSOR[spec.size].attention) };
  const reached = people * REACH[spec.size];
  // Reaching more of the same people gets dearer: the last ones hardly look.
  const media = reached * CAMPAIGN.perPerson * (0.7 + REACH[spec.size]) * price * (spec.routeIds ? CAMPAIGN.targeted : 1) * (0.35 + (0.65 * spec.weeks) / 4);
  const total = Math.round(((media + CAMPAIGN.production) * level) / 1000) * 1000;
  const resort = spec.kind === 'place' ? Math.max(0, ...(spec.routeIds ?? []).map((id) => RESORTS[state.routes[id]?.destinationId ?? ''] ?? 0)) : 0;
  const board = spec.kind === 'place' ? CAMPAIGN.boardShare[0] + (CAMPAIGN.boardShare[1] - CAMPAIGN.boardShare[0]) * resort : 0;
  return { costUsd: Math.round(total * (1 - board)), boardUsd: Math.round(total * board), people: Math.round(reached * (spec.routeIds ? CAMPAIGN.targeted : 1)) };
}

/** Is this sale the second on one of its routes within half a year? */
const isTired = (airline: Airline, spec: CampaignSpec) =>
  spec.kind === 'sale' && (airline.adverts ?? []).some((c) => c.kind === 'sale' && spec.startAt - c.endAt < CAMPAIGN.tiredDays * DAY && c.routeIds?.some((id) => spec.routeIds?.includes(id)));

/** Average attention during the campaign, and how many full weeks of it follow afterwards. */
export function attention(spec: Pick<CampaignSpec, 'kind' | 'size' | 'weeks'>): { during: number; after: number } {
  const top = spec.kind === 'sponsor' ? SPONSOR[spec.size].attention : REACH[spec.size];
  const days = spec.weeks * 7;
  const during = top * (1 - (CAMPAIGN.buildDays / days) * (1 - Math.exp(-days / CAMPAIGN.buildDays)));
  const end = top * (1 - Math.exp(-days / CAMPAIGN.buildDays));
  return { during, after: (end * (CAMPAIGN.forgetDays / Math.LN2)) / 7 };
}

/** One route's extra passengers and result in a week with this effect (the route model with and without it). */
function weekWorth(state: GameState, world: EngineWorld, route: Route, e: CampaignEffect, ramp: number, memo: Map<string, ReturnType<typeof routeOutlook>>): { pax: number; usd: number } | null {
  const run = (off: number, r: number, pull?: { business: number; leisure: number }) => routeOutlook(state, world, route, 1 - off, r, state.time, { rivalsWait: true, ...(pull ? { pull } : {}) });
  const key = `${route.id}|${ramp}`;
  if (!memo.has(key)) memo.set(key, run(0, ramp));
  const before = memo.get(key);
  const after = run(e.off, ramp + (1 - ramp) * e.ramp, e);
  return before && after ? { pax: after.week.pax - before.week.pax, usd: after.result - before.result } : null;
}

/** Adds up a campaign's worth over its routes; for big stations the busiest ones stand for all. */
const SAMPLE = 10;
function worthOn(state: GameState, world: EngineWorld, airline: Airline, spec: CampaignSpec, effect: (r: Route) => CampaignEffect | null, at: SimTime = state.time, memo: Map<string, ReturnType<typeof routeOutlook>> = new Map()): { pax: number; usd: number; routes: number } {
  const week = state.finance[airline.id]?.history.at(-1);
  const pax = (r: Route) => week?.routes[r.id]?.pax ?? 1;
  const all = campaignRoutes(state, airline, spec.stationId)
    .filter((r) => speaksTo(spec, r) > 0 && !outOfSeason(r, state.time))
    .sort((a, b) => pax(b) - pax(a));
  // Every n-th of the busy ones, so small routes are in the sample too.
  const step = Math.max(1, all.length / SAMPLE);
  const some = all.length <= SAMPLE ? all : Array.from({ length: SAMPLE }, (_, i) => all[Math.floor(i * step)]!);
  let sum = { pax: 0, usd: 0 };
  for (const r of some) {
    const e = effect(r);
    const w = e && weekWorth(state, world, r, e, rampUp(r.openedAt, Math.max(at, r.openedAt)), memo);
    if (w) sum = { pax: sum.pax + w.pax, usd: sum.usd + w.usd };
  }
  const total = all.reduce((n, r) => n + pax(r), 0);
  const seen = some.reduce((n, r) => n + pax(r), 0);
  const k = seen > 0 ? total / seen : 1;
  return { pax: sum.pax * k, usd: sum.usd * k, routes: all.length };
}

/** `compare` also works out the result if no rival answers. */
export function campaignQuote(state: GameState, world: EngineWorld, airline: Airline, spec: CampaignSpec, compare = false): CampaignQuote {
  const cost = campaignCost(state, world, spec);
  const tired = isTired(airline, spec);
  const a = attention(spec);
  const memo = new Map<string, ReturnType<typeof routeOutlook>>();
  const middle = spec.startAt + (spec.weeks * WEEK) / 2;
  const worth = (e: (r: Route) => CampaignEffect | null, at = middle) => worthOn(state, world, airline, spec, e, at, memo);
  // During the campaign; and afterwards, as if everybody who still remembers did so at once for fewer weeks.
  const answers = likelyAnswers(state, world, airline, spec, spokenTo(state, airline, spec));
  // Each answer lasts only part of the campaign, or goes on after it.
  const days = (x: LikelyAnswer) => (spec.kind === 'sale' ? Math.max(0, spec.weeks * 7 - 2) : 7 * (x.how === 'match' ? ANSWERS.launchWeeks : ANSWERS.adWeeks));
  const expected = answers.map((x) => ({ ...x, weight: (x.chance * days(x)) / (spec.weeks * 7) }));
  const whileOn = (list: Answer[]) => worth((r) => effectOf([{ c: { ...spec, tired }, heard: a.during, selling: spec.kind === 'sale', dip: 0, answers: list }], state, r));
  const during = whileOn(expected);
  const quiet = compare && expected.length ? whileOn([]) : null;
  const after = worth((r) => effectOf([{ c: { ...spec, tired }, heard: a.during, selling: false, dip: 0 }], state, r), spec.startAt + spec.weeks * WEEK);
  const tail = a.after / a.during;
  // A sale's dip afterwards: about half its length at full strength.
  const dip = spec.kind === 'sale' ? worth((r) => effectOf([{ c: { ...spec, tired }, heard: 0, selling: false, dip: 1 }], state, r)) : { pax: 0, usd: 0 };
  const dipWeeks = CAMPAIGN.dipDays / 7 / 2;
  // People who got to know the airline stay: a little more preference for about five months.
  const known = state.reputation[airline.id]?.awareness ?? 1;
  const learn = teaches(spec.kind) ? (1 - known) * (1 - Math.exp(-CAMPAIGN.awareness * stationShare(state, airline, spec) * (a.during * Math.min(spec.weeks, CAMPAIGN.knownWeeks) + a.after))) : 0;
  const pull = 1 + (0.15 * learn) / (0.85 + 0.15 * known);
  const later = learn > 0.001 ? worth((r) => (r.originId === spec.stationId ? { business: pull, leisure: pull, off: 0, ramp: 0 } : null)) : { pax: 0, usd: 0 };
  return {
    ...cost,
    routes: during.routes,
    pax: during.pax * spec.weeks + after.pax * tail + dip.pax * dipWeeks + later.pax * CAMPAIGN.knownWeeks,
    usd: during.usd * spec.weeks + after.usd * tail + dip.usd * dipWeeks + later.usd * CAMPAIGN.knownWeeks,
    tired,
    known,
    learn,
    answers: answers.filter((x) => x.chance >= ANSWERS.mention),
    ...(quiet ? { quietUsd: quiet.usd * spec.weeks + after.usd * tail + dip.usd * dipWeeks + later.usd * CAMPAIGN.knownWeeks } : {}),
  };
}

/** The routes a campaign speaks about that fly now. */
const spokenTo = (state: GameState, airline: Airline, spec: CampaignSpec): Route[] => campaignRoutes(state, airline, spec.stationId).filter((r) => speaksTo(spec, r) > 0 && !outOfSeason(r, state.time));

const teaches = (kind: CampaignSpec['kind']) => kind === 'brand' || kind === 'sponsor' || kind === 'launch';

// ─── Commands ───────────────────────────────────────────────────────────────────

export const earliestStart = (time: SimTime): SimTime => {
  // A Monday, two weeks ahead at least.
  const day = startOfDay(time) + CAMPAIGN.leadWeeks * WEEK;
  return day + ((7 - weekdayOf(day)) % 7) * DAY;
};

export function campaignProblem(state: GameState, world: EngineWorld, airline: Airline, spec: CampaignSpec): CampaignError | null {
  if (activeOf(airline).filter((c) => c.endAt > state.time && !c.stopped).length >= CAMPAIGN.max) return 'campaignMany';
  if (!stationsOf(airline).includes(spec.stationId)) return 'campaignWhere';
  const single = spec.kind === 'launch' || spec.kind === 'sale' || spec.kind === 'place';
  const routes = (spec.routeIds ?? []).map((id) => state.routes[id]);
  if (single !== !!spec.routeIds?.length || routes.some((r) => !r || r.airlineId !== airline.id || r.charter || r.freight || r.originId !== spec.stationId)) return 'campaignRoutes';
  if (spec.kind === 'launch' && routes.length > 5) return 'campaignRoutes';
  if (spec.kind === 'place' && new Set(routes.map((r) => r!.destinationId)).size !== 1) return 'campaignRoutes';
  const [lo, hi] = spec.kind === 'sale' ? CAMPAIGN.saleWeeks : spec.kind === 'sponsor' ? [52, 156] : CAMPAIGN.weeks;
  if (!Number.isInteger(spec.weeks) || spec.weeks < lo || spec.weeks > hi) return 'campaignWeeks';
  if (!Number.isFinite(spec.startAt) || spec.startAt < startOfDay(state.time) + CAMPAIGN.leadWeeks * WEEK || spec.startAt > state.time + 53 * WEEK) return 'campaignStart';
  if (spec.kind === 'sale') {
    if (!spec.off || spec.off < CAMPAIGN.off[0] || spec.off > CAMPAIGN.off.at(-1)!) return 'campaignSale';
    const year = toDate(state.time);
    if (routes.some((r) => regulatedRange(world.airportById.get(r!.originId)!.country, world.airportById.get(r!.destinationId)!.country, year))) return 'campaignRegulated';
  }
  return null;
}

export function bookCampaign(state: GameState, world: EngineWorld, airlineId: string, spec: CampaignSpec): { error: CampaignError } | { id: string } {
  const airline = state.airlines[airlineId]!;
  const problem = campaignProblem(state, world, airline, spec);
  if (problem) return { error: problem };
  const { costUsd, boardUsd } = campaignCost(state, world, spec);
  const rate = (state.fx[airline.currency] ?? 1) / (state.fx.USD ?? 1);
  // A year of a sponsoring contract, else the whole campaign, has to be there.
  const due = spec.kind === 'sponsor' ? (costUsd / spec.weeks) * 52 : costUsd;
  if (due * rate > airline.cash.amount) return { error: 'campaignCash' };
  const id = `MC${state.nextId++}`;
  const c: Campaign = {
    kind: spec.kind,
    size: spec.size,
    audience: spec.audience,
    stationId: spec.stationId,
    ...(spec.routeIds?.length ? { routeIds: [...new Set(spec.routeIds)] } : {}),
    ...(spec.kind === 'sale' ? { off: spec.off } : {}),
    ...(spec.kind === 'sponsor' ? { theme: spec.theme ?? 'football' } : {}),
    ...(spec.slogan?.trim() ? { slogan: spec.slogan.trim().slice(0, 60) } : {}),
    weeks: spec.weeks,
    startAt: startOfDay(spec.startAt),
    endAt: startOfDay(spec.startAt) + spec.weeks * WEEK,
    id,
    costUsd,
    paidUsd: 0,
    ...(boardUsd ? { boardUsd } : {}),
    heard: 0,
    ...(isTired(airline, spec) ? { tired: true } : {}),
    pax: 0,
    usd: 0,
  };
  (airline.adverts ??= []).push(c);
  return { id };
}

function pay(state: GameState, airlineId: string, c: Campaign, usd: number): void {
  const due = Math.min(usd, c.costUsd - c.paidUsd);
  if (due <= 0) return;
  c.paidUsd += due;
  const paid = -book(state, airlineId, 'marketing', money(-Math.round(due), 'USD'), c.id).amount;
  bookPnl(state, airlineId, 'marketing', paid);
}

/** What stopping costs now (US$): nothing before the adverts are made, else the media booked, or the sponsor's exit fee. */
export function stopCost(state: GameState, c: Campaign): number {
  const left = c.costUsd - c.paidUsd;
  if (c.kind === 'sponsor') return Math.round(left * SPONSOR_EXIT);
  if (state.time < c.startAt) return Math.round(Math.min(left, c.costUsd * 0.15));
  return Math.round(Math.min(left, (c.costUsd / (c.weeks * 7)) * CAMPAIGN.stopDays));
}

export function stopCampaign(state: GameState, airlineId: string, id: string): CampaignError | null {
  const c = state.airlines[airlineId]!.adverts?.find((x) => x.id === id);
  if (!c || c.done || c.stopped || state.time >= c.endAt) return 'campaignUnknown';
  pay(state, airlineId, c, stopCost(state, c));
  c.stopped = true;
  c.costUsd = c.paidUsd;
  if (state.time < c.startAt) c.done = true;
  c.endAt = Math.min(c.endAt, Math.max(state.time, c.startAt));
  return null;
}

// ─── Every day ──────────────────────────────────────────────────────────────────

export function marketingDailyStep(state: GameState, world: EngineWorld): void {
  const monday = weekdayOf(state.time) === 0;
  for (const airline of Object.values(state.airlines)) {
    if (!airline.adverts?.length) continue;
    const rep = state.reputation[airline.id];
    for (const c of airline.adverts) {
      if (c.done) continue;
      // Routes given up are no longer advertised.
      if (c.routeIds && !c.routeIds.some((id) => state.routes[id])) {
        if (!c.stopped && state.time < c.endAt) stopCampaign(state, airline.id, c.id);
        c.done = true;
        continue;
      }
      if (running(c, state.time) && state.time - c.startAt < DAY && !c.answers) c.answers = drawAnswers(state, world, airline, c, spokenTo(state, airline, c));
      answersDaily(state, world, airline, c);
      if (running(c, state.time)) {
        if (state.time - c.startAt < DAY) postMessage(state, { airlineId: airline.id, kind: 'campaignStarted', level: 'info', params: { kind: c.kind, airport: world.airportById.get(c.stationId)?.iata ?? c.stationId } });
        const top = c.kind === 'sponsor' ? SPONSOR[c.size].attention : REACH[c.size];
        // Sponsoring takes months to be noticed.
        c.heard += (top - c.heard) / (c.kind === 'sponsor' ? 60 : CAMPAIGN.buildDays);
        pay(state, airline.id, c, c.costUsd / (c.weeks * 7));
      } else if (state.time >= c.endAt) {
        if (c.costUsd > c.paidUsd && !c.stopped) pay(state, airline.id, c, c.costUsd - c.paidUsd);
        c.heard *= 0.5 ** (1 / CAMPAIGN.forgetDays);
      }
      if (c.heard > 0.005 && rep && teaches(c.kind)) {
        const share = stationShare(state, airline, c);
        rep.awareness = Math.min(1, rep.awareness + (CAMPAIGN.awareness / 7) * c.heard * share * (1 - rep.awareness));
      }
      // Each Monday the week that just ended.
      if (monday && state.time > c.startAt && (c.heard > 0.02 || running(c, state.time))) {
        const w = worthOn(state, world, airline, c, (r) => ownEffect({ ...state, time: state.time - DAY, airlines: { ...state.airlines, [airline.id]: { ...airline, adverts: [c] } } }, r));
        c.pax += w.pax;
        c.usd += w.usd;
      }
      // Forgotten: the result is known.
      if (state.time >= c.endAt && (c.heard < 0.06 || state.time - c.endAt > 10 * WEEK)) {
        c.done = true;
        const rate = (state.fx[airline.currency] ?? 1) / (state.fx.USD ?? 1);
        postMessage(state, { airlineId: airline.id, kind: 'campaignDone', level: 'info', params: { kind: c.kind, airport: world.airportById.get(c.stationId)?.iata ?? c.stationId, pax: Math.round(c.pax), result: Math.round((c.usd - c.costUsd) * rate), currency: airline.currency } });
      }
    }
    const finished = airline.adverts.filter((c) => c.done);
    if (finished.length > KEEP) airline.adverts = airline.adverts.filter((c) => !c.done || finished.indexOf(c) >= finished.length - KEEP);
  }
}

/** Share of the airline's passengers who start at the campaign's station (or fly its routes): who can get to know it. */
function stationShare(state: GameState, airline: Airline, c: CampaignSpec): number {
  const week = state.finance[airline.id]?.history.at(-1);
  if (!week) return 1;
  let all = 0;
  let here = 0;
  for (const [id, s] of Object.entries(week.routes)) {
    const r = state.routes[id];
    if (!r || r.charter || r.freight) continue;
    all += s.pax;
    if (speaksTo(c, r) > 0) here += s.pax;
  }
  return all > 0 ? here / all : 1;
}
