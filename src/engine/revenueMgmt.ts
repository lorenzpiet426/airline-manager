// The head of revenue's fare buckets (2026-12-13). Real revenue-management departments spend most of their time on two
// levers besides the fare level: how many seats each booking class may sell per flight ("inventory control": fewer cheap
// seats on full routes, more on empty ones) and the price ladder of the classes. Each week the head looks at a few routes
// and tries different seat limits for the cheap buckets in the booking system's own sales model (trialSales); once a
// quarter the bucket prices airline-wide, tried on the busiest routes. Proposals as a choice, like fare levels.
import { looks } from './teams';
import { FLIGHT_FARE_RANGE, FLIGHT_TILT_MAX, FLIGHT_TILT_MIN_GAP, FLIGHT_TILT_STEPS, FLIGHT_TILT_WEEKS, LIMIT_STEPS, PAX_COST_USD, PRICE_STEPS, RM_MIN_GAIN, type FareBucket } from '../data/fares';
import { bucketsOf, limitOf, trialSales } from './bookings';
import { gauss, noiseOf, proposeChoice, protectedRoute, routeOutlook, type ChoiceIdea } from './managers';
import { pairsOfRoute } from './schedule';
import { outOfSeason } from './seasons';
import type { Airline, CabinClass, GameState, Manager, Route } from './state';
import { MINUTES_PER_DAY, toDate } from './time';
import type { EngineWorld } from './world';

const WEEK = 7 * MINUTES_PER_DAY;
const code = (world: EngineWorld, id: string) => world.airportById.get(id)?.iata ?? id;
const routeName = (world: EngineWorld, r: Route) => `${code(world, r.originId)}–${code(world, r.destinationId)}`;
const pct = (x: number | null) => (x === null ? null : Math.round(x * 100));

/** Classes of a route worth managing: those its aircraft have with at least 8 seats. */
function classesOf(state: GameState, route: Route): CabinClass[] {
  const seats: Partial<Record<CabinClass, number>> = {};
  for (const p of pairsOfRoute(state, route.id)) {
    for (const s of state.aircraft[p.aircraftId]?.cabin ?? []) seats[s.cls] = Math.max(seats[s.cls] ?? 0, s.seats);
  }
  return (['Y', 'W', 'J'] as CabinClass[]).filter((c) => (seats[c] ?? 0) >= 8);
}

/** Weekly result of a trial: revenue less the per-passenger costs. */
const value = (route: Route, t: { revenueUsd: number; pax: number }) => t.revenueUsd - t.pax * (route.distanceKm > 4000 ? PAX_COST_USD.long : PAX_COST_USD.short);

/** A class's seat limits as the route sells them now (every bucket's effective share). */
function currentLimits(airline: Airline, route: Route, cls: CabinClass): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const b of bucketsOf(airline, cls)) out[b.id] = limitOf(route, cls, b);
  return out;
}

