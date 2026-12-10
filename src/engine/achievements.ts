// Achievements and milestones (Phase 13.3). Tracked and shown, never rewarded (CLAUDE.md rule 9). They belong to the
// player's career, so they carry over to the next job after a dismissal. Checked every Monday for the whole group.
import { getAircraftType } from '../data/aircraft';
import { DEPARTMENTS } from '../data/managers';
import { postMessage } from './core';
import { creditView } from './debt';
import { priceLevelAt } from './era';
import { sumPeriods } from './finance';
import { distanceKm } from './geo';
import { periodKpis } from './kpis';
import { pnlCosts, type Airline, type GameState } from './state';
import { MINUTES_PER_DAY, weekdayOf } from './time';
import type { EngineWorld } from './world';

export type AchievementCategory = 'start' | 'size' | 'money' | 'ops' | 'people' | 'network' | 'corporate' | 'history';
export const CATEGORIES: readonly AchievementCategory[] = ['start', 'size', 'money', 'ops', 'people', 'network', 'corporate', 'history'];

interface Facts {
  state: GameState;
  world: EngineWorld;
  airlines: Airline[];
  parent: Airline;
  fleet: { typeId: string; owned: boolean }[];
  routes: { a: string; b: string; km: number }[];
  /** Last 12 months, all player airlines together (euros of today for money). */
  year: { months: number; revenue: number; result: number; pax: number; flights: number; loadFactor: number | null; onTime: number | null };
  bestWeek: number;
  transfersLastWeek: number;
  staff: number;
}

export interface Achievement {
  id: string;
  category: AchievementCategory;
  /** Progress towards the target (the achievement is reached at value ≥ target). */
  value: (f: Facts) => number;
  target: number;
  /** How the progress is shown: a count, euros (millions), a share in per cent, or done/not done. */
  unit?: 'count' | 'eurM' | 'pct' | 'flag';
}

const flag = (b: boolean) => (b ? 1 : 0);
const count = (id: string, category: AchievementCategory, target: number, value: (f: Facts) => number): Achievement => ({ id, category, target, value, unit: 'count' });
const yes = (id: string, category: AchievementCategory, test: (f: Facts) => boolean): Achievement => ({ id, category, target: 1, value: (f) => flag(test(f)), unit: 'flag' });
const eurM = (id: string, category: AchievementCategory, millions: number, value: (f: Facts) => number): Achievement => ({ id, category, target: millions, value: (f) => value(f) / 1e6, unit: 'eurM' });
const pct = (id: string, category: AchievementCategory, target: number, value: (f: Facts) => number): Achievement => ({ id, category, target, value, unit: 'pct' });
/** A share over a full year of flying (12 months and enough flights), else 0. */
const fullYear = (f: Facts, v: number | null) => (f.year.months >= 12 && f.year.flights >= 1000 && v !== null ? 100 * v : 0);

