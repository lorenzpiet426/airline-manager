// Who cooks for the airline (2026-12-26): today's caterer, and the offers for the next contract side by side.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CATERING, catererById } from '../../data/dining';
import { catererOffer, caterersFor, cateringWeekUsd, chefFeeYearUsd } from '../../engine/catering';
import type { CommandError } from '../../engine/commands';
import type { Airline, GameState } from '../../engine/state';
import { toDate } from '../../engine/time';
import { catererEffects, sendCommand } from '../../game/store';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { useEngineWorld } from '../game/useEngineWorld';
import { Verdict } from './JourneyView';

export function Catering({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const world = useEngineWorld();
  const [years, setYears] = useState<string>('5');
  const [early, setEarly] = useState(false);
  const [error, setError] = useState<CommandError | null>(null);
  const [effects, setEffects] = useState<Record<string, number> | null>(null);
  const weeks = game.finance[airline.id]?.history.length ?? 0;
  const now = airline.catering;
  useEffect(() => {
    let live = true;
    setEffects(null);
    void catererEffects(airline.id, Number(years)).then((e) => live && setEffects(e));
    return () => {
      live = false;
    };
  }, [airline.id, years, weeks, now?.id]);
  const money = (usd: number) => formatMoney(language, { amount: (usd * (game.fx[airline.currency] ?? 1)) / (game.fx.USD ?? 1), currency: airline.currency });
  const date = (at: number) => formatGameDate(language, toDate(at), false);
  const week = cateringWeekUsd(game, airline);
  const chef = chefFeeYearUsd(game, airline);
  const next = airline.cateringNext;
  const running = !!now && now.until > game.time;
  const kitchens = world ? caterersFor(game, world, airline) : [];
  return (
    <>
      <Panel title={t('catering.title')} code="COOK" className="panel--wide">
        <dl className="facts facts--compact">
          <dt>{t('catering.now')}</dt>
          <dd>{now ? catererById.get(now.id)?.name : t('dining.local')}</dd>
          {now && (
            <>
              <dt>{t('catering.until')}</dt>
              <dd className="mono">{now.until > game.time ? date(now.until) : t('catering.monthly')}</dd>
            </>
          )}
          {next && (
            <>
              <dt>{t('catering.next')}</dt>
              <dd>{t('catering.nextFrom', { caterer: catererById.get(next.id)?.name, start: date(next.since), until: date(next.until) })}</dd>
            </>
          )}
          <dt>{t('catering.year')}</dt>
          <dd className="mono">{week > 0 ? money(week * 52 * (now?.price ?? 1)) : '—'}</dd>
          {chef > 0 && (
            <>
              <dt>{t('catering.chef')}</dt>
              <dd className="mono">{money(chef)}</dd>
            </>
          )}
        </dl>
        <p className="small muted">{t('catering.intro')}</p>
      </Panel>
      {!next && (
        <Panel title={t('catering.tender')} code="TNDR" className="panel--wide">
          <div className="toolbar-row toolbar-row--start">
            <Segmented label={t('catering.term')} value={years} options={CATERING.years.map((y) => ({ value: String(y), label: t('catering.years', { count: y }) }))} onChange={setYears} />
            {running && (
              <label className="check">
                <input type="checkbox" checked={early} onChange={(e) => setEarly(e.target.checked)} /> {t('catering.early')}
              </label>
            )}
          </div>
          {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
          <div className="choice__options">
            {kitchens.map((c) => {
              const o = catererOffer(game, airline, c, Number(years), early);
              const effect = effects?.[c.id];
              const mine = now?.id === c.id;
              return (
                <article key={c.id} className="choice__option caterer">
                  <span className="choice__text">
                    <strong>{c.name}</strong>
                    <span className="choice__chips">{mine && <span className="chip chip--now">{t('products.now')}</span>}</span>
                    <span className="small muted">{t(`catering.about.${c.id}`)}</span>
                    <dl className="facts facts--compact">
                      <dt>{t('catering.price')}</dt>
                      <dd className="mono">{o.price === 1 ? t('catering.asLocal') : `${o.price > 1 ? '+' : '−'}${formatNumber(language, Math.abs(o.price - 1) * 100, 1)} %`}</dd>
                      <dt>{t('catering.premium')}</dt>
                      <dd><Verdict points={c.premium} /></dd>
                      <dt>{t('catering.other')}</dt>
                      <dd><Verdict points={c.other} /></dd>
                      <dt>{t('catering.starts')}</dt>
                      <dd className="mono">{date(o.startAt)}</dd>
                      {o.changeUsd > 0 && (
                        <>
                          <dt>{t('catering.change')}</dt>
                          <dd className="mono">{money(o.changeUsd)}</dd>
                        </>
                      )}
                      {o.breakUsd > 0 && (
                        <>
                          <dt>{t('catering.break')}</dt>
                          <dd className="mono">{money(o.breakUsd)}</dd>
                        </>
                      )}
                    </dl>
                    <span className={`mono${effect === undefined ? ' muted' : effect > 0 ? ' text--normal' : effect < 0 ? ' text--caution' : ''}`}>
                      {effect === undefined ? (effects ? t('products.effectNone') : t('products.effectWait')) : t('products.effect', { amount: `${effect > 0 ? '+' : ''}${money(effect)}` })}
                    </span>
                    <button type="button" className="button button--small" onClick={() => void sendCommand({ type: 'SignCaterer', airlineId: airline.id, payload: { caterer: c.id, years: Number(years), ...(early ? { early } : {}) } }).then((r) => setError(r.ok ? null : r.error))}>
                      {t(mine ? 'catering.renew' : 'catering.sign', { count: Number(years) })}
                    </button>
                  </span>
                </article>
              );
            })}
          </div>
          <p className="small muted">{t('catering.note')}</p>
        </Panel>
      )}
    </>
  );
}