/** Seat limits of the cheap buckets on a few routes a week (2 + skill / 2). */
export function limitReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const mg = airline.mgmt!;
  const routes = Object.values(state.routes)
    .filter((r) => r.airlineId === airline.id && !r.charter && !r.freight && !outOfSeason(r, state.time) && state.time - r.openedAt > 4 * WEEK && !protectedRoute(state, airline, r, 'fares'))
    .sort((a, b) => (mg.reviewed[`bk|${a.id}`] ?? 0) - (mg.reviewed[`bk|${b.id}`] ?? 0))
    .slice(0, looks(m, 2 + Math.floor(m.skill / 2)));
  for (const route of routes) {
    mg.reviewed[`bk|${route.id}`] = state.time;
    // One proposal per route: the cabin where the head sees the most to gain.
    let best: ChoiceIdea[] = [];
    for (const cls of classesOf(state, route)) {
      const now = currentLimits(airline, route, cls);
      const base = trialSales(state, world, route, cls, { limits: now });
      if (base.revenueUsd < 2000) continue;
      const sigma = noiseOf(m, (m.specialty === 'premium' && cls !== 'Y') || (m.specialty === 'longHaul' && route.distanceKm > 4000) || (m.specialty === 'shortHaul' && route.distanceKm <= 4000));
      const cheap = bucketsOf(airline, cls).filter((b) => b.factor < 1);
      const ideas: ChoiceIdea[] = [];
      const tried = new Set<string>();
      const tryLimits = (limits: Record<string, number | null>, bucket: FareBucket, i: number) => {
        const sig = JSON.stringify(limits);
        if (tried.has(sig) || sig === JSON.stringify(now)) return;
        tried.add(sig);
        const t = trialSales(state, world, route, cls, { limits });
        const gain = value(route, t) - value(route, base);
        const est = gain + gauss(`bk|${route.id}|${cls}|${state.time}|${i}`) * sigma * 0.04 * base.revenueUsd;
        if (est < RM_MIN_GAIN * base.revenueUsd) return;
        const spread = 1.3 * sigma * 0.04 * base.revenueUsd * Math.SQRT2;
        ideas.push({
          kind: 'bucketLimits',
          target: `bk|${route.id}`,
          params: { route: routeName(world, route), cls, bucket: bucket.name, from: pct(now[bucket.id] ?? null) ?? 100, to: pct(limits[bucket.id] ?? null) ?? 100, lfFrom: Math.min(100, Math.round((base.pax / Math.max(1, base.seats)) * 100)), lfTo: Math.min(100, Math.round((t.pax / Math.max(1, t.seats)) * 100)) },
          command: { type: 'SetBucketLimits', airlineId: airline.id, payload: { routeId: route.id, cls, limits } },
          forecastUsd: Math.round(est),
          actualUsd: Math.round(gain),
          memo: { low: Math.round(est - spread), high: Math.round(est + spread), cashNowUsd: 0, startAt: state.time, facts: { revenueUsd: Math.round(t.revenueUsd - base.revenueUsd), paxWeek: Math.round(t.pax - base.pax) } },
        });
      };
      cheap.forEach((b, j) => {
        const l = now[b.id] ?? null;
        for (const [k, step] of LIMIT_STEPS.entries()) {
          const next = l === null ? (step === 0 ? 0 : step <= 1 ? 0.3 * step : null) : Math.min(1, Math.round(l * step * 100) / 100);
          if (next === l) continue;
          tryLimits({ ...now, [b.id]: next }, b, j * 10 + k);
        }
      });
      const top = (xs: ChoiceIdea[]) => Math.max(-Infinity, ...xs.map((x) => x.forecastUsd ?? 0));
      if (ideas.length && top(ideas) > top(best)) best = ideas;
    }
    proposeChoice(state, world, airline, 'revenue', m, best, true);
  }
}

