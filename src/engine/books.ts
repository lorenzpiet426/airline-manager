// Changes of an airline's book currency (Phase 5.3): the euro replacing the schilling, mark, lira … (1 Jan 1999 and
// later for newer members) and re-based currencies (new Turkish lira 2005 …). Like real companies, the airline restates
// everything — cash, assets and its past accounts — at the fixed conversion rate, so the history stays comparable.
import { MONEY_WATCH, WATCH } from '../data/directions';
import { nextCurrencyChange } from '../data/fxHistory';
import { MONEY_GOALS, ruleOf } from '../data/budget';
import { postMessage } from './core';
import type { GameState, PnlWeek } from './state';
import { toDate } from './time';

/** The amounts of money in the comments of the quarterly reports. */
export const MONEY_PARAMS = ['result', 'revenue', 'fare', 'fareBefore', 'per', 'amount'] as const;

/** Daily: switches airlines whose currency ends today to the new one. */
export function currencyChangeStep(state: GameState): void {
  const today = toDate(state.time).toISOString().slice(0, 10);
  for (const airline of Object.values(state.airlines)) {
    for (let change = nextCurrencyChange(airline.currency); change && change.on <= today && state.fx[change.to]; change = nextCurrencyChange(airline.currency)) {
      const from = airline.currency;
      restate(state, airline.id, change.to, 1 / change.perNew);
      postMessage(state, { airlineId: airline.id, kind: 'currencyChanged', level: 'info', params: { from, to: change.to, rate: change.perNew } });
    }
  }
}

/** Converts everything an airline holds in its book currency into `to` (multiplying by `factor`). */
export function restate(state: GameState, airlineId: string, to: string, factor: number): void {
  const airline = state.airlines[airlineId]!;
  const from = airline.currency;
  const scale = (n: number) => n * factor;
  airline.currency = to;
  airline.cash = { amount: Math.round(scale(airline.cash.amount)), currency: to };
  // Loans and the interest owed since the last payment (Phase 10.1).
  if (airline.interestDue) airline.interestDue = scale(airline.interestDue);
  for (const l of airline.loans ?? []) {
    l.original = Math.round(scale(l.original));
    l.outstanding = Math.round(scale(l.outstanding));
  }
  for (const entry of state.ledger) {
    if (entry.airlineId === airlineId && entry.amount.currency === from) entry.amount = { amount: Math.round(scale(entry.amount.amount)), currency: to };
  }
  for (const r of airline.reports ?? []) {
    r.facts.cash = scale(r.facts.cash);
    r.facts.debt = scale(r.facts.debt);
    r.facts.equity = scale(r.facts.equity);
    for (const n of [...r.notes, ...(r.annualNotes ?? [])]) {
      for (const x of [n.params, n.cause?.params, n.next?.params]) for (const k of MONEY_PARAMS) if (typeof x?.[k] === 'number') x[k] = Math.round(scale(x[k] as number));
    }
  }
  // The shares, the player's own money and the board's starting price.
  const e = airline.equity;
  if (e) {
    e.price = scale(e.price);
    e.history = e.history.map(([at, x]) => [at, scale(x)]);
    e.paidIn = scale(e.paidIn);
    e.playerCash = scale(e.playerCash);
    for (const d of e.dividends) Object.assign(d, { perShare: scale(d.perShare), total: scale(d.total) });
    if (e.bid) e.bid.price = scale(e.bid.price);
  }
  for (const t of airline.board?.targets ?? []) if (t.kind === 'sharePrice' && t.base) t.base = scale(t.base);
  for (const r of airline.reports ?? []) {
    if (r.price) r.price = { ...r.price, from: scale(r.price.from), to: scale(r.price.to) };
    for (const x of [...(r.rivals ?? []), ...(r.annualRivals ?? [])]) x.revenue = scale(x.revenue);
  }
  for (const o of airline.outlooks ?? []) {
    for (const x of [o, ...(o.change ? [o.change] : []), ...o.log]) Object.assign(x, { low: scale(x.low), high: scale(x.high) });
    o.revenue = scale(o.revenue);
    o.expected = scale(o.expected);
    if (o.change) o.change.revenue = scale(o.change.revenue);
    if (o.settled) o.settled.result = scale(o.settled.result);
  }
  for (const b of airline.mgmt?.budgets ?? []) {
    b.plan = { revenue: b.plan.revenue.map(scale), costs: b.plan.costs.map(scale) };
    for (const g of b.goals) {
      if (g.bonus) g.bonus = scale(g.bonus);
      if (!MONEY_GOALS.has(ruleOf(g).kind)) continue;
      g.base = scale(g.base);
      if (g.actual !== undefined) g.actual = scale(g.actual);
      if (g.target !== undefined) g.target = scale(g.target);
    }
  }
  for (const [dept, d] of Object.entries(airline.mgmt?.directions ?? {})) {
    if (!MONEY_WATCH.has(WATCH[`${dept}|${d.to}`]!.kind)) continue;
    if (d.before !== undefined) d.before = scale(d.before);
    if (d.report) d.report = { ...d.report, after: scale(d.report.after), expected: scale(d.report.expected) };
  }
  for (const p of airline.cabinProgrammes ?? []) p.sharedLeft = scale(p.sharedLeft);
  const fin = state.finance[airlineId];
  if (fin) for (const p of [fin.week, fin.month, ...fin.history, ...fin.months]) restatePeriod(p, factor);
  for (const a of [...Object.values(state.aircraft), ...(state.airlines[airlineId]?.leasedOut?.map((l) => l.aircraft) ?? [])]) {
    if (a.airlineId !== airlineId) continue;
    if (a.owned) {
      a.owned.price = scale(a.owned.price);
      a.owned.residual = scale(a.owned.residual);
    }
    if (a.cabinDepreciation) a.cabinDepreciation.perDay = scale(a.cabinDepreciation.perDay);
    if (a.maint?.amort) a.maint.amort.perDay = scale(a.maint.amort.perDay);
    for (const pay of a.order?.payments ?? []) if (pay.paid !== undefined) pay.paid = scale(pay.paid);
  }
  for (const p of state.airlines[airlineId]?.piers ?? []) p.price = scale(p.price);
  for (const f of state.airlines[airlineId]?.facilities ?? []) f.price = scale(f.price);
  const training = state.airlines[airlineId]?.training;
  for (const x of [training?.centre, training?.centre?.next, training?.school, ...(training?.sims ?? [])]) if (x) x.price = scale(x.price);
  for (const s of state.airlines[airlineId]?.workStakes ?? []) s.price = scale(s.price);
  for (const h of Object.values(state.hangars)) if (h.airlineId === airlineId) h.price = scale(h.price);
}

function restatePeriod(p: PnlWeek, factor: number): void {
  for (const key of Object.keys(p.lines) as (keyof PnlWeek['lines'])[]) p.lines[key] *= factor;
  for (const r of Object.values(p.routes)) {
    r.revenue *= factor;
    r.directCosts *= factor;
    for (const c of Object.values(r.classes ?? {})) c.revenue *= factor;
  }
}
