// Quarterly and annual reports (2026-12-23), as real airlines do them: each quarter is compared with the same quarter of
// the year before (winter with summer would say little), the head of finance puts the report together some weeks after
// the quarter ends, and every head of department explains their own figures. The figures come from the monthly accounts,
// which are kept for the whole game, so old quarters can be read too; what the accounts don't hold (cash, debt, fleet,
// staff and brand on the day, the heads' comments, the decisions) is noted down when the quarter closes.
import { DEPARTMENTS, type Department } from '../data/managers';
import { postMessage } from './core';
import { balanceSheet } from './debt';
import { sumPeriods, type PnlPeriod } from './finance';
import { groupIds, groupMonths } from './group';
import { periodKpis, type Kpis } from './kpis';
import { headsOf } from './managers';
import { convert, money } from './money';
import { otherRevenue, pnlCosts, type Airline, type GameState, type Manager, type QuarterFacts, type QuarterNote, type QuarterReport, type ReportDecision, type RivalFigures, type RouteStats } from './state';
import { MINUTES_PER_DAY, simTime, toDate, type SimTime } from './time';
import { mixShares, periodMix } from './travellerMix';
import { outlookDailyStep, reportDay } from './outlook';
import { reportDays } from './reportDates';
import { rivalFigures } from './rivalReports';
import { causesBetween, type ReviewCause } from './weekReview';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
/** Reports kept with their comments (ten years). */
const KEEP = 40;
/** A quarter needs this many days of accounts to get a report: an airline's first days say nothing. */
const MIN_DAYS = 45;

/** A quarter (1–4), or the whole year (0). */
export interface ReportPeriod {
  year: number;
  quarter: number;
}
export const periodKey = (p: ReportPeriod): string => (p.quarter ? `${p.year}-Q${p.quarter}` : String(p.year));
export function parsePeriod(text: string | null): ReportPeriod | null {
  const m = /^(\d{4})(?:-Q([1-4]))?$/.exec(text ?? '');
  return m ? { year: Number(m[1]), quarter: Number(m[2] ?? 0) } : null;
}

const startOf = (p: ReportPeriod): SimTime => simTime(p.year, p.quarter ? p.quarter * 3 - 2 : 1, 1);
const endOf = (p: ReportPeriod): SimTime => (p.quarter && p.quarter < 4 ? simTime(p.year, p.quarter * 3 + 1, 1) : simTime(p.year + 1, 1, 1));
export const yearBefore = (p: ReportPeriod): ReportPeriod => ({ year: p.year - 1, quarter: p.quarter });
const quarterBefore = (p: ReportPeriod): ReportPeriod => (p.quarter === 1 ? { year: p.year - 1, quarter: 4 } : { year: p.year, quarter: p.quarter - 1 });

export interface PeriodFigures {
  data: PnlPeriod;
  /** Every month of it was flown from the first day. */
  complete: boolean;
  months: number;
}

/** The accounts of a finished quarter or year (the parent: the whole group), null when there are none. */
export function figuresOf(months: readonly PnlPeriod[], p: ReportPeriod): PeriodFigures | null {
  const [from, to] = [startOf(p), endOf(p)];
  const list = months.filter((m) => m.start >= from && m.start < to);
  if (!list.length) return null;
  const want = p.quarter ? 3 : 12;
  return { data: sumPeriods(list[0]!.start, list), complete: list.length === want && list[0]!.start === from, months: list.length };
}

/** The finished quarters with accounts, oldest first (the running one not included). */
export function finishedQuarters(state: GameState, months: readonly PnlPeriod[]): ReportPeriod[] {
  const seen = new Map<string, ReportPeriod>();
  for (const m of months) {
    const d = toDate(m.start);
    const p = { year: d.getUTCFullYear(), quarter: Math.floor(d.getUTCMonth() / 3) + 1 };
    if (endOf(p) <= state.time && (seen.has(periodKey(p)) || endOf(p) - m.start >= MIN_DAYS * DAY)) seen.set(periodKey(p), p);
  }
  return [...seen.values()];
}

