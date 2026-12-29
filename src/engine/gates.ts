// Gate contracts and own piers at your stations (2026-12-29, step 2 of the own airports). Rented gates (hub.ts) are common
// ones: free to give back, their rent follows prices, and busy airports take back what stands empty. A contract fixes the
// rent for years; an own pier adds gates, takes years to build, and its passengers pay the terminal charge to you.
import { BUSY_AIRPORT, GATE_DEAL, GATE_DEAL_RENT, GATE_DEAL_YEARS, PIER, PIER_RULES, PIER_STYLES, type GateDealYears, type PierStyle } from '../data/gates';
import { slotAirport } from '../data/slots';
import { stationsOf } from './bases';
import { book, postMessage } from './core';
import { priceLevelAt } from './era';
import { unit } from './hash';
import { CONTACT_GATE_USD_YEAR, gateDealOf, gatesAt, gatesOf, hubGatesCached, isPierOpen, pierGates, setGatesOf } from './hub';
import { convert, money } from './money';
import { slotUse } from './slots';
import type { Airline, GameState, GateDeal, Pier } from './state';
import { addMonths, MINUTES_PER_DAY, startOfDay, toDate, type SimTime } from './time';
import type { EngineWorld } from './world';

const YEAR = 365.25 * MINUTES_PER_DAY;
export type GateError = 'baseUnknown' | 'gateDealInvalid' | 'gateDealUse' | 'gateDealExists' | 'gateDealUnknown' | 'pierInvalid' | 'pierTooBig' | 'pierTraffic' | 'pierExists' | 'pierUnknown' | 'insufficientCash';

const iata = (world: EngineWorld, id: string) => world.airportById.get(id)?.iata ?? id;
const canPay = (state: GameState, airline: Airline, usd: number) => airline.cash.amount >= convert(money(usd, 'USD'), airline.currency, state.fx).amount;

/** Departures a day at a station, and those from rented gates at the building (normal week). */
export function departuresPerDay(state: GameState, world: EngineWorld, airlineId: string, airportId: string): { all: number; contact: number } {
  let all = 0;
  let contact = 0;
  for (const v of hubGatesCached(state, world, airlineId, airportId).visits)
    for (const k of v.keys) {
      if (!k.endsWith(':0')) continue;
      all++;
      if (v.kind === 'contact' && !v.pier) contact++;
    }
  return { all: all / 7, contact: contact / 7 };
}

// ─── Contracts ──────────────────────────────────────────────────────────────────

/** Most rented gates a contract can cover: they have to be used enough. */
export const mostDealGates = (state: GameState, world: EngineWorld, airline: Airline, airportId: string): number =>
  Math.min(gatesOf(airline, airportId)?.contact ?? 0, Math.floor(departuresPerDay(state, world, airline.id, airportId).contact / GATE_DEAL.minTurns));

/** Yearly rent of one gate under a contract signed today (USD, fixed until it ends). */
export const dealRentUsd = (years: GateDealYears, time: SimTime): number => CONTACT_GATE_USD_YEAR * GATE_DEAL_RENT[years] * priceLevelAt(time);

/** A new contract, or a longer or bigger one in place of the old. */
export function signGateDeal(state: GameState, world: EngineWorld, airlineId: string, airportId: string, contact: number, years: GateDealYears): GateError | null {
  const airline = state.airlines[airlineId]!;
  if (!stationsOf(airline).includes(airportId)) return 'baseUnknown';
  if (!Number.isInteger(contact) || contact < 1 || !GATE_DEAL_YEARS.includes(years) || contact > (gatesOf(airline, airportId)?.contact ?? 0)) return 'gateDealInvalid';
  if (contact > mostDealGates(state, world, airline, airportId)) return 'gateDealUse';
  const until = startOfDay(addMonths(state.time, years * 12));
  const old = gateDealOf(airline, airportId);
  if (old && (contact < old.contact || until < old.until)) return 'gateDealExists';
  const deal: GateDeal = { airportId, contact, years, signedAt: state.time, until, rentUsd: Math.round(dealRentUsd(years, state.time)) };
  airline.gateDeals = [...(airline.gateDeals ?? []).filter((d) => d.airportId !== airportId), deal];
  return null;
}

export const dealExitUsd = (d: GateDeal, time: SimTime): number => d.contact * d.rentUsd * Math.min(GATE_DEAL.exitYears, Math.max(0, d.until - time) / YEAR);

/** Out of the contract early: up to a year's rent; the gates stay yours from year to year. */
export function endGateDeal(state: GameState, airlineId: string, airportId: string): GateError | null {
  const airline = state.airlines[airlineId]!;
  const d = gateDealOf(airline, airportId);
  if (!d) return 'gateDealUnknown';
  const usd = dealExitUsd(d, state.time);
  if (!canPay(state, airline, usd)) return 'insufficientCash';
  const paid = -book(state, airlineId, 'gateDeal', money(-usd, 'USD')).amount;
  const fin = state.finance[airlineId];
  if (fin) for (const p of [fin.week, fin.month]) p.lines.airport += paid;
  airline.gateDeals = airline.gateDeals!.filter((x) => x !== d);
  return null;
}

