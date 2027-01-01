// Week in review (2026-12-13): a short, newspaper-style report of a finished week, worked out from what the save already
// keeps (two years of weekly accounts with every route's figures, the managers' track record, messages, fuel prices), so
// it needs no new save data and works for old games too. It answers "what changed, why, and what should I look at?":
// - the result against the week before, split into causes (travellers, fares, fuel price, flying costs, disruption,
//   company costs, one-offs);
// - routes worth a look (losing money, full, half empty, late);
// - decisions decided or turning out that week (managers' and yours);
// - what rivals did on the airline's routes, and world events that touch it.
import { groupIds } from './group';
import { otherRevenue, pnlCosts, type Decision, type GameMessage, type GameState, type PnlLines, type PnlWeek, type RouteStats, type TravellerMix } from './state';
import { mixShares, periodMix } from './travellerMix';
import { MINUTES_PER_DAY, type SimTime } from './time';

const WEEK = 7 * MINUTES_PER_DAY;

export type CauseKind = 'passengers' | 'fares' | 'freight' | 'holidays' | 'cards' | 'rentals' | 'fuelPrice' | 'flying' | 'disruption' | 'company' | 'oneOff';

export interface ReviewCause {
  kind: CauseKind;
  /** Effect on the result against the week before (book currency; positive = better). */
  amount: number;
  params: Record<string, number>;
}

/** A new route needs this long to reach its full number of passengers (`rampUp`). */
export const RAMP_WEEKS = 8;
export type RouteSignal = 'losing' | 'full' | 'empty' | 'late' | 'businessLost';

export interface ReviewRoute {
  routeId: string;
  signal: RouteSignal;
  /** How much it matters (book currency a week), for sorting. */
  weight: number;
  params: Record<string, number>;
}

export interface WeekReview {
  airlineId: string;
  /** Monday 00:00 UTC of the week reviewed. */
  start: SimTime;
  /** Index of the week in the airline's history (for browsing). */
  index: number;
  weeks: number;
  revenue: number;
  result: number;
  /** The week before (null for an airline's first week). */
  previous: { revenue: number; result: number } | null;
  pax: number;
  loadFactor: number | null;
  onTime: number | null;
  causes: ReviewCause[];
  /** Business travellers, holidaymakers and connecting passengers that week and the week before (2026-12-22). */
  mix?: TravellerMix;
  prevMix?: TravellerMix;
  routes: ReviewRoute[];
  /** Routes that are still filling up (2026-12-28): half-empty flights are normal there, so they aren't in `routes` for it. */
  young: number;
  /** Decisions taken that week, and earlier ones whose real effect became known that week. */
  decided: Decision[];
  revealed: Decision[];
  /** Rivals' moves on the airline's routes and world events that touch it (newest last). */
  rivals: GameMessage[];
  world: GameMessage[];
}

const RIVAL_KINDS = new Set<GameMessage['kind']>(['aiFare', 'aiFrequency', 'aiEnter', 'aiExit', 'rivalSale', 'rivalsMatch', 'rivalsAdvertise']);
const WORLD_KINDS = new Set<GameMessage['kind']>(['eventAffects', 'eventCancellations', 'strikeAnnounced', 'strikeCancellations', 'crewCancellations']);

/** Book-currency lines summed over the group's airlines (a parent and its subsidiaries are reviewed one by one). */
const sum = (rs: Record<string, RouteStats>, f: (r: RouteStats) => number | undefined) => Object.values(rs).reduce((n, r) => n + (f(r) ?? 0), 0);

/** Jet fuel price (USD a gallon) in force during a week. */
function fuelAt(state: GameState, t: SimTime): number | null {
  const h = state.world?.fuelHistory;
  if (!h?.length) return null;
  let price: number | null = null;
  for (const [at, p] of h) {
    if (at > t + WEEK / 2) break;
    price = p;
  }
  return price;
}

const FLYING: (keyof PnlLines)[] = ['maintenance', 'airport', 'handling', 'navigation', 'distribution', 'service', 'climate'];
const COMPANY: (keyof PnlLines)[] = ['crew', 'lease', 'overhead', 'depreciation', 'loyalty', 'marketing', 'interest', 'hedging'];
const ONE_OFF: (keyof PnlLines)[] = ['disposals', 'investments', 'manufacturer'];
const line = (l: PnlLines, k: keyof PnlLines) => (l[k] as number | undefined) ?? 0;

/** The result against the week before, split into causes (largest first). Their sum is the change of the result. */
export const weekCauses = (state: GameState, w: PnlWeek, p: PnlWeek): ReviewCause[] => causesBetween(w, p, fuelAt(state, w.start), fuelAt(state, p.start));

