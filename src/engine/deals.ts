// Aircraft deals (2026-12-27): the airline invites makers to compete for an order, gets offers, negotiates up to three
// rounds and signs one or walks away. Each maker has room nobody sees: it depends on real things (order size, a real
// rival at the table, whose aircraft the airline flies, the maker's order book and sales year, the airline's rating and
// past behaviour). Random parts come from stable hashes: loading and trying again changes nothing.
import { AIRCRAFT_TYPES, getAircraftType, isFreighter, type AircraftType } from '../data/aircraft';
import { ratingFamily } from '../data/crews';
import { BIG_ORDER, COMPARE_HOURS, DEAL_ASKS, DEALS as D, EAGER, type DealAsk } from '../data/deals';
import { backlogYears, newPriceUsd, RESIDUAL_SHARE, USEFUL_LIFE_YEARS } from '../data/factory';
import { INTO_PLANE_USD_PER_GAL, jetFuelSpot, KG_PER_GALLON } from '../data/fuel';
import { standardCabin, totalSeats, type CabinStyle } from './cabins';
import type { PlannedCabin } from './commands';
import { nextId, postMessage } from './core';
import { changeGoodwill, clamp, goodwill } from './goodwill';
import { creditView } from './debt';
import { deliverySlots, orderFleet } from './fleet';
import { newFamilyUsdYear } from './fleetMix';
import { unit } from './hash';
import { availability } from './marketCycle';
import { headsOf } from './managers';
import { convert, money } from './money';
import { launchFactor, orderBlockIn } from './programmes';
import type { Airline, AircraftPlan, DealOffer, DealReason, GameState, OrderCampaign, Proposal } from './state';
import { addMonths, MINUTES_PER_DAY, toDate, yearOf, type SimTime } from './time';
import { REAL_DATA_END } from './worldEvents';

const DAY = MINUTES_PER_DAY;
export type DealError = 'dealRunning' | 'dealTooSmall' | 'dealTypes' | 'dealTooSoon' | 'noDeal' | 'dealNotNow' | 'dealRounds' | 'offerGone' | 'notOrderable';

export interface DealItem {
  typeId: string;
  cabin: CabinStyle;
  fit?: PlannedCabin;
}
export interface DealRequest {
  items: DealItem[];
  firm: number;
  options: number;
  /** The head of fleet negotiates; you only sign. */
  byHead?: boolean;
  /** What each firm aircraft is for (from the head of fleet's proposal), and that proposal. */
  plans?: (AircraftPlan | null)[];
  proposalId?: string;
}

// ─── Who can compete ──────────────────────────────────────────────────────────

const group = (t: AircraftType) => (isFreighter(t) ? 'freighter' : t.category === 'regional' || t.category === 'narrowbody' ? 'jet' : t.category);
const seatsOf = (t: AircraftType) => totalSeats(standardCabin(t, 'single'));

/** Types of other makers that could do the same job, closest in size first. */
export function rivalTypes(state: GameState, typeId: string): AircraftType[] {
  const type = getAircraftType(typeId);
  const size = (t: AircraftType) => (isFreighter(t) ? t.payloadT! : seatsOf(t));
  const s = size(type);
  const far = (t: AircraftType) => Math.abs(Math.log(size(t) / s)) + 0.3 * Math.abs(Math.log(t.rangeKm / type.rangeKm));
  return AIRCRAFT_TYPES.filter(
    (t) => t.manufacturer !== type.manufacturer && group(t) === group(type) && size(t) >= s * D.seatRange[0] && size(t) <= s * D.seatRange[1] && !orderBlockIn(state, t),
  ).sort((a, b) => far(a) - far(b));
}

/** The head of fleet's order proposal as a request to the makers: the head's best type of each maker, and the closest
 * type of makers the head left out (a rival at the table helps even if the head doesn't favour it). */
