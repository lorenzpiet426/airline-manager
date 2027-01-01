// Leasing out your own aircraft (2027-01-01): offer an aircraft, compare airlines' offers, sign for years. A leased-out
// aircraft leaves the fleet completely (`Airline.leasedOut` holds it): no flights, crews or checks, only rent, its loss in value
// and the risk. At the end, or when the airline fails, it comes back through the usual delivery.
import { getAircraftType, isFreighter } from '../data/aircraft';
import { ratingFamily } from '../data/crews';
import { LEASE_OUT as L, LEASE_YEARS, NO_LEASES, RENT_LEVELS, type LeaseYears, type RentLevel } from '../data/leaseOut';
import { acmiContractOf } from './charter';
import { book, nextId, postMessage, schedule } from './core';
import { priceLevelAt } from './era';
import { aircraftMarketValueUsd, ageOf, bookPnl, bookValue, dailyDepreciation, removeAircraft } from './fleet';
import { unit } from './hash';
import { typicalRentUsd } from './market';
import { availability, rentFactor } from './marketCycle';
import { convert, money } from './money';
import type { RealAirline } from './realAirlines';
import { finances } from './rivalFailures';
import { withFleet } from './rivalFleets';
import type { Aircraft, Airline, GameState } from './state';
import { addMonths, daysInMonth, MINUTES_PER_DAY, startOfDay, toDate, yearOf, type SimTime } from './time';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;

export interface LesseeOffer {
  id: string;
  lessee: string;
  name: string;
  country: string;
  rentUsd: number;
  years: number;
  /** Deposit in months of rent. */
  deposit: number;
  until: SimTime;
  /** How much more it would pay, as a share of the rent (secret: never show it). */
  room: number;
  asked: number;
  answer?: 'yes' | 'no' | 'gone';
}
export interface LeaseAd {
  aircraftId: string;
  since: SimTime;
  rent: RentLevel;
  years: LeaseYears;
  offers: LesseeOffer[];
}
export interface LeasedOut {
  id: string;
  /** The aircraft itself, kept here while it is away. */
  aircraft: Aircraft;
  lessee: string;
  name: string;
  country: string;
  rentUsd: number;
  depositUsd: number;
  startAt: SimTime;
  endAt: SimTime;
  /** The airline is waiting for an answer: to pay less (in court), or to go on after the end. */
  ask?: { kind: 'cut' | 'extend'; rentUsd: number; years?: number; until: SimTime };
  /** Court case already talked about; end already talked about. */
  courtSeen?: SimTime;
  endSeen?: boolean;
  /** The airline failed or refused: no rent, the aircraft is back at this time. */
  recoverAt?: SimTime;
}

export type LeaseOutError =
  | 'aircraftUnknown' | 'notOwned' | 'notDelivered' | 'aircraftPledged' | 'inCheck' | 'inRefit' | 'aircraftOnAcmi' | 'leaseOutCharter' | 'leaseOutOld' | 'leaseOutNobody' | 'leaseOutListed'
  | 'aircraftAway' | 'leaseOutGone' | 'leaseOutInvalid' | 'insufficientCash';

const usdToBook = (state: GameState, airline: Airline, usd: number) => convert(money(usd, 'USD'), airline.currency, state.fx).amount;
const round = (usd: number) => Math.round(usd / 1000) * 1000;

// ─── What it is worth ───────────────────────────────────────────────────────────

/** A usual rent a month for this aircraft today (USD). */
export const usualRentUsd = (state: GameState, a: Pick<Aircraft, 'typeId' | 'builtYear'>): number =>
  // Nobody pays far more than an aircraft is worth: cheap types that are out of production had rents of a third of their price.
  round(Math.min(typicalRentUsd(getAircraftType(a.typeId), ageOf(a, state.time), yearOf(state.time)), (aircraftMarketValueUsd(a, state.time) * L.mostRentYear) / 12) * rentFactor(availability(state)) * L.rentShare);

export const handoverUsd = (state: GameState, a: Pick<Aircraft, 'typeId'>): number => round(L.handoverUsd[getAircraftType(a.typeId).category] * priceLevelAt(state.time));

