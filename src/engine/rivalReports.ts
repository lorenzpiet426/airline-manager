// Listed rivals' figures in the quarterly report (2026-12-24): the companies whose airlines fly on the player's routes,
// then the biggest of its region. Their yearly revenue and margin come from the game (size, economy, how their network
// does; investments.ts), split over the quarters the way real airlines' results are (data/outlook.ts).
import { LISTED_AIRLINES, type ListedAirline } from '../data/listedAirlines';
import { QUARTERS, RIVALS_SHOWN } from '../data/outlook';
import { competitorsOn, market } from './economics';
import { groupIds } from './group';
import { unit } from './hash';
import { controls, isListed, marginNow, membersNow, ownGroup, revenueNow } from './investments';
import type { Airline, GameState, RivalFigures } from './state';
import { simTime } from './time';
import type { EngineWorld } from './world';
import { conditionsOf } from './worldEvents';

const continentOf = (world: EngineWorld, id: string | undefined) => world.countries[world.airportById.get(id ?? '')?.country ?? '']?.continent;

/** The listed companies a report compares with, and how many of the player's routes they fly. */
function rivalsOf(state: GameState, world: EngineWorld, airline: Airline): { x: ListedAirline; shared: number }[] {
  const listed = LISTED_AIRLINES.filter((x) => !ownGroup(airline, x) && !controls(airline, x.id) && isListed(state, world, x));
  const company = new Map(listed.flatMap((x) => membersNow(state, world, x).map((m) => [m.id, x.id] as const)));
  const shared = new Map<string, number>();
  const ids = new Set(groupIds(state, airline.id));
  const pairs = new Set<string>();
  for (const r of Object.values(state.routes)) {
    const [a, b] = [world.airportById.get(r.originId), world.airportById.get(r.destinationId)];
    if (!ids.has(r.airlineId) || r.charter || r.freight || !a || !b || pairs.has(`${a.id}|${b.id}`)) continue;
    pairs.add(`${a.id}|${b.id}`);
    const flying = new Set((competitorsOn(world, a, b, market(world, a, b), state.ai) ?? []).map((c) => company.get(c.airlineId)));
    for (const id of flying) if (id) shared.set(id, (shared.get(id) ?? 0) + 1);
  }
  const home = continentOf(world, airline.hubId);
  const near = (x: ListedAirline) => continentOf(world, membersNow(state, world, x)[0]?.hubs[0]) === home;
  return listed
    .map((x) => ({ x, shared: shared.get(x.id) ?? 0, near: near(x), size: revenueNow(state, world, x) }))
    .sort((a, b) => b.shared - a.shared || Number(b.near) - Number(a.near) || b.size - a.size)
    .slice(0, RIVALS_SHOWN)
    .map(({ x, shared }) => ({ x, shared }));
}

/** The rivals' figures for a quarter (or, quarter 0, the whole year), in the airline's book currency. */
export function rivalFigures(state: GameState, world: EngineWorld, airline: Airline, p: { year: number; quarter: number }, before?: readonly RivalFigures[]): RivalFigures[] {
  const rate = (state.fx[airline.currency] ?? 1) / (state.fx.EUR ?? 1);
  const at = (year: number) => simTime(year, p.quarter ? p.quarter * 3 - 1 : 7, 1);
  return rivalsOf(state, world, airline).map(({ x, shared }) => {
    const hub = world.airportById.get(membersNow(state, world, x)[0]?.hubs[0] ?? '');
    const season = QUARTERS[continentOf(world, hub?.id) === 'EU' || hub?.country === 'TR' ? 'europe' : 'other'];
    const luck = (k: string) => unit(`${state.seed}|rival|${x.id}|${p.year}|${p.quarter}|${k}`) * 2 - 1;
    // A weak economy costs revenue too (the margin has it already).
    const economy = hub ? conditionsOf(state, world).demand(hub, hub, 'business') : 1;
    const share = p.quarter ? season.share[p.quarter - 1]! : 1;
    const eur = revenueNow(state, world, x, at(p.year)) * share * economy * (1 + 0.02 * luck('r'));
    const old = before?.find((b) => b.id === x.id)?.eur ?? revenueNow(state, world, x, at(p.year - 1)) * share;
    return {
      id: x.id,
      name: x.name,
      revenue: Math.round(eur * rate),
      eur: Math.round(eur),
      margin: Math.round((marginNow(state, world, x) + (p.quarter ? season.margin[p.quarter - 1]! : 0) + 0.012 * luck('m')) * 1000) / 1000,
      growth: old > 0 ? Math.round((eur / old - 1) * 1000) / 1000 : 0,
      shared,
    };
  });
}
