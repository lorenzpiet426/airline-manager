import { useTranslation } from 'react-i18next';
import type { Airport } from '../../data/types';
import { ticketTaxes } from '../../engine/climate';
import { distanceKm } from '../../engine/geo';
import type { GameState } from '../../engine/state';
import { formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Note } from '../components/Note';

/** Route planner (Phase 12.2): the taxes travellers pay on top of the fare, each way, economy. */
export function TaxesNote({ game, from, to, fareUsd }: { game: GameState; from: Airport; to: Airport; fareUsd: number }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const km = distanceKm(from, to);
  const perUsd = (c: string) => (game.fx[c] ?? 1) / (game.fx.USD ?? 1);
  const ways = [
    [from, to],
    [to, from],
  ] as const;
  const lines = ways.map(([a, b]) => ({ a, b, taxes: ticketTaxes(a, b, km, false, game.time, fareUsd, perUsd) }));
  if (lines.every((l) => !l.taxes.length)) return <Note>{t('climate.taxesNone')}</Note>;
  return (
    <div className="small">
      <span className="field__label">{t('climate.taxesTitle')}</span>
      <ul className="plain-list">
        {lines
          .filter((l) => l.taxes.length)
          .map((l) => (
            <li key={l.a.id}>
              <span className="mono">
                {l.a.iata ?? l.a.id}→{l.b.iata ?? l.b.id}
              </span>
              : {l.taxes.map((x) => `${x.name} ${formatNumber(language, x.amount, 2)} ${x.currency}`).join(' + ')}
            </li>
          ))}
      </ul>
      <p className="muted">{t('climate.taxesNote')}</p>
    </div>
  );
}
