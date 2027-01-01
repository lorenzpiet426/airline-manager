// The head of finance (2026-12-13), the airline's treasury. Once a month (the 15th) they look at:
//  - cash: below 3 months of costs they propose borrowing (bank loan, aircraft finance, a bond for big airlines, or
//    selling an aircraft and leasing it back), each with what it costs a week;
//  - dear loans: with plenty of cash they propose repaying the dearest early (1 % fee);
//  - hedging: an airline without a hedging policy gets a choice of ladders (careful, standard, like a big group);
//  - emission permits: when EU permits are expected to cost more later, buying some months ahead;
//  - dividends: after a profitable year, a share of the profit for the shareholders.
// Each idea is checked on a copy of the game before the player sees it (managers.ts `propose`).
import { clonePlain } from './clone';
import { leant } from './directions';
import { LEAN } from '../data/directions';
import { getAircraftType } from '../data/aircraft';
import { GROUP_POLICY, type HedgePolicy } from '../data/hedging';
import { TREASURY } from '../data/managers';
import { carbonPrices, expectedEuaEur } from './climate';
import { applyCommand, type Command } from './commands';
import { cashRate, creditView, loanOffers } from './debt';
import { aircraftMarketValueUsd } from './fleet';
import { callPremium, exposure, forwardFuel, market } from './hedging';
import { gauss, noiseOf, propose, proposeChoice, type ChoiceIdea } from './managers';
import { typicalRentUsd } from './market';
import { pnlCosts, type Airline, type GameState, type Manager } from './state';
import { MINUTES_PER_DAY, toDate } from './time';
import type { EngineWorld } from './world';

const DAY = 1440;
const usdPerBook = (state: GameState, currency: string) => (state.fx.USD ?? 1) / (state.fx[currency] ?? 1);
const eurToBook = (state: GameState, currency: string) => (state.fx[currency] ?? 1) / (state.fx.EUR ?? 1);

/** Cash costs of an average month lately (book currency; depreciation left out), and the average result. */
export function monthlyCash(state: GameState, airline: Airline): { costs: number; result: number; months: number } {
  const fin = state.finance[airline.id];
  const months = fin?.months.slice(-3) ?? [];
  if (months.length) {
    const costs = months.reduce((n, m) => n + pnlCosts(m.lines) - (m.lines.depreciation ?? 0), 0) / months.length;
    const result = months.reduce((n, m) => n + m.lines.revenue - pnlCosts(m.lines), 0) / months.length;
    return { costs, result, months: fin!.months.length };
  }
  const w = fin?.history.slice(-4) ?? [];
  if (!w.length) return { costs: 0, result: 0, months: 0 };
  const k = 30.4 / 7 / w.length;
  return {
    costs: w.reduce((n, x) => n + pnlCosts(x.lines) - (x.lines.depreciation ?? 0), 0) * k,
    result: w.reduce((n, x) => n + x.lines.revenue - pnlCosts(x.lines), 0) * k,
    months: 0,
  };
}

/** The airline's cash right after a command, tried on a copy of the game (null if it can't be done). */
export function cashAfter(state: GameState, world: EngineWorld, airline: Airline, command: Command): number | null {
  const { bookings, ops, ...rest } = state;
  const copy = { ...clonePlain(rest), bookings, ops } as GameState;
  return applyCommand(copy, world, command).ok ? copy.airlines[airline.id]!.cash.amount : null;
}

/** Months of costs the cash covers today. */
export function cashMonths(state: GameState, airline: Airline): number | null {
  const { costs } = monthlyCash(state, airline);
  return costs > 0 ? airline.cash.amount / costs : null;
}

/** A memo for a money decision with a known cost (no range to speak of). */
const memo = (state: GameState, weeklyUsd: number, cashNowUsd: number, facts: Record<string, number>) => ({
  low: Math.round(weeklyUsd * 1.1),
  high: Math.round(weeklyUsd * 0.9),
  cashNowUsd: Math.round(cashNowUsd),
  startAt: state.time,
  facts,
});