// ─── Own piers ──────────────────────────────────────────────────────────────────

export interface PierPlan {
  gates: number;
  style: PierStyle;
  /** Built together with the airport (it pays and earns the rest). */
  joint: boolean;
}

/** Most gates a new pier of yours may have there. */
export function mostPierGates(airline: Airline, world: EngineWorld, airportId: string, state?: GameState): number {
  const airport = world.airportById.get(airportId);
  if (!airport) return 0;
  const max = airport.size === 'small' ? PIER_RULES.smallMax : Math.max(PIER_RULES.smallMax, Math.round(gatesAt(airport, state).contact * PIER_RULES.maxShare));
  return max - (airline.piers ?? []).filter((p) => p.airportId === airportId).reduce((n, p) => n + p.gates, 0);
}

export const pierMonths = (gates: number): number => Math.round(PIER_RULES.planMonths + PIER_RULES.buildMonths + gates * PIER_RULES.monthsPerGate);

/** What it costs you to build (at today's prices) and to run a year, and when it would open. */
export function pierQuote(p: PierPlan, time: SimTime): { usd: number; runUsdYear: number; months: number; opensAt: SimTime; share: number } {
  const share = p.joint ? PIER_RULES.jointShare : 1;
  const level = priceLevelAt(time);
  const months = pierMonths(p.gates);
  return { usd: p.gates * PIER[p.style].usdPerGate * share * level, runUsdYear: p.gates * PIER[p.style].runPerGateYear * share * level, months, opensAt: startOfDay(addMonths(time, months)), share };
}

export function pierProblem(state: GameState, world: EngineWorld, airlineId: string, airportId: string, p: PierPlan): GateError | null {
  const airline = state.airlines[airlineId]!;
  if (!stationsOf(airline).includes(airportId)) return 'baseUnknown';
  if (!PIER_STYLES.includes(p.style) || !Number.isInteger(p.gates) || p.gates < (p.joint ? PIER_RULES.jointMinGates : PIER_RULES.minGates)) return 'pierInvalid';
  if (airline.piers?.some((x) => x.airportId === airportId && !isPierOpen(x))) return 'pierExists';
  if (p.gates > mostPierGates(airline, world, airportId, state)) return 'pierTooBig';
  if (departuresPerDay(state, world, airlineId, airportId).all < Math.max(PIER_RULES.minDepartures, p.gates * 1.5)) return 'pierTraffic';
  return null;
}

/** Signs the project: a tenth now, the rest month by month until it opens. */
export function buildPier(state: GameState, world: EngineWorld, airlineId: string, airportId: string, p: PierPlan): GateError | null {
  const problem = pierProblem(state, world, airlineId, airportId, p);
  if (problem) return problem;
  const airline = state.airlines[airlineId]!;
  const q = pierQuote(p, state.time);
  const first = q.usd * PIER_RULES.firstPayment;
  if (!canPay(state, airline, first)) return 'insufficientCash';
  const luck = (what: string) => unit(`pier|${state.seed}|${airlineId}|${airportId}|${toDate(state.time).getUTCFullYear()}|${(airline.piers ?? []).length}|${what}`);
  const late = luck('late') >= PIER_RULES.onTime;
  const bad = luck('how');
  const extra = late ? Math.round(PIER_RULES.late[0] + bad * (PIER_RULES.late[1] - PIER_RULES.late[0])) : 0;
  const pier: Pier = {
    id: `P${state.time}${airportId}`,
    airportId,
    gates: p.gates,
    style: p.style,
    share: q.share,
    startedAt: state.time,
    plannedAt: q.opensAt,
    opensAt: startOfDay(addMonths(q.opensAt, extra)),
    usd: q.usd,
    overrun: late ? PIER_RULES.dearer[0] + bad * (PIER_RULES.dearer[1] - PIER_RULES.dearer[0]) : 0,
    paidUsd: first,
    price: -book(state, airlineId, 'pier', money(-first, 'USD')).amount,
  };
  (airline.piers ??= []).push(pier);
  postMessage(state, { airlineId, kind: 'pierStarted', level: 'info', params: { airport: iata(world, airportId), gates: p.gates, at: q.opensAt } });
  return null;
}

/** When it opens and what it costs you, as far as anybody knows today. */
export const pierForecast = (p: Pier): { opensAt: SimTime; usd: number } => (p.known ? { opensAt: p.opensAt, usd: p.usd * (1 + p.overrun) } : { opensAt: p.plannedAt, usd: p.usd });

/** Value in the books (book currency): what was paid, written off over its life from the opening. */
export const pierValue = (p: Pier, time: SimTime): number => p.price * Math.max(0, 1 - Math.max(0, time - p.opensAt) / YEAR / PIER_RULES.lifeYears);