export const ACHIEVEMENTS: readonly Achievement[] = [
  // First steps
  yes('firstAircraft', 'start', (f) => f.fleet.length > 0),
  yes('firstRoute', 'start', (f) => f.routes.length > 0),
  yes('firstProfitWeek', 'start', (f) => f.bestWeek > 0),
  yes('firstProfitYear', 'start', (f) => f.year.months >= 12 && f.year.result > 0),
  yes('firstLongHaul', 'start', (f) => f.routes.some((r) => r.km > 4000)),
  yes('ownAircraft', 'start', (f) => f.fleet.some((a) => a.owned)),
  // Size
  count('fleet10', 'size', 10, (f) => f.fleet.length),
  count('fleet50', 'size', 50, (f) => f.fleet.length),
  count('fleet100', 'size', 100, (f) => f.fleet.length),
  count('fleet250', 'size', 250, (f) => f.fleet.length),
  count('routes25', 'size', 25, (f) => f.routes.length),
  count('routes100', 'size', 100, (f) => f.routes.length),
  count('pax1m', 'size', 1_000_000, (f) => f.year.pax),
  count('pax10m', 'size', 10_000_000, (f) => f.year.pax),
  count('pax50m', 'size', 50_000_000, (f) => f.year.pax),
  count('continents', 'size', 6, (f) => new Set(f.routes.flatMap((r) => [r.a, r.b]).map((id) => f.world.countries[f.world.airportById.get(id)?.country ?? '']?.continent).filter(Boolean)).size),
  // Money (euros of today, so old games count the same)
  eurM('revenue1bn', 'money', 1000, (f) => f.year.revenue),
  eurM('revenue10bn', 'money', 10_000, (f) => f.year.revenue),
  eurM('profit100m', 'money', 100, (f) => (f.year.months >= 12 ? f.year.result : 0)),
  eurM('profit1bn', 'money', 1000, (f) => (f.year.months >= 12 ? f.year.result : 0)),
  eurM('cash1bn', 'money', 1000, (f) => f.airlines.reduce((s, a) => s + toEur(f.state, a.cash.amount, a.currency), 0)),
  yes('ipo', 'money', (f) => !!f.parent.equity?.listed && f.parent.equity.listedAt !== undefined),
  yes('dividend', 'money', (f) => (f.parent.equity?.dividends.length ?? 0) > 0),
  yes('ratingA', 'money', (f) => ['AAA', 'AA', 'A'].includes(creditView(f.state, f.parent).rating)),
  // Operations
  pct('onTime85', 'ops', 85, (f) => fullYear(f, f.year.onTime)),
  pct('loadFactor85', 'ops', 85, (f) => fullYear(f, f.year.loadFactor)),
  count('satisfaction80', 'ops', 80, (f) => (f.year.months >= 6 ? Math.max(...f.airlines.map((a) => f.state.reputation[a.id]?.score ?? 0)) : 0)),
  count('transfers10k', 'ops', 10_000, (f) => f.transfersLastWeek),
  // People
  count('staff1000', 'people', 1000, (f) => f.staff),
  count('staff10000', 'people', 10_000, (f) => f.staff),
  count('fullTeam', 'people', DEPARTMENTS.length, (f) => DEPARTMENTS.filter((d) => f.parent.mgmt?.heads[d]).length),
  // Network and partners
  yes('base', 'network', (f) => f.airlines.some((a) => (a.bases?.length ?? 0) > 0)),
  yes('lounge', 'network', (f) => f.airlines.some((a) => (a.lounges?.length ?? 0) > 0)),
  yes('alliance', 'network', (f) => f.parent.allianceMembership?.status === 'member'),
  yes('ownAlliance', 'network', (f) => !!f.parent.ownAlliance),
  count('codeshares5', 'network', 5, (f) => f.parent.codeshares?.length ?? 0),
  // Corporate
  yes('subsidiary', 'corporate', (f) => f.airlines.some((a) => !!a.parentId)),
  yes('control', 'corporate', (f) => Object.values(f.parent.holdings ?? {}).some((h) => h.share >= 0.5)),
  yes('award', 'corporate', (f) => (f.state.awards ?? []).some((a) => a.player)),
  yes('worldBest', 'corporate', (f) => (f.state.awards ?? []).some((a) => a.player && a.kind === 'world')),
  yes('goldMedal', 'corporate', (f) => (f.state.career?.medals ?? []).some((m) => m.medal === 3)),
  count('tenYears', 'corporate', 10, (f) => Math.floor((f.state.time - f.parent.foundedAt) / (365.25 * MINUTES_PER_DAY))),
  // Aviation history
  yes('jumbo', 'history', (f) => f.fleet.some((a) => a.typeId.startsWith('B74'))),
  yes('superjumbo', 'history', (f) => f.fleet.some((a) => a.typeId === 'A388')),
  yes('concorde', 'history', (f) => f.fleet.some((a) => a.typeId === 'CONC')),
  yes('propliner', 'history', (f) => f.fleet.some((a) => getAircraftType(a.typeId).propulsion === 'piston')),
];

const toEur = (state: GameState, amount: number, currency: string) => (amount * (state.fx.EUR ?? 1)) / (state.fx[currency] ?? 1) / priceLevelAt(state.time);

