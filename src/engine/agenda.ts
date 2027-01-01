// When the heads bring a decision to the CEO (2026-12-24). As in a real airline they don't send a note for every idea:
// day-to-day matters wait for Monday's meeting, decisions about routes, aircraft and cabins for the monthly management
// meeting (the 2nd), and the big money (aircraft orders, bases, the business model) for the quarterly one, held with the
// February, May, August and November meetings once the quarter's results are known. Only what can't wait until then
// comes at once, with the reason. A young airline decides everything weekly.
import { OWN_KINDS } from '../data/managers';
import { cashMonths } from './treasury';
import type { Command } from './commands';
import { pairsOfAircraft } from './schedule';
import { outOfSeason } from './seasons';
import { seasonDates } from './seasonPlan';
import { bedSeasons } from './holidays';
import type { Airline, GameState, Proposal } from './state';
import { MINUTES_PER_DAY, toDate, type SimTime } from './time';

const DAY = MINUTES_PER_DAY;
export type MeetingKind = 'weekly' | 'monthly' | 'quarterly';
/** Day of the month of the management meeting; months (0 = January) in which it is the quarterly one. */
export const MEETING_DAY = 2;
const QUARTER_MONTHS = [1, 4, 7, 10];
/** An airline decides weekly until its first route has flown this long. */
const YOUNG_DAYS = 91;
/** Undecided matters stay on the table this long after the meeting; day-to-day ones lapse sooner, the next Mondays bring
 * fresh figures. */
export const TABLE_DAYS = 28;
const TABLE_DAYS_WEEKLY = 14;

const QUARTERLY: ReadonlySet<string> = new Set([
  'fleetOrder', 'growthOrder', 'basePlan', 'switchModel', 'foundSubsidiary', 'unbundle', 'applyAlliance', 'startLoyalty', 'buildHangar', 'buildLounge', 'gateContract', 'ownPier', 'facility', 'airportWork', 'trainingCentre', 'simulator', 'pilotSchool',
  'sponsoring', 'foundHolidays', 'closeHolidays', 'cabinProgramme', 'catererTender', 'cabinLook', 'newUniform', 'renewLounge', 'financeIpo', 'financeDividend', 'leaseFreighter', 'convertFreighter',
]);

/** Everything the airline has flown so far is less than three months old (or it doesn't fly yet). */
export function isYoung(state: GameState, airline: Airline): boolean {
  return !Object.values(state.routes).some((r) => r.airlineId === airline.id && !r.charter && state.time - r.openedAt >= YOUNG_DAYS * DAY);
}

export function meetingKind(state: GameState, airline: Airline, kind: string): MeetingKind {
  if (isYoung(state, airline) || OWN_KINDS.has(kind)) return 'weekly';
  return QUARTERLY.has(kind) ? 'quarterly' : 'monthly';
}

/** The next meeting of a kind, today's included. */
export function meetingAt(time: SimTime, kind: MeetingKind): SimTime {
  const today = Math.floor(time / DAY) * DAY;
  for (let d = 0; ; d++) {
    const at = today + d * DAY;
    const date = toDate(at);
    if (kind === 'weekly' ? date.getUTCDay() === 1 : date.getUTCDate() === MEETING_DAY && (kind === 'monthly' || QUARTER_MONTHS.includes(date.getUTCMonth()))) return at;
  }
}

type Matter = Pick<Proposal, 'kind' | 'params' | 'command' | 'effectiveAt' | 'options'>;
const steps = (c: Command): Command[] => (c.type === 'ApplyPlan' ? c.payload.commands.flatMap(steps) : [c]);

