// Rivals answer marketing campaigns (2026-12-30): a fare sale is matched within days by most airlines on the same routes, a new
// route is greeted with a sale or adverts by some, image campaigns are mostly left alone. Partners never answer, and nobody
// bothers with an airline that hardly flies there. Luck from stable hashes.
import { ANSWER, ANSWERS, type AnswerKind, type Campaign, type CampaignSpec, type RivalAnswer } from '../data/marketing';
import { regulatedRange } from '../data/eras';
import { stationsOf } from './bases';
import { postMessage } from './core';
import { competitorsOn } from './economics';
import { unit } from './hash';
import { pairsOfRoute } from './schedule';
import type { Airline, GameState, Route } from './state';
import { MINUTES_PER_DAY, startOfDay, toDate, type SimTime } from './time';
import { dayCount } from './timetable';
import type { EngineWorld } from './world';
import { conditionsOf } from './worldEvents';

const DAY = MINUTES_PER_DAY;
const WEEK = 7 * DAY;

export interface LikelyAnswer {
  airlineId: string;
  name: string;
  how: AnswerKind;
  off?: number;
  shares: Record<string, number>;
  /** 0–1. */
  chance: number;
}

/** Who might answer this campaign on these routes, the likeliest first. */
export function likelyAnswers(state: GameState, world: EngineWorld, airline: Airline, spec: CampaignSpec, routes: readonly Route[]): LikelyAnswer[] {
  const real = world.realAirlines;
  if (!real || spec.kind === 'sponsor') return [];
  const stations = new Set(stationsOf(airline));
  const partners = new Set(airline.partners ?? []);
  const cond = conditionsOf(state, world);
  const year = toDate(state.time);
  const seen = new Map<string, { theirs: number; all: number; mine: number; free: boolean; shares: Record<string, number> }>();
  for (const r of routes) {
    const a = world.airportById.get(r.originId);
    const b = world.airportById.get(r.destinationId);
    if (!a || !b) continue;
    const others = competitorsOn(world, a, b, undefined, state.ai) ?? [];
    const own = pairsOfRoute(state, r.id).reduce((n, p) => n + dayCount(p.days), 0);
    const all = own + others.reduce((n, c) => n + c.weekly, 0);
    const free = !regulatedRange(a.country, b.country, year);
    for (const c of others) {
      // An airline cutting its flights in a slump has other worries.
      // Feeder brands without a code of their own (United Express) sell at their parent's fares: the parent answers.
      if (c.weekly < 1 || /^Q\d/.test(c.airlineId) || partners.has(c.airlineId) || state.ai.airlines[c.airlineId]?.court || cond.capacity(a, b, c.model) < 0.95) continue;
      const x = seen.get(c.airlineId) ?? { theirs: 0, all: 0, mine: 0, free: false, shares: {} };
      seen.set(c.airlineId, { theirs: x.theirs + c.weekly, all: x.all + all, mine: x.mine + own, free: x.free || free, shares: { ...x.shares, [r.id]: Math.round((c.weekly / all) * 1000) / 1000 } });
    }
  }
  const out: LikelyAnswer[] = [];
  for (const [id, x] of seen) {
    const who = real.byId.get(id);
    if (!who || x.all <= 0) continue;
    const type = who.model === 'legacy' && who.hubs.some((h) => stations.has(h)) ? 'home' : who.model;
    const notice = Math.min(1, ANSWERS.notice[0] + (ANSWERS.notice[1] * x.mine) / x.all);
    // The deeper the cut, the harder to ignore.
    const deep = spec.kind === 'sale' ? 0.7 + 1.5 * (spec.off ?? 0) : 1;
    const chance = Math.min(ANSWERS.max, ANSWER[spec.kind][type] * ANSWERS.size[spec.size] * notice * deep);
    if (chance <= 0) continue;
    const price = x.free && (spec.kind === 'sale' || (spec.kind === 'launch' && who.model === 'lowcost'));
    // Where fares are regulated a sale can't be answered with one.
    const off = price ? (spec.kind === 'sale' ? (spec.off ?? 0) * (who.model === 'lowcost' ? ANSWERS.part.lowcost : ANSWERS.part.legacy) : ANSWERS.launchOff) : 0;
    out.push({ airlineId: id, name: who.name, how: price ? 'match' : 'ads', ...(price ? { off: Math.round(off * 100) / 100 } : {}), shares: x.shares, chance });
  }
  const weight = (x: LikelyAnswer) => Object.values(x.shares).reduce((n, s) => n + s, 0);
  return out.sort((a, b) => b.chance - a.chance || weight(b) - weight(a) || (a.airlineId < b.airlineId ? -1 : 1));
}

/** On the campaign's first day: who answers, when and until when. */
export function drawAnswers(state: GameState, world: EngineWorld, airline: Airline, c: Campaign, routes: readonly Route[]): RivalAnswer[] {
  const [lo, hi] = ANSWERS.days[c.kind];
  // A rival with a sale of its own there is cheap already.
  const onSale = new Set((state.rivalAds ?? []).filter((ad) => ad.off && ad.until > state.time && routes.some((r) => ad.shares[r.id])).map((ad) => ad.airlineId));
  return likelyAnswers(state, world, airline, c, routes).flatMap((x) => {
    if (onSale.has(x.airlineId)) return [];
    const key = `answer|${state.seed}|${c.id}|${x.airlineId}`;
    if (unit(key) >= x.chance) return [];
    const from = startOfDay(c.startAt) + (lo + Math.floor(unit(`${key}|day`) * (hi - lo + 1))) * DAY;
    // A matched sale ends with the sale.
    const until = c.kind === 'sale' ? c.endAt : from + (x.how === 'match' ? ANSWERS.launchWeeks : ANSWERS.adWeeks) * WEEK;
    return from < until ? [{ airlineId: x.airlineId, how: x.how, ...(x.off ? { off: x.off } : {}), shares: x.shares, from, until }] : [];
  });
}

/** Tells the player about answers that began (one message for all of a kind), and ends matched sales after yours is stopped. */
export function answersDaily(state: GameState, world: EngineWorld, airline: Airline, c: Campaign): void {
  if (!c.answers?.length) return;
  if (c.stopped && c.kind === 'sale') for (const a of c.answers) a.until = Math.min(a.until, c.endAt + ANSWERS.afterStop * DAY);
  for (const how of ['match', 'ads'] as const) {
    const fresh = c.answers.filter((a) => a.how === how && !a.told && a.from <= state.time);
    if (!fresh.length) continue;
    for (const a of fresh) a.told = true;
    // Stopped before they could react.
    const real = fresh.filter((a) => a.until > a.from);
    if (!real.length) continue;
    const names = real.map((a) => world.realAirlines?.byId.get(a.airlineId)?.name ?? a.airlineId);
    postMessage(state, {
      airlineId: airline.id,
      kind: how === 'match' ? 'rivalsMatch' : 'rivalsAdvertise',
      level: 'info',
      params: { kind: c.kind, airport: world.airportById.get(c.stationId)?.iata ?? c.stationId, rivals: names.slice(0, 3).join(', '), more: Math.max(0, names.length - 3), off: Math.max(0, ...real.map((a) => a.off ?? 0)), until: Math.max(...real.map((a) => a.until)) },
    });
  }
}

/** Answers the player can see: begun, and not taken back before they started. */
export const seenAnswers = (c: Campaign, time: SimTime): RivalAnswer[] => (c.answers ?? []).filter((a) => a.from <= time && a.until > a.from);
export const answering = (c: Campaign, time: SimTime): RivalAnswer[] => (c.answers ?? []).filter((a) => a.from <= time && time < a.until);