/** Stops a project (what was paid is lost), or sells an open pier to the airport: its gates are then rented ones. */
export function givePierUp(state: GameState, world: EngineWorld, airlineId: string, pierId: string): GateError | null {
  const airline = state.airlines[airlineId]!;
  const p = airline.piers?.find((x) => x.id === pierId);
  if (!p) return 'pierUnknown';
  const value = pierValue(p, state.time);
  const got = isPierOpen(p) ? value * PIER_RULES.resale : 0;
  if (got > 0) {
    book(state, airlineId, 'pier', { amount: Math.round(got), currency: airline.currency });
    const g = gatesOf(airline, p.airportId) ?? { contact: 0, remote: 0 };
    setGatesOf(airline, p.airportId, { ...g, contact: g.contact + p.gates });
  }
  const fin = state.finance[airlineId];
  if (fin) for (const x of [fin.week, fin.month]) x.lines.disposals = (x.lines.disposals ?? 0) + (value - got);
  airline.piers = airline.piers!.filter((x) => x !== p);
  postMessage(state, { airlineId, kind: got > 0 ? 'pierSold' : 'pierStopped', level: 'info', params: { airport: iata(world, p.airportId), gates: p.gates } });
  return null;
}

/** Write-off of the open piers (book currency a day). */
export const pierDepreciationPerDay = (airline: Airline, time: SimTime): number =>
  (airline.piers ?? []).filter((p) => isPierOpen(p) && time - p.opensAt < PIER_RULES.lifeYears * YEAR).reduce((n, p) => n + p.price / (PIER_RULES.lifeYears * 365.25), 0);

// ─── Every day ──────────────────────────────────────────────────────────────────

/** 00:00 UTC: contracts that end, instalments on the 1st, news from the building site, openings. */
export function gatesDailyStep(state: GameState, world: EngineWorld): void {
  const first = toDate(state.time).getUTCDate() === 1;
  for (const airline of Object.values(state.airlines)) {
    for (const d of airline.gateDeals ?? []) {
      if (d.until > state.time) continue;
      airline.gateDeals = airline.gateDeals!.filter((x) => x !== d);
      postMessage(state, { airlineId: airline.id, kind: 'gateDealEnded', level: 'info', params: { airport: iata(world, d.airportId), n: d.contact } });
    }
    for (const p of airline.piers ?? []) {
      if (p.open) continue;
      // Half-way to the planned day the builders know whether it holds.
      if (!p.known && state.time >= (p.startedAt + p.plannedAt) / 2) {
        p.known = true;
        if (p.opensAt > p.plannedAt) postMessage(state, { airlineId: airline.id, kind: 'pierLate', level: 'caution', params: { airport: iata(world, p.airportId), at: p.opensAt, percent: Math.round(p.overrun * 100) } });
      }
      const f = pierForecast(p);
      const opens = state.time >= p.opensAt;
      if (opens || first) {
        const months = opens ? 1 : Math.max(1, Math.round((f.opensAt - state.time) / (30.44 * MINUTES_PER_DAY)) + 1);
        const usd = (f.usd - p.paidUsd) / months;
        if (usd > 0) {
          p.price += -book(state, airline.id, 'pier', money(-usd, 'USD')).amount;
          p.paidUsd += usd;
        }
      }
      if (opens) {
        p.open = true;
        postMessage(state, { airlineId: airline.id, kind: 'pierOpened', level: 'normal', params: { airport: iata(world, p.airportId), gates: p.gates } });
      }
    }
  }
}

/** A new IATA season: contracted gates used too little fall out of the contract; busy airports take back rented contact
 * gates that stand empty even at the busiest moment. */
export function gatesSeasonStep(state: GameState, world: EngineWorld): void {
  for (const airline of Object.values(state.airlines)) {
    if (airline.controller !== 'human') continue;
    for (const at of stationsOf(airline)) {
      const g = gatesOf(airline, at);
      if (!g) continue;
      const deal = gateDealOf(airline, at);
      if (deal) {
        const most = mostDealGates(state, world, airline, at);
        if (most < deal.contact) {
          postMessage(state, { airlineId: airline.id, kind: 'gateDealCut', level: 'caution', params: { airport: iata(world, at), n: deal.contact - most, left: most } });
          if (most > 0) deal.contact = most;
          else airline.gateDeals = airline.gateDeals!.filter((d) => d !== deal);
        }
      }
      if (!slotAirport(at) || slotUse(world, at, state.time, state) < BUSY_AIRPORT) continue;
      const peak = hubGatesCached(state, world, airline.id, at).peak;
      if (!peak) continue;
      const idle = g.contact + pierGates(airline, at) - Math.ceil(peak * 1.1);
      const taken = Math.min(idle, g.contact - (gateDealOf(airline, at)?.contact ?? 0));
      if (taken <= 0) continue;
      setGatesOf(airline, at, { ...g, contact: g.contact - taken });
      postMessage(state, { airlineId: airline.id, kind: 'gatesTaken', level: 'caution', params: { airport: iata(world, at), n: taken } });
    }
  }
}
