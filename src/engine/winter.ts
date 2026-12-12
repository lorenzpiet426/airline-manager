// Winter work for aircraft (2026-12-12): park an aircraft for the IATA winter (storage, heavy checks moved into the
// parked weeks) or sub-lease it to an airline in the other hemisphere; seasonal crew contracts paid only while needed.
// Winter wet-leases with crews are ACMI tenders (charter.ts); summer-only leases are a lease term (fleet.ts / commands).
import { getAircraftType, isFreighter } from '../data/aircraft';
import { PARK_USD_MONTH, SEASONAL_CREW_DEFAULT, SEASONAL_CREW_MAX, SUBLEASE_HANDOVER_USD, WINTER_ACMI_COUNTRIES, WINTER_SUBLEASE_RENT } from '../data/winter';
import { setupOf } from './businessModel';
import { acmiContractOf, bidEstimate, checkBid } from './charter';
import type { Command } from './commands';
import { checkQuote } from '../data/maintenance';
import { gauss, noiseOf, propose } from './managers';
import { book, postMessage } from './core';
import { bookPnl } from './fleet';
import { moveCheck } from './maintenance';
import { typicalRentUsd } from './market';
import { convert, money } from './money';
import { fliesWithin, iataSeasonAt } from './seasons';
import { pairsOfAircraft } from './schedule';
import type { Aircraft, Airline, GameState, Manager, ProposalOption } from './state';
import { MINUTES_PER_DAY, toDate, type SimTime } from './time';
import type { EngineWorld } from './world';

export type WinterError = 'aircraftUnknown' | 'notActive' | 'aircraftWinterFlights' | 'aircraftOnAcmi' | 'alreadyAway' | 'tooLate' | 'aircraftSpare' | 'seasonalInvalid' | 'insufficientCash';

const DAY = MINUTES_PER_DAY;
const MONTH = 30.4 * DAY;

/** The next IATA winter (the running one if it is winter now): its start and the next summer's start. */
export function nextWinter(time: SimTime): [SimTime, SimTime] {
  const s = iataSeasonAt(time);
  if (s.kind === 'winter') return [s.start, s.end];
  const w = iataSeasonAt(s.end);
  return [w.start, w.end];
}

/** The aircraft is parked or sub-leased out at `time`. */
export const awayAt = (a: Aircraft, time: SimTime): boolean => !!a.winter && a.winter.from <= time && a.winter.until > time;

/** Does any of the aircraft's flights fly in [from, until)? (Seasonal routes count only in their period.) */
export function fliesIn(state: GameState, aircraftId: string, from: SimTime, until: SimTime): boolean {
  return pairsOfAircraft(state, aircraftId).some((p) => {
    const r = state.routes[p.routeId];
    return !!r && fliesWithin(r.season, from, until);
  });
}

/** Can this aircraft be taken out for the coming winter? */
export function winterProblem(state: GameState, a: Aircraft | undefined, airlineId: string): WinterError | null {
  if (!a || a.airlineId !== airlineId) return 'aircraftUnknown';
  if (a.status !== 'active') return 'notActive';
  if (a.winter && a.winter.until > state.time) return 'alreadyAway';
  if (a.spare) return 'aircraftSpare';
  const [from, until] = nextWinter(state.time);
  // At least a month of it left, and the aircraft stays in the fleet until the summer.
  if (until - Math.max(from, state.time) < MONTH) return 'tooLate';
  if (fliesIn(state, a.id, Math.max(from, state.time), until)) return 'aircraftWinterFlights';
  const acmi = acmiContractOf(state, a.id);
  if (acmi && acmi.from < until && acmi.until > from) return 'aircraftOnAcmi';
  if (a.lease && a.lease.endAt < until) return 'tooLate';
  return null;
}

/** Monthly storage of a parked aircraft (USD). */
export const parkUsdMonth = (a: Aircraft) => PARK_USD_MONTH[getAircraftType(a.typeId).category];

