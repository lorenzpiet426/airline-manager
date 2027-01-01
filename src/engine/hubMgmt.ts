// Managers for the hub and the partners (2026-12-13), the last part of "managers everywhere":
//  - gates (head of operations, 8th of each month): contact gates instead of remote stands where many flights board by
//    bus, or giving back gates the timetable no longer needs;
//  - lounges (head of product, quarterly): an own lounge at a station with enough business and first class passengers;
//  - slots (head of network, before each IATA season's allocation): asking for one more slot at the hours of full,
//    profitable routes, and a warning where held slots are used too little to keep (80/20 rule);
//  - loyalty (head of revenue, quarterly): starting an own frequent-flyer programme;
//  - alliances and codeshares (head of network, quarterly): applying to an alliance the airline qualifies for, and
//    codeshares with airlines that would agree.
// Each idea is valued on a copy of the game in the same route model the airline's results come from.
import { campaignReview } from './marketingReview';
import { holidayReview } from './holidayReview';
import { cardReview } from './cardReview';
import { leaseOutReview } from './leaseOutReview';
import { cadetReview, simulatorReview } from './trainingReview';
import { charterSeller } from './charterSales';
import { clonePlain } from './clone';
import { MEMBER_SHARE, MEMBER_SPEND, POINT_VALUE_EUR, BREAKAGE, ADMIN_EUR_MEMBER_YEAR, PARTNER_SALES_EUR_MEMBER_YEAR, TRIPS_PER_MEMBER } from '../data/loyalty';
import { REAL_ALLIANCES } from '../data/allianceRules';
import { slotAirport } from '../data/slots';
import { allianceChecks, annualFeeUsd, codeshareRefusal, composePartners, joinFeeUsd, membershipOf } from './alliances';
import { GATE_DEAL_YEARS, PIER_RULES } from '../data/gates';
import { stationsOf } from './bases';
import { setupOf } from './businessModel';
import { earning } from './fleetPlanning';
import { CARGO_CENTRE, CARGO_SIZES, HANDLING, TRANSFER } from '../data/facilities';
import { MISSED_CONNECTION_EUR, missedShare } from '../data/delays';
import { HANDLING_USD_PER_KG } from '../data/cargo';
import { WORK_RULES } from '../data/airportProjects';
import { approval, roomAt, sayAt, type Stance } from './airportWorks';
import { yearAt } from './airportTalks';
import { cargoChannel } from './cargo';
import { facilitiesAt, facilityProblem, facilityQuote, facilityYear, ownFreightPerWeek, cargoFits, type FacilityPlan } from './facilities';
import { dealRentUsd, mostDealGates, mostPierGates, pierProblem, pierQuote, type PierPlan } from './gates';
import type { Command } from './commands';
import { postMessage } from './core';
import { priceLevelAt } from './era';
import {
  CONTACT_GATE_USD_YEAR,
  REMOTE_STAND_USD_YEAR,
  LOUNGE_BUILD_MONTHS,
  loungeCrowding,
  loungeRunUsdYear,
  loungeSites,
  loungeYears,
  LOUNGE_SEATS,
  freeGates,
  gateCostUsdYear,
  gatesOf,
  groundContext,
  gateDealOf,
  hubGates,
  pierGates,
  premiumDeparturesPerWeek,
} from './hub';
import { programmeValue, startProgramme } from './loyalty';
import { LOUNGE_AGE, LOUNGE_REBUILD, type LoungeFeature } from '../data/lounges';
import { loungeEffect } from './productEffects';
import { gauss, noiseOf, propose, proposeChoice, routeOutlook, type ChoiceIdea } from './managers';
import { outOfSeason } from './seasons';
import { nextSeasonStart, slotNeeds, slotUse, USE_IT_OR_LOSE_IT } from './slots';
import type { Airline, AirportWork, GameState, LoungeQuality, Manager, Route } from './state';
import { addMonths, toDate } from './time';
import type { EngineWorld } from './world';

const DAY = 1440;

function copyOf(state: GameState): GameState {
  const { bookings, ops, ...rest } = state;
  return { ...clonePlain(rest), bookings, ops } as GameState;
}

const passengerRoutes = (state: GameState, airline: Airline, station?: string): Route[] =>
  Object.values(state.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight && !outOfSeason(r, state.time) && (!station || r.originId === station));

/** The weekly result of the airline's passenger routes (at one station or all), in the route model (USD). */
export function networkValue(state: GameState, world: EngineWorld, airline: Airline, station?: string): number {
  return passengerRoutes(state, airline, station).reduce((n, r) => n + (routeOutlook(state, world, r)?.result ?? 0), 0);
}

/** The weekly revenue of the last four weeks (USD). */
function weeklyRevenueUsd(state: GameState, airline: Airline): number {
  const w = state.finance[airline.id]?.history.slice(-4) ?? [];
  const usd = (state.fx.USD ?? 1) / (state.fx[airline.currency] ?? 1);
  return w.length ? (w.reduce((n, x) => n + x.lines.revenue, 0) / w.length) * usd : 0;
}

/** The manager's estimate: the true effect plus an error that shrinks with skill. */
const judged = (m: Manager, key: string, x: number, scale: number, match = false) => x + gauss(key) * noiseOf(m, match) * Math.abs(scale);

// ─── Gates (head of operations) ─────────────────────────────────────────────────

