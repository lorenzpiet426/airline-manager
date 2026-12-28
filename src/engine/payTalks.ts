// What a pay offer to a union can hold besides the raise (2026-12-27): a one-off payment, better or more flexible rosters,
// a promise to keep the fleet, a profit bonus, a longer agreement. The union counts everything as a yearly raise; how
// much each part is worth to its members depends on their situation, so an airline can trade what costs it little for
// what they want most.
import { PAY_TALKS, type UnionGroup } from '../data/unions';
import { stationOf } from './bases';
import { book, postMessage } from './core';
import { groupPayYearUsd } from './crews';
import { priceLevelAt } from './era';
import { bookPnl } from './fleet';
import { unit } from './hash';
import { money } from './money';
import { pnlCosts, type Agreement, type Airline, type GameState, type Manager, type WageTalks, type WageTerms } from './state';
import { MINUTES_PER_DAY, toDate } from './time';
import type { EngineWorld } from './world';

export const WAGE_PARTS = ['oneOff', 'roster', 'guarantee', 'bonus'] as const;
export type WagePart = (typeof WAGE_PARTS)[number];
export type Wants = Record<'pay' | 'time' | 'security', number>;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Result margin of the last 12 completed months (0 without history). */
export function lastYearMargin(state: GameState, airlineId: string): number {
  const months = state.finance[airlineId]?.months.slice(-12) ?? [];
  const revenue = months.reduce((n, m) => n + m.lines.revenue, 0);
  const costs = months.reduce((n, m) => n + pnlCosts(m.lines), 0);
  return revenue > 0 ? (revenue - costs) / revenue : 0;
}

/** Problem with an offer's parts, if any. */
export function termsInvalid(a: Agreement, o: WageTerms): boolean {
  const roster = (a.roster ?? 0) + (o.roster ?? 0);
  return (
    !Number.isFinite(o.raise) || o.raise < 0 || o.raise > 0.25 ||
    (o.years !== undefined && !(PAY_TALKS.years as readonly number[]).includes(o.years)) ||
    (o.oneOff !== undefined && o.oneOff !== 0 && !(PAY_TALKS.oneOffs as readonly number[]).includes(o.oneOff)) ||
    ![-1, 0, 1].includes(o.roster ?? 0) || (!!o.roster && Math.abs(roster) > PAY_TALKS.rosterMax)
  );
}

/** What the members care about most (1 = usual). Follows from the airline's situation, plus a little of each union's own. */
export function wantsOf(state: GameState, airline: Airline, a: Agreement): Wants {
  const own = (k: string, w: number) => (unit(`wants|${state.seed}|${airline.id}|${a.country}|${a.group}|${k}|${a.talks?.opened ?? a.until}`) - 0.5) * 2 * w;
  const margin = lastYearMargin(state, airline.id);
  const w = PAY_TALKS.wants;
  return {
    pay: clamp(1 + own('pay', w.own) + (a.pay < 0.98 ? w.behind : 0) + (margin > 0.06 ? w.rich : 0), 0.6, 1.7),
    time: clamp(1 + own('time', w.own) + (a.group === 'pilots' ? w.pilotsTime : 0) - (a.roster ?? 0) * w.roster, 0.6, 1.7),
    security: clamp(1 + own('security', w.own) + (margin < 0 ? w.losses : 0) + (airline.crisis?.plan ? w.crisis : 0) - (margin > 0.06 ? w.rich : 0), 0.6, 1.7),
  };
}

/** A yearly raise that brings as much as `share` of a year's pay each year of the agreement. */
const perYear = (share: number, years: number) => (2 * share) / (years + 1);
/** A profit bonus expected: from last year's margin, a little when there was none. */
export const bonusShare = (margin: number) => clamp(PAY_TALKS.bonusPerMargin * Math.max(0, margin), 0, PAY_TALKS.bonusMax);

/** What each part of an offer is worth to the union, as a yearly raise. */
export function partValue(state: GameState, airline: Airline, a: Agreement, o: WageTerms, part: WagePart | 'years', wants = wantsOf(state, airline, a)): number {
  const years = o.years ?? PAY_TALKS.usualYears;
  // Kept from the last agreement: they count it as theirs already; taking it away costs as much.
  const has = (offered: boolean | undefined, had: boolean, worth: number) => (had ? (offered ? PAY_TALKS.kept : -PAY_TALKS.kept) : offered ? 1 : 0) * worth;
  switch (part) {
    case 'oneOff':
      return ((2 * (o.oneOff ?? 0)) / (years * (years + 1))) * PAY_TALKS.oneOffWorth * wants.pay;
    case 'roster':
      return perYear(PAY_TALKS.rosterHours, years) * ((o.roster ?? 0) > 0 ? wants.time : (o.roster ?? 0) < 0 ? -PAY_TALKS.flexibleCost * wants.time : 0);
    case 'guarantee':
      return has(o.guarantee, a.guarantee !== undefined, PAY_TALKS.guaranteeWorth * wants.security);
    case 'bonus':
    {
      const margin = lastYearMargin(state, airline.id);
      const expected = Math.max(bonusShare(margin), margin < 0 ? PAY_TALKS.bonusHopeLoss : PAY_TALKS.bonusHope);
      return has(o.bonus, !!a.bonus, perYear(expected, years) * PAY_TALKS.bonusWorth * wants.pay);
    }
    case 'years':
      return -(years - PAY_TALKS.usualYears) * PAY_TALKS.yearCost;
  }
}