/** What a winter sub-lease would pay a month (USD) and cost to hand over. */
export function subleaseTerms(state: GameState, a: Aircraft): { rentUsd: number; handoverUsd: number } {
  const type = getAircraftType(a.typeId);
  const year = toDate(state.time).getUTCFullYear();
  const age = Math.max(0, year - a.builtYear);
  return { rentUsd: Math.round(typicalRentUsd(type, age, year) * WINTER_SUBLEASE_RENT), handoverUsd: SUBLEASE_HANDOVER_USD[type.category] };
}

/** A lessee for a winter sub-lease: an airline in the other hemisphere or with a winter peak (stable per aircraft). */
function lesseeFor(state: GameState, world: EngineWorld, a: Aircraft): string {
  const list = [...(world.realAirlines?.byId.values() ?? [])].filter((r) => {
    const base = r.hubs[0] && world.airportById.get(r.hubs[0]);
    return !!base && WINTER_ACMI_COUNTRIES.has(base.country) && !r.modelled && r.fleet.reduce((n, f) => n + f.inService, 0) >= 10;
  });
  if (!list.length) return '';
  let h = 0;
  for (const c of `${state.seed}|${a.id}|${state.time}`) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return list[h % list.length]!.name;
}

/** Parks an aircraft for the coming winter; heavy checks due within a year are moved into the parked weeks. */
export function parkForWinter(state: GameState, world: EngineWorld, airlineId: string, aircraftId: string): WinterError | null {
  const a = state.aircraft[aircraftId];
  const problem = winterProblem(state, a, airlineId);
  if (problem || !a) return problem;
  const [from, until] = nextWinter(state.time);
  a.winter = { kind: 'park', from: Math.max(from, state.time), until };
  const plan = a.maint?.plan;
  if (plan && plan.start < until + 270 * DAY && plan.start > a.winter.from + 2 * DAY) moveCheck(state, world, airlineId, a.id, a.winter.from + 2 * DAY);
  postMessage(state, { airlineId, kind: 'winterParked', level: 'info', params: { registration: a.registration, from: a.winter.from, until } });
  return null;
}

/** Sub-leases an aircraft to another airline for the coming winter (rent each month, handover cost now). */
export function subleaseForWinter(state: GameState, world: EngineWorld, airlineId: string, aircraftId: string): WinterError | null {
  const a = state.aircraft[aircraftId];
  const problem = winterProblem(state, a, airlineId);
  if (problem || !a) return problem;
  const airline = state.airlines[airlineId]!;
  const [from, until] = nextWinter(state.time);
  const terms = subleaseTerms(state, a);
  const handover = convert(money(terms.handoverUsd, 'USD'), airline.currency, state.fx).amount;
  if (airline.cash.amount < handover) return 'insufficientCash';
  const lessee = lesseeFor(state, world, a);
  a.winter = { kind: 'sublease', from: Math.max(from, state.time), until, rentUsd: terms.rentUsd, lessee };
  book(state, airlineId, 'business', money(-terms.handoverUsd, 'USD'));
  bookPnl(state, airlineId, 'maintenance', handover);
  postMessage(state, { airlineId, kind: 'winterSubleased', level: 'info', params: { registration: a.registration, lessee, from: a.winter.from, until, rent: Math.round(convert(money(terms.rentUsd, 'USD'), airline.currency, state.fx).amount), currency: airline.currency } });
  return null;
}

/** Brings a parked aircraft back early (a sub-lease runs its term). */
export function endWinter(state: GameState, airlineId: string, aircraftId: string): WinterError | null {
  const a = state.aircraft[aircraftId];
  if (!a || a.airlineId !== airlineId || !a.winter) return 'aircraftUnknown';
  if (a.winter.kind !== 'park') return 'alreadyAway';
  if (a.winter.from > state.time) delete a.winter;
  else a.winter.until = state.time;
  return null;
}

