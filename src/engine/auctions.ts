// Used-aircraft auctions (2026-12-30). Failed airlines' own aircraft are sold in the room: a first offer, then rounds in
// which everybody sees the highest bid. Lessors and airlines renewing their fleets collect secret bids until a date.
// Aircraft are sold as they stand: a paid inspection shows what needs repair, otherwise the buyer finds out. The player can
// also sell this way. Everything random comes from stable hashes: loading and trying again changes nothing.
import { AUCTIONS as A, BREAKERS, FINDINGS, type Finding } from '../data/auctions';
import { getAircraftType, isFreighter } from '../data/aircraft';
import { ratingFamily } from '../data/crews';
import { marketValueUsd, newPriceUsd, partsValueUsd } from '../data/factory';
import { book, nextId, postMessage } from './core';
import { bookPnl, disposeAircraft, receiveUsed } from './fleet';
import { unit } from './hash';
import { adoptCabin } from './layouts';
import { headsOf } from './managers';
import { sampleSale } from './market';
import { availability, priceFactor } from './marketCycle';
import { convert, money } from './money';
import { priceLevelAt } from './era';
import type { RealAirline } from './realAirlines';
import { withFleet, type Cohort } from './rivalFleets';
import type { Aircraft, AircraftPlan, Airline, AuctionLot, AuctionResult, AuctionRoom, CabinLayout, GameState } from './state';
import { MINUTES_PER_DAY, nextMonday, startOfDay, startOfMonth, yearOf, type SimTime } from './time';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
export type AuctionError = 'auctionGone' | 'auctionBidLow' | 'auctionNotOpen' | 'auctionInspected' | 'auctionTooLate' | 'auctionTooSoon' | 'auctionReserve' | 'insufficientCash' | 'notOwned' | 'notDelivered' | 'aircraftPledged' | 'aircraftUnknown';

const between = ([lo, hi]: readonly [number, number], u: number) => lo + (hi - lo) * u;
/** Prices as people say them, in steps the screen shows exactly (US$ 0.1 m from a million on). */
export function roundUsd(usd: number): number {
  const s = usd >= 100e6 ? 1e6 : usd >= 20e6 ? 500_000 : usd >= 1e6 ? 100_000 : 10_000;
  return Math.max(s, Math.round(usd / s) * s);
}

export const lotsOf = (state: GameState): AuctionLot[] => state.market.auctions ?? [];
const lotById = (state: GameState, id: string) => lotsOf(state).find((l) => l.id === id);
/** The auction is on: the room is open. */
export const isLive = (lot: AuctionLot, time: SimTime): boolean => lot.kind === 'open' && time >= lot.closesAt;
export const liveUntil = (lot: AuctionLot): SimTime => lot.closesAt + A.liveDays * DAY;
/** The player knows the condition. */
export const inspected = (lot: AuctionLot, time: SimTime): boolean => !!lot.own || (lot.inspectAt !== undefined && time >= lot.inspectAt);

/** What the aircraft of a sale would cost on the normal market, in good order (USD, all together). */
export function lotMarketUsd(state: GameState, lot: Pick<AuctionLot, 'typeId' | 'builtYear' | 'count'>): number {
  const year = yearOf(state.time);
  return marketValueUsd(getAircraftType(lot.typeId), Math.max(0, year - lot.builtYear), year) * priceFactor(availability(state)) * lot.count;
}

export interface LotCondition {
  findings: { key: Finding; usd: number }[];
  /** Repairs for all aircraft together (USD). */
  repairUsd: number;
  /** Its heavy check was just done. */
  fresh: boolean;
  extraDays: number;
}
/** The true condition. Only to be shown to a player who had it inspected (or owns the aircraft now). */
export function conditionOf(state: GameState, lot: AuctionLot): LotCondition {
  if (lot.own) return { findings: [], repairUsd: 0, fresh: false, extraDays: 0 };
  const roll = (what: string) => unit(`lot|${state.seed}|${lot.id}|${what}`);
  const how = roll('state');
  if (how < A.clean) return { findings: [], repairUsd: 0, fresh: false, extraDays: 0 };
  if (how < A.clean + A.fresh) return { findings: [], repairUsd: 0, fresh: true, extraDays: 0 };
  const type = getAircraftType(lot.typeId);
  const year = yearOf(lot.listedAt);
  const first = FINDINGS[Math.floor(roll('first') * FINDINGS.length)]!;
  const rest = FINDINGS.filter((f) => f !== first);
  const keys = roll('second') < A.second ? [first, rest[Math.floor(roll('other') * rest.length)]!] : [first];
  const most = (marketValueUsd(type, Math.max(0, year - lot.builtYear), year) * A.repairMost) / keys.length;
  const findings = keys.map((key) => ({ key, usd: roundUsd(Math.min(most, newPriceUsd(type, 1, year) * between(A.repair[key], roll(key))) * lot.count) }));
  return { findings, repairUsd: findings.reduce((n, f) => n + f.usd, 0), fresh: false, extraDays: keys.length * A.repairDays };
}

