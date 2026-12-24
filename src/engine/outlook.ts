// The year's forecast (2026-12-24): with the annual report finance suggests a range for the running year's result, the
// CEO decides how bold to be, and every quarter it is confirmed, raised or cut. The market and the board react to it and
// to the year's real result; whoever keeps their word is believed next time.
import { MARKET, OUTLOOK, OUTLOOK_POINTS, TRUST, type Stance } from '../data/outlook';
import { boardEvent, inCrisis } from './board';
import { CRISIS_FACTOR } from '../data/board';
import { runningCosts } from './budget';
import { postMessage } from './core';
import type { PnlPeriod } from './finance';
import { groupMonths } from './group';
import { unit } from './hash';
import { headsOf } from './managers';
import { fundamentalValue } from './shares';
import { pnlCosts, type Airline, type Board, type GameState, type Outlook, type QuarterReport } from './state';
import { MINUTES_PER_DAY, toDate } from './time';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Revenue by month around the mean, for airlines without a year of accounts (Europe's usual season). */
const SEASON = [0.78, 0.78, 0.92, 1, 1.06, 1.16, 1.24, 1.22, 1.12, 1.02, 0.84, 0.86];
/** How much of the costs moves with the season (the rest is there all year). */
const COSTS_WITH_SEASON = 0.6;
/** A taken-over airline has a past of its own, only not in these accounts: surer than a start-up. */
const NEW_CEO_CHANGE = 0.25;
const costSeason = (i: number) => 1 - COSTS_WITH_SEASON + COSTS_WITH_SEASON * SEASON[i]!;

const yearOfMonth = (m: PnlPeriod) => toDate(m.start).getUTCFullYear();
const monthOf = (m: PnlPeriod) => toDate(m.start).getUTCMonth();
const seatKm = (m: PnlPeriod) => Object.values(m.routes).reduce((n, r) => n + (r.ask ?? r.seats), 0);
const seats = (m: PnlPeriod) => Object.values(m.routes).reduce((n, r) => n + r.seats, 0);

export interface YearEstimate {
  revenue: number;
  result: number;
  /** Finished months of the year, and their result. */
  months: number;
  soFar: number;
  /** How much the airline changed in size against a year ago (0 = steady, 1 = doubled or no year of accounts yet). */
  change: number;
}

/**
 * The year's result as well as anyone can tell now: finished months as booked, the others like the same month last year
 * moved by how the last three months compare with theirs, or (young airlines) like the last months in their season.
 */
export function estimateYear(state: GameState, airline: Airline, year: number): YearEstimate | null {
  const all = groupMonths(state, airline);
  const last = all.at(-1);
  if (!last) return null;
  const full = all.filter((m) => seats(m) >= 0.5 * seats(last) && m.lines.revenue > 0);
  if (full.length < OUTLOOK.minMonths) return null;
  const at = (y: number, i: number) => full.find((m) => yearOfMonth(m) === y && monthOf(m) === i);
  const recent = full.slice(-3);
  const before = recent.map((m) => at(yearOfMonth(m) - 1, monthOf(m)));
  const total = (list: readonly PnlPeriod[], f: (m: PnlPeriod) => number) => list.reduce((n, m) => n + f(m), 0);
  const revenue = (m: PnlPeriod) => m.lines.revenue;
  const costs = (m: PnlPeriod) => runningCosts(m.lines);
  const paired = before.every((m): m is PnlPeriod => !!m);
  const trend = (f: (m: PnlPeriod) => number) => (paired ? clamp(total(recent, f) / Math.max(1, total(before as PnlPeriod[], f)), 0.6, 2) : 1);
  const [up, dear] = [trend(revenue), trend(costs)];
  const base = full.slice(-6);
  const level = [total(base, revenue) / total(base, (m) => SEASON[monthOf(m)]!), total(base, costs) / total(base, (m) => costSeason(monthOf(m)))] as const;
  const out: YearEstimate = { revenue: 0, result: 0, months: 0, soFar: 0, change: paired ? Math.min(1, Math.abs(trend(seatKm) - 1)) : airline.realId ? NEW_CEO_CHANGE : 1 };
  for (let i = 0; i < 12; i++) {
    const done = all.find((m) => yearOfMonth(m) === year && monthOf(m) === i);
    if (done) {
      const r = done.lines.revenue - pnlCosts(done.lines);
      out.months++;
      out.soFar += r;
      out.revenue += done.lines.revenue;
      out.result += r;
      continue;
    }
    const old = paired ? at(year - 1, i) : undefined;
    const [rev, cost] = old ? [revenue(old) * up, costs(old) * dear] : [level[0] * SEASON[i]!, level[1] * costSeason(i)];
    out.revenue += rev;
    out.result += rev - cost;
  }
  return out;
}

/** Two or three leading digits: nobody publishes a forecast to the euro. */
function round(x: number, revenue: number): number {
  const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, revenue * 0.004))));
  return Math.round(x / step) * step;
}

