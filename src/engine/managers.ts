// Managers (Phase 8.3). Each department — network planning, revenue management, fleet, maintenance, HR — can have a
// head. The player decides per department how far the head may go: only advise, act after the player's OK (a proposal
// inbox), or decide alone (also while the player is away in real-clock games). Heads judge their decisions with an
// error that shrinks with skill (a matching specialty helps), so weak managers sometimes set a bad fare or open a losing
// route; every decision keeps the manager's forecast next to the real effect, shown a few weeks later. Good heads also
// help without deciding anything: fewer technical failures, more recruits, cheaper lease extensions. They cost a
// salary, and the best ones are poached by other airlines.
import { hangarOthers } from './facilities';
import { clonePlain } from './clone';
import { POSTS } from '../data/safety';
import { headAt, postsDailyStep, tidyPosts } from './posts';
import { auditReview, flyingReview, measureReview } from './safety';
import { crewsFit, crewsReady } from './routeStart';
import { MEETING_DAY, onTable, release, schedule } from './agenda';
import { bufferReview, costReport, extraPayReview, hushkitReview, ipoReview, seasonalCrewReview, spareReview, standbyReview } from './deptWork';
import { looks, newHeadFromOutside, stepBack, stepUp, teamsDailyStep } from './teams';
import { careerNoise, careersDailyStep, coloured, noteCareer, remember, returning, traitsOf } from './careers';
import { fareLean, leaning, leant } from './directions';
import { DIRECTION, LEAN } from '../data/directions';
import { severanceMonths } from './budget';
import { CHANGE } from '../data/seasonPlan';
import { beforeSeason, seasonToPlan } from './seasonPlan';
import { changeOf, suggestDates } from './dateFlights';
import { specialPeriods } from './specialDays';
import { charterReview } from './charterSales';
import { cargoFleetReview } from './cargoMgmt';
import { treasuryReview } from './treasury';
import { hubDailyStep } from './hubMgmt';
import { bucketPriceReview, flightFareReview, limitReview } from './revenueMgmt';
import { rivalSaleReview } from './rivalAds';
import { holidayWorth } from './holidays';
import { askIncentive, eagerness } from './incentives';
import { growthIdea } from './airportTalks';
import { isYoung } from './agenda';
import { guaranteeHolds } from './payTalks';
import { unit } from './hash';
import { climateOf } from './climate';
import { applyDesignation, bilateralView, designatingSides, legRights } from './trafficRights';
import { stationAircraft, stationsOf } from './bases';
import { rightsAllow } from './trafficRights';
import { iataSeasonAt, nextPeriod, outOfSeason } from './seasons';
import { holdMeeting, modelParts, opinionsOn, seasonParts } from './committee';
import { modelDestinations, planOf } from './modelPlans';
import type { Airport } from '../data/types';
import { catererReview, diningReview, lookReview } from './diningReview';
import { careReview, trainingReview, uniformReview } from './crewReview';
import { arrivalCabinReview, BRAND_SETTLES, brandPointUsd, brandReview, newSeatsReview, onboardReview, productReview, weeklyPax } from './product';
import { addCargo, cargoReview } from './cargo';
import { acmiContractOf } from './charter';
import { certificateDate, certified, groupExtra, groupStations, subsidiaryCosts } from './group';
import { subsidiaryHandovers } from './handover';
import { regulatedRange } from '../data/eras';
import { crewHoursFactor, crewPayFactor, effectiveModel, minTurn, modelContext, overheadFactor, ownerRefuses, setupOf, switchCostUsd, withModel } from './businessModel';
import { MODELS, SEVERANCE_WEEKS } from '../data/businessModels';
import { getAircraftType, isFreighter, type AircraftType } from '../data/aircraft';
import { HANGAR_LIFE_YEARS, HANGARS, OWN_HANGAR_PRICE_SHARE, PROGRAMME, type HangarSize } from '../data/maintenance';
import {
  ARRIVALS_PER_WEEK,
  DEPARTMENTS,
  FOREIGN_CANDIDATES,
  HEADHUNT,
  MAX_CANDIDATES,
  STAY_WEEKS,
  JUDGEMENT_NOISE,
  MANAGER_SEVERANCE_MONTHS,
  managerName,
  PROPOSAL_DAYS,
  REVEAL_DAYS,
  SALARY_USD,
  SKILL_ODDS,
  SPECIALTIES,
  SPECIALTY_NOISE,
  type AuthorityLimit,
  AUTHORITY_MAX_USD,
  AUTHORITY_MIN_USD,
  AUTHORITY_SHARE,
  CEO_KINDS,
  OWN_KINDS,
  type Delegation,
  type Department,
} from '../data/managers';
import { stationOf } from './bases';
import { applyCommand, draftRoute, fareRange, type Command, type CommandResult } from './commands';
import { book, postMessage } from './core';
import { crewCostPerBlockHourUsd, crewPayPerDayUsd, crewShortfall, crewSurplus } from './crews';
import { ratingFamily } from '../data/crews';
import { priceLevelAt } from './era';
import { aiRouteKey, competitorsOn, homeFare, market, marketFareUsd, nearbyAirports, overheadPerDayUsd, routeWeek, totalCosts, WEEKLY_AVAILABLE_HOURS, roundTripHours, wageFactor, type RouteContext, type RoutePlan } from './economics';
import { behaviourOf, FARE_FLOOR, FARE_STEP_MIN } from './ai';
import { aircraftMarketValueUsd, bookPnl, earlyReturnFeeUsd, extensionRentUsd } from './fleet';
import { distanceKm } from './geo';
import { groundContext } from './hub';
import { checkOffer } from './maintenance';
import { convert, money } from './money';
import { planFor } from './operations';
import { aircraftHours, pairsOfAircraft, pairsOfRoute, specFlights, tripShape, validateSpecs, type FlightSpec } from './schedule';
import { goodGround, tripMisfit } from './flightTimes';
import { pnlCosts, type Aircraft, type Airline, type ClassFares, type GameState, type Management, type Manager, type OptionMemo, type Proposal, type ProposalOption, type Route, type WageTalks } from './state';
import { MINUTES_PER_DAY, simTime, startOfDay, toDate, weekdayOf, yearOf, type SimTime } from './time';
import { availability } from './marketCycle';
import { dayCount } from './timetable';
import { plannedTransfers, playerConnections, routeTransfers, shareConnections } from './transfers';
import { fleetPlanReview, moreOnOwnRoutes, retireReview, idleCostUsdWeek, unflown } from './fleetPlanning';
import { DENIED_TOO_MANY, EMPTY_FROM_NO_SHOWS, ENTRY_FARES, ENTRY_FARES_LEISURE, ENTRY_FARES_LOW, OVERBOOK_LEVELS, OVERBOOK_SHARE } from '../data/fares';
import { overbookLevel } from './bookings';
import { winterPlanReview } from './winter';
import { leaseIdea } from './leaseOutReview';
import { adOf, handoverUsd } from './leaseOut';
import { crisisFreeze, crisisReview } from './crisis';
import { BUSINESS_PLAN } from '../data/businessPlan';
import { growing, pursued } from './planGoals';
import { FLEET_PLAN } from '../data/fleetPlanning';
import { daysText, hhmm, preview, routeOptions, waveRebuild, draftSeason, type PlanOption } from './networkPlanning';
import { closureAt, conditionsOf } from './worldEvents';
import { upgradeReview } from './upgrades';
import { loyaltyPull } from './loyalty';
import { ratingOf } from './reputation';
import { CRISIS } from '../data/crisis';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
const WEEK = 7 * DAY;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

// Manager matters use their own stable numbers so they never change the game's other random events.
function h01(text: string): number {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}
/** A normally distributed number (mean 0, spread 1) from a text. */
export const gauss = (text: string) => Math.sqrt(-2 * Math.log(Math.max(1e-9, h01(`${text}|a`)))) * Math.cos(2 * Math.PI * h01(`${text}|b`));

/** How far off a manager's estimates are (share of the effect). */
export const noiseOf = (m: Manager, matches = false) => JUDGEMENT_NOISE[clamp(m.skill, 1, 5) - 1]! * (matches ? SPECIALTY_NOISE : 1) * (m.focus ?? 1) * (m.grudge ? DIRECTION.grudge : 1) * careerNoise(m) * (1 + POSTS.noise * (m.posts ?? 0));

const hubCountry = (world: EngineWorld, airline: Airline) => world.airportById.get(airline.hubId)?.country ?? 'AT';
const usdPerBook = (state: GameState, currency: string) => (state.fx.USD ?? 1) / (state.fx[currency] ?? 1);

// ─── People ──────────────────────────────────────────────────────────────────────

/** A made-up person: `pull` (about 0.5 … 2) shifts the odds towards better people (bigger, better-known airlines). */
export function makeManager(world: EngineWorld, airline: Airline, dept: Department, seed: string, skill?: number, pull = 1): Manager {
  let s = skill;
  if (!s) {
    const odds = SKILL_ODDS.map((p, i) => p * pull ** ((i - 2) / 2));
    const total = odds.reduce((n, p) => n + p, 0);
    const r = h01(`${seed}|skill`) * total;
    let acc = 0;
    s = 5;
    for (let i = 0; i < odds.length; i++) if (r < (acc += odds[i]!)) { s = i + 1; break; }
  }
  const specs = SPECIALTIES[dept];
  const country = hubCountry(world, airline);
  return {
    id: `M-${seed}`,
    dept,
    name: managerName(country, h01(`${seed}|first`), h01(`${seed}|last`), h01(`${seed}|abroad`) < FOREIGN_CANDIDATES ? h01(`${seed}|from`) : undefined),
    skill: s,
    experience: Math.round(2 + s * 4 + h01(`${seed}|exp`) * 6),
    specialty: h01(`${seed}|spec`) < 0.6 ? specs[Math.floor(h01(`${seed}|which`) * specs.length)]! : null,
    salaryUsd: Math.round((SALARY_USD[s - 1]! * (0.9 + 0.2 * h01(`${seed}|pay`))) / 1000) * 1000,
  };
}

/** A whole number drawn from a Poisson distribution with mean `mean` (a stable hash picks it). */
function poisson(mean: number, u: number): number {
  let p = Math.exp(-mean);
  let acc = p;
  let k = 0;
  while (u > acc && k < 30) {
    k++;
    p *= mean / k;
    acc += p;
  }
  return k;
}

/** How attractive the airline is to job seekers: size and reputation (about 0.5 … 2.2). */
function employerPull(state: GameState, airline: Airline): number {
  let fleet = 0;
  for (const a of Object.values(state.aircraft)) if (a.airlineId === airline.id) fleet++;
  const size = Math.min(2.2, 0.8 + 0.25 * Math.log2(1 + fleet));
  const r = state.reputation[airline.id];
  const rep = r ? Math.min(1.3, Math.max(0.7, (r.score / 60) * (0.7 + 0.3 * r.awareness))) : 0.8;
  return size * rep;
}

/** People looking for a job: more in downturns, when airlines cut back (the same cycle as the aircraft market). */
const jobMarket = (state: GameState) => Math.min(1.6, Math.max(0.75, availability(state) ** 0.5));

/** Expected candidates per department on the market at once (for the screen). */
export function candidateOutlook(state: GameState, airline: Airline): number {
  const stay = STAY_WEEKS.reduce((n, [a, b]) => n + (a + b) / 2, 0) / STAY_WEEKS.length;
  return ARRIVALS_PER_WEEK * employerPull(state, airline) * jobMarket(state) * stay;
}

/**
 * The job market for department heads, every Monday: candidates whose time is up have been hired elsewhere; new ones
 * arrive (a different number every week). `start` fills a first market as if it had been running for a few months.
 */
function candidateMarket(state: GameState, world: EngineWorld, airline: Airline, start = false): void {
  const mg = airline.mgmt!;
  const now = state.time;
  const thisWeek = Math.floor(now / WEEK);
  // Candidates from games before 2026-12-09 have no end date: they stay a few more weeks.
  for (const c of mg.candidates) c.until ??= now + Math.round(1 + h01(`${state.seed}|${c.id}|left`) * 5) * WEEK;
  mg.candidates = mg.candidates.filter((c) => c.until! > now);
  if (!start) mg.candidates.push(...returning(state, airline));
  const pull = employerPull(state, airline);
  const mean = ARRIVALS_PER_WEEK * pull * jobMarket(state);
  for (const week of start ? Array.from({ length: 12 }, (_, i) => thisWeek - 11 + i) : [thisWeek]) {
    for (const dept of DEPARTMENTS) {
      const seed = `${state.seed}|${airline.id}|${week}|${dept}`;
      const count = poisson(mean, h01(`${seed}|n`));
      for (let i = 0; i < count; i++) {
        if (mg.candidates.filter((c) => c.dept === dept).length >= MAX_CANDIDATES) break;
        const c = makeManager(world, airline, dept, `${seed}|${i}`, undefined, pull);
        const [lo, hi] = STAY_WEEKS[c.skill - 1]!;
        c.until = week * WEEK + Math.round(lo + h01(`${seed}|${i}|stay`) * (hi - lo)) * WEEK;
        if (c.until > now && !mg.candidates.some((x) => x.id === c.id)) mg.candidates.push(c);
      }
    }
  }
}

/** A candidate for a department turning up now (used by tests and scenarios). */
export function addCandidate(state: GameState, world: EngineWorld, airline: Airline, dept: Department): Manager {
  const c = makeManager(world, airline, dept, `${state.seed}|${airline.id}|extra|${dept}|${airline.mgmt!.candidates.length}|${state.time}`);
  c.until = state.time + 8 * WEEK;
  airline.mgmt!.candidates.push(c);
  return c;
}

/** What a headhunter costs for one department (a share of a good head's yearly salary). */
export function headhuntFeeUsd(state: GameState, world: EngineWorld, airline: Airline): number {
  const ref = { id: '', dept: 'network', name: '', skill: 3, experience: 0, specialty: null, salaryUsd: SALARY_USD[2] } as Manager;
  return Math.round(salaryUsdNow(world, airline, ref, state.time) * HEADHUNT.feeShare);
}

/** Hire a headhunter to find candidates for a department (paid now; they come in 4–8 weeks, mostly good ones). */
export function startHeadhunt(state: GameState, world: EngineWorld, airlineId: string, dept: Department): ManagerError | null {
  const airline = state.airlines[airlineId];
  if (!airline?.mgmt || !DEPARTMENTS.includes(dept)) return 'delegationInvalid';
  const mg = airline.mgmt;
  if (mg.searches?.some((x) => x.dept === dept)) return 'searchRunning';
  const fee = headhuntFeeUsd(state, world, airline);
  bookPnl(state, airline.id, 'overhead', -book(state, airline.id, 'management', money(-fee, 'USD')).amount);
  const [lo, hi] = HEADHUNT.weeks;
  (mg.searches ??= []).push({ dept, readyAt: state.time + Math.round(lo + h01(`${state.seed}|hunt|${airlineId}|${dept}|${state.time}`) * (hi - lo)) * WEEK });
  return null;
}

function finishSearches(state: GameState, world: EngineWorld, airline: Airline): void {
  const mg = airline.mgmt!;
  for (const s of mg.searches ?? []) {
    if (s.readyAt > state.time) continue;
    const seed = `${state.seed}|hunt|${airline.id}|${s.dept}|${s.readyAt}`;
    const [lo, hi] = HEADHUNT.found;
    const n = lo + Math.floor(h01(`${seed}|n`) * (hi - lo + 1));
    for (let i = 0; i < n; i++) {
      // Headhunters look among people in work: better ones than the open market brings.
      const c = makeManager(world, airline, s.dept, `${seed}|${i}`, undefined, employerPull(state, airline) * 2.5);
      c.headhunted = true;
      c.known = true;
      c.until = state.time + Math.round(HEADHUNT.stayWeeks[0] + h01(`${seed}|${i}|stay`) * (HEADHUNT.stayWeeks[1] - HEADHUNT.stayWeeks[0])) * WEEK;
      mg.candidates.push(c);
    }
    postMessage(state, { airlineId: airline.id, kind: 'headhuntDone', level: 'info', params: { dept: s.dept, count: n } });
  }
  mg.searches = (mg.searches ?? []).filter((s) => s.readyAt > state.time);
}

/** Every human airline gets a management record (no heads yet; HR decides alone if crews were planned automatically). */
export function ensureMgmt(state: GameState, world: EngineWorld): void {
  for (const airline of Object.values(state.airlines)) {
    if (airline.controller !== 'human' || airline.mgmt) continue;
    airline.mgmt = {
      heads: {},
      delegation: { network: 'limits', revenue: 'limits', fleet: 'limits', maintenance: 'limits', operations: 'auto', product: 'limits', cargo: 'limits', charter: 'limits', finance: 'limits', safety: 'limits', hr: 'limits', flightops: airline.crew?.auto === false ? 'approve' : 'limits' },
      authorityV: 1,
      candidates: [],
      proposals: [],
      decisions: [],
      reviewed: {},
      idleSince: {},
    };
    candidateMarket(state, world, airline, true);
  }
}

/** Crews are planned, hired and trained without asking at these levels. */
const plansAlone = (level: Delegation) => level === 'auto' || level === 'limits';

/** A taken-over airline comes with its heads of department (experienced, skill 3–4). */
export function appointHeads(state: GameState, world: EngineWorld, airlineId: string, delegation: Partial<Record<Department, Delegation>>): void {
  ensureMgmt(state, world);
  const airline = state.airlines[airlineId]!;
  for (const dept of DEPARTMENTS) {
    const seed = `${state.seed}|${airlineId}|takeover|${dept}`;
    airline.mgmt!.heads[dept] = { ...makeManager(world, airline, dept, seed, h01(`${seed}|level`) < 0.5 ? 3 : 4), hiredAt: state.time, known: true };
  }
  Object.assign(airline.mgmt!.delegation, delegation);
  if (airline.crew) airline.crew.auto = plansAlone(airline.mgmt!.delegation.flightops);
}

/**
 * The heads of department working for an airline: its own, and for a subsidiary the parent's where it has none of its
 * own (2026-12-08: a group's network, fleet and revenue departments plan for all its airlines, as at Lufthansa Group).
 */
export const GROUP_DEPARTMENTS: ReadonlySet<Department> = new Set<Department>(['network', 'revenue', 'fleet', 'cargo', 'charter']);
export function headsOf(state: GameState, airline: Airline): Partial<Record<Department, Manager>> {
  const parent = airline.parentId ? state.airlines[airline.parentId] : undefined;
  const out: Partial<Record<Department, Manager>> = {};
  for (const d of DEPARTMENTS) {
    // Crews and unions, maintenance, safety and the day's operation stay with each airline (own certificate, own staff).
    const m = headAt(airline, d) ?? (GROUP_DEPARTMENTS.has(d) ? headAt(parent, d) : undefined);
    if (m) out[d] = m;
  }
  return out;
}

/** A manager's yearly salary in USD of the day (hub country's wage level, prices of the year). */
export const salaryUsdNow = (world: EngineWorld, airline: Airline, m: Manager, time: SimTime) => m.salaryUsd * (1 + POSTS.pay * (m.posts ?? 0)) * wageFactor(world, hubCountry(world, airline)) * priceLevelAt(time);

export type ManagerError = 'candidateUnknown' | 'noManager' | 'proposalUnknown' | 'adviceOnly' | 'delegationInvalid' | 'searchRunning';

function payOff(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  // A deputy who only stood in goes back to the team.
  if (m.acting) return;
  // On notice anyway: they go a little earlier, nothing is owed.
  if (m.notice) return remember(state, airline.mgmt!, m, m.notice.why, m.notice.to);
  remember(state, airline.mgmt!, m, 'letGo');
  const usd = (salaryUsdNow(world, airline, m, state.time) * severanceMonths(state, airline, m, MANAGER_SEVERANCE_MONTHS)) / 12;
  const paid = -book(state, airline.id, 'management', money(-Math.round(usd), 'USD')).amount;
  bookPnl(state, airline.id, 'overhead', paid);
}

