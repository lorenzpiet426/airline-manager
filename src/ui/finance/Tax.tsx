import { useTranslation } from 'react-i18next';
import { isHardcore, taxView } from '../../engine/hardcore';
import type { Airline, GameState } from '../../engine/state';
import { formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { useEngineWorld } from '../game/useEngineWorld';
import { Note } from '../components/Note';

/** Corporate income tax in Hardcore games (Phase 12.4): rate, tax booked this year, losses carried forward. */
export function TaxPanel({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const world = useEngineWorld();
  if (!isHardcore(game) || !world) return null;
  const v = taxView(game, world, airline);
  const m = (x: number) => formatMoney(language, { amount: Math.round(x), currency: airline.currency });
  return (
    <Panel title={t('tax.title')}>
      <dl className="facts">
        <dt>{t('tax.rate')}</dt>
        <dd className="mono">{`${formatNumber(language, v.rate * 100, 1)} %`}</dd>
        <dt>{t('tax.booked')}</dt>
        <dd className="mono">{m(v.booked)}</dd>
        <dt>{t('tax.losses')}</dt>
        <dd className="mono">{m(v.losses)}</dd>
        {v.offset < 1 && (
          <>
            <dt>{t('tax.offset')}</dt>
            <dd className="small">{t('tax.offsetValue', { pct: Math.round(v.offset * 100) })}</dd>
          </>
        )}
      </dl>
      <Note>{t('tax.intro')}</Note>
    </Panel>
  );
}