/** Bucket prices airline-wide, once a quarter (January, April, July, October), tried on the busiest routes. */
export function bucketPriceReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  if (toDate(state.time).getUTCMonth() % 3 !== 0) return;
  const hist = state.finance[airline.id]?.history.slice(-4) ?? [];
  if (hist.length < 4) return;
  const revenue = new Map<string, number>();
  for (const w of hist) for (const [id, r] of Object.entries(w.routes)) revenue.set(id, (revenue.get(id) ?? 0) + r.revenue);
  const all = Object.values(state.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight && !outOfSeason(r, state.time));
  const total = all.reduce((n, r) => n + (revenue.get(r.id) ?? 0), 0);
  const sample = [...all].sort((a, b) => (revenue.get(b.id) ?? 0) - (revenue.get(a.id) ?? 0)).slice(0, 4 + 2 * m.skill);
  const sampled = sample.reduce((n, r) => n + (revenue.get(r.id) ?? 0), 0);
  if (!sample.length || sampled <= 0) return;
  // The sample stands for the whole network (at most 3× its revenue: classes not flown everywhere).
  const scale = Math.min(3, total / sampled);
  for (const cls of ['Y', 'J'] as CabinClass[]) {
    const routes = sample.filter((r) => classesOf(state, r).includes(cls));
    if (!routes.length) continue;
    const buckets = [...bucketsOf(airline, cls)];
    const base = routes.map((r) => trialSales(state, world, r, cls));
    const baseRev = base.reduce((n, t) => n + t.revenueUsd, 0) * scale;
    if (baseRev < 5000) continue;
    const sigma = noiseOf(m, m.specialty === 'premium' && cls !== 'Y');
    const ideas: ChoiceIdea[] = [];
    const order = [...buckets].sort((a, b) => a.factor - b.factor);
    order.forEach((b, j) => {
      const lower = order[j - 1]?.factor ?? 0.2;
      const upper = order[j + 1]?.factor ?? 4;
      for (const [k, step] of PRICE_STEPS.entries()) {
        const f = Math.round((b.factor + step) * 100) / 100;
        if (f <= lower || f >= upper || f < 0.2) continue;
        const next = buckets.map((x) => (x.id === b.id ? { ...x, factor: f } : x));
        const trials = routes.map((r) => trialSales(state, world, r, cls, { buckets: next }));
        const gain = routes.reduce((n, r, i) => n + value(r, trials[i]!) - value(r, base[i]!), 0) * scale;
        const est = gain + gauss(`bp|${cls}|${state.time}|${j}|${k}`) * sigma * 0.03 * baseRev;
        if (est < RM_MIN_GAIN * baseRev) continue;
        const spread = 1.3 * sigma * 0.03 * baseRev * Math.SQRT2;
        ideas.push({
          kind: 'bucketPrice',
          target: `bp|${cls}`,
          params: { cls, bucket: b.name, from: Math.round(b.factor * 100), to: Math.round(f * 100), routes: routes.length },
          command: { type: 'SetFareBuckets', airlineId: airline.id, payload: { cls, buckets: next } },
          forecastUsd: Math.round(est),
          actualUsd: Math.round(gain),
          memo: { low: Math.round(est - spread), high: Math.round(est + spread), cashNowUsd: 0, startAt: state.time, facts: { revenueUsd: Math.round(trials.reduce((n, t) => n + t.revenueUsd, 0) * scale - baseRev), paxWeek: Math.round(trials.reduce((n, t, i) => n + t.pax - base[i]!.pax, 0) * scale) } },
        });
      }
    });
    proposeChoice(state, world, airline, 'revenue', m, ideas, true);
  }
}

// ─── Fares per flight from who flies it (2026-12-22) ─────────────────────────────

/** Each flight's share of business travellers among its local passengers (by "pairId:dir"), and the route's. */
function businessShares(week: { timetable: { key?: string }[]; byFlight: { mix?: { pax: { business: number; leisure: number } } }[] }) {
  const out = new Map<string, number>();
  let b = 0;
  let l = 0;
  week.timetable.forEach((f, i) => {
    const m = week.byFlight[i]?.mix;
    if (!f.key || !m) return;
    const local = m.pax.business + m.pax.leisure;
    if (local < 1) return;
    out.set(f.key, m.pax.business / local);
    b += m.pax.business;
    l += m.pax.leisure;
  });
  return { flights: out, route: b + l > 0 ? b / (b + l) : 0 };
}

/**
 * Business travellers pay more and mind the price less; holidaymakers fill seats when the price is right. Where a
 * route's flights carry clearly different shares of business travellers (early-morning and evening flights vs.
 * midday or weekend ones), the head of revenue tries dearer fares on the business-heavy flights and cheaper ones on
 * the holiday-heavy ones, in three strengths, on the route's real market model; proposes those that earn more.
 * A route at a time, every 12 weeks at most; only with detailed scheduling (Simple re-planning resets flight fares).
 */