export function hireManager(state: GameState, world: EngineWorld, airlineId: string, candidateId: string): ManagerError | null {
  const airline = state.airlines[airlineId]!;
  const mg = airline.mgmt!;
  const c = mg.candidates.find((x) => x.id === candidateId);
  if (!c) return 'candidateUnknown';
  const old = mg.heads[c.dept];
  if (old) payOff(state, world, airline, old);
  mg.heads[c.dept] = { ...c, hiredAt: state.time };
  noteCareer(mg.heads[c.dept]!, state.time, 'hired', { dept: c.dept });
  mg.alumni = mg.alumni?.filter((a) => a.id !== c.id);
  delete mg.left?.[c.dept];
  tidyPosts(mg);
  newHeadFromOutside(state, airline, c.dept, old, c.skill);
  mg.candidates = mg.candidates.filter((x) => x.id !== candidateId);
  postMessage(state, { airlineId, kind: 'managerHired', level: 'info', params: { name: c.name, dept: c.dept, skill: c.skill } });
  return null;
}

export function fireManager(state: GameState, world: EngineWorld, airlineId: string, dept: Department): ManagerError | null {
  const airline = state.airlines[airlineId]!;
  const m = airline.mgmt!.heads[dept];
  if (!m) return 'noManager';
  payOff(state, world, airline, m);
  delete airline.mgmt!.heads[dept];
  airline.mgmt!.proposals = airline.mgmt!.proposals.filter((p) => p.dept !== dept);
  // Someone who only stood in goes back to the team; otherwise the deputy steps up.
  if (m.acting) stepBack(airline, dept, m);
  else stepUp(state, airline, dept);
  tidyPosts(airline.mgmt!);
  return null;
}

export function setDelegation(state: GameState, airlineId: string, dept: Department, level: Delegation, limit?: AuthorityLimit): ManagerError | null {
  const airline = state.airlines[airlineId]!;
  if (!DEPARTMENTS.includes(dept) || !['advise', 'approve', 'limits', 'auto'].includes(level)) return 'delegationInvalid';
  if (limit !== undefined && !(limit in AUTHORITY_SHARE)) return 'delegationInvalid';
  airline.mgmt!.delegation[dept] = level;
  if (limit !== undefined) (airline.mgmt!.limits ??= {})[dept] = limit;
  if (dept === 'flightops' && airline.crew) airline.crew.auto = plansAlone(level);
  // Waiting proposals follow the new level (advice can't be approved; nothing waits when the head decides alone).
  for (const p of airline.mgmt!.proposals) if (p.dept === dept) p.advice = level === 'advise';
  return null;
}

// ─── Help without deciding ──────────────────────────────────────────────────────

/** Technical failures happen this much more or less often (a good head of maintenance: reliability engineering). */
export function reliabilityFactor(airline: Airline | undefined, wide: boolean): number {
  const m = headAt(airline, 'maintenance');
  if (!m) return 1;
  return (1.1 - 0.05 * m.skill - (m.specialty === (wide ? 'widebody' : 'narrowbody') ? 0.03 : 0)) * leant(airline, 'maintenance', 1, { reliable: LEAN.reliableFailures, lean: LEAN.leanFailures }) * (1 + ((m.team ?? 1) - 1) * 0.35);
}

/** Candidates the job market offers (a good head of HR finds more). */
export function recruitingFactor(airline: Airline | undefined): number {
  const m = headAt(airline, 'hr');
  if (!m) return 1;
  return 0.9 + 0.05 * m.skill + (m.specialty === 'recruiting' ? 0.05 : 0) - ((m.team ?? 1) - 1) * 0.3;
}

/** Lease extensions at this share of the market rent (a good head of fleet negotiates). */
export function leaseRentFactor(airline: Airline | undefined): number {
  const m = headAt(airline, 'fleet');
  if (!m) return 1;
  return 1.04 - 0.02 * m.skill - (m.specialty === 'leasing' ? 0.01 : 0);
}

// ─── Proposals and decisions ────────────────────────────────────────────────────

let actedToday = 0;
let proposedToday = 0;

type Idea = Pick<Proposal, 'kind' | 'params' | 'target' | 'command' | 'forecastUsd' | 'actualUsd' | 'changes' | 'effectiveAt'> & Partial<Pick<Proposal, 'options' | 'exclusive' | 'alternatives' | 'parts'>>;

function record(state: GameState, mg: Management, p: Proposal, by: 'manager' | 'player'): void {
  mg.decisions.push({ ...p, by, decidedAt: state.time, revealAt: state.time + REVEAL_DAYS * DAY });
  if (mg.decisions.length > 60) mg.decisions.splice(0, mg.decisions.length - 60);
  // The quarterly report names the biggest ones: the three with the largest effect of each of the last two quarters.
  if (!p.forecastUsd) return;
  const quarter = (at: number) => toDate(at).getUTCFullYear() * 4 + Math.floor(toDate(at).getUTCMonth() / 3);
  const now = quarter(state.time);
  const size = (d: { forecastUsd: number | null }) => Math.abs(d.forecastUsd ?? 0);
  const mine = { id: p.id, dept: p.dept, kind: p.kind, params: p.params, by, decidedAt: state.time, forecastUsd: p.forecastUsd, actualUsd: p.actualUsd, revealAt: state.time + REVEAL_DAYS * DAY };
  const same = [...(mg.biggest ?? []).filter((d) => quarter(d.decidedAt) === now), mine].sort((a, b) => size(b) - size(a)).slice(0, 3);
  mg.biggest = [...(mg.biggest ?? []).filter((d) => quarter(d.decidedAt) === now - 1), ...same];
}

/** How long a head leaves a turned-down idea about a route alone (days): seasons come once a year. */
const DECLINED_DAYS = { makeSeasonal: 330, other: 91 } as const;

/** A manager's idea: done at once if the department decides alone, else waiting in the inbox (or as advice). */
export function propose(state: GameState, world: EngineWorld, airline: Airline, dept: Department, idea: Idea): void {
  const mg = airline.mgmt!;
  // What is on the table stays; a paper still being prepared for a meeting is replaced by the newer one (2026-12-24).
  if (mg.proposals.some((p) => p.target === idea.target && !p.held)) return;
  // Bold heads promise a little more than they expect, careful ones less (2026-12-24).
  const head = headsOf(state, airline)[dept];
  const tone = <T extends { forecastUsd: number | null }>(x: T): T => (x.forecastUsd ? { ...x, forecastUsd: coloured(head, x.forecastUsd) } : x);
  idea = { ...tone(idea), ...(idea.options ? { options: idea.options.map((o) => ({ ...tone(o), memo: { ...o.memo, low: coloured(head, o.memo.low), high: coloured(head, o.memo.high) } })) } : {}) };
  // The department's authority (2026-12-19): within it the head decides alone, the rest waits for the CEO.
  const alone = decidesAlone(state, airline, dept, idea.kind, idea.forecastUsd);
  const declined = mg.declined?.[`${idea.kind}|${idea.target}`];
  if (!alone && declined !== undefined && state.time - declined < (idea.kind === 'makeSeasonal' ? DECLINED_DAYS.makeSeasonal : DECLINED_DAYS.other) * DAY) return;
  // Checked against what can really happen before the player sees it (2026-12-13): options that fail now are left out.
  if (!alone) {
    if (idea.options?.length) {
      const works = idea.options.filter((o) => tryCommand(state, world, o.command).ok);
      if (!works.length) return;
      if (works.length < idea.options.length) {
        const first = works[0]!;
        idea = { ...idea, options: works, kind: first.kind, params: first.params, command: first.command, forecastUsd: first.forecastUsd, actualUsd: first.actualUsd };
        for (const k of ['changes', 'effectiveAt', 'parts'] as const) {
          if (first[k] !== undefined) (idea as Record<string, unknown>)[k] = first[k];
          else delete (idea as Record<string, unknown>)[k];
        }
        if (works.length === 1) {
          delete idea.options;
          delete idea.exclusive;
        }
      }
    } else if (!tryCommand(state, world, idea.command).ok) return;
  }
  const p: Proposal = { ...idea, id: `P${state.nextId++}`, dept, at: state.time, expiresAt: state.time + (dept === 'fleet' ? FLEET_PLAN.proposalDays : PROPOSAL_DAYS) * DAY, advice: mg.delegation[dept] === 'advise' };
  // The other heads look at it (2026-12-08): their support or concerns travel with the proposal.
  const views = opinionsOn(state, world, airline, dept, p.command, p.id);
  if (views.length) p.opinions = views;
  for (const o of p.options ?? []) {
    const v = opinionsOn(state, world, airline, dept, o.command, `${p.id}${o.id}`);
    if (v.length) o.opinions = v;
  }
  if (alone) {
    if (applyCommand(state, world, p.command).ok) {
      record(state, mg, p, 'manager');
      actedToday++;
    }
    return;
  }
  schedule(state, airline, p);
  mg.proposals = mg.proposals.filter((x) => x.target !== p.target);
  mg.proposals.push(p);
  proposedToday++;
}

/** What a decision of this kind is under a delegation of authority (2026-12-19). */
export function authorityOf(kind: string): 'own' | 'limit' | 'ceo' {
  return OWN_KINDS.has(kind) ? 'own' : CEO_KINDS.has(kind) ? 'ceo' : 'limit';
}

/** A department's limit in US dollars of yearly effect: a share of the airline's last 12 months' revenue. */
export function authorityLimitUsd(state: GameState, airline: Airline, dept: Department): number {
  const fin = state.finance[airline.id];
  const months = fin?.months.slice(-12) ?? [];
  let revenue = months.reduce((n, m) => n + m.lines.revenue, 0);
  if (months.length < 12) {
    // Young airlines: the weeks flown so far scaled to a year.
    const weeks = fin?.history.slice(-13) ?? [];
    revenue = weeks.length ? (weeks.reduce((n, w) => n + w.lines.revenue, 0) / weeks.length) * 52 : 0;
  }
  const usd = revenue * usdPerBook(state, airline.currency);
  const share = AUTHORITY_SHARE[airline.mgmt?.limits?.[dept] ?? 'standard'];
  return Math.round(clamp(usd * share, AUTHORITY_MIN_USD, AUTHORITY_MAX_USD) / 10_000) * 10_000;
}

/** Whether the head decides this alone: always when deciding alone, never when advising or waiting for every OK;
 * within limits by the kind of decision and its yearly effect (forecast in US dollars a week). */
export function decidesAlone(state: GameState, airline: Airline, dept: Department, kind: string, forecastUsd: number | null | undefined): boolean {
  const level = airline.mgmt?.delegation[dept];
  if (level === 'auto') return true;
  if (level !== 'limits') return false;
  const cls = authorityOf(kind);
  if (cls === 'own') return true;
  if (cls === 'ceo' || forecastUsd === null || forecastUsd === undefined) return false;
  return Math.abs(forecastUsd) * 52 <= authorityLimitUsd(state, airline, dept);
}

/** One option of a choice, as the manager builds it (estimate, true effect, memo). */
export type ChoiceIdea = Idea & {
  memo: OptionMemo;
  /** What the head sorts by when a direction makes them lean (2026-12-24); else the forecast. */
  rank?: number;
};

/** How many options a head puts in front of the player: better heads find more good ones (2 for 1 star … 5). */
export const optionCount = (m: Manager) => clamp(m.skill + 1 - (traitsOf(m).style === 'thorough' ? 1 : 0), 2, 5);

/**
 * A choice: the head's best options (by their estimate, best first). A department deciding alone takes the first and
 * reports how many it turned down; otherwise the player picks one (`exclusive`) or one or more.
 */
export function proposeChoice(state: GameState, world: EngineWorld, airline: Airline, dept: Department, m: Manager, ideas: ChoiceIdea[], exclusive: boolean, keepOrder = false): void {
  // Best first (or in the given order, e.g. lease and purchase of one type next to each other).
  const ranked = (keepOrder ? [...ideas] : [...ideas].sort((x, y) => (y.rank ?? y.forecastUsd ?? 0) - (x.rank ?? x.forecastUsd ?? 0))).slice(0, optionCount(m));
  const first = ranked[0];
  if (!first) return;
  const options: ProposalOption[] = ranked.map((o, i) => ({
    id: String.fromCharCode(97 + i),
    kind: o.kind,
    params: o.params,
    command: o.command,
    forecastUsd: o.forecastUsd,
    actualUsd: o.actualUsd,
    memo: o.memo,
    ...(o.changes ? { changes: o.changes } : {}),
    ...(o.effectiveAt !== undefined ? { effectiveAt: o.effectiveAt } : {}),
    ...(o.parts ? { parts: o.parts } : {}),
  }));
  const { memo: _memo, rank: _rank, ...idea } = first;
  void _memo;
  void _rank;
  if (decidesAlone(state, airline, dept, idea.kind, idea.forecastUsd)) {
    propose(state, world, airline, dept, { ...idea, ...(ranked.length > 1 ? { alternatives: ranked.length - 1 } : {}) });
    return;
  }
  // A founders' plan always comes with its memo, also when there is only one (2026-12-28).
  propose(state, world, airline, dept, { ...idea, ...(ranked.length > 1 || idea.kind === 'startupPlan' ? { options, exclusive } : {}) });
}

export function approveProposal(state: GameState, world: EngineWorld, airlineId: string, id: string, optionId?: string): { error: string } | null {
  const mg = state.airlines[airlineId]!.mgmt!;
  const p = mg.proposals.find((x) => x.id === id);
  if (!p) return { error: 'proposalUnknown' };
  if (p.advice) return { error: 'adviceOnly' };
  const recheckAfter = new Set<string>();
  if (p.options?.length) {
    // Without a choice: the first option that still works (an option marked unavailable is skipped).
    const o = optionId ? p.options.find((x) => x.id === optionId) : (p.options.find((x) => !x.unavailable) ?? p.options[0]);
    if (!o) return { error: 'proposalUnknown' };
    const r = applyCommand(state, world, o.command);
    if (!r.ok) {
      // It no longer works (the aircraft is busy, the route exists, cash): marked, and gone once nothing in it works.
      o.unavailable = r.error;
      if (p.options.every((x) => x.unavailable)) mg.proposals = mg.proposals.filter((x) => x.id !== id);
      return { error: r.error };
    }
    const { options, exclusive, ...rest } = p;
    const taken = { ...rest, id: `${p.id}${o.id}`, kind: o.kind, params: o.params, command: o.command, forecastUsd: o.forecastUsd, actualUsd: o.actualUsd, alternatives: options.length - 1 };
    delete taken.changes;
    delete taken.effectiveAt;
    record(state, mg, { ...taken, ...(o.changes ? { changes: o.changes } : {}), ...(o.effectiveAt !== undefined ? { effectiveAt: o.effectiveAt } : {}) }, 'player');
    // One per route: the others go. Otherwise the rest stay to be taken too (the first of them shown on top).
    const left = exclusive ? [] : options.filter((x) => x.id !== o.id);
    // The others may no longer fit (the aircraft's hours, the cash): tried on a copy of the game and marked.
    for (const x of left) {
      const r2 = tryCommand(state, world, x.command);
      if (r2.ok) delete x.unavailable;
      else x.unavailable = r2.error;
    }
    // A new route for an aircraft that still has hours free: the head looks for more work for it tomorrow.
    if (o.command.type === 'OpenRoute') mg.recheckOpen = Math.min(mg.recheckOpen ?? Infinity, startOfDay(state.time) + DAY + 9 * 60);
    if (!left.length || left.every((x) => x.unavailable)) mg.proposals = mg.proposals.filter((x) => x.id !== id);
    else {
      recheckAfter.add(id);
      const next = left[0]!;
      // The rest may be taken too, but not for ever: a week, then they go (2026-12-24).
      Object.assign(p, { taken: (p.taken ?? 0) + 1, expiresAt: Math.min(p.expiresAt, state.time + 7 * DAY), options: left, kind: next.kind, params: next.params, command: next.command, forecastUsd: next.forecastUsd, actualUsd: next.actualUsd });
      if (next.changes) p.changes = next.changes;
      else delete p.changes;
      if (next.effectiveAt !== undefined) p.effectiveAt = next.effectiveAt;
      else delete p.effectiveAt;
    }
    recheckInbox(state, world, state.airlines[airlineId]!, recheckAfter);
    return null;
  }
  mg.proposals = mg.proposals.filter((x) => x.id !== id);
  const r = applyCommand(state, world, p.command);
  if (!r.ok) return { error: r.error };
  record(state, mg, p, 'player');
  recheckInbox(state, world, state.airlines[airlineId]!);
  return null;
}

export function declineProposal(state: GameState, airlineId: string, id: string): ManagerError | null {
  const mg = state.airlines[airlineId]!.mgmt!;
  const p = mg.proposals.find((x) => x.id === id);
  if (!p) return 'proposalUnknown';
  // Advice about a route the CEO said no to rests for a while (2026-12-28: "fly only in the summer" came every month).
  if (/^(route|fares|overbook|bk)\|/.test(p.target)) {
    mg.declined = Object.fromEntries(Object.entries(mg.declined ?? {}).filter(([, at]) => state.time - at < DECLINED_DAYS.makeSeasonal * DAY));
    mg.declined[`${p.kind}|${p.target}`] = state.time;
  }
  mg.proposals = mg.proposals.filter((x) => x.id !== id);
  return null;
}

// ─── Revenue management: fares ──────────────────────────────────────────────────

const code = (world: EngineWorld, id: string) => world.airportById.get(id)?.iata ?? id;
const routeName = (world: EngineWorld, r: Route) => `${code(world, r.originId)}–${code(world, r.destinationId)}`;

/**
 * How the rivals on a route answer the player's fare once they have reacted (their own rules, ai.ts, followed until they
 * stop moving): low-cost airlines stay just below it, network and regional airlines follow a cut month by month until
 * they are within a few points of it, and all go back up to their usual level when the player isn't cheaper. Charter
 * airlines, partners and regulated fares don't react. Planners count on this rather than on today's rival fares, which
 * made every cut look like a win and led to price spirals (2026-12-08).
 */
export function rivalsSettle(state: GameState, world: EngineWorld, airline: Airline): NonNullable<RouteContext['anticipate']> {
  const hubs = new Set(groupStations(state, airline.id));
  const partners = new Set(airline.partners ?? []);
  const date = toDate(state.time);
  return (c, own, A, B) => {
    const real = world.realAirlines?.byId.get(c.airlineId);
    if (!real || partners.has(c.airlineId) || regulatedRange(A.country, B.country, date)) return c.fareFactor;
    const b = behaviourOf(real, hubs);
    if (b.priceMatch <= 0) return c.fareFactor;
    const settle = b.undercut > 0 ? own * (1 - b.undercut) : own + FARE_STEP_MIN / b.priceMatch;
    return Math.max(FARE_FLOOR, Math.min(homeFare(real), settle));
  };
}

/**
 * How much a rival adds to its flights once the player flies a route from one of its hubs or bases (its own rule in
 * ai.ts: once per route, low-cost 15 %, network 25 %, the home rival at the player's hub 40 %); partners and rivals that
 * have answered already add nothing. Planners left this out and over-rated new routes at a rival's hub (2026-12-08).
 */
export function rivalsDefend(state: GameState, world: EngineWorld, airline: Airline): NonNullable<RouteContext['anticipateWeekly']> {
  const hubs = new Set(groupStations(state, airline.id));
  const partners = new Set(airline.partners ?? []);
  return (c, A, B) => {
    const real = world.realAirlines?.byId.get(c.airlineId);
    if (!real || partners.has(c.airlineId) || state.ai.routes[aiRouteKey(c.airlineId, A.id, B.id)]?.defended) return 1;
    const b = behaviourOf(real, hubs);
    const bases = new Set([...real.hubs, ...real.bases]);
    return b.defend > 0 && (bases.has(A.id) || bases.has(B.id)) ? 1 + b.defend : 1;
  };
}