/** The facts about the player's group the achievements look at. */
export function achievementFacts(state: GameState, world: EngineWorld): Facts | null {
  const airlines = Object.values(state.airlines).filter((a) => a.controller === 'human');
  const parent = airlines.find((a) => !a.parentId);
  if (!parent) return null;
  const ids = new Set(airlines.map((a) => a.id));
  const fleet = Object.values(state.aircraft)
    .filter((a) => ids.has(a.airlineId) && a.status === 'active')
    .map((a) => ({ typeId: a.typeId, owned: !!a.owned }));
  const routes = Object.values(state.routes)
    .filter((r) => ids.has(r.airlineId) && !r.charter)
    .map((r) => {
      const a = world.airportById.get(r.originId);
      const b = world.airportById.get(r.destinationId);
      return { a: r.originId, b: r.destinationId, km: a && b ? distanceKm(a, b) : 0 };
    });
  let revenue = 0;
  let result = 0;
  let pax = 0;
  let flights = 0;
  let onTimeSum = 0;
  let onTimeN = 0;
  let ask = 0;
  let rpk = 0;
  let months = 0;
  let bestWeek = -Infinity;
  let transfersLastWeek = 0;
  let staff = 0;
  for (const a of airlines) {
    const fin = state.finance[a.id];
    const last = (fin?.months ?? []).slice(-12);
    months = Math.max(months, last.filter((m) => m.lines.revenue > 0).length);
    if (last.length) {
      const k = periodKpis(sumPeriods(last[0]!.start, last), state.routes, 365, 1);
      revenue += toEur(state, k.revenue, a.currency);
      result += toEur(state, k.revenue - k.costs, a.currency);
      pax += k.pax;
      flights += k.flights;
      ask += k.ask;
      rpk += k.rpk;
      if (k.onTime !== null) {
        onTimeSum += k.onTime * k.flights;
        onTimeN += k.flights;
      }
    }
    for (const w of fin?.history ?? []) bestWeek = Math.max(bestWeek, w.lines.revenue - pnlCosts(w.lines));
    const lastWeek = fin?.history.at(-1);
    if (lastWeek) transfersLastWeek += Object.values(lastWeek.routes).reduce((s, r) => s + (r.transfer ?? 0), 0);
    for (const st of Object.values(a.crew?.stations ?? {})) {
      staff += st.cabin;
      for (const p of Object.values(st.pilots)) staff += p.captains + p.firstOfficers;
    }
  }
  return {
    state,
    world,
    airlines,
    parent,
    fleet,
    routes,
    year: { months, revenue, result, pax, flights, loadFactor: ask > 0 ? rpk / ask : null, onTime: onTimeN ? onTimeSum / onTimeN : null },
    bestWeek,
    transfersLastWeek,
    staff,
  };
}

export interface AchievementView {
  achievement: Achievement;
  value: number;
  /** When it was reached (in this career), or undefined. */
  at?: number;
  airline?: string;
}

export function achievementsView(state: GameState, world: EngineWorld): AchievementView[] {
  const f = achievementFacts(state, world);
  const done = state.career?.achievements ?? {};
  return ACHIEVEMENTS.map((achievement) => ({
    achievement,
    value: f ? achievement.value(f) : 0,
    ...(done[achievement.id] ? { at: done[achievement.id]!.at, airline: done[achievement.id]!.airline } : {}),
  }));
}

/** Checks the achievements (called daily; looks on Mondays and on the game's first day). */
export function achievementsDailyStep(state: GameState, world: EngineWorld, force = false): void {
  // Mondays, and the first day a game is checked at all (a takeover reaches size achievements at once).
  if (!force && weekdayOf(state.time) !== 0 && state.career?.achievements) return;
  if (state.dismissed) return;
  const f = achievementFacts(state, world);
  if (!f) return;
  const career = (state.career ??= { jobs: [], wealthEur: 0 });
  const done = (career.achievements ??= {});
  const fresh: string[] = [];
  for (const a of ACHIEVEMENTS) {
    if (done[a.id] || a.value(f) < a.target) continue;
    done[a.id] = { at: state.time, airline: f.parent.name };
    fresh.push(a.id);
  }
  if (!fresh.length) return;
  if (fresh.length > 3) postMessage(state, { airlineId: f.parent.id, kind: 'achievements', level: 'info', params: { count: fresh.length } });
  else for (const id of fresh) postMessage(state, { airlineId: f.parent.id, kind: 'achievement', level: 'info', params: { id } });
}