/** What it is worth as it stands. */
const worthUsd = (state: GameState, lot: AuctionLot, know = 1): number => {
  const c = conditionOf(state, lot);
  const value = lotMarketUsd(state, lot) * (1 + (c.fresh ? A.freshWorth : 0));
  return Math.max(partsUsd(state, lot), value - c.repairUsd * know);
};
const partsUsd = (state: GameState, lot: AuctionLot) => partsValueUsd(getAircraftType(lot.typeId), yearOf(state.time)) * lot.count;

/** The highest price the head of fleet recommends (null without a head). Uninspected: the usual repairs are taken off. */
export function adviceUsd(state: GameState, airline: Airline, lot: AuctionLot): number | null {
  const head = headsOf(state, airline).fleet;
  if (!head) return null;
  const market = lotMarketUsd(state, lot);
  const worth = inspected(lot, state.time) ? worthUsd(state, lot) : market * (1 - A.repairUsual);
  const off = (unit(`advice|${lot.id}|${head.id}`) * 2 - 1) * A.adviseError * (6 - head.skill);
  return Math.max(minBidUsd(lot), roundUsd(Math.min(market, worth * A.advise * (1 + off))));
}

export const inspectionUsd = (state: GameState, lot: AuctionLot): number =>
  Math.round((A.inspectUsd[getAircraftType(lot.typeId).category] * (1 + (lot.count - 1) / 2) * priceLevelAt(state.time)) / 1000) * 1000;

/** One raise in the room. */
export const stepUsd = (lot: AuctionLot): number => (lot.floorUsd >= 100e6 ? Math.round((lot.floorUsd * A.step) / 1e6) * 1e6 : Math.max(100_000, Math.round((lot.floorUsd * A.step) / 100_000) * 100_000));
/** The lowest bid that counts now. */
export const minBidUsd = (lot: AuctionLot): number => (lot.room ? lot.room.priceUsd + stepUsd(lot) : lot.kind === 'open' ? lot.floorUsd + stepUsd(lot) : lot.floorUsd);

// ─── New sales ────────────────────────────────────────────────────────────────

const lotSize = (u: number) => A.lotSizes.find(([p]) => u < p)?.[1] ?? 1;

function addLot(state: GameState, key: string, p: Pick<AuctionLot, 'kind' | 'why' | 'closesAt'> & { seller?: string; typeId?: string; builtYear?: number; count: number }): AuctionLot | null {
  const s = sampleSale(state, `auction|${key}`, p.typeId);
  if (!s) return null;
  const roll = (what: string) => unit(`lot|${state.seed}|${key}|${what}`);
  const lot: AuctionLot = {
    id: `AU-${key}`,
    kind: p.kind,
    why: p.why,
    seller: p.seller ?? s.seller,
    typeId: s.typeId,
    count: p.count,
    builtYear: p.builtYear ?? s.builtYear,
    seats: s.seats,
    cabin: s.cabin,
    floorUsd: 0,
    deliveryDays: s.deliveryDays,
    listedAt: state.time,
    closesAt: p.closesAt,
  };
  if (lotMarketUsd(state, { ...lot, count: 1 }) < A.minValueUsd) return null;
  lot.floorUsd = roundUsd(worthUsd(state, lot, 0.8) * between(A.floor, roll('floor')));
  (state.market.auctions ??= []).push(lot);
  return lot;
}

/** Airlines in this game that fly the type, biggest users first (stable order). */
function operators(state: GameState, world: EngineWorld, typeId: string, min = 3): RealAirline[] {
  const out: [RealAirline, number][] = [];
  for (const a of world.realAirlines?.byId.values() ?? []) {
    const status = state.ai.airlines[a.id]?.status;
    if (a.startup || (status !== undefined && status !== 'active')) continue;
    const n = withFleet(state.ai, a).fleet.find((f) => f.type === typeId)?.inService ?? 0;
    if (n >= min) out.push([a, n]);
  }
  return out.sort((x, y) => y[1] - x[1] || x[0].id.localeCompare(y[0].id)).map(([a]) => a);
}

