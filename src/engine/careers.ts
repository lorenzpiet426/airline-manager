// Personality and careers of the heads of department (2026-12-24). Who someone is follows from their id (so people in
// older games have a personality too); what happens to them (raises, offers, promotions, notice) is kept on the manager.
import { TEAM } from '../data/teams';
import { tidyPosts } from './posts';
import { stepUp } from './teams';
import { ATTITUDE_ODDS, CAREER, CHIEF_AREA, FORECAST_BIAS, STYLE_ODDS, TEMPER, TEMPER_STRENGTH, THOROUGH_NOISE, type Chief, type Traits } from '../data/careers';
import type { Direction } from '../data/directions';
import { DEPARTMENTS, MANAGER_QUIT, POACHED, SALARY_USD, type Department } from '../data/managers';
import { book, postMessage } from './core';
import { bookPnl } from './fleet';
import { distanceKm } from './geo';
import { DIRECTION } from '../data/directions';
import { priceLevelAt } from './era';
import { unit } from './hash';
import { money } from './money';
import type { Airline, CareerEvent, GameState, HeadRequest, Management, Manager } from './state';
import { MINUTES_PER_DAY, toDate, type SimTime } from './time';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

// ─── Personality ─────────────────────────────────────────────────────────────────

function pick<T>(odds: readonly (readonly [T, number])[], u: number): T | null {
  let acc = 0;
  for (const [x, p] of odds) if (u < (acc += p)) return x;
  return null;
}
export const traitsOf = (m: Pick<Manager, 'id' | 'traits'>): Traits => m.traits ?? { style: pick(STYLE_ODDS, unit(`${m.id}|style`)), attitude: pick(ATTITUDE_ODDS, unit(`${m.id}|attitude`)) };
/** The interview shows how someone decides; what they are like to work with shows after half a year (or is known from before). */
export const attitudeKnown = (m: Manager, time: SimTime): boolean => !!m.known || (m.hiredAt !== undefined && time - m.hiredAt >= CAREER.knownDays * DAY);

/** How far a head leans this way by temperament (no direction given). */
export function temper(m: Manager | undefined, dept: Department, to: Direction): number {
  const style = m && traitsOf(m).style;
  return (style === 'bold' || style === 'careful') && TEMPER[style][dept] === to ? TEMPER_STRENGTH : 0;
}
/** A forecast as this head puts it: bold ones promise more, careful ones less. */
export function coloured(m: Manager | undefined, usd: number): number {
  const style = m && traitsOf(m).style;
  return style ? Math.round(usd + Math.abs(usd) * FORECAST_BIAS[style]) : usd;
}
export const slighted = (m: Manager, time: SimTime): boolean => m.slightedAt !== undefined && time - m.slightedAt < CAREER.slightDays * DAY;
/** What personality and career do to the errors in someone's judgement (`unhappy` and `led` are refreshed daily). */
export const careerNoise = (m: Manager): number => (traitsOf(m).style === 'thorough' ? THOROUGH_NOISE : 1) * (m.led ?? 1) * (m.unhappy ? CAREER.slightNoise : 1) * (m.notice ? CAREER.noticeNoise : 1) * (m.team ?? 1) * (m.acting ? TEAM.actingNoise : 1);

// ─── Small helpers ───────────────────────────────────────────────────────────────

function note(m: Manager, at: SimTime, what: CareerEvent['what'], params?: CareerEvent['params']): void {
  m.career = [...(m.career ?? []), { at, what, ...(params ? { params } : {}) }].slice(-12);
}
export const noteCareer = note;
const tell = (state: GameState, airline: Airline, m: Manager, what: string, level: 'info' | 'caution' | 'warning', params: Record<string, string | number> = {}, kind: 'headCareer' | 'headAsks' = 'headCareer') =>
  postMessage(state, { airlineId: airline.id, kind, level, params: { what, name: m.name, dept: m.dept, ...params } });
/** What the job market pays for someone like this (2025 USD, like `salaryUsd`). */
export const marketPay = (m: Manager): number => SALARY_USD[clamp(m.skill, 1, 5) - 1]! * (m.chief ? CAREER.chiefPay : 1);
const round = (usd: number) => Math.round(usd / 1000) * 1000;