/** The whole offer as a yearly raise. */
export function offerValue(state: GameState, airline: Airline, a: Agreement, o: WageTerms): number {
  const wants = wantsOf(state, airline, a);
  let extras = 0;
  for (const p of [...WAGE_PARTS, 'years'] as const) extras += partValue(state, airline, a, o, p, wants);
  // Nobody trades away much of their real pay: a raise far below inflation takes away from what comes with it.
  const lost = Math.max(0, (a.talks?.inflation ?? 0) * PAY_TALKS.keepReal - o.raise);
  if (extras > 0) extras = Math.max(0, extras - lost);
  return Math.round((o.raise + extras) * 10_000) / 10_000;
}

const WANT: Record<WagePart, keyof Wants> = { oneOff: 'pay', bonus: 'pay', roster: 'time', guarantee: 'security' };
/** What the union says would help most: the part closest to its members' wishes not on the table yet. */
export function unionHint(state: GameState, airline: Airline, a: Agreement, o: WageTerms): WagePart | null {
  const wants = wantsOf(state, airline, a);
  const full: WageTerms = { raise: 0, oneOff: PAY_TALKS.oneOffs[0], roster: 1, guarantee: true, bonus: true };
  const open = WAGE_PARTS.filter((p) => (p === 'roster' ? (o.roster ?? 0) < 1 && (a.roster ?? 0) < PAY_TALKS.rosterMax : !o[p])).map((p) => [p, partValue(state, airline, a, full, p, wants)] as const);
  // What they care about most first (as the head of HR sees it), then what is worth more.
  return open.sort((x, y) => wants[WANT[y[0]]] - wants[WANT[x[0]]] || y[1] - x[1])[0]?.[0] ?? null;
}

/** Aircraft based in the agreement's country (in service or on their way). */
export const aircraftIn = (state: GameState, world: EngineWorld, airline: Airline, country: string): number =>
  Object.values(state.aircraft).filter((x) => x.airlineId === airline.id && (x.status === 'active' || x.status === 'delivering') && world.airportById.get(stationOf(airline, x))?.country === country).length;
export const guaranteedFleet = (state: GameState, world: EngineWorld, airline: Airline, country: string): number => Math.ceil(aircraftIn(state, world, airline, country) * PAY_TALKS.guaranteeShare);

/** Would one aircraft fewer at its base break a promise to a union? */
export function guaranteeHolds(state: GameState, world: EngineWorld, airline: Airline, aircraftId: string): boolean {
  const x = state.aircraft[aircraftId];
  const country = x && world.airportById.get(stationOf(airline, x))?.country;
  if (!country) return false;
  const min = Math.max(0, ...Object.values(airline.labour ?? {}).filter((g) => g.country === country).map((g) => g.guarantee ?? 0));
  return min > 0 && aircraftIn(state, world, airline, country) - 1 < min;
}

export interface WageCost {
  /** A year's pay of the group today (USD at today's prices). */
  payUsd: number;
  /** Extra cost a year on average over the agreement, by part (USD). */
  raise: number;
  oneOff: number;
  roster: number;
  bonus: number;
  total: number;
}

/** What an offer costs the airline a year, on average over the agreement. */
export function offerCost(state: GameState, world: EngineWorld, airline: Airline, a: Agreement, o: WageTerms): WageCost {
  const payUsd = groupPayYearUsd(state, world, airline, a.country, a.group) * priceLevelAt(state.time);
  const years = o.years ?? PAY_TALKS.usualYears;
  let sum = 0;
  for (let y = 1; y <= years; y++) sum += (1 + o.raise) ** y - 1;
  const c = {
    raise: (payUsd * sum) / years,
    oneOff: (payUsd * (o.oneOff ?? 0)) / years,
    roster: payUsd * PAY_TALKS.rosterHours * (o.roster ?? 0),
    bonus: o.bonus ? payUsd * bonusShare(lastYearMargin(state, airline.id)) : 0,
  };
  return { payUsd, ...c, total: c.raise + c.oneOff + c.roster + c.bonus };
}

/** Terms besides the raise come into force with the signature; the one-off payment is paid at once. */
export function applyTerms(state: GameState, world: EngineWorld, airline: Airline, a: Agreement, o: WageTerms): void {
  if (o.oneOff) payStaff(state, airline, groupPayYearUsd(state, world, airline, a.country, a.group) * o.oneOff);
  if (o.roster) a.roster = (a.roster ?? 0) + o.roster;
  a.guarantee = o.guarantee ? guaranteedFleet(state, world, airline, a.country) : undefined;
  a.bonus = o.bonus || undefined;
}