/** A route's week (USD) at its timetable with fares × `mult` (the prices it would really earn). */
export function routeOutlook(
  state: GameState,
  world: EngineWorld,
  route: Route,
  mult = 1,
  rampUp?: number,
  at = state.time,
  // Passenger flows (2026-12-30): another timetable or cabin, more context, or rivals who haven't answered yet.
  tweak: { plan?: (p: RoutePlan) => RoutePlan; ctx?: Partial<RouteContext>; rivalsWait?: boolean; /** A marketing campaign's pull (2026-12-30). */ pull?: { business: number; leisure: number } } = {},
) {
  const from = world.airportById.get(route.originId);
  const to = world.airportById.get(route.destinationId);
  // The route's potential: all its flights (also those a crew shortage, check or strike cancels today).
  const planned = from && to ? planFor(state, world, route, at, true) : null;
  const plan = planned && tweak.plan ? tweak.plan(planned) : planned;
  if (!plan || !from || !to) return null;
  const [lo, hi] = fareRange(state, from, to);
  const fareFactor = Math.round(clamp(route.fareFactor * mult, Math.max(0.5, lo), Math.min(1.5, hi)) * 100) / 100;
  const classFares = Object.fromEntries(Object.entries(route.classFares ?? {}).map(([k, v]) => [k, Math.round(clamp((v ?? 1) * mult, Math.max(0.5, lo), Math.min(1.5, hi)) * 100) / 100])) as ClassFares;
  const rep = state.reputation[route.airlineId];
  const ground = groundContext(state, world, route.airlineId);
  const own = loyaltyPull(state, state.airlines[route.airlineId]);
  const loyalty = tweak.pull ? { business: (own?.business ?? 1) * tweak.pull.business, leisure: (own?.leisure ?? 1) * tweak.pull.leisure } : own;
  const model = modelContext(state, world, state.airlines[route.airlineId]);
  const week = routeWeek(world, from, to, { ...plan, fareFactor, classFares, ...(rampUp ? { rampUp } : {}) }, toDate(at), {
    ...(loyalty ? { loyalty } : {}),
    ...(model ? { model } : {}),
    ...climateOf(state, state.airlines[route.airlineId], world),
    ai: state.ai,
    brand: rep ? { reputation: rep.score, awareness: rep.awareness } : undefined,
    checksSeparate: true,
    conditions: conditionsOf(state, world),
    transfer: routeTransfers(world, state, route),
    ...(ground ? { ground } : {}),
    ...groupExtra(state, world, route.airlineId, from.id, to.id),
    ...(tweak.rivalsWait ? {} : { anticipate: rivalsSettle(state, world, state.airlines[route.airlineId]!), anticipateWeekly: rivalsDefend(state, world, state.airlines[route.airlineId]!) }),
    ...tweak.ctx,
  });
  // Freight in the holds counts too (Phase 11.5).
  addCargo(state, world, state.airlines[route.airlineId]!, route, week, plan.flights ?? [], conditionsOf(state, world, at), at);
  // What its passengers would think of the trip (for the head of product's brand sums, 2026-12-19).
  let ratingPax = 0;
  let ratingSum = 0;
  for (const e of Object.values(week.experience)) if (e && e.pax > 0) { ratingPax += e.pax; ratingSum += ratingOf(e) * e.pax; }
  return { result: week.revenue - totalCosts(week.costs), revenue: week.revenue, fareFactor, classFares, ratingPax, ratingSum, week };
}

const MULTS = [0.94, 0.97, 1, 1.03, 1.06];

// ─── Working together: fresh decisions and proposals that can happen ────────────

/** Weeks a fresh decision about a route is left alone (2026-12-13, owner: "check everything + protect decisions"). */
export const PROTECT_WEEKS = 8;
/** A route losing more than this share of its revenue over the last four weeks may be changed at any time. */
const TROUBLE_MARGIN = -0.15;
/**
 * Weeks every decision stands, even on a losing route: bookings take that long to show what a change did (play-test
 * 2026-12-13: on losing routes the head of revenue cut fares every week or two, 100 → 57 % within eight months).
 */
export const SEE_WEEKS = 4;

/** The route has clearly gone wrong lately: its last four weeks lost more than 15 % of their revenue. */
export function troubled(state: GameState, airline: Airline, routeId: string): boolean {
  const rows = (state.finance[airline.id]?.history.slice(-4) ?? []).map((w) => w.routes[routeId]).filter((x) => !!x);
  if (rows.length < 4) return false;
  const revenue = rows.reduce((n, r) => n + r!.revenue, 0);
  const result = rows.reduce((n, r) => n + r!.revenue - r!.directCosts, 0);
  return revenue > 0 && result < TROUBLE_MARGIN * revenue;
}

/**
 * A decision the player, the founders or a manager took about a route is left alone: its timetable for 8 weeks and at
 * least until the next IATA season, its fares for 8 weeks — unless the route has clearly gone wrong since (but never
 * within 4 weeks). Managers kept
 * re-timing the founders' new routes days after they opened.
 */
export function protectedRoute(state: GameState, airline: Airline, route: Route, what: 'timetable' | 'fares', at = state.time): boolean {
  // A closing or another timetable is already announced (2026-12-23).
  if (route.closesAt !== undefined || (what === 'timetable' && airline.plannedTimetables?.some((p) => p.routes.some((r) => r.routeId === route.id)))) return true;
  const last = (what === 'fares' ? route.faresAt : route.decidedAt) ?? 0;
  if (!last) return false;
  if (at - last < SEE_WEEKS * WEEK) return true;
  const fresh = at - last < PROTECT_WEEKS * WEEK || (what === 'timetable' && iataSeasonAt(last).start === iataSeasonAt(at).start);
  return fresh && !troubled(state, airline, route.id);
}

/**
 * Whether a command would work now, tried on a copy of the game. The copy leaves out the bookings and the day's
 * operations (most of the game's size; no proposal touches them), so a try costs a few milliseconds.
 */
export function tryCommand(state: GameState, world: EngineWorld, command: Command): CommandResult {
  const deep = JSON.stringify(command).includes('BreakCharter');
  return applyCommand(deep ? clonePlain(state) : lightCopy(state), world, command);
}

/** A copy of the game that shares the bookings and the day's operations with it (most of its size; read only). */
export function lightCopy(state: GameState): GameState {
  const { bookings, ops, ...rest } = state;
  const copy = { ...clonePlain(rest), bookings, ops } as GameState;
  shareConnections(state, copy);
  return copy;
}

/**
 * Proposals that can no longer happen leave the inbox (2026-12-13): every waiting proposal and option is tried again
 * after the player decides something and every Monday; an option that fails is marked with the reason, a proposal with
 * nothing left that works is dropped.
 */
export function recheckInbox(state: GameState, world: EngineWorld, airline: Airline, skip?: Set<string>): void {
  const mg = airline.mgmt;
  if (!mg) return;
  mg.proposals = mg.proposals.filter((p) => {
    if (p.advice || skip?.has(p.id)) return true;
    if (!p.options?.length) return tryCommand(state, world, p.command).ok;
    for (const o of p.options) {
      const r = tryCommand(state, world, o.command);
      if (r.ok) delete o.unavailable;
      else o.unavailable = r.error;
    }
    // An answer to the player's own question stays to be read even when nothing in it works.
    return p.asked || !p.options.every((o) => o.unavailable);
  });
}

/** The brand's worth (USD a week) of each fare outlook against today's (index 2), from the passengers' ratings. */
function brandEffects(state: GameState, world: EngineWorld, airline: Airline, o: { ratingPax: number; ratingSum: number }[]): number[] {
  const total = weeklyPax(state, airline);
  const now = o[2]!;
  if (total <= 0 || now.ratingPax <= 0) return o.map(() => 0);
  const point = brandPointUsd(state, world, airline);
  const avg = (x: { ratingPax: number; ratingSum: number }) => (x.ratingPax > 0 ? x.ratingSum / x.ratingPax : 0);
  return o.map((x) => (x.ratingPax > 0 ? (avg(x) - avg(now)) * Math.min(1, (x.ratingPax + now.ratingPax) / 2 / total) * BRAND_SETTLES * point : 0));
}

function revenueReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const mg = airline.mgmt!;
  const routes = Object.values(state.routes)
    .filter((r) => r.airlineId === airline.id && !r.charter && !r.freight && !outOfSeason(r, state.time) && state.time - r.openedAt > 4 * WEEK && !protectedRoute(state, airline, r, 'fares'))
    .sort((a, b) => (mg.reviewed[a.id] ?? 0) - (mg.reviewed[b.id] ?? 0))
    .slice(0, looks(m, 2 + m.skill));
  for (const route of routes) {
    mg.reviewed[route.id] = state.time;
    const outs = MULTS.map((k) => routeOutlook(state, world, route, k));
    if (outs.some((o) => !o)) continue;
    const o = outs as NonNullable<(typeof outs)[number]>[];
    const rev = Math.max(...o.map((x) => x.revenue));
    const premium = Object.keys(route.classFares ?? {}).some((c) => c === 'J' || c === 'F');
    const match = (m.specialty === 'premium' && premium) || (m.specialty === 'longHaul' && route.distanceKm > 4000) || (m.specialty === 'shortHaul' && route.distanceKm <= 4000);
    const sigma = noiseOf(m, match);
    // What each fare does to the brand (2026-12-20): dearer tickets rate worse for value, cheaper ones better; the
    // route's change of rating moves the airline's brand by its share of all passengers (settling at three quarters),
    // valued at what a brand point earns on all routes. Before, the head counted only this week's result.
    const brand = brandEffects(state, world, airline, o);
    const est = o.map((x, i) => x.result + brand[i]! + gauss(`${route.id}|${state.time}|${i}`) * sigma * 0.06 * rev);
    // Told to fill the aircraft or to protect fares: worth something beyond this week's result.
    const pull = o.map((x) => fareLean(airline, 'revenue', route.fareFactor, x.fareFactor) * rev);
    const want = est.map((x, i) => x + pull[i]!);
    const best = want.indexOf(Math.max(...want));
    const now = o[2]!;
    const pick = o[best]!;
    const gain = want[best]! - want[2]!;
    if (best === 2 || gain < 0.004 * rev || Math.abs(pick.fareFactor - route.fareFactor) < 0.005) continue;
    // A choice of fare levels (one can be taken): each that the head expects to earn more than today's.
    const spread = 1.3 * sigma * 0.06 * rev * Math.SQRT2;
    const ideas: ChoiceIdea[] = o
      .map((x, i) => ({ x, i, g: est[i]! - est[2]!, want: want[i]! - want[2]! }))
      .filter(({ i, want: w, x }) => i !== 2 && w > 0 && Math.abs(x.fareFactor - route.fareFactor) >= 0.005)
      .map(({ x, g, want: w }) => ({
        rank: w,
        kind: 'fares',
        target: `fares|${route.id}`,
        params: { route: routeName(world, route), from: Math.round(route.fareFactor * 100), to: Math.round(x.fareFactor * 100) },
        command: { type: 'SetFares', airlineId: airline.id, payload: { routeId: route.id, fareFactor: x.fareFactor, classFares: x.classFares } },
        forecastUsd: Math.round(g),
        actualUsd: Math.round(x.result - now.result + brand[o.indexOf(x)]!),
        memo: { low: Math.round(g - spread), high: Math.round(g + spread), cashNowUsd: 0, startAt: state.time, facts: { fare: `${Math.round(x.fareFactor * 100)} %`, revenueUsd: Math.round(x.revenue - now.revenue), brandUsd: Math.round(brand[o.indexOf(x)]!) } },
      }));
    proposeChoice(state, world, airline, 'revenue', m, ideas, true);
  }
  overbookReview(state, world, airline, m);
}

/**
 * Overbooking (2026-12-12): the head of revenue looks at economy's no-shows and denied boardings of the last four weeks
 * on a few routes a month and moves a route's level one step: lower when too many passengers were turned away, higher
 * when full flights left seats empty from no-shows without anyone denied.
 */
export function overbookReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const mg = airline.mgmt!;
  const hist = state.finance[airline.id]?.history.slice(-4) ?? [];
  if (hist.length < 4) return;
  const usd = usdPerBook(state, airline.currency);
  const routes = Object.values(state.routes)
    .filter((r) => r.airlineId === airline.id && !r.charter && !r.freight && !outOfSeason(r, state.time))
    .sort((a, b) => (mg.reviewed[`ob|${a.id}`] ?? 0) - (mg.reviewed[`ob|${b.id}`] ?? 0))
    .slice(0, looks(m, 2 + 2 * m.skill));
  for (const route of routes) {
    mg.reviewed[`ob|${route.id}`] = state.time;
    let pax = 0, seats = 0, noShows = 0, denied = 0, revenue = 0;
    for (const w of hist) {
      const r = w.routes[route.id];
      if (!r) continue;
      pax += r.pax;
      seats += r.seats;
      noShows += r.noShows ?? 0;
      denied += r.denied ?? 0;
      revenue += r.revenue;
    }
    if (pax < 400 || seats <= 0) continue;
    const level = overbookLevel(airline, route, 'Y');
    const i = OVERBOOK_LEVELS.indexOf(level);
    // The head reads the numbers with some error (worse heads misjudge more often).
    const k = 1 + gauss(`ob|${route.id}|${state.time}`) * noiseOf(m, false) * 0.3;
    const deniedShare = (denied / pax) * k;
    const emptyShare = (noShows / seats) * k;
    const lf = pax / seats;
    let to = i;
    if (deniedShare > DENIED_TOO_MANY && i > 0) to = i - 1;
    else if (lf >= 0.85 && emptyShare >= EMPTY_FROM_NO_SHOWS && deniedShare < DENIED_TOO_MANY / 3 && i < OVERBOOK_LEVELS.length - 1) to = i + 1;
    if (to === i) continue;
    const next = OVERBOOK_LEVELS[to]!;
    const perPaxUsd = (revenue / pax) * usd;
    const step = OVERBOOK_SHARE[next] - OVERBOOK_SHARE[level];
    // A step sells (or stops selling) about that share of the weekly no-shows on the fullest flights (about half),
    // less (or plus) what the extra denied boardings cost.
    const gain = Math.round(step * (noShows / 4) * 0.5 * perPaxUsd - step * (denied / 4 + 1) * 400);
    propose(state, world, airline, 'revenue', {
      kind: 'overbook',
      target: `overbook|${route.id}`,
      params: {
        route: routeName(world, route),
        from: Math.round(OVERBOOK_SHARE[level] * 100),
        to: Math.round(OVERBOOK_SHARE[next] * 100),
        noShows: Math.round((1000 * noShows) / (pax + noShows)) / 10,
        denied: Math.round((1e5 * denied) / pax) / 10,
      },
      command: { type: 'SetOverbooking', airlineId: airline.id, payload: { routeId: route.id, cls: 'Y', level: next } },
      forecastUsd: gain,
      actualUsd: gain,
    });
  }
}

// ─── Network planning: closing and opening routes ───────────────────────────────

/** Average weekly result (USD, before crews and leases) of a route over the last `weeks` weeks. */
function recentResultUsd(state: GameState, airline: Airline, routeId: string, weeks: number): number | null {
  const hist = state.finance[airline.id]?.history.slice(-weeks) ?? [];
  const rows = hist.map((w) => w.routes[routeId]).filter((x) => !!x);
  if (rows.length < weeks) return null;
  return (rows.reduce((n, r) => n + r!.revenue - r!.directCosts, 0) / rows.length) * usdPerBook(state, airline.currency);
}

/** Day patterns a planner tries for a new route: daily, weekdays (business), Friday–Monday (leisure), three or four
 * days a week (thin routes). Bit 0 = Monday. */
const NEW_ROUTE_DAYS = [0b1111111, 0b0011111, 0b1110001, 0b0010101, 0b0101010, 0b1011001, 0b1010000, 0b0100100];
/** Weekend days (Friday, Saturday, Sunday) and the departure times a model's planners prefer (2026-12-09). */
const WEEKEND = 0b1110000;

/**
 * The timetable a network planner proposes for a new route: day patterns (daily, weekdays, Friday–Monday, three or four
 * days), departure times every hour from 05:30 to 22:00 and — when the aircraft has the hours — a morning and an evening
 * flight. Each is tried in the market model (travellers' preferred times and days, competitors, arrivals) and weighed
 * against the crew hours it takes; the head judges with an error by skill and picks the best timetable that fits the
 * aircraft's week (Phase 8.3, reworked with network planning).
 */
export function newRouteSpecs(state: GameState, world: EngineWorld, route: Route, a: Aircraft, maxRotations: number, m: Manager, fareFactor = 1, mustFly = false): FlightSpec[] | null {
  const type = getAircraftType(a.typeId);
  const turn = minTurn(state, route.airlineId, type.category);
  const from = world.airportById.get(route.originId);
  const to = world.airportById.get(route.destinationId);
  if (!from || !to) return null;
  // A seasonal route is planned for the middle of its season (2026-12-10).
  const period = nextPeriod(route.season, state.time);
  const at = period ? Math.round((period[0] + period[1]) / 2) : state.time;
  const date = toDate(at);
  const conditions = conditionsOf(state, world);
  const model = modelContext(state, world, state.airlines[route.airlineId]);
  const age = Math.max(0, yearOf(state.time) - a.builtYear);
  const sigma = noiseOf(m, m.specialty === (type.category === 'widebody' ? 'longHaul' : 'shortHaul'));
  const anticipate = rivalsSettle(state, world, state.airlines[route.airlineId]!);
  const anticipateWeekly = rivalsDefend(state, world, state.airlines[route.airlineId]!);
  // Travellers changing planes at the station onto the route (as the planners who proposed it counted them).
  const transfers = new Map<number, ReturnType<typeof plannedTransfers>>();
  const connecting = (weekly: number) => (transfers.has(weekly) ? transfers.get(weekly) : transfers.set(weekly, plannedTransfers(world, state, route.airlineId, route.originId, route.destinationId, weekly)).get(weekly));
  // Crews cost by the hour flown: a pattern with more flights must earn its crews.
  const crewPerHour = crewCostPerBlockHourUsd(world, state.airlines[route.airlineId]!, type, a.seats, a.cabin, route.originId) * conditions.levels.costs;
  const rotation = roundTripHours(type, route.distanceKm);
  // How the model likes its timetable (a tie-break between similar results): low-cost and ultra-low-cost start early
  // (the first wave leaves at dawn so an aircraft flies four to six sectors), leisure flies weekends, regional and network
  // airlines fly business times (early morning out, evening back).
  const timetable = planOf(state.airlines[route.airlineId]!).timetable;
  // Usual times at both ends (2026-12-23): long flights wait at the destination for a good return time.
  const trip = tripShape(world, a.typeId, route, at);
  const ground = (dep: number) => goodGround(trip, dep, turn);
  const off = (specs: FlightSpec[]) => Math.max(...specs.map((sp) => Math.max(...tripMisfit(trip, sp.dep, sp.groundMin))));
  const style = (specs: FlightSpec[]) => {
    if (timetable === 'early') return specs.some((sp) => sp.dep <= 7 * 60) ? 1 : 0;
    if (timetable === 'weekend') return specs.every((sp) => (sp.days & WEEKEND) === WEEKEND || (sp.days & ~WEEKEND) === 0) ? 1 : 0;
    if (timetable === 'business') return specs.some((sp) => sp.dep >= 6 * 60 && sp.dep <= 8 * 60) ? (specs.length > 1 ? 1 : 0.5) : 0;
    return 0;
  };
  const candidates: { specs: FlightSpec[]; score: number }[] = [];
  const consider = (specs: FlightSpec[]) => {
    const weekly = specs.reduce((n, sp) => n + dayCount(sp.days), 0);
    if (weekly > maxRotations) return;
    // Only timetables that fit the aircraft's week are worth a forecast (2026-12-20: checked first, the same pick for a
    // fraction of the time; an aircraft whose free hours lie in short gaps fitted none of ~200 after their forecasts).
    if (validateSpecs(state, world, route, specs)) return;
    const flights = specs.flatMap((sp) => specFlights(world, route, a, age, sp, at));
    const w = routeWeek(world, from, to, { type, seats: a.seats, cabin: a.cabin, frequency: weekly, fareFactor, ageYears: age, rampUp: 1, flights }, date, { ai: state.ai, conditions, ...(model ? { model } : {}), ...climateOf(state, state.airlines[route.airlineId], world), ...groupExtra(state, world, route.airlineId, from.id, to.id), anticipate, anticipateWeekly, ...(connecting(weekly) ? { transfer: connecting(weekly)! } : {}) });
    const result = w.revenue - totalCosts(w.costs) - crewPerHour * rotation * weekly;
    const key = specs.map((sp) => `${sp.dep}/${sp.days}`).join('+');
    candidates.push({ specs, score: result + (style(specs) * 0.02 - Math.min(off(specs), 240) * 0.001) * Math.max(1, w.revenue) + gauss(`time|${route.destinationId}|${key}|${state.time}`) * sigma * 0.05 * Math.max(1, w.revenue) });
  };
  for (const days of NEW_ROUTE_DAYS) {
    for (let dep = 5 * 60 + 30; dep <= 22 * 60; dep += 60) consider([{ aircraftId: a.id, dep, days, groundMin: ground(dep) }]);
  }
  // Twice a day: a morning and an evening flight (daily or on weekdays).
  for (const days of [NEW_ROUTE_DAYS[0]!, NEW_ROUTE_DAYS[1]!]) {
    for (let am = 6 * 60; am <= 10 * 60; am += 60) {
      for (let pm = 15 * 60; pm <= 20 * 60; pm += 60) {
        consider([
          { aircraftId: a.id, dep: am, days, groundMin: ground(am) },
          { aircraftId: a.id, dep: pm, days, groundMin: ground(pm) },
        ]);
      }
    }
  }
  // The best one that fits the aircraft's week (and its other flights).
  const best = candidates.sort((x, y) => y.score - x.score)[0];
  // A route the player already chose (a start-up plan taken) flies with the best timetable there is.
  return best && (best.score > 0 || mustFly) ? best.specs : null;
}

