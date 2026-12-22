import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SAF_VOLUNTARY } from '../../data/climate';
import type { CommandError } from '../../engine/commands';
import { benchmarkFreeShare, carbonPrices, corsiaOffsetShare, freeShareOf, safMandate, safPriceRatio } from '../../engine/climate';
import type { Airline, GameState } from '../../engine/state';
import { simTime, toDate } from '../../engine/time';
import { sendCommand } from '../../game/store';
import { formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { useEngineWorld } from '../game/useEngineWorld';

/** Climate costs (Phase 12.2): carbon prices, this year's emissions and costs, permits bought ahead, voluntary SAF. */
export function ClimatePanel({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const world = useEngineWorld();
  const [tonnes, setTonnes] = useState(10_000);
  const [saf, setSaf] = useState(Math.round((airline.climate?.safExtra ?? 0) * 100));
  const [error, setError] = useState<CommandError | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const hub = world?.airportById.get(airline.hubId);
  const year = toDate(game.time).getUTCFullYear();
  if (year < 2012) {
    return (
      <Panel title={t('climate.title')} code="CO2">
        <p className="small muted">{t('climate.beforeEts')}</p>
      </Panel>
    );
  }
  const p = carbonPrices(game);
  const c = airline.climate;
  const y = c?.year?.year === year ? c.year : undefined;
  const m = (v: number) => formatMoney(language, { amount: Math.round(v), currency: airline.currency });
  const n = (v: number, d = 0) => formatNumber(language, v, d);
  const pct = (v: number) => `${formatNumber(language, v * 100, v < 0.1 && v > 0 ? 1 : 0)} %`;
  const eurBook = (game.fx[airline.currency] ?? 1) / (game.fx.EUR ?? 1);
  const free = freeShareOf(game, airline);
  const mandate = hub ? safMandate(hub, game.time) : 0;
  const buy = async () => {
    const r = await sendCommand({ type: 'BuyPermits', airlineId: airline.id, payload: { tonnes } });
    setError(r.ok ? null : r.error);
    setDone(r.ok ? 'bought' : null);
  };
  const setShare = async () => {
    const r = await sendCommand({ type: 'SetSaf', airlineId: airline.id, payload: { share: saf / 100 } });
    setError(r.ok ? null : r.error);
    setDone(r.ok ? 'saf' : null);
  };
  return (
    <Panel title={t('climate.title')} code="CO2">
      <p className="small muted">{t('climate.intro')}</p>
      <dl className="facts facts--compact">
        <dt>{t('climate.eua')}</dt>
        <dd className="mono">€{n(p.euaEur, 2)} / t</dd>
        {year >= 2021 && (
          <>
            <dt>{t('climate.uka')}</dt>
            <dd className="mono">£{n(p.ukaGbp, 2)} / t</dd>
          </>
        )}
        {year >= 2021 && (
          <>
            <dt>{t('climate.corsia')}</dt>
            <dd className="mono">
              ${n(p.corsiaUsd, 2)} / t · {t('climate.offsetShare', { share: pct(corsiaOffsetShare(game.time)) })}
            </dd>
          </>
        )}
        <dt>{t('climate.free')}</dt>
        <dd className="mono">
          {pct(free)} {free === 0 && benchmarkFreeShare(game.time) > 0 && <span className="muted small">{t('climate.freeNew')}</span>}
        </dd>
        <dt>{t('climate.safMandate')}</dt>
        <dd className="mono">
          {pct(mandate)} · {t('climate.safPrice', { ratio: n(safPriceRatio(game.time), 1) })}
        </dd>
      </dl>
      {y && (
        <dl className="facts facts--compact">
          <dt>{t('climate.co2Year', { year })}</dt>
          <dd className="mono">{n(y.co2)} t</dd>
          <dt>{t('climate.etsYear')}</dt>
          <dd className="mono">{m(y.ets)}</dd>
          <dt>{t('climate.corsiaYear')}</dt>
          <dd className="mono">{m(y.corsia)}</dd>
          <dt>{t('climate.safYear')}</dt>
          <dd className="mono">{m(y.saf)}</dd>
        </dl>
      )}

      <h3 className="world-panel__title">{t('climate.permitsTitle')}</h3>
      <p className="small muted">{t('climate.permitsIntro')}</p>
      {c?.permits ? (
        <p className="mono small">
          {t('climate.held', { tonnes: n(c.permits), cost: n(c.permitCostEur ?? 0, 2), value: m(c.permits * p.euaEur * eurBook) })}
        </p>
      ) : null}
      <div className="field-row">
        <label className="field">
          <span className="field__label">{t('climate.tonnes')}</span>
          <input className="input mono" type="number" min={100} step={1000} value={tonnes} onChange={(e) => setTonnes(Math.max(0, Math.round(Number(e.target.value))))} />
        </label>
      </div>
      <p className="small muted">{t('climate.buyQuote', { cost: m(tonnes * p.euaEur * 1.01 * eurBook) })}</p>
      <button type="button" className="button button--primary" onClick={() => void buy()}>
        {t('climate.buy')}
      </button>

      <h3 className="world-panel__title">{t('climate.safTitle')}</h3>
      <p className="small">
        {t('climate.safOutlook')}{' '}
        {[0, 5, 10, 20].map((d) => (
          <span key={d} className="mono">
            {d > 0 && ' → '}
            {year + d}: {n(safPriceRatio(simTime(year + d, 7, 1)), 1)}×
          </span>
        ))}
      </p>
      <p className="small muted">{t('climate.safIntro', { max: SAF_VOLUNTARY.max * 100 })}</p>
      <div className="field-row">
        <label className="field">
          <span className="field__label">{t('climate.safExtra')}</span>
          <input className="input mono" type="number" min={0} max={SAF_VOLUNTARY.max * 100} step={1} value={saf} onChange={(e) => setSaf(Math.max(0, Math.min(SAF_VOLUNTARY.max * 100, Math.round(Number(e.target.value)))))} />
        </label>
      </div>
      <button type="button" className="button" onClick={() => void setShare()}>
        {t('climate.safSave')}
      </button>
      {done && <p className="small text--normal">{t(done === 'bought' ? 'climate.bought' : 'climate.safSaved')}</p>}
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </Panel>
  );
}
