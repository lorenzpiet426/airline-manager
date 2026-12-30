// Rivals' own marketing campaigns (2026-12-30): fare sales on part of their routes, adverts for a new route of theirs and
// image campaigns. While one runs it draws travellers from the player's flights by the rival's share of the flights there.
// The player can match a sale route by route: fares come down on part of the seats until it ends, without adverts.
// Luck from stable hashes; partners are left out. Only ticket sales ask this file, forecasts stay those of a normal week.
import { ANSWERS, CAMPAIGN, RIVAL_ADS, type RivalAd } from '../data/marketing';
import { regulatedRange } from '../data/eras';
import { postMessage } from './core';
import { competitorsOn } from './economics';
import { unit } from './hash';
import { gauss, noiseOf, proposeChoice, routeOutlook } from './managers';
import { answering } from './rivalAnswers';
import { pairsOfRoute } from './schedule';
import { outOfSeason } from './seasons';
import type { Airline, GameState, Manager, Route } from './state';
import { looks } from './teams';
import { MINUTES_PER_DAY, startOfDay, toDate, weekdayOf, type SimTime } from './time';
import { dayCount } from './timetable';
import type { EngineWorld } from './world';
import { conditionsOf } from './worldEvents';

const DAY = MINUTES_PER_DAY;
const WEEK = 7 * DAY;

export type RivalAdError = 'rivalAdUnknown' | 'rivalAdRoutes' | 'campaignRegulated';

export const rivalAdRuns = (ad: RivalAd, time: SimTime): boolean => ad.from <= time && time < ad.until;
const plain = (r: Route) => !r.charter && !r.freight;
/** The airline's routes a rival's campaign speaks about. */
export const touchedRoutes = (state: GameState, airlineId: string, ad: RivalAd): Route[] =>
  Object.keys(ad.shares).flatMap((id) => (state.routes[id]?.airlineId === airlineId ? [state.routes[id]!] : []));
/** Campaigns running now on the airline's routes, those with most of its passengers first. */
export const rivalAdsOn = (state: GameState, airlineId: string): RivalAd[] =>
  (state.rivalAds ?? [])
    .filter((ad) => rivalAdRuns(ad, state.time) && touchedRoutes(state, airlineId, ad).length > 0)
    .sort((a, b) => adWeight(state, airlineId, b) - adWeight(state, airlineId, a));

/** Share of the airline's passengers who fly where the rival advertises, weighted by the rival's share of the flights. */
export function adWeight(state: GameState, airlineId: string, ad: RivalAd): number {
  const week = state.finance[airlineId]?.history.at(-1);
  let all = 0;
  let here = 0;
  for (const [id, s] of Object.entries(week?.routes ?? {})) {
    all += s.pax;
    here += s.pax * (ad.shares[id] ?? 0);
  }
  return all > 0 ? here / all : 0;
}

/** What one campaign does to the travellers' preference on a route where the rival has this share of the flights. */
function pullOf(ad: Pick<RivalAd, 'kind' | 'off'>, share: number): { business: number; leisure: number } {
  const one = (s: 'business' | 'leisure') => (ad.off ? (1 - ad.off * CAMPAIGN.saleShare) ** (ANSWERS.price[s] * share) : 1) * (ad.kind === 'sale' ? 1 : 1 - ANSWERS.pull[s] * share);
  return { business: one('business'), leisure: one('leisure') };
}

/** What rivals' campaigns do on a route now: travellers' preference, and the airline's own fares off where it matches. */
export function rivalAdEffect(state: GameState, route: Pick<Route, 'id' | 'airlineId'>): { business: number; leisure: number; off: number } | null {
  let out: { business: number; leisure: number; off: number } | null = null;
  for (const ad of state.rivalAds ?? []) {
    const share = ad.shares[route.id];
    if (!share || state.time < ad.from) continue;
    const mine = !!ad.off && !!ad.matched?.[route.airlineId]?.includes(route.id);
    if (state.time >= ad.until) {
      // After a matched sale, as after one's own: people have their tickets.
      const dip = mine ? 1 - (state.time - ad.until) / (CAMPAIGN.dipDays * DAY) : 0;
      if (dip > 0) (out ??= { business: 1, leisure: 1, off: 0 }).leisure *= 1 - CAMPAIGN.dip * dip;
      continue;
    }
    out ??= { business: 1, leisure: 1, off: 0 };
    const p = pullOf(ad, share);
    out.business *= p.business;
    out.leisure *= p.leisure;
    if (mine) out.off = Math.max(out.off, ad.off! * CAMPAIGN.saleShare);
  }
  return out;
}

