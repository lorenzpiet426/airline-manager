// Credit cards with the airline's name (2026-12-31). The airline asks banks for offers, talks about them and signs one for
// years. Holders collect points in shops; the bank pays for each point, the airline owes its members the flights. Payments
// hardly fall when people stop flying, and a bank buys points in advance when cash is short.
import { banksIn, cardMarket, CARDS, cardsSince, type CardPerks, type OfferStyle } from '../data/cards';
import { BREAKAGE, POINT_VALUE_EUR } from '../data/loyalty';
import { effectiveModel, setupOf } from './businessModel';
import { book, postMessage } from './core';
import { bookPnl } from './fleet';
import { unit } from './hash';
import { programmeValue } from './loyalty';
import { money } from './money';
import type { Airline, GameState } from './state';
import { MINUTES_PER_DAY, startOfDay, toDate, type SimTime } from './time';
import type { EngineWorld } from './world';
import { conditionsOf } from './worldEvents';

const DAY = MINUTES_PER_DAY;
const YEAR = 365 * DAY;

export interface CardTerms {
  bank: string;
  style: OfferStyle;
  /** US cents per point, payment on signing and least payment a year (US$), growth, years. */
  cents: number;
  signingUsd: number;
  guaranteeUsd: number;
  push: number;
  years: number;
}
export interface CardOffer extends CardTerms {
  id: string;
  /** How much further the bank would go: secret, never shown. */
  room: number;
  asked: number;
  /** Its answer to the last question. */
  answer?: 'yes' | 'no' | 'gone';
}
export interface CardDeal extends CardTerms {
  startAt: SimTime;
  until: SimTime;
}
export interface CardWeek {
  at: SimTime;
  holders: number;
  /** Earned that week (US$): points sold and the week's part of the signing payment; and what the perks cost. */
  usd: number;
  perksUsd: number;
}
/** Everything about cards; part of the airline's own loyalty programme. */
export interface CardBook {
  deal?: CardDeal;
  /** Signed already, starts when the running deal ends. */
  next?: CardDeal;
  holders: number;
  perks: CardPerks;
  /** Points bought ahead by the bank, still to be delivered (US$). */
  advanceUsd: number;
  /** This contract year's payments, and when it began (for the guarantee). */
  year: { from: SimTime; usd: number };
  weeks: CardWeek[];
  /** Asked for offers: answers come on that day, and hold until the other. */
  tender?: { answerAt: SimTime; until: SimTime; offers?: CardOffer[] };
}

export type CardError = 'cardNoProgramme' | 'cardGroup' | 'cardEarly' | 'cardSmall' | 'cardRunning' | 'cardAsked' | 'cardNone' | 'cardGone' | 'cardAdvance' | 'cardCash' | 'cardFirst';

const usdRate = (state: GameState, airline: Airline) => (state.fx[airline.currency] ?? 1) / (state.fx.USD ?? 1);
const countryOf = (world: EngineWorld, airline: Airline) => world.airportById.get(airline.hubId)?.country ?? 'US';
const yearOf = (t: SimTime) => toDate(t).getUTCFullYear();

/** Members, evened out over the last half year (few fly in February). */
function membersOf(airline: Airline): number {
  const w = airline.loyalty?.weeks ?? [];
  return w.length ? w.reduce((n, x) => n + x.members, 0) / w.length : 0;
}

/** Holders the card would reach in the end, and what one brings a year at a cent a point (US$). */
export function cardPotential(state: GameState, world: EngineWorld, airline: Airline, perks: CardPerks = airline.loyalty?.card?.perks ?? 'bag'): { holders: number; pointsEach: number } {
  const m = cardMarket(countryOf(world, airline), yearOf(state.time));
  const setup = setupOf(airline);
  const kind = CARDS.model[effectiveModel(setup.levers, setup.model)] ?? 1;
  // Points nobody can use for a seat make the card less attractive.
  const ease = 0.4 + 0.6 * (airline.loyalty?.ease ?? 1);
  const prices = conditionsOf(state, world).levels?.prices ?? 1;
  return { holders: membersOf(airline) * m.share * programmeValue(state, airline) * CARDS.perks[perks].share * ease, pointsEach: m.spend * m.points * prices * kind };
}

/** What a point costs the airline (US$): the seat it is spent on, when that seat could have been sold; some expire. */
export const pointCostUsd = (state: GameState): number => ((POINT_VALUE_EUR * (state.fx.USD ?? 1)) / (state.fx.EUR ?? 1)) * (1 - BREAKAGE) * 0.5;