export function requestFromProposal(state: GameState, p: Proposal): DealRequest | null {
  const orders = (p.options?.map((o) => o.command) ?? [p.command]).flatMap((c) => (c?.type === 'OrderFleet' ? [c.payload] : []));
  const first = orders[0];
  if (!first) return null;
  const items: DealItem[] = [];
  const add = (i: DealItem) => {
    const maker = getAircraftType(i.typeId).manufacturer;
    if (items.length < D.maxMakers && !items.some((x) => getAircraftType(x.typeId).manufacturer === maker) && !orderBlockIn(state, getAircraftType(i.typeId))) items.push(i);
  };
  for (const o of orders) add({ typeId: o.typeId, cabin: o.cabin, ...(o.fit ? { fit: o.fit } : {}) });
  for (const t of rivalTypes(state, first.typeId)) add({ typeId: t.id, cabin: first.cabin });
  return { items, firm: first.firm, options: first.options, proposalId: p.id, ...(first.plans ? { plans: first.plans } : {}) };
}

// ─── What the maker can give ───────────────────────────────────────────────────

const weak = (state: GameState, airline: Airline) => ['B', 'CCC'].includes(creditView(state, airline).rating);

/** Why the maker wants the order (or doesn't), and how much of its room that opens (0…1). */
function eagerness(state: GameState, airline: Airline, type: AircraftType, c: Pick<OrderCampaign, 'id' | 'firm' | 'options'>, makers: number): { value: number; reasons: DealReason[] } {
  const r: DealReason[] = [];
  const add = (key: DealReason['key'], v: number) => Math.abs(v) > 0.004 && r.push({ key, v });
  add('size', EAGER.size * Math.min(1, (c.firm + c.options / 3) / BIG_ORDER[type.category]));
  add(makers > 1 ? 'rival' : 'alone', makers > 1 ? EAGER.rival : EAGER.alone);
  const own = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && group(getAircraftType(a.typeId)) === group(type));
  const its = own.filter((a) => getAircraftType(a.typeId).manufacturer === type.manufacturer).length;
  if (own.length && !its) add('conquest', EAGER.conquest);
  if (its > own.length / 2 && makers < 2) add('captive', EAGER.captive);
  if (toDate(state.time).getUTCMonth() >= 9) add('yearEnd', EAGER.yearEnd);
  const plenty = availability(state);
  if (plenty > 1.1) add('slump', EAGER.slump * Math.min(1, plenty - 1));
  if (backlogYears(type, yearOf(state.time)) >= 5) add('fullBook', EAGER.fullBook);
  if (weak(state, airline)) add('weakRating', EAGER.weakRating);
  const g = goodwill(airline, type.manufacturer, state.time);
  add(g >= 0 ? 'goodwill' : 'badBlood', g * EAGER.goodwill);
  const luck = (unit(`deal|${state.seed}|${type.manufacturer}|${yearOf(state.time)}`) * 2 - 1) * EAGER.luck;
  return { value: clamp(EAGER.base + luck + r.reduce((n, x) => n + x.v, 0), 0, 1), reasons: r.sort((a, b) => Math.abs(b.v) - Math.abs(a.v)) };
}

/** Skill of the airline's negotiator: the head of fleet (own, or the group's); 0 = nobody. */
const negotiator = (state: GameState, airline: Airline) => headsOf(state, airline).fleet;
const skillFactor = (state: GameState, airline: Airline) => D.noHead + D.perStar * (negotiator(state, airline)?.skill ?? 0);

/** The most months earlier a maker can offer. */
function earlierLimit(state: GameState, o: DealOffer): number {
  const wait = (o.slots[0]! - state.time) / (30.44 * DAY);
  return Math.max(0, Math.floor(Math.min(D.earlierMax, wait * D.earlierShare, wait - D.minWaitMonths)));
}
const supportLimit = (o: DealOffer) => (o.newFamily ? D.supportMax : D.supportMaxKnown);

