// The career ladder (2027-01-01): real airlines look for a new CEO now and then. Whoever has a good record hears from a
// headhunter: a call, an interview with the supervisory board, and, if it goes well, a contract to sign. Everything that
// happens by chance comes from stable hashes, so loading a save again changes nothing. Moving on starts a new game in
// the same world (nextJob.ts).
import { AUSTRIAN_RUNG, JOB_AIRLINES, OFFER, RUNGS, STANDING, VACANCY, type Rung } from '../data/jobs';
import { TAKEOVERS } from '../data/takeovers';
import { boardEvent } from './board';
import { postMessage } from './core';
import { REAL_AIRLINES_FROM } from './era';
import { sumPeriods } from './finance';
import { groupIds, groupMonths } from './group';
import { unit } from './hash';
import { periodKpis } from './kpis';
import type { Airline, CareerJob, GameState, JobOffer } from './state';
import { MINUTES_PER_DAY, startOfMonth, toDate, yearOf } from './time';
import { fleetLinesIn } from './takeover';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
const YEAR = 365.25 * DAY;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Airlines that can hire the player, in the order of the ladder. */
export const LADDER: readonly { id: string; rung: Rung }[] = [{ id: 'AUA', rung: AUSTRIAN_RUNG }, ...JOB_AIRLINES].map(({ id, rung }) => ({ id, rung })).sort((a, b) => a.rung - b.rung);

export const parentOf = (state: GameState): Airline | undefined => Object.values(state.airlines).find((a) => a.controller === 'human' && !a.parentId);
const aircraftOf = (state: GameState, airline: Airline) => {
  const ids = new Set(groupIds(state, airline.id));
  return Object.values(state.aircraft).filter((a) => ids.has(a.airlineId) && a.status === 'active').length;
};

/** The job as it stands today (or on the last day), as an entry of the career. */
export function jobToday(state: GameState, airline: Airline, reason: CareerJob['reason']): CareerJob {
  const since = airline.board?.since ?? airline.foundedAt;
  const months = groupMonths(state, airline).filter((m) => m.start >= startOfMonth(since));
  const k = months.length ? periodKpis(sumPeriods(months[0]!.start, months), state.routes, 30, 1) : null;
  return { airline: airline.name, ...(airline.realId ? { realId: airline.realId } : {}), from: since, to: state.time, reason, margin: k?.margin ?? null, aircraft: aircraftOf(state, airline) };
}

export type StandingPart = 'years' | 'margin' | 'size' | 'board' | 'awards' | 'dismissed';
export interface Standing {
  points: number;
  parts: Partial<Record<StandingPart, number>>;
  years: number;
  /** Average margin of the last years in charge, null without accounts. */
  margin: number | null;
  /** The biggest airline led so far. */
  aircraft: number;
}

/** What supervisory boards elsewhere think of the player. */
export function standing(state: GameState): Standing {
  const S = STANDING;
  const airline = parentOf(state);
  const jobs: CareerJob[] = [...(state.career?.jobs ?? []), ...(airline && !state.dismissed ? [jobToday(state, airline, 'left')] : [])];
  let years = 0;
  let weight = 0;
  let sum = 0;
  let aircraft = 0;
  let dismissed = 0;
  const from = state.time - S.recentYears * YEAR;
  for (const j of jobs) {
    years += (j.to - j.from) / YEAR;
    // Careers from before the ladder don't know the size: a real airline was Austrian.
    aircraft = Math.max(aircraft, j.aircraft ?? (j.realId ? 65 : 5));
    const recent = Math.max(0, j.to - Math.max(j.from, from));
    if (j.margin !== null && recent > 0) {
      weight += recent;
      sum += recent * j.margin;
    }
    if (j.reason === 'dismissed' || j.reason === 'bankrupt') dismissed += S[j.reason] * Math.max(0, 1 - (state.time - j.to) / (S.fadeYears * YEAR));
  }
  const margin = weight > 0 ? sum / weight : null;
  const won = (state.awards ?? []).filter((a) => a.player).length;
  const parts: Standing['parts'] = {
    years: Math.min(S.yearsMax, years * S.year),
    // A few weeks of accounts say little: full weight after a year.
    margin: margin === null ? 0 : clamp((margin - S.marginZero) / (S.marginFull - S.marginZero), 0, 1) * S.margin * Math.min(1, weight / YEAR),
    size: Math.min(1, Math.log1p(aircraft) / Math.log1p(S.sizeFull)) * S.size,
    ...(airline?.board && !state.dismissed && !state.options.sandbox ? { board: clamp((airline.board.confidence - 50) / 50, -1, 1) * S.board } : {}),
    ...(won ? { awards: Math.min(S.awardMax, won * S.award) } : {}),
    ...(dismissed ? { dismissed } : {}),
  };
  return { points: clamp(Object.values(parts).reduce((a, b) => a + b, 0), 0, 100), parts, years, margin, aircraft };
}