export type Comparison = 'lastYear' | 'before' | null;

/** What a quarter is compared with: the same one a year earlier; an airline's first year, the quarter before. */
function baseOf(months: readonly PnlPeriod[], p: ReportPeriod): { base: PeriodFigures | null; kind: Comparison; period: ReportPeriod | null } {
  const last = figuresOf(months, yearBefore(p));
  if (last?.complete) return { base: last, kind: 'lastYear', period: yearBefore(p) };
  const before = p.quarter ? figuresOf(months, quarterBefore(p)) : null;
  if (before?.complete) return { base: before, kind: 'before', period: quarterBefore(p) };
  return { base: null, kind: null, period: null };
}

/** Average jet fuel price of a period (USD a gallon). */
function fuelIn(state: GameState, p: ReportPeriod): number | null {
  const list = (state.world?.fuelHistory ?? []).filter(([at]) => at >= startOf(p) && at < endOf(p));
  return list.length ? list.reduce((n, [, price]) => n + price, 0) / list.length : null;
}

export interface ReportView {
  period: ReportPeriod;
  figures: PeriodFigures;
  kpis: Kpis;
  base: PeriodFigures | null;
  baseKpis: Kpis | null;
  baseKind: Comparison;
  basePeriod: ReportPeriod | null;
  causes: ReviewCause[];
  /** The noted figures and comments (absent for quarters that ended before the reports existed). */
  report?: QuarterReport;
  baseReport?: QuarterReport;
  notes: QuarterNote[];
  decisions: ReportDecision[];
  rivals: RivalFigures[];
  /** The routes that earned and lost most (before crews and aircraft). */
  best: { routeId: string; result: number; lf: number }[];
  worst: { routeId: string; result: number; lf: number }[];
}

const reportOf = (airline: Airline, p: ReportPeriod | null) => (p ? airline.reports?.find((r) => r.year === p.year && r.quarter === (p.quarter || 4)) : undefined);
const daysOf = (p: ReportPeriod, f: PeriodFigures) => Math.max(1, (endOf(p) - Math.max(startOf(p), f.data.start)) / DAY);

/** Everything a report page shows for a finished quarter or year. */
export function reportView(state: GameState, airline: Airline, p: ReportPeriod): ReportView | null {
  const months = groupMonths(state, airline);
  const figures = figuresOf(months, p);
  if (!figures || endOf(p) > state.time) return null;
  const { base, kind, period } = baseOf(months, p);
  const report = reportOf(airline, p);
  const baseReport = reportOf(airline, period);
  const routes = Object.entries(figures.data.routes)
    .filter(([id]) => state.routes[id])
    .map(([routeId, r]) => ({ routeId, result: r.revenue - r.directCosts, lf: r.seats > 0 ? r.pax / r.seats : 0 }))
    .sort((a, b) => b.result - a.result);
  const best = routes.filter((r) => r.result > 0).slice(0, 5);
  const worst = routes.filter((r) => r.result < 0).slice(-5).reverse();
  return {
    period: p,
    figures,
    kpis: periodKpis(figures.data, state.routes, daysOf(p, figures), report?.facts.aircraft ?? 0),
    base,
    baseKpis: base && period ? periodKpis(base.data, state.routes, daysOf(period, base), baseReport?.facts.aircraft ?? 0) : null,
    baseKind: kind,
    basePeriod: period,
    causes: base && period ? causesBetween(figures.data, base.data, fuelIn(state, p), fuelIn(state, period)) : [],
    report,
    baseReport,
    notes: (p.quarter ? report?.notes : report?.annualNotes) ?? [],
    decisions: p.quarter ? (report?.decisions ?? []) : topDecisions((airline.reports ?? []).filter((r) => r.year === p.year).flatMap((r) => r.decisions), 5),
    rivals: (p.quarter ? report?.rivals : report?.annualRivals) ?? [],
    best,
    worst,
  };
}

