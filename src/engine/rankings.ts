// Rankings of all airlines in the game and yearly industry awards (Phase 13.2). The player's figures come from their
// accounts (last 12 months); AI airlines' are modelled: type, region, real service ratings and how they do in the game.
import { fleetNow, youthPoints } from './rivalFleets';
import { rivalPunctual } from './rivalLimits';
import {
  AWARD_MIN_FLEET,
  AWARD_MIN_MONTHS,
  AWARD_YEARS,
  AWARDS_DAY,
  BASE_MARGIN,
  COUNTRY_ON_TIME,
  leaderBonus,
  LOWCOST_LEADERS,
  REGIONAL_LEADERS,
  MODEL_ON_TIME,
  REGION_ON_TIME,
  regionOf,
  REGIONS,
  SERVICE_LEADERS,
  SPREAD,
  QUALITY_MIN_FLEET,
  WEALTH_SATISFACTION,
  type AwardKind,
  type Region,
} from '../data/rankings';
import { MODEL_REPUTATION } from './cabins';
import { postMessage } from './core';
import { listedNow, membersNow } from './investments';
import type { BusinessModel } from './realAirlines';
import { pnlCosts, type Airline, type GameState } from './state';
import { toDate, yearOf } from './time';
import type { EngineWorld } from './world';

export interface RankRow {
  id: string;
  name: string;
  player: boolean;
  country: string | null;
  region: Region;
  model: BusinessModel;
  colors: { primary: string; secondary: string };
  fleet: number;
  routes: number;
  /** Operating margin, last 12 months (share of revenue); null = not flying long enough. */
  margin: number | null;
  /** Share of flights within 15 minutes, last 12 months. */
  onTime: number | null;
  /** Passenger satisfaction 0–100 (the player's brand score). */
  satisfaction: number | null;
  /** Months the airline has flown (player airlines; AI airlines count as established). */
  months: number;
}

export interface Award {
  year: number;
  kind: AwardKind;
  region?: Region;
  id: string;
  name: string;
  player: boolean;
}

function hash01(text: string): number {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
}
/** Stable noise in −1 … +1 per airline and year. */
const noise = (id: string, year: number, what: string) => 2 * hash01(`${what}|${id}|${year}`) - 1;
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

const modelOf = (a: Airline): BusinessModel => {
  const m = a.business?.model;
  return m === 'lowcost' || m === 'ultralowcost' ? 'lowcost' : m === 'regional' ? 'regional' : m === 'leisure' ? 'charter' : 'legacy';
};

function playerRow(state: GameState, world: EngineWorld, a: Airline): RankRow {
  const months = (state.finance[a.id]?.months ?? []).slice(-12);
  const revenue = months.reduce((s, m) => s + m.lines.revenue, 0);
  let flights = 0;
  let onTime = 0;
  for (const m of months) for (const r of Object.values(m.routes)) {
    flights += r.opsFlights ?? 0;
    onTime += r.onTime ?? 0;
  }
  const ownRoutes = Object.values(state.routes).filter((r) => r.airlineId === a.id && !r.charter);
  const hub = world.airportById.get(a.hubId);
  return {
    id: a.id,
    name: a.name,
    player: true,
    country: hub?.country ?? null,
    region: regionOf(hub?.country, hub ? world.countries[hub.country]?.continent : undefined),
    model: modelOf(a),
    colors: a.colors,
    fleet: Object.values(state.aircraft).filter((x) => x.airlineId === a.id && x.status === 'active').length,
    routes: ownRoutes.length,
    margin: revenue > 0 && months.length >= 3 ? months.reduce((s, m) => s + m.lines.revenue - pnlCosts(m.lines), 0) / revenue : null,
    onTime: flights >= 50 ? onTime / flights : null,
    satisfaction: revenue > 0 ? state.reputation[a.id]?.score ?? null : null,
    months: months.filter((m) => m.lines.revenue > 0).length,
  };
}

/** All airlines flying in the game now, with their figures. */
export function rankingRows(state: GameState, world: EngineWorld): RankRow[] {
  const real = world.realAirlines;
  const year = yearOf(state.time);
  const rows: RankRow[] = [];
  for (const a of Object.values(state.airlines)) if (a.controller === 'human') rows.push(playerRow(state, world, a));
  if (!real) return rows;
  // Members of listed groups: their real margin (Phase 10.5).
  const listedMargin = new Map<string, number>();
  for (const x of listedNow(state, world)) for (const m of membersNow(state, world, x)) listedMargin.set(m.id, x.margin);
  const added = new Map<string, number>();
  const closed = new Map<string, number>();
  for (const [key, r] of Object.entries(state.ai.routes)) {
    const id = key.slice(0, key.indexOf('|'));
    if (r.closed) closed.set(id, (closed.get(id) ?? 0) + 1);
    else if (r.added) added.set(id, (added.get(id) ?? 0) + 1);
  }
  for (const a of real.byId.values()) {
    const status = state.ai.airlines[a.id];
    if (status && status.status !== 'active') continue;
    const fleet = fleetNow(state.ai, a);
    if (!fleet) continue;
    const country = a.country ?? (a.hubs[0] ? world.airportById.get(a.hubs[0])?.country ?? null : null);
    const region = regionOf(country, country ? world.countries[country]?.continent : undefined);
    const health = clamp(status?.health ?? 0, -0.25, 0.25);
    const gdp = country ? world.countries[country]?.gdpPerCapitaUsd ?? null : null;
    const wealth = gdp ? WEALTH_SATISFACTION * clamp(Math.log10(gdp / 15000), -1, 0.6) : -WEALTH_SATISFACTION;
    const leaderList = a.model === 'lowcost' ? LOWCOST_LEADERS : a.model === 'regional' ? REGIONAL_LEADERS : SERVICE_LEADERS;
    const leader = leaderList.indexOf(a.id);
    const onTimeBase = (country && COUNTRY_ON_TIME[country]) || REGION_ON_TIME[region];
    rows.push({
      id: a.id,
      name: a.name,
      player: false,
      country,
      region,
      model: a.model,
      colors: { primary: a.colors.primary, secondary: a.colors.secondary },
      fleet,
      routes: Math.max(0, real.routesOf(a.id).length + (added.get(a.id) ?? 0) - (closed.get(a.id) ?? 0)),
      margin: clamp((listedMargin.get(a.id) ?? BASE_MARGIN[a.model]) + health + SPREAD.margin * noise(a.id, year, 'm'), -0.3, 0.3),
      onTime: clamp(onTimeBase + MODEL_ON_TIME[a.model] + SPREAD.onTime * noise(a.id, year, 'p') + 0.1 * Math.min(0, health) + rivalPunctual(state, a.id), 0.45, 0.95),
      satisfaction: clamp(MODEL_REPUTATION[a.model] + (leader >= 0 ? leaderBonus(leader) : 0) + wealth + SPREAD.satisfaction * noise(a.id, year, 's') + SPREAD.health * health + youthPoints(state.ai, a.id), 20, 95),
      months: 99,
    });
  }
  return rows;
}