function refresh(state: GameState, mg: Management): void {
  for (const m of Object.values(mg.heads)) {
    if (!m) continue;
    const chief = Object.values(mg.heads).find((x) => x && x !== m && x.chief === CHIEF_AREA[m.dept] && !x.notice);
    const led = chief ? CAREER.led[clamp(chief.skill, 1, 5) - 1]! : 1;
    if (led < 1) m.led = led;
    else delete m.led;
    if (slighted(m, state.time)) m.unhappy = true;
    else delete m.unhappy;
  }
}

/** A head is gone: remembered as a former colleague. */
export function remember(state: GameState, mg: Management, m: Manager, why: 'offer' | 'resigned' | 'retired' | 'letGo', to?: string): void {
  const { id, dept, name, skill, experience, specialty, traits } = m;
  mg.requests = (mg.requests ?? []).filter((r) => r.managerId !== id);
  mg.alumni = [...(mg.alumni ?? []).filter((a) => a.id !== id), { id, dept, name, skill, experience, specialty, ...(traits ? { traits } : {}), ...(m.hiredAt !== undefined ? { hiredAt: m.hiredAt } : {}), leftAt: state.time, why, ...(to ? { to } : {}) }].slice(-CAREER.alumniMax);
}

/** Another airline that would hire them: one of the bigger ones with a hub within reach. */
function rival(world: EngineWorld, airline: Airline, seed: string): string | undefined {
  const home = world.airportById.get(airline.hubId);
  const size = (a: { fleet: { inService: number }[] }) => a.fleet.reduce((n, f) => n + (f.inService ?? 0), 0);
  const list = [...(world.realAirlines?.byId.values() ?? [])]
    .filter((a) => a.id !== airline.realId && !a.modelled && a.name && (home?.country === 'RU' || (a.country !== 'RU' && a.country !== 'BY')) && a.hubs.some((h) => { const x = world.airportById.get(h); return !!x && !!home && distanceKm(home, x) < 3000; }))
    .map((a) => ({ a, n: size(a as never) }))
    .filter((x) => x.n >= 20)
    .sort((x, y) => y.n - x.n || x.a.id.localeCompare(y.a.id))
    .slice(0, 25);
  return list.length ? list[Math.floor(unit(seed) * list.length)]!.a.name : undefined;
}

// ─── Requests: raises and outside offers ─────────────────────────────────────────

function giveNotice(state: GameState, airline: Airline, m: Manager, why: 'offer' | 'resigned' | 'retired', to?: string): void {
  const at = state.time + (why === 'retired' ? CAREER.retireNoticeDays : CAREER.noticeDays) * DAY;
  m.notice = { at, why, ...(to ? { to } : {}) };
  delete m.chief;
  note(m, state.time, why === 'retired' ? 'retiring' : 'notice', to ? { to } : undefined);
  tell(state, airline, m, why === 'retired' ? 'retiring' : to ? 'noticeTo' : 'notice', 'warning', { at, ...(to ? { to } : {}) });
  refresh(state, airline.mgmt!);
}

export type CareerError = 'noManager' | 'requestUnknown' | 'onNotice' | 'courseTooSoon' | 'chiefNotReady' | 'chiefTaken' | 'chiefIndependent' | 'departmentTaken' | 'onlyActing';

export type HeadAnswer = 'agree' | 'half' | 'refuse';
/** The CEO's answer to a head who asks for a raise or has another airline's offer. */
export function answerHead(state: GameState, airline: Airline, id: string, how: HeadAnswer): CareerError | null {
  const mg = airline.mgmt;
  const r = mg?.requests?.find((x) => x.id === id);
  if (!mg || !r || !['agree', 'half', 'refuse'].includes(how)) return 'requestUnknown';
  const m = mg.heads[r.dept];
  mg.requests = mg.requests!.filter((x) => x.id !== id);
  if (!m || m.id !== r.managerId) return 'requestUnknown';
  const old = m.salaryUsd;
  const pay = how === 'agree' ? r.payUsd : how === 'half' ? round((old + r.payUsd) / 2) : old;
  const pct = Math.round((pay / old - 1) * 100);
  const u = unit(`${m.id}|answer|${r.id}`);
  const { attitude } = traitsOf(m);
  if (r.kind === 'raise') {
    m.salaryUsd = pay;
    if (how === 'refuse' || (how === 'half' && attitude !== 'loyal' && u < 0.4)) m.slightedAt = state.time;
    else delete m.slightedAt;
    note(m, state.time, how === 'refuse' ? 'raiseNo' : 'raise', { pct });
  } else {
    const chance = CAREER.stay[how] + (attitude === 'loyal' ? CAREER.stayLoyal : attitude === 'ambitious' ? CAREER.stayAmbitious : 0) + (m.grudge ? CAREER.stayGrudge : 0);
    if (u < chance) {
      m.salaryUsd = pay;
      m.settledUntil = state.time + CAREER.settledDays * DAY;
      delete m.slightedAt;
      note(m, state.time, 'stayed', { pct });
      tell(state, airline, m, 'stayed', 'info');
    } else giveNotice(state, airline, m, 'offer', r.from);
  }
  refresh(state, mg);
  return null;
}

