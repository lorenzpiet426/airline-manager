// What cabin a leased or used aircraft arrives with (2026-12-24): the airline's standard one, a planned one, or its old one.
import type { TFunction } from 'i18next';
import { layoutsOf } from '../../engine/layouts';
import { headsOf } from '../../engine/managers';
import type { Airline, GameState } from '../../engine/state';

export function arrivalText(t: TFunction, game: GameState, airline: Airline, typeId: string): string {
  const layout = layoutsOf(airline, typeId)[0];
  if (layout) return t('fleet.arrivesStandard', { name: layout.name });
  return t(headsOf(game, airline).product ? 'fleet.arrivesPlanned' : 'fleet.arrivesOld');
}