// ─── Network: the timetable of routes already flown ─────────────────────────────

/** Seat load factor of a route over the last weeks (null without enough weeks). */
function recentLoad(state: GameState, airline: Airline, routeId: string, weeks: number): number | null {
  const rows = (state.finance[airline.id]?.history.slice(-weeks) ?? []).map((w) => w.routes[routeId]).filter((x) => !!x);
  if (rows.length < weeks) return null;
  const seats = rows.reduce((n, r) => n + r!.seats, 0);
  return seats > 0 ? rows.reduce((n, r) => n + r!.pax, 0) / seats : null;
}

/**
 * The head of network reworks the timetable (Detailed scheduling), as network planners do: one to three routes a month
 * (more with a better head) get the best of many timetable packages (networkPlanning.ts) — other times, other aircraft,
 * trading flights between aircraft, moving an aircraft's run of flights, other times on some days, more or fewer days or
 * flights, bigger aircraft — judged for the whole station with the head's error by skill. Before each season they also
 * rebuild the flights around the hub's waves; that package takes effect on the season's first day.
 */
/** Real airlines announce cuts, moved flights and closed routes: with more than 14 days' notice nobody is owed
 * compensation (2026-12-23). Added flights and other aircraft at the same times need none. */
const noticeDate = (state: GameState): SimTime => startOfDay(state.time) + CHANGE.announceDays * MINUTES_PER_DAY;
function notice(state: GameState, pkg: PlanOption['pkg'], airline: Airline): { effectiveAt?: SimTime; label?: string } {
  const moved = [...pkg].some(([routeId, flights]) =>
    pairsOfRoute(state, routeId).some((p) => {
      const same = flights.filter((f) => f.dep === p.dep && Math.abs(f.groundMin - p.groundMin) <= 15).reduce((d, f) => d | f.days, 0);
      return (p.days & ~same) !== 0;
    }),
  );
  if (!moved) return {};
  const first = state.routes[[...pkg.keys()][0]!]!;
  return { effectiveAt: noticeDate(state), label: `${airline.iata} ${first.flightNumber}${pkg.size > 1 ? ' …' : ''}` };
}

function timetableReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  if (state.options.scheduling !== 'detailed') return;
  const mg = airline.mgmt!;
  const routes = Object.values(state.routes)
    .filter((r) => r.airlineId === airline.id && !r.charter && !r.freight && !outOfSeason(r, state.time) && state.time - r.openedAt > 6 * WEEK && !protectedRoute(state, airline, r, 'timetable'))
    .sort((x, y) => (mg.reviewed[`t|${x.id}`] ?? 0) - (mg.reviewed[`t|${y.id}`] ?? 0))
    .slice(0, looks(m, 1 + Math.floor(m.skill / 2)));
  const offer = (o: PlanOption, target: string, revenue: number, effectiveAt?: SimTime) => {
    const est = o.gain + gauss(`tt|${target}|${o.kind}|${JSON.stringify(o.params)}|${state.time}`) * noiseOf(m, false) * 0.04 * revenue;
    return { o, est, target, effectiveAt };
  };
  const picks: ReturnType<typeof offer>[] = [];
  const frozen = new Set(Object.values(state.routes).filter((r) => r.airlineId === airline.id && protectedRoute(state, airline, r, 'timetable')).map((r) => r.id));
  for (const route of routes) {
    mg.reviewed[`t|${route.id}`] = state.time;
    const outlook = routeOutlook(state, world, route);
    if (!outlook) continue;
    // Packages that also move another route's flights leave routes decided lately alone.
    const options = routeOptions(state, world, airline, route, recentLoad(state, airline, route.id, 4)).filter((o) => [...o.pkg.keys()].every((id) => id === route.id || !frozen.has(id)));
    const ranked = options.map((o) => offer(o, `tt|${route.id}`, outlook.revenue)).sort((x, y) => y.est - x.est);
    const min = Math.max(0.01 * outlook.revenue, 500);
    if (!ranked[0] || ranked[0].est < min) continue;
    // A choice for the route (one can be taken): the best package of each kind that looks worth doing.
    const kinds = new Set<string>();
    const spread = 1.3 * noiseOf(m, false) * 0.04 * outlook.revenue;
    const ideas: ChoiceIdea[] = [];
    for (const pick of ranked) {
      if (pick.est < min / 2 || kinds.has(pick.o.kind)) continue;
      kinds.add(pick.o.kind);
      const { o } = pick;
      ideas.push({
        kind: o.kind,
        target: pick.target,
        params: o.params,
        command: { type: 'UpdateTimetable', airlineId: airline.id, payload: { routes: [...o.pkg].map(([routeId, flights]) => ({ routeId, flights })), ...notice(state, o.pkg, airline) } },
        forecastUsd: Math.round(pick.est),
        actualUsd: Math.round(o.gain),
        changes: preview(state, world, airline, o.pkg),
        ...(({ effectiveAt }) => (effectiveAt ? { effectiveAt } : {}))(notice(state, o.pkg, airline)),
        memo: { low: Math.round(pick.est - spread), high: Math.round(pick.est + spread), cashNowUsd: 0, startAt: state.time, facts: { flightsChanged: preview(state, world, airline, o.pkg).length } },
      });
    }
    proposeChoice(state, world, airline, 'network', m, ideas, true);
  }
  // Before the next season: a rebuild of the hub's flights around its waves (once per season and station).
  const season = seasonToPlan(state.time);
  if (season - state.time > 2 * MINUTES_PER_DAY) {
    // Planned from the timetable as it will be just before that season (an earlier season's plan included).
    const base = beforeSeason(state, airline.id, season);
    for (const station of new Set(Object.values(state.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight).map((r) => r.originId))) {
      const key = `wave|${station}|${season}`;
      if (mg.reviewed[key]) continue;
      mg.reviewed[key] = state.time;
      const atSeason = new Set(Object.values(state.routes).filter((r) => r.airlineId === airline.id && protectedRoute(state, airline, r, 'timetable', season)).map((r) => r.id));
      const o = waveRebuild(base, world, airline, station, 3 + m.skill, atSeason);
      if (o && o.gain > 1000) picks.push(offer(o, `wave|${station}`, 50 * o.gain, season));
    }
    // A taken-over real airline flies next season as often as the real airline does (2026-12-20): more in summer.
    const key = `seasonSchedule|${season}`;
    if (!mg.reviewed[key]) {
      mg.reviewed[key] = state.time;
      const o = draftSeason(base, world, airline, season);
      if (o) picks.push(offer(o, 'seasonSchedule', Math.abs(o.gain) * 20 + 1, season));
    }
  }
  for (const pick of picks) {
    const { o } = pick;
    const from = pick.effectiveAt ? beforeSeason(state, airline.id, pick.effectiveAt) : state;
    const routesOf = [...o.pkg].map(([routeId, flights]) => ({ routeId, flights }));
    propose(state, world, airline, 'network', {
      kind: o.kind,
      target: pick.target,
      params: o.params,
      command: { type: 'UpdateTimetable', airlineId: airline.id, payload: { routes: routesOf, ...(pick.effectiveAt ? { effectiveAt: pick.effectiveAt, label: String(o.params.station ?? o.params.route ?? '') } : {}), ...(o.kind === 'seasonSchedule' ? { partial: true } : {}), ...(o.kind === 'seasonSchedule' && airline.realId ? { historic: true } : {}) } },
      forecastUsd: Math.round(pick.est),
      actualUsd: Math.round(o.gain),
      changes: preview(from, world, airline, o.pkg),
      ...(pick.effectiveAt ? { effectiveAt: pick.effectiveAt } : {}),
      // A season plan (2026-12-09): what fleet, maintenance and HR bring to the new season.
      ...(pick.effectiveAt ? { parts: seasonParts(state, world, airline, String(o.params.station ?? airline.hubId), pick.effectiveAt, preview(from, world, airline, o.pkg).length) } : {}),
    });
  }
}

// ─── Strategy: the business model ───────────────────────────────────────────────

/** Weeks of results the head looks at; the switch must pay back its one-off costs within this many weeks. */
const MODEL_REVIEW_WEEKS = 12;
const MODEL_PAYBACK_WEEKS = 26;
/** No model review in an airline's (or a new CEO's) first year: every new airline loses money while its routes grow. */
const MODEL_FIRST_WEEKS = 52;
/** A group airline this big (or one whose passengers connect, or whose owner refuses) starts a low-cost subsidiary
 * instead of turning its own brand into one (Lufthansa → Eurowings, Air France-KLM → Transavia, IAG → Vueling/Level). */
const MODEL_SUBSIDIARY_FLEET = 15;
const MODEL_SUBSIDIARY_TRANSFER = 0.15;
/** Routes moved to a new subsidiary are counted at this share of their forecast gain (a new brand starts unknown). */
const MODEL_SUBSIDIARY_PRUDENCE = 0.75;
const SUBSIDIARY_SUFFIX: Record<string, string> = { lowcost: 'Go', ultralowcost: 'Smart', leisure: 'Holidays', regional: 'Connect', network: 'Plus' };

/** Free IATA and ICAO codes for a new subsidiary, close to the parent's. */
function freeCodes(state: GameState, parent: Airline): { iata: string; icao: string } | null {
  const taken = new Set(Object.values(state.airlines).flatMap((a) => [a.iata, a.icao]));
  const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let iata: string | null = null;
  for (const a of [parent.iata[0]!, ...L]) for (const b of L + '0123456789') if (!iata && !taken.has(a + b)) iata = a + b;
  let icao: string | null = null;
  for (const a of [parent.icao.slice(0, 2), ...[...L].map((x) => parent.icao[0]! + x)]) for (const b of L) if (!icao && !taken.has(a + b)) icao = a + b;
  return iata && icao ? { iata, icao } : null;
}

/**
 * An airline losing money for weeks: the head of network (or of revenue) works out what its routes, crews and head
 * office would earn under each other business model — the same routes and timetable, the model's extras, sales
 * channels, catering, crew pay and hours, head office — and proposes the switch when it clearly pays (2026-12-08; the
 * owner's Barcelona airline lost €0.3 m a week as a network airline at low-cost fares and nobody suggested it).
 */
export function modelReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const mg = airline.mgmt!;
  if (state.time - (mg.reviewed.model ?? -Infinity) < MODEL_PAYBACK_WEEKS * WEEK) return;
  // Not in the first year (2026-12-19): a start-up's early losses are its routes growing, not the wrong model.
  if (state.time - airline.foundedAt < MODEL_FIRST_WEEKS * WEEK || (airline.board?.since ?? -Infinity) > state.time - MODEL_FIRST_WEEKS * WEEK) return;
  const weeks = state.finance[airline.id]?.history.slice(-MODEL_REVIEW_WEEKS) ?? [];
  if (weeks.length < MODEL_REVIEW_WEEKS || setupOf(airline).pending.length) return;
  const result = weeks.reduce((n, w) => n + w.lines.revenue - pnlCosts(w.lines), 0) / weeks.length;
  const revenue = weeks.reduce((n, w) => n + w.lines.revenue, 0) / weeks.length;
  if (result >= 0) return;
  mg.reviewed.model = state.time;
  const routes = Object.values(state.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight);
  if (!routes.length) return;
  const conditions = conditionsOf(state, world);
  const date = toDate(state.time);
  const toUsd = (state.fx.USD ?? 1) / (state.fx[airline.currency] ?? 1);
  const crewWeek = crewPayPerDayUsd(state, world, airline) * 7 * conditions.levels.costs;
  const hub = world.airportById.get(airline.hubId);
  const active = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'active').length;
  const headOffice = hub ? overheadPerDayUsd(world, hub.country, active) * 7 * priceLevelAt(state.time) : 0;
  // Routes under a model: the week's result with that model's extras, sales and service (timetable as it is), at
  // today's fares × `mult` (a low-cost airline sells a lower ticket and the extras on top), rivals answering the fares.
  const anticipate = rivalsSettle(state, world, airline);
  const ownModel = modelContext(state, world, airline);
  // A whole year (2026-12-19): a January and a July week, not just this week.
  const y = date.getUTCFullYear();
  const dates = [new Date(Date.UTC(date.getUTCMonth() > 0 ? y + 1 : y, 0, 15)), new Date(Date.UTC(date.getUTCMonth() > 6 ? y + 1 : y, 6, 15))];
  const routesWith = (who: Airline, mult = 1) => {
    const model = modelContext(state, world, who);
    let res = 0;
    let extras = 0;
    const byRoute = new Map<string, number>();
    for (const route of routes) for (const when of dates) {
      const from = world.airportById.get(route.originId);
      const to = world.airportById.get(route.destinationId);
      const base = from && to ? planFor(state, world, route, state.time, true) : null;
      if (!base || !from || !to) continue;
      const [lo, hi] = fareRange(state, from, to);
      const k = (f: number) => Math.round(clamp(f * mult, Math.max(0.5, lo), Math.min(1.5, hi)) * 100) / 100;
      const plan = mult === 1 ? base : { ...base, fareFactor: k(base.fareFactor), classFares: Object.fromEntries(Object.entries(base.classFares ?? {}).map(([c, v]) => [c, k(v ?? 1)])) as ClassFares };
      const rep = state.reputation[airline.id];
      // The reputation the airline settles at under that model: each paid extra costs every economy passenger's rating.
      const repScore = rep ? rep.score - Math.max(0, (model?.experience ?? 0) - (ownModel?.experience ?? 0)) : 0;
      const ground = groundContext(state, world, airline.id);
      const loyalty = loyaltyPull(state, who);
      const w = routeWeek(world, from, to, plan, when, {
        ai: state.ai,
        conditions,
        checksSeparate: true,
        transfer: routeTransfers(world, state, route),
        brand: rep ? { reputation: repScore, awareness: rep.awareness } : undefined,
        ...(ground ? { ground } : {}),
        ...(loyalty ? { loyalty } : {}),
        ...(model ? { model } : {}),
        ...climateOf(state, who, world),
        ...groupExtra(state, world, airline.id, from.id, to.id),
        anticipate,
      });
      const r = (w.revenue - totalCosts(w.costs)) / dates.length;
      res += r;
      extras += (w.ancillary ?? 0) / dates.length;
      byRoute.set(route.id, (byRoute.get(route.id) ?? 0) + r);
    }
    return { res, extras, byRoute };
  };
  // Today's model is judged at its best fares too (2026-12-12): a full airline at too low fares earns more by raising
  // them, and that alone isn't a reason to change the model.
  const now = [1, 1.15, 0.85].map((mult) => ({ mult, ...routesWith(airline, mult) })).reduce((x, y) => (y.res > x.res ? y : x));
  const current = setupOf(airline).model;
  const sigma = noiseOf(m, false);
  const ideas: ChoiceIdea[] = [];
  // The small step first (2026-12-12): paid bags and seat choice while keeping the model, as network airlines do with
  // their "light" fares (Lufthansa, British Airways, Air France-KLM since 2016-17). Full switches must beat it clearly.
  const levers = setupOf(airline).levers;
  let unbundled = 0;
  if (levers.bag === 'included' || levers.seats === 'free') {
    const who: Airline = { ...airline, business: { model: current, levers: { ...levers, bag: 'paid', seats: 'paid' }, pending: [] } };
    const next = routesWith(who);
    const truth = next.res - now.res;
    const est = truth + gauss(`model|unbundle|${state.time}`) * sigma * 0.08 * revenue * toUsd;
    unbundled = Math.max(0, est);
    if (est > 0.03 * revenue * toUsd) {
      const spread = 1.3 * sigma * 0.08 * revenue * toUsd;
      const commands = (['bag', 'seats'] as const)
        .filter((l) => levers[l] !== 'paid')
        .map((lever) => ({ type: 'SetLever', airlineId: airline.id, payload: { lever, value: 'paid' } }) as Command);
      ideas.push({
        kind: 'unbundle',
        target: 'model',
        params: { model: current, loss: Math.round(-result * toUsd) },
        command: { type: 'ApplyPlan', airlineId: airline.id, payload: { commands } },
        forecastUsd: Math.round(est),
        actualUsd: Math.round(truth),
        memo: { low: Math.round(est - spread), high: Math.round(est + spread), cashNowUsd: 0, startAt: state.time, facts: { routesUsd: Math.round(truth), extrasUsd: Math.round(next.extras) } },
      });
    }
  }
  // Crews (2026-12-19): fewer crews for more hours each only if the surplus leaves (severance); lower pay only once
  // today's wage agreements have ended (the union must sign the next one), counted for that part of the coming year.
  const agreementsEnd = Math.max(state.time, ...Object.values(airline.labour ?? {}).map((g) => g.until));
  const payShare = Math.max(0, 1 - Math.max(0, agreementsEnd - state.time) / (52 * WEEK));
  const transferShare = (() => {
    const h = state.finance[airline.id]?.history.slice(-MODEL_REVIEW_WEEKS) ?? [];
    let pax = 0;
    let transfer = 0;
    for (const wk of h) for (const st of Object.values(wk.routes)) { pax += st.pax; transfer += st.transfer ?? 0; }
    return pax > 0 ? transfer / pax : 0;
  })();
  const subsidiaryWay = active >= MODEL_SUBSIDIARY_FLEET || transferShare >= MODEL_SUBSIDIARY_TRANSFER;
  const flies = new Set(Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'active').map((a) => getAircraftType(a.typeId).category));
  const inGroup = (airline.equity?.holders ?? []).some((h) => h.kind === 'group' && h.shares * 2 > (airline.equity?.shares ?? 1));
  for (const model of MODELS) {
    if (model === current) continue;
    const lowFare = model === 'lowcost' || model === 'ultralowcost' || model === 'leisure';
    const asSubsidiary = lowFare && (subsidiaryWay || ownerRefuses(airline, model));
    if (!asSubsidiary && ownerRefuses(airline, model)) continue;
    // A hub airline doesn't become a regional one (2026-12-25: Austrian, 73 aircraft with 777s, was advised to in a recession).
    if (model === 'regional' && (subsidiaryWay || flies.has('widebody'))) continue;
    // An airline of a group leaves low-cost flying to the group's own brand (Austrian: Eurowings).
    if (asSubsidiary && inGroup) continue;
    if (asSubsidiary && airline.parentId) continue;
    const who = withModel(airline, model);
    const next = [1, 1.15, 0.85, 0.7].map((mult) => ({ mult, ...routesWith(who, mult) })).reduce((x, y) => (y.res > x.res ? y : x));
    const hoursRatio = crewHoursFactor(airline) / crewHoursFactor(who);
    const payRatio = crewPayFactor(who) / crewPayFactor(airline);
    const spread = 1.3 * sigma * 0.08 * revenue * toUsd;
    if (asSubsidiary) {
      // The routes that would earn more under the new brand move to a subsidiary with new crews on its own terms.
      const moved = routes.filter((r) => (next.byRoute.get(r.id) ?? 0) > (now.byRoute.get(r.id) ?? 0));
      if (!moved.length) continue;
      const gain = moved.reduce((n, r) => n + (next.byRoute.get(r.id) ?? 0) - (now.byRoute.get(r.id) ?? 0), 0) * MODEL_SUBSIDIARY_PRUDENCE;
      const share = moved.length / routes.length;
      const movedIds = new Set(moved.map((r) => r.id));
      const fleetMoved = Math.max(2, new Set(Object.values(state.flights).filter((f) => movedIds.has(f.routeId)).map((f) => f.aircraftId)).size);
      const office = hub ? overheadPerDayUsd(world, hub.country, fleetMoved) * 7 * priceLevelAt(state.time) * overheadFactor(who) : 0;
      const crews = crewWeek * share * (1 - payRatio * hoursRatio);
      const truth = gain + crews - office;
      const est = truth + gauss(`model|sub|${model}|${state.time}`) * sigma * 0.08 * revenue * toUsd;
      const costs = subsidiaryCosts(state, airline);
      const setupUsd = costs.setup * ((state.fx.USD ?? 1) / (state.fx[airline.currency] ?? 1));
      const codes = freeCodes(state, airline);
      if (!codes || est <= 0.03 * revenue * toUsd || setupUsd / est > MODEL_PAYBACK_WEEKS) continue;
      const certAt = certificateDate(state, world, airline, airline.hubId);
      ideas.push({
        kind: 'foundSubsidiary',
        target: 'model',
        params: { model, routes: moved.length, loss: Math.round(-result * toUsd) },
        command: { type: 'FoundSubsidiary', airlineId: airline.id, payload: { name: `${airline.name} ${SUBSIDIARY_SUFFIX[model] ?? 'Go'}`.slice(0, 40), ...codes, primary: airline.colors.secondary === '#ffffff' ? airline.colors.primary : airline.colors.secondary, secondary: '#ffffff', hubId: airline.hubId, model, capital: costs.minCapital * 2, routes: moved.map((r) => r.id) } },
        forecastUsd: Math.round(est),
        actualUsd: Math.round(truth),
        memo: {
          low: Math.round(est - spread),
          high: Math.round(est + spread),
          cashNowUsd: Math.round(setupUsd + costs.minCapital * 2 * ((state.fx.USD ?? 1) / (state.fx[airline.currency] ?? 1))),
          startAt: certAt,
          facts: { routes: moved.slice().sort((a, b) => (next.byRoute.get(b.id) ?? 0) - (now.byRoute.get(b.id) ?? 0) - ((next.byRoute.get(a.id) ?? 0) - (now.byRoute.get(a.id) ?? 0))).slice(0, 6).map((r) => world.airportById.get(r.destinationId)?.iata ?? '').join(', '), routesUsd: Math.round(gain), crewUsd: Math.round(crews), overheadUsd: Math.round(-office), certificateDate: toDate(certAt).toISOString().slice(0, 10) },
        },
      });
      continue;
    }
    const hoursSaving = crewWeek * (1 - hoursRatio);
    const paySaving = crewWeek * hoursRatio * (1 - payRatio) * (payRatio < 1 ? payShare : 1);
    const crewSaving = hoursSaving + paySaving;
    const officeSaving = headOffice * (overheadFactor(airline) - overheadFactor(who));
    const truth = next.res - now.res + crewSaving + officeSaving;
    const oneOff = switchCostUsd(state, world, airline, model) + Math.max(0, hoursSaving) * SEVERANCE_WEEKS;
    const est = truth + gauss(`model|${model}|${state.time}`) * sigma * 0.08 * revenue * toUsd;
    if (est <= 0.03 * revenue * toUsd + unbundled || oneOff / est > MODEL_PAYBACK_WEEKS) continue;
    ideas.push({
      kind: 'switchModel',
      target: 'model',
      params: { model, loss: Math.round(-result * toUsd) },
      command: { type: 'SwitchModel', airlineId: airline.id, payload: { model, ...(next.mult !== 1 ? { fareMult: next.mult } : {}) } },
      forecastUsd: Math.round(est),
      actualUsd: Math.round(truth),
      // A joint plan (2026-12-09): fares, crews and cabins change with the model.
      parts: modelParts(state, airline, model, next.mult, crewPayFactor(who) / crewPayFactor(airline), crewHoursFactor(who) / crewHoursFactor(airline)),
      memo: {
        low: Math.round(est - spread),
        high: Math.round(est + spread),
        cashNowUsd: Math.round(oneOff),
        startAt: state.time,
        facts: { fareChange: `${Math.round(next.mult * 100)} %`, routesUsd: Math.round(next.res - now.res), extrasUsd: Math.round(next.extras), crewUsd: Math.round(crewSaving), overheadUsd: Math.round(officeSaving), paybackWeeks: Math.max(1, Math.round(oneOff / est)), ...(payRatio < 1 && agreementsEnd > state.time ? { payCutDate: toDate(agreementsEnd).toISOString().slice(0, 10) } : {}) },
      },
    });
  }
  if (!ideas.length) return;
  ideas.sort((x, y) => (y.forecastUsd ?? 0) - (x.forecastUsd ?? 0));
  proposeChoice(state, world, airline, m.dept, m, ideas.slice(0, optionCount(m)), true);
}

function networkReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  timetableReview(state, world, airline, m);
  const seasonal = seasonalReview(state, world, airline, m);
  // Close: routes that have lost money for two months and still look bad.
  let closes = 0;
  let left = closuresLeft(state, airline);
  for (const route of Object.values(state.routes)) {
    if (left <= 0) break;
    if (route.airlineId !== airline.id || route.charter || route.freight || seasonal.has(route.id) || outOfSeason(route, state.time) || state.time - route.openedAt < 12 * WEEK || closes >= 2) continue;
    const past = recentResultUsd(state, airline, route.id, 8);
    if (past === null || past >= 0) continue;
    // A timetable just reworked (or on the table) gets its chance first (2026-12-24).
    if (protectedRoute(state, airline, route, 'timetable') || airline.mgmt!.proposals.some((p) => p.target === `tt|${route.id}`)) continue;
    // Not to a partner's hub: Zurich or Munich carry the partners' passengers too.
    if (partnerHub(world, airline, route.destinationId)) continue;
    // Judged over the whole year (a January and a July week) with the connecting passengers it brings to the other
    // routes (2026-12-20: a two-year play-test closed 44 of Austrian's routes, most after a winter of losses; real
    // network airlines keep feeder routes that lose in winter).
    const o = yearOutlook(state, world, airline, route);
    if (!o) continue;
    const sigma = noiseOf(m, m.specialty === (route.distanceKm > 4000 ? 'longHaul' : 'shortHaul'));
    const est = o.result + gauss(`close|${route.id}|${state.time}`) * sigma * 0.1 * o.revenue;
    if (est > leant(airline, 'network', -0.02, { grow: LEAN.growClose, profit: LEAN.profitClose }) * o.revenue) continue;
    closes++;
    left--;
    airline.mgmt!.reviewed[`${CLOSED}${route.id}`] = state.time;
    propose(state, world, airline, 'network', {
      kind: 'closeRoute',
      target: `route|${route.id}`,
      params: { route: routeName(world, route) },
      command: { type: 'CloseRoute', airlineId: airline.id, payload: { routeId: route.id, at: noticeDate(state) } },
      forecastUsd: Math.round(-est),
      actualUsd: Math.round(-o.result),
    });
  }

  idleAircraftIdeas(state, world, airline, m);
}

/** A route's week averaged over the year (January and July weeks by season length), plus what its connecting passengers
 * pay on the airline's other routes (about as much as on this one), as a network planner weighs a closure. */
function yearOutlook(state: GameState, world: EngineWorld, airline: Airline, route: Route): { result: number; revenue: number } | null {
  const year = toDate(state.time + 180 * DAY).getUTCFullYear();
  const w = routeOutlook(state, world, route, 1, 1, simTime(year, 1, 15));
  const s = routeOutlook(state, world, route, 1, 1, simTime(year, 7, 15));
  if (!w || !s) return null;
  const legs = playerConnections(world, state, airline.id, route.originId).legs.get(route.id);
  const a = world.airportById.get(route.originId);
  const b = world.airportById.get(route.destinationId);
  const feed = legs && a && b ? (legs[0].pax * legs[0].yield + legs[1].pax * legs[1].yield) * marketFareUsd(world, a, b, toDate(state.time)) : 0;
  const yr = (x: number, y: number) => x * SEASON_SHARE.winter + y * SEASON_SHARE.summer;
  return { result: yr(w.result, s.result) + holidayWorth(state, airline, route) + feed * (1 + LEAN.hubFeed * leaning(airline, 'network', 'hub')), revenue: yr(w.revenue, s.revenue) };
}

/** An aircraft's unused hours a week in the summer and in the winter (seasonal routes count only in their season). */
export function freeHours(state: GameState, a: Aircraft): { summer: number; winter: number } {
  const avail = WEEKLY_AVAILABLE_HOURS[getAircraftType(a.typeId).category];
  return { summer: avail - aircraftHours(state, a.id, undefined, { kind: 'summer' }), winter: avail - aircraftHours(state, a.id, undefined, { kind: 'winter' }) };
}

/** Weeks of the year each season setting flies, as a share (a summer-only route earns its July week for 7 months). */
export const SEASON_SHARE = { summer: 214 / 365, winter: 151 / 365 } as const;
/** Season symbols in route names (language-neutral). */
export const SEASON_MARK = { summer: '☀', winter: '❄' } as const;

/** All-year routes the head of network looks at each month for a seasonal timetable. */
const SEASONAL_PER_REVIEW = 3;

/**
 * Seasonal timetables (2026-12-10): an all-year route that loses money in one season and earns in the other flies only
 * in the good one (a holiday island summer-only, a ski route winter-only); its aircraft are then free for other work in
 * the rest of the year. Judged on a January and a July week of the coming year after crews. Returns the routes proposed.
 */
export function seasonalReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): Set<string> {
  const proposed = new Set<string>();
  const mg = airline.mgmt!;
  const year = toDate(state.time + 180 * DAY).getUTCFullYear();
  const jan = simTime(year, 1, 15);
  const jul = simTime(year, 7, 15);
  const routes = Object.values(state.routes)
    .filter((r) => r.airlineId === airline.id && !r.charter && !r.freight && !r.season && state.time - r.openedAt > 8 * WEEK && !protectedRoute(state, airline, r, 'timetable'))
    .sort((a, b) => (mg.reviewed[`season|${a.id}`] ?? 0) - (mg.reviewed[`season|${b.id}`] ?? 0))
    .slice(0, SEASONAL_PER_REVIEW);
  for (const route of routes) {
    mg.reviewed[`season|${route.id}`] = state.time;
    const pairs = pairsOfRoute(state, route.id);
    const a = state.aircraft[pairs[0]?.aircraftId ?? route.aircraftId];
    if (!a) continue;
    const type = getAircraftType(a.typeId);
    const crews = crewCostPerBlockHourUsd(world, airline, type, a.seats, a.cabin, route.originId) * conditionsOf(state, world).levels.costs * roundTripHours(type, route.distanceKm) * route.frequency;
    const w = routeOutlook(state, world, route, 1, 1, jan);
    const s = routeOutlook(state, world, route, 1, 1, jul);
    if (!w || !s) continue;
    const winter = w.result - crews;
    const summer = s.result - crews;
    // The season it should rest in loses clearly; the other earns.
    const keep = winter < -0.03 * w.revenue && summer > 0 ? 'summer' : summer < -0.03 * s.revenue && winter > 0 ? 'winter' : null;
    if (!keep) continue;
    const loss = keep === 'summer' ? winter : summer;
    const gain = -loss * SEASON_SHARE[keep === 'summer' ? 'winter' : 'summer'];
    const sigma = noiseOf(m, m.specialty === (route.distanceKm > 4000 ? 'longHaul' : 'shortHaul'));
    const est = gain + gauss(`season|${route.id}|${state.time}`) * sigma * 0.05 * Math.max(w.revenue, s.revenue);
    if (est <= 0) continue;
    const season = { kind: keep } as const;
    const flights = pairs.map((p) => ({ id: p.id, aircraftId: p.aircraftId, dep: p.dep, days: p.days, groundMin: p.groundMin, ...(p.fares ? { fares: p.fares } : {}) }));
    proposed.add(route.id);
    propose(state, world, airline, 'network', {
      kind: 'makeSeasonal',
      target: `route|${route.id}`,
      params: { route: routeName(world, route), season: keep },
      command: {
        type: 'UpdateRoute',
        airlineId: airline.id,
        payload: { routeId: route.id, aircraftId: route.aircraftId, frequency: route.frequency, fareFactor: route.fareFactor, classFares: route.classFares, season, ...(state.options.scheduling === 'detailed' ? { flights } : {}) },
      },
      forecastUsd: Math.round(est),
      actualUsd: Math.round(gain),
    });
  }
  return proposed;
}

/**
 * New destinations an established airline opens in a year, as a share of its network (2026-12-25: Austrian's heads opened
 * about 30 a year; the real Austrian adds a handful, big low-cost airlines grow by about a quarter).
 */
const NEW_ROUTES_SHARE = { network: 0.07, other: 0.3 };
const NEW_ROUTES_MIN = 8;

/** Closures a head proposes in a year: 4 % of an established network, at least 3 (2026-12-25: Austrian's heads gave up two routes
 * every month, Zurich, Rome and Nice among them). */
const CLOSURES_SHARE = 0.04;
const CLOSED = 'closing|';

export function closuresLeft(state: GameState, airline: Airline): number {
  const reviewed = airline.mgmt!.reviewed;
  for (const k of Object.keys(reviewed)) if (k.startsWith(CLOSED) && state.time - reviewed[k]! > 365 * DAY) delete reviewed[k];
  const routes = Object.values(state.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight).length;
  if (routes < 40) return Infinity;
  return Math.max(3, Math.round(CLOSURES_SHARE * routes)) - Object.keys(reviewed).filter((k) => k.startsWith(CLOSED)).length;
}

/** Is the airport a hub of one of the airline's partners? */
const partnerHub = (world: EngineWorld, airline: Airline, airportId: string): boolean => !!airline.partners?.some((id) => world.realAirlines?.byId.get(id)?.hubs.includes(airportId));

/** New routes the airline still opens this year. */
export function newRoutesLeft(state: GameState, airline: Airline): number {
  const routes = Object.values(state.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight);
  const recent = routes.filter((r) => state.time - r.openedAt < 365 * DAY).length;
  // An airline still in its first two years builds its network at its own pace.
  const old = routes.filter((r) => state.time - r.openedAt >= 365 * DAY).length;
  if (old < 20) return Infinity;
  const share = planOf(airline).cabin === 'dense' ? NEW_ROUTES_SHARE.other : NEW_ROUTES_SHARE.network;
  // The business plan asks for more destinations (2026-12-27): what is still missing, spread over the time left.
  const plan = airline.strategy?.now;
  const missing = Math.max(...(['destinations', 'longHaul'] as const).map((k) => (pursued(airline, k)?.target ?? 0) - (plan?.checks.at(-1)?.values[k] ?? 0)), 0);
  const years = plan ? Math.max(0.5, (plan.until - state.time) / (365 * DAY)) : 1;
  const asked = Math.min(Math.ceil(missing / years), Math.round(BUSINESS_PLAN.maxNewRoutes * old));
  return Math.max(NEW_ROUTES_MIN, Math.round(share * old), missing > 0 ? recent + Math.min(asked, missing) : 0) - recent;
}

/**
 * Network and regional airlines fly to a city's main airport, and to one airport per city (2026-12-25: Austrian's head of
 * network opened Charleroi, Beauvais and Stansted next to Brussels, Paris and Heathrow). Low-cost and leisure airlines go
 * where it is cheap.
 */
function otherAirportOfCity(world: EngineWorld, airline: Airline, d: Airport, served: ReadonlySet<string>): boolean {
  if (planOf(airline).cabin === 'dense') return false;
  // Where network airlines go, not how busy it is: Stansted has nearly as many routes as Heathrow, all of low-cost airlines.
  const real = world.realAirlines;
  const routes = (x: Airport) => real?.routesAt(x.id).filter((r) => ['legacy', 'regional'].includes(real.byId.get(r.airline)?.model ?? '')).length ?? 0;
  const own = Math.max(1, routes(d));
  return nearbyAirports(world, d).some((n) => served.has(n.airport.id) || (n.airport.size === 'large' && routes(n.airport) >= 2 * own));
}

/** Aircraft looked at per check for new routes (each costs a market forecast of many destinations). */
const IDLE_PER_CHECK = 4;

/**
 * Work for aircraft with unused hours: each one (most free hours first) that has no route proposal waiting gets one.
 * Runs every week (and when an aircraft arrives), so an aircraft bought without advice doesn't stand idle for months.
 */
export function idleAircraftIdeas(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  // A new subsidiary can't fly before its certificate (Phase 11.3).
  if (!certified(airline, state.time)) return;
  // No new flying while a crisis plan is in force.
  if (crisisFreeze(airline)) return;
  const waiting = new Set(airline.mgmt!.proposals.map((p) => p.target));
  const idle = Object.values(state.aircraft)
    // Also an aircraft on its way without a plan (2026-12-24): its routes are planned, and crews hired, before it lands.
    .filter((a) => a.airlineId === airline.id && (a.status === 'active' ? !a.plan?.destinations?.length : a.status === 'delivering' && !a.plan && a.deliveryAt <= state.time + PLAN_ROUTES_DAYS * DAY) && !waiting.has(`open|${a.id}`) && !acmiContractOf(state, a.id) && !a.spare && !isFreighter(getAircraftType(a.typeId)))
    // Seasonal routes (2026-12-10): an aircraft flying only summer routes has its winter free (and the other way round).
    .map((a) => ({ a, free: Math.max(...Object.values(freeHours(state, a))), avail: WEEKLY_AVAILABLE_HOURS[getAircraftType(a.typeId).category] }))
    .filter((x) => x.free >= 0.3 * x.avail)
    // An aircraft whose last look found nothing workable waits (2026-12-20), unless its free hours have changed.
    .filter((x) => !(state.time - (airline.mgmt!.reviewed[idleKey(state, x.a)] ?? -Infinity) < IDLE_RELOOK_DAYS * DAY))
    .sort((x, y) => y.free - x.free)
    .slice(0, IDLE_PER_CHECK);
  for (const { a } of idle) {
    const key = idleKey(state, a);
    let tell: (() => void) | null = null;
    let outcome = openRouteIdea(state, world, airline, m, { aircraftId: a.id, onNone: (f) => (tell = f) });
    // No new destination pays: more flights on the airline's own full routes (2026-12-25; before, only once the year's new
    // destinations were used up).
    if (outcome === 'none' && a.status === 'active' && state.options.scheduling === 'detailed') outcome = moreOnOwnRoutes(state, world, airline, m, a);
    if (outcome === 'none' && a.status === 'active' && !pairsOfAircraft(state, a.id).length) {
      const elsewhere = otherStationIdea(state, world, airline, m, a);
      if (elsewhere !== 'none') outcome = elsewhere;
    }
    if (outcome === 'none') (tell as (() => void) | null)?.();
    const reviewed = airline.mgmt!.reviewed;
    for (const k of Object.keys(reviewed)) if (k.startsWith(`idle|${a.id}|`)) delete reviewed[k];
    if (outcome === 'none') reviewed[key] = state.time;
  }
}