export interface CardForecast {
  /** Holders at the end of each year; payments of each year (with the guarantee, without the signing payment). */
  holders: number[];
  payments: number[];
  /** On average a year after points and perks, with the signing payment spread. */
  yearUsd: number;
}
export function cardForecast(state: GameState, world: EngineWorld, airline: Airline, t: CardTerms, perks?: CardPerks): CardForecast {
  const p = perks ?? airline.loyalty?.card?.perks ?? 'bag';
  const { holders: goal, pointsEach } = cardPotential(state, world, airline, p);
  const deal = airline.loyalty?.card?.deal;
  let h = (airline.loyalty?.card?.holders ?? 0) * (deal && deal.bank !== t.bank ? CARDS.follow : 1);
  const holders: number[] = [];
  const payments: number[] = [];
  let net = t.signingUsd;
  for (let y = 0; y < t.years; y++) {
    let points = 0;
    let perk = 0;
    for (let w = 0; w < 52; w++) {
      h += (goal - h) * Math.min(1, t.push / CARDS.growWeeks);
      points += (h * pointsEach) / 52;
      perk += (h * CARDS.perks[p].usd) / 52;
    }
    const paid = Math.max(t.guaranteeUsd, (points * t.cents) / 100);
    holders.push(h);
    payments.push(paid);
    net += paid - points * pointCostUsd(state) - perk;
  }
  return { holders, payments, yearUsd: net / t.years };
}

const cardOf = (airline: Airline): CardBook => (airline.loyalty!.card ??= { holders: 0, perks: 'bag', advanceUsd: 0, year: { from: 0, usd: 0 }, weeks: [] });
const plain = (cents: number): CardTerms => ({ bank: '', style: 'price', cents, signingUsd: 0, guaranteeUsd: 0, push: 1, years: 3 });

/** Payments in the third year at the usual price: what banks look at. */
export function thirdYearUsd(state: GameState, world: EngineWorld, airline: Airline): number {
  return cardForecast(state, world, airline, plain(cardMarket(countryOf(world, airline), yearOf(state.time)).cents), 'bag').payments[2]!;
}

export function tenderProblem(state: GameState, world: EngineWorld, airline: Airline): CardError | null {
  const p = airline.loyalty;
  if (!p) return 'cardNoProgramme';
  if (p.kind === 'partner') return 'cardGroup';
  if (yearOf(state.time) < cardsSince(countryOf(world, airline))) return 'cardEarly';
  if (p.card?.tender) return 'cardAsked';
  if (p.card?.next || (p.card?.deal && p.card.deal.until - state.time > CARDS.renewDays * DAY)) return 'cardRunning';
  if (thirdYearUsd(state, world, airline) < CARDS.minYearUsd * (conditionsOf(state, world).levels?.prices ?? 1)) return 'cardSmall';
  return null;
}

const round = (usd: number) => {
  const step = usd >= 10e6 ? 500_000 : usd >= 1e6 ? 100_000 : 10_000;
  return Math.round(usd / step) * step;
};

function makeOffers(state: GameState, world: EngineWorld, airline: Airline, at: SimTime): CardOffer[] {
  const country = countryOf(world, airline);
  const m = cardMarket(country, yearOf(state.time));
  const third = thirdYearUsd(state, world, airline);
  const luck = (what: string) => unit(`card|${state.seed}|${airline.id}|${at}|${what}`);
  // A big programme gets a better price.
  const size = Math.min(1.08, Math.max(0.92, 1 + 0.02 * Math.log2(third / 50e6)));
  const banks = [...banksIn(country)].sort((a, b) => luck(a) - luck(b));
  // The bank of today knows its customers and wants to keep them.
  const now = airline.loyalty?.card?.deal?.bank;
  if (now && banks.includes(now)) banks.unshift(...banks.splice(banks.indexOf(now), 1));
  const styles: OfferStyle[] = ['price', 'signing', 'growth'];
  return banks.slice(0, 3).map((bank, i) => {
    const style = styles[(i + Math.floor(luck('style') * 3)) % 3]!;
    const s = CARDS.style[style];
    const mood = 0.95 + 0.1 * luck(`${bank}|mood`);
    return { id: `${bank}|${at}`, bank, style, cents: Math.round(m.cents * s.cents * size * mood * 100) / 100, signingUsd: round(third * s.signing * mood), guaranteeUsd: round(third * s.guarantee * mood), push: s.push, years: s.years, room: CARDS.maxRoom * luck(`${bank}|room`) * (bank === now ? 1.2 : 1), asked: 0 };
  });
}

// ─── Commands ───────────────────────────────────────────────────────────────────