/** Finance's range: their estimate (weaker heads are further off) and how sure they are. */
function rangeOf(state: GameState, airline: Airline, year: number, e: YearEstimate): Pick<Outlook, 'low' | 'high' | 'revenue' | 'skill' | 'by'> {
  const head = headsOf(state, airline).finance;
  const skill = head?.skill ?? 1;
  const left = Math.sqrt((12 - e.months) / 12);
  const seed = `${state.seed}|outlook|${airline.id}|${year}|${e.months}`;
  const luck = (unit(`${seed}|a`) + unit(`${seed}|b`) + unit(`${seed}|c`) - 1.5) * 2;
  const mid = e.result + e.revenue * luck * OUTLOOK.noise * (6 - skill) * left;
  const half = e.revenue * Math.max(OUTLOOK.widthFloor, (OUTLOOK.width + OUTLOOK.widthPerStar * (5 - skill) + OUTLOOK.widthGrowth * e.change) * left);
  return { low: round(mid - half, e.revenue), high: round(mid + half, e.revenue), revenue: Math.round(e.revenue), skill, ...(head ? { by: head.name } : {}) };
}

const mid = (r: { low: number; high: number }) => (r.low + r.high) / 2;
export const outlookOf = (airline: Airline | undefined, year: number): Outlook | undefined => airline?.outlooks?.find((o) => o.year === year);
/** A forecast (or a change to it) waiting for the CEO. */
export const openOutlook = (airline: Airline | undefined): Outlook | undefined => airline?.outlooks?.find((o) => o.settled === undefined && (o.publishedAt === undefined || o.change));
export const outlookTrust = (airline: Airline): number => airline.outlookTrust ?? TRUST.start;
/** The suggested range with the CEO's stance. */
export function withStance(o: Pick<Outlook, 'low' | 'high'>, stance: Stance): { low: number; high: number } {
  const by = OUTLOOK.shift[stance] * ((o.high - o.low) / 2);
  return { low: o.low + by, high: o.high + by };
}

// ─── The market and the board ───────────────────────────────────────────────────

/** How strongly the market believes a word from this airline (0.5–1.2). */
const belief = (airline: Airline) => 0.5 + 0.007 * outlookTrust(airline);

/** A listed airline's price jumps by `move` (a share); the forecast's part fades again later. Returns the move made. */
function jump(state: GameState, airline: Airline, move: number, fades: boolean): number | undefined {
  const e = airline.equity;
  if (!e?.listed) return undefined;
  const by = clamp(move, -MARKET.max, MARKET.max);
  e.price = Math.max(0.01, e.price * (1 + by));
  if (fades) e.forecastTilt = (1 + (e.forecastTilt ?? 0)) * (1 + by) - 1;
  // The chart shows the day, not only the Mondays.
  if (e.history.at(-1)?.[0] === state.time) e.history.pop();
  e.history.push([state.time, Math.round(e.price * 10_000) / 10_000]);
  return Math.round(by * 1000) / 1000;
}