/** Real airlines hire CEOs in games with their real fleets: from 2026 on; Austrian in past years too. */
function canHire(state: GameState, world: EngineWorld, id: string): boolean {
  const real = world.realAirlines?.byId.get(id);
  const current = parentOf(state);
  if (!real || current?.realId === id) return false;
  const status = state.ai.airlines[id]?.status ?? 'active';
  if (status !== 'active') return false;
  const scenario = TAKEOVERS[id];
  if (!scenario) return false;
  const past = (state.options.startYear ?? REAL_AIRLINES_FROM) < REAL_AIRLINES_FROM;
  return past ? !scenario.job && fleetLinesIn(scenario, yearOf(state.time)).length > 0 : true;
}

/** Since when the post has been vacant (undefined: it isn't). */
export function vacantSince(state: GameState, id: string): number | undefined {
  const d = toDate(state.time);
  const month = d.getUTCFullYear() * 12 + d.getUTCMonth();
  for (let k = 0; k < VACANCY.openMonths; k++) if (unit(`${state.seed}|ceo|${id}|${month - k}`) < VACANCY.perMonth) return month - k;
  // An airline in court protection wants somebody new at the top.
  return state.ai.airlines[id]?.court ? month : undefined;
}

export type Missing = 'standing' | 'aircraft' | 'years';
export interface LadderRow {
  id: string;
  rung: Rung;
  /** What the board there would still miss. */
  missing: Missing[];
  vacant: boolean;
  offer?: JobOffer;
  current: boolean;
  /** Worked there before. */
  former: boolean;
}

export function missingFor(rung: Rung, s: Standing): Missing[] {
  const r = RUNGS[rung];
  return [...(s.points < r.standing ? (['standing'] as const) : []), ...(s.aircraft < r.aircraft ? (['aircraft'] as const) : []), ...(s.years < r.years ? (['years'] as const) : [])];
}

/** The ladder as the player sees it. */
export function ladder(state: GameState, world: EngineWorld, s = standing(state)): LadderRow[] {
  const current = parentOf(state)?.realId;
  return LADDER.filter((x) => x.id === current || canHire(state, world, x.id)).map((x) => {
    const offer = state.career?.offers?.find((o) => o.realId === x.id);
    return {
      ...x, missing: missingFor(x.rung, s), vacant: x.id !== current && vacantSince(state, x.id) !== undefined,
      ...(offer ? { offer } : {}), current: x.id === current, former: !!state.career?.jobs.some((j) => j.realId === x.id),
    };
  });
}

/**
 * Real airlines that would take a player without a job (dismissed, or the airline bankrupt): every post they are good
 * enough for that is open now; if none is, the two best of the highest step they reach (some months of looking).
 */
export function jobOffers(state: GameState, world: EngineWorld): string[] {
  const last = state.career?.jobs.at(-1);
  const rows = ladder(state, world).filter((r) => !r.missing.length && !(r.id === last?.realId && last.reason !== 'left'));
  const open = rows.filter((r) => r.vacant);
  const top = Math.max(0, ...rows.map((r) => r.rung));
  return (open.length ? open : rows.filter((r) => r.rung === top).sort((a, b) => unit(`${state.seed}|${state.time}|${a.id}`) - unit(`${state.seed}|${state.time}|${b.id}`)).slice(0, 2)).map((r) => r.id);
}