/** Borrowing when cash is short: the offers lenders make, each sized to the gap. */
function borrowIdeas(state: GameState, airline: Airline, gap: number): ChoiceIdea[] {
  const usd = usdPerBook(state, airline.currency);
  const ideas: ChoiceIdea[] = [];
  const offers = loanOffers(state, airline).filter((o) => !o.refusal && o.max >= o.min);
  const add = (kind: 'bank' | 'aircraft' | 'bond', amount: number, years: number, rate: number, aircraftId?: string, registration?: string) => {
    const weekly = (amount * rate) / 100 / 52;
    ideas.push({
      kind: 'financeLoan',
      target: 'finance|cash',
      params: { loan: kind, amountUsd: Math.round(amount * usd), years, rate, ...(registration ? { registration } : {}) },
      command: { type: 'TakeLoan', airlineId: airline.id, payload: { kind, amount: Math.round(amount), years, ...(aircraftId ? { aircraftId } : {}) } } as Command,
      forecastUsd: -Math.round(weekly * usd),
      actualUsd: -Math.round(weekly * usd),
      memo: memo(state, -weekly * usd, 0, { cashInUsd: Math.round(amount * usd), interestYearUsd: Math.round(amount * rate * usd / 100) }),
    });
  };
  for (const kind of ['bank', 'bond'] as const) {
    const o = offers.find((x) => x.kind === kind);
    if (!o) continue;
    const years = o.years.includes(5) ? 5 : o.years.at(-1)!;
    add(kind, Math.min(o.max, Math.max(o.min, gap)), years, o.rate(years));
  }
  // Aircraft finance on the most valuable aircraft not pledged yet.
  // … and not on offer to other airlines, which a pledge would block (2027-01-01).
  const onOffer = new Set((airline.leaseAds ?? []).map((x) => x.aircraftId));
  const fin = offers.filter((o) => o.kind === 'aircraft' && !onOffer.has(o.aircraftId!)).sort((a, b) => b.max - a.max)[0];
  if (fin) {
    const years = fin.years.includes(8) ? 8 : fin.years[0]!;
    add('aircraft', Math.min(fin.max, Math.max(fin.min, gap)), years, fin.rate(years), fin.aircraftId, state.aircraft[fin.aircraftId!]?.registration);
  }
  // Selling the most valuable owned aircraft and leasing it back: cash at once, rent from now on.
  const pledged = new Set((airline.loans ?? []).map((l) => l.aircraftId));
  const own = Object.values(state.aircraft)
    .filter((a) => a.airlineId === airline.id && a.owned && a.status === 'active' && !pledged.has(a.id) && !onOffer.has(a.id))
    .map((a) => ({ a, value: aircraftMarketValueUsd(a, state.time) }))
    .sort((x, y) => y.value - x.value)[0];
  if (own) {
    const year = toDate(state.time).getUTCFullYear();
    const rentWeek = (typicalRentUsd(getAircraftType(own.a.typeId), Math.max(0, year - own.a.builtYear), year) * 1.05 * 12) / 52;
    ideas.push({
      kind: 'financeSaleLeaseback',
      target: 'finance|cash',
      params: { registration: own.a.registration, amountUsd: Math.round(own.value) },
      command: { type: 'SaleLeaseback', airlineId: airline.id, payload: { aircraftId: own.a.id } },
      forecastUsd: -Math.round(rentWeek),
      actualUsd: -Math.round(rentWeek),
      memo: memo(state, -rentWeek, 0, { cashInUsd: Math.round(own.value), rentWeekUsd: Math.round(rentWeek) }),
    });
  }
  return ideas;
}

/** Hedging ladders to choose from (shares of fuel and dollars hedged 1–3, 4–12, 13–24 months ahead). */
function policies(airline: Airline): { key: string; policy: HedgePolicy }[] {
  const lowCost = ['lowcost', 'ulcc', 'leisure'].includes(airline.business?.model ?? '');
  const usd = airline.currency === 'USD';
  const fx = (x: [number, number, number]): [number, number, number] => (usd ? [0, 0, 0] : x);
  return [
    { key: 'careful', policy: { fuel: [0.5, 0.3, 0], fx: fx([0.5, 0.3, 0]), optionShare: 0.5, strikeOffset: 0.1 } },
    // Low-cost airlines hedge much with swaps (Ryanair, easyJet), network airlines with options (Lufthansa Group).
    { key: 'standard', policy: { fuel: [0.75, 0.55, 0.2], fx: fx([0.7, 0.5, 0.15]), optionShare: lowCost ? 0.2 : 0.6, strikeOffset: 0.1 } },
    { key: 'group', policy: { ...GROUP_POLICY, fx: fx([...GROUP_POLICY.fx]) } },
  ];
}

