// The head of revenue's look at marketing campaigns (2026-12-30), once a month: tell people about new routes, a sale where
// flights leave half empty, a destination together with its tourist board, being known around the hub, and each autumn a
// sponsoring contract. Only what should bring in more than it costs.
import type { CampaignSpec } from '../data/marketing';
import { CAMPAIGN } from '../data/marketing';
import { regulatedRange } from '../data/eras';
import { RESORTS } from '../data/resorts';
import { campaignProblem, campaignQuote, campaignRoutes, earliestStart } from './marketing';
import { gauss, noiseOf, proposeChoice, type ChoiceIdea } from './managers';
import { outOfSeason } from './seasons';
import type { Airline, GameState, Manager, Route } from './state';
import { stationsOf } from './bases';
import { looks } from './teams';
import { MINUTES_PER_DAY, toDate } from './time';
import type { EngineWorld } from './world';

const WEEK = 7 * MINUTES_PER_DAY;
/** At most this share of the cash on campaigns at once, and a gain of at least a tenth of the cost. */
const CASH_SHARE = 0.03;
const MIN_GAIN = 0.1;
/** A new brand campaign or sale only after this many weeks. */
const PAUSE = 26;

export function campaignReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const weeks = (state.finance[airline.id]?.history ?? []).slice(-4);
  const past = airline.adverts ?? [];
  // One thing at a time: what is running has to show what it does first.
  if (weeks.length < 4 || airline.crisis || past.some((c) => !c.stopped && c.kind !== 'sponsor' && state.time < c.endAt)) return;
  const load = (r: Route) => {
    let pax = 0;
    let seats = 0;
    for (const w of weeks) {
      pax += w.routes[r.id]?.pax ?? 0;
      seats += w.routes[r.id]?.seats ?? 0;
    }
    return seats > 0 ? pax / seats : null;
  };
  const start = earliestStart(state.time);
  const code = (id: string) => world.airportById.get(id)?.iata ?? id;
  const recently = (kind: CampaignSpec['kind'], routeId?: string, pause = PAUSE) => past.some((c) => c.kind === kind && start - c.endAt < pause * WEEK && (!routeId || c.routeIds?.includes(routeId)));
  const specs: CampaignSpec[] = [];
  for (const stationId of stationsOf(airline)) {
    const routes = campaignRoutes(state, airline, stationId).filter((r) => !outOfSeason(r, start) && (r.closesAt ?? Infinity) > start + 8 * WEEK);
    const base = { audience: 'all' as const, stationId, startAt: start };
    const fresh = routes.filter((r) => state.time - r.openedAt < 5 * WEEK && !recently('launch', r.id, 104)).slice(0, 3);
    if (fresh.length) for (const size of ['small', 'normal'] as const) specs.push({ ...base, kind: 'launch', size, weeks: 4, routeIds: fresh.map((r) => r.id) });
    const year = toDate(state.time);
    const empty = routes
      .filter((r) => state.time - r.openedAt > 10 * WEEK && (load(r) ?? 1) < 0.62 && !recently('sale', r.id) && !regulatedRange(world.airportById.get(r.originId)!.country, world.airportById.get(r.destinationId)!.country, year))
      .sort((a, b) => load(a)! - load(b)!)
      .slice(0, 8);
    if (empty.length) for (const off of [0.1, 0.2]) specs.push({ ...base, kind: 'sale', size: 'small', off, weeks: 2, routeIds: empty.map((r) => r.id) });
    const place = routes.filter((r) => (RESORTS[r.destinationId] ?? 0) >= 0.5 && (load(r) ?? 1) < 0.78 && !recently('place', r.id, 40)).sort((a, b) => (load(a) ?? 1) - (load(b) ?? 1))[0];
    if (place) specs.push({ ...base, kind: 'place', size: 'small', weeks: 5, routeIds: [place.id] });
    if ((state.reputation[airline.id]?.awareness ?? 1) < 0.7 && routes.length >= 2 && !recently('brand')) for (const size of ['small', 'normal'] as const) specs.push({ ...base, kind: 'brand', size, weeks: 6 });
  }
  const rate = (state.fx[airline.currency] ?? 1) / (state.fx.USD ?? 1);
  const cash = airline.cash.amount / rate;
  const judge = (spec: CampaignSpec, kind: string): ChoiceIdea | null => {
    if (campaignProblem(state, world, airline, spec)) return null;
    const q = campaignQuote(state, world, airline, spec);
    if (q.costUsd > cash * CASH_SHARE) return null;
    const what = `${spec.kind}|${spec.stationId}|${spec.routeIds?.join() ?? ''}|${spec.size}|${spec.off ?? ''}`;
    // Nobody knows beforehand how well an advert works: the better the head, the closer the guess.
    const est = q.usd * (1 + gauss(`campaign|${airline.id}|${what}|${state.time}`) * noiseOf(m) * 1.5) - q.costUsd;
    if (est < q.costUsd * MIN_GAIN) return null;
    const names = (spec.routeIds ?? []).slice(0, 4).map((id) => code(state.routes[id]!.destinationId));
    // A week's share of a year, as every other proposal counts.
    return {
      kind,
      target: `campaign|${spec.kind}|${spec.stationId}`,
      params: { what: spec.kind, airport: code(spec.stationId), routes: names.join(', ') + ((spec.routeIds?.length ?? 0) > 4 ? ' …' : ''), size: spec.size, weeks: spec.weeks, cost: q.costUsd, ...(spec.off ? { off: spec.off } : {}), ...(spec.theme ? { theme: spec.theme } : {}) },
      command: { type: 'BookCampaign', airlineId: airline.id, payload: spec },
      forecastUsd: Math.round(est / 52),
      actualUsd: Math.round((q.usd - q.costUsd) / 52),
      memo: { low: Math.round((est - q.usd * 0.5) / 52), high: Math.round((est + q.usd * 0.5) / 52), cashNowUsd: 0, startAt: spec.startAt, facts: { campaignUsd: q.costUsd, morePax: Math.round(q.pax), moreUsd: Math.round(est + q.costUsd) } },
    };
  };
  const ideas = specs.slice(0, 2 + 2 * looks(m, 2)).flatMap((s) => judge(s, 'campaign') ?? []);
  // The best of each kind and station; the CEO or the head picks one.
  const best = new Map<string, ChoiceIdea>();
  for (const i of ideas) if ((best.get(i.target)?.forecastUsd ?? -Infinity) < (i.forecastUsd ?? 0)) best.set(i.target, i);
  if (best.size) proposeChoice(state, world, airline, 'revenue', m, [...best.values()], true);

  if (toDate(state.time).getUTCMonth() === 9 && !past.some((c) => c.kind === 'sponsor' && !c.stopped && c.endAt > state.time + 60 * MINUTES_PER_DAY)) {
    const spec = (size: 'small' | 'normal', theme: CampaignSpec['theme']): CampaignSpec => ({ kind: 'sponsor', size, theme, audience: 'all', stationId: airline.hubId, weeks: 104, startAt: start + CAMPAIGN.leadWeeks * WEEK });
    const deals = [spec('small', 'run'), spec('small', 'music'), spec('normal', 'football')].flatMap((s) => judge(s, 'sponsoring') ?? []);
    if (deals.length) proposeChoice(state, world, airline, 'revenue', m, deals, true);
  }
}