/** What a forecast does to a listed airline's price: the surprise against what the market expected. */
export function expectedMove(airline: Airline, now: { low: number; high: number }, expected: number, revenue: number): number {
  return clamp((MARKET.perMargin * belief(airline) * (mid(now) - expected)) / Math.max(1, revenue), -MARKET.max, MARKET.max);
}

function react(state: GameState, world: EngineWorld, airline: Airline, kind: Board['events'][number]['kind'], points: number): void {
  // In a crisis everybody misses their forecast.
  boardEvent(state, airline, kind, points < 0 && inCrisis(state, world, airline) ? points * CRISIS_FACTOR : points);
}
const believe = (airline: Airline, by: number) => {
  airline.outlookTrust = clamp(outlookTrust(airline) + by, 0, 100);
};

// ─── Deciding ───────────────────────────────────────────────────────────────────

export type OutlookError = 'noOutlook' | 'stanceInvalid';

/** The CEO publishes the year's first forecast. */
export function publishOutlook(state: GameState, world: EngineWorld, airline: Airline, stance: Stance): OutlookError | null {
  const o = openOutlook(airline);
  if (!o || o.publishedAt !== undefined) return 'noOutlook';
  if (!(stance in OUTLOOK.shift)) return 'stanceInvalid';
  Object.assign(o, withStance(o, stance), { stance, publishedAt: state.time });
  const move = jump(state, airline, expectedMove(airline, o, o.expected, o.revenue), true);
  o.log.push({ at: state.time, kind: 'published', low: o.low, high: o.high, ...(move !== undefined ? { move } : {}) });
  if (stance !== 'agreed') react(state, world, airline, stance === 'cautious' ? 'forecastCautious' : 'forecastBold', OUTLOOK_POINTS[stance]);
  postMessage(state, { airlineId: airline.id, kind: 'outlookPublished', level: 'info', params: { year: o.year, low: o.low, high: o.high, currency: airline.currency } });
  return null;
}

/** Finance wants to change the forecast: the CEO follows, or keeps the old one. */
export function changeOutlook(state: GameState, world: EngineWorld, airline: Airline, follow: boolean): OutlookError | null {
  const o = openOutlook(airline);
  const c = o?.change;
  if (!o || !c) return 'noOutlook';
  delete o.change;
  if (!follow) {
    o.kept = c.low < o.low ? 'high' : 'low';
    o.log.push({ at: state.time, kind: 'kept', low: o.low, high: o.high });
    return null;
  }
  const expected = mid(o);
  const lowered = mid(c) < expected;
  Object.assign(o, { low: c.low, high: c.high, revenue: c.revenue });
  delete o.kept;
  const move = jump(state, airline, expectedMove(airline, o, expected, o.revenue), true);
  o.log.push({ at: state.time, kind: lowered ? 'lowered' : 'raised', low: o.low, high: o.high, ...(move !== undefined ? { move } : {}) });
  believe(airline, lowered ? TRUST.lowered : TRUST.raised);
  if (lowered) react(state, world, airline, 'forecastLowered', OUTLOOK_POINTS.lowered);
  postMessage(state, { airlineId: airline.id, kind: lowered ? 'outlookLowered' : 'outlookRaised', level: lowered ? 'caution' : 'info', params: { year: o.year, low: o.low, high: o.high, currency: airline.currency } });
  return null;
}

