// Routes decided but not flying yet (2026-12-24): they open on the day their aircraft and crews are there.
import { useTranslation } from 'react-i18next';
import { waitingRoutes } from '../../engine/routeStart';
import type { Airline, GameState } from '../../engine/state';
import { toDate } from '../../engine/time';
import { sendCommand } from '../../game/store';
import { formatGameDate } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { hrefFor } from '../navigation';
import { Note } from '../components/Note';

export function WaitingRoutes({ game, airline, code }: { game: GameState; airline: Airline; code: (id: string) => string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const rows = waitingRoutes(game, airline.id);
  if (!rows.length) return null;
  return (
    <Panel title={t('routeStart.title', { count: rows.length })}>
      <Note>{t('routeStart.intro')}</Note>
      <ul className="action-list">
        {rows.map((r) => (
          <li key={`${r.aircraft.id}|${r.destinationId}`} className="action-list__item action-list__item--info">
            <span className="action-list__text">
              <span className="mono">
                {code(r.station)}–{code(r.destinationId)}
              </span>{' '}
              · <a href={hrefFor('plane', { id: r.aircraft.id })}>{r.aircraft.registration}</a> ·{' '}
              <span className="muted">{t(`routeStart.${r.waits}`, { date: formatGameDate(language, toDate(Math.max(r.at, game.time)), false) })}</span>
            </span>
            <button type="button" className="button button--small button--quiet" onClick={() => void sendCommand({ type: 'DropPlannedRoute', airlineId: airline.id, payload: { aircraftId: r.aircraft.id, destinationId: r.destinationId } })}>
              {t('routeStart.drop')}
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