const weight = (d: ReportDecision) => Math.abs(d.forecastUsd ?? 0);
const topDecisions = (list: readonly ReportDecision[], n: number) => [...list].sort((a, b) => weight(b) - weight(a)).slice(0, n).sort((a, b) => a.decidedAt - b.decidedAt);

// ─── The heads' comments ────────────────────────────────────────────────────────────────────────────

const total = (p: PnlPeriod, f: (r: RouteStats) => number | undefined) => Object.values(p.routes).reduce((n, r) => n + (f(r) ?? 0), 0);
const change = (now: number, before: number | null | undefined) => (before ? Math.round((now / before - 1) * 1000) / 10 : null);
const pct = (v: number | null | undefined) => Math.round((v ?? 0) * 100);

type Draft = Omit<QuarterNote, 'dept' | 'name' | 'skill'>;

/** What a head says about the period: the figure and its change; from 3 stars also what is behind it, from 4 stars where
 * they would look next. */
function comment(state: GameState, airline: Airline, dept: Department, v: ReportView): Draft | null {
  const { figures, base, kpis: k, baseKpis: b, report, baseReport } = v;
  const now = figures.data;
  const old = base?.data;
  const facts = report?.facts;
  const direct = (p: PnlPeriod) => total(p, (r) => r.revenue - r.directCosts);
  const toneOf = (better: number | null, flat = 1): Draft['tone'] => (better === null || Math.abs(better) < flat ? 'flat' : better > 0 ? 'good' : 'bad');
  switch (dept) {
    case 'network': {
      if (k.ask <= 0) return null;
      const seats = change(k.ask, b?.ask);
      const opened = Object.values(state.routes).filter((r) => r.airlineId === airline.id && r.openedAt >= startOf(v.period) && r.openedAt < endOf(v.period) && !r.charter).length;
      const closed = old ? Object.keys(old.routes).filter((id) => !state.routes[id] && !now.routes[id]).length : 0;
      const worst = v.worst[0];
      return {
        key: seats === null ? 'first' : Math.abs(seats) < 1 ? 'same' : seats > 0 ? 'grew' : 'shrank',
        tone: old ? toneOf(change(direct(now), direct(old) > 0 ? direct(old) : null)) : direct(now) >= 0 ? 'good' : 'bad',
        params: { seats: Math.abs(seats ?? 0), lf: pct(k.loadFactor), before: pct(b?.loadFactor), routes: Object.keys(now.routes).length },
        ...(opened || closed ? { cause: { key: 'routes', params: { opened, closed } } } : {}),
        ...(worst ? { next: { key: 'worst', params: { result: Math.round(worst.result), lf: pct(worst.lf) }, routeId: worst.routeId } } : {}),
      };
    }
    case 'revenue': {
      if (k.pax <= 0) return null;
      const tickets = (p: PnlPeriod) => p.lines.revenue - (p.lines.cargo ?? 0) - (p.lines.charter ?? 0) - otherRevenue(p.lines);
      const fare = tickets(now) / k.pax;
      const fareBefore = old && b && b.pax > 0 ? tickets(old) / b.pax : null;
      const pax = change(k.pax, b?.pax);
      const f = change(fare, fareBefore);
      const [mixNow, mixOld] = [mixShares(periodMix(now)), old ? mixShares(periodMix(old)) : null];
      const rows = Object.values(now.routes).filter((r) => r.seats > 0);
      const full = rows.filter((r) => r.pax / r.seats >= 0.88).length;
      const empty = rows.filter((r) => r.pax / r.seats < 0.6).length;
      return {
        key: pax === null || f === null ? 'first' : `${pax >= 0 ? 'more' : 'fewer'}${f >= 0 ? 'Dearer' : 'Cheaper'}`,
        tone: old && b && b.ask > 0 ? toneOf(change(tickets(now) / k.ask, tickets(old) / b.ask)) : 'flat',
        params: { pax: Math.abs(pax ?? 0), fare: Math.round(fare), fareBefore: Math.round(fareBefore ?? 0) },
        ...(mixNow && mixOld && Math.abs(mixNow.business - mixOld.business) >= 0.02 ? { cause: { key: 'business', params: { share: pct(mixNow.business), before: pct(mixOld.business) } } } : {}),
        ...(full || empty ? { next: { key: 'loads', params: { full, empty } } } : {}),
      };
    }
    case 'charter':
    case 'cargo': {
      const [n, o] = [now.lines[dept] ?? 0, old?.lines[dept] ?? 0];
      if (n <= 0 && o <= 0) return null;
      const c = change(n, o > 0 ? o : null);
      return { key: c === null ? 'first' : c >= 0 ? 'up' : 'down', tone: toneOf(c), params: { revenue: Math.round(n), change: Math.abs(c ?? 0), share: Math.round((n / Math.max(1, now.lines.revenue)) * 1000) / 10 } };
    }
    case 'fleet': {
      if (!facts?.aircraft || k.utilisation === null) return null;
      const hours = Math.round(k.utilisation * 10) / 10;
      const before = baseReport && b?.utilisation ? Math.round(b.utilisation * 10) / 10 : null;
      const cost = (p: PnlPeriod) => p.lines.lease + p.lines.depreciation;
      const perSeat = old && b && b.ask > 0 && k.ask > 0 && cost(old) > 0 ? change(cost(now) / k.ask, cost(old) / b.ask) : null;
      return {
        key: before === null ? 'first' : 'use',
        tone: before === null ? 'flat' : toneOf(hours - before, 0.2),
        params: { aircraft: facts.aircraft, hours, before: before ?? 0 },
        ...(perSeat !== null && Math.abs(perSeat) >= 1 ? { cause: { key: perSeat > 0 ? 'dearer' : 'cheaper', params: { change: Math.abs(perSeat) } } } : {}),
        ...(facts.idle ? { next: { key: 'idle', params: { count: facts.idle } } } : {}),
      };
    }
    case 'product': {
      if (facts?.brand === undefined) return null;
      const before = baseReport?.facts.brand ?? brandAt(state, airline, v.basePeriod ? endOf(v.basePeriod) : null);
      return { key: before === null ? 'first' : facts.brand - before >= 1 ? 'up' : facts.brand - before <= -1 ? 'down' : 'same', tone: before === null ? 'flat' : toneOf(facts.brand - before), params: { score: Math.round(facts.brand), before: Math.round(before ?? 0) } };
    }
    case 'safety': {
      const from = startOf(v.period);
      const events = (airline.safety?.log ?? []).filter((x) => x.at >= from && x.at < endOf(v.period)).length;
      if (!airline.safety) return null;
      const then = airline.safety.months.filter((m) => m.start <= from).at(-1);
      const diff = then ? airline.safety.level - then.level : null;
      return {
        key: diff === null || Math.abs(diff) < 1 ? 'same' : diff > 0 ? 'up' : 'down',
        tone: toneOf(diff),
        params: { level: Math.round(airline.safety.level), before: Math.round(then?.level ?? airline.safety.level), count: events },
        ...(airline.safety.findings ? { next: { key: 'findings', params: { count: airline.safety.findings.count } } } : {}),
      };
    }
    case 'hr': {
      if (now.lines.revenue <= 0 || now.lines.crew <= 0) return null;
      const share = (p: PnlPeriod) => Math.round((p.lines.crew / p.lines.revenue) * 1000) / 10;
      const [a, b0] = [share(now), old && old.lines.revenue > 0 ? share(old) : null];
      return { key: b0 === null ? 'first' : Math.abs(a - b0) < 0.3 ? 'same' : a > b0 ? 'up' : 'down', tone: toneOf(b0 === null ? null : b0 - a, 0.3), params: { share: a, before: b0 ?? 0, staff: facts?.staff ?? 0 } };
    }
    case 'maintenance':
    case 'flightops': {
      const line = dept === 'flightops' ? 'crew' : 'maintenance';
      if (!k.blockHours || now.lines[line] <= 0) return null;
      const per = now.lines[line] / k.blockHours;
      const c = old && b?.blockHours ? change(per, old.lines[line] / b.blockHours) : null;
      return {
        key: c === null ? 'first' : Math.abs(c) < 1 ? 'same' : c > 0 ? 'up' : 'down',
        tone: toneOf(c === null ? null : -c),
        params: { per: Math.round(per), change: Math.abs(c ?? 0), staff: facts?.staff ?? 0 },
        // Fixed teams spread over fewer or more flown hours: the usual reason in the seasons.
        ...(c !== null && b?.blockHours && Math.abs(k.blockHours / b.blockHours - 1) >= 0.05 && c > 0 !== k.blockHours > b.blockHours
          ? { cause: { key: k.blockHours > b.blockHours ? 'moreHours' : 'fewerHours', params: { hours: Math.abs(change(k.blockHours, b.blockHours) ?? 0) } } }
          : {}),
      };
    }
    case 'operations': {
      if (k.onTime === null) return null;
      const minutes = new Map<string, number>();
      for (const r of Object.values(now.routes)) for (const [c, m] of Object.entries(r.causes ?? {})) minutes.set(c, (minutes.get(c) ?? 0) + m);
      const all = [...minutes.values()].reduce((n, m) => n + m, 0);
      const top = [...minutes.entries()].filter(([c]) => c !== 'knockOn').sort((x, y) => y[1] - x[1])[0];
      const diff = b?.onTime === null || b?.onTime === undefined ? null : (k.onTime - b.onTime) * 100;
      return {
        key: diff === null ? 'first' : Math.abs(diff) < 1 ? 'same' : diff > 0 ? 'up' : 'down',
        tone: toneOf(diff),
        params: { onTime: pct(k.onTime), before: pct(b?.onTime) },
        ...(top && all > 0 ? { cause: { key: 'main', params: { delay: top[0], share: pct(top[1] / all) } } } : {}),
      };
    }
    case 'finance': {
      const costs = pnlCosts(now.lines) / figures.months;
      const margin = (x: Kpis) => Math.round((x.margin ?? 0) * 1000) / 10;
      const top = v.causes[0];
      return {
        key: !b ? 'first' : k.result >= b.result ? 'better' : 'worse',
        tone: k.result < 0 && (!b || k.result < b.result) ? 'bad' : !b ? (k.result >= 0 ? 'good' : 'bad') : k.result >= b.result ? 'good' : 'bad',
        params: { margin: margin(k), before: b ? margin(b) : 0, cash: facts && costs > 0 ? Math.round((facts.cash / costs) * 10) / 10 : 0 },
        ...(top ? { cause: { key: top.amount >= 0 ? 'helped' : 'hurt', params: { kind: top.kind, amount: Math.round(Math.abs(top.amount)) } } } : {}),
      };
    }
  }
}