/** Share of crews on seasonal contracts. */
export const seasonalShare = (airline: Airline): number => airline.crew?.seasonal ?? SEASONAL_CREW_DEFAULT[setupOf(airline).model] ?? 0;

export function setSeasonalShare(state: GameState, airlineId: string, share: number | null): WinterError | null {
  const airline = state.airlines[airlineId];
  if (!airline?.crew) return 'aircraftUnknown';
  if (share !== null && !(share >= 0 && share <= SEASONAL_CREW_MAX)) return 'seasonalInvalid';
  if (share === null) delete airline.crew.seasonal;
  else airline.crew.seasonal = Math.round(share * 100) / 100;
  return null;
}

/**
 * Daily: parked aircraft pay storage, sub-leased ones earn their rent (both by the day), and aircraft whose winter is
 * over come back (with a message).
 */
export function winterDailyStep(state: GameState, world: EngineWorld, costLevel: number): void {
  void world;
  for (const a of Object.values(state.aircraft)) {
    const w = a.winter;
    if (!w) continue;
    const airline = state.airlines[a.airlineId];
    if (!airline) continue;
    if (w.until <= state.time) {
      postMessage(state, { airlineId: airline.id, kind: 'winterBack', level: 'info', params: { registration: a.registration, kind: w.kind } });
      delete a.winter;
      continue;
    }
    if (w.from > state.time) continue;
    const usd = w.kind === 'park' ? -parkUsdMonth(a) * costLevel : (w.rentUsd ?? 0);
    const perDay = (usd * 12) / 365;
    const booked = book(state, airline.id, w.kind === 'park' ? 'business' : 'charter', money(perDay, 'USD')).amount;
    if (w.kind === 'park') bookPnl(state, airline.id, 'maintenance', -booked);
    else {
      bookPnl(state, airline.id, 'revenue', booked);
      bookPnl(state, airline.id, 'charter', booked);
    }
  }
}

// ─── The head of fleet's winter plan ────────────────────────────────────────────

/**
 * Every August and September the head of fleet looks at the aircraft with nothing to fly in the coming winter (their
 * routes all rest then; the head of network has already looked for winter-sun and ski routes for them) and proposes,
 * per aircraft, the best of: a winter wet-lease with crews for an open request, a sub-lease to an airline in the other
 * hemisphere, or parking with its next heavy check moved into the parked weeks. The player takes all or some of them.
 */