/** Other stations looked at for one idle aircraft. */
const OTHER_STATIONS = 3;

/**
 * Work for an aircraft without any flights at another of the airline's stations (2026-12-22): when no route pays from
 * where it stands, airlines move it to a base where one does. Before, spare aircraft stood at the hub while the head of
 * fleet leased more for the bases (a Munich airline: two idle 737s, four aircraft on their way to Paris and Bologna).
 * The stations with the fewest free hours in their own aircraft come first.
 */
function otherStationIdea(state: GameState, world: EngineWorld, airline: Airline, m: Manager, a: Aircraft): 'proposed' | 'none' {
  const home = stationOf(airline, a);
  const { baseId, locationId } = a;
  const freeAt = (id: string) =>
    Object.values(state.aircraft)
      .filter((x) => x.airlineId === airline.id && x.status === 'active' && x.id !== a.id && stationOf(airline, x) === id)
      .reduce((n, x) => n + Math.max(...Object.values(freeHours(state, x))), 0);
  const others = stationsOf(airline)
    .filter((id) => id !== home)
    .map((id) => ({ id, free: freeAt(id) }))
    .sort((x, y) => x.free - y.free)
    .slice(0, OTHER_STATIONS);
  for (const { id } of others) {
    // Looked at as if it stood there; it only really moves with the approved plan.
    if (stationAircraft(state, airline.id, a.id, id)) continue;
    const outcome = openRouteIdea(state, world, airline, m, { aircraftId: a.id, from: home, onNone: () => {} });
    // A head deciding alone has already moved it and opened the route.
    if (pairsOfAircraft(state, a.id).length) return 'proposed';
    if (baseId === undefined) delete a.baseId;
    else a.baseId = baseId;
    a.locationId = locationId;
    if (outcome === 'proposed') return 'proposed';
  }
  return 'none';
}

/**
 * Days before the head of network studies an idle aircraft again when the last study found nothing that works (no
 * timetable fits its free hours, no rights, nothing pays): a planner doesn't redo the same study every week. Austrian's
 * 767 and 777s with ~100 free hours a week in short gaps cost three seconds every Thursday for the same answer.
 */
const IDLE_RELOOK_DAYS = 28;
/** An aircraft on its way gets its routes planned from this many days before it arrives (hiring takes that long). */
const PLAN_ROUTES_DAYS = 70;
/** Destinations tried in the timetable at most, best first. */
const MAX_TRIES = 20;

/** The aircraft and its free hours: a study of it is remembered only while these stay the same. */
function idleKey(state: GameState, a: Aircraft): string {
  const f = freeHours(state, a);
  return `idle|${a.id}|${Math.round(f.summer)}|${Math.round(f.winter)}`;
}

/** The entry fares a planner tries for a new route between two airports (inside the regulated band in old years). */
export function entryFares(state: GameState, from: { country: string }, to: { country: string }, airline?: Airline): number[] {
  const [lo, hi] = fareRange(state, from, to);
  const model = airline ? setupOf(airline).model : 'network';
  const levels = model === 'lowcost' || model === 'ultralowcost' ? ENTRY_FARES_LOW : model === 'leisure' ? ENTRY_FARES_LEISURE : ENTRY_FARES;
  return [...new Set(levels.map((f) => Math.round(clamp(f, lo, hi) * 100) / 100))];
}

/** Destinations from a station that aircraft on their way (or waiting for crews or rights) are planned to open. */
export function comingDestinations(state: GameState, airlineId: string, stationId: string): Set<string> {
  const out = new Set<string>();
  const airline = state.airlines[airlineId];
  for (const a of Object.values(state.aircraft)) if (a.airlineId === airlineId && a.plan?.destinations && (a.plan.station ?? airline?.hubId) === stationId) for (const d of a.plan.destinations) out.add(d);
  return out;
}

/** What the head of network needs to value destinations for one aircraft (built once per look). */
export interface DestinationContext {
  a: Aircraft;
  type: AircraftType;
  origin: Airport;
  sigma: number;
  crewHour: number;
  bySeason: { summer: number; winter: number };
  dates: Date[];
  conditions: ReturnType<typeof conditionsOf>;
  extra: Pick<RouteContext, 'model' | 'anticipate' | 'anticipateWeekly'>;
}
export type YearWeek = { revenue: number; loadFactor: number; demand: number; result: number };
export interface DestinationPlan { d: Airport; km: number; freq: number; fare: number; est: number; w: YearWeek; season?: 'summer' | 'winter' }

export function destinationContext(state: GameState, world: EngineWorld, airline: Airline, m: Manager, a: Aircraft, bySeason: { summer: number; winter: number }): DestinationContext {
  const type = getAircraftType(a.typeId);
  const origin = world.airportById.get(stationOf(airline, a))!;
  const conditions = conditionsOf(state, world);
  const modelCtx = modelContext(state, world, airline);
  const year = toDate(state.time + 180 * DAY).getUTCFullYear();
  return {
    a,
    type,
    origin,
    sigma: noiseOf(m, m.specialty === (type.category === 'widebody' ? 'longHaul' : 'shortHaul')),
    crewHour: crewCostPerBlockHourUsd(world, airline, type, a.seats, a.cabin, origin.id) * conditions.levels.costs,
    bySeason,
    dates: [new Date(Date.UTC(year, 0, 15)), new Date(Date.UTC(year, 6, 15))],
    conditions,
    extra: { ...(modelCtx ? { model: modelCtx } : {}), anticipate: rivalsSettle(state, world, airline), anticipateWeekly: rivalsDefend(state, world, airline) },
  };
}

/**
 * One destination for one aircraft: all year, summer or winter only, at a few entry fares (newcomers win travellers
 * from the established airlines with lower prices), over a whole year — a January and a July week of the coming year
 * after crews, as the fleet planners do (a route judged by this week alone looked good all summer and lost money from
 * September, 2026-12-08). Like them, the head counts on less than a new route's first forecast. `best` is the head's
 * pick by their estimate (null when the aircraft has no hours for three round trips a week), `closest` the all-year
 * plan with the best true result.
 */
export function planDestination(state: GameState, world: EngineWorld, airline: Airline, ctx: DestinationContext, d: Airport, km: number): { best: DestinationPlan | null; closest: { d: Airport; result: number; freq: number } | null } {
  const { a, type, origin, sigma, crewHour, bySeason, dates, conditions } = ctx;
  const rt = roundTripHours(type, km);
  const plans = ([undefined, 'summer', 'winter'] as const)
    .map((season) => ({ season, freq: Math.min(14, Math.floor((season ? bySeason[season] : Math.min(bySeason.summer, bySeason.winter)) / rt)) }))
    .filter((x) => x.freq >= 3);
  let closest: { d: Airport; result: number; freq: number } | null = null;
  let best: DestinationPlan | null = null;
  if (!plans.length) return { best, closest };
  const noise = gauss(`open|${d.id}|${state.time}`) * sigma * 0.12;
  const weeksOf = weekCache(state, airline, `${origin.id}|${d.id}|${type.id}|${a.seats}|${JSON.stringify(a.cabin)}|${Math.max(0, yearOf(state.time) - a.builtYear)}`);
  for (const { season, freq } of plans) {
    // Travellers changing planes at the station onto it (a network airline's long-haul lives on them).
    const connecting = plannedTransfers(world, state, airline.id, origin.id, d.id, freq);
    for (const fare of entryFares(state, origin, d, airline)) {
      const key = `${freq}|${fare}`;
      const weeks =
        weeksOf.get(key) ??
        weeksOf
          .set(key, dates.map((at) => routeWeek(world, origin, d, { type, seats: a.seats, cabin: a.cabin, frequency: freq, fareFactor: fare, ageYears: Math.max(0, yearOf(state.time) - a.builtYear), rampUp: 1 }, at, { ai: state.ai, conditions, ...ctx.extra, ...climateOf(state, airline, world), ...groupExtra(state, world, airline.id, origin.id, d.id), ...(connecting ? { transfer: connecting } : {}) })))
          .get(key)!;
      // The weeks that count: January and July for all year, July for summer only, January for winter only.
      const counted = season === 'summer' ? [weeks[1]!] : season === 'winter' ? [weeks[0]!] : weeks;
      const avg = (f: (w: (typeof weeks)[number]) => number) => counted.reduce((n, w) => n + f(w), 0) / counted.length;
      // After the crews the flights need (as the accounts pay them).
      const result = avg((w) => w.revenue - totalCosts(w.costs)) - crewHour * rt * freq;
      const w: YearWeek = { revenue: avg((x) => x.revenue), loadFactor: avg((x) => x.loadFactor), demand: avg((x) => x.demand), result };
      // A seasonal route earns its season's week only part of the year (a week of the year on average).
      const share = season ? SEASON_SHARE[season] : 1;
      const prudence = leant(airline, 'network', FLEET_PLAN.newRoutePrudence, { grow: LEAN.growPrudence, profit: LEAN.profitPrudence });
      // Told to build the hub: destinations that bring connecting passengers count for more.
      const newPlace = !!pursued(airline, 'destinations') && !Object.values(state.routes).some((r) => r.airlineId === airline.id && (r.destinationId === d.id || r.originId === d.id));
      const hubBonus = connecting ? LEAN.hubFeed * leaning(airline, 'network', 'hub') * avg((x) => (x.transferPax / Math.max(1, x.pax)) * x.revenue) : 0;
      const est = ((result > 0 ? result * prudence : result) + noise * w.revenue + hubBonus + (km > BUSINESS_PLAN.longHaulKm && pursued(airline, 'longHaul') ? BUSINESS_PLAN.longHaulBonus * w.revenue : 0) + (newPlace ? BUSINESS_PLAN.newPlaceBonus * w.revenue : 0)) * share;
      if (!season && (!closest || w.result > closest.result)) closest = { d, result: w.result, freq };
      if (!best || est > best.est) best = { d, km, freq, fare, est, w, ...(season ? { season } : {}) };
    }
  }
  return { best, closest };
}

/**
 * The year's weeks already worked out today for a destination and an aircraft like this one (same type, seats, cabin
 * and age at the same station): several idle aircraft of a subfleet looked at the same day share them. Only for that
 * day and airline: the game moves on (and bookings, rivals, fares change) by the next look.
 */
let weekMemo: { key: string; map: Map<string, Map<string, ReturnType<typeof routeWeek>[]>> } | null = null;
function weekCache(state: GameState, airline: Airline, key: string): Map<string, ReturnType<typeof routeWeek>[]> {
  const day = `${state.time}|${airline.id}|${Object.keys(state.routes).length}|${Object.keys(state.flights).length}|${airline.mgmt?.decisions.length ?? 0}`;
  if (weekMemo?.key !== day) weekMemo = { key: day, map: new Map() };
  return weekMemo.map.get(key) ?? weekMemo.map.set(key, new Map()).get(key)!;
}

/**
 * What a planned new route is worth a week over the year (2026-12-17), tried on a copy of the game where it is open:
 * a January and a July week of the flights really planned (the season's week for a seasonal route), after crews, counted
 * over the year like the ranking. The ranking looked at up to `best.freq` round trips, but the timetable may hold fewer
 * (Gatwick–Algiers was ranked for 14 a week and opened with 3: forecast US$ 339 k a week, real US$ 107 k). `est` is the
 * head's estimate of it: the true value with their error (a fresh look, not the ranking's lucky guess); `spread` the
 * memo's likely range around it.
 */
export function plannedValue(sim: GameState, world: EngineWorld, ctx: DestinationContext, simRoute: Route, best: DestinationPlan, freq: number): { truth: number; est: number; spread: number } | null {
  const counted = (best.season === 'summer' ? [ctx.dates[1]!] : best.season === 'winter' ? [ctx.dates[0]!] : ctx.dates).map((dt) => simTime(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate()));
  const outlooks = counted.map((at) => routeOutlook(sim, world, simRoute, 1, 1, at));
  if (outlooks.some((o) => !o)) return null;
  const share = best.season ? SEASON_SHARE[best.season] : 1;
  const result = outlooks.reduce((n, o) => n + o!.result, 0) / outlooks.length - ctx.crewHour * roundTripHours(ctx.type, best.km) * freq;
  const revenue = outlooks.reduce((n, o) => n + o!.revenue, 0) / outlooks.length;
  return {
    truth: result * share,
    est: (result + gauss(`openMemo|${best.d.id}|${sim.time}`) * ctx.sigma * 0.12 * revenue) * share,
    spread: 1.3 * ctx.sigma * 0.12 * revenue * share,
  };
}

/**
 * Returns what came of it: 'proposed' (without crews for it now, the route starts when they are there), 'none' (nothing
 * workable) or 'skipped' (no idle aircraft to look at).
 */