export function gatesReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const level = priceLevelAt(state.time);
  for (const station of stationsOf(airline)) {
    const g = gatesOf(airline, station);
    if (!g) continue;
    const hg = hubGates(state, world, airline.id, station);
    if (!hg.peak) continue;
    const code = world.airportById.get(station)?.iata ?? station;
    const spare = Math.max(1, Math.ceil(hg.peak * 0.1));
    const fixed = gateDealOf(airline, station)?.contact ?? 0;
    const excess = Math.min(g.contact + g.remote + pierGates(airline, station) - (hg.peak + spare), g.contact - fixed + g.remote);
    if (excess > 0) {
      // Gates the timetable no longer needs: remote stands go back first, then contact gates.
      const remote = Math.max(0, g.remote - excess);
      const contact = g.contact - Math.max(0, excess - (g.remote - remote));
      const saving = (((g.contact - contact) * CONTACT_GATE_USD_YEAR + (g.remote - remote) * REMOTE_STAND_USD_YEAR) * level) / 52;
      propose(state, world, airline, 'operations', {
        kind: 'gatesReturn',
        target: `gates|${station}`,
        params: { airport: code, contact: g.contact - contact, remote: g.remote - remote, peak: hg.peak },
        command: { type: 'RentGates', airlineId: airline.id, payload: { contact, remote, airportId: station } },
        forecastUsd: Math.round(saving),
        actualUsd: Math.round(saving),
      });
      continue;
    }
    // Many flights boarding by bus while contact gates are free: a few more, as many remote stands fewer.
    const remoteFlights = [...hg.gateOf.values()].filter((x) => x === 'remote').length;
    const free = freeGates(state, world, airline.id, station);
    if (remoteFlights / Math.max(1, hg.gateOf.size) < 0.2 || free.contact <= 0) continue;
    const ideas: ChoiceIdea[] = [];
    const before = networkValue(state, world, airline, station);
    for (const n of [...new Set([Math.min(free.contact, Math.max(1, Math.round(hg.peak * 0.1))), Math.min(free.contact, Math.max(2, Math.round(hg.peak * 0.25)))])]) {
      const contact = g.contact + n;
      const remote = Math.max(0, g.remote - n);
      const sim = copyOf(state);
      const a = sim.airlines[airline.id]!;
      if (station === a.hubId) a.gates = { contact, remote };
      else {
        const b = a.bases?.find((x) => x.airportId === station);
        if (!b) continue;
        b.gates = { contact, remote };
      }
      const after = networkValue(sim, world, a, station);
      const rent = ((n * CONTACT_GATE_USD_YEAR - (g.remote - remote) * REMOTE_STAND_USD_YEAR) * level) / 52;
      const value = after - before - rent;
      const est = judged(m, `gates|${station}|${n}|${state.time}`, value, after - before);
      if (est <= 0) continue;
      ideas.push({
        kind: 'gatesMore',
        target: `gates|${station}`,
        params: { airport: code, n, remoteFlights, flights: hg.gateOf.size },
        command: { type: 'RentGates', airlineId: airline.id, payload: { contact, remote, airportId: station } },
        forecastUsd: Math.round(est),
        actualUsd: Math.round(value),
        memo: { low: Math.round(est - Math.abs(after - before) * 0.3), high: Math.round(est + Math.abs(after - before) * 0.3), cashNowUsd: 0, startAt: state.time, facts: { rentWeekUsd: Math.round(rent) } },
      });
    }
    proposeChoice(state, world, airline, 'operations', m, ideas, true);
  }
}

// ─── Gate contracts and own piers (head of network: operations decides on its own, and these bind for years; 2026-12-29) ───────────────

/** What inflation adds to a rent that isn't fixed, on average over a contract. */
const RENT_GROWTH = 0.02;
const DEAL_MIN_GATES = 3;
/** Interest on the money in a pier, on average half of it over its life. */
const PIER_INTEREST = 0.05;
/** Cash an airline should have for a pier, of its price. */
const PIER_CASH = 0.4;
const PIER_FLEET = 30;
/** A building for 30 years may bring less a year than other investments. */
const PIER_WORTH_YEAR = 0.03;

/** Gates used all year: contracts of 3, 5 or 10 years instead of renting from year to year. */
export function gateContractReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const level = priceLevelAt(state.time);
  for (const station of stationsOf(airline)) {
    const old = gateDealOf(airline, station);
    if (old && old.until > addMonths(state.time, 3)) continue;
    if (!Object.values(state.routes).some((r) => r.airlineId === airline.id && r.originId === station && state.time - r.openedAt > 180 * DAY)) continue;
    // A few gates stay free to give back when the timetable shrinks.
    const n = Math.max(old?.contact ?? 0, Math.floor(mostDealGates(state, world, airline, station) * 0.8));
    if (n < DEAL_MIN_GATES || n > (gatesOf(airline, station)?.contact ?? 0)) continue;
    const ideas: ChoiceIdea[] = GATE_DEAL_YEARS.map((years): ChoiceIdea => {
      const rent = dealRentUsd(years, state.time);
      const saving = (n * (CONTACT_GATE_USD_YEAR * level * (1 + (RENT_GROWTH * years) / 2) - rent)) / 52;
      const est = judged(m, `deal|${station}|${years}|${state.time}`, saving, saving * 0.2);
      return {
        kind: 'gateContract',
        target: `gateDeal|${station}`,
        params: { airport: world.airportById.get(station)?.iata ?? station, n, years },
        command: { type: 'SignGateDeal', airlineId: airline.id, payload: { airportId: station, contact: n, years } },
        forecastUsd: Math.round(est),
        actualUsd: Math.round(saving),
        memo: { low: Math.round(est * 0.6), high: Math.round(est * 1.4), cashNowUsd: 0, startAt: state.time, facts: { rentWeekUsd: Math.round((rent * n) / 52) } },
        // Long contracts save most; a head who judges well also sees that they bind.
        rank: saving * (years === 10 ? 0.75 : 1),
      };
    });
    proposeChoice(state, world, airline, 'network', m, ideas, true);
  }
}

