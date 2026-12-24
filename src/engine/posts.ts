// Shared posts (2026-12-24): at a small airline one head runs several neighbouring departments. The head stays in their own
// department (`heads`); `Management.shared` says which other posts they fill. When the airline outgrows it, half a year
// is left to hire people.
import { canShare, extraPosts, POST_GROUPS, POSTS } from '../data/safety';
import { DEPARTMENTS, type Department } from '../data/managers';
import { postMessage } from './core';
import type { Airline, GameState, Management, Manager } from './state';
import { MINUTES_PER_DAY } from './time';

const DAY = MINUTES_PER_DAY;

/** Aircraft in service; those still on order don't need managing yet. */
export const fleetSize = (state: GameState, airline: Airline): number => Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'active').length;
/** Other posts this head fills. */
export const postsOf = (mg: Management | undefined, dept: Department): Department[] => DEPARTMENTS.filter((d) => mg?.shared?.[d] === dept);

/** Who runs a department at this airline: its own head, one with several posts, or the head of HR planning the crews as
 * long as nobody leads flight operations. A person in a second post brings no specialty there. */
export function headAt(airline: Airline | undefined, dept: Department): Manager | undefined {
  const mg = airline?.mgmt;
  if (!mg) return undefined;
  if (mg.heads[dept]) return mg.heads[dept];
  const holder = mg.shared?.[dept];
  const m = holder ? mg.heads[holder] : dept === 'flightops' ? mg.heads.hr : undefined;
  if (!m) return undefined;
  const { team: _team, ...rest } = m;
  return { ...rest, dept, specialty: null, alsoOf: m.dept };
}

/** Keeps the list true: a post with its own head, or whose holder left, isn't shared any more. */
export function tidyPosts(mg: Management): void {
  for (const [post, holder] of Object.entries(mg.shared ?? {}) as [Department, Department][]) if (mg.heads[post] || !mg.heads[holder]) delete mg.shared![post];
  for (const m of Object.values(mg.heads)) {
    if (!m) continue;
    const n = postsOf(mg, m.dept).length;
    if (n) m.posts = n;
    else delete m.posts;
  }
}

export type PostError = 'noManager' | 'postNotShareable' | 'postTaken' | 'postsFull';
export function sharePost(state: GameState, airline: Airline, post: Department, holder: Department | null): PostError | null {
  const mg = airline.mgmt!;
  if (holder === null) {
    if (!mg.shared?.[post]) return 'postTaken';
    delete mg.shared[post];
    tidyPosts(mg);
    return null;
  }
  const m = mg.heads[holder];
  if (!m) return 'noManager';
  if (!canShare(holder, post)) return 'postNotShareable';
  if (mg.heads[post]) return 'postTaken';
  if (postsOf(mg, holder).filter((d) => d !== post).length >= extraPosts(fleetSize(state, airline))) return 'postsFull';
  (mg.shared ??= {})[post] = holder;
  delete mg.left?.[post];
  tidyPosts(mg);
  return null;
}

/** Gives the open posts to the heads there are: the least busy one in the same area first, then the better one. */
export function shareAllPosts(state: GameState, airline: Airline): number {
  const mg = airline.mgmt!;
  let n = 0;
  for (const post of DEPARTMENTS) {
    if (mg.heads[post] || mg.shared?.[post]) continue;
    const group = POST_GROUPS.find((g) => g.includes(post)) ?? [];
    const best = group.filter((d) => mg.heads[d] && !mg.heads[d]!.notice).sort((a, b) => postsOf(mg, a).length - postsOf(mg, b).length || mg.heads[b]!.skill - mg.heads[a]!.skill)[0];
    if (best && !sharePost(state, airline, post, best)) n++;
  }
  return n;
}

export function postsDailyStep(state: GameState, airline: Airline): void {
  const mg = airline.mgmt!;
  tidyPosts(mg);
  const max = extraPosts(fleetSize(state, airline));
  const over = DEPARTMENTS.flatMap((d) => postsOf(mg, d).slice(max));
  if (!over.length) {
    delete mg.postsUntil;
    return;
  }
  if (mg.postsUntil === undefined) {
    mg.postsUntil = state.time + POSTS.graceDays * DAY;
    postMessage(state, { airlineId: airline.id, kind: 'postsOutgrown', level: 'caution', params: { count: over.length, aircraft: fleetSize(state, airline), until: mg.postsUntil } });
  } else if (state.time >= mg.postsUntil) {
    for (const d of over) delete mg.shared![d];
    delete mg.postsUntil;
    tidyPosts(mg);
    postMessage(state, { airlineId: airline.id, kind: 'postsEnded', level: 'caution', params: { count: over.length } });
  }
}