/** A year of a lease at this rent (USD): rent, costs, loss in market value and interest on the money tied up. */
export function leaseYear(state: GameState, a: Pick<Aircraft, 'typeId' | 'builtYear'>, rentUsd: number, years: number): { rent: number; costs: number; valueLoss: number; interest: number; net: number } {
  const value = aircraftMarketValueUsd(a, state.time);
  const later = aircraftMarketValueUsd({ typeId: a.typeId, builtYear: a.builtYear - years }, state.time);
  const rent = rentUsd * 12;
  const costs = rent * L.costShare + (handoverUsd(state, a) * (1 + L.returnShare)) / years;
  const valueLoss = (value - later) / years;
  const interest = ((value + later) / 2) * 0.05;
  return { rent, costs, valueLoss, interest, net: rent - costs - valueLoss - interest };
}

// ─── Who wants it ───────────────────────────────────────────────────────────────

/** Airlines that could lease it: they fly the family, aren't in court, and aren't yours. */
export function lessees(state: GameState, world: EngineWorld, a: Pick<Aircraft, 'typeId' | 'builtYear'>): { airline: RealAirline; country: string; weight: number }[] {
  const real = world.realAirlines;
  if (!real) return [];
  const family = ratingFamily(a.typeId);
  // Freighters go to airlines that fly freighters of the family, passenger aircraft to the others (2027-01-01).
  const freighter = isFreighter(getAircraftType(a.typeId));
  const old = ageOf(a, state.time) >= L.oldAge;
  const own = new Set(Object.values(state.airlines).flatMap((x) => [x.realId, ...(x.subsidiaryPartners ?? [])]));
  const out: { airline: RealAirline; country: string; weight: number }[] = [];
  for (const r of real.byId.values()) {
    if (r.modelled || r.startup || own.has(r.id)) continue;
    const s = state.ai.airlines[r.id];
    if (s && (s.status !== 'active' || s.court)) continue;
    const country = r.country ?? world.airportById.get(r.hubs[0] ?? '')?.country;
    if (!country || yearOf(state.time) >= (NO_LEASES[country] ?? 9999)) continue;
    if (old && (world.countries[country]?.gdpPerCapitaUsd ?? 0) >= L.poorGdp) continue;
    let fleet = 0;
    let same = 0;
    for (const f of withFleet(state.ai, r).fleet) {
      fleet += f.inService;
      if (ratingFamily(f.type) === family && isFreighter(getAircraftType(f.type)) === freighter) same += f.inService;
    }
    if (!same || fleet < L.minFleet) continue;
    const risk = finances(state, r) ?? 'solid';
    // Big airlines buy their own; those short of money lease.
    out.push({ airline: r, country, weight: Math.min(6, Math.sqrt(same)) * (risk === 'solid' ? 1 : 1.5) });
  }
  return out;
}

/** Chance a week that an offer comes in. */
export function offerChance(state: GameState, world: EngineWorld, airline: Airline, a: Pick<Aircraft, 'typeId' | 'builtYear'>, rent: RentLevel): number {
  const n = lessees(state, world, a).length;
  return Math.min(0.9, (L.offersWeek * L.level[rent].answers * Math.min(1, Math.sqrt(n / L.plenty))) / availability(state) / (1 + 0.05 * (airline.leasedOut?.length ?? 0)));
}

export const adOf = (airline: Airline, aircraftId: string): LeaseAd | undefined => airline.leaseAds?.find((x) => x.aircraftId === aircraftId);

/** Why this aircraft can't be leased out now (null: it can). */
export function leaseOutProblem(state: GameState, airline: Airline, a: Aircraft | undefined, years = 3): LeaseOutError | null {
  if (!a || a.airlineId !== airline.id) return 'aircraftUnknown';
  if (!a.owned) return 'notOwned';
  if (a.status !== 'active') return 'notDelivered';
  if (a.conversion || a.winter) return 'aircraftAway';
  if (airline.loans?.some((l) => l.aircraftId === a.id)) return 'aircraftPledged';
  if (acmiContractOf(state, a.id)) return 'aircraftOnAcmi';
  if (Object.values(state.charter?.contracts ?? {}).some((c) => c.aircraftId === a.id && (c.status === 'upcoming' || c.status === 'live'))) return 'leaseOutCharter';
  if (state.market.auctions?.some((l) => l.own?.aircraftId === a.id)) return 'leaseOutListed';
  if (ageOf(a, state.time) + years > L.maxAge) return 'leaseOutOld';
  return null;
}

// ─── Commands ───────────────────────────────────────────────────────────────────