/** A pier's week once it is open (USD): `gain` = lower charges, shops, comfort, quicker connections; the rest its costs. */
export interface PierValue {
  gain: number;
  rentSaved: number;
  run: number;
  writeOff: number;
  interest: number;
  net: number;
}
export function pierValueWeek(state: GameState, world: EngineWorld, airline: Airline, station: string, p: PierPlan): PierValue {
  const q = pierQuote(p, state.time);
  const sim = copyOf(state);
  const a = sim.airlines[airline.id]!;
  a.piers = [...(a.piers ?? []), { id: 'plan', airportId: station, gates: p.gates, style: p.style, share: q.share, startedAt: state.time, plannedAt: state.time, opensAt: state.time, overrun: 0, open: true, usd: q.usd, paidUsd: q.usd, price: 0 }];
  // As many rented gates fewer, as far as the timetable and a contract allow.
  const g = gatesOf(a, station)!;
  g.contact -= Math.max(0, Math.min(p.gates, g.contact - (gateDealOf(a, station)?.contact ?? 0)));
  const total = (s: GameState, x: Airline) => networkValue(s, world, x, station);
  const [before, after] = [gateCostUsdYear(airline, station, state.time), gateCostUsdYear(a, station, state.time)];
  const gain = total(sim, a) - total(state, airline);
  const rentSaved = (before.rent - after.rent) / 52;
  const run = (after.piers - before.piers) / 52;
  const writeOff = q.usd / PIER_RULES.lifeYears / 52;
  const interest = ((q.usd / 2) * PIER_INTEREST) / 52;
  return { gain, rentSaved, run, writeOff, interest, net: gain + rentSaved - run - writeOff - interest };
}

/** Once a year: would an own pier pay at one of the stations? */
export function pierReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  if (!earning(state, airline) || Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'active').length < PIER_FLEET) return;
  const cashUsd = (airline.cash.amount * (state.fx.USD ?? 1)) / (state.fx[airline.currency] ?? 1);
  const bare = ['lowcost', 'ultralowcost', 'leisure'].includes(setupOf(airline).model);
  for (const station of stationsOf(airline)) {
    if (!gatesOf(airline, station)) continue;
    const gates = Math.min(mostPierGates(airline, world, station, state), Math.round(hubGates(state, world, airline.id, station).peak * 0.5));
    const plans: PierPlan[] = (bare ? (['simple'] as const) : (['simple', 'modern'] as const)).flatMap((style) => [{ gates, style, joint: false }, { gates, style, joint: true }]);
    const ideas: ChoiceIdea[] = [];
    for (const p of plans) {
      if (pierProblem(state, world, airline.id, station, p)) continue;
      const q = pierQuote(p, state.time);
      if (cashUsd < q.usd * PIER_CASH) continue;
      const value = pierValueWeek(state, world, airline, station, p).net;
      const est = judged(m, `pier|${station}|${p.style}|${p.joint}|${state.time}`, value, value);
      if (est * 52 < q.usd * PIER_WORTH_YEAR) continue;
      ideas.push({
        kind: 'ownPier',
        target: `pier|${station}`,
        params: { airport: world.airportById.get(station)?.iata ?? station, n: gates, style: p.style, joint: p.joint ? 1 : 0, cost: Math.round(q.usd), at: q.opensAt },
        command: { type: 'BuildPier', airlineId: airline.id, payload: { airportId: station, ...p } },
        forecastUsd: Math.round(est),
        actualUsd: Math.round(value),
        memo: { low: Math.round(est * 0.5), high: Math.round(est * 1.5), cashNowUsd: Math.round(q.usd * PIER_RULES.firstPayment), startAt: q.opensAt, facts: {} },
      });
    }
    proposeChoice(state, world, airline, 'network', m, ideas, true);
  }
}

// ─── Own work at the stations (2026-12-29, facilities.ts) ─────────────────────────

