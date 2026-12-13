// Fleet card: the aircraft's engines and whether a fleet grounding or engine inspection keeps it on the ground (2026-12-13).
import { useTranslation } from 'react-i18next';
import { getAircraftType } from '../../data/aircraft';
import { engineOf, groundedUntil, engineOptions, groundingById, nameParams } from '../../engine/groundings';
import type { Aircraft, GameState } from '../../engine/state';
import { toDate } from '../../engine/time';
import { formatGameDate } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { useGameWorld } from '../game/useEngineWorld';
import { groundingName } from './groundingName';

export function EngineFacts({ game, aircraft }: { game: GameState; aircraft: Aircraft }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const world = useGameWorld();
  const type = getAircraftType(aircraft.typeId);
  const choice = engineOptions(type).length > 1;
  const g = aircraft.grounding ? groundingById(game, aircraft.grounding.id) : undefined;
  const hub = world?.airportById.get(game.airlines[aircraft.airlineId]?.hubId ?? '')?.country ?? null;
  return (
    <dl className="facts facts--compact">
      <dt>{t('grounding.engines')}</dt>
      <dd className="small">{choice ? engineOf(aircraft) : type.engines}</dd>
      {g && (
        <>
          <dt>{t('grounding.status')}</dt>
          <dd className="small text--warning">
            {t(g.kind === 'grounding' ? 'grounding.grounded' : 'grounding.inspected', {
              name: groundingName(t, nameParams(g)),
              until: formatGameDate(language, toDate(groundedUntil(g, game.time, hub)), false),
            })}
          </dd>
        </>
      )}
    </dl>
  );
}