export type RankMetric = 'fleet' | 'routes' | 'margin' | 'onTime' | 'satisfaction';

/** Rows sorted by a measure (airlines without a value last), optionally one region only. */
export function ranked(rows: readonly RankRow[], metric: RankMetric, region?: Region): RankRow[] {
  const v = (r: RankRow) => r[metric] ?? -Infinity;
  const quality = metric === 'margin' || metric === 'onTime' || metric === 'satisfaction';
  return rows.filter((r) => (!region || r.region === region) && (r.player || !quality || r.fleet >= QUALITY_MIN_FLEET)).sort((a, b) => v(b) - v(a) || b.fleet - a.fleet);
}

/** The player's place (1 = first) in a ranking, or null. */
export function placeOf(rows: readonly RankRow[], metric: RankMetric, id: string, region?: Region): number | null {
  const list = ranked(rows, metric, region);
  const i = list.findIndex((r) => r.id === id);
  return i >= 0 && list[i]![metric] !== null ? i + 1 : null;
}

// ─── Awards ───────────────────────────────────────────────────────────────────

function winner(rows: readonly RankRow[], kind: AwardKind, year: number, region?: Region): RankRow | undefined {
  const eligible = rows.filter(
    (r) =>
      r.fleet >= AWARD_MIN_FLEET[kind] &&
      r.months >= AWARD_MIN_MONTHS &&
      (!region || r.region === region) &&
      (kind !== 'lowcost' || r.model === 'lowcost') &&
      (kind !== 'regional' || r.model === 'regional'),
  );
  // The jury's judgement: the measure plus a little noise (juries and surveys aren't exact).
  const score = (r: RankRow) => {
    const j = noise(r.id, year, `j${kind}`);
    if (kind === 'punctual') return r.onTime === null ? -Infinity : r.onTime + 0.01 * j;
    if (kind === 'airlineOfYear') {
      if (r.satisfaction === null || r.margin === null || r.onTime === null) return -Infinity;
      return r.satisfaction / 100 + 2 * r.margin + r.onTime + 0.04 * j;
    }
    return r.satisfaction === null ? -Infinity : r.satisfaction + 1.5 * j;
  };
  let best: RankRow | undefined;
  let bestScore = -Infinity;
  for (const r of eligible) {
    const s = score(r);
    if (s > bestScore) {
      best = r;
      bestScore = s;
    }
  }
  return best;
}

/** The year's awards from the figures now. */
export function judgeAwards(state: GameState, world: EngineWorld): Award[] {
  const rows = rankingRows(state, world);
  const year = yearOf(state.time);
  const out: Award[] = [];
  const add = (kind: AwardKind, region?: Region) => {
    const w = winner(rows, kind, year, region);
    if (w) out.push({ year, kind, ...(region ? { region } : {}), id: w.id, name: w.name, player: w.player });
  };
  add('world');
  add('airlineOfYear');
  add('punctual');
  add('lowcost');
  add('regional');
  for (const r of REGIONS) add('region', r);
  return out;
}

/** Daily: the awards are presented on 20 June each year (world news; a message when the player wins). */
export function awardsDailyStep(state: GameState, world: EngineWorld): void {
  const d = toDate(state.time);
  if (d.getUTCMonth() + 1 !== AWARDS_DAY.month || d.getUTCDate() !== AWARDS_DAY.day) return;
  const awards = judgeAwards(state, world);
  const year = d.getUTCFullYear();
  state.awards = [...(state.awards ?? []).filter((a) => a.year > year - AWARD_YEARS && a.year !== year), ...awards];
  const best = awards.find((a) => a.kind === 'world');
  if (best) postMessage(state, { airlineId: null, kind: 'awardsPresented', level: 'info', params: { airline: best.name, year } });
  for (const a of awards.filter((x) => x.player)) {
    postMessage(state, { airlineId: a.id, kind: 'awardWon', level: 'info', params: { award: a.kind, ...(a.region ? { region: a.region } : {}), year } });
  }
}

export const lastAwardsYear = (state: GameState): number | null => (state.awards?.length ? Math.max(...state.awards.map((a) => a.year)) : null);