/** The month's secret-bid sales by lessors and airlines. */
function monthlySales(state: GameState, world: EngineWorld): void {
  const month = startOfMonth(state.time);
  const wanted = A.perMonth * availability(state) ** 0.7;
  const u = unit(`auctions|${state.seed}|${month}`);
  // 0, 1, 2 or 3, on average the wanted number (Poisson).
  let n = 0;
  for (let p = Math.exp(-wanted), sum = p; u > sum && n < 3; ) {
    n++;
    p *= wanted / n;
    sum += p;
  }
  for (let i = 0; i < n && lotsOf(state).length < A.maxOpen; i++) {
    const key = `${month}-${i}`;
    const roll = (what: string) => unit(`sale|${state.seed}|${key}|${what}`);
    const closesAt = startOfDay(state.time) + Math.round(between(A.sealedDays, roll('days'))) * DAY;
    const lot = addLot(state, key, { kind: 'sealed', why: 'lessor', closesAt, count: Math.min(2, lotSize(roll('count'))) });
    // Nearly half of them come from an airline that flies the type and renews its fleet.
    if (!lot || roll('who') > 0.45 || yearOf(state.time) - lot.builtYear < 8) continue;
    const users = operators(state, world, lot.typeId, 5);
    const seller = users[Math.floor(roll('seller') * Math.min(12, users.length))];
    if (seller) Object.assign(lot, { why: 'airline', seller: seller.name });
  }
}

/**
 * An airline closed (or gives up aircraft in court): the aircraft it owned come to auction some weeks later, a few at a
 * time; leased ones went back to their lessors. `gone`: what it had.
 */
export function auctionFleet(state: GameState, airline: { id: string; name: string }, gone: readonly Cohort[], why: 'failed' | 'court'): number {
  const total = gone.reduce((n, c) => n + c[2], 0);
  if (total < A.minFleet || !Object.values(state.airlines).some((a) => a.controller === 'human')) return 0;
  const roll = (what: string) => unit(`failed|${state.seed}|${airline.id}|${what}`);
  let left = Math.max(1, Math.round(total * between(A.ownedShare, roll('owned'))));
  const closesAt = nextMonday(state.time + Math.round(between(A.failedDays, roll('days'))) * DAY);
  // Mostly older aircraft (young ones are leased or financed), drawn by how many there are.
  const pool = gone.filter(([t]) => !isFreighter(getAircraftType(t))).map(([t, built, n]) => ({ t, built, n }));
  let made = 0;
  let planes = 0;
  const most = why === 'court' ? 2 : A.lotsPerAirline;
  for (let i = 0; i < most * 2 && made < most && left > 0 && lotsOf(state).length < A.maxOpen; i++) {
    const sum = pool.reduce((n, c) => n + c.n, 0);
    if (!sum) break;
    let at = roll(`pick${i}`) * sum;
    const c = pool.find((x) => (at -= x.n) < 0) ?? pool.at(-1)!;
    const count = Math.min(left, c.n, lotSize(roll(`count${i}`)));
    c.n -= count;
    if (!addLot(state, `${airline.id}-${Math.floor(state.time / DAY)}-${i}`, { kind: 'open', why, seller: airline.name, typeId: c.t, builtYear: c.built, count, closesAt })) {
      c.n = 0;
      continue;
    }
    left -= count;
    planes += count;
    made++;
  }
  // World news; what suits the airline is pointed out by its head of fleet.
  if (made) postMessage(state, { airlineId: null, kind: 'auctionAnnounced', level: 'info', params: { airline: airline.name, count: planes, at: closesAt, why } });
  return made;
}

/** The fleet of an airline as cohorts, with modelled build years where the game keeps none. */
export function cohortsOf(state: GameState, airline: RealAirline): Cohort[] {
  const known = state.ai.fleets?.[airline.id]?.fleet;
  return known?.length ? known.map((c) => [...c]) : linesToCohorts(state, airline.id, airline.fleet);
}
export function linesToCohorts(state: GameState, id: string, lines: readonly { type: string; inService: number }[]): Cohort[] {
  const year = yearOf(state.time);
  return lines.filter((l) => l.inService > 0).map((l) => {
    const type = getAircraftType(l.type);
    const built = year - Math.round(between([5, 18], unit(`built|${id}|${l.type}`)));
    return [l.type, Math.min(type.built[1] ?? year - 1, Math.max(type.built[0], built)), l.inService];
  });
}

// ─── Bidders ──────────────────────────────────────────────────────────────────