export function flightFareReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  if (state.options.scheduling !== 'detailed') return;
  const mg = airline.mgmt!;
  const routes = Object.values(state.routes)
    .filter(
      (r) =>
        r.airlineId === airline.id && !r.charter && !r.freight && !outOfSeason(r, state.time) && state.time - r.openedAt > 4 * WEEK &&
        !protectedRoute(state, airline, r, 'fares') && state.time - (mg.reviewed[`ff|${r.id}`] ?? 0) >= FLIGHT_TILT_WEEKS * WEEK &&
        pairsOfRoute(state, r.id).length >= 2,
    )
    .sort((a, b) => (mg.reviewed[`ff|${a.id}`] ?? 0) - (mg.reviewed[`ff|${b.id}`] ?? 0))
    .slice(0, looks(m, 1 + Math.floor(m.skill / 2)));
  for (const route of routes) {
    mg.reviewed[`ff|${route.id}`] = state.time;
    const pairs = pairsOfRoute(state, route.id);
    const saved = pairs.map((p) => p.fares);
    const restore = () => pairs.forEach((p, i) => (saved[i] ? (p.fares = saved[i]) : delete p.fares));
    // Who flies each flight at one fare for all (the tilt starts from there).
    pairs.forEach((p) => delete p.fares);
    const flat = routeOutlook(state, world, route);
    restore();
    const now = routeOutlook(state, world, route);
    if (!flat || !now) continue;
    const shares = businessShares(flat.week);
    if (shares.flights.size < 2) continue;
    const spreadOf = [...shares.flights.values()];
    if (Math.max(...spreadOf) - Math.min(...spreadOf) < 2 * FLIGHT_TILT_MIN_GAP) continue;
    const [lo, hi] = [Math.max(FLIGHT_FARE_RANGE[0], 1 - FLIGHT_TILT_MAX), Math.min(FLIGHT_FARE_RANGE[1], 1 + FLIGHT_TILT_MAX)];
    const sigma = noiseOf(m, (m.specialty === 'longHaul' && route.distanceKm > 4000) || (m.specialty === 'shortHaul' && route.distanceKm <= 4000));
    const ideas: ChoiceIdea[] = [];
    FLIGHT_TILT_STEPS.forEach((k, i) => {
      const fares: Record<string, [number, number]> = {};
      let up = 0;
      let down = 0;
      for (const p of pairs) {
        const f = [0, 1].map((dir) => {
          const sh = shares.flights.get(`${p.id}:${dir}`);
          if (sh === undefined) return 1;
          const d = sh - shares.route;
          if (Math.abs(d) < FLIGHT_TILT_MIN_GAP) return 1;
          const v = Math.round(Math.min(hi, Math.max(lo, 1 + k * d)) * 100) / 100;
          if (v > 1) up++;
          else if (v < 1) down++;
          return v;
        }) as [number, number];
        fares[p.id] = f;
      }
      if (!up && !down) return;
      pairs.forEach((p) => {
        const f = fares[p.id]!;
        if (f[0] === 1 && f[1] === 1) delete p.fares;
        else p.fares = f;
      });
      const out = routeOutlook(state, world, route);
      restore();
      if (!out) return;
      const gain = out.result - now.result;
      const est = gain + gauss(`ff|${route.id}|${state.time}|${i}`) * sigma * 0.03 * now.revenue;
      if (est < RM_MIN_GAIN * now.revenue) return;
      const spread = 1.3 * sigma * 0.03 * now.revenue;
      const tilts = Object.values(fares).flat();
      ideas.push({
        kind: 'flightFares',
        target: `fares|${route.id}`,
        params: { route: routeName(world, route), up, down, max: Math.round((Math.max(...tilts) - 1) * 100), min: Math.round((1 - Math.min(...tilts)) * 100), business: Math.round(shares.route * 100) },
        command: { type: 'SetFares', airlineId: airline.id, payload: { routeId: route.id, fareFactor: route.fareFactor, ...(route.classFares ? { classFares: route.classFares } : {}), flightFares: fares } },
        forecastUsd: Math.round(est),
        actualUsd: Math.round(gain),
        memo: { low: Math.round(est - spread), high: Math.round(est + spread), cashNowUsd: 0, startAt: state.time, facts: { revenueUsd: Math.round(out.revenue - now.revenue) } },
      });
    });
    if (ideas.length) proposeChoice(state, world, airline, 'revenue', m, ideas, true);
  }
}