/** The terms as they stand. */
export function termsOf(o: DealOffer): { priceUsd: number; slots: SimTime[]; pdp: number; creditUsd: number } {
  const priceUsd = Math.round((o.baseUsd * (1 - o.off)) / 10_000) * 10_000;
  return { priceUsd, slots: o.slots.map((at) => addMonths(at, -o.earlier)), pdp: o.pdp, creditUsd: Math.round((o.baseUsd * o.support) / 10_000) * 10_000 };
}

export interface OfferCost {
  /** One aircraft a year: written off with financing, fuel, maintenance, and the share of a new family's cost (USD). */
  yearUsd: number;
  perSeatUsd: number;
  fuelUsd: number;
  familyUsd: number;
}
/** What an offer costs a year: the number to compare offers of different aircraft by. */
export function offerCost(state: GameState, airline: Airline, c: OrderCampaign, o: DealOffer): OfferCost {
  const type = getAircraftType(o.typeId);
  const { priceUsd, creditUsd, pdp } = termsOf(o);
  const net = priceUsd - creditUsd;
  // Written off over its life, 5 % a year on the average money tied up, and on the payments before delivery (about a year early).
  const capital = (net * (1 - RESIDUAL_SHARE)) / USEFUL_LIFE_YEARS + net * 0.05 * 0.55 + (priceUsd * pdp * 0.06) / USEFUL_LIFE_YEARS;
  const spot = state.time < REAL_DATA_END || !state.world ? jetFuelSpot(toDate(state.time)) : state.world.fuel;
  const hours = COMPARE_HOURS[type.category];
  const fuelUsd = (type.fuelKgPerHour * hours * (spot + INTO_PLANE_USD_PER_GAL)) / KG_PER_GALLON;
  const familyUsd = newFamilyUsdYear(state, airline, o.typeId) / c.firm;
  const yearUsd = capital + fuelUsd + type.maintUsdPerBlockHour * hours + familyUsd;
  const size = isFreighter(type) ? type.payloadT! : totalSeats(o.fit?.cabin ?? standardCabin(type, o.cabin));
  return { yearUsd, perSeatUsd: yearUsd / Math.max(1, size), fuelUsd, familyUsd };
}

/** Is another maker's offer really better value than this one? */
export function rivalAhead(state: GameState, airline: Airline, c: OrderCampaign, o: DealOffer): boolean {
  const mine = offerCost(state, airline, c, o).perSeatUsd;
  return c.offers.some((x) => x !== o && offerCost(state, airline, c, x).perSeatUsd < mine * (1 - D.aheadBy));
}

/** What the head of fleet thinks a maker could still give (share of the price); a better head is closer. Null without one. */
export function roomGuess(state: GameState, airline: Airline, c: OrderCampaign, o: DealOffer): { low: number; high: number } | null {
  const head = negotiator(state, airline);
  if (!head) return null;
  if (o.mood === 'final') return { low: 0, high: 0 };
  const wide = [0.7, 0.55, 0.4, 0.25, 0.12][clamp(head.skill, 1, 5) - 1]!;
  const mid = o.room * (1 + (unit(`guess|${c.id}|${o.maker}|${c.round}|${head.id}`) * 2 - 1) * wide * 0.8);
  return { low: Math.max(0, mid * (1 - wide)), high: mid * (1 + wide) };
}

// ─── The campaign ─────────────────────────────────────────────────────────────

/** May a campaign start? */
export function dealProblem(state: GameState, airline: Airline, p: DealRequest): DealError | null {
  if (airline.campaign) return 'dealRunning';
  const last = airline.campaigns?.at(-1);
  if (last && !last.signed && state.time - last.endedAt < D.againDays * DAY) return 'dealTooSoon';
  if (![p.firm, p.options].every(Number.isInteger) || p.firm < D.minFirm || p.firm + p.options < D.minTotal || p.firm > D.maxEach || p.options < 0 || p.options > D.maxEach) return 'dealTooSmall';
  const types = p.items.map((i) => AIRCRAFT_TYPES.find((t) => t.id === i.typeId));
  if (!types.length || types.length > D.maxMakers || types.some((t) => !t) || new Set(types.map((t) => t!.manufacturer)).size !== types.length || new Set(types.map((t) => group(t!))).size > 1) return 'dealTypes';
  if (types.some((t) => orderBlockIn(state, t!))) return 'notOrderable';
  return null;
}