// ─── Headhunters ────────────────────────────────────────────────────────────────

export type JobError = 'jobUnknown' | 'jobNotNow';

/** The player answers a headhunter: interested (an interview follows) or not. */
export function answerJob(state: GameState, realId: string, yes: boolean): JobError | null {
  const career = state.career;
  const o = career?.offers?.find((x) => x.realId === realId);
  if (!career || !o) return 'jobUnknown';
  if (yes) {
    if (o.status !== 'called') return 'jobNotNow';
    o.status = 'interview';
    o.at = state.time;
    o.until = state.time + OFFER.decideDays * DAY;
    return null;
  }
  drop(state, realId);
  return null;
}

/** Whether headhunters should call at all. */
export function setLooking(state: GameState, looking: boolean): void {
  const career = (state.career ??= { jobs: [], wealthEur: 0 });
  career.notLooking = !looking;
  if (!looking) career.offers = (career.offers ?? []).filter((o) => o.status !== 'called');
}

function drop(state: GameState, realId: string): void {
  const career = state.career!;
  career.offers = (career.offers ?? []).filter((x) => x.realId !== realId);
  (career.rest ??= {})[realId] = state.time + OFFER.restDays * DAY;
}

/** Chance at the interview. */
export const interviewChance = (rung: Rung, s: Standing): number => clamp(OFFER.chance + (s.points - RUNGS[rung].standing) * OFFER.perPoint, 0, OFFER.chanceMax);

/** Daily: decisions after interviews, calls and contracts that lapse; on the 5th of the month headhunters ring. */
export function jobsDailyStep(state: GameState, world: EngineWorld): void {
  const airline = parentOf(state);
  if (!airline || state.dismissed || state.options.sandbox || state.goal) return;
  const post = (kind: 'jobCall' | 'jobOffer' | 'jobNo' | 'jobLapsed' | 'jobLeak', realId: string, level: 'info' | 'caution' = 'info') =>
    postMessage(state, { airlineId: airline.id, kind, level, params: { realId, name: world.realAirlines?.byId.get(realId)?.name ?? realId } });
  for (const o of [...(state.career?.offers ?? [])]) {
    if (!canHire(state, world, o.realId)) {
      drop(state, o.realId);
      post('jobLapsed', o.realId);
      continue;
    }
    if (state.time < o.until) continue;
    if (o.status !== 'interview') {
      drop(state, o.realId);
      post('jobLapsed', o.realId);
      continue;
    }
    const s = standing(state);
    const rung = LADDER.find((x) => x.id === o.realId)!.rung;
    const key = `${state.seed}|job|${o.realId}|${o.at}`;
    if (unit(`${key}|leak`) < OFFER.leak && airline.board) {
      boardEvent(state, airline, 'jobTalks', OFFER.leakPoints);
      post('jobLeak', o.realId, 'caution');
    }
    if (unit(`${key}|yes`) < interviewChance(rung, s)) {
      o.status = 'offer';
      o.until = state.time + OFFER.signDays * DAY;
      post('jobOffer', o.realId);
    } else {
      drop(state, o.realId);
      post('jobNo', o.realId);
    }
  }
  if (toDate(state.time).getUTCDate() !== 5 || state.career?.notLooking) return;
  const open = state.career?.offers?.length ?? 0;
  if (open >= OFFER.open) return;
  const now = LADDER.find((x) => x.id === airline.realId)?.rung ?? 0;
  const rows = ladder(state, world)
    .filter((r) => r.vacant && !r.current && !r.offer && !r.missing.length && (state.career?.rest?.[r.id] ?? 0) <= state.time && r.rung >= now)
    .sort((a, b) => b.rung - a.rung || (a.id < b.id ? -1 : 1));
  // One call a month: the best post open.
  const best = rows[0];
  if (!best) return;
  const career = (state.career ??= { jobs: [], wealthEur: 0 });
  (career.offers ??= []).push({ realId: best.id, status: 'called', at: state.time, until: state.time + OFFER.answerDays * DAY });
  post('jobCall', best.id);
}