/** Who else bids, and how far each would go (secret). The first one made the first offer. */
function biddersFor(state: GameState, world: EngineWorld, lot: AuctionLot): AuctionRoom['bidders'] {
  const roll = (what: string) => unit(`bidder|${state.seed}|${lot.id}|${what}`);
  const avail = availability(state);
  const n = Math.max(1, Math.round(between(A.bidders, roll('n')) + (avail < 0.8 ? 1 : 0) - (avail > 1.4 ? 1.5 : 0) - (lot.count > 2 ? 1 : 0)));
  const worth = worthUsd(state, lot, A.bidderKnows);
  const year = yearOf(state.time);
  const users = operators(state, world, lot.typeId).filter((a) => a.name !== lot.seller).slice(0, 30);
  const lessor = (i: number) => sampleSale(state, `bidder|${lot.id}|${i}`)?.seller ?? 'AAR';
  const out: AuctionRoom['bidders'] = [];
  for (let i = 0; i < n; i++) {
    const limit = worth * (A.bidder.mid + (roll(`a${i}`) + roll(`b${i}`) - 1) * A.bidder.spread);
    const airline = roll(`k${i}`) < 0.55 ? users[Math.floor(roll(`u${i}`) * users.length)] : undefined;
    const b = { name: airline?.name ?? lessor(i), kind: airline ? ('airline' as const) : ('lessor' as const), limitUsd: limit };
    if (b.name === lot.seller || out.some((x) => x.name === b.name)) continue;
    out.push(b);
  }
  // Somebody always wants the parts of an old aircraft.
  const breaker = BREAKERS.filter((b) => year >= b.from)[Math.floor(roll('breaker') * BREAKERS.filter((b) => year >= b.from).length)];
  if (breaker && (year - lot.builtYear >= 15 || !out.length) && !out.some((x) => x.name === breaker.name)) out.push({ name: breaker.name, kind: 'breaker', limitUsd: partsUsd(state, lot) * between([0.85, 1.1], roll('parts')) });
  if (lot.kind === 'open') {
    // Whoever made the first offer can pay it.
    out.sort((x, y) => y.limitUsd - x.limitUsd);
    const i = Math.floor(roll('first') * Math.min(3, out.length));
    if (out.length) out.unshift(...out.splice(i, 1));
    if (out[0]) out[0].limitUsd = Math.max(out[0].limitUsd, lot.floorUsd);
  }
  return out;
}

// ─── The room ─────────────────────────────────────────────────────────────────

export type RoomAction = 'bid' | 'jump' | 'watch' | 'leave';

function openRoom(state: GameState, world: EngineWorld, lot: AuctionLot): AuctionRoom {
  if (!lot.room) {
    const bidders = biddersFor(state, world, lot);
    lot.room = { priceUsd: lot.floorUsd, leader: bidders[0]!.name, bidders, round: 0, log: [{ who: bidders[0]!.name, usd: lot.floorUsd }] };
  }
  return lot.room;
}

/** The others' turn: whoever can't go higher leaves; one of the rest raises. False: nobody did. */
function othersRaise(state: GameState, lot: AuctionLot, room: AuctionRoom, scared = false): boolean {
  const step = stepUsd(lot);
  const roll = (what: string) => unit(`room|${state.seed}|${lot.id}|${room.round}|${what}`);
  for (const b of room.bidders) {
    if (b.out || b.name === room.leader) continue;
    if (scared) b.limitUsd *= 1 - A.jumpScare;
    if (b.limitUsd < room.priceUsd + step) {
      b.out = true;
      room.log.push({ who: b.name, usd: 0, out: true });
    }
  }
  const able = room.bidders.filter((b) => !b.out && b.name !== room.leader);
  const next = able[Math.floor(roll('who') * able.length)];
  if (!next) return false;
  const two = roll('two') < 0.25 && next.limitUsd >= room.priceUsd + 2 * step;
  room.priceUsd += (two ? 2 : 1) * step;
  room.leader = next.name;
  room.log.push({ who: next.name, usd: room.priceUsd });
  return true;
}

/** One turn of the player in the room. True: the hammer fell. */
function turn(state: GameState, lot: AuctionLot, room: AuctionRoom, action: RoomAction): boolean {
  room.round++;
  const steps = action === 'bid' ? 1 : action === 'jump' ? A.jumpSteps : 0;
  if (steps) {
    room.priceUsd += steps * stepUsd(lot);
    room.leader = null;
    room.log.push({ who: null, usd: room.priceUsd });
    return !othersRaise(state, lot, room, action === 'jump');
  }
  if (action === 'watch') return !othersRaise(state, lot, room);
  while (othersRaise(state, lot, room)) room.round++;
  return true;
}