export function startCampaign(state: GameState, airline: Airline, p: DealRequest): DealError | null {
  const problem = dealProblem(state, airline, p);
  if (problem) return problem;
  airline.campaign = {
    id: nextId(state, 'DEAL'),
    startedAt: state.time,
    firm: p.firm,
    options: p.options,
    items: p.items,
    round: 0,
    dueAt: state.time + D.firstDays * DAY,
    offers: [],
    ...(p.byHead && negotiator(state, airline) ? { byHead: true } : {}),
    ...(p.plans ? { plans: p.plans } : {}),
  };
  // The proposal becomes the campaign.
  if (p.proposalId && airline.mgmt) airline.mgmt.proposals = airline.mgmt.proposals.filter((x) => x.id !== p.proposalId);
  return null;
}

/** The first offers arrive. */
function openOffers(state: GameState, airline: Airline, c: OrderCampaign): void {
  const items = c.items.filter((i) => !orderBlockIn(state, getAircraftType(i.typeId)));
  c.offers = items.map((i): DealOffer => {
    const type = getAircraftType(i.typeId);
    const e = eagerness(state, airline, type, c, items.length);
    const room = D.room[0] + (D.room[1] - D.room[0]) * e.value;
    return {
      ...i,
      maker: type.manufacturer,
      baseUsd: Math.round(newPriceUsd(type, c.firm + c.options, yearOf(state.time)) * launchFactor(state, type.id)),
      off: room * D.opening,
      room: room * (1 - D.opening),
      earlier: 0,
      pdp: D.pdp,
      support: 0,
      slots: deliverySlots(state, airline.id, type.id, c.firm + c.options),
      newFamily: !Object.values(state.aircraft).some((a) => a.airlineId === airline.id && ratingFamily(a.typeId) === ratingFamily(type.id)),
      weak: weak(state, airline),
      reasons: e.reasons.slice(0, 4),
      mood: 'open',
      log: [],
    };
  });
}

/** One maker answers what was asked in this round. */
function answer(state: GameState, airline: Airline, c: OrderCampaign, o: DealOffer, ask: DealAsk, press: boolean): void {
  const roll = (what: string) => unit(`deal|${state.seed}|${c.id}|${o.maker}|${c.round}|${what}`);
  const before = { off: o.off, earlier: o.earlier, pdp: o.pdp, support: o.support };
  const done = (reply: DealOffer['log'][number]['reply']) =>
    void o.log.push({ round: c.round, ask, ...(press ? { press } : {}), reply, off: o.off - before.off, earlier: o.earlier - before.earlier, pdp: o.pdp - before.pdp, support: o.support - before.support });
  if (o.mood === 'final') return done('noMore');
  if (press) {
    if (rivalAhead(state, airline, c, o)) {
      if (!o.pressed) o.room += D.pressTrue;
    } else if (roll('bluff') < D.bluffSeen) {
      o.room *= D.bluffCost;
      return done('bluff');
    } else if (!o.pressed) o.room += D.pressBluff;
    o.pressed = true;
  }
  const last = c.round >= D.rounds;
  // The last round: the best and final offer.
  const share = last ? 1 : D.give[0] + (D.give[1] - D.give[0]) * roll('give');
  const budget = o.room * Math.min(1, share * skillFactor(state, airline));
  let spent = 0;
  if (ask === 'price') {
    o.off += budget;
    spent = budget;
  } else if (ask === 'earlier') {
    const months = Math.min(earlierLimit(state, o) - o.earlier, Math.floor(budget / D.monthCost));
    if (months > 0) {
      o.earlier += months;
      spent = months * D.monthCost;
    }
  } else if (ask === 'payments') {
    const floor = o.weak ? D.pdpMinWeak : D.pdpMin;
    const steps = Math.min(Math.round((o.pdp - floor) / D.pdpStep), Math.floor(budget / D.pdpStepCost));
    if (steps > 0) {
      o.pdp = Math.round((o.pdp - steps * D.pdpStep) * 100) / 100;
      spent = steps * D.pdpStepCost;
    }
  } else {
    const more = Math.min(supportLimit(o) - o.support, budget * D.supportWorth);
    if (more > 0.0005) {
      o.support += more;
      spent = more / D.supportWorth;
    }
  }
  o.room = Math.max(0, o.room - spent);
  if (last || o.room < D.finalRoom) o.mood = 'final';
  done(spent === 0 ? 'atLimit' : o.mood === 'final' ? 'final' : 'gave');
}

