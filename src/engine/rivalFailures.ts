// Other airlines in trouble (2026-12-26). Once a month (their review day, ai.ts) every real airline is looked at: how many
// travellers stay away on its routes, how dear fuel is, how solid it is itself. That adds up to its strain; the more
// strain, the likelier it runs out of money. What happens then depends on who it is: small airlines close, big ones go
// into court protection, give up aircraft and flights and fly on, and in a collapse of travel rich countries pay for
// theirs. Only in the simulated future: before October 2026 airlines close on their real days. Chances come from stable
// hashes, so the game's other random events stay the same. Numbers: data/rivalFailures.ts.
import { auctionFleet, cohortsOf } from './auctions';
import type { Cohort } from './rivalFleets';
import { FAILURES as F } from '../data/rivalFailures';
import { LISTED_AIRLINES } from '../data/listedAirlines';
import { postMessage } from './core';
import { unit } from './hash';
import { fleetSize, type RealAirline } from './realAirlines';
import { aiMovementsChanged } from './slots';
import type { AiAirlineState, GameState } from './state';
import { MINUTES_PER_DAY, type SimTime } from './time';
import type { EngineWorld } from './world';
import { conditionsOf, fuelRatio, REAL_DATA_END, type Conditions } from './worldEvents';

const DAY = MINUTES_PER_DAY;
/** Reviews are 28 days apart. */
const PER_YEAR = 365 / 28;
const LATIN_NORTH = new Set(['MX', 'CU', 'DO', 'GT', 'HN', 'SV', 'NI', 'CR', 'PA', 'HT', 'JM']);

const sizeOf = (a: RealAirline) => Math.max(fleetSize(a), a.registered.length);

// ─── How strained is an airline? ────────────────────────────────────────────────

/** Travellers on the airline's routes against normal times (1 = normal), from an even sample of its routes. */
function travellers(world: EngineWorld, c: Conditions, airline: RealAirline): number {
  const routes = world.realAirlines!.routesOf(airline.id);
  const step = Math.max(1, Math.floor(routes.length / 12));
  let n = 0;
  let sum = 0;
  for (let i = 0; i < routes.length; i += step) {
    const a = world.airportById.get(routes[i]!.a);
    const b = world.airportById.get(routes[i]!.b);
    if (!a || !b) continue;
    n++;
    sum += 0.35 * c.demand(a, b, 'business') + 0.65 * c.demand(a, b, 'leisure');
  }
  return n ? sum / n : 1;
}

/** How solid it is by itself: most are average, a few are always short of money (stable per game). */
const weakness = (state: GameState, id: string) => 0.3 + 2.1 * unit(`${state.seed}|weak|${id}`) ** 2;

/** Chance a year that it runs out of money, as things stand. */
export function troubleChance(state: GameState, airline: RealAirline): number {
  const s = state.ai.airlines[airline.id];
  const strain = Math.min(F.maxStrain, (s?.strain ?? 0) + Math.max(0, -(s?.health ?? 0)));
  const size = F.size.find(([to]) => sizeOf(airline) <= to)![1];
  return F.perYear * size * (F.model[airline.model] ?? 1) * (airline.parent ? F.hasParent : 1) * weakness(state, airline.id) * (1 + F.strainFactor * strain);
}

/** For the screens: how its finances look. */
export function finances(state: GameState, airline: RealAirline): 'solid' | 'strained' | 'danger' | null {
  const s = state.ai.airlines[airline.id];
  if (state.time < REAL_DATA_END || airline.startup || s?.court || (s?.status ?? 'active') !== 'active') return null;
  const p = (s?.safeUntil ?? 0) > state.time ? 0 : troubleChance(state, airline);
  return p >= F.danger ? 'danger' : p >= F.strained ? 'strained' : 'solid';
}

/** Startups fail more often in bad times too: chance multiplier at their base. */
export function startupStrain(state: GameState, world: EngineWorld, baseId: string): number {
  const base = world.airportById.get(baseId);
  if (!base || state.time < REAL_DATA_END) return 1;
  const c = conditionsOf(state, world);
  const missing = 1 - (0.35 * c.demand(base, base, 'business') + 0.65 * c.demand(base, base, 'leisure'));
  return 1 + F.strainFactor * Math.min(F.maxStrain, Math.max(0, missing) + fuelPressure(state, world));
}

const fuelPressure = (state: GameState, world: EngineWorld) => F.fuelWeight * Math.max(0, fuelRatio(state, world) - F.fuelFrom);

// ─── What happens to it ─────────────────────────────────────────────────────────

/** Governments help: travel has collapsed, or is still coming back from a collapse. */
const helped = (demand: number, strain: number) => demand < F.aidBelow || (strain > F.aidStrain && demand < F.aidUntil);

