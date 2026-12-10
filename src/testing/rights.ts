import type { GameState } from '../engine/state';

/** Tests: give an airline the designations it needs under bilateral agreements (Phase 12.1), e.g. [['AT', 'AE']]. */
export function grantRights(state: GameState, airlineId: string, pairs: [string, string][]): void {
  const airline = state.airlines[airlineId]!;
  const rights = (airline.rights ??= { designations: {} });
  for (const [side, other] of pairs) rights.designations[`${side}|${other}`] = { status: 'granted', at: state.time };
}