export function offerLease(state: GameState, world: EngineWorld, airline: Airline, p: { aircraftId: string; rent: RentLevel; years: LeaseYears }): LeaseOutError | null {
  if (!RENT_LEVELS.includes(p.rent) || !LEASE_YEARS.includes(p.years)) return 'leaseOutInvalid';
  const a = state.aircraft[p.aircraftId];
  const problem = leaseOutProblem(state, airline, a, p.years);
  if (problem) return problem;
  if (!lessees(state, world, a!).length) return 'leaseOutNobody';
  const ad = adOf(airline, p.aircraftId);
  if (ad) Object.assign(ad, { rent: p.rent, years: p.years });
  else (airline.leaseAds ??= []).push({ aircraftId: p.aircraftId, since: state.time, rent: p.rent, years: p.years, offers: [] });
  return null;
}

export function stopLeaseOffer(airline: Airline, aircraftId: string): LeaseOutError | null {
  if (!adOf(airline, aircraftId)) return 'leaseOutGone';
  airline.leaseAds = airline.leaseAds!.filter((x) => x.aircraftId !== aircraftId);
  return null;
}

export const openOffers = (ad: LeaseAd | undefined): LesseeOffer[] => ad?.offers.filter((o) => o.answer !== 'gone') ?? [];

/** Asks an airline for more rent or a bigger deposit. */
export function askLessee(state: GameState, airline: Airline, p: { aircraftId: string; offerId: string; what: 'rent' | 'deposit' }): LeaseOutError | null {
  const o = openOffers(adOf(airline, p.aircraftId)).find((x) => x.id === p.offerId);
  if (!o) return 'leaseOutGone';
  o.asked += 1;
  const step = p.what === 'rent' ? L.rentStep : L.depositStep;
  if (step <= o.room) {
    o.room -= step;
    o.answer = 'yes';
    if (p.what === 'rent') o.rentUsd = round(o.rentUsd * (1 + step));
    else o.deposit += 1;
  } else o.answer = unit(`${state.seed}|lessee|${o.id}|${o.asked}`) < L.walkAway ? 'gone' : 'no';
  return null;
}

/** Signs: the aircraft leaves the fleet now, is prepared for a month, and then the rent starts. */
export function signLeaseOut(state: GameState, world: EngineWorld, airline: Airline, aircraftId: string, offerId: string): LeaseOutError | null {
  const ad = adOf(airline, aircraftId);
  const o = openOffers(ad).find((x) => x.id === offerId);
  if (!ad || !o || o.until < state.time) return 'leaseOutGone';
  const a = state.aircraft[aircraftId];
  const problem = leaseOutProblem(state, airline, a, o.years);
  if (problem) return problem;
  if ((a!.refitUntil ?? 0) > state.time || (a!.paintUntil ?? 0) > state.time) return 'inRefit';
  if ((a!.maint?.inCheck?.until ?? 0) > state.time) return 'inCheck';
  const cost = handoverUsd(state, a!);
  const depositUsd = o.rentUsd * o.deposit;
  if (airline.cash.amount + usdToBook(state, airline, depositUsd) < usdToBook(state, airline, cost)) return 'insufficientCash';
  const startAt = startOfDay(state.time) + L.handoverDays * DAY;
  stopLeaseOffer(airline, aircraftId);
  settled(airline, `leaseOut|${aircraftId}`, `aircraft|${aircraftId}`);
  removeAircraft(state, world, aircraftId);
  for (const k of ['plan', 'spare', 'grounding', 'paintUntil', 'refitUntil', 'repaintAtCheck', 'refitAtCheck', 'refurbishAtCheck', 'onboardAtCheck', 'upgradesAtCheck'] as const) delete a![k];
  const lease: LeasedOut = { id: nextId(state, 'LO'), aircraft: a!, lessee: o.lessee, name: o.name, country: o.country, rentUsd: o.rentUsd, depositUsd, startAt, endAt: addMonths(startAt, o.years * 12) };
  (airline.leasedOut ??= []).push(lease);
  book(state, airline.id, 'rentedOut', money(depositUsd, 'USD'), aircraftId);
  pay(state, airline, cost);
  postMessage(state, { airlineId: airline.id, kind: 'leaseOutSigned', level: 'info', params: { registration: a!.registration, lessee: o.name, years: o.years, start: startAt, end: lease.endAt } });
  return null;
}

/** Papers of the head of fleet about something decided by hand are done with. */
function settled(airline: Airline, ...targets: string[]): void {
  if (airline.mgmt) airline.mgmt.proposals = airline.mgmt.proposals.filter((p) => !targets.includes(p.target));
}