/** Share of airlines a country's government saves while it helps. */
function aidShare(world: EngineWorld, airline: RealAirline): number {
  const country = world.countries[airline.country ?? ''];
  if (!country) return 0;
  if (country.continent === 'SA' || LATIN_NORTH.has(airline.country!)) return F.aidLatinAmerica;
  return F.aid.find(([from]) => (country.gdpPerCapitaUsd ?? 0) >= from)![1] * (sizeOf(airline) < F.courtFrom ? F.aidSmall : 1);
}

const flags = new WeakMap<object, Map<string, string>>();
/** The biggest network airline of each country (its flag carrier, roughly). */
function isFlag(world: EngineWorld, airline: RealAirline): boolean {
  const real = world.realAirlines!;
  let map = flags.get(real);
  if (!map) {
    const best = new Map<string, [string, number]>();
    for (const a of real.byId.values()) {
      if (a.model !== 'legacy' || !a.country || a.parent) continue;
      const n = sizeOf(a);
      if (n > (best.get(a.country)?.[1] ?? 0)) best.set(a.country, [a.id, n]);
    }
    flags.set(real, (map = new Map([...best].map(([c, [id]]) => [c, id]))));
  }
  return map.get(airline.country ?? '') === airline.id;
}

/** Companies the player controls, and the group the player's airline belongs to, don't let theirs go under. */
function protectedAirline(state: GameState, world: EngineWorld, airline: RealAirline): boolean {
  for (const a of Object.values(state.airlines)) {
    if (a.controller !== 'human') continue;
    if (a.subsidiaryPartners?.includes(airline.id)) return true;
    const own = a.realId ? world.realAirlines!.byId.get(a.realId) : undefined;
    if (own?.parent && (airline.parent === own.parent || airline.name === own.parent)) return true;
  }
  return false;
}

/** How many of the player's routes it flies too. */
function meetsPlayer(state: GameState, world: EngineWorld, airline: RealAirline): number {
  return Object.values(state.routes).filter((r) => !r.charter && !r.freight && world.realAirlines!.on(r.originId, r.destinationId).some((c) => c.airline.id === airline.id)).length;
}

function tell(state: GameState, world: EngineWorld, airline: RealAirline, kind: 'aiBankrupt' | 'aiCourt' | 'aiCourtOut' | 'aiRescued', params: Record<string, string | number> = {}): void {
  const player = Object.values(state.airlines).find((a) => a.controller === 'human' && !a.parentId);
  const shared = meetsPlayer(state, world, airline);
  const partner = !!player?.partners?.includes(airline.id);
  const touches = !!player && (shared > 0 || partner);
  if (!touches && sizeOf(airline) < F.newsFrom) return;
  const p = { airline: airline.name, routes: world.realAirlines!.routesOf(airline.id).length, ...params };
  postMessage(state, { airlineId: touches ? player.id : null, kind, level: touches && kind !== 'aiCourtOut' ? 'caution' : 'info', params: { ...p, ...(shared > 0 && { shared }), ...(partner && { partner: 1 }) } });
}

/** Stakes the player's airlines hold in the company it is most of (closed: worthless; court: mostly the creditors' now). */
function hitShareholders(state: GameState, world: EngineWorld, airline: RealAirline, keep: number): void {
  const x = LISTED_AIRLINES.find((l) => l.members.some((m) => m.id === airline.id));
  if (!x) return;
  const sizes = x.members.map((m) => world.realAirlines!.byId.get(m.id)).filter((r): r is RealAirline => !!r).map((r) => [r.id, Math.max(1, sizeOf(r))] as const);
  const mine = sizes.find(([id]) => id === airline.id)?.[1] ?? 0;
  if (mine < 0.5 * sizes.reduce((n, [, s]) => n + s, 0)) return;
  for (const a of Object.values(state.airlines)) {
    const h = a.holdings?.[x.id];
    if (!h || h.share <= 0 || h.share > 0.5) continue;
    h.share *= keep;
    postMessage(state, { airlineId: a.id, kind: 'stakeDiluted', level: 'caution', params: { company: x.name, percent: Math.round((1 - keep) * 100) } });
  }
}

/** It gives up its oldest aircraft and wants fewer. */
function shrinkFleet(state: GameState, airline: RealAirline): void {
  const { id } = airline;
  const f = state.ai.fleets?.[id];
  if (!f) return;
  let give = Math.round(f.fleet.reduce((n, [, , k]) => n + k, 0) * F.courtFleetCut);
  const gave: Cohort[] = [];
  const fleet = [...f.fleet].sort((a, b) => a[1] - b[1]).map(([type, built, n]): [string, number, number] => {
    const gone = Math.min(n, give);
    give -= gone;
    if (gone) gave.push([type, built, gone]);
    return [type, built, n - gone];
  });
  state.ai.fleets![id] = { ...f, fleet: fleet.filter(([, , n]) => n > 0), target: Math.round(f.target * (1 - F.courtFleetCut)) };
  // What it owned of them comes to auction (2026-12-30).
  auctionFleet(state, airline, gave, 'court');
}