// ─── Every Monday ───────────────────────────────────────────────────────────────

interface Rival {
  shares: Record<string, number>;
  /** Routes with free fares. */
  free: Set<string>;
  /** New routes of the rival since last Monday. */
  fresh: string[];
  slump: number;
}

/** Who flies on the player's routes, with their share of the flights. */
function rivalsOf(state: GameState, world: EngineWorld): Map<string, Rival> {
  const out = new Map<string, Rival>();
  const cond = conditionsOf(state, world);
  const date = toDate(state.time);
  for (const r of Object.values(state.routes)) {
    const airline = state.airlines[r.airlineId];
    if (airline?.controller !== 'human' || !plain(r) || outOfSeason(r, state.time)) continue;
    const a = world.airportById.get(r.originId);
    const b = world.airportById.get(r.destinationId);
    if (!a || !b) continue;
    const others = competitorsOn(world, a, b, undefined, state.ai) ?? [];
    const own = pairsOfRoute(state, r.id).reduce((n, p) => n + dayCount(p.days), 0);
    const all = own + others.reduce((n, c) => n + c.weekly, 0);
    if (!own) continue;
    const free = !regulatedRange(a.country, b.country, date);
    const [A, B] = a.id < b.id ? [a.id, b.id] : [b.id, a.id];
    for (const c of others) {
      const share = c.weekly / all;
      // Feeder brands without a code of their own advertise under their parent's name.
      if (share < RIVAL_ADS.minShare || /^Q\d/.test(c.airlineId) || airline.partners?.includes(c.airlineId)) continue;
      const x = out.get(c.airlineId) ?? { shares: {}, free: new Set<string>(), fresh: [], slump: 1 };
      out.set(c.airlineId, x);
      x.shares[r.id] = Math.round(share * 1000) / 1000;
      if (free) x.free.add(r.id);
      const change = state.ai.routes[`${c.airlineId}|${A}|${B}`];
      if (change?.added && !change.closed && state.time - change.since <= WEEK) x.fresh.push(r.id);
      x.slump = Math.min(x.slump, cond.capacity(a, b, c.model));
    }
  }
  return out;
}