/** Whether a head's year (the goals last judged) was good, bad or neither. */
function lastYear(mg: Management, m: Manager): 'good' | 'bad' | null {
  const b = [...(mg.budgets ?? [])].reverse().find((x) => x.settledAt !== undefined);
  const s = b?.goals.find((g) => g.managerId === m.id)?.score;
  return s === undefined ? null : s >= 1 ? 'good' : s < 0.3 ? 'bad' : null;
}

/** Once a year in office: experience, perhaps a star, retirement, and the salary review. */
function anniversary(state: GameState, airline: Airline, m: Manager): void {
  const mg = airline.mgmt!;
  m.experience++;
  if (m.experience >= CAREER.retireExperience) return giveNotice(state, airline, m, 'retired');
  const { attitude } = traitsOf(m);
  if (m.skillWas !== undefined && m.skillWas > m.skill) {
    m.skill = m.skillWas;
    note(m, state.time, 'star', { stars: m.skill });
    tell(state, airline, m, 'settledIn', 'info', { stars: m.skill });
  } else if (m.skill < 5) {
    const year = lastYear(mg, m);
    const trained = m.trainedAt !== undefined && state.time - m.trainedAt <= CAREER.trainingDays * DAY;
    const p = CAREER.grow[m.skill - 1]! * (attitude === 'ambitious' ? CAREER.growAmbitious : 1) * (year === 'good' ? CAREER.growGoodYear : year === 'bad' ? CAREER.growBadYear : 1) * (trained ? CAREER.growTrained : 1) * (m.experience > CAREER.oldExperience ? CAREER.growOld : 1);
    if (unit(`${m.id}|grow|${m.experience}`) < p) {
      m.skill++;
      note(m, state.time, 'star', { stars: m.skill });
      tell(state, airline, m, 'star', 'info', { stars: m.skill });
    }
  }
  delete m.skillWas;
  if (m.acting) return;
  const worth = marketPay(m) * CAREER.worth[attitude === 'ambitious' ? 'ambitious' : attitude === 'loyal' ? 'loyal' : 'usual'];
  if (m.salaryUsd < worth * CAREER.askBelow && !mg.requests?.some((r) => r.managerId === m.id)) {
    ask(state, airline, m, { kind: 'raise', payUsd: round(Math.min(worth, m.salaryUsd * (1 + CAREER.maxRaise))) });
  }
}

function ask(state: GameState, airline: Airline, m: Manager, r: Pick<HeadRequest, 'kind' | 'payUsd' | 'from'>): void {
  const mg = airline.mgmt!;
  const request: HeadRequest = { ...r, id: `H${state.nextId++}`, dept: m.dept, managerId: m.id, at: state.time, until: state.time + CAREER.answerDays * DAY };
  mg.requests = [...(mg.requests ?? []).filter((x) => x.managerId !== m.id), request];
  tell(state, airline, m, r.kind === 'raise' ? 'asksRaise' : r.from ? 'offerFrom' : 'offer', r.kind === 'raise' ? 'info' : 'caution', { pct: Math.round((r.payUsd / m.salaryUsd - 1) * 100), at: request.until, ...(r.from ? { from: r.from } : {}) }, 'headAsks');
}