export function openRouteIdea(state: GameState, world: EngineWorld, airline: Airline, m: Manager, prefer?: { aircraftId: string; destinationId?: string; from?: string; onNone?: (tell: () => void) => void }): 'proposed' | 'none' | 'skipped' {
  if (!certified(airline, state.time)) return 'skipped';
  const idle = Object.values(state.aircraft)
    .filter((a) => a.airlineId === airline.id && (a.status === 'active' || (!!prefer && a.status === 'delivering')) && (!prefer || a.id === prefer.aircraftId) && !acmiContractOf(state, a.id) && !a.spare && !isFreighter(getAircraftType(a.typeId)))
    .map((a) => {
      const avail = WEEKLY_AVAILABLE_HOURS[getAircraftType(a.typeId).category];
      const f = freeHours(state, a);
      return { a, free: Math.max(f.summer, f.winter), bySeason: f, avail };
    })
    .filter((x) => x.free >= 0.3 * x.avail)
    .sort((x, y) => y.free - x.free)[0];
  if (!idle) return 'skipped';
  const a = idle.a;
  const type = getAircraftType(a.typeId);
  const originId = stationOf(airline, a);
  const origin = world.airportById.get(originId);
  if (!origin) return 'skipped';
  // Enough new destinations this year: more flights where the airline's own flights are full, else the aircraft waits (and
  // the head of fleet gives it back if it stays idle).
  if (!prefer?.destinationId && newRoutesLeft(state, airline) <= 0) {
    if (a.status !== 'active' || state.options.scheduling !== 'detailed') return 'skipped';
    return moreOnOwnRoutes(state, world, airline, m, a);
  }
  const served = new Set(Object.values(state.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight && r.originId === originId).map((r) => r.destinationId));
  // Destinations an aircraft on its way will open are taken (2026-12-24: two aircraft were planned for one route).
  for (const id of comingDestinations(state, airline.id, originId)) if (id !== prefer?.destinationId) served.add(id);
  // Destinations already offered for another aircraft wait for the player's answer there.
  for (const p of airline.mgmt!.proposals) {
    for (const o of (p.options ?? [p]) as { command: Command; unavailable?: string }[]) {
      if (o.unavailable) continue;
      for (const c of o.command.type === 'ApplyPlan' ? o.command.payload.commands : [o.command]) if (c.type === 'OpenRoute') served.add(c.payload.destinationId);
    }
  }
  const reachable = [...world.airportById.values()]
    .filter((d) => d.id !== originId && !served.has(d.id) && (d.size === 'large' || d.size === 'medium') && d.longestRunwayM >= type.takeoffM)
    // An aircraft the head of fleet got for a particular destination: that one first.
    .filter((d) => !prefer?.destinationId || d.id === prefer.destinationId)
    .map((d) => ({ d, km: distanceKm(origin, d) }))
    .filter((x) => x.km >= 300 && x.km <= type.rangeKm * 0.9 && !otherAirportOfCity(world, airline, x.d, served))
    // Not where flights are banned or airports closed now (e.g. EU–Russia since 2022).
    .filter((x) => closureAt(state, x.d, state.time, origin).share < 0.5 && closureAt(state, origin, state.time, x.d).share < 0.5)
    // Only where the airline has (or needs no) traffic rights (Phase 12.1).
    .filter((x) => rightsAllow(state, world, airline, origin, x.d));
  // The biggest markets and the busiest real routes from the station (holiday islands are small cities but big routes).
  const real = world.realAirlines;
  const byMarket = [...reachable].sort((x, y) => y.d.marketPop - x.d.marketPop).slice(0, 30);
  const byRoute = real
    ? reachable
        .map((x) => ({ x, pax: real.observedWeeklyPax(originId, x.d.id) ?? real.travellers?.(originId, x.d.id)?.weekly ?? real.countedPax?.(originId, x.d.id) ?? 0 }))
        .filter((r) => r.pax > 0)
        .sort((p, q) => q.pax - p.pax)
        .slice(0, 30)
        .map((r) => r.x)
    : [];
  // And destinations many travellers fly to with a change today (US): where start-ups find their first routes.
  const byUnflown = unflown(world, origin, reachable.map((x) => x.d), 20).map((d) => reachable.find((x) => x.d.id === d.id)!);
  // And what the business model looks for (2026-12-09): holiday airports for a leisure airline, secondary airports for
  // low-cost, thin routes for a regional, long haul for a network airline's wide-bodies.
  const near = new Map(reachable.map((x) => [x.d.id, x]));
  const byModel = modelDestinations(state, world, airline, origin, planOf(airline).destinations, 15)
    .map((d) => near.get(d.id) ?? (!otherAirportOfCity(world, airline, d, served) && d.longestRunwayM >= type.takeoffM && distanceKm(origin, d) <= type.rangeKm * 0.9 && !served.has(d.id) && (!prefer?.destinationId || d.id === prefer.destinationId) ? { d, km: distanceKm(origin, d) } : null))
    .filter((x): x is { d: Airport; km: number } => !!x);
  // And airports that offered a deal for a route from here (airport incentives, 2026-12-13).
  const byDeal = (airline.incentives?.offers ?? [])
    .filter((o) => o.status === 'offered' && (o.validUntil ?? 0) > state.time && o.otherId === originId && !served.has(o.airportId))
    .map((o) => world.airportById.get(o.airportId))
    .filter((d): d is Airport => !!d && d.longestRunwayM >= type.takeoffM && distanceKm(origin, d) <= type.rangeKm * 0.9 && (!prefer?.destinationId || d.id === prefer.destinationId))
    .map((d) => near.get(d.id) ?? { d, km: distanceKm(origin, d) });
  const options = [...new Set([...byMarket, ...byRoute, ...byUnflown, ...byModel, ...byDeal])];
  const ctx = destinationContext(state, world, airline, m, a, idle.bySeason);
  const ranked: DestinationPlan[] = [];
  let closest: { d: Airport; result: number; freq: number } | null = null;
  for (const { d, km } of options) {
    const v = planDestination(state, world, airline, ctx, d, km);
    if (v.closest && (!closest || v.closest.result > closest.result)) closest = v.closest;
    if (v.best && v.best.est > leant(airline, 'network', 0.02, { grow: 0, profit: LEAN.profitMargin }) * v.best.w.revenue * (v.best.season ? SEASON_SHARE[v.best.season] : 1)) ranked.push(v.best);
  }
  ranked.sort((x, y) => y.est - x.est);
  // Nothing pays for this aircraft: the head says so (once a month per aircraft) with the best of the bad options,
  // instead of leaving it idle without a word (2026-12-08).
  if (!ranked.length) {
    // Said once a quarter per type, not for every aircraft of it (2026-12-24).
    const key = `noroute|${a.typeId}|${originId}`;
    const mgm = airline.mgmt!;
    const tell = () => {
      if (!closest || state.time - (mgm.reviewed[key] ?? -Infinity) < 91 * DAY) return;
      mgm.reviewed[key] = state.time;
      postMessage(state, { airlineId: airline.id, kind: 'noProfitableRoute', level: 'caution', params: { registration: a.registration, route: `${code(world, originId)}–${code(world, closest.d.id)}`, frequency: closest.freq, loss: Math.round(-closest.result * ((state.fx[airline.currency] ?? 1) / (state.fx.USD ?? 1))), currency: airline.currency, wide: getAircraftType(a.typeId).category === 'widebody' ? 1 : 0 } });
    };
    // Its other stations are looked at first (2026-12-22).
    if (prefer?.onNone) prefer.onNone(tell);
    else tell();
    return 'none';
  }
  const detailed = state.options.scheduling === 'detailed';
  const ideas: ChoiceIdea[] = [];
  let slotsShort = false;
  // The best ones first; where slots are the problem further down the list, to airports and hours that have some (2026-12-24:
  // Gatwick had 35 destinations that paid, but only the first six were tried, and the aircraft stood idle for a month).
  for (const [tried, best] of ranked.slice(0, MAX_TRIES).entries()) {
    if (ideas.length >= optionCount(m) || (ideas.length && tried >= optionCount(m) + 2) || (tried >= 6 && !slotsShort)) break;
    let command: Command = null as never;
    let freq = best.freq;
    let planned: FlightSpec[] | null = null;
    const season = best.season ? { kind: best.season } : undefined;
    // Try it on a copy of the game: slots, curfews and the timetable must work, and it gives the true effect. The copy
    // shares the bookings and the day's operations (opening a route touches neither; a full copy was a tenth of the time).
    // Where slots are short: fewer flights.
    let sim = state;
    let r: CommandResult = { ok: false, error: 'noSlot' };
    for (const wanted of [...new Set([best.freq, 7, 3])].filter((f) => f <= best.freq)) {
      if (detailed) {
        planned = newRouteSpecs(state, world, { ...draftRoute(airline.id, origin, best.d), ...(season ? { season } : {}) }, a, wanted, m, best.fare);
        if (!planned) break;
        freq = planned.reduce((n, sp) => n + dayCount(sp.days), 0);
      } else freq = wanted;
      command = { type: 'OpenRoute', airlineId: airline.id, payload: { destinationId: best.d.id, originId, aircraftId: a.id, frequency: freq, fareFactor: best.fare, ...(detailed ? { flights: planned! } : {}), ...(season ? { season } : {}) } };
      sim = lightCopy(state);
      r = applyCommand(sim, world, command);
      if (r.ok || r.error !== 'noSlot') break;
      slotsShort = true;
    }
    const simRoute = r.ok && r.id ? sim.routes[r.id] : undefined;
    const period = nextPeriod(season, state.time);
    // The year's value of the flights really planned, and the head's estimate of it (2026-12-17).
    const value = simRoute ? plannedValue(sim, world, ctx, simRoute, best, freq) : null;
    if (!value || value.est <= 0) continue;
    const { truth, est, spread } = value;
    // Without crews for it now, the route starts when HR has them (2026-12-24): the wait is part of the memo.
    const crews = a.status === 'delivering' || (airline.crew && !crewsFit(state, sim, world, airline.id)) ? crewsReady(state, sim, world, airline) : null;
    if (command.type === 'OpenRoute') command = { ...command, payload: { ...command.payload, whenCrewed: true } };
    const start = Math.max(crews?.at ?? state.time + DAY, a.status === 'delivering' ? a.deliveryAt : 0);
    const name = `${code(world, originId)}–${code(world, best.d.id)}${best.season ? ` ${SEASON_MARK[best.season]}` : ''}`;
    const rivals = competitorsOn(world, origin, best.d, undefined, state.ai)?.length ?? 0;
    ideas.push({
      kind: 'openRoute',
      target: `open|${a.id}`,
      params: { route: name, frequency: freq, registration: a.registration, ...(best.season ? { season: best.season } : {}), ...(prefer?.from ? { movedTo: code(world, originId) } : {}) },
      // An aircraft from another station moves here first, in one step with the route.
      command: prefer?.from
        ? { type: 'ApplyPlan', airlineId: airline.id, payload: { commands: [{ type: 'StationAircraft', airlineId: airline.id, payload: { aircraftId: a.id, airportId: originId } }, command] } }
        : command,
      forecastUsd: Math.round(est),
      actualUsd: Math.round(truth),
      // The planned flights, as in a timetable package's preview.
      ...(planned ? { changes: planned.map((sp) => ({ route: name, flight: `${airline.iata} …`, before: '', after: `${hhmm(sp.dep)} ${daysText(sp.days)} ${a.registration}` })) } : {}),
      memo: {
        low: Math.round(est - spread),
        high: Math.round(est + spread),
        cashNowUsd: 0,
        startAt: Math.max(start, period?.[0] ?? 0),
        facts: { ...(crews?.missing ? { crewToHire: crews.missing } : {}), ...(best.season ? { season: best.season } : {}), distanceKm: Math.round(best.km), frequency: freq, fare: `${Math.round(best.fare * 100)} %`, rivals, loadFactor: `${Math.round(best.w.loadFactor * 100)} %`, marketPax: Math.round(best.w.demand) },
      },
    });
  }
  if (!ideas.length) {
    return 'none';
  }
  // One route at a time: the head looks at what is left the next day, with the new route in the timetable.
  proposeChoice(state, world, airline, 'network', m, ideas, true);
  return 'proposed';
}

// ─── Fleet: lease extensions and idle aircraft ──────────────────────────────────

/** What an aircraft's flights earned a week lately (USD, before crews and leases): its share of its routes' results. */
function aircraftContributionUsd(state: GameState, airline: Airline, a: Aircraft): number {
  let sum = 0;
  const routes = new Set(pairsOfAircraft(state, a.id).filter((p) => !state.routes[p.routeId]?.charter).map((p) => p.routeId));
  for (const id of routes) {
    const r = recentResultUsd(state, airline, id, 4);
    if (r === null) continue;
    const all = pairsOfRoute(state, id);
    sum += (r * all.filter((p) => p.aircraftId === a.id).length) / Math.max(1, all.length);
  }
  return sum;
}

/** An aircraft without flights waits for its crews at most this long after it arrived. */
const CREW_WAIT_DAYS = 182;

function fleetReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const mg = airline.mgmt!;
  for (const a of Object.values(state.aircraft)) {
    if (a.airlineId !== airline.id || a.status !== 'active') continue;
    const wide = getAircraftType(a.typeId).category === 'widebody';
    const sigma = noiseOf(m, m.specialty === 'leasing' || m.specialty === (wide ? 'widebody' : 'narrowbody'));
    // Charter contracts and ACMI keep an aircraft busy too (Phase 11.4).
    const flying = pairsOfAircraft(state, a.id).length > 0 || !!a.spare || !!acmiContractOf(state, a.id) || (!!a.winter?.crisis && yearOf(state.time) - a.builtYear < CRISIS.retireAge) || Object.values(state.charter?.contracts ?? {}).some((c) => c.aircraftId === a.id && c.status === 'upcoming');
    // Waiting for crews in training doesn't make an aircraft idle: it is needed once they are there. Only a new aircraft or one
    // with routes planned waits for crews, though (2026-12-25: at a big airline somebody is always in training, so an
    // aircraft without work never counted as idle and two 777s stood for most of two years).
    const family = ratingFamily(a.typeId);
    const crewComing = (!!a.plan?.destinations?.length || state.time - a.deliveryAt < CREW_WAIT_DAYS * DAY) && Object.values(airline.crew?.stations ?? {}).some((st) => st.pipeline.some((b) => b.family === family || (b.role === 'cabin' && !flying)));
    if (flying || crewComing) delete mg.idleSince[a.id];
    else mg.idleSince[a.id] ??= state.time;

    // A lease ending within a year: extend it if the aircraft earns more than the new rent.
    // An old one only as long as its replacement takes, or for one more year in its last months (2026-12-22): before,
    // leases of 25-year-old aircraft were extended by three years again and again.
    const successor = Object.values(state.aircraft).find((x) => x.plan?.replaces === a.id);
    const old = yearOf(state.time) - a.builtYear >= FLEET_PLAN.leaseOldAge + leant(airline, 'fleet', 0, { young: -LEAN.renewYears, cheap: LEAN.renewYears });
    const years = !a.lease ? 0 : successor ? Math.min(6, Math.ceil((successor.deliveryAt - a.lease.endAt) / (365 * DAY))) : old ? 1 : 3;
    if (a.lease && years >= 1 && a.lease.endAt - state.time <= (old && !successor ? FLEET_PLAN.leaseOldExtendDays : 365) * DAY && a.lease.endAt - state.time > 30 * DAY && flying) {
      const rentWeek = ((extensionRentUsd(a, state.time) * leaseRentFactor(airline)) * 12) / 52;
      const truth = aircraftContributionUsd(state, airline, a) - rentWeek;
      const est = truth + gauss(`extend|${a.id}|${state.time}`) * sigma * 0.3 * rentWeek;
      if (est > 0) {
        propose(state, world, airline, 'fleet', {
          kind: 'extendLease',
          target: `aircraft|${a.id}`,
          params: { registration: a.registration, years },
          command: { type: 'ExtendLease', airlineId: airline.id, payload: { aircraftId: a.id, years } },
          forecastUsd: Math.round(est),
          actualUsd: Math.round(truth),
        });
      }
    }

    // Standing idle for six weeks: give a leased aircraft back early, sell an owned one.
    const since = mg.idleSince[a.id];
    if (since === undefined || state.time - since < 6 * WEEK) continue;
    // Kept while a union was promised the fleet (2026-12-27).
    if (guaranteeHolds(state, world, airline, a.id)) continue;
    let truth: number;
    let command: Command;
    if (a.lease) {
      const weeksLeft = Math.max(1, (a.lease.endAt - state.time) / WEEK);
      const rentWeek = (convert(a.lease.monthlyRent, 'USD', state.fx).amount * 12) / 52;
      const fee = earlyReturnFeeUsd(a, state.time);
      truth = rentWeek - fee / weeksLeft;
      // A long lease costs years of rent to end: before that, the aircraft gets time to find work (2026-12-24: the head
      // had paid € 31–37 m each to give back young long-haul jets after six quiet weeks).
      const affordable = fee <= 0.1 * airline.cash.amount * usdPerBook(state, airline.currency);
      if (fee > 26 * rentWeek && !(state.time - since >= 26 * WEEK && affordable)) continue;
      command = { type: 'ReturnLease', airlineId: airline.id, payload: { aircraftId: a.id } };
    } else if (a.owned) {
      // The money tied up in it and its parking, storage care and insurance too (2026-12-24: old, written-off aircraft
      // stood idle for over a year, as selling them seemed to save nothing).
      truth = idleCostUsdWeek(state, a, a.owned, usdPerBook(state, airline.currency));
      command = { type: 'SellAircraft', airlineId: airline.id, payload: { aircraftId: a.id } };
      // On offer to other airlines: that gets half a year (2027-01-01).
      const ad = adOf(airline, a.id);
      if (ad && state.time - ad.since < 26 * WEEK) continue;
      const lease = ad ? null : leaseIdea(state, world, airline, a, (wide ? 3500 : 1500) * priceLevelAt(state.time));
      if (lease && lease.week > 0) {
        const off = (x: number, what: string) => Math.round(x + gauss(`idle|${what}|${a.id}|${state.time}`) * sigma * 0.3 * Math.abs(x));
        const weeks = Math.round((state.time - since) / WEEK);
        const memo = (x: number, cash: number, startAt: SimTime, facts: Record<string, string | number>) => ({ low: Math.round(x * 0.8), high: Math.round(x * 1.15), cashNowUsd: cash, startAt, facts });
        proposeChoice(state, world, airline, 'fleet', m, [
          { kind: 'sellAircraft', target: `aircraft|${a.id}`, params: { registration: a.registration, weeks }, command, forecastUsd: off(truth, 'sell'), actualUsd: Math.round(truth), memo: memo(truth, 0, state.time, { saleUsd: Math.round(aircraftMarketValueUsd(a, state.time) * 0.97) }) },
          { kind: 'leaseOutAd', target: `aircraft|${a.id}`, params: { registration: a.registration, weeks, years: lease.years }, command: { type: 'OfferLease', airlineId: airline.id, payload: { aircraftId: a.id, rent: 'usual', years: lease.years } }, forecastUsd: off(lease.week, 'lease'), actualUsd: Math.round(lease.week), memo: memo(lease.week, handoverUsd(state, a), state.time + lease.weeksToFind * WEEK, { rentUsd: lease.rentUsd, weeksToFind: lease.weeksToFind }) },
        ], true);
        continue;
      }
    } else continue;
    const est = truth + gauss(`idle|${a.id}|${state.time}`) * sigma * 0.3 * Math.abs(truth);
    if (est <= 0) continue;
    propose(state, world, airline, 'fleet', {
      kind: a.lease ? 'returnLease' : 'sellAircraft',
      target: `aircraft|${a.id}`,
      params: { registration: a.registration, weeks: Math.round((state.time - since) / WEEK), ...(a.lease ? { fee: `US$ ${(earlyReturnFeeUsd(a, state.time) / 1e6).toFixed(1)} m` } : {}) },
      command,
      forecastUsd: Math.round(est),
      actualUsd: Math.round(truth),
    });
  }
  // More aircraft than work: the oldest one's flights go to the others and it is sold (2026-12-25).
  retireReview(state, world, airline);
  // The fleet's future: aircraft to add, resize or renew (fleetPlanning.ts).
  fleetPlanReview(state, world, airline, m);
  // Winter work for aircraft idle in the coming winter (2026-12-12).
  winterPlanReview(state, world, airline, m);
}

// ─── Maintenance: an own hangar ─────────────────────────────────────────────────

function maintenanceReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const level = priceLevelAt(state.time);
  // An own hangar with free bays works for other airlines too (2026-12-29).
  for (const h of Object.values(state.hangars ?? {})) {
    if (h.airlineId !== airline.id || !h.ready || h.othersSince !== undefined) continue;
    const week = hangarOthers(state, h, 1).usdDay * 7;
    if (week > 0) propose(state, world, airline, 'maintenance', { kind: 'hangarOthers', target: `hangarOthers|${h.id}`, params: { size: h.size, airport: world.airportById.get(h.airportId)?.iata ?? h.airportId }, command: { type: 'ServeOthers', airlineId: airline.id, payload: { id: h.id, on: true } }, forecastUsd: Math.round(week), actualUsd: Math.round(week) });
  }
  for (const size of ['narrow', 'wide'] as HangarSize[]) {
    if (Object.values(state.hangars ?? {}).some((h) => h.airlineId === airline.id && h.size === size)) continue;
    const fleet = Object.values(state.aircraft).filter(
      (a) => a.airlineId === airline.id && a.status === 'active' && (getAircraftType(a.typeId).category === 'widebody') === (size === 'wide'),
    );
    if (fleet.length < 4) continue;
    let spend = 0;
    let days = 0;
    let checks = 0;
    for (const a of fleet) {
      const p = PROGRAMME[getAircraftType(a.typeId).category];
      const c = checkOffer(state, a, 'C', state.time, state.time - 365 * DAY);
      const d = checkOffer(state, a, 'D', state.time, state.time - 365 * DAY);
      spend += c.usd / (p.cMonths / 12) + d.usd / p.dYears;
      days += c.days / (p.cMonths / 12) + d.days / p.dYears;
      checks += 1 / (p.cMonths / 12) + 1 / p.dYears;
    }
    // Two bays: checks beyond what they can take still go to an MRO.
    const capacity = (HANGARS[size].bays * 365) / Math.max(1, days / Math.max(checks, 1e-6));
    const savings = spend * (1 - OWN_HANGAR_PRICE_SHARE) * Math.min(1, capacity / Math.max(checks, 1e-6));
    const yearly = savings - HANGARS[size].runningUsdPerDay * 365 * level - (HANGARS[size].usd * level) / HANGAR_LIFE_YEARS;
    const truth = yearly / 52;
    const sigma = noiseOf(m, m.specialty === (size === 'wide' ? 'widebody' : 'narrowbody'));
    const est = truth + (gauss(`hangar|${size}|${state.time}`) * sigma * 0.3 * savings) / 52;
    if (est * 52 < HANGARS[size].usd * level * 0.05) continue;
    propose(state, world, airline, 'maintenance', {
      kind: 'buildHangar',
      target: `hangar|${size}`,
      params: { size, usd: Math.round(HANGARS[size].usd * level) },
      command: { type: 'BuildHangar', airlineId: airline.id, payload: { size } },
      forecastUsd: Math.round(est),
      actualUsd: Math.round(truth),
    });
  }
}

// ─── HR: crew plans and wage offers ─────────────────────────────────────────────

function hrReview(state: GameState, world: EngineWorld, airline: Airline): void {
  if (plansAlone(airline.mgmt!.delegation.flightops)) return; // crews.ts plans every Monday
  const short = crewShortfall(state, world, airline.id);
  if (short.pilots + short.cabin <= 0) return;
  propose(state, world, airline, 'flightops', {
    kind: 'crewPlan',
    target: 'crewPlan',
    params: { pilots: short.pilots, cabin: short.cabin },
    command: { type: 'RunCrewPlan', airlineId: airline.id, payload: {} },
    forecastUsd: null,
    actualUsd: null,
  });
}

/** Mondays in a row with too many crews before the head of HR proposes reductions (not after one quiet week). */
const SURPLUS_WEEKS = 8;

/**
 * Too many crews (2026-12-19): after two months with more pilots or cabin crew than the timetable needs now and in the
 * other season (plus a margin), the head of HR proposes letting the surplus go — voluntary leave, early retirement and
 * part-time first, as airlines do, at about three months' pay each; the union takes it badly. Agency crews leave by
 * themselves before that. Job cuts always come to the CEO.
 */
function crewSurplusReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const mg = airline.mgmt!;
  const surplus = crewSurplus(state, world, airline.id);
  const streak = (mg.crewSurplus ??= {});
  const keys = new Set(surplus.map((x) => `${x.station}|${x.family ?? ''}|${x.role}`));
  for (const k of Object.keys(streak)) if (!keys.has(k)) delete streak[k];
  for (const k of keys) streak[k] = (streak[k] ?? 0) + 1;
  const due = surplus.filter((x) => (streak[`${x.station}|${x.family ?? ''}|${x.role}`] ?? 0) >= SURPLUS_WEEKS);
  if (!due.length || mg.proposals.some((p) => p.kind === 'crewReduce')) return;
  const payWeek = due.reduce((n, x) => n + x.payYearUsd, 0) / 52;
  const severance = due.reduce((n, x) => n + x.severanceUsd, 0);
  const est = payWeek * (1 + gauss(`crewReduce|${airline.id}|${state.time}`) * noiseOf(m) * 0.1);
  for (const x of due) delete streak[`${x.station}|${x.family ?? ''}|${x.role}`];
  propose(state, world, airline, 'hr', {
    kind: 'crewReduce',
    target: 'crewReduce',
    params: { pilots: due.filter((x) => x.role !== 'cabin').reduce((n, x) => n + x.count, 0), cabin: due.filter((x) => x.role === 'cabin').reduce((n, x) => n + x.count, 0), severance: Math.round(severance) },
    command: { type: 'ApplyPlan', airlineId: airline.id, payload: { commands: due.map((x) => ({ type: 'ReleaseCrew', airlineId: airline.id, payload: { station: x.station, role: x.role, family: x.family, count: x.count } }) as Command) } },
    forecastUsd: Math.round(est),
    actualUsd: Math.round(payWeek),
  });
}