/** Costs of handing over, taking back, lawyers (maintenance line). */
function pay(state: GameState, airline: Airline, usd: number): void {
  if (usd <= 0) return;
  bookPnl(state, airline.id, 'maintenance', -book(state, airline.id, 'rentedOut', money(-usd, 'USD')).amount);
}

export const leaseById = (airline: Airline, id: string): LeasedOut | undefined => airline.leasedOut?.find((x) => x.id === id);

/** Your answer to an airline that wants to pay less, or to go on after the end. */
export function answerLessee(state: GameState, world: EngineWorld, airline: Airline, id: string, yes: boolean): LeaseOutError | null {
  const l = leaseById(airline, id);
  const ask = l?.ask;
  if (!l || !ask) return 'leaseOutGone';
  delete l.ask;
  settled(airline, `lessee|${id}`);
  if (ask.kind === 'extend') {
    if (yes) {
      l.endAt = addMonths(l.endAt, (ask.years ?? L.staysYears) * 12);
      l.rentUsd = ask.rentUsd;
      delete l.endSeen;
    }
    return null;
  }
  if (yes) l.rentUsd = ask.rentUsd;
  else recover(state, world, airline, l, L.courtReturnMonths, 'refused');
  return null;
}

/** What a leasing company pays for the aircraft with its lease (USD), after the fee. */
export function saleWithLeaseUsd(state: GameState, airline: Airline, l: LeasedOut): number {
  const a = l.aircraft;
  const value = aircraftMarketValueUsd(a, state.time);
  const months = Math.max(0, (l.endAt - Math.max(state.time, l.startAt)) / (30.4 * DAY));
  const extra = (l.rentUsd - usualRentUsd(state, a)) * months * 0.8;
  const price = value + Math.max(-L.sellAdjust * value, Math.min(L.sellAdjust * value, extra));
  // Buyers know what the maker charged for a nearly new aircraft (as in fleet.ts).
  const paid = ageOf(a, state.time) <= 1 && a.owned ? convert(money(bookValue(a.owned, state.time), airline.currency), 'USD', state.fx).amount : Infinity;
  return round(Math.min(paid, price * (1 - L.sellFee)));
}

/** Sells the aircraft with its running lease; the deposit goes to the buyer. */
export function sellLeased(state: GameState, airline: Airline, id: string): LeaseOutError | null {
  const l = leaseById(airline, id);
  if (!l || !l.aircraft.owned) return 'leaseOutGone';
  if (l.recoverAt !== undefined || l.ask?.kind === 'cut') return 'leaseOutInvalid';
  const usd = saleWithLeaseUsd(state, airline, l);
  const got = book(state, airline.id, 'sale', money(usd, 'USD'), l.aircraft.id).amount;
  book(state, airline.id, 'rentedOut', money(-l.depositUsd, 'USD'));
  bookPnl(state, airline.id, 'disposals', bookValue(l.aircraft.owned, state.time) - got);
  airline.leasedOut = airline.leasedOut!.filter((x) => x !== l);
  postMessage(state, { airlineId: airline.id, kind: 'sold', level: 'info', params: { type: getAircraftType(l.aircraft.typeId).name, registration: l.aircraft.registration, amount: Math.round(got), currency: airline.currency } });
  return null;
}

// ─── Every day ──────────────────────────────────────────────────────────────────

/** How long it takes to get an aircraft back from a closed airline (months). */
function recoverMonths(state: GameState, world: EngineWorld, l: LeasedOut): number {
  const rich = (world.countries[l.country]?.gdpPerCapitaUsd ?? 0) >= 30_000;
  const slow = l.country === 'IN' && yearOf(state.time) < 2025;
  const [from, to] = L.recoverMonths[slow ? 'slow' : rich ? 'rich' : 'other'];
  return from + (to - from) * unit(`${state.seed}|recover|${l.id}`);
}

/** No more rent: the deposit is yours, the aircraft has to be fetched. */
function recover(state: GameState, world: EngineWorld, airline: Airline, l: LeasedOut, months: number, why: 'failed' | 'refused'): void {
  void world;
  l.recoverAt = startOfDay(state.time) + Math.round(months * 30.4) * DAY;
  delete l.ask;
  // The deposit was already in the bank; now it is income.
  const kept = usdToBook(state, airline, l.depositUsd);
  bookPnl(state, airline.id, 'rentals', kept);
  bookPnl(state, airline.id, 'revenue', kept);
  l.depositUsd = 0;
  postMessage(state, { airlineId: airline.id, kind: why === 'failed' ? 'lesseeFailed' : 'lesseeGivesBack', level: why === 'failed' ? 'warning' : 'info', params: { registration: l.aircraft.registration, lessee: l.name, amount: Math.round(kept), currency: airline.currency, at: l.recoverAt } });
}