export function rivalAdsDailyStep(state: GameState, world: EngineWorld): void {
  if (state.rivalAds) state.rivalAds = state.rivalAds.filter((ad) => state.time - ad.until < RIVAL_ADS.keepDays * DAY);
  if (weekdayOf(state.time) !== 0 || !world.realAirlines) return;
  const day = startOfDay(state.time);
  const month = toDate(day).getUTCMonth();
  const fresh: RivalAd[] = [];
  const answerers = new Set(Object.values(state.airlines).flatMap((a) => (a.adverts ?? []).flatMap((c) => answering(c, state.time).map((x) => x.airlineId))));
  for (const [id, x] of rivalsOf(state, world)) {
    const who = world.realAirlines.byId.get(id);
    if (!who) continue;
    const key = `rivalad|${state.seed}|${id}|${day}`;
    const only = (ids: string[]) => Object.fromEntries(ids.map((r) => [r, x.shares[r]!]));
    const cheap = who.model === 'lowcost' ? 'lowcost' : 'legacy';
    const add = (ad: Omit<RivalAd, 'id' | 'airlineId' | 'from' | 'until'>, weeks: number) => {
      if (Object.keys(ad.shares).length) fresh.push({ id: `RA${id}|${day}`, airlineId: id, from: day, until: day + weeks * WEEK, ...ad });
    };
    const between = ([lo, hi]: readonly [number, number], s: string) => lo + Math.floor(unit(`${key}|${s}`) * (hi - lo + 1));
    if (x.fresh.length && unit(`${key}|launch`) < RIVAL_ADS.launch) {
      const free = x.fresh.every((r) => x.free.has(r));
      add({ kind: 'launch', ...(free ? { off: RIVAL_ADS.launchOff[cheap] } : {}), shares: only(x.fresh) }, RIVAL_ADS.launchWeeks);
      continue;
    }
    // One at a time, with a pause; and not while it already answers a campaign of the player's.
    if (answerers.has(id) || state.rivalAds?.some((ad) => ad.airlineId === id && day - ad.until < RIVAL_ADS.pause * WEEK)) continue;
    const empty = Math.min(RIVAL_ADS.slump, 1 + 5 * Math.max(0, 1 - x.slump));
    if (unit(`${key}|sale`) < (RIVAL_ADS.sales[who.model] / 52) * RIVAL_ADS.months[month]! * empty) {
      const offs = RIVAL_ADS.off[cheap];
      const routes = [...x.free].filter((r) => unit(`${key}|${state.routes[r]!.originId}|${state.routes[r]!.destinationId}`) < RIVAL_ADS.scope);
      add({ kind: 'sale', off: offs[between([0, offs.length - 1], 'off')]!, shares: only(routes) }, between(RIVAL_ADS.weeks, 'weeks'));
    } else if (unit(`${key}|brand`) < RIVAL_ADS.brand[who.model] / 52) add({ kind: 'brand', shares: x.shares }, between(RIVAL_ADS.brandWeeks, 'weeks'));
  }
  if (!fresh.length) return;
  state.rivalAds = [...(state.rivalAds ?? []), ...fresh];
  for (const airline of Object.values(state.airlines)) {
    if (airline.controller !== 'human') continue;
    const told = fresh.filter((ad) => ad.kind === 'sale' && adWeight(state, airline.id, ad) >= RIVAL_ADS.tell).sort((a, b) => adWeight(state, airline.id, b) - adWeight(state, airline.id, a));
    if (!told.length) continue;
    const names = told.map((ad) => world.realAirlines!.byId.get(ad.airlineId)?.name ?? ad.airlineId);
    postMessage(state, {
      airlineId: airline.id,
      kind: 'rivalSale',
      level: 'info',
      params: { rivals: names.slice(0, 3).join(', '), more: Math.max(0, names.length - 3), off: Math.max(...told.map((ad) => ad.off ?? 0)), routes: new Set(told.flatMap((ad) => touchedRoutes(state, airline.id, ad).map((r) => r.id))).size, until: Math.max(...told.map((ad) => ad.until)) },
    });
  }
}

// ─── Matching ───────────────────────────────────────────────────────────────────

export interface MatchRoute {
  routeId: string;
  /** Result until the campaign ends against a normal time (US$): leaving it alone, and matching. */
  leaveUsd: number;
  matchUsd: number;
  leavePax: number;
  matchPax: number;
}

/** Each route the campaign touches, left alone and matched, over the weeks still to go. `most` = only the busiest ones. */
export function matchQuote(state: GameState, world: EngineWorld, airlineId: string, ad: RivalAd, most = 12): MatchRoute[] {
  const weeks = Math.max(0, ad.until - state.time) / WEEK;
  const pax = state.finance[airlineId]?.history.at(-1)?.routes;
  const weight = (r: Route) => (pax?.[r.id]?.pax ?? 0) * (ad.shares[r.id] ?? 0);
  return touchedRoutes(state, airlineId, ad)
    .filter((r) => plain(r) && !outOfSeason(r, state.time))
    .sort((a, b) => weight(b) - weight(a))
    .slice(0, most)
    .flatMap((r) => {
      const pull = pullOf(ad, ad.shares[r.id]!);
      const run = (off: number, p?: typeof pull) => routeOutlook(state, world, r, 1 - off, undefined, state.time, { rivalsWait: true, ...(p ? { pull: p } : {}) });
      const before = run(0);
      const leave = run(0, pull);
      const match = ad.off ? run(ad.off * CAMPAIGN.saleShare, pull) : leave;
      // The quiet spell after a matched sale: half its length at full strength.
      const dip = ad.off ? run(0, { business: 1, leisure: 1 - CAMPAIGN.dip }) : before;
      if (!before || !leave || !match || !dip) return [];
      const dipWeeks = CAMPAIGN.dipDays / 7 / 2;
      return [{ routeId: r.id, leaveUsd: (leave.result - before.result) * weeks, matchUsd: (match.result - before.result) * weeks + (dip.result - before.result) * dipWeeks, leavePax: (leave.week.pax - before.week.pax) * weeks, matchPax: (match.week.pax - before.week.pax) * weeks + (dip.week.pax - before.week.pax) * dipWeeks }];
    });
}

