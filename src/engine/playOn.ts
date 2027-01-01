// "Play on until something needs me" for turn-based games (2026-12-19): the game runs day by day and stops on the
// first day something the player chose to be told about happens (a warning, a proposal waiting for an OK, the
// board's review, a union, an aircraft arriving, a tender about to close, the monthly meeting), or after a set
// number of weeks. Pure: compares the game with a mark taken before playing.
import { groupIds } from './group';
import type { GameState } from './state';
import { MINUTES_PER_DAY } from './time';

export const STOP_KINDS = ['warning', 'proposal', 'board', 'union', 'fleet', 'deadline', 'meeting', 'report'] as const;
export type StopKind = (typeof STOP_KINDS)[number];
/** What stops the game unless the player changes it (tenders and the meeting would stop it almost every week). */
export const DEFAULT_STOPS: StopKind[] = ['warning', 'proposal', 'board', 'union', 'fleet', 'report'];
export const PLAY_WEEKS = [4, 8, 13, 26] as const;
export const DEFAULT_PLAY_WEEKS = 13;

/** Message kinds (besides every warning) that belong to each stop. */
const KINDS: Partial<Record<StopKind, string[]>> = {
  proposal: ['allianceInvited', 'headAsks'],
  board: ['boardReview', 'boardWarning', 'boardTargets', 'jobCall', 'jobOffer'],
  union: ['talksOpened', 'mediationProposal', 'unionAnswer'],
  fleet: ['delivered', 'deliveryHeld', 'replacementFailed', 'planRoutesFailed', 'planPartMissing', 'noProfitableRoute', 'acmiGrounded', 'ordersDelayed', 'ordersCancelledByMaker', 'dealOffers', 'dealAnswers', 'dealFinal', 'auctionToday', 'auctionWon', 'auctionDefault', 'inspectionReady', 'auctionUnsold', 'growthOffer', 'growthFinal', 'growthMissed', 'growthDropped'],
  meeting: ['managementMeeting'],
  report: ['quarterReport', 'outlookLowered', 'budgetProposed', 'yearReview', 'directionReport', 'planEnded'],
};
/** Warnings that are part of daily operations: ops control covers technical failures, and a strike's cancellations
 * follow its announcement (which stops the game itself); the meeting is its own stop. */
const ROUTINE = new Set(['failure', 'safetyEvent', 'strikeCancellations', 'managementMeeting']);
/** A tender that closes within this many days without a bid. */
const DEADLINE_DAYS = 3;
/** A lease that ends within this many days. */
const LEASE_DAYS = 60;

export interface PlayMark {
  airlineIds: string[];
  lastMessageId: number;
  proposals: string[];
  tenders: string[];
  leases: string[];
}

export interface StopReason {
  kind: StopKind;
  count: number;
  /** The messages that caused it (ids). */
  messages?: number[];
}

function waiting(state: GameState, ids: string[]): string[] {
  return ids.flatMap((id) => (state.airlines[id]?.mgmt?.proposals ?? []).filter((p) => !p.advice && !p.held && p.expiresAt > state.time).map((p) => p.id));
}

function closing(state: GameState, ids: Set<string>): string[] {
  return Object.values(state.charter?.tenders ?? {})
    .filter((t) => ids.has(t.airlineId) && !t.bid && t.closesAt >= state.time && t.closesAt - state.time <= DEADLINE_DAYS * MINUTES_PER_DAY)
    .map((t) => t.id);
}

function ending(state: GameState, ids: Set<string>): string[] {
  return Object.values(state.aircraft)
    .filter((a) => ids.has(a.airlineId) && a.lease && a.lease.endAt > state.time && a.lease.endAt - state.time <= LEASE_DAYS * MINUTES_PER_DAY)
    .map((a) => a.id);
}

/** Taken before playing on: what is already known does not stop the game again. */
export function markPlay(state: GameState, airlineId: string): PlayMark {
  const airline = state.airlines[airlineId];
  const root = airline?.parentId ?? airlineId;
  const airlineIds = groupIds(state, root);
  const set = new Set(airlineIds);
  return {
    airlineIds,
    lastMessageId: state.messages.at(-1)?.id ?? 0,
    proposals: waiting(state, airlineIds),
    tenders: closing(state, set),
    leases: ending(state, set),
  };
}

/** What happened since the mark that the player wants to stop for (empty = keep playing). */
export function playStops(state: GameState, mark: PlayMark, kinds: readonly StopKind[]): StopReason[] {
  const on = new Set(kinds);
  const ids = new Set(mark.airlineIds);
  const counts = new Map<StopKind, number>();
  const ids0 = new Map<StopKind, number[]>();
  const add = (kind: StopKind, n = 1, messageId?: number) => {
    if (!on.has(kind) || n <= 0) return;
    counts.set(kind, (counts.get(kind) ?? 0) + n);
    if (messageId !== undefined) ids0.set(kind, [...(ids0.get(kind) ?? []), messageId]);
  };
  // "No route pays for this aircraft" comes back every month while it stands idle: it stops the game for an aircraft
  // the first time only, and at most once in four weeks for the airline (2026-12-20: the Swissair rescue stopped 97
  // times in two years, then still 52 times for its many idle aircraft). The Ops action list shows idle aircraft.
  const old = state.messages.filter((m) => m.id <= mark.lastMessageId && m.kind === 'noProfitableRoute');
  const toldBefore = new Set(old.map((m) => `${m.airlineId}|${m.params?.registration}`));
  const lastTold = new Map<string, number>();
  for (const m of old) if (m.airlineId) lastTold.set(m.airlineId, Math.max(lastTold.get(m.airlineId) ?? -Infinity, m.at));
  for (const m of state.messages) {
    if (m.id <= mark.lastMessageId || !m.airlineId || !ids.has(m.airlineId)) continue;
    if (m.kind === 'noProfitableRoute' && (toldBefore.has(`${m.airlineId}|${m.params?.registration}`) || m.at - (lastTold.get(m.airlineId) ?? -Infinity) < 28 * MINUTES_PER_DAY)) continue;
    if (m.level === 'warning' && !ROUTINE.has(m.kind)) {
      add('warning', 1, m.id);
      continue;
    }
    for (const [kind, list] of Object.entries(KINDS) as [StopKind, string[]][]) if (list.includes(m.kind)) add(kind, 1, m.id);
  }
  const known = (list: string[]) => new Set(list);
  const oldProposals = known(mark.proposals);
  add('proposal', waiting(state, mark.airlineIds).filter((id) => !oldProposals.has(id)).length);
  const oldTenders = known(mark.tenders);
  add('deadline', closing(state, ids).filter((id) => !oldTenders.has(id)).length);
  const oldLeases = known(mark.leases);
  add('fleet', ending(state, ids).filter((id) => !oldLeases.has(id)).length);
  if (state.dismissed) add('warning');
  return STOP_KINDS.filter((k) => counts.has(k)).map((kind) => ({ kind, count: counts.get(kind)!, ...(ids0.has(kind) ? { messages: ids0.get(kind)! } : {}) }));
}