function hedgeIdeas(state: GameState, world: EngineWorld, airline: Airline): ChoiceIdea[] {
  const e = exposure(state, world, airline);
  if (e.gallons <= 0) return [];
  const mk = market(state, world, airline);
  const fuelMonthUsd = e.gallons * mk.fuel;
  return policies(airline).map(({ key, policy }) => {
    // Average share hedged over the next 12 months, and what it costs: option premiums and the banks' margin on swaps.
    const share = (policy.fuel[0] * 3 + policy.fuel[1] * 9) / 12;
    const fwd = forwardFuel(mk.fuel, mk.average, 6);
    const premium = callPremium(fwd, fwd * (1 + policy.strikeOffset), 6, mk.rateUsd) / fwd;
    const costYear = fuelMonthUsd * 12 * share * (policy.optionShare * premium * 1.1 + (1 - policy.optionShare) * 0.01);
    // A 30 % fuel price rise over the next year: what it would cost without and with the ladder.
    const shock = fuelMonthUsd * 12 * 0.3;
    return {
      kind: 'financeHedge',
      target: 'finance|hedge',
      params: { policy: key, fuel1: Math.round(policy.fuel[0] * 100), fuel2: Math.round(policy.fuel[1] * 100), fuel3: Math.round(policy.fuel[2] * 100), options: Math.round(policy.optionShare * 100) },
      command: { type: 'SetHedgePolicy', airlineId: airline.id, payload: { policy } },
      forecastUsd: -Math.round(costYear / 52),
      actualUsd: -Math.round(costYear / 52),
      memo: memo(state, -costYear / 52, 0, { fuelMonthUsd: Math.round(fuelMonthUsd), shockUsd: Math.round(shock), shockHedgedUsd: Math.round(shock * (1 - share)) }),
    };
  });
}