/** The head of HR's offer: just above where the head thinks the union will sign (a guess that improves with skill). */
export function managerWageOffer(m: Manager, t: WageTalks, seed: string): number {
  const sigma = noiseOf(m, m.specialty === 'negotiation');
  const guess = t.floor + gauss(seed) * sigma * Math.max(0.005, t.demand - t.inflation * 0.9);
  return Math.round(clamp(guess + 0.001, 0, t.demand) * 1000) / 1000;
}

// ─── Daily step ──────────────────────────────────────────────────────────────────

/** New-route ideas for routes the airline flies by now (opened by hand or from another proposal) can't be taken: gone. */
function dropStaleRouteIdeas(state: GameState, airline: Airline): void {
  const mg = airline.mgmt!;
  const flown = new Set(Object.values(state.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight).map((r) => `${r.originId}|${r.destinationId}`));
  // Charter requests somebody else has won or that are closed by now (2027-01-01).
  const gone = (id?: string) => !!id && !((state.charter?.tenders[id]?.closesAt ?? 0) > state.time);
  const stale = (c: Command): boolean => (c.type === 'BidCharter' ? gone(c.payload.tenderId) : c.type === 'ApplyPlan' ? c.payload.commands.some(stale) : c.type === 'OpenRoute' && flown.has(`${c.payload.originId ?? airline.hubId}|${c.payload.destinationId}`));
  mg.proposals = mg.proposals.filter((p) => {
    if (!p.options?.length) return !stale(p.command);
    for (const o of p.options) if (!o.unavailable && stale(o.command)) o.unavailable = o.command.type === 'BidCharter' ? 'tenderClosed' : 'routeExists';
    return !p.options.every((o) => o.unavailable);
  });
}

export function managersDailyStep(state: GameState, world: EngineWorld): void {
  subsidiaryHandovers(state, world);
  const date = toDate(state.time);
  const day = date.getUTCDate();
  for (const airline of Object.values(state.airlines)) {
    if (airline.controller !== 'human' || !airline.mgmt) continue;
    const mg = airline.mgmt;
    // Departments added later (games from before them): they wait for the player's OK.
    mg.delegation.product ??= 'approve';
    mg.delegation.cargo ??= 'approve';
    mg.delegation.charter ??= 'approve';
    mg.delegation.finance ??= 'approve';
    if (!mg.delegation.flightops) {
      // Flight operations and safety (2026-12-24): crew planning moves from HR to the new department, with its directions.
      mg.delegation.flightops = mg.delegation.hr;
      mg.delegation.safety ??= 'limits';
      for (const list of [mg.directions, mg.objections]) {
        const d = list?.hr;
        if (d && (d.to === 'reserve' || d.to === 'slim')) { list!.flightops = d; delete list!.hr; }
      }
      if (airline.crew && plansAlone(mg.delegation.flightops)) airline.crew.auto = true;
    }
    // Delegation of authority (2026-12-19): departments that waited for every OK now decide within limits.
    if ((mg.authorityV ?? 0) < 1) {
      for (const d of DEPARTMENTS) if (mg.delegation[d] === 'approve') mg.delegation[d] = 'limits';
      if (airline.crew && mg.delegation.flightops === 'limits') airline.crew.auto = true;
      mg.authorityV = 1;
    }
    actedToday = proposedToday = 0;
    // Salaries (an overhead of the day).
    const salaries = Object.values(mg.heads).reduce((n, m) => n + salaryUsdNow(world, airline, m!, state.time) / 365, 0);
    if (salaries > 0) bookPnl(state, airline.id, 'overhead', -book(state, airline.id, 'management', money(-Math.round(salaries), 'USD')).amount);
    mg.proposals = mg.proposals.filter((p) => p.expiresAt > state.time);
    dropStaleRouteIdeas(state, airline);
    if (weekdayOf(state.time) === 0) {
      candidateMarket(state, world, airline);
      recheckInbox(state, world, airline);
    }
    finishSearches(state, world, airline);
    careersDailyStep(state, world, airline);
    teamsDailyStep(state, world, airline);
    postsDailyStep(state, airline);
    const h = headsOf(state, airline);
    // Each regular task leaves a line in the department's work list: when, and what came of it (2026-12-24).
    const job = (id: string, run: () => number | void) => {
      const [a, p] = [actedToday, proposedToday];
      const extra = run() ?? 0;
      (mg.work ??= {})[id] = { at: state.time, acted: actedToday - a + extra, proposed: proposedToday - p };
    };
    const { revenue, network, fleet, maintenance, operations, hr, finance, product, cargo } = h;
    if (date.getUTCDay() === 1) {
      job('crisis', () => crisisReview(state, world, airline, h));
      if (h.revenue) {
        job('fares', () => revenueReview(state, world, airline, revenue!));
        job('rivalSales', () => rivalSaleReview(state, world, airline, revenue!));
        job('limits', () => limitReview(state, world, airline, revenue!));
        job('flightFares', () => flightFareReview(state, world, airline, revenue!));
      }
      // Charter and wet-lease requests (2026-12-13): the head of charter, or the head of revenue standing in.
      job('charter', () => charterReview(state, world, airline));
      job('cargoBids', () => charterReview(state, world, airline, true));
      if (h.flightops) {
        job('crewPlan', () => hrReview(state, world, airline));
        job('standby', () => standbyReview(state, world, airline));
      }
      // (A crisis plan keeps the crews on short-time work for the upturn.)
      if (h.hr && !crisisFreeze(airline)) job('surplus', () => crewSurplusReview(state, world, airline, hr!));
    }
    // The business model, monthly when the airline loses money (on its own: not part of the network chain below).
    // (Not in a slump from outside, which passes; an airline losing money for other reasons may need another model.)
    if (day === 5 && airline.crisis?.cause !== 'market' && (network ?? revenue)) job('model', () => modelReview(state, world, airline, (network ?? revenue)!));
    // Traffic rights: the head of network applies for designations where the biggest markets need one (Phase 12.1).
    if (day === 4 && network) job('rights', () => designationReview(state, world, airline, network));
    // Airport incentives: the head of network asks keen airports in range for deals (2026-12-13).
    if (day === 6 && network) job('deals', () => dealReview(state, world, airline, network));
    // Holidays and big events: extra flights and flights that rest (2026-12-23).
    if (date.getUTCDay() === 1 && network) job('special', () => specialDaysReview(state, world, airline, network));
    if (day === 28 && network) job('network', () => networkReview(state, world, airline, network));
    else if (h.network && ((mg.recheckOpen && mg.recheckOpen <= state.time) || date.getUTCDay() === 4)) {
      // Every Thursday, and when crews or a taken route proposal leave hours free: work for idle aircraft.
      delete mg.recheckOpen;
      job('idle', () => idleAircraftIdeas(state, world, airline, network!));
    }
    if (day === 12 && date.getUTCMonth() % 3 === 0 && revenue) job('buckets', () => bucketPriceReview(state, world, airline, revenue));
    if (day === MEETING_DAY && fleet) job('fleet', () => fleetReview(state, world, airline, fleet));
    if (day === 26 && maintenance) {
      if (date.getUTCMonth() % 3 === 1) job('upgrades', () => upgradeReview(state, world, airline, maintenance));
      job('hangar', () => maintenanceReview(state, world, airline, maintenance));
      job('noise', () => hushkitReview(state, world, airline));
    }
    if (day === 11 && operations) {
      job('spares', () => spareReview(state, world, airline));
      job('buffers', () => bufferReview(state, world, airline, operations));
    }
    // Safety and flight operations (2026-12-24).
    if (date.getUTCDay() === 2 && h.safety) job('findings', () => auditReview(state, world, airline));
    if (day === 16 && date.getUTCMonth() % 3 === 0 && h.safety) job('measures', () => measureReview(state, world, airline, h.safety!));
    if (day === 17 && date.getUTCMonth() % 3 === 1 && h.flightops) job('flying', () => flyingReview(state, world, airline, h.flightops!));
    if (day === 14 && hr) {
      job('pay', () => extraPayReview(state, world, airline));
      if (date.getUTCMonth() === 8) job('seasonalCrew', () => seasonalCrewReview(state, world, airline));
    }
    // The hub and the partners (2026-12-13): gates, lounges, slots, loyalty, alliances and codeshares.
    if (certified(airline, state.time)) hubDailyStep(state, world, airline, h, job);
    // The treasury (2026-12-13): cash, loans, hedging, permits, dividends.
    if (day === 27 && finance) {
      job('treasury', () => treasuryReview(state, world, airline, finance));
      job('costs', () => {});
      const note = costReport(state, airline);
      if (note) mg.work!.costs!.note = note;
      if (date.getUTCMonth() === 3) mg.work!.dividend = { ...mg.work!.treasury! };
      if (date.getUTCMonth() % 6 === 3) job('ipo', () => ipoReview(state, world, airline));
    }
    // Aircraft on their way without a standard cabin: the head of product has one ready before they arrive (2026-12-24).
    if (h.product) arrivalCabinReview(state, world, airline, h.product);
    // Cabins (2026-12-08): standard layouts per type and refits of non-standard aircraft.
    if (day === 25 && h.product && certified(airline, state.time)) {
      job('cabins', () => productReview(state, world, airline, product!));
      job('brand', () => brandReview(state, world, airline, product!));
      job('newSeats', () => newSeatsReview(state, world, airline, product!));
      job('onboard', () => onboardReview(state, world, airline, product!));
      job('dining', () => diningReview(state, world, airline, product!));
      job('caterer', () => catererReview(state, world, airline, product!));
      job('look', () => lookReview(state, world, airline, product!));
      if (date.getUTCMonth() % 3 === 1) job('care', () => careReview(state, world, airline, product!));
      job('training', () => trainingReview(state, world, airline, product!));
      job('uniform', () => uniformReview(state, world, airline, product!));
    }
    if (day === 24 && cargo && certified(airline, state.time)) job('cargoRates', () => cargoReview(state, world, airline, cargo));
    // Freighters and the sales agent's report (2026-12-13).
    if (day === 24 && certified(airline, state.time)) job('freighters', () => cargoFleetReview(state, world, airline));
    // Today's meetings put their decisions on the table, checked once more against what can happen (2026-12-24).
    if (release(state, airline)) recheckInbox(state, world, airline);
    // The monthly management meeting (2026-12-08), once last month is filed and the heads' papers are ready.
    if (day === MEETING_DAY && Object.values(h).some(Boolean)) {
      const report = holdMeeting(state, world, airline);
      if (report) postMessage(state, { airlineId: airline.id, kind: 'managementMeeting', level: report.items.some((i) => i.level === 'warning') ? 'caution' : 'info', params: { waiting: report.waiting, issues: report.items.filter((i) => i.level === 'caution' || i.level === 'warning').length } });
    }
    flushMessages(state, airline);
  }
}

/** One line in the log for what the managers did or suggested today. */
export function flushMessages(state: GameState, airline: Airline): void {
  // What they decided alone is reported once a week, on Mondays (2026-12-24).
  const mg = airline.mgmt!;
  mg.weekActed = (mg.weekActed ?? 0) + actedToday;
  if (mg.weekActed && weekdayOf(state.time) === 0) {
    postMessage(state, { airlineId: airline.id, kind: 'managerActions', level: 'info', params: { count: mg.weekActed } });
    mg.weekActed = 0;
  }
  // New proposals stand on the to-do list one by one: no extra message (2026-12-24).
  actedToday = proposedToday = 0;
}

/** Waiting proposals, for the screens. */
export const openProposals = (airline: Airline): Proposal[] => (airline.mgmt?.proposals ?? []).filter(onTable);

/**
 * Airport incentives (2026-12-13): once a month the head of network asks the keenest smaller airports within the fleet's
 * reach that the airline doesn't fly to yet for a deal (one per two stars, at least one, at most two). The answers count
 * in the forecasts of new routes while the offers are open.
 */
/** Holidays and big events (2026-12-23): some ten weeks ahead (at the latest two) the head of network plans the airline's
 * days around one: extra flights where it is full, regular flights resting on its quiet days. Better heads find more. */
const SPECIAL_AHEAD = { from: 14, until: 75 } as const;
function specialDaysReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  if (state.options.scheduling !== 'detailed') return;
  for (const p of specialPeriods(state, world, airline.id, SPECIAL_AHEAD.until)) {
    const key = `special|${p.id}|${p.main}`;
    if (airline.mgmt!.reviewed[key] || p.main < state.time + SPECIAL_AHEAD.from * MINUTES_PER_DAY) continue;
    airline.mgmt!.reviewed[key] = state.time;
    // The head misjudges some routes: suggestions that look good to them.
    const ideas = suggestDates(state, world, airline, p, looks(m, 8 * m.skill)).filter((i) => i.gain * (1 + 0.5 * noiseOf(m) * gauss(`${key}|${m.id}|${i.routeId}|${i.date}`)) > 1000);
    const gain = ideas.reduce((n, i) => n + i.gain, 0);
    if (gain < SPECIAL_MIN_USD) continue;
    propose(state, world, airline, 'network', {
      target: key,
      kind: 'specialDays',
      params: { special: p.id, main: p.main, extras: ideas.filter((i) => i.extra).length, rests: ideas.filter((i) => i.rest).length, gainUsd: Math.round(gain) },
      command: { type: 'SetDates', airlineId: airline.id, payload: { ...changeOf(ideas), lenient: true } },
      forecastUsd: null,
      actualUsd: null,
    });
  }
}
/** Below this one-off gain a holiday isn't worth a plan (USD). */
const SPECIAL_MIN_USD = 5000;

/**
 * Travellers a week to a destination worth a letter from the head of network (0 = not): enough for a few flights, in reach
 * of the business model, open to flights (2026-12-28: a low-cost airline from Porto asked Ibadan, Payam and Sana'a for
 * deals and applied for rights to Kinshasa, only because millions live there).
 */
function worthAsking(state: GameState, world: EngineWorld, airline: Airline, station: Airport, d: Airport): number {
  const { levers, model: chosen } = setupOf(airline);
  const model = effectiveModel(levers, chosen);
  if ((model === 'lowcost' || model === 'ultralowcost' || model === 'leisure') && distanceKm(station, d) > ASK_MAX_KM) return 0;
  if (closureAt(state, d, state.time, station).share >= 0.5) return 0;
  const pax = market(world, station, d).weeklyPax;
  return pax >= ASK_MIN_PAX ? pax : 0;
}
const ASK_MAX_KM = 5000;
const ASK_MIN_PAX = 250;

function dealReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): number | void {
  // A growth deal at the hub or a base (2026-12-27): a rebate on all charges there for a promise the airline can keep.
  if (toDate(state.time).getUTCMonth() % 3 === 1 && !airline.crisis?.plan && !isYoung(state, airline)) {
    const idea = growthIdea(state, world, airline, growing(airline));
    const weekUsd = idea ? idea.usdYear / 52 : 0;
    if (idea && weekUsd >= 500)
      propose(state, world, airline, 'network', {
        kind: 'airportGrowth',
        target: `airportGrowth|${idea.airportId}`,
        params: { airport: world.airportById.get(idea.airportId)?.iata ?? idea.airportId, growth: Math.round(idea.growth * 100), years: idea.years },
        command: { type: 'AskGrowth', airlineId: airline.id, payload: { airportId: idea.airportId, growth: idea.growth, years: idea.years, byHead: true } },
        forecastUsd: Math.round(weekUsd * (1 + (unit(`growthidea|${m.id}|${state.time}`) - 0.5) * noiseOf(m, false))),
        actualUsd: Math.round(weekUsd),
      });
  }
  const range = Math.max(0, ...Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && !isFreighter(getAircraftType(a.typeId))).map((a) => getAircraftType(a.typeId).rangeKm * 0.9));
  if (!range) return;
  const flown = new Set(Object.values(state.routes).filter((r) => r.airlineId === airline.id).flatMap((r) => [r.originId, r.destinationId]));
  const asked = new Set((airline.incentives?.offers ?? []).filter((o) => state.time - o.askedAt < 180 * MINUTES_PER_DAY).map((o) => `${o.airportId}|${o.otherId}`));
  const ideas: { station: string; d: string; score: number }[] = [];
  for (const stationId of stationsOf(airline)) {
    const station = world.airportById.get(stationId);
    if (!station) continue;
    for (const d of world.airportById.values()) {
      if (flown.has(d.id) || asked.has(`${d.id}|${stationId}`)) continue;
      const km = distanceKm(station, d);
      if (km < 300 || km > range) continue;
      const e = eagerness(world, d, state.time);
      if (e < 0.3) continue;
      const pax = worthAsking(state, world, airline, station, d);
      if (pax) ideas.push({ station: stationId, d: d.id, score: e * Math.sqrt(pax) });
    }
  }
  const most = Math.min(2, Math.max(1, Math.round(m.skill / 2)));
  let left = most;
  for (const w of ideas.sort((a, b) => b.score - a.score)) {
    if (left <= 0) break;
    if (askIncentive(state, world, airline.id, w.d, w.station, true)) continue;
    postMessage(state, { airlineId: airline.id, kind: 'incentiveAsked', level: 'info', params: { airport: world.airportById.get(w.d)?.iata ?? w.d, other: world.airportById.get(w.station)?.iata ?? w.station, by: m.name } });
    left--;
  }
  return most - left;
}

/**
 * Traffic rights (Phase 12.1): once a month the head of network applies for designations (paperwork, free) under the
 * bilateral agreements of the biggest markets the fleet can reach from the airline's stations, one per star a month at
 * most two, where a place is free.
 */
function designationReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): number | void {
  const range = Math.max(0, ...Object.values(state.aircraft).filter((a) => a.airlineId === airline.id).map((a) => getAircraftType(a.typeId).rangeKm * 0.9));
  if (!range) return;
  const sides = designatingSides(world, airline, state.time);
  const wanted = new Map<string, { side: string; other: string; pop: number }>();
  for (const stationId of stationsOf(airline)) {
    const station = world.airportById.get(stationId);
    if (!station || !sides.includes(station.country)) continue;
    for (const d of world.airportById.values()) {
      if ((d.size !== 'large' && d.size !== 'medium') || d.country === station.country) continue;
      const km = distanceKm(station, d);
      if (km < 300 || km > range) continue;
      const r = legRights(state, world, airline, station, d, { fromStation: true });
      if (!('error' in r) || r.error !== 'noDesignation') continue;
      const pax = worthAsking(state, world, airline, station, d);
      if (!pax) continue;
      const k = `${station.country}|${d.country}`;
      const w = wanted.get(k) ?? { side: station.country, other: d.country, pop: 0 };
      w.pop += pax;
      wanted.set(k, w);
    }
  }
  const most = Math.min(2, Math.max(1, Math.round(m.skill / 2)));
  let left = most;
  for (const w of [...wanted.values()].sort((a, b) => b.pop - a.pop)) {
    if (left <= 0) break;
    const v = bilateralView(state, world, airline, w.side, w.other);
    if (v.holders.length >= v.designations) continue;
    if (applyDesignation(state, world, airline.id, w.side, w.other)) continue;
    postMessage(state, { airlineId: airline.id, kind: 'designationApplied', level: 'info', params: { side: w.side, other: w.other, by: m.name } });
    left--;
  }
  return most - left;
}
