import { useState } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { getAircraftType } from '../../data/aircraft';
import type { CommandError } from '../../engine/commands';
import { convert, money } from '../../engine/money';
import { chapter2Ban, chapter2BanFrom, hushkitQuote, noiseOf, type NoiseView } from '../../engine/noise';
import type { Aircraft, Airline, GameState } from '../../engine/state';
import { sendCommand } from '../../game/store';
import { formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';

/** "Chapter 14 levels · 18 EPNdB below Chapter 3 · QC 0.125 / 0.25". */
export function noiseText(t: TFunction, v: NoiseView): string {
  const qc = (x: number) => formatNumber('en', x, 3);
  return t('noise.certValue', {
    chapter: t(`noise.chapter.${v.chapter}`),
    margin: v.margin,
    arr: qc(v.qcArr),
    dep: qc(v.qcDep),
  }) + (v.hushkit ? ` · ${t('noise.hushkitted')}` : '');
}

/** Fleet card (Phase 12.3): the aircraft's noise class, a coming ban in the EU/US, and a hush kit where one exists. */
export function NoiseFacts({ game, airline, aircraft }: { game: GameState; airline: Airline; aircraft: Aircraft }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<CommandError | null>(null);
  const type = getAircraftType(aircraft.typeId);
  const v = noiseOf(type, aircraft);
  const quote = hushkitQuote(game, aircraft);
  const banNow = ['US', 'DE'].some((c) => chapter2Ban(type, aircraft, c, game.time));
  const banFrom = chapter2BanFrom(type, aircraft, 'DE') ?? chapter2BanFrom(type, aircraft, 'US');
  const fit = async () => {
    const r = await sendCommand({ type: 'FitHushkit', airlineId: airline.id, payload: { aircraftId: aircraft.id } });
    setError(r.ok ? null : r.error);
    setAsking(false);
  };
  return (
    <>
      <dl className="facts facts--compact">
        <dt>{t('noise.cert')}</dt>
        <dd className="small">{noiseText(t, v)}</dd>
        {v.chapter === 2 && banFrom && (
          <>
            <dt>{t('noise.ban')}</dt>
            <dd className={`small ${banNow ? 'text--warning' : 'text--caution'}`}>{t(banNow ? 'noise.bannedNow' : 'noise.bannedFrom', { from: banFrom })}</dd>
          </>
        )}
      </dl>
      {quote && (
        <div className="button-row">
          {!asking ? (
            <button type="button" className="button button--small" onClick={() => setAsking(true)}>
              {t('noise.hushkit')}
            </button>
          ) : (
            <>
              <span className="small">
                {t('noise.hushkitAsk', { price: formatMoney(language, convert(money(quote.priceUsd, 'USD'), airline.currency, game.fx)), days: quote.days })}
              </span>
              <button type="button" className="button button--small button--primary" onClick={() => void fit()}>
                {t('noise.hushkitConfirm')}
              </button>
              <button type="button" className="button button--small" onClick={() => setAsking(false)}>
                {t('common.cancel')}
              </button>
            </>
          )}
        </div>
      )}
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </>
  );
}