/** Bids for the player up to a limit. */
function bidUpTo(state: GameState, lot: AuctionLot, room: AuctionRoom, limitUsd: number): void {
  while (room.priceUsd + stepUsd(lot) <= limitUsd) if (turn(state, lot, room, 'bid')) return;
  turn(state, lot, room, 'leave');
}

// ─── The end of a sale ────────────────────────────────────────────────────────

function finish(state: GameState, lot: AuctionLot, r: Pick<AuctionResult, 'winner' | 'usd'> & Partial<AuctionResult>): void {
  state.market.auctions = lotsOf(state).filter((l) => l !== lot);
  // Kept: what the player had to do with, and failed airlines' auctions.
  if (r.yourUsd === undefined && !lot.watch && !lot.own && lot.kind === 'sealed') return;
  state.market.auctionResults = [
    ...(state.market.auctionResults ?? []),
    { at: state.time, lotId: lot.id, kind: lot.kind, why: lot.why, seller: lot.seller, typeId: lot.typeId, count: lot.count, builtYear: lot.builtYear, ...r },
  ].slice(-12);
}

function refund(state: GameState, lot: AuctionLot): void {
  if (lot.bid?.depositUsd) book(state, lot.bid.airlineId, 'depositBack', money(lot.bid.depositUsd, 'USD'));
}

export type Hire = { newRegistration: (country: string) => string; arrived: (airlineId: string, aircraftId: string) => void };

/** The player's airline gets the aircraft: it pays, and finds out what nobody had looked at. */
function win(state: GameState, world: EngineWorld, lot: AuctionLot, airline: Airline, usd: number, nextUsd: number | undefined, hire: Hire): string[] {
  const c = conditionOf(state, lot);
  const knew = inspected(lot, state.time);
  const country = world.airportById.get(airline.hubId)?.country ?? 'XX';
  const ids: string[] = [];
  for (let i = 0; i < lot.count; i++) {
    // Repairs are part of what the aircraft costs (written off with it).
    const id = receiveUsed(state, airline, { ...lot, id: `${lot.id}-${i}`, deliveryDays: lot.deliveryDays + c.extraDays }, (usd + c.repairUsd) / lot.count, hire.newRegistration, country, true);
    const a = state.aircraft[id]!;
    if (c.fresh && a.maint) a.maint = { ...a.maint, c: { at: state.time, fh: a.maint.fh }, d: { at: state.time, fh: a.maint.fh } };
    ids.push(id);
  }
  const { plan, fit } = lot.bid?.airlineId === airline.id ? lot.bid : { plan: undefined, fit: undefined };
  const first = state.aircraft[ids[0]!]!;
  if (fit) adoptCabin(state, airline, first, fit);
  if (plan) first.plan = plan;
  finish(state, lot, { winner: airline.name, usd, yourUsd: usd, won: true, ...(nextUsd ? { nextUsd } : {}) });
  const local = (v: number) => Math.round(convert(money(v, 'USD'), airline.currency, state.fx).amount);
  postMessage(state, {
    airlineId: airline.id, kind: 'auctionWon', level: c.repairUsd > 0 && !knew ? 'caution' : 'info',
    params: { type: getAircraftType(lot.typeId).name, count: lot.count, seller: lot.seller, amount: local(usd), repair: local(c.repairUsd), currency: airline.currency, findings: c.findings.map((f) => f.key).join(','), knew: knew ? 1 : 0, at: first.deliveryAt },
  });
  for (const id of ids) hire.arrived(airline.id, id);
  return ids;
}

function lost(state: GameState, lot: AuctionLot, airlineId: string, yourUsd: number, winner: string | null, usd: number): void {
  const airline = state.airlines[airlineId];
  finish(state, lot, { winner, usd, yourUsd });
  if (!airline) return;
  const local = (v: number) => Math.round(convert(money(v, 'USD'), airline.currency, state.fx).amount);
  postMessage(state, { airlineId, kind: 'auctionLost', level: 'info', params: { type: getAircraftType(lot.typeId).name, count: lot.count, winner: winner ?? '', amount: local(usd), yours: local(yourUsd), currency: airline.currency } });
}

/** The highest bid of the player in the room's log. */
const yourBest = (room: AuctionRoom) => Math.max(0, ...room.log.filter((l) => l.who === null).map((l) => l.usd));