export function askBanks(state: GameState, world: EngineWorld, airlineId: string): CardError | null {
  const airline = state.airlines[airlineId]!;
  const problem = tenderProblem(state, world, airline);
  if (problem) return problem;
  const answerAt = startOfDay(state.time) + CARDS.answerDays * DAY;
  cardOf(airline).tender = { answerAt, until: answerAt + CARDS.openDays * DAY };
  return null;
}

const openOffer = (airline: Airline, id: string): CardOffer | undefined => airline.loyalty?.card?.tender?.offers?.find((o) => o.id === id && o.answer !== 'gone');

/** Asks one bank for more. It says yes while it has room; asked for too much, it may walk away. */
export function askMore(state: GameState, airlineId: string, offerId: string, what: keyof typeof CARDS.ask): CardError | null {
  const o = openOffer(state.airlines[airlineId]!, offerId);
  if (!o) return 'cardGone';
  o.asked += 1;
  // Each step costs a bank about the same.
  const step = CARDS.ask.cents;
  if (o.room >= step) {
    o.room -= step;
    if (what === 'cents') o.cents = Math.round(o.cents * (1 + CARDS.ask.cents) * 100) / 100;
    else if (what === 'signing') o.signingUsd = round(o.signingUsd * (1 + CARDS.ask.signing));
    else o.guaranteeUsd = round(o.guaranteeUsd * (1 + CARDS.ask.guarantee));
    o.answer = 'yes';
  } else o.answer = unit(`card|walk|${state.seed}|${offerId}|${o.asked}`) < CARDS.walk ? 'gone' : 'no';
  return null;
}

export function signCard(state: GameState, airlineId: string, offerId: string): CardError | null {
  const airline = state.airlines[airlineId]!;
  const o = openOffer(airline, offerId);
  if (!o) return 'cardGone';
  const card = cardOf(airline);
  const startAt = card.deal ? card.deal.until : startOfDay(state.time) + DAY;
  const deal: CardDeal = { bank: o.bank, style: o.style, cents: o.cents, signingUsd: o.signingUsd, guaranteeUsd: o.guaranteeUsd, push: o.push, years: o.years, startAt, until: startAt + o.years * YEAR };
  delete card.tender;
  if (card.deal) card.next = deal;
  else start(state, airline, card, deal);
  return null;
}

/** The deal begins: the signing payment arrives (it counts as earned over the years of the deal). */
function start(state: GameState, airline: Airline, card: CardBook, deal: CardDeal): void {
  if (card.deal && card.deal.bank !== deal.bank) card.holders *= CARDS.follow;
  card.deal = deal;
  card.year = { from: deal.startAt, usd: 0 };
  book(state, airline.id, 'cards', money(deal.signingUsd, 'USD'), 'signing');
  postMessage(state, { airlineId: airline.id, kind: 'cardStarted', level: 'info', params: { bank: deal.bank, name: airline.loyalty!.name } });
}

export function dropTender(state: GameState, airlineId: string): CardError | null {
  const card = state.airlines[airlineId]!.loyalty?.card;
  if (!card?.tender) return 'cardNone';
  delete card.tender;
  return null;
}

export function setCardPerks(state: GameState, airlineId: string, perks: CardPerks): CardError | null {
  const p = state.airlines[airlineId]!.loyalty;
  if (p?.kind !== 'own' || !CARDS.perks[perks]) return 'cardNone';
  cardOf(state.airlines[airlineId]!).perks = perks;
  return null;
}

/** Not earned yet: the rest of the signing payment, and points paid for but not delivered (US$). */
export function owedToBank(card: CardBook | undefined, time: SimTime): number {
  const d = card?.deal;
  if (!card || !d) return 0;
  return d.signingUsd * Math.min(1, Math.max(0, (d.until - time) / (d.until - d.startAt))) + card.advanceUsd;
}

/** How much a bank would pay ahead for points today (US$). */
export function advanceMax(state: GameState, airline: Airline): number {
  const card = airline.loyalty?.card;
  if (!card?.deal) return 0;
  const left = (card.deal.until - state.time) / YEAR;
  const w = card.weeks.slice(-8);
  const year = w.length ? (w.reduce((n, x) => n + x.usd, 0) / w.length) * 52 - card.deal.signingUsd / card.deal.years : 0;
  return Math.max(0, round((Math.min(CARDS.advanceYears, left) * year) / (1 + CARDS.advanceFee) - card.advanceUsd));
}
export function sellAhead(state: GameState, airlineId: string, usd: number): CardError | null {
  const airline = state.airlines[airlineId]!;
  if (!airline.loyalty?.card?.deal) return 'cardNone';
  if (!(usd >= 100_000) || usd > advanceMax(state, airline) + 1) return 'cardAdvance';
  airline.loyalty.card.advanceUsd += usd * (1 + CARDS.advanceFee);
  book(state, airlineId, 'cards', money(Math.round(usd), 'USD'), 'advance');
  return null;
}

