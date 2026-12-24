// Teams under the heads of department (2026-12-24): staff that follow the airline's size with a delay, their
// experience and mood, what that does to the head's work (how much they look at, how well they judge), and deputies
// who step up when a head leaves.
import { CAREER } from '../data/careers';
import { DEPARTMENTS, SALARY_USD, type Department } from '../data/managers';
import { TEAM, TEAM_NEED, TEAM_OFFICE, TEAM_SIZES, TEAM_TRAININGS, type TeamSize, type TeamTraining } from '../data/teams';
import { setupOf } from './businessModel';
import { noteCareer, trainingUsd, traitsOf, type CareerError } from './careers';
import { book, postMessage } from './core';
import { wageFactor } from './economics';
import { priceLevelAt } from './era';
import { bookPnl } from './fleet';
import { groupIds } from './group';
import { unit } from './hash';
import { POSTS } from '../data/safety';
import { GROUP_DEPARTMENTS, makeManager } from './managers';
import { money } from './money';
import type { Airline, GameState, Manager, Team } from './state';
import { MINUTES_PER_DAY, toDate } from './time';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
const WEEK = 7 * DAY;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** People the department needs at the airline's size (with subsidiaries it plans for). */
export function teamNeed(state: GameState, airline: Airline, dept: Department): number {
  const ids = new Set([airline.id]);
  if (!airline.parentId && GROUP_DEPARTMENTS.has(dept)) for (const id of groupIds(state, airline.id)) if (!state.airlines[id]?.mgmt?.heads[dept]) ids.add(id);
  let [aircraft, routes] = [0, 0];
  for (const a of Object.values(state.aircraft)) if (ids.has(a.airlineId) && a.status === 'active') aircraft++;
  for (const r of Object.values(state.routes)) if (ids.has(r.airlineId) && !r.charter) routes++;
  const [base, perAircraft, perRoute] = TEAM_NEED[dept];
  return Math.max(1, Math.round((base + perAircraft * aircraft + perRoute * routes) * TEAM_OFFICE[setupOf(airline).levers.overhead]));
}
export const teamTarget = (need: number, size: TeamSize): number => Math.max(1, Math.round(need * TEAM.size[size]));
/** People there for the people needed (1 = enough). */
export const teamCover = (t: Team): number => clamp(t.staff / Math.max(1, t.need), 0.4, 1.5);
export const strained = (t: Team | undefined): boolean => !!t && (teamCover(t) < TEAM.strained || t.mood < TEAM.low);

/** What the team does to the errors in the head's judgement (1 = a usual team). */
export function teamNoise(t: Team): number {
  const c = teamCover(t);
  return (c < 1 ? 1 + (1 - c) * TEAM.noiseShort : 1 - (c - 1) * TEAM.noiseSpare) * (1 + (0.5 - t.experience) * TEAM.noiseExperience) * (t.mood < TEAM.low ? TEAM.noiseMood : 1);
}
/** How many things a head can look at with this team, from the usual number. */
export const looks = (m: Pick<Manager, 'reach' | 'posts'>, usual: number): number => Math.max(1, Math.round((usual * (m.reach ?? 1)) / (1 + POSTS.reach * (m.posts ?? 0))));

/** A year's cost of the team beyond a usual one (USD of the day; negative = saved). */
export function teamCostUsd(state: GameState, world: EngineWorld, airline: Airline, t: Pick<Team, 'staff' | 'need' | 'training'>): number {
  const wages = wageFactor(world, world.airportById.get(airline.hubId)?.country ?? 'AT') * priceLevelAt(state.time);
  return ((t.staff - t.need) * TEAM.costUsd + t.staff * TEAM.trainingUsd[t.training]) * wages;
}

function refresh(airline: Airline): void {
  for (const [dept, m] of Object.entries(airline.mgmt!.heads) as [Department, Manager | undefined][]) {
    const t = airline.mgmt!.teams?.[dept];
    if (!m) continue;
    if (!t) {
      delete m.team;
      delete m.reach;
      continue;
    }
    m.team = Math.round(teamNoise(t) * 1000) / 1000;
    m.reach = Math.round(clamp(teamCover(t), 0.5, 1.4) * 100) / 100;
  }
}

/** A deputy: someone from the team, usually a star below the head. */
function newDeputy(state: GameState, world: EngineWorld, airline: Airline, dept: Department): Manager {
  const head = airline.mgmt!.heads[dept];
  const seed = `${state.seed}|${airline.id}|deputy|${dept}|${state.time}`;
  const skill = clamp((head?.skill ?? 2) - (unit(`${seed}|below`) < 0.7 ? 1 : 2), 1, 3);
  return { ...makeManager(world, airline, dept, seed, skill), hiredAt: state.time };
}