function comesBack(state: GameState, airline: Airline, l: LeasedOut): void {
  const a = l.aircraft;
  pay(state, airline, handoverUsd(state, a) * (l.recoverAt !== undefined ? L.recoverCost : L.returnShare));
  if (l.depositUsd) book(state, airline.id, 'rentedOut', money(-l.depositUsd, 'USD'));
  airline.leasedOut = airline.leasedOut!.filter((x) => x !== l);
  // It comes back like a used aircraft: fresh from a check, painted, in one of your cabins.
  a.status = 'delivering';
  a.deliveryAt = startOfDay(state.time) + L.returnDays * DAY + 9 * 60;
  a.locationId = airline.hubId;
  delete a.baseId;
  delete a.maint;
  delete a.layoutId;
  delete a.look;
  state.aircraft[a.id] = a;
  schedule(state, { at: a.deliveryAt, kind: 'delivery', aircraftId: a.id });
  postMessage(state, { airlineId: airline.id, kind: 'leaseOutBack', level: 'info', params: { registration: a.registration, lessee: l.name, at: a.deliveryAt } });
}

function newOffer(state: GameState, world: EngineWorld, airline: Airline, ad: LeaseAd, a: Aircraft): void {
  const key = `${state.seed}|leaseOut|${a.id}|${Math.floor(state.time / DAY)}`;
  const taken = new Set(ad.offers.map((o) => o.lessee));
  const list = lessees(state, world, a).filter((x) => !taken.has(x.airline.id));
  const total = list.reduce((n, x) => n + x.weight, 0);
  let left = unit(`${key}|who`) * total;
  const who = list.find((x) => (left -= x.weight) <= 0) ?? list.at(-1);
  if (!who) return;
  const risk = finances(state, who.airline) ?? 'solid';
  const luck = 0.95 + 0.1 * unit(`${key}|rent`);
  // Some want it shorter or longer than you asked; longer leases pay a little less a month.
  const at = LEASE_YEARS.indexOf(ad.years) + (unit(`${key}|years`) < 0.25 ? -1 : unit(`${key}|years`) > 0.75 ? 1 : 0);
  let years: number = LEASE_YEARS[Math.max(0, Math.min(LEASE_YEARS.length - 1, at))]!;
  if (ageOf(a, state.time) + years > L.maxAge) years = ad.years;
  const term = years === 3 ? 1.03 : years === 8 ? 0.97 : 1;
  ad.offers.push({
    id: `${a.id}|${who.airline.id}|${Math.floor(state.time / DAY)}`, lessee: who.airline.id, name: who.airline.name, country: who.country,
    rentUsd: round(usualRentUsd(state, a) * L.level[ad.rent].rent * L.risk[risk] * luck * term), years, deposit: L.deposit[risk],
    until: startOfDay(state.time) + L.offerDays * DAY, room: L.maxRoom * unit(`${key}|room`), asked: 0,
  });
  postMessage(state, { airlineId: airline.id, kind: 'leaseOutOffer', level: 'info', params: { registration: a.registration, lessee: who.airline.name } });
}

/** The airline behind a lease: gone for good, or flying on under another name. */
function lookAtLessee(state: GameState, world: EngineWorld, l: LeasedOut): 'ok' | 'failed' {
  const real = world.realAirlines;
  if (!real) return 'ok';
  if (state.ai.airlines[l.lessee]?.status === 'bankrupt') return 'failed';
  if (real.byId.has(l.lessee)) return 'ok';
  const change = real.eraChanges?.find((c) => c.id === l.lessee && c.kind === 'ceased');
  const next = change?.successor ? [...real.byId.values()].find((r) => r.name === change.successor) : undefined;
  if (!next) return 'failed';
  l.lessee = next.id;
  l.name = next.name;
  return 'ok';
}