/** A week of own handling, a transfer team, a baggage system or a cargo centre once customers have come (USD). */
export interface FacilityEffect {
  /** Cheaper flights, fewer lost bags, more and quicker connections, better freight rates. */
  gain: number;
  others: number;
  othersWeek: number;
  run: number;
  writeOff: number;
  interest: number;
  net: number;
}
/** What missed connections cost, over the last seven days (USD). */
const missedUsdWeek = (state: GameState, airline: Airline, station: string): number => {
  let n = 0;
  for (const f of state.ops?.history ?? []) if (f.toId === station && state.routes[f.routeId]?.airlineId === airline.id && f.status === 'ok') n += f.transfer * missedShare(f.arrDelay);
  return n * MISSED_CONNECTION_EUR * (state.fx.USD ?? 1);
};
export function facilityEffect(state: GameState, world: EngineWorld, airline: Airline, station: string, p: FacilityPlan, others = true): FacilityEffect {
  const q = facilityQuote(state, world, airline, station, p);
  const years = p.kind === 'handling' ? HANDLING.lifeYears : p.kind === 'cargo' ? CARGO_CENTRE.lifeYears : TRANSFER[p.kind].lifeYears;
  const sim = copyOf(state);
  const a = sim.airlines[airline.id]!;
  const f = { id: 'plan', airportId: station, kind: p.kind, ...(p.size ? { size: p.size } : {}), startedAt: state.time, readyAt: state.time, open: true, dueUsd: 0, price: 0 };
  // A sorting system replaces the team and its running costs.
  const old = p.kind === 'transferSystem' ? facilitiesAt(airline, station).find((x) => x.kind === 'transferTeam') : undefined;
  let gain: number;
  if (p.kind === 'cargo') {
    // From last week's freight: half of its handling is done at this end.
    const week = state.finance[airline.id]?.history.at(-1);
    const usd = (state.fx.USD ?? 1) / (state.fx[airline.currency] ?? 1);
    let revenue = 0;
    for (const [id, r] of Object.entries(week?.routes ?? {})) if ([state.routes[id]?.originId, state.routes[id]?.destinationId].includes(station)) revenue += (r.cargoRevenue ?? 0) * usd;
    gain = Math.min(ownFreightPerWeek(state, airline, station), ((p.size ?? 50) * 1000) / 52) * 1000 * HANDLING_USD_PER_KG * 0.5 * CARGO_CENTRE.saves * priceLevelAt(state.time) + revenue * CARGO_CENTRE.rate * cargoFits(state, airline, station, p.size ?? 50);
  } else {
    // (The routes' results hold their connecting passengers already; counted twice until 2026-12-29.)
    const total = (s: GameState, x: Airline) => networkValue(s, world, x, station);
    a.facilities = [...(a.facilities ?? []).filter((x) => !(x.airportId === station && x.kind === 'transferTeam')), f];
    gain = total(sim, a) - total(state, airline);
    // Fewer passengers who miss their next flight, counted on the last days' flights.
    if (p.kind !== 'handling') gain += missedUsdWeek(state, airline, station) * ((old ? TRANSFER.transferTeam.missed : 1) - TRANSFER[p.kind].missed);
  }
  const y = facilityYear(state, world, airline, f, others ? 1 : 0);
  const run = (y.run - (old ? facilityYear(state, world, airline, old).run : 0)) / 52;
  const writeOff = q.usd / years / 52;
  const interest = ((q.usd / 2) * PIER_INTEREST) / 52;
  return { gain, others: y.others / 52, othersWeek: y.othersWeek, run, writeOff, interest, net: gain + y.others / 52 - run - writeOff - interest };
}

/** What a facility or pier you have brings a week after its running costs (USD): the network with it and without it. */
export function ownedWorth(state: GameState, world: EngineWorld, airline: Airline, id: string): number | null {
  const bare = copyOf(state);
  const a = bare.airlines[airline.id]!;
  const f = airline.facilities?.find((x) => x.id === id);
  if (f?.open) {
    a.facilities = a.facilities!.filter((x) => x.id !== id);
    const e = facilityEffect(bare, world, a, f.airportId, { kind: f.kind, ...(f.size ? { size: f.size } : {}) }, false);
    // The last week's missed connections are already the fewer ones.
    const missed = f.kind === 'transferTeam' || f.kind === 'transferSystem' ? TRANSFER[f.kind].missed : 1;
    const more = missedUsdWeek(state, airline, f.airportId) * (1 - missed) * (1 / missed - 1);
    return e.gain + more - e.run + (f.othersSince === undefined ? 0 : facilityYear(state, world, airline, f).others / 52);
  }
  const pier = airline.piers?.find((x) => x.id === id);
  if (!pier?.open) return null;
  a.piers = a.piers!.filter((x) => x.id !== id);
  const g = gatesOf(a, pier.airportId);
  if (!g) return null;
  g.contact += pier.gates;
  const e = pierValueWeek(bare, world, a, pier.airportId, { gates: pier.gates, style: pier.style, joint: pier.share < 1 });
  return e.gain + e.rentSaved - e.run;
}

/** An investment must bring at least this share of its price a year, after write-off and interest (play-test, 2026-12-29:
 * heads bought an $ 18 m hall for $ 300 a week). */
export const WORTH_YEAR = 0.05;

/** Twice a year: what would pay at the stations? (Filed with network planning: operations decides on its own.) */
export function facilityReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const cashUsd = (airline.cash.amount * (state.fx.USD ?? 1)) / (state.fx[airline.currency] ?? 1);
  const settled = (state.finance[airline.id]?.history.length ?? 0) >= 26 && earning(state, airline);
  // (A group's cargo company has its own halls.)
  const sizes = cargoChannel(state, airline).kind === 'group' ? [] : CARGO_SIZES;
  for (const station of stationsOf(airline)) {
    if (!gatesOf(airline, station)) continue;
    const plans: FacilityPlan[] = [{ kind: 'handling' }, { kind: 'transferSystem' }, { kind: 'transferTeam' }, ...sizes.map((size): FacilityPlan => ({ kind: 'cargo', size }))];
    const ideas = new Map<string, ChoiceIdea[]>();
    for (const p of plans) {
      if (facilityProblem(state, world, airline.id, station, p)) continue;
      const q = facilityQuote(state, world, airline, station, p);
      // Only what the airline can spare; big things once it flies half a year and earns money (play-test, 2026-12-29).
      if (cashUsd < q.usd * 3) continue;
      if (q.usd > 2e6 && !settled) continue;
      const e = facilityEffect(state, world, airline, station, p);
      const est = judged(m, `facility|${station}|${p.kind}|${p.size ?? 0}|${state.time}`, e.net, e.gain + e.others);
      if (est * 52 < q.usd * WORTH_YEAR) continue;
      const group = p.kind.startsWith('transfer') ? 'transfer' : p.kind;
      const list = ideas.get(group) ?? ideas.set(group, []).get(group)!;
      list.push({
        kind: 'facility',
        target: `facility|${station}|${group}`,
        params: { airport: world.airportById.get(station)?.iata ?? station, what: p.kind, size: p.size ?? 0, cost: Math.round(q.usd), at: q.readyAt },
        command: { type: 'BuildFacility', airlineId: airline.id, payload: { airportId: station, ...p } },
        forecastUsd: Math.round(est),
        actualUsd: Math.round(e.net),
        memo: { low: Math.round(est * 0.5), high: Math.round(est * 1.5), cashNowUsd: Math.round(q.now), startAt: q.readyAt, facts: {} },
      });
    }
    for (const list of ideas.values()) proposeChoice(state, world, airline, 'network', m, list, true);
  }
}