/** The head of finance's monthly look at the money (15th of each month). */
export function treasuryReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const { costs, result, months } = monthlyCash(state, airline);
  if (costs <= 0 || airline.bankruptAt) return;
  const usd = usdPerBook(state, airline.currency);
  const month = toDate(state.time).getUTCMonth();
  const cash = airline.cash.amount;
  // 1. Cash short: borrow (a loss-making airline needs its losses covered too).
  // A group's airline keeps its cash in the parent's pool (Austrian in the Lufthansa Group): one month is enough.
  const pooled = airline.board?.owner === 'group' || !!airline.parentId;
  // Told to keep more cash, or to put it to work (directions, 2026-12-24).
  const keepMore = leant(airline, 'finance', 1, { safety: LEAN.safety, invest: LEAN.invest });
  const [high, keep] = [TREASURY.high * keepMore, TREASURY.keep * keepMore];
  const low = (pooled ? TREASURY.pooledLow : TREASURY.low) * keepMore;
  const target = low * costs + Math.max(0, -result) * low;
  // At most once a quarter (each loan needs time to show in the cash), unless cash is below a month of costs
  // (play-test 2026-12-13: a gap no single offer could close brought a new loan every month, 24 in two years).
  const mg = airline.mgmt!;
  const lastBorrow = mg.reviewed['finance|borrow'] ?? -Infinity;
  if (cash < target && (state.time - lastBorrow >= TREASURY.borrowEveryDays * MINUTES_PER_DAY || cash < costs)) {
    const ideas = borrowIdeas(state, airline, target - cash);
    if (ideas.length) mg.reviewed['finance|borrow'] = state.time;
    proposeChoice(state, world, airline, 'finance', m, ideas, true);
  }
  // 2. Plenty of cash: repay the dearest loan that costs clearly more than cash earns.
  const earns = cashRate(airline.currency, toDate(state.time));
  if (cash > high * costs) {
    const loan = (airline.loans ?? [])
      .filter((l) => l.kind !== 'bond' && l.rate - earns >= TREASURY.repaySpread && cash - l.outstanding * 1.01 >= keep * costs)
      .sort((a, b) => b.rate - a.rate)[0];
    if (loan) {
      const weekly = (loan.outstanding * (loan.rate - earns)) / 100 / 52;
      propose(state, world, airline, 'finance', {
        kind: 'financeRepay',
        target: `finance|repay|${loan.id}`,
        params: { loan: loan.kind, amountUsd: Math.round(loan.outstanding * usd), rate: loan.rate, earns: Math.round(earns * 10) / 10 },
        command: { type: 'RepayLoan', airlineId: airline.id, payload: { loanId: loan.id } },
        forecastUsd: Math.round(weekly * usd),
        actualUsd: Math.round(weekly * usd),
      });
    }
  }
  // 3. Hedging: an airline with no ladder at all, once it has a month of fuel bills to go by (every quarter).
  const p = airline.hedging?.policy;
  const none = !p || [...p.fuel, ...p.fx].every((x) => x === 0);
  // Not for weakly rated airlines: banks want cash as collateral for every loss on a swap (margin calls, Phase 10.2).
  const strong = ['AAA', 'AA', 'A', 'BBB', 'BB'].includes(creditView(state, airline).rating);
  if (none && strong && months >= 1 && month % 3 === 0) proposeChoice(state, world, airline, 'finance', m, hedgeIdeas(state, world, airline), true, true);
  // 4. Emission permits ahead when they are expected to be dearer later (every quarter).
  const y = airline.climate?.year;
  const price = carbonPrices(state).euaEur;
  if (y && y.ets > 0 && month % 3 === 1 && price > 0) {
    const monthsInYear = Math.max(1, toDate(state.time).getUTCMonth() + toDate(state.time).getUTCDate() / 30.4);
    const tonnesMonth = y.ets / (price * eurToBook(state, airline.currency)) / monthsInYear;
    const want = Math.round((tonnesMonth * TREASURY.permitMonths - (airline.climate?.permits ?? 0)) / 100) * 100;
    const later = expectedEuaEur(state, TREASURY.permitMonths);
    // The treasurer's view of where the price goes is only as good as their judgement.
    const seen = later * (1 + gauss(`eua|${airline.id}|${state.time}`) * noiseOf(m, m.specialty === 'treasury') * 0.2);
    if (want >= 100 && seen >= price * (1 + TREASURY.permitCheap)) {
      const costUsd = want * price * 1.01 * eurToBook(state, airline.currency) * usd;
      const gainUsd = want * (later - price * 1.01) * eurToBook(state, airline.currency) * usd;
      propose(state, world, airline, 'finance', {
        kind: 'financePermits',
        target: 'finance|permits',
        params: { tonnes: want, months: TREASURY.permitMonths, priceEur: Math.round(price), laterEur: Math.round(seen), costUsd: Math.round(costUsd) },
        command: { type: 'BuyPermits', airlineId: airline.id, payload: { tonnes: want } },
        forecastUsd: Math.round(gainUsd / (TREASURY.permitMonths * 4.35)),
        actualUsd: Math.round(gainUsd / (TREASURY.permitMonths * 4.35)),
      });
    }
  }
  // 5. Dividend after the yearly results, from a profitable year, keeping enough cash.
  const e = airline.equity;
  if (e && !airline.parentId && month === TREASURY.dividendMonth && !e.dividends.some((d) => state.time - d.at < 300 * DAY)) {
    const year = state.finance[airline.id]?.months.slice(-12) ?? [];
    const profit = year.reduce((n, x) => n + x.lines.revenue - pnlCosts(x.lines) - (x.lines.tax ?? 0), 0);
    const room = cash - keep * costs;
    const total = Math.round(Math.min(profit * TREASURY.payout, room) / 1000) * 1000;
    if (year.length >= 12 && profit > 0 && total > 0 && cash > high * costs) {
      propose(state, world, airline, 'finance', {
        kind: 'financeDividend',
        target: 'finance|dividend',
        params: { amountUsd: Math.round(total * usd), profitUsd: Math.round(profit * usd), payout: Math.round((total / profit) * 100) },
        command: { type: 'PayDividend', airlineId: airline.id, payload: { total } },
        forecastUsd: 0,
        actualUsd: 0,
      });
    }
  }
}
