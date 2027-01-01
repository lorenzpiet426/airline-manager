// Filters of the aircraft list (2026-12-23); the same rules as the to-do list on Ops, which links here.
import { acmiContractOf } from '../../engine/charter';
import { grounded, pairsOfAircraft } from '../../engine/schedule';
import type { Aircraft, GameState } from '../../engine/state';
import { MINUTES_PER_DAY } from '../../engine/time';

export const FLEET_FILTERS = ['all', 'idle', 'out', 'coming', 'lease', 'pinned'] as const;
export type FleetFilter = (typeof FLEET_FILTERS)[number];

export const isIdle = (game: GameState, a: Aircraft): boolean => a.status === 'active' && !a.spare && !pairsOfAircraft(game, a.id).length && !acmiContractOf(game, a.id);

export function passesFleet(game: GameState, a: Aircraft, filter: FleetFilter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'idle':
      return isIdle(game, a);
    case 'out':
      return a.status === 'active' && (grounded(a, game.time) || !!a.grounding);
    case 'coming':
      return a.status !== 'active';
    case 'pinned':
      return !!game.pins?.includes(`plane:${a.id}`);
    case 'lease':
      return a.status === 'active' && !!a.lease && a.lease.endAt > game.time && a.lease.endAt - game.time < 90 * MINUTES_PER_DAY;
  }
}