/** Takes the airline's fares down with the rival's on these routes until its sale ends (none = back to normal fares). */
export function matchRival(state: GameState, world: EngineWorld, airlineId: string, id: string, routeIds: readonly string[]): RivalAdError | null {
  const ad = state.rivalAds?.find((x) => x.id === id);
  if (!ad || !ad.off || !rivalAdRuns(ad, state.time)) return 'rivalAdUnknown';
  const ids = [...new Set(routeIds)];
  const routes = ids.map((r) => state.routes[r]);
  if (routes.some((r) => !r || r.airlineId !== airlineId || !ad.shares[r.id])) return 'rivalAdRoutes';
  const date = toDate(state.time);
  if (routes.some((r) => regulatedRange(world.airportById.get(r!.originId)!.country, world.airportById.get(r!.destinationId)!.country, date))) return 'campaignRegulated';
  const { [airlineId]: _old, ...rest } = ad.matched ?? {};
  void _old;
  ad.matched = ids.length ? { ...rest, [airlineId]: ids } : rest;
  return null;
}

/** The head of revenue's look on Mondays: match where empty seats make it worth it, leave the others alone. */
export function rivalSaleReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const code = (id: string) => world.airportById.get(id)?.iata ?? id;
  const sales = rivalAdsOn(state, airline.id)
    .filter((ad) => ad.off && !ad.matched?.[airline.id] && state.time - ad.from < DAY && adWeight(state, airline.id, ad) >= RIVAL_ADS.tell / 2)
    .slice(0, looks(m, 2));
  for (const ad of sales) {
    const good = matchQuote(state, world, airline.id, ad, 6)
      .map((q) => {
        const gain = q.matchUsd - q.leaveUsd;
        return { q, gain, est: gain + gauss(`match|${ad.id}|${q.routeId}`) * noiseOf(m) * Math.max(Math.abs(gain), Math.abs(q.leaveUsd)) };
      })
      .filter((x) => x.est > 500);
    if (!good.length) continue;
    const est = good.reduce((n, x) => n + x.est, 0);
    const gain = good.reduce((n, x) => n + x.gain, 0);
    const routeIds = good.map((x) => x.q.routeId);
    const yearly = (usd: number) => Math.round(usd / 52);
    proposeChoice(state, world, airline, 'revenue', m, [{
      kind: 'matchSale',
      target: `matchSale|${ad.id}`,
      params: { rival: world.realAirlines?.byId.get(ad.airlineId)?.name ?? ad.airlineId, off: ad.off!, routes: routeIds.map((r) => code(state.routes[r]!.destinationId)).join(', '), until: ad.until },
      command: { type: 'MatchRival', airlineId: airline.id, payload: { id: ad.id, routeIds } },
      forecastUsd: yearly(est),
      actualUsd: yearly(gain),
      memo: { low: yearly(est * 0.5), high: yearly(est * 1.5), cashNowUsd: 0, startAt: state.time, facts: { morePax: Math.round(good.reduce((n, x) => n + x.q.matchPax - x.q.leavePax, 0)), moreUsd: Math.round(est) } },
    }], true);
  }
}