/** The same between any two periods, with the fuel price (USD a gallon) of each. */
export function causesBetween(w: PnlWeek, p: PnlWeek, priceW: number | null, priceP: number | null): ReviewCause[] {
  const a = w.lines;
  const b = p.lines;
  const paxW = sum(w.routes, (r) => r.pax);
  const paxP = sum(p.routes, (r) => r.pax);
  const freightW = sum(w.routes, (r) => r.cargoRevenue);
  const freightP = sum(p.routes, (r) => r.cargoRevenue);
  const ticketsW = a.revenue - freightW - otherRevenue(a);
  const ticketsP = b.revenue - freightP - otherRevenue(b);
  // The own holiday company: what its customers paid less its costs (2026-12-31).
  const holidays = (l: PnlLines) => line(l, 'holidays') - line(l, 'holidayCosts');
  const yieldP = paxP > 0 ? ticketsP / paxP : 0;
  const yieldW = paxW > 0 ? ticketsW / paxW : yieldP;
  // Revenue: more or fewer travellers at last week's average fare, then the average fare itself.
  const passengers = paxP > 0 ? (paxW - paxP) * yieldP : ticketsW - ticketsP;
  const fares = ticketsW - ticketsP - passengers;
  // Fuel: what this week's litres would have cost at last week's price, against what they cost.
  const fuelPrice = priceW && priceP ? -a.fuel * (1 - priceP / priceW) : 0;
  const flying = -(a.fuel - b.fuel - -fuelPrice) - FLYING.reduce((n, k) => n + line(a, k) - line(b, k), 0);
  const disruption = -(line(a, 'disruption') - line(b, 'disruption'));
  const company = -COMPANY.reduce((n, k) => n + line(a, k) - line(b, k), 0);
  const oneOff = -ONE_OFF.reduce((n, k) => n + line(a, k) - line(b, k), 0);
  const causes: ReviewCause[] = [
    { kind: 'passengers', amount: passengers, params: { pax: Math.round(paxW), change: Math.round(paxW - paxP) } },
    { kind: 'fares', amount: fares, params: { fare: Math.round(yieldW), before: Math.round(yieldP) } },
    { kind: 'freight', amount: freightW - freightP, params: {} },
    { kind: 'holidays', amount: holidays(a) - holidays(b), params: {} },
    { kind: 'cards', amount: line(a, 'cards') - line(b, 'cards'), params: {} },
    { kind: 'rentals', amount: line(a, 'rentals') - line(b, 'rentals'), params: {} },
    { kind: 'fuelPrice', amount: fuelPrice, params: priceW && priceP ? { price: Math.round(priceW * 100) / 100, change: Math.round((priceW / priceP - 1) * 1000) / 10 } : {} },
    { kind: 'flying', amount: flying, params: { flights: Math.round(sum(w.routes, (r) => r.flights)), change: Math.round(sum(w.routes, (r) => r.flights) - sum(p.routes, (r) => r.flights)) } },
    { kind: 'disruption', amount: disruption, params: { cost: Math.round(line(a, 'disruption')) } },
    { kind: 'company', amount: company, params: {} },
    { kind: 'oneOff', amount: oneOff, params: {} },
  ];
  // Rounding and lines the buckets don't name (e.g. tax-free odds and ends) go to company costs.
  const total = a.revenue - pnlCosts(a) - (b.revenue - pnlCosts(b));
  const rest = total - causes.reduce((n, c) => n + c.amount, 0);
  causes.find((c) => c.kind === 'company')!.amount += rest;
  return causes.filter((c) => Math.abs(c.amount) >= 1).sort((x, y) => Math.abs(y.amount) - Math.abs(x.amount));
}

export const isYoung = (openedAt: SimTime, weekStart: SimTime): boolean => weekStart - openedAt < RAMP_WEEKS * WEEK;

/** Routes worth a look in a week: losing money before crews and leases, nearly full, half empty, often late. */
export function weekRoutes(state: GameState, airlineId: string, w: PnlWeek, prev?: PnlWeek | null): ReviewRoute[] {
  const out: ReviewRoute[] = [];
  for (const [routeId, r] of Object.entries(w.routes)) {
    const route = state.routes[routeId];
    if (!route || route.airlineId !== airlineId || route.charter || r.flights <= 0) continue;
    const result = r.revenue - r.directCosts;
    const lf = r.seats > 0 ? r.pax / r.seats : 0;
    // Still filling up: losses and empty seats say nothing yet.
    const young = isYoung(route.openedAt, w.start);
    if (young && (result < 0 || lf < 0.55)) continue;
    if (result < 0) out.push({ routeId, signal: 'losing', weight: -result, params: { result: Math.round(result), lf: Math.round(lf * 100) } });
    else if (lf >= 0.92) out.push({ routeId, signal: 'full', weight: r.revenue * 0.06, params: { lf: Math.round(lf * 100), result: Math.round(result) } });
    else if (lf > 0 && lf < 0.55) out.push({ routeId, signal: 'empty', weight: r.revenue * 0.12, params: { lf: Math.round(lf * 100), result: Math.round(result) } });
    // Business travellers stayed away (2026-12-22): their share fell by 8 points or more and a fifth of them are gone
    // (after a fare rise, a worse departure time, a rival's new flights).
    const before = prev?.routes[routeId]?.mix;
    if (before && r.mix && before.pax.business >= 30) {
      const sb = mixShares(before)!.business;
      const sn = mixShares(r.mix)?.business ?? 0;
      const lost = before.pax.business - r.mix.pax.business;
      if (sb - sn >= 0.08 && lost >= 0.2 * before.pax.business)
        out.push({ routeId, signal: 'businessLost', weight: (before.revenue.business / before.pax.business) * lost, params: { from: Math.round(sb * 100), to: Math.round(sn * 100), lost: Math.round(lost) } });
    }
    if (r.opsFlights && r.opsFlights >= 6 && (r.onTime ?? 0) / r.opsFlights < 0.6)
      out.push({ routeId, signal: 'late', weight: r.revenue * 0.04, params: { onTime: Math.round(((r.onTime ?? 0) / r.opsFlights) * 100), flights: r.opsFlights } });
  }
  return out.sort((x, y) => y.weight - x.weight);
}