export function winterPlanReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const month = toDate(state.time).getUTCMonth();
  if (month !== 7 && month !== 8) return;
  const mg = airline.mgmt!;
  const [from, until] = nextWinter(state.time);
  const key = `winterPlan|${toDate(from).getUTCFullYear()}`;
  if (mg.reviewed[key] || mg.proposals.some((p) => p.target === key)) return;
  const weeks = (until - from) / (7 * DAY);
  const months = (until - from) / MONTH;
  const usdBook = convert(money(1, 'USD'), airline.currency, state.fx).amount;
  const tenders = Object.values(state.charter?.tenders ?? {}).filter((t) => t.airlineId === airline.id && t.kind === 'acmi' && !t.bid && t.closesAt > state.time && t.from >= from - 45 * DAY && t.until <= until + DAY);
  const taken = new Set<string>();
  const options: ProposalOption[] = [];
  const noise = (k: string) => 1 + gauss(`${key}|${k}`) * noiseOf(m, false) * 0.15;
  for (const a of Object.values(state.aircraft)) {
    if (a.airlineId !== airline.id || isFreighter(getAircraftType(a.typeId)) || winterProblem(state, a, airline.id)) continue;
    const type = getAircraftType(a.typeId);
    const age = Math.max(0, toDate(state.time).getUTCFullYear() - a.builtYear);
    // A flying summer day is worth at least what the aircraft costs to hold (its market rent a day).
    const summerDayUsd = (typicalRentUsd(type, age, toDate(state.time).getUTCFullYear()) / 30) * 1.5;
    const ideas: { action: 'park' | 'sublease' | 'acmi'; value: number; command: Command; tender?: string; facts: Record<string, string | number> }[] = [];
    // Parked: storage, and a heavy check due within the next summer done in the parked weeks.
    const plan = a.maint?.plan;
    const check = plan && plan.start > from && plan.start < until + 270 * DAY ? checkQuote(type, plan.kind, age) : null;
    const checkValue = check && plan!.start >= until ? check.days * summerDayUsd : 0;
    ideas.push({ action: 'park', value: checkValue - parkUsdMonth(a) * months, command: { type: 'WinterAircraft', airlineId: airline.id, payload: { aircraftId: a.id, action: 'park' } }, facts: { storageUsd: Math.round(parkUsdMonth(a) * months), ...(check ? { check: `${plan!.kind}, ${check.days} d` } : {}) } });
    // Sub-leased: rent for the winter less the handover.
    const terms = subleaseTerms(state, a);
    ideas.push({ action: 'sublease', value: terms.rentUsd * months - terms.handoverUsd, command: { type: 'WinterAircraft', airlineId: airline.id, payload: { aircraftId: a.id, action: 'sublease' } }, facts: { rentUsd: terms.rentUsd, handoverUsd: terms.handoverUsd } });
    // Wet-leased out: the request's price less maintenance, crew travel and the crews it keeps busy.
    for (const t of tenders) {
      if (taken.has(t.id) || checkBid(state, world, t, { airlineId: airline.id, aircraftId: a.id, priceUsd: t.refUsd })) continue;
      const est = bidEstimate(state, world, t, a.id);
      if (!est) continue;
      const tMonths = (t.until - t.from) / MONTH;
      const price = Math.round(t.refUsd * 0.97);
      const value = (price - est.costsUsd - est.crewUsd * seasonalShare(airline)) * t.hoursPerMonth! * tMonths;
      ideas.push({ action: 'acmi', value, tender: t.id, command: { type: 'BidCharter', airlineId: airline.id, payload: { tenderId: t.id, aircraftId: a.id, price: Math.round(price * usdBook) } }, facts: { client: world.realAirlines?.byId.get(t.client)?.name ?? t.client, hours: t.hoursPerMonth!, priceUsd: price } });
    }
    const best = ideas.map((x) => ({ ...x, est: x.value * noise(`${a.id}|${x.action}`) })).sort((x, y) => y.est - x.est)[0];
    if (!best || best.est <= 0) continue;
    if (best.tender) taken.add(best.tender);
    const perWeek = best.value / weeks;
    options.push({
      id: String.fromCharCode(97 + options.length),
      kind: `winter_${best.action}`,
      params: { registration: a.registration, type: type.name, ...(best.facts.client ? { client: String(best.facts.client) } : {}) },
      command: best.command,
      forecastUsd: Math.round(best.est / weeks),
      actualUsd: Math.round(perWeek),
      memo: { low: Math.round(perWeek * 0.7), high: Math.round(perWeek * 1.2), cashNowUsd: best.action === 'sublease' ? terms.handoverUsd : 0, startAt: from, facts: best.facts },
    });
    if (options.length >= 10) break;
  }
  mg.reviewed[key] = state.time;
  if (!options.length) return;
  const total = options.reduce((n, o) => n + (o.forecastUsd ?? 0), 0);
  propose(state, world, airline, 'fleet', {
    kind: 'winterPlan',
    target: key,
    params: { count: options.length, from, until },
    command: { type: 'ApplyPlan', airlineId: airline.id, payload: { commands: options.map((o) => o.command) } },
    forecastUsd: total,
    actualUsd: options.reduce((n, o) => n + (o.actualUsd ?? 0), 0),
    options,
    exclusive: false,
  });
}