/** The hammer fell. */
function hammer(state: GameState, world: EngineWorld, lot: AuctionLot, room: AuctionRoom, airlineId: string | undefined, hire: Hire): string[] {
  const airline = airlineId ? state.airlines[airlineId] : undefined;
  if (room.leader === null && airline) {
    const others = room.log.filter((l) => l.who !== null && !l.out).at(-1);
    refund(state, lot);
    return win(state, world, lot, airline, room.priceUsd, others?.usd, hire);
  }
  refund(state, lot);
  const mine = yourBest(room);
  if (airline && (mine || lot.bid)) lost(state, lot, airline.id, mine || lot.bid!.usd, room.leader, room.priceUsd);
  else finish(state, lot, { winner: room.leader, usd: room.priceUsd });
  return [];
}

/** Secret bids are opened. */
function openBids(state: GameState, world: EngineWorld, lot: AuctionLot, hire: Hire): void {
  const bids = biddersFor(state, world, lot)
    .map((b, i) => ({ name: b.name, usd: roundUsd(b.limitUsd * between(A.shade, unit(`shade|${lot.id}|${i}`))) }))
    .filter((b) => b.usd >= lot.floorUsd)
    .sort((x, y) => y.usd - x.usd);
  const best = bids[0];
  if (lot.own) return sold(state, world, lot, best);
  const bid = lot.bid;
  const airline = bid && state.airlines[bid.airlineId];
  if (!bid || !airline) return finish(state, lot, { winner: best?.name ?? null, usd: best?.usd ?? 0 });
  if (best && best.usd >= bid.usd) {
    refund(state, lot);
    return lost(state, lot, airline.id, bid.usd, best.name, best.usd);
  }
  // Won, but the money isn't there any more: the deposit is gone.
  const rest = convert(money(bid.usd - bid.depositUsd, 'USD'), airline.currency, state.fx).amount;
  if (airline.cash.amount < rest) {
    const gone = convert(money(bid.depositUsd, 'USD'), airline.currency, state.fx).amount;
    bookPnl(state, airline.id, 'disposals', gone);
    finish(state, lot, { winner: best?.name ?? null, usd: best?.usd ?? 0, yourUsd: bid.usd });
    postMessage(state, { airlineId: airline.id, kind: 'auctionDefault', level: 'warning', params: { type: getAircraftType(lot.typeId).name, amount: Math.round(gone), currency: airline.currency } });
    return;
  }
  refund(state, lot);
  win(state, world, lot, airline, bid.usd, best?.usd, hire);
}

/** The player's own aircraft: sold to the highest bidder, or nobody paid the minimum. */
function sold(state: GameState, world: EngineWorld, lot: AuctionLot, best?: { name: string; usd: number }): void {
  const { airlineId, aircraftId } = lot.own!;
  const airline = state.airlines[airlineId];
  const a = state.aircraft[aircraftId];
  if (!airline || !a || a.airlineId !== airlineId) return finish(state, lot, { winner: null, usd: 0 });
  const params = { type: getAircraftType(a.typeId).name, registration: a.registration, currency: airline.currency };
  // Nobody bid enough, or it secures a loan by now.
  if (!best || airline.loans?.some((l) => l.aircraftId === aircraftId)) {
    a.auctionedAt = state.time;
    finish(state, lot, { winner: null, usd: 0 });
    postMessage(state, { airlineId, kind: 'auctionUnsold', level: 'caution', params });
    return;
  }
  const net = Math.round(best.usd * (1 - A.sellFee));
  if (!disposeAircraft(state, world, airlineId, aircraftId, 'sell', net).ok) {
    // In a check or a refit: the bidders wait a week.
    lot.closesAt += 7 * DAY;
    return;
  }
  finish(state, lot, { winner: best.name, usd: best.usd });
  postMessage(state, { airlineId, kind: 'auctionSold', level: 'info', params: { ...params, winner: best.name, amount: Math.round(convert(money(net, 'USD'), airline.currency, state.fx).amount) } });
}

// ─── What the player can do ───────────────────────────────────────────────────

const canPay = (state: GameState, airline: Airline, usd: number) => airline.cash.amount >= convert(money(usd, 'USD'), airline.currency, state.fx).amount;

export function watchLot(state: GameState, lotId: string, on: boolean): AuctionError | null {
  const lot = lotById(state, lotId);
  if (!lot) return 'auctionGone';
  if (on) lot.watch = true;
  else delete lot.watch;
  return null;
}