/** Why a matter can't wait until `until`, with the day it is about; null when it can. */
export function urgency(state: GameState, airline: Airline, p: Matter, until: SimTime): { reason: string; at?: SimTime } | null {
  if (p.kind === 'startupPlan') return { reason: 'startup' };
  if (p.kind === 'crisisPlan') return { reason: 'crisis' };
  if (p.kind === 'wageOffer') return { reason: 'talks' };
  if (p.kind === 'closeFindings') return { reason: 'date', at: Number(p.params.due) };
  if (p.kind === 'matchSale') return { reason: 'closes', at: Number(p.params.until) };
  if (p.kind === 'crewPlan' || p.kind === 'payUp') return { reason: 'crews' };
  if (p.kind === 'financeLoan' || p.kind === 'financeSaleLeaseback') return (cashMonths(state, airline) ?? 9) < 1.5 ? { reason: 'cash' } : null;
  if (p.kind === 'specialDays') {
    const at = Number(p.params.main);
    return at - 21 * DAY < until ? { reason: 'date', at } : null;
  }
  for (const c of steps(p.command)) {
    if (c.type === 'AirportStance') {
      const at = state.airportWorks?.find((w) => w.id === c.payload.workId)?.decisionAt;
      if (at !== undefined && at <= until) return { reason: 'closes', at };
    } else if (c.type === 'BidCharter') {
      const at = state.charter?.tenders[c.payload.tenderId ?? '']?.closesAt;
      if (at !== undefined && at <= until) return { reason: 'closes', at };
    } else if (c.type === 'SignLeaseOut') {
      const at = airline.leaseAds?.find((x) => x.aircraftId === c.payload.aircraftId)?.offers.find((o) => o.id === c.payload.offerId)?.until;
      if (at !== undefined && at <= until + 7 * DAY) return { reason: 'closes', at };
    } else if (c.type === 'AnswerLessee') {
      const at = airline.leasedOut?.find((x) => x.id === c.payload.id)?.ask?.until;
      if (at !== undefined && at <= until) return { reason: 'closes', at };
    } else if (c.type === 'SignCard') {
      const at = airline.loyalty?.card?.tender?.until;
      if (at !== undefined && at <= until) return { reason: 'closes', at };
    } else if (c.type === 'SignBeds') {
      // The better price ends on that day.
      const at = bedSeasons(state.time).find((s) => s.start === c.payload.season)?.until;
      if (at !== undefined && at <= until) return { reason: 'closes', at };
    } else if (c.type === 'ExtendLease' || c.type === 'ReturnLease') {
      const at = state.aircraft[c.payload.aircraftId]?.lease?.endAt;
      if (at !== undefined && at - 30 * DAY < until) return { reason: 'leaseEnds', at };
    } else if (c.type === 'AcquireAircraft') {
      const auction = c.payload.how === 'auction' ? state.market.auctions?.find((l) => l.id === c.payload.offerId)?.closesAt : undefined;
      if (auction !== undefined && auction <= until) return { reason: 'closes', at: auction };
      const old = c.payload.plan?.replaces ? state.aircraft[c.payload.plan.replaces]?.lease?.endAt : undefined;
      if (old !== undefined && old - 90 * DAY < until) return { reason: 'leaseEnds', at: old };
    } else if (c.type === 'SetLayout') {
      const first = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.typeId === c.payload.typeId && a.status === 'delivering' && !a.layoutId).sort((a, b) => a.deliveryAt - b.deliveryAt)[0];
      if (first && first.deliveryAt <= until + DAY) return { reason: 'arrives', at: first.deliveryAt };
    } else if (c.type === 'OpenRoute' || c.type === 'UpdateTimetable') {
      // An aircraft without any work now costs its rent every day.
      const ids = c.type === 'OpenRoute' ? [c.payload.aircraftId] : c.payload.routes.flatMap((r) => r.flights.map((f) => f.aircraftId));
      if (ids.some((id) => state.aircraft[id]?.status === 'active' && !pairsOfAircraft(state, id).some((f) => state.routes[f.routeId] && !outOfSeason(state.routes[f.routeId]!, state.time)))) return { reason: 'idle' };
      // Work for an aircraft on its way: HR needs the time until it arrives for its crews.
      const coming = c.type === 'OpenRoute' ? state.aircraft[c.payload.aircraftId] : undefined;
      if (coming?.status === 'delivering' && coming.deliveryAt - 42 * DAY <= until) return { reason: 'arrives', at: coming.deliveryAt };
    }
  }
  // A timetable for a coming season: the slots must be asked for in time, later changes announced 15 days ahead.
  if (p.effectiveAt !== undefined) {
    const { deadline } = seasonDates(p.effectiveAt);
    if (deadline > state.time && deadline <= until) return { reason: 'slots', at: deadline };
    if (p.effectiveAt - 15 * DAY <= until) return { reason: 'date', at: p.effectiveAt };
  }
  return null;
}

/** Puts a new matter on the agenda of its meeting, or on the CEO's desk at once. */
export function schedule(state: GameState, airline: Airline, p: Proposal): void {
  const kind = meetingKind(state, airline, p.kind);
  const at = meetingAt(state.time, kind);
  const why = urgency(state, airline, p, at);
  if (why) {
    p.urgent = why;
    return;
  }
  p.meeting = { kind, at };
  p.held = true;
  p.expiresAt = at + (p.expiresAt - p.at) + DAY;
}

/** Before the CEO now: urgent matters, answers to their questions, and what a meeting has put on the table. */
export const onTable = (p: Proposal): boolean => !p.held;
export const openNow = (airline: Airline | undefined): Proposal[] => (airline?.mgmt?.proposals ?? []).filter(onTable);
/** Prepared for a coming meeting, soonest first. */
export const prepared = (airline: Airline): Proposal[] => (airline.mgmt?.proposals ?? []).filter((p) => p.held).sort((a, b) => (a.meeting?.at ?? 0) - (b.meeting?.at ?? 0));

/** The matters whose meeting is today (all of them for an extraordinary meeting) come to the table. Returns how many. */
export function release(state: GameState, airline: Airline, all = false): number {
  let n = 0;
  for (const p of airline.mgmt?.proposals ?? []) {
    if (!p.held || !p.meeting) continue;
    const today = p.meeting.at <= state.time;
    if (today || all) {
      delete p.held;
      p.meeting = { kind: today ? p.meeting.kind : 'extra', at: Math.floor(state.time / DAY) * DAY };
      p.expiresAt = Math.max(p.expiresAt, state.time + (OWN_KINDS.has(p.kind) ? TABLE_DAYS_WEEKLY : TABLE_DAYS) * DAY);
      n++;
      continue;
    }
    // Something changed meanwhile (an aircraft lost its work, cash ran low): it can no longer wait.
    const why = urgency(state, airline, p, p.meeting.at);
    if (why) {
      delete p.held;
      delete p.meeting;
      p.urgent = why;
      p.expiresAt = Math.max(p.expiresAt, state.time + TABLE_DAYS * DAY);
    }
  }
  return n;
}

/** The next management meeting's date, for the screens. */
export function nextManagementMeeting(time: SimTime): { at: SimTime; quarterly: boolean } {
  const at = meetingAt(time + DAY, 'monthly');
  return { at, quarterly: QUARTER_MONTHS.includes(toDate(at).getUTCMonth()) };
}
