// The airline's own lounges (2026-12-26): one per airport, planned with a picture of the rooms: size, standard, what it
// offers; built new, rebuilt, renewed or closed.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LOUNGE_AGE, LOUNGE_FEATURE, LOUNGE_FEATURES, LOUNGE_REBUILD, type LoungeFeature } from '../../data/lounges';
import type { CommandError } from '../../engine/commands';
import { LOUNGE_BUILD_MONTHS, LOUNGE_EXPERIENCE, LOUNGE_QUALITIES, LOUNGE_SEATS, loungeCrowding, loungeExperience, loungeRunUsdYear, loungeSites, loungeYears, premiumDeparturesPerWeek, type LoungePlan } from '../../engine/hub';
import { currentLivery } from '../../engine/livery';
import { priceLevelAt } from '../../engine/era';
import type { LoungeEffect } from '../../engine/productEffects';
import type { Airline, GameState } from '../../engine/state';
import { toDate } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { loungeEffect, sendCommand } from '../../game/store';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { cityOf } from '../../data/cityNames';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { useEngineWorld } from '../game/useEngineWorld';
import { LoungeRoom } from './CrewPictures';
import { Verdict } from './JourneyView';
import { paintOf } from './Pictures';

export function Lounges({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const world = useEngineWorld();
  const [at, setAt] = useState(airline.hubId);
  if (!world) return null;
  const sites = loungeSites(game, airline).sort((a, b) => premiumDeparturesPerWeek(game, airline.id, b) - premiumDeparturesPerWeek(game, airline.id, a));
  const here = sites.includes(at) ? at : airline.hubId;
  const code = (id: string) => world.airportById.get(id)?.iata ?? id;
  return (
    <>
      <p className="small muted">{t('lounge.intro')}</p>
      {sites.length > 1 && <Segmented label={t('lounge.where')} value={here} options={sites.map((id) => ({ value: id, label: `${code(id)}${airline.lounges?.some((l) => l.airportId === id) ? ' ●' : ''}` }))} onChange={setAt} />}
      <LoungeEditor key={here} game={game} world={world} airline={airline} airportId={here} />
    </>
  );
}

function LoungeEditor({ game, world, airline, airportId }: { game: GameState; world: EngineWorld; airline: Airline; airportId: string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const lounge = airline.lounges?.find((l) => l.airportId === airportId);
  const premium = premiumDeparturesPerWeek(game, airline.id, airportId);
  // Seats for the busiest hour with a quarter to spare.
  const fit = Math.min(LOUNGE_SEATS[1], Math.max(LOUNGE_SEATS[0], Math.ceil(((premium / 7) * 0.18 * 1.25) / 10) * 10));
  const [plan, setPlan] = useState<LoungePlan & { features: LoungeFeature[] }>(lounge ? { seats: lounge.seats, quality: lounge.quality, features: [...(lounge.features ?? [])] } : { seats: fit, quality: 'premium', features: ['showers'] });
  const [effect, setEffect] = useState<LoungeEffect | null>(null);
  const [error, setError] = useState<CommandError | null>(null);
  const weeks = game.finance[airline.id]?.history.length ?? 0;
  const key = JSON.stringify(plan);
  const open = lounge && lounge.readyAt <= game.time;
  useEffect(() => {
    let live = true;
    setEffect(null);
    const timer = setTimeout(() => void loungeEffect(airline.id, airportId, JSON.parse(key) as LoungePlan).then((e) => live && setEffect(e)), 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [airline.id, airportId, key, weeks, lounge?.readyAt]);
  const k = priceLevelAt(game.time);
  const money = (usd: number) => formatMoney(language, { amount: (usd * (game.fx[airline.currency] ?? 1)) / (game.fx.USD ?? 1), currency: airline.currency });
  const date = (time: number) => formatGameDate(language, toDate(time), false);
  const run = (c: Parameters<typeof sendCommand>[0]) => void sendCommand(c).then((r) => setError(r.ok ? null : r.error));
  const paint = paintOf(currentLivery(airline));
  const airport = world.airportById.get(airportId);
  const crowd = lounge ? loungeCrowding(game, airline.id, lounge) : null;
  const years = lounge ? loungeYears(lounge, game.time) : 0;
  const points = LOUNGE_EXPERIENCE[plan.quality] + plan.features.reduce((n, f) => n + LOUNGE_FEATURE[f].points, 0);
  const seatsOk = Number.isInteger(plan.seats) && plan.seats >= LOUNGE_SEATS[0] && plan.seats <= LOUNGE_SEATS[1];
  const names = (fs: readonly LoungeFeature[]) => fs.map((f) => t(`lounge.feature.${f}`)).join(', ');
  return (
    <Panel title={t('lounge.title', { city: airport ? cityOf(airport.iata, airport.city) : airportId })} code="LNG" className="panel--wide">
      <dl className="facts facts--compact">
        <dt>{t('lounge.guests')}</dt>
        <dd className="mono">{formatNumber(language, Math.round(premium))}</dd>
        {lounge ? (
          <>
            <dt>{t('lounge.now')}</dt>
            <dd>
              {t('hub.loungeValue', { seats: lounge.seats, quality: t(`lounge.quality.${lounge.quality}`) })}
              {lounge.features?.length ? `: ${names(lounge.features)}` : ''}
            </dd>
            <dt>{t('hub.status')}</dt>
            <dd>{!open ? t('lounge.closedUntil', { date: date(lounge.readyAt) }) : years >= LOUNGE_AGE.freshYears ? t('lounge.worn', { count: Math.floor(years) }) : t('hub.open')}</dd>
            {crowd && open && (
              <>
                <dt>{t('hub.visitors')}</dt>
                <dd className={`mono${crowd.load > 1 ? ' text--caution' : ''}`}>{t('hub.visitorsValue', { peak: formatNumber(language, Math.round(crowd.peak)), load: Math.round(crowd.load * 100) })}</dd>
                <dt>{t('lounge.rated')}</dt>
                <dd>
                  <Verdict points={loungeExperience(lounge, crowd.load, game.time)} />
                </dd>
              </>
            )}
          </>
        ) : (
          <>
            <dt>{t('lounge.now')}</dt>
            <dd>{t('lounge.contract')}</dd>
          </>
        )}
      </dl>
      {premium < 50 && <p className="notice">{t('lounge.nobody')}</p>}
      <div className="look">
        <LoungeRoom quality={plan.quality} features={plan.features} paint={paint} label={t('lounge.picture', { quality: t(`hub.quality.${plan.quality}`), rooms: names(plan.features) || t('lounge.noRooms') })} />
        <div className="look__form">
          <h3 className="choice__title">{t('hub.qualityLabel')}</h3>
          <Segmented label={t('hub.qualityLabel')} value={plan.quality} options={LOUNGE_QUALITIES.map((q) => ({ value: q, label: t(`lounge.quality.${q}`) }))} onChange={(quality) => setPlan({ ...plan, quality })} />
          <p className="small muted">{t(`lounge.qualityHint.${plan.quality}`)}</p>
          <h3 className="choice__title">{t('lounge.rooms')}</h3>
          <div className="lounge-rooms">
            {LOUNGE_FEATURES.map((f) => {
              const on = plan.features.includes(f);
              return (
                <button key={f} type="button" className="button button--small lounge-rooms__one" aria-pressed={on} onClick={() => setPlan({ ...plan, features: on ? plan.features.filter((x) => x !== f) : [...plan.features, f] })}>
                  {on ? '✓ ' : '+ '}
                  {t(`lounge.feature.${f}`)}
                </button>
              );
            })}
          </div>
          <label className="field">
            <span className="field__label">{t('lounge.seats', { fit })}</span>
            <input className="input mono" type="number" step={10} min={LOUNGE_SEATS[0]} max={LOUNGE_SEATS[1]} value={plan.seats} onChange={(e) => setPlan({ ...plan, seats: Math.round(Number(e.target.value)) })} />
          </label>
          <dl className="facts facts--compact">
            <dt>{t('lounge.guestsGive')}</dt>
            <dd>
              <Verdict points={points} />
            </dd>
            <dt>{t(lounge ? 'lounge.rebuildCost' : 'lounge.buildCost')}</dt>
            <dd className="mono">{effect ? money(effect.costUsd) : '…'}</dd>
            <dt>{t('hub.running')}</dt>
            <dd className="mono">{seatsOk ? money(loungeRunUsdYear(plan) * k) : '—'}</dd>
            <dt>{t('lounge.week')}</dt>
            <dd className={`mono${effect && effect.weekUsd > 0 ? ' text--normal' : effect && effect.weekUsd < 0 ? ' text--caution' : ''}`}>{effect ? `${effect.weekUsd > 0 ? '+' : ''}${money(effect.weekUsd)}` : '…'}</dd>
          </dl>
          <p className="small muted">{t(lounge ? 'lounge.rebuildNote' : 'lounge.buildNote', { months: lounge ? LOUNGE_REBUILD.months : LOUNGE_BUILD_MONTHS })}</p>
          {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
          <div className="toolbar-row toolbar-row--start">
            {lounge ? (
              <>
                <button type="button" className="button button--primary" disabled={!open || !seatsOk} onClick={() => run({ type: 'RebuildLounge', airlineId: airline.id, payload: { airportId, ...plan } })}>
                  {t('lounge.rebuild')}
                </button>
                <button type="button" className="button" onClick={() => window.confirm(t('hub.closeConfirm')) && run({ type: 'CloseLounge', airlineId: airline.id, payload: { airportId } })}>
                  {t('hub.close')}
                </button>
              </>
            ) : (
              <button type="button" className="button button--primary" disabled={!seatsOk} onClick={() => run({ type: 'BuildLounge', airlineId: airline.id, payload: { ...plan, airportId } })}>
                {t('hub.build')}
              </button>
            )}
          </div>
        </div>
      </div>
    </Panel>
  );
}