function close(state: GameState, world: EngineWorld, airline: RealAirline, s: AiAirlineState): void {
  s.status = 'bankrupt';
  s.since = state.time;
  delete s.court;
  delete s.cut;
  aiMovementsChanged(state);
  tell(state, world, airline, 'aiBankrupt');
  auctionFleet(state, airline, cohortsOf(state, airline), 'failed');
  hitShareholders(state, world, airline, 0);
}

/** A closed airline's flights are taken over bit by bit by the others on its routes (economics.ts `competitorsOn`). */
export function refill(s: AiAirlineState): void {
  if (s.status === 'bankrupt') s.refilled = Math.min(F.refillShare, (s.refilled ?? 0) + F.refillMonthly);
}

/** The monthly look at one airline (true: it stopped flying). */
export function failureReview(state: GameState, world: EngineWorld, airline: RealAirline, s: AiAirlineState): boolean {
  if (state.time < REAL_DATA_END || airline.startup) return false;
  const day = Math.floor(state.time / DAY);
  const roll = (what: string) => unit(`${state.seed}|${what}|${airline.id}|${day}`);
  // In court: until the judge approves the plan, or there is nothing left to save.
  if (s.court) {
    if (state.time < s.court.until) return false;
    if (roll('exit') < F.courtFails && !isFlag(world, airline)) {
      close(state, world, airline, s);
      return true;
    }
    delete s.court;
    s.safeUntil = state.time + F.safeDays * DAY;
    tell(state, world, airline, 'aiCourtOut');
  }
  if (s.cut && !s.court) {
    s.cut = Math.round((s.cut - F.regrow) * 100) / 100;
    if (s.cut <= 0) delete s.cut;
  }
  const c = conditionsOf(state, world);
  const demand = travellers(world, c, airline);
  const strain = F.memory * (s.strain ?? 0) + (1 - F.memory) * (Math.max(0, 1 - demand) + fuelPressure(state, world));
  if (strain > 0.002) s.strain = Math.round(strain * 1000) / 1000;
  else delete s.strain;
  const help = helped(demand, strain);
  if ((s.safeUntil ?? 0) > state.time || protectedAirline(state, world, airline)) return false;
  if (roll('trouble') >= (troubleChance(state, airline) * (help ? F.relief : 1)) / PER_YEAR) return false;

  // The money has run out. Does the state pay?
  if (roll('aid') < Math.max(help ? aidShare(world, airline) : 0, isFlag(world, airline) ? F.flagSaved : 0)) {
    s.safeUntil = state.time + F.safeDays * DAY;
    s.aided = state.time;
    tell(state, world, airline, 'aiRescued', { country: airline.country ?? '' });
    return false;
  }
  const size = sizeOf(airline);
  if (size >= F.courtFrom && roll('court') < (size >= F.bigFrom ? F.bigCourtShare : F.courtShare)) {
    const months = F.courtMonths[0] + roll('months') * (F.courtMonths[1] - F.courtMonths[0]);
    s.court = { since: state.time, until: state.time + Math.round(months * 30.4) * DAY };
    s.cut = F.courtCut;
    shrinkFleet(state, airline);
    tell(state, world, airline, 'aiCourt', { percent: Math.round(F.courtCut * 100) });
    hitShareholders(state, world, airline, F.oldShares);
    return false;
  }
  close(state, world, airline, s);
  return true;
}

export interface TroubledAirline {
  airline: RealAirline;
  what: 'closed' | 'court' | 'rescued';
  at: SimTime;
  until?: SimTime;
  shared: number;
}

/** The last twelve months' failures, court cases and rescues: those on the player's routes first, then the biggest. */
export function inTrouble(state: GameState, world: EngineWorld): TroubledAirline[] {
  const from = Math.max(REAL_DATA_END, state.time - 365 * DAY);
  const out: TroubledAirline[] = [];
  for (const [id, s] of Object.entries(state.ai.airlines)) {
    const airline = world.realAirlines?.byId.get(id);
    if (!airline || airline.startup) continue;
    const add = (what: TroubledAirline['what'], at: SimTime, until?: SimTime) => out.push({ airline, what, at, until, shared: meetsPlayer(state, world, airline) });
    if (s.status === 'bankrupt' && (s.since ?? 0) >= from) add('closed', s.since!);
    else if (s.court) add('court', s.court.since, s.court.until);
    else if ((s.aided ?? 0) >= from) add('rescued', s.aided!);
  }
  return out.sort((a, b) => b.shared - a.shared || sizeOf(b.airline) - sizeOf(a.airline));
}