/** Every department with a head has a team (a usual one at first; nobody notices a change in older games). */
export function ensureTeams(state: GameState, world: EngineWorld, airline: Airline): void {
  const mg = airline.mgmt!;
  for (const dept of DEPARTMENTS) {
    if (!mg.heads[dept] || mg.teams?.[dept]) continue;
    const need = teamNeed(state, airline, dept);
    const t: Team = { size: 'normal', training: 'usual', need, staff: need, experience: 0.5, mood: TEAM.mood };
    if (need >= TEAM.deputyFrom && !mg.heads[dept]!.acting) t.deputy = newDeputy(state, world, airline, dept);
    (mg.teams ??= {})[dept] = t;
  }
  refresh(airline);
}

/** Daily: what teams cost beyond the usual; Mondays: hiring, leaving, learning, mood; monthly: deputies' own careers. */
export function teamsDailyStep(state: GameState, world: EngineWorld, airline: Airline): void {
  const mg = airline.mgmt!;
  ensureTeams(state, world, airline);
  const teams = Object.entries(mg.teams ?? {}) as [Department, Team][];
  const extra = Math.round(teams.reduce((n, [, t]) => n + teamCostUsd(state, world, airline, t), 0) / 365);
  if (extra) bookPnl(state, airline.id, 'overhead', -book(state, airline.id, 'management', money(-extra, 'USD')).amount);
  const date = toDate(state.time);
  if (date.getUTCDay() === 1) for (const [dept, t] of teams) week(state, world, airline, dept, t);
  if (date.getUTCDate() === 1) for (const [dept, t] of teams) deputyMonth(state, airline, dept, t);
  refresh(airline);
}

function week(state: GameState, world: EngineWorld, airline: Airline, dept: Department, t: Team): void {
  const seed = `${state.seed}|team|${airline.id}|${dept}|${Math.floor(state.time / WEEK)}`;
  /** A whole number of people from an expected value. */
  const people = (x: number, what: string) => Math.floor(x) + (unit(`${seed}|${what}`) < x % 1 ? 1 : 0);
  const head = airline.mgmt!.heads[dept];
  t.need = teamNeed(state, airline, dept);
  const target = teamTarget(t.need, t.size);
  const leaving = people((t.staff * TEAM.turnover * (t.mood < TEAM.low ? TEAM.turnoverLow : t.mood > TEAM.high ? TEAM.turnoverHigh : 1)) / 52, 'leave');
  t.staff = Math.max(1, t.staff - leaving);
  if (t.staff < target) {
    const joining = Math.min(target - t.staff, people(Math.max(0.5, target * TEAM.hireWeek), 'join'));
    t.experience = (t.experience * t.staff + TEAM.newcomer * joining) / (t.staff + joining);
    t.staff += joining;
  } else if (t.staff > target) {
    // Normal leaving first; a team made smaller on purpose loses people faster, with severance.
    const cut = Math.min(t.staff - target, people(Math.max(0.5, t.staff * TEAM.cutWeek), 'cut'));
    if (cut) {
      t.staff -= cut;
      const usd = (cut * TEAM.costUsd * wageFactor(world, world.airportById.get(airline.hubId)?.country ?? 'AT') * priceLevelAt(state.time) * TEAM.severanceMonths) / 12;
      bookPnl(state, airline.id, 'overhead', -book(state, airline.id, 'management', money(-Math.round(usd), 'USD')).amount);
      t.mood = Math.max(0, t.mood - (TEAM.moodCut * cut) / Math.max(4, t.staff));
    }
  }
  t.experience = clamp(t.experience + TEAM.learn * TEAM.learnBy[t.training] * (0.7 + 0.1 * (head?.skill ?? 1)) * (1 - t.experience) - TEAM.forget * t.experience, 0, 1);
  const c = teamCover(t);
  const wanted = TEAM.mood + (Math.min(1.25, c) - 1) * TEAM.moodWork + TEAM.moodTraining[t.training] + (head ? (head.skill - 3) * TEAM.moodSkill + (head.unhappy ? TEAM.moodUnhappy : 0) : TEAM.moodNoHead);
  t.mood = clamp(t.mood + (wanted - t.mood) * TEAM.moodSpeed, 0, 1);
  // The post of deputy: only in a real team, and not while the last one runs the department.
  if (t.deputy || t.need < TEAM.deputyFrom || !head || head.acting) delete t.deputySince;
  else if (state.time - (t.deputySince ??= state.time) >= TEAM.deputyWeeks * WEEK) {
    t.deputy = newDeputy(state, world, airline, dept);
    delete t.deputySince;
  }
}