// ─── Airports' own projects (2026-12-29, airportWorks.ts) ────────────────────────

/** What a project would mean for the airline once it is open (USD a year). */
export interface WorkOutlook {
  /** The airport's higher charges on today's flights. */
  charges: number;
  /** Flights you could add where the airport is full. */
  room: number;
  /** What rivals with new slots take from you. */
  rivals: number;
  net: number;
}
export function workOutlook(state: GameState, world: EngineWorld, airline: Airline, w: AirportWork): WorkOutlook {
  const weeks = state.finance[airline.id]?.history.slice(-8) ?? [];
  let revenue = 0;
  let left = 0;
  for (const x of weeks)
    for (const [id, r] of Object.entries(x.routes)) {
      const route = state.routes[id];
      if (!route || (route.originId !== w.airportId && route.destinationId !== w.airportId)) continue;
      revenue += r.revenue;
      // (Crews and aircraft take about a quarter of the revenue.)
      left += r.revenue * 0.75 - r.directCosts;
    }
  const year = (52 / Math.max(1, weeks.length)) * ((state.fx.USD ?? 1) / (state.fx[airline.currency] ?? 1));
  const full = slotAirport(w.airportId) ? Math.max(0, Math.min(1, (slotUse(world, w.airportId, w.opensAt, state) - 0.85) / 0.15)) : 0;
  const charges = yearAt(state, world, airline, w.airportId).usd * (1 + (roomAt(state, w.airportId)?.charges ?? 0)) * w.rise;
  const room = full * Math.min(0.15, w.slots) * Math.max(0, left * year);
  // Where hardly anybody new could come in, everybody's fares are safer.
  const rivals = full * w.slots * 0.04 * revenue * year;
  return { charges, room, rivals, net: room - charges - rivals };
}

/** What paying a share is worth a year: no higher charges, less the money's yearly cost. */
export const payValueYear = (w: AirportWork, o: WorkOutlook, share: number): number => o.charges - w.usd * share * (1 / WORK_RULES.waiverYears + PIER_INTEREST / 2);

/** Quarterly: which side to take on projects still to be decided at your airports. */
export function workReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const cashUsd = (airline.cash.amount * (state.fx.USD ?? 1)) / (state.fx[airline.currency] ?? 1);
  for (const w of state.airportWorks ?? []) {
    if (w.status !== 'planned' || w.says?.[airline.id] || !stationsOf(airline).includes(w.airportId)) continue;
    const o = workOutlook(state, world, airline, w);
    const { weight } = sayAt(state, world, airline, w.airportId);
    const p = approval(state, world, w);
    const ideas: ChoiceIdea[] = [];
    const add = (stance: Stance, share: number, year: number, cost: number) => {
      const est = judged(m, `work|${w.id}|${stance}|${state.time}`, year / 52, Math.abs(o.net) / 52);
      if (est < 2_000) return;
      ideas.push({
        kind: 'airportWork',
        target: `work|${w.id}`,
        params: { airport: world.airportById.get(w.airportId)?.iata ?? w.airportId, what: w.kind, name: w.name ?? '', stance, share: Math.round(share * 100), cost: Math.round(cost), at: w.decisionAt!, rise: Math.round(w.rise * 100) },
        command: { type: 'AirportStance', airlineId: airline.id, payload: { workId: w.id, stance, ...(share ? { share } : {}) } },
        forecastUsd: Math.round(est),
        actualUsd: Math.round(year / 52),
        memo: { low: Math.round(est * 0.4), high: Math.round(est * 1.6), cashNowUsd: Math.round(cost * WORK_RULES.payFirst), startAt: w.opensAt, facts: {} },
      });
    };
    // Your word changes the odds a little; against it, the charges too.
    if (o.net > 0) add('support', 0, o.net * weight, 0);
    else add('oppose', 0, -o.net * weight + p * o.charges * WORK_RULES.opposeRise * Math.min(1, 2 * sayAt(state, world, airline, w.airportId).share), 0);
    for (const share of WORK_RULES.payShares) if (cashUsd > w.usd * share * 2) add('pay', share, p * payValueYear(w, o, share) + o.net * weight, w.usd * share);
    proposeChoice(state, world, airline, 'network', m, ideas, true);
  }
}

// ─── Lounges (head of product) ──────────────────────────────────────────────────

/** Fewer premium passengers a week than this, and a contract lounge is the sensible answer. */
const LOUNGE_MIN_PREMIUM = 300;
/** Away from the bases several big flights a day have to fill it. */
const LOUNGE_AWAY_PREMIUM = 1_000;