export type DealAsks = Record<string, { ask: DealAsk; press?: boolean }>;

/** The airline's answer to the offers: one wish per maker, sent together. */
export function negotiate(state: GameState, airline: Airline, asks: DealAsks): DealError | null {
  const c = airline.campaign;
  if (!c) return 'noDeal';
  if (c.dueAt !== undefined || !c.offers.length) return 'dealNotNow';
  if (c.round >= D.rounds || c.offers.every((o) => o.mood === 'final')) return 'dealRounds';
  const list = Object.entries(asks);
  if (!list.length || list.some(([m, a]) => !c.offers.some((o) => o.maker === m) || !DEAL_ASKS.includes(a.ask))) return 'dealTypes';
  c.asks = Object.fromEntries(list.map(([m, a]) => [m, { ask: a.ask, ...(a.press ? { press: true } : {}) }]));
  c.dueAt = state.time + D.answerDays * DAY;
  return null;
}

/** Answers arrive. */
function answersIn(state: GameState, airline: Airline, c: OrderCampaign): void {
  c.round++;
  // Everybody answers the offers as they stood when the letters went out.
  const pressed = Object.entries(c.asks ?? {});
  const frozen: OrderCampaign = { ...c, offers: c.offers.map((o) => ({ ...o })) };
  for (const o of c.offers) {
    const a = pressed.find(([m]) => m === o.maker)?.[1];
    if (a) {
      const twin = frozen.offers.find((x) => x.maker === o.maker)!;
      const sees: OrderCampaign = { ...c, offers: frozen.offers.map((x) => (x === twin ? o : x)) };
      answer(state, airline, sees, o, a.ask, !!a.press);
    } else if (c.round >= D.rounds) o.mood = 'final';
    // While the airline talks, another customer may take the early positions.
    if (unit(`dealslot|${state.seed}|${c.id}|${o.maker}|${c.round}`) < D.slotLostChance && c.round < D.rounds) {
      o.slots = o.slots.map((at) => addMonths(at, D.slotLostMonths));
      o.slotsLost = c.round;
    }
  }
  delete c.asks;
}

/** What the head of fleet asks for when they negotiate. */
export function headAsks(state: GameState, airline: Airline, c: OrderCampaign): DealAsks {
  const head = negotiator(state, airline);
  // Little cash next to what is due before delivery: easier payments first, then the price.
  const o0 = c.offers[0];
  const tight = o0 ? airline.cash.amount < 2 * convert(money(termsOf(o0).priceUsd * o0.pdp * c.firm, 'USD'), airline.currency, state.fx).amount : false;
  return Object.fromEntries(
    c.offers
      .filter((o) => o.mood !== 'final')
      .map((o) => {
        const ask: DealAsk = c.round === 1 && tight && !o.weak ? 'payments' : c.round === 0 && o.newFamily ? 'support' : 'price';
        // Good heads only say it when it is true.
        const ahead = rivalAhead(state, airline, c, o);
        const press = ahead ? !o.pressed : (head?.skill ?? 0) < 3 && unit(`headbluff|${c.id}|${o.maker}|${c.round}`) < 0.3;
        return [o.maker, { ask, ...(press ? { press: true } : {}) }];
      }),
  );
}