function deputyMonth(state: GameState, airline: Airline, dept: Department, t: Team): void {
  const head = airline.mgmt!.heads[dept];
  // An ambitious acting head wants a decision after half a year.
  if (head?.acting && head.slightedAt === undefined && traitsOf(head).attitude === 'ambitious' && state.time - (head.actingSince ?? state.time) >= TEAM.actingDays * DAY) head.slightedAt = state.time;
  const d = t.deputy;
  if (!d) return;
  const date = toDate(state.time);
  const hired = toDate(d.hiredAt ?? state.time);
  const months = (date.getUTCFullYear() - hired.getUTCFullYear()) * 12 + date.getUTCMonth() - hired.getUTCMonth();
  const ambitious = traitsOf(d).attitude === 'ambitious';
  if (months > 0 && months % 12 === 0) {
    d.experience++;
    const trained = d.trainedAt !== undefined && state.time - d.trainedAt <= CAREER.trainingDays * DAY;
    if (d.skill < 5 && unit(`${d.id}|grow|${d.experience}`) < CAREER.grow[d.skill - 1]! * (ambitious ? CAREER.growAmbitious : 1) * (trained ? CAREER.growTrained : 1)) d.skill++;
  }
  if (head && d.skill >= head.skill && unit(`${state.seed}|deputy|${d.id}|${date.toISOString().slice(0, 7)}`) < (ambitious ? TEAM.deputyQuitAmbitious : TEAM.deputyQuit)) deputyLeaves(state, airline, dept, t);
}

function deputyLeaves(state: GameState, airline: Airline, dept: Department, t: Team): void {
  postMessage(state, { airlineId: airline.id, kind: 'headCareer', level: 'info', params: { what: 'deputyLeft', name: t.deputy!.name, dept } });
  delete t.deputy;
}

// ─── Deputies step up ────────────────────────────────────────────────────────────

/** A department has lost its head: the deputy runs it for now. Returns whether there was one. */
export function stepUp(state: GameState, airline: Airline, dept: Department): boolean {
  const mg = airline.mgmt!;
  const t = mg.teams?.[dept];
  const d = t?.deputy;
  if (!t || !d || mg.heads[dept]) return false;
  delete t.deputy;
  mg.heads[dept] = { ...d, dept, acting: true, actingSince: state.time, salaryUsd: Math.round((SALARY_USD[d.skill - 1]! * TEAM.actingPay) / 1000) * 1000 };
  delete mg.left?.[dept];
  noteCareer(mg.heads[dept]!, state.time, 'acting');
  postMessage(state, { airlineId: airline.id, kind: 'headCareer', level: 'info', params: { what: 'acting', name: d.name, dept, stars: d.skill } });
  refresh(airline);
  return true;
}

/** An acting head becomes the deputy again. */
export function stepBack(airline: Airline, dept: Department, m: Manager): void {
  const t = airline.mgmt!.teams?.[dept];
  if (!t) return;
  const back: Manager = { ...m };
  for (const k of ['acting', 'actingSince', 'team', 'reach', 'slightedAt', 'unhappy', 'notice'] as const) delete back[k];
  t.deputy = back;
}

/** Someone from outside gets the job: an acting head goes back to being the deputy; a passed-over one may leave. */
export function newHeadFromOutside(state: GameState, airline: Airline, dept: Department, old: Manager | undefined, skill: number): void {
  const t = airline.mgmt!.teams?.[dept];
  if (!t) return;
  if (old?.acting) stepBack(airline, dept, old);
  const d = t.deputy;
  if (d && traitsOf(d).attitude === 'ambitious' && d.skill >= skill && unit(`${d.id}|passed|${state.time}`) < TEAM.passedOverLeaves) deputyLeaves(state, airline, dept, t);
}

export type TeamError = 'teamInvalid' | 'notActing';

export function setTeam(state: GameState, world: EngineWorld, airline: Airline, dept: Department, size?: TeamSize, training?: TeamTraining): TeamError | null {
  ensureTeams(state, world, airline);
  const t = airline.mgmt!.teams?.[dept];
  if (!t || (size !== undefined && !TEAM_SIZES.includes(size)) || (training !== undefined && !TEAM_TRAININGS.includes(training))) return 'teamInvalid';
  if (size) t.size = size;
  if (training) t.training = training;
  return null;
}

/** The acting head gets the job for good. */
export function confirmHead(state: GameState, airline: Airline, dept: Department): TeamError | null {
  const m = airline.mgmt?.heads[dept];
  if (!m?.acting) return 'notActing';
  delete m.acting;
  delete m.actingSince;
  delete m.slightedAt;
  m.salaryUsd = Math.round((SALARY_USD[m.skill - 1]! * TEAM.confirmPay) / 1000) * 1000;
  noteCareer(m, state.time, 'confirmed');
  postMessage(state, { airlineId: airline.id, kind: 'headCareer', level: 'info', params: { what: 'confirmed', name: m.name, dept, stars: m.skill } });
  return null;
}

export function trainDeputy(state: GameState, airline: Airline, dept: Department): CareerError | null {
  const d = airline.mgmt?.teams?.[dept]?.deputy;
  if (!d) return 'noManager';
  if (d.trainedAt !== undefined && state.time - d.trainedAt < CAREER.trainingDays * DAY) return 'courseTooSoon';
  bookPnl(state, airline.id, 'overhead', -book(state, airline.id, 'management', money(-trainingUsd(state), 'USD')).amount);
  d.trainedAt = state.time;
  return null;
}