/** Rooms worth trying together; the head compares them at the size the busiest hour needs. */
const LOUNGE_IDEAS: readonly { quality: LoungeQuality; features: LoungeFeature[] }[] = [
  { quality: 'standard', features: ['showers'] },
  { quality: 'premium', features: ['showers', 'rest'] },
  { quality: 'premium', features: ['dining', 'showers', 'rest'] },
];

/** A new lounge, or rebuilding one that is worn, crowded or far too big (2026-12-26: rooms, renewal, big outstations). */
export function loungeReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const shared = groundContext(state, world, airline.id)?.partnerLounges;
  for (const station of loungeSites(state, airline)) {
    // Away from the own bases a partner's lounge does (Austrian's guests use Swiss's in Zurich).
    const old = airline.lounges?.find((l) => l.airportId === station);
    if (old && old.readyAt > state.time) continue;
    const load = old ? loungeCrowding(state, airline.id, old).load : 0;
    if (old && loungeYears(old, state.time) < LOUNGE_AGE.freshYears + 1 && load <= 1.1) continue;
    const premium = premiumDeparturesPerWeek(state, airline.id, station);
    const away = !stationsOf(airline).includes(station);
    if (premium < (away ? LOUNGE_AWAY_PREMIUM : LOUNGE_MIN_PREMIUM) || (away && !old && shared?.has(station))) continue;
    // Seats for the busiest hour (about 18 % of a day's premium passengers at once) with a quarter to spare.
    const seats = Math.min(LOUNGE_SEATS[1], Math.max(LOUNGE_SEATS[0], Math.ceil(((premium / 7) * 0.18 * 1.25) / 10) * 10));
    const ideas: ChoiceIdea[] = [];
    for (const { quality, features } of LOUNGE_IDEAS) {
      const plan = { seats, quality, features: [...new Set([...(old?.features ?? []), ...features])] };
      const e = loungeEffect(state, world, airline.id, station, plan);
      if (!e) continue;
      const est = judged(m, `lounge|${station}|${quality}|${features.length}|${state.time}`, e.weekUsd, e.weekUsd * 0.6, m.specialty === 'premium');
      // Worth it only if it pays for itself within about ten years.
      if (est <= 0 || e.costUsd / est > 520) continue;
      ideas.push({
        kind: old ? 'renewLounge' : 'buildLounge',
        target: `lounge|${station}`,
        params: { airport: world.airportById.get(station)?.iata ?? station, seats, quality, features: plan.features.join(','), premium: Math.round(premium), months: old ? LOUNGE_REBUILD.months : LOUNGE_BUILD_MONTHS },
        command: old
          ? { type: 'RebuildLounge', airlineId: airline.id, payload: { airportId: station, ...plan } }
          : { type: 'BuildLounge', airlineId: airline.id, payload: { ...plan, airportId: station } },
        forecastUsd: Math.round(est),
        actualUsd: e.weekUsd,
        memo: { low: Math.round(est * 0.7), high: Math.round(est * 1.3), cashNowUsd: -e.costUsd, startAt: addMonths(state.time, old ? LOUNGE_REBUILD.months : LOUNGE_BUILD_MONTHS), facts: { costWeekUsd: Math.round((loungeRunUsdYear(plan) * priceLevelAt(state.time)) / 52), paxWeek: Math.round(premium) } },
      });
    }
    ideas.sort((x, y) => (y.forecastUsd ?? 0) - (x.forecastUsd ?? 0));
    if (ideas.length) proposeChoice(state, world, airline, 'product', m, ideas, true, true);
  }
}

// ─── Slots (head of network) ────────────────────────────────────────────────────

/**
 * Before each season's allocation (about two months before it starts): slots at the hours of full, profitable routes at
 * coordinated airports, to add flights next season; and a warning where slots held are used too little to keep.
 */
