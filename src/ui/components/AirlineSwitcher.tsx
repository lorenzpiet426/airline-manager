import { useTranslation } from 'react-i18next';
import { groupIds } from '../../engine/group';
import { setActiveAirline } from '../../game/store';
import { usePlayer } from '../game/usePlayer';

/**
 * The player's airlines (Phase 11.3: the parent and its own subsidiaries): every screen shows the one chosen here.
 * Hidden while the player runs a single airline.
 */
export function AirlineSwitcher({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const { game, airline } = usePlayer();
  if (!game || !airline) return null;
  const ids = groupIds(game, airline.id);
  if (ids.length < 2) return null;
  return (
    <div className="airline-switch" role="group" aria-label={t('group.switchLabel')}>
      {ids.map((id) => {
        const a = game.airlines[id]!;
        const active = id === airline.id;
        return (
          <button
            key={id}
            type="button"
            className={`airline-switch__item${active ? ' airline-switch__item--active' : ''}`}
            aria-pressed={active}
            title={a.name}
            onClick={() => setActiveAirline(id)}
          >
            <span className="airline-switch__swatch" style={{ background: a.colors.primary, borderColor: a.colors.secondary }} />
            <span className="mono">{a.iata}</span>
            {!compact && <span className="airline-switch__name">{a.name}</span>}
          </button>
        );
      })}
    </div>
  );
}