function brandAt(state: GameState, airline: Airline, at: SimTime | null): number | null {
  if (at === null) return null;
  const before = (state.reputation[airline.id]?.history ?? []).filter((h) => h.start <= at);
  return before.length && at - before.at(-1)!.start < 14 * DAY ? before.at(-1)!.score : null;
}

function notesFor(state: GameState, airline: Airline, heads: Partial<Record<Department, Manager>>, p: ReportPeriod): QuarterNote[] {
  const v = reportView(state, airline, p);
  if (!v) return [];
  const out: QuarterNote[] = [];
  // The head of finance opens the report, the others follow.
  for (const dept of ['finance', ...DEPARTMENTS.filter((d) => d !== 'finance')] as Department[]) {
    const head = heads[dept];
    const said = head && comment(state, airline, dept, v);
    if (!head || !said) continue;
    const { cause, next, ...rest } = said;
    out.push({ dept, name: head.name, skill: head.skill, ...rest, ...(cause && head.skill >= 3 ? { cause } : {}), ...(next && head.skill >= 4 ? { next } : {}) });
  }
  return out;
}

// ─── Day by day ─────────────────────────────────────────────────────────────────────────────────────

/** What the monthly accounts don't keep, noted on the day the quarter closes (the parent: with its subsidiaries). */
function factsNow(state: GameState, airline: Airline): QuarterFacts {
  const f: QuarterFacts = { cash: 0, debt: 0, equity: balanceSheet(state, airline).equity, aircraft: 0, idle: 0, staff: 0, brand: state.reputation[airline.id]?.score };
  const ids = airline.parentId ? [airline.id] : groupIds(state, airline.id);
  const flying = new Set(Object.values(state.flights).map((x) => x.aircraftId));
  for (const id of ids) {
    const a = state.airlines[id]!;
    const s = balanceSheet(state, a);
    const own = (amount: number) => convert(money(amount, a.currency), airline.currency, state.fx).amount;
    f.cash += own(s.cash);
    f.debt += own(s.loans + s.leases);
    for (const st of Object.values(a.crew?.stations ?? {})) f.staff += st.cabin + Object.values(st.pilots).reduce((n, x) => n + x.captains + x.firstOfficers, 0);
    for (const x of Object.values(state.aircraft)) {
      if (x.airlineId !== id || x.status !== 'active') continue;
      f.aircraft++;
      if (!x.spare && !flying.has(x.id) && !x.winter) f.idle++;
    }
  }
  return f;
}