export const endCost = (card: CardBook, time: SimTime): number => (card.deal ? owedToBank(card, time) + (card.deal.guaranteeUsd * CARDS.exitMonths) / 12 : 0);
export function endCard(state: GameState, airlineId: string): CardError | null {
  const airline = state.airlines[airlineId]!;
  const card = airline.loyalty?.card;
  if (!card?.deal) return 'cardNone';
  const cost = endCost(card, state.time);
  if (cost * usdRate(state, airline) > airline.cash.amount) return 'cardCash';
  book(state, airlineId, 'cards', money(-Math.round(cost), 'USD'), 'end');
  // Only the penalty is a loss; the rest was never earned.
  bookPnl(state, airlineId, 'loyalty', ((card.deal.guaranteeUsd * CARDS.exitMonths) / 12) * usdRate(state, airline));
  delete card.deal;
  delete card.next;
  Object.assign(card, { holders: 0, advanceUsd: 0 });
  return null;
}

// ─── Every day and every week ───────────────────────────────────────────────────

export function cardsDailyStep(state: GameState, world: EngineWorld): void {
  for (const airline of Object.values(state.airlines)) {
    const card = airline.loyalty?.card;
    if (!card || airline.controller !== 'human') continue;
    const t = card.tender;
    if (t && !t.offers && state.time >= t.answerAt) {
      t.offers = makeOffers(state, world, airline, t.answerAt);
      postMessage(state, { airlineId: airline.id, kind: 'cardOffers', level: 'info', params: { count: t.offers.length, until: t.until } });
    } else if (t && state.time >= t.until) delete card.tender;
    const d = card.deal;
    if (!d || state.time < d.until) continue;
    if (card.next) {
      const next = card.next;
      delete card.next;
      start(state, airline, card, next);
    } else {
      delete card.deal;
      card.holders = 0;
      // Points paid for and not delivered are paid back.
      if (card.advanceUsd > 0) book(state, airline.id, 'cards', money(-Math.round(card.advanceUsd), 'USD'), 'end');
      card.advanceUsd = 0;
      postMessage(state, { airlineId: airline.id, kind: 'cardEnded', level: 'warning', params: { bank: d.bank } });
    }
  }
}

/** Mondays, after the programme's own week: holders, their points, the bank's payment. */
export function cardsWeeklyStep(state: GameState, world: EngineWorld): void {
  for (const airline of Object.values(state.airlines)) {
    const p = airline.loyalty;
    const card = p?.card;
    const d = card?.deal;
    if (!p || !card || !d || airline.controller !== 'human') continue;
    const { holders: goal, pointsEach } = cardPotential(state, world, airline);
    // New holders come quickly from many members; those there are cancel slowly, even when nobody flies.
    card.holders += (goal - card.holders) * Math.min(1, (goal > card.holders ? d.push : 0.35) / CARDS.growWeeks);
    // In a recession people spend a little less.
    const hub = world.airportById.get(airline.hubId);
    const demand = hub ? Math.min(1, conditionsOf(state, world).demand(hub, hub, 'leisure')) : 1;
    const points = ((card.holders * pointsEach) / 52) * (0.85 + 0.15 * demand);
    p.points += points;
    let pay = (points * d.cents) / 100;
    card.year.usd += pay;
    if (state.time - card.year.from >= YEAR) {
      pay += Math.max(0, d.guaranteeUsd - card.year.usd);
      card.year = { from: card.year.from + YEAR, usd: 0 };
    }
    // Points bought ahead are delivered first: no cash for them now, and their fee is a cost.
    const ahead = Math.min(card.advanceUsd, pay);
    card.advanceUsd -= ahead;
    const k = usdRate(state, airline);
    const perks = (card.holders * CARDS.perks[card.perks].usd * (conditionsOf(state, world).levels?.prices ?? 1)) / 52;
    const earned = pay + d.signingUsd / (d.years * 52.14);
    const fee = ahead * (CARDS.advanceFee / (1 + CARDS.advanceFee));
    book(state, airline.id, 'cards', money(Math.round(pay - ahead - perks), 'USD'), 'week');
    bookPnl(state, airline.id, 'revenue', earned * k);
    bookPnl(state, airline.id, 'cards', earned * k);
    bookPnl(state, airline.id, 'loyalty', perks * k);
    if (fee > 0) bookPnl(state, airline.id, 'interest', fee * k);
    card.weeks.push({ at: state.time, holders: Math.round(card.holders), usd: earned, perksUsd: perks });
    if (card.weeks.length > 104) card.weeks.shift();
  }
}