/** The offer worth most to the airline: the lowest cost per seat and year. */
export function bestOffer(state: GameState, airline: Airline, c: OrderCampaign): DealOffer | undefined {
  return [...c.offers].sort((a, b) => offerCost(state, airline, c, a).perSeatUsd - offerCost(state, airline, c, b).perSeatUsd)[0];
}

function close(state: GameState, airline: Airline, c: OrderCampaign, signed?: DealOffer): void {
  if (!signed && c.offers.length) for (const o of c.offers) changeGoodwill(airline, o.maker, D.walked, state.time);
  if (signed) changeGoodwill(airline, signed.maker, D.signed, state.time);
  const t = signed ? termsOf(signed) : null;
  // Without offers yet nobody's time was wasted: nothing to remember.
  if (c.offers.length)
    airline.campaigns = [
      ...(airline.campaigns ?? []),
      {
        endedAt: state.time,
        types: c.offers.map((o) => o.typeId),
        firm: c.firm,
        options: c.options,
        ...(signed && t ? { signed: { typeId: signed.typeId, maker: signed.maker, priceUsd: t.priceUsd, savedUsd: Math.round((signed.baseUsd - t.priceUsd + t.creditUsd) * c.firm), earlier: signed.earlier } } : {}),
      },
    ].slice(-10);
  delete airline.campaign;
}

/** Ends the campaign without an order. */
export function walkAway(state: GameState, airline: Airline): DealError | null {
  if (!airline.campaign) return 'noDeal';
  close(state, airline, airline.campaign);
  return null;
}

/** Signs a maker's offer: the order at the agreed terms. */
export function signOffer(state: GameState, airline: Airline, maker: string, newRegistration: (country: string) => string, hubCountry: string) {
  const c = airline.campaign;
  if (!c) return { ok: false as const, error: 'noDeal' as const };
  const o = c.offers.find((x) => x.maker === maker);
  if (!o || c.dueAt !== undefined) return { ok: false as const, error: 'dealNotNow' as const };
  const r = orderFleet(state, airline.id, { typeId: o.typeId, cabin: o.cabin, firm: c.firm, options: c.options, terms: termsOf(o) }, newRegistration, hubCountry);
  if (r.ok) close(state, airline, c, o);
  return { ...r, campaign: c, offer: o };
}

/** Offers and answers arrive, the head of fleet negotiates, old offers run out (daily). */
export function dealsDailyStep(state: GameState): void {
  for (const airline of Object.values(state.airlines)) {
    const c = airline.campaign;
    if (!c) continue;
    if (c.dueAt !== undefined) {
      if (state.time < c.dueAt) continue;
      delete c.dueAt;
      if (!c.offers.length) openOffers(state, airline, c);
      else answersIn(state, airline, c);
      if (!c.offers.length) {
        // Every maker stopped building the types meanwhile.
        delete airline.campaign;
        continue;
      }
      c.expiresAt = state.time + D.validDays * DAY;
      const over = c.round >= D.rounds || c.offers.every((o) => o.mood === 'final');
      if (c.byHead && !over && negotiator(state, airline)) {
        negotiate(state, airline, headAsks(state, airline, c));
        continue;
      }
      postMessage(state, { airlineId: airline.id, kind: over ? 'dealFinal' : c.round ? 'dealAnswers' : 'dealOffers', level: 'info', params: { count: c.offers.length, makers: c.offers.map((o) => o.maker).join(', '), round: c.round } });
    } else if (c.expiresAt !== undefined && state.time >= c.expiresAt) {
      close(state, airline, c);
      postMessage(state, { airlineId: airline.id, kind: 'dealExpired', level: 'caution', params: { count: c.firm } });
    }
  }
}
