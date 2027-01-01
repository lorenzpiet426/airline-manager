// Moving on to the next job (2027-01-01): the world goes on exactly where it was (date, events, fuel price, rivals,
// airports, the stock market), only the player sits in another office. The airline left behind flies on without them: a
// founded one as an ordinary rival with its routes and fleet, a real one under the computer again with its real network.
import { setupOf } from './businessModel';
import { aiRouteKey } from './economics';
import { REAL_AIRLINES_FROM } from './era';
import { createGame } from './game';
import { ladder, jobToday, parentOf, type JobError } from './jobs';
import type { BusinessModel, FleetLine } from './realAirlines';
import { playerWealth } from './shares';
import type { Airline, GameState } from './state';
import { MINUTES_PER_DAY, startOfDay } from './time';
import type { EngineWorld } from './world';

const MODEL: Readonly<Record<string, BusinessModel>> = { network: 'legacy', regional: 'regional', leisure: 'charter', lowcost: 'lowcost', ulcc: 'lowcost' };

/** The career with today's job finished: what the player takes along. */
export function careerAfter(state: GameState): NonNullable<GameState['career']> {
  const career = structuredClone(state.career ?? { jobs: [], wealthEur: 0 });
  delete career.offers;
  if (state.dismissed) return career;
  const airline = parentOf(state);
  if (!airline) return career;
  career.jobs.push(jobToday(state, airline, 'left'));
  career.wealthEur = Math.round(playerWealth(airline.equity) / ((state.fx[airline.currency] ?? 1) / (state.fx.EUR ?? 1)));
  return career;
}

/** May the player start at this airline now? With a signed offer, or without a job at one that would take them. */
export function nextJobProblem(state: GameState, world: EngineWorld, realId: string, offered: readonly string[]): JobError | null {
  const row = ladder(state, world).find((r) => r.id === realId);
  if (!row) return 'jobUnknown';
  return (state.dismissed ? offered.includes(realId) : row.offer?.status === 'offer') ? null : 'jobNotNow';
}

/** The same world the morning after, with nobody in the player's chair yet. */
export function nextWorld(prev: GameState, world: EngineWorld): GameState {
  const startYear = prev.options.startYear ?? REAL_AIRLINES_FROM;
  const next = createGame({ ...prev.options, seed: prev.seed, startYear, startTime: startOfDay(prev.time) + MINUTES_PER_DAY, career: careerAfter(prev) }, world);
  const same = structuredClone({ rng: prev.rng, fx: prev.fx, fxDate: prev.fxDate, world: prev.world, ai: prev.ai, stocks: prev.stocks, awards: prev.awards, airportWorks: prev.airportWorks, airportRoom: prev.airportRoom });
  for (const [k, v] of Object.entries(same)) if (v !== undefined) (next as unknown as Record<string, unknown>)[k] = v;
  next.options = structuredClone(prev.options);
  delete next.options.sandbox;
  // Aircraft on the market stay on it; auctions the old airline was bidding in don't concern the new one.
  next.market = structuredClone({ offers: prev.market.offers, sales: prev.market.sales, ...(prev.market.availability !== undefined ? { availability: prev.market.availability } : {}) });
  next.nextId = prev.nextId + 1;
  // Pinned rivals and screens stay; the old airline's routes and aircraft are somebody else's now.
  if (prev.pins) next.pins = prev.pins.filter((p) => p.startsWith('airline:') || p.startsWith('screen:'));
  for (const airline of Object.values(prev.airlines)) if (airline.controller === 'human') leaveBehind(next, prev, world, airline);
  return next;
}

/** The airline the player leaves, in the hands of its next CEO. */
function leaveBehind(next: GameState, prev: GameState, world: EngineWorld, airline: Airline): void {
  if (airline.realId) {
    // Real airlines (and the subsidiaries that had joined them) fly their real network again.
    for (const id of [airline.realId, ...(airline.absorbed ?? [])]) {
      if (next.ai.airlines[id]?.status === 'player') next.ai.airlines[id] = { status: 'active', health: 0, since: next.time };
      if (next.ai.fleets) delete next.ai.fleets[id];
    }
    return;
  }
  if (airline.bankruptAt) return;
  const routes = Object.values(prev.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight && r.frequency > 0);
  if (!routes.length) return;
  const model = MODEL[setupOf(airline).model ?? 'network'] ?? 'legacy';
  const startups = (next.ai.startups ??= {});
  const id = `*F${prev.nextId}${airline.id}`;
  const fleet = new Map<string, FleetLine>();
  for (const a of Object.values(prev.aircraft)) {
    if (a.airlineId !== airline.id || a.status !== 'active') continue;
    const line = fleet.get(a.typeId) ?? fleet.set(a.typeId, { type: a.typeId, inService: 0, orders: 0, seats: a.seats }).get(a.typeId)!;
    line.inService++;
  }
  startups[id] = {
    id, name: airline.name, iata: airline.iata, icao: airline.icao, country: world.airportById.get(airline.hubId)?.country ?? '', model, base: airline.hubId, founded: airline.foundedAt,
    former: { since: next.time, bases: (airline.bases ?? []).map((b) => b.airportId), colors: [airline.colors.primary, airline.colors.secondary], fleet: [...fleet.values()] },
  };
  next.ai.airlines[id] = { status: 'active', health: 0, since: next.time };
  for (const r of routes) {
    const [a, b] = [r.originId, r.destinationId].sort() as [string, string];
    next.ai.routes[aiRouteKey(id, a, b)] = { weeklyAB: r.frequency, weeklyBA: r.frequency, fare: Math.min(1.3, Math.max(0.5, r.fareFactor)), added: true, badReviews: 0, since: next.time };
    next.ai.added[`${a}|${b}`] = [...new Set([...(next.ai.added[`${a}|${b}`] ?? []), id])];
  }
}