/** The same news day after day (e.g. an airspace closure's daily cancellations): only the newest of each. */
function newestOnce(list: GameMessage[]): GameMessage[] {
  const seen = new Set<string>();
  const out: GameMessage[] = [];
  for (let i = list.length - 1; i >= 0; i--) {
    const m = list[i]!;
    const key = `${m.kind}|${m.airlineId}|${JSON.stringify(m.params)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.unshift(m);
  }
  return out;
}

/** The review of one finished week (default: the last one), or null before the airline's first full week. */
export function weekReview(state: GameState, airlineId: string, index?: number): WeekReview | null {
  const history = state.finance[airlineId]?.history ?? [];
  if (!history.length) return null;
  const i = index === undefined ? history.length - 1 : Math.max(0, Math.min(history.length - 1, index));
  const w = history[i]!;
  // A week without any flight is nothing to compare with: the first week with passengers is a first week.
  const p = i > 0 && Object.values(history[i - 1]!.routes).some((r) => r.seats > 0) ? history[i - 1]! : null;
  const end = w.start + WEEK;
  const group = new Set(groupIds(state, airlineId));
  const own = new Set([airlineId]);
  const inWeek = (t: SimTime) => t >= w.start && t < end;
  const decisions = state.airlines[airlineId]?.mgmt?.decisions ?? [];
  const messages = state.messages.filter((m) => inWeek(m.at));
  const seats = sum(w.routes, (r) => r.seats);
  const ops = sum(w.routes, (r) => r.opsFlights);
  return {
    airlineId,
    start: w.start,
    index: i,
    weeks: history.length,
    revenue: w.lines.revenue,
    result: w.lines.revenue - pnlCosts(w.lines),
    previous: p ? { revenue: p.lines.revenue, result: p.lines.revenue - pnlCosts(p.lines) } : null,
    pax: sum(w.routes, (r) => r.pax),
    loadFactor: seats > 0 ? sum(w.routes, (r) => r.pax) / seats : null,
    onTime: ops > 0 ? sum(w.routes, (r) => r.onTime) / ops : null,
    causes: p ? weekCauses(state, w, p) : [],
    mix: periodMix(w),
    prevMix: p ? periodMix(p) : undefined,
    routes: weekRoutes(state, airlineId, w, p).slice(0, 5),
    young: Object.keys(w.routes).filter((id) => state.routes[id] && !state.routes[id]!.charter && isYoung(state.routes[id]!.openedAt, w.start)).length,
    decided: decisions.filter((d) => inWeek(d.decidedAt)).slice(-6),
    revealed: decisions.filter((d) => inWeek(d.revealAt) && d.actualUsd !== null && d.forecastUsd !== null).slice(-6),
    rivals: messages.filter((m) => RIVAL_KINDS.has(m.kind) && m.airlineId !== null && own.has(m.airlineId)).slice(-6),
    world: newestOnce(messages.filter((m) => (WORLD_KINDS.has(m.kind) && m.airlineId !== null && group.has(m.airlineId)) || (m.kind === 'worldEvent' && m.airlineId === null))).slice(-5),
  };
}

/** Has the airline flown in a finished week? Before that the weekly result is only start-up costs (2026-12-25). */
export function hasFlown(state: GameState, airlineId: string): boolean {
  const f = state.finance[airlineId];
  const flew = (w: { routes: Record<string, { seats: number }> }) => Object.values(w.routes).some((r) => r.seats > 0);
  return !!f && f.history.some(flew);
}

/** Weeks of accounts since the first week with passengers (0 before it). */
export function weeksFlown(state: GameState, airlineId: string): number {
  const h = state.finance[airlineId]?.history ?? [];
  const first = h.findIndex((w) => Object.values(w.routes).some((r) => r.seats > 0));
  return first < 0 ? 0 : h.length - first;
}