/** The chance (a month) that another airline comes for them or they look for something new. */
export function quitChance(m: Manager, time: SimTime): number {
  if (m.notice || (m.settledUntil ?? 0) > time) return 0;
  const { attitude } = traitsOf(m);
  return (
    (MANAGER_QUIT + (m.skill >= 4 ? POACHED : 0)) * (m.restless ?? 1) * (m.grudge ? DIRECTION.grudgeRestless : 1) *
    (attitude === 'ambitious' || attitude === 'loyal' ? CAREER.quit[attitude] : 1) * (m.chief ? CAREER.quitChief : 1) *
    (slighted(m, time) ? (attitude === 'loyal' ? CAREER.slightQuitLoyal : CAREER.slightQuit) : 1)
  );
}

/** Daily: notice periods end, unanswered requests count as a no; monthly offers and yearly reviews. */
export function careersDailyStep(state: GameState, world: EngineWorld, airline: Airline): void {
  const mg = airline.mgmt!;
  for (const r of [...(mg.requests ?? [])]) if (r.until <= state.time) answerHead(state, airline, r.id, 'refuse');
  for (const [dept, m] of Object.entries(mg.heads) as [Department, Manager | undefined][]) {
    if (!m?.notice || m.notice.at > state.time) continue;
    delete mg.heads[dept];
    (mg.left ??= {})[dept] = m.name;
    mg.proposals = mg.proposals.filter((p) => p.dept !== dept);
    remember(state, mg, m, m.notice.why, m.notice.to);
    if (m.notice.why === 'retired') tell(state, airline, m, 'retired', 'warning');
    else postMessage(state, { airlineId: airline.id, kind: 'managerLeft', level: 'warning', params: { name: m.name, dept, skill: m.skill } });
    stepUp(state, airline, dept);
    tidyPosts(mg);
  }
  const date = toDate(state.time);
  if (date.getUTCDate() === 1) {
    for (const m of Object.values(mg.heads)) {
      if (!m || m.notice) continue;
      const hired = toDate(m.hiredAt ?? state.time);
      const months = (date.getUTCFullYear() - hired.getUTCFullYear()) * 12 + date.getUTCMonth() - hired.getUTCMonth();
      if (months > 0 && months % 12 === 0) anniversary(state, airline, m);
      const seed = `${state.seed}|quit|${m.id}|${date.toISOString().slice(0, 7)}`;
      if (m.notice || mg.requests?.some((r) => r.managerId === m.id) || unit(seed) >= quitChance(m, state.time)) continue;
      const to = rival(world, airline, `${seed}|to`);
      if ((m.grudge || slighted(m, state.time)) && unit(`${seed}|outright`) < CAREER.resignOutright) giveNotice(state, airline, m, 'resigned', to);
      else ask(state, airline, m, { kind: 'offer', payUsd: round(m.salaryUsd * (CAREER.offer[0] + unit(`${seed}|pay`) * (CAREER.offer[1] - CAREER.offer[0]))), ...(to ? { from: to } : {}) });
    }
  }
  refresh(state, mg);
}

/** A former head who looks for a job again (called every Monday with the job market). */
export function returning(state: GameState, airline: Airline): Manager[] {
  const mg = airline.mgmt!;
  const back = (mg.alumni ?? []).filter((a) => a.why !== 'retired' && state.time - a.leftAt >= CAREER.alumniDays * DAY && !mg.candidates.some((c) => c.id === a.id) && !Object.values(mg.heads).some((h) => h?.id === a.id) && unit(`${state.seed}|back|${a.id}|${Math.floor(state.time / (7 * DAY))}`) < CAREER.alumniChance);
  return back.flatMap((a) => {
    const years = Math.round((state.time - a.leftAt) / (365 * DAY));
    if (a.experience + years >= CAREER.retireExperience) return [];
    const skill = Math.min(5, a.skill + (unit(`${a.id}|back|${a.leftAt}`) < 0.12 * years ? 1 : 0));
    return [{ id: a.id, dept: a.dept, name: a.name, skill, experience: a.experience + years, specialty: a.specialty, ...(a.traits ? { traits: a.traits } : {}), salaryUsd: round(SALARY_USD[skill - 1]!), known: true, returning: true, until: state.time + 56 * DAY }];
  });
}

// ─── What the CEO can do for them ────────────────────────────────────────────────