export function leaseOutDailyStep(state: GameState, world: EngineWorld): void {
  const monday = toDate(state.time).getUTCDay() === 1;
  for (const airline of Object.values(state.airlines)) {
    if (airline.leaseAds?.length) {
      // Aircraft sold or given back meanwhile aren't on offer any more.
      airline.leaseAds = airline.leaseAds.filter((ad) => state.aircraft[ad.aircraftId]?.airlineId === airline.id && state.aircraft[ad.aircraftId]!.owned);
      for (const ad of airline.leaseAds) {
        const a = state.aircraft[ad.aircraftId]!;
        ad.offers = ad.offers.filter((o) => o.answer !== 'gone' && o.until > state.time && state.ai.airlines[o.lessee]?.status !== 'bankrupt');
        if (!monday || ad.offers.length >= L.maxOffers || leaseOutProblem(state, airline, a, ad.years)) continue;
        if (unit(`${state.seed}|leaseAd|${a.id}|${Math.floor(state.time / DAY)}`) < offerChance(state, world, airline, a, ad.rent)) newOffer(state, world, airline, ad, a);
      }
    }
    for (const l of [...(airline.leasedOut ?? [])]) {
      if (l.recoverAt !== undefined) {
        if (state.time >= l.recoverAt) comesBack(state, airline, l);
        continue;
      }
      if (lookAtLessee(state, world, l) === 'failed') {
        recover(state, world, airline, l, recoverMonths(state, world, l), 'failed');
        continue;
      }
      if (state.time >= l.endAt) {
        comesBack(state, airline, l);
        continue;
      }
      // Nobody answered: the airline in court pays less, a lease that ends isn't prolonged.
      if (l.ask && state.time >= l.ask.until) answerLessee(state, world, airline, l.id, l.ask.kind === 'cut');
      const court = state.ai.airlines[l.lessee]?.court;
      if (court && l.courtSeen !== court.since) {
        l.courtSeen = court.since;
        const cut = L.cut[0] + (L.cut[1] - L.cut[0]) * unit(`${state.seed}|cut|${l.id}|${court.since}`);
        l.ask = { kind: 'cut', rentUsd: round(l.rentUsd * (1 - cut)), until: startOfDay(state.time) + L.cutAnswerDays * DAY };
        postMessage(state, { airlineId: airline.id, kind: 'lesseeCut', level: 'caution', params: { registration: l.aircraft.registration, lessee: l.name, percent: Math.round(cut * 100) } });
      }
      if (!l.ask && !l.endSeen && l.endAt - state.time <= L.endAskDays * DAY) {
        l.endSeen = true;
        const fits = ageOf(l.aircraft, l.endAt) + L.staysYears <= L.maxAge;
        const stays = fits && !court && unit(`${state.seed}|stays|${l.id}|${l.endAt}`) < L.staysChance / Math.sqrt(availability(state));
        if (stays) l.ask = { kind: 'extend', rentUsd: usualRentUsd(state, l.aircraft), years: L.staysYears, until: startOfDay(state.time) + L.answerDays * DAY };
        postMessage(state, { airlineId: airline.id, kind: stays ? 'lesseeStays' : 'lesseeLeaves', level: 'info', params: { registration: l.aircraft.registration, lessee: l.name, at: l.endAt } });
      }
    }
  }
}

/** Yesterday's rent and costs (USD) and the loss in value (book currency). */
export function leaseOutPerDay(airline: Airline, time: SimTime): { rentUsd: number; costUsd: number; writeOff: number } {
  let rentUsd = 0;
  let writeOff = 0;
  for (const l of airline.leasedOut ?? []) {
    if (l.recoverAt === undefined && time >= l.startAt && time < l.endAt) rentUsd += l.rentUsd / daysInMonth(time);
    const a = l.aircraft;
    if (a.owned) writeOff += dailyDepreciation(a.owned, time);
    for (const d of [a.cabinDepreciation, a.onboardDepreciation, a.upgradeDepreciation, a.maint?.amort]) if (d && d.until >= time) writeOff += d.perDay;
  }
  return { rentUsd, costUsd: rentUsd * L.costShare, writeOff };
}

/** For the balance sheet (book currency): the aircraft away, and the deposits that aren't yours. */
export function leasedOutValue(state: GameState, airline: Airline): { aircraft: number; deposits: number } {
  let aircraft = 0;
  let deposits = 0;
  for (const l of airline.leasedOut ?? []) {
    if (l.aircraft.owned) aircraft += bookValue(l.aircraft.owned, state.time);
    deposits += usdToBook(state, airline, l.depositUsd);
  }
  return { aircraft, deposits };
}