function payStaff(state: GameState, airline: Airline, usd2025: number): number {
  const paid = -book(state, airline.id, 'staffBonus', money(-Math.round(usd2025 * priceLevelAt(state.time)), 'USD')).amount;
  bookPnl(state, airline.id, 'crew', paid);
  return paid;
}

/** On the 1st: profit bonuses in February (when the year's result is known), and is the promised fleet still there? */
export function termsMonthly(state: GameState, world: EngineWorld, airline: Airline): void {
  for (const a of Object.values(airline.labour ?? {})) {
    if (a.bonus && toDate(state.time).getUTCMonth() === 1) {
      const share = bonusShare(lastYearMargin(state, airline.id));
      const paid = share > 0 ? payStaff(state, airline, groupPayYearUsd(state, world, airline, a.country, a.group) * share) : 0;
      if (paid > 0) {
        a.mood = Math.round(clamp(a.mood + 0.05, -1, 1) * 1000) / 1000;
        postMessage(state, { airlineId: airline.id, kind: 'staffBonus', level: 'info', params: { country: a.country, group: a.group, amount: paid, currency: airline.currency, share: Math.round(share * 1000) / 10 } });
      }
    }
    if (a.guarantee && !a.talks) {
      const now = aircraftIn(state, world, airline, a.country);
      if (now >= a.guarantee) continue;
      // The promise is broken: the union ends the agreement early.
      postMessage(state, { airlineId: airline.id, kind: 'guaranteeBroken', level: 'warning', params: { country: a.country, group: a.group, now, promised: a.guarantee } });
      a.guarantee = undefined;
      a.mood = Math.round(clamp(a.mood - PAY_TALKS.brokenMood, -1, 1) * 1000) / 1000;
      a.until = Math.min(a.until, state.time + PAY_TALKS.brokenWeeks * 7 * MINUTES_PER_DAY);
      a.step = undefined;
    }
  }
}

/** The head of HR's reading of an offer: what the union will count it as, and whether it is enough. */
export function readOffer(state: GameState, airline: Airline, a: Agreement, t: WageTalks, o: WageTerms, sigma: number, id: string): { value: number; verdict: 'sign' | 'close' | 'far' } {
  // One error per talks and round, so trying out offers doesn't average it away.
  const off = (unit(`read|${id}|${t.opened}|${t.round}`) - 0.5) * 2 * sigma * Math.max(0.005, t.demand - t.inflation * 0.9);
  const value = offerValue(state, airline, a, o);
  const gap = t.floor + off - value;
  return { value, verdict: gap <= 0 ? 'sign' : gap < 0.01 ? 'close' : 'far' };
}

/** What the crews already have stays in unless somebody decides otherwise. */
export const keptTerms = (a: Agreement): Pick<WageTerms, 'guarantee' | 'bonus'> => ({ ...(a.guarantee !== undefined ? { guarantee: true } : {}), ...(a.bonus ? { bonus: true } : {}) });

/** A head of HR's package worth `target` to the union: parts that are worth more to it than they cost, the rest as pay. */
export function headPackage(state: GameState, world: EngineWorld, airline: Airline, a: Agreement, m: Manager, target: number): WageTerms {
  const o: WageTerms = { raise: target, ...keptTerms(a) };
  if (m.skill >= PAY_TALKS.headSkill) {
    const wants = wantsOf(state, airline, a);
    const healthy = lastYearMargin(state, airline.id) > 0 && !airline.crisis?.plan;
    const least = Math.min(target, (a.talks?.inflation ?? 0) * PAY_TALKS.keepReal);
    if (wants.security > PAY_TALKS.headSecurity && healthy && aircraftIn(state, world, airline, a.country) >= 3) o.guarantee = true;
    if (wants.pay > PAY_TALKS.headPay && healthy) o.bonus = true;
    // The raise makes up the rest, but keeps most of what inflation takes.
    const rest = (x: WageTerms) => Math.max(0, Math.ceil((target - WAGE_PARTS.reduce((n, p) => n + partValue(state, airline, a, x, p, wants), 0)) * 1000) / 1000);
    if (wants.time > PAY_TALKS.headTime && (a.roster ?? 0) < 1 && rest({ ...o, roster: 1 }) >= least) o.roster = 1;
    else if (wants.time < PAY_TALKS.headFlexible && (a.roster ?? 0) > -1) o.roster = -1;
    o.raise = Math.max(least, rest(o));
  }
  return o;
}

/** Fewer hours a year with better rosters, more with flexible ones (1 = usual). */
export function rosterHours(world: EngineWorld, airline: Airline, station: string, group: UnionGroup): number {
  const country = world.airportById.get(station)?.country;
  return 1 - (airline.labour?.[`${country}|${group}`]?.roster ?? 0) * PAY_TALKS.rosterHours;
}