export function inspectLot(state: GameState, airline: Airline, lotId: string): AuctionError | null {
  const lot = lotById(state, lotId);
  if (!lot || lot.own) return 'auctionGone';
  if (lot.inspectAt !== undefined) return 'auctionInspected';
  if (state.time + A.inspectDays * DAY > lot.closesAt) return 'auctionTooLate';
  const usd = inspectionUsd(state, lot);
  if (!canPay(state, airline, usd)) return 'insufficientCash';
  const paid = -book(state, airline.id, 'inspection', money(-usd, 'USD')).amount;
  bookPnl(state, airline.id, 'maintenance', paid);
  lot.inspectAt = startOfDay(state.time) + A.inspectDays * DAY;
  lot.watch = true;
  return null;
}

/** A secret bid, or the most to be bid for the airline in the room; 0 takes it back. */
export function placeAuctionBid(state: GameState, airline: Airline, lotId: string, usd: number, extra: { plan?: AircraftPlan; fit?: { name: string; cabin: CabinLayout } } = {}): AuctionError | null {
  const lot = lotById(state, lotId);
  if (!lot || lot.own) return 'auctionGone';
  if (isLive(lot, state.time) || state.time >= lot.closesAt) return 'auctionNotOpen';
  if (usd <= 0) {
    refund(state, lot);
    delete lot.bid;
    return null;
  }
  if (!Number.isFinite(usd) || usd < minBidUsd(lot)) return 'auctionBidLow';
  const back = lot.bid?.airlineId === airline.id ? lot.bid.depositUsd : 0;
  if (!canPay(state, airline, usd - back)) return 'insufficientCash';
  refund(state, lot);
  const depositUsd = Math.round(usd * A.deposit);
  book(state, airline.id, 'leaseDeposit', money(-depositUsd, 'USD'));
  const plan = extra.plan ?? (lot.bid?.airlineId === airline.id ? lot.bid.plan : undefined);
  const fit = extra.fit ?? (lot.bid?.airlineId === airline.id ? lot.bid.fit : undefined);
  lot.bid = { airlineId: airline.id, usd: Math.round(usd), depositUsd, ...(plan ? { plan } : {}), ...(fit ? { fit } : {}) };
  lot.watch = true;
  return null;
}

/** A turn in the room; returns the aircraft won, if the hammer fell for the player. */
export function roomTurn(state: GameState, world: EngineWorld, airline: Airline, lotId: string, action: RoomAction, hire: Hire): AuctionError | { ids: string[] } {
  const lot = lotById(state, lotId);
  if (!lot) return 'auctionGone';
  if (!isLive(lot, state.time)) return 'auctionNotOpen';
  const room = openRoom(state, world, lot);
  const steps = action === 'bid' ? 1 : action === 'jump' ? A.jumpSteps : 0;
  if (steps && !canPay(state, airline, room.priceUsd + steps * stepUsd(lot))) return 'insufficientCash';
  return { ids: turn(state, lot, room, action) ? hammer(state, world, lot, room, airline.id, hire) : [] };
}

/** May this aircraft be put up for auction? */
export function sellProblem(state: GameState, airline: Airline, a: Aircraft | undefined): AuctionError | null {
  if (!a || a.airlineId !== airline.id) return 'aircraftUnknown';
  if (!a.owned) return 'notOwned';
  if (a.status !== 'active' || a.conversion) return 'notDelivered';
  if (airline.loans?.some((l) => l.aircraftId === a.id)) return 'aircraftPledged';
  if (state.time - a.owned.boughtAt < A.sellAfterDays * DAY || state.time - (a.auctionedAt ?? -Infinity) < A.sellAgainDays * DAY) return 'auctionTooSoon';
  return null;
}

/** Puts an own aircraft up for auction with a minimum price; it flies on until the bids are opened. */
export function sellAtAuction(state: GameState, airline: Airline, aircraftId: string, reserveUsd: number): AuctionError | null {
  const a = state.aircraft[aircraftId];
  const problem = sellProblem(state, airline, a);
  if (problem) return problem;
  if (lotsOf(state).some((l) => l.own?.aircraftId === aircraftId)) return 'auctionTooSoon';
  const value = lotMarketUsd(state, { typeId: a!.typeId, builtYear: a!.builtYear, count: 1 });
  if (!Number.isFinite(reserveUsd) || reserveUsd < partsValueUsd(getAircraftType(a!.typeId), yearOf(state.time)) * 0.8 || reserveUsd > value * 2) return 'auctionReserve';
  (state.market.auctions ??= []).push({
    id: nextId(state, 'AUO'), kind: 'sealed', why: 'own', seller: airline.name, typeId: a!.typeId, count: 1, builtYear: a!.builtYear, seats: a!.seats, cabin: a!.cabin,
    floorUsd: roundUsd(reserveUsd), deliveryDays: 0, listedAt: state.time, closesAt: startOfDay(state.time) + A.sellDays * DAY, watch: true, own: { airlineId: airline.id, aircraftId },
  });
  return null;
}