export function slotsReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const next = nextSeasonStart(state.time);
  const days = (next - state.time) / DAY;
  if (days < 40 || days > 75) return;
  // Slots used too little this season (lost at the season change): one message a season for all airports.
  const risks: { airport: string; count: number }[] = [];
  for (const [airportId, h] of Object.entries(state.slots ?? {})) {
    if (!h.weeks) continue;
    const atRisk = h.held.reduce((n, held, i) => n + (held > 0 && h.used[i]! / h.weeks < held * USE_IT_OR_LOSE_IT ? held - Math.round(h.used[i]! / h.weeks) : 0), 0);
    if (atRisk > 0) risks.push({ airport: world.airportById.get(airportId)?.iata ?? airportId, count: atRisk });
  }
  const told = airline.mgmt!.reviewed.slotsAtRisk;
  if (risks.length && (told === undefined || state.time - told > 90 * DAY)) {
    airline.mgmt!.reviewed.slotsAtRisk = state.time;
    risks.sort((a, b) => b.count - a.count);
    postMessage(state, { airlineId: airline.id, kind: 'slotsAtRisk', level: 'caution', params: { airport: risks.map((r) => `${r.airport} ${r.count}`).join(', '), count: risks.reduce((n, r) => n + r.count, 0), name: m.name } });
  }
  // Full, profitable routes touching a coordinated airport.
  const rows = state.finance[airline.id]?.history.slice(-4) ?? [];
  if (rows.length < 4) return;
  const needs = slotNeeds(state, world, airline.id);
  const asks: { route: Route; coordinated: string[]; lf: number; perWeek: number }[] = [];
  const usd = (state.fx.USD ?? 1) / (state.fx[airline.currency] ?? 1);
  for (const route of passengerRoutes(state, airline)) {
    const coordinated = [route.originId, route.destinationId].filter((id) => slotAirport(id));
    if (!coordinated.length) continue;
    const r = rows.map((w) => w.routes[route.id]).filter((x) => !!x);
    if (r.length < 4) continue;
    const seats = r.reduce((n, x) => n + x!.seats, 0);
    const lf = seats ? r.reduce((n, x) => n + x!.pax, 0) / seats : 0;
    const result = r.reduce((n, x) => n + x!.revenue - x!.directCosts, 0);
    if (lf < 0.85 || result <= 0) continue;
    // One more flight on a full route earns about a third of what a flight earns on average (rough; slots aren't sure).
    asks.push({ route, coordinated, lf, perWeek: (result / 4) * usd / Math.max(1, r[3]!.flights ?? 7) / 3 });
  }
  for (const { route, coordinated, lf, perWeek } of asks.sort((a, b) => b.perWeek - a.perWeek).slice(0, 3)) {
    // The route's own hours at each coordinated airport: the needs with and without it.
    const sim = copyOf(state);
    delete sim.routes[route.id];
    for (const [k, p] of Object.entries(sim.flights)) if (p.routeId === route.id) delete sim.flights[k];
    const without = slotNeeds(sim, world, airline.id);
    for (const airportId of coordinated) {
      const all = (needs.get(airportId) ?? []).flatMap((n, i) => (n - (without.get(airportId)?.[i] ?? 0) > 0 ? [i] : []));
      // One more round trip a day: at most 14 movements a week, spread over the route's hours.
      const step = Math.max(1, all.length / 14);
      const hours = [...new Set(Array.from({ length: Math.min(14, all.length) }, (_, k) => all[Math.floor(k * step)]!))];
      if (!hours.length || (state.slots?.[airportId]?.requests ?? []).some((n, i) => n > 0 && hours.includes(i))) continue;
      propose(state, world, airline, 'network', {
        kind: 'requestSlots',
        target: `slots|${airportId}|${route.id}`,
        params: { airport: world.airportById.get(airportId)?.iata ?? airportId, route: `${world.airportById.get(route.originId)?.iata}–${world.airportById.get(route.destinationId)?.iata}`, count: hours.length, lf: Math.round(lf * 100) },
        command: { type: 'RequestSlots', airlineId: airline.id, payload: { airportId, hours } },
        forecastUsd: Math.round(perWeek * 7),
        actualUsd: Math.round(perWeek * 7),
      });
    }
  }
}

// ─── Loyalty (head of revenue) ──────────────────────────────────────────────────

export function loyaltyReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  if (airline.loyalty) return;
  // Low-cost airlines rarely run one (Ryanair, Wizz: none worth the name).
  const model = airline.business?.model ?? 'network';
  if (model === 'lowcost' || model === 'ultralowcost') return;
  const routes = passengerRoutes(state, airline);
  if (routes.length < 5) return;
  const before = networkValue(state, world, airline);
  const sim = copyOf(state);
  const a = sim.airlines[airline.id]!;
  const name = `${airline.name.split(' ')[0]} Miles`.slice(0, 30);
  startProgramme(sim, airline.id, name);
  // A grown programme: members as many as its value draws.
  a.loyalty!.memberShare = MEMBER_SHARE.base + MEMBER_SHARE.perValue * programmeValue(sim, a);
  const after = networkValue(sim, world, a);
  // Costs: running it (partners buying points pay part), and award seats taken out of sale (about a third would have sold).
  const week = state.finance[airline.id]?.history.at(-1);
  const pax = Object.values(week?.routes ?? {}).reduce((n, s) => n + s.pax, 0);
  const revenue = weeklyRevenueUsd(state, airline);
  const eurUsd = (state.fx.USD ?? 1) / (state.fx.EUR ?? 1);
  const members = (pax * a.loyalty!.memberShare * 52) / TRIPS_PER_MEMBER;
  const admin = ((members * (ADMIN_EUR_MEMBER_YEAR - PARTNER_SALES_EUR_MEMBER_YEAR)) / 52) * eurUsd;
  // Award seats: the points members earn, at what a point is worth, less those that expire; about half the award seats
  // would otherwise have been sold.
  const earned = revenue / eurUsd * Math.min(1, a.loyalty!.memberShare * MEMBER_SPEND) * a.loyalty!.earn;
  const awards = earned * POINT_VALUE_EUR * (1 - BREAKAGE) * eurUsd * 0.5;
  const value = after - before - admin - awards;
  const est = judged(m, `loyalty|${airline.id}|${state.time}`, value, after - before);
  if (est <= 0) return;
  propose(state, world, airline, 'revenue', {
    kind: 'startLoyalty',
    target: 'loyalty|start',
    params: { name, members: Math.round(members), share: Math.round(a.loyalty!.memberShare * 100) },
    command: { type: 'StartLoyalty', airlineId: airline.id, payload: { name } },
    forecastUsd: Math.round(est),
    actualUsd: Math.round(value),
  });
}

// ─── Alliances and codeshares (head of network) ────────────────────────────────

/** Candidates for a codeshare: airlines flying most to the airline's stations that would agree. */
function codeshareCandidates(state: GameState, world: EngineWorld, airline: Airline, n: number): string[] {
  const real = world.realAirlines;
  if (!real) return [];
  const stations = new Set(stationsOf(airline));
  const weekly = new Map<string, number>();
  for (const r of real.byId.values()) {
    if (r.id === airline.realId) continue;
    let k = 0;
    for (const x of real.routesOf(r.id)) if (stations.has(x.a) || stations.has(x.b)) k += (x.weeklyAB ?? 3) + (x.weeklyBA ?? 3);
    if (k > 0) weekly.set(r.id, k);
  }
  return [...weekly]
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id)
    .filter((id) => !codeshareRefusal(state, world, airline, id))
    .slice(0, n);
}