/** Daily, after the month is filed: closes a quarter on its last day and hands in the report when it is ready. */
export function quarterDailyStep(state: GameState, world: EngineWorld): void {
  if (state.dismissed) return;
  outlookDailyStep(state, world);
  const date = toDate(state.time);
  const closing = date.getUTCDate() === 1 && date.getUTCMonth() % 3 === 0;
  for (const airline of Object.values(state.airlines)) {
    if (airline.controller !== 'human') continue;
    if (closing) {
      const ended = toDate(state.time - DAY);
      const p = { year: ended.getUTCFullYear(), quarter: Math.floor(ended.getUTCMonth() / 3) + 1 };
      const figures = figuresOf(state.finance[airline.id]?.months ?? [], p);
      if (!reportOf(airline, p) && figures && state.time - figures.data.start >= MIN_DAYS * DAY) {
        const days = reportDays(state, airline, p.quarter);
        airline.reports = [...(airline.reports ?? []), { ...p, closedAt: state.time, readyAt: state.time + days * DAY, facts: factsNow(state, airline), notes: [], decisions: [] }].slice(-KEEP);
      }
    }
    for (const r of airline.reports ?? []) {
      if (r.ready || r.readyAt > state.time) continue;
      r.ready = true;
      const p = { year: r.year, quarter: r.quarter };
      const heads = headsOf(state, airline);
      if (heads.finance) r.by = heads.finance.name;
      const [from, to] = [startOf(p), endOf(p)];
      r.decisions = topDecisions(
        (airline.mgmt?.biggest ?? []).filter((d) => d.decidedAt >= from && d.decidedAt < to).map((d) => ({ ...d, actualUsd: d.revealAt <= state.time ? d.actualUsd : null })),
        3,
      );
      r.notes = notesFor(state, airline, heads, p);
      if (r.quarter === 4) r.annualNotes = notesFor(state, airline, heads, { year: r.year, quarter: 0 });
      r.rivals = rivalFigures(state, world, airline, p, (airline.reports ?? []).find((x) => x.year === p.year - 1 && x.quarter === p.quarter)?.rivals);
      if (r.quarter === 4) r.annualRivals = rivalFigures(state, world, airline, { year: r.year, quarter: 0 }, (airline.reports ?? []).find((x) => x.year === p.year - 1 && x.quarter === 4)?.annualRivals);
      reportDay(state, world, airline, r);
      const k = reportView(state, airline, p)?.kpis;
      postMessage(state, { airlineId: airline.id, kind: 'quarterReport', level: 'info', params: { ...(r.price ? { move: r.price.move } : {}), period: periodKey(p), year: r.year, quarter: r.quarter, result: Math.round(k?.result ?? 0), currency: airline.currency } });
    }
  }
}