/** The year is over: the result against the last forecast. Returns the surprise in the share price (a share). */
function settle(state: GameState, world: EngineWorld, airline: Airline, o: Outlook): number {
  delete o.change;
  const e = estimateYear(state, airline, o.year);
  if (!e || o.publishedAt === undefined || e.months < 12) {
    o.settled = { at: state.time, result: e?.result ?? 0 };
    return 0;
  }
  const verdict = e.result < o.low ? 'missed' : e.result > o.high ? 'beaten' : 'met';
  o.settled = { at: state.time, result: Math.round(e.result), verdict };
  const kept = verdict === 'missed' && o.kept === 'high';
  // Against the nearer end of the range: inside it nobody is surprised.
  const surprise = verdict === 'met' ? 0 : (MARKET.perMargin * belief(airline) * (e.result - (verdict === 'missed' ? o.low : o.high))) / Math.max(1, e.revenue);
  believe(airline, kept ? TRUST.missedKept : TRUST[verdict]);
  react(state, world, airline, verdict === 'missed' ? 'forecastMissed' : verdict === 'beaten' ? 'forecastBeaten' : 'forecastMet', kept ? OUTLOOK_POINTS.missedKept : OUTLOOK_POINTS[verdict]);
  return surprise;
}

/**
 * The day a report comes out: last year's forecast is settled, the running year's one suggested, confirmed or up for a
 * change; a listed airline's price moves to what the figures say.
 */
export function reportDay(state: GameState, world: EngineWorld, airline: Airline, report: QuarterReport): void {
  if (airline.parentId) return;
  let surprise = 0;
  const year = report.quarter === 4 ? report.year + 1 : report.year;
  for (const o of airline.outlooks ?? []) if (o.year < year && !o.settled) surprise += settle(state, world, airline, o);

  const e = airline.equity;
  if (e?.listed) {
    const from = e.price;
    const worth = (fundamentalValue(state, airline) / e.shares) * (state.stocks?.mood ?? 1) * (1 + (e.forecastTilt ?? 0));
    const move = jump(state, airline, MARKET.resultsGap * Math.log(Math.max(0.01, worth) / e.price) + surprise, false)!;
    report.price = { from, to: e.price, move };
  }

  const est = estimateYear(state, airline, year);
  if (!est) return;
  const o = outlookOf(airline, year);
  if (!o) {
    // In autumn the year is nearly over: the next one's forecast comes with the annual report.
    if (report.quarter === 3) return;
    const suggested = rangeOf(state, airline, year, est);
    airline.outlooks = [...(airline.outlooks ?? []), { year, ...suggested, expected: Math.round(est.result), stance: 'agreed' as const, proposedAt: state.time, dueAt: state.time + OUTLOOK.decideDays * DAY, log: [] }].slice(-OUTLOOK.keep);
  } else if (o.publishedAt !== undefined) {
    const now = rangeOf(state, airline, year, est);
    const m = mid(now);
    const room = OUTLOOK.patience * ((o.high - o.low) / 2);
    if (m >= o.low - room && m <= o.high + room) {
      delete o.kept;
      o.log.push({ at: state.time, kind: 'confirmed', low: o.low, high: o.high });
    } else o.change = { low: now.low, high: now.high, revenue: now.revenue, ...(now.by ? { by: now.by } : {}), dueAt: state.time + OUTLOOK.decideDays * DAY };
  }
  // A head who decides alone doesn't wait for the CEO.
  if (headsOf(state, airline).finance && airline.mgmt?.delegation.finance === 'auto') decide(state, world, airline);
}

function decide(state: GameState, world: EngineWorld, airline: Airline): void {
  const o = openOutlook(airline);
  if (o?.change) changeOutlook(state, world, airline, true);
  else if (o) publishOutlook(state, world, airline, 'agreed');
}

/** Daily: without a word from the CEO in time, finance's figures count (a listed company may not stay silent). */
export function outlookDailyStep(state: GameState, world: EngineWorld): void {
  for (const airline of Object.values(state.airlines)) {
    const o = airline.controller === 'human' ? openOutlook(airline) : undefined;
    if (o && state.time >= (o.change?.dueAt ?? o.dueAt)) decide(state, world, airline);
  }
}