export function partnersReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const conn = networkValue(state, world, airline);
  const usdYear = (x: number) => x / 52;
  // An alliance the airline qualifies for (all the alliance's points met).
  const m0 = membershipOf(state, world, airline);
  if (!m0 && !airline.ownAlliance) {
    const revenue = weeklyRevenueUsd(state, airline);
    const ideas: ChoiceIdea[] = [];
    for (const al of REAL_ALLIANCES) {
      const c = allianceChecks(state, world, airline, al);
      if (!Object.values(c.checks).every(Boolean)) continue;
      const sim = copyOf(state);
      const a = sim.airlines[airline.id]!;
      a.allianceMembership = { alliance: al.id, status: 'member', at: state.time };
      composePartners(sim, world, a);
      // Feed from the members, plus their sales and frequent flyers (the alliance's pull on travellers, about half of it
      // turning into revenue).
      const feed = networkValue(sim, world, a) - conn;
      const pull = revenue * 0.03;
      const fee = annualFeeUsd(state, airline);
      const value = feed + pull - usdYear(fee);
      const est = judged(m, `alliance|${al.id}|${state.time}`, value, feed + pull);
      if (est <= 0) continue;
      ideas.push({
        kind: 'applyAlliance',
        target: 'alliance|apply',
        params: { alliance: al.name, sponsor: c.sponsor ?? '' },
        command: { type: 'ApplyAlliance', airlineId: airline.id, payload: { alliance: al.id } } as Command,
        forecastUsd: Math.round(est),
        actualUsd: Math.round(value),
        memo: { low: Math.round(est * 0.6), high: Math.round(est * 1.4), cashNowUsd: -Math.round(joinFeeUsd(state, airline)), startAt: state.time + 365 * DAY, facts: { feeYearUsd: Math.round(fee) } },
      });
    }
    proposeChoice(state, world, airline, 'network', m, ideas, true);
  }
  // Codeshares: the airlines flying most to the stations that would sign, by the connecting passengers they would add.
  if ((airline.codeshares?.length ?? 0) >= 12) return;
  const ideas: ChoiceIdea[] = [];
  for (const id of codeshareCandidates(state, world, airline, 4)) {
    const sim = copyOf(state);
    const a = sim.airlines[airline.id]!;
    (a.codeshares ??= []).push({ partnerId: id, since: state.time });
    composePartners(sim, world, a);
    const value = networkValue(sim, world, a) - conn;
    const est = judged(m, `codeshare|${id}|${state.time}`, value, value);
    if (est <= 0) continue;
    ideas.push({
      kind: 'signCodeshare',
      target: 'codeshare|sign',
      params: { partner: world.realAirlines?.byId.get(id)?.name ?? id },
      command: { type: 'SignCodeshare', airlineId: airline.id, payload: { partnerId: id } } as Command,
      forecastUsd: Math.round(est),
      actualUsd: Math.round(value),
      memo: { low: Math.round(est * 0.6), high: Math.round(est * 1.4), cashNowUsd: 0, startAt: state.time, facts: {} },
    });
  }
  // One partner at a time: the next is looked at with this one's passengers counted (2026-12-24).
  proposeChoice(state, world, airline, 'network', m, ideas, true);
}

/** The hub and partner reviews by day of the month. */
export function hubDailyStep(state: GameState, world: EngineWorld, airline: Airline, heads: Partial<Record<string, Manager>>, job: (id: string, run: () => number | void) => void): void {
  const date = toDate(state.time);
  const day = date.getUTCDate();
  const month = date.getUTCMonth();
  if (day === 8 && heads.operations) job('gates', () => gatesReview(state, world, airline, heads.operations!));
  if (day === 10 && month % 3 === 0 && heads.network) job('hubBuild', () => {
    gateContractReview(state, world, airline, heads.network!);
    if (month === 3) pierReview(state, world, airline, heads.network!);
    workReview(state, world, airline, heads.network!);
    if (month === 0 || month === 6) facilityReview(state, world, airline, heads.network!);
  });
  if (day === 9 && heads.network) job('slots', () => slotsReview(state, world, airline, heads.network!));
  if (day === 26 && heads.revenue) job('campaigns', () => campaignReview(state, world, airline, heads.revenue!));
  if (day === 14 && heads.revenue) job('cards', () => cardReview(state, world, airline, heads.revenue!));
  if (date.getUTCDay() === 1 && heads.fleet) job('leaseOut', () => leaseOutReview(state, world, airline, heads.fleet!));
  if (day === 18 && month % 3 === 0 && heads.flightops) job('simulators', () => simulatorReview(state, world, airline, heads.flightops!));
  if (day === 18 && [0, 2, 8].includes(month) && heads.hr) job('cadets', () => cadetReview(state, world, airline, heads.hr!));
  if (day === 15 && charterSeller(state, airline)) job('holidays', () => holidayReview(state, world, airline));
  if (day === 13 && month % 3 === 0 && heads.revenue) job('loyalty', () => loyaltyReview(state, world, airline, heads.revenue!));
  if (day === 7 && month % 3 === 0 && heads.network) job('partners', () => partnersReview(state, world, airline, heads.network!));
  if (day === 21 && month % 3 === 0 && heads.product) job('lounges', () => loungeReview(state, world, airline, heads.product!));
}