export const trainingUsd = (state: GameState): number => Math.round(CAREER.trainingUsd * priceLevelAt(state.time));
export function trainHead(state: GameState, airline: Airline, dept: Department): CareerError | null {
  const m = airline.mgmt?.heads[dept];
  if (!m) return 'noManager';
  if (m.notice) return 'onNotice';
  if (m.trainedAt !== undefined && state.time - m.trainedAt < CAREER.trainingDays * DAY) return 'courseTooSoon';
  bookPnl(state, airline.id, 'overhead', -book(state, airline.id, 'management', money(-trainingUsd(state), 'USD')).amount);
  m.trainedAt = state.time;
  delete m.slightedAt;
  note(m, state.time, 'trained');
  refresh(state, airline.mgmt!);
  return null;
}

/** Why a head can't join the executive board now (null: they can). */
export function chiefProblem(state: GameState, airline: Airline, m: Manager): CareerError | null {
  if (m.notice) return 'onNotice';
  if (m.acting) return 'chiefNotReady';
  if (!CHIEF_AREA[m.dept]) return 'chiefIndependent';
  if (Object.values(airline.mgmt!.heads).some((x) => x?.chief === CHIEF_AREA[m.dept])) return 'chiefTaken';
  return m.skill < CAREER.chiefSkill || state.time - (m.hiredAt ?? state.time) < CAREER.chiefTenureDays * DAY ? 'chiefNotReady' : null;
}
/** Colleagues who would feel passed over: ambitious ones in the area who are at least as good. */
export const passedOver = (airline: Airline, m: Manager): Manager[] =>
  Object.values(airline.mgmt!.heads).filter((x): x is Manager => !!x && x.id !== m.id && CHIEF_AREA[x.dept] === CHIEF_AREA[m.dept] && x.skill >= m.skill && traitsOf(x).attitude === 'ambitious' && !x.notice);
export function promoteHead(state: GameState, airline: Airline, dept: Department): CareerError | null {
  const m = airline.mgmt?.heads[dept];
  if (!m) return 'noManager';
  const problem = chiefProblem(state, airline, m);
  if (problem) return problem;
  for (const x of passedOver(airline, m)) {
    x.slightedAt = state.time;
    note(x, state.time, 'passedOver', { name: m.name });
  }
  const chief: Chief = CHIEF_AREA[dept]!;
  m.chief = chief;
  m.salaryUsd = round(m.salaryUsd * CAREER.chiefPay);
  delete m.slightedAt;
  airline.mgmt!.requests = (airline.mgmt!.requests ?? []).filter((r) => r.managerId !== m.id || r.kind !== 'raise');
  note(m, state.time, 'promoted', { chief });
  tell(state, airline, m, 'promoted', 'info', { chief });
  refresh(state, airline.mgmt!);
  return null;
}

/** Moves a head to a department without one: a star less for the first year, until they know the new field. */
export function moveHead(state: GameState, airline: Airline, dept: Department, to: Department): CareerError | null {
  const mg = airline.mgmt;
  const m = mg?.heads[dept];
  if (!mg || !m || !DEPARTMENTS.includes(to)) return 'noManager';
  if (m.notice) return 'onNotice';
  if (m.acting) return 'onlyActing';
  if (dept === to || mg.heads[to]) return 'departmentTaken';
  delete mg.heads[dept];
  delete mg.objections?.[dept];
  mg.requests = (mg.requests ?? []).filter((r) => r.managerId !== m.id);
  mg.proposals = mg.proposals.filter((p) => p.dept !== dept);
  if (m.chief && CHIEF_AREA[to] !== m.chief) delete m.chief;
  const was = m.skillWas ?? m.skill;
  if (m.skill > 1 && m.skillWas === undefined) m.skill--;
  if (was > m.skill) m.skillWas = was;
  m.specialty = null;
  m.dept = to;
  m.hiredAt = m.hiredAt ?? state.time;
  delete m.grudge;
  delete mg.left?.[to];
  mg.heads[to] = m;
  note(m, state.time, 'moved', { from: dept, to });
  tell(state, airline, m, 'moved', 'info', { from: dept });
  stepUp(state, airline, dept);
  tidyPosts(mg);
  refresh(state, mg);
  return null;
}