export function withdrawSale(state: GameState, airline: Airline, lotId: string): AuctionError | null {
  const lot = lotById(state, lotId);
  if (!lot?.own || lot.own.airlineId !== airline.id) return 'auctionGone';
  const a = state.aircraft[lot.own.aircraftId];
  if (a) a.auctionedAt = state.time;
  state.market.auctions = lotsOf(state).filter((l) => l !== lot);
  return null;
}

/** Does the airline already fly this family (crews, spares)? */
export const fitsFleet = (state: GameState, airline: Airline, typeId: string): boolean =>
  Object.values(state.aircraft).some((a) => a.airlineId === airline.id && ratingFamily(a.typeId) === ratingFamily(typeId));

/** The head of fleet points out a sale that would suit the airline: one a month at most, the best of the new ones. */
function hint(state: GameState, roots: Airline[]): void {
  const fresh = lotsOf(state).filter((l) => !l.hinted && !l.own && !l.watch);
  if (!fresh.length) return;
  for (const l of fresh) l.hinted = true;
  for (const a of roots) {
    if (!headsOf(state, a).fleet || state.time - (state.messages.filter((m) => m.kind === 'auctionHint' && m.airlineId === a.id).at(-1)?.at ?? -Infinity) < 28 * DAY) continue;
    const fits = fresh.filter((l) => fitsFleet(state, a, l.typeId) && canPay(state, a, l.floorUsd * 1.2));
    const lot = fits.sort((x, y) => x.floorUsd / lotMarketUsd(state, x) - y.floorUsd / lotMarketUsd(state, y))[0];
    if (lot) postMessage(state, { airlineId: a.id, kind: 'auctionHint', level: 'info', params: { type: getAircraftType(lot.typeId).name, count: lot.count, seller: lot.seller, built: lot.builtYear, at: lot.closesAt } });
  }
}

// ─── Every day ────────────────────────────────────────────────────────────────

export function auctionsDailyStep(state: GameState, world: EngineWorld, hire: Hire): void {
  if (state.time === startOfMonth(state.time) || !state.market.auctions) monthlySales(state, world);
  state.market.auctions ??= [];
  const roots = Object.values(state.airlines).filter((a) => a.controller === 'human');
  // One hint a month is enough, about the biggest saving against the usual price.
  hint(state, roots);
  for (const lot of [...lotsOf(state)]) {
    const type = getAircraftType(lot.typeId);
    if (lot.inspectAt === state.time) {
      const to = lot.bid?.airlineId ?? roots.find((x) => !x.parentId)?.id;
      const c = conditionOf(state, lot);
      if (to) postMessage(state, { airlineId: to, kind: 'inspectionReady', level: c.repairUsd ? 'caution' : 'info', params: { type: type.name, seller: lot.seller, findings: c.findings.map((f) => f.key).join(','), fresh: c.fresh ? 1 : 0, usd: c.repairUsd } });
    }
    if (state.time < lot.closesAt) continue;
    if (lot.kind === 'sealed') {
      openBids(state, world, lot, hire);
      continue;
    }
    if (!lot.room && !lot.bid && lot.watch) {
      const to = roots.find((x) => !x.parentId)?.id;
      if (to) postMessage(state, { airlineId: to, kind: 'auctionToday', level: 'info', params: { type: type.name, count: lot.count, seller: lot.seller } });
    }
    const first = !lot.room;
    const room = openRoom(state, world, lot);
    const bid = lot.bid;
    const airline = bid && state.airlines[bid.airlineId];
    if (bid && airline && first) {
      // Somebody bids for the airline, up to the limit and what is in the bank.
      const cash = convert(airline.cash, 'USD', state.fx).amount + bid.depositUsd;
      bidUpTo(state, lot, room, Math.min(bid.usd, cash));
      hammer(state, world, lot, room, airline.id, hire);
    } else if (!lot.watch || state.time >= liveUntil(lot)) {
      turn(state, lot, room, 'leave');
      const who = roots.find((x) => !x.parentId)?.id;
      hammer(state, world, lot, room, yourBest(room) ? who : undefined, hire);
    }
  }
}
