// Follow one of your aircraft on the map (2026-12-30): its flight as a little instrument strip, and its day.
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { getAircraftType } from '../../data/aircraft';
import { flightId, knownFlights } from '../../engine/delays';
import type { Airline, GameState, OpsFlight } from '../../engine/state';
import { MINUTES_PER_DAY, startOfDay, toDate, type SimTime } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { formatNumber, formatZulu } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { hrefFor } from '../navigation';
import type { PlaneNow } from './planeNow';
import { Note } from '../components/Note';

export function PlanePanel({ game, world, airline, aircraftId, at, now, follow, onFollow, onClose, bar }: { game: GameState; world: EngineWorld; airline: Airline; aircraftId: string; at: SimTime; now: PlaneNow | null; follow: boolean; onFollow: (on: boolean) => void; onClose: () => void; bar?: ReactNode }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const aircraft = game.aircraft[aircraftId];
  if (!aircraft) return null;
  const code = (id: string) => world.airportById.get(id)?.iata ?? id;
  const city = (id: string) => world.airportById.get(id)?.city ?? id;
  const n = (v: number) => formatNumber(language, v);
  const zulu = (time: SimTime) => formatZulu(toDate(time));
  const f = now?.flight;
  const day = startOfDay(at);
  const today = knownFlights(game).filter((x) => x.aircraftId === aircraftId && !x.wet && x.dep >= day && x.dep < day + MINUTES_PER_DAY).sort((a, b) => a.dep - b.dep);
  const state = (x: OpsFlight) => (x.status === 'cancelled' ? 'cancelled' : at < x.dep + x.depDelay ? 'waiting' : at < x.arr + x.arrDelay ? 'air' : 'landed');
  const hours = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, '0')}` : `${Math.max(1, Math.round(min))} min`);

  return (
    <aside className="airport-panel plane-panel" aria-label={aircraft.registration}>
      <header className="airport-panel__header">
        <div className="airport-panel__codes">
          <span className="airport-panel__iata">{aircraft.registration}</span>
          <span className="airport-panel__icao mono">{getAircraftType(aircraft.typeId).name}</span>
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label={t('common.close')}>
          ×
        </button>
      </header>
      {now?.inAir && f ? (
        <>
          <p className="plane-panel__route">
            <span className="mono">
              {airline.iata} {f.flightNumber}
            </span>{' '}
            {city(f.fromId)} → {city(f.divertedTo ?? f.toId)}
          </p>
          <div className="plane-panel__bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((now.progress ?? 0) * 100)} aria-label={t('plane.progress')}>
            <span style={{ width: `${(now.progress ?? 0) * 100}%` }} />
          </div>
          <p className="plane-panel__ends mono small">
            <span>
              {code(f.fromId)} {zulu(f.dep + f.depDelay)}
            </span>
            <span>{t('plane.left', { time: hours(now.left ?? 0) })}</span>
            <span>
              {code(f.divertedTo ?? f.toId)} {zulu(f.arr + f.arrDelay)}
            </span>
          </p>
          <dl className="facts facts--compact">
            <dt>{t('plane.height')}</dt>
            <dd className="mono">
              {n(now.feet ?? 0)} ft <span className="muted">· {n(Math.round(((now.feet ?? 0) * 0.3048) / 100) * 100)} m</span>
            </dd>
            <dt>{t('plane.speed')}</dt>
            <dd className="mono">
              {n(now.kmh ?? 0)} km/h <span className="muted">· {n(Math.round((now.kmh ?? 0) / 1.852))} kt</span>
            </dd>
            <dt>{t('plane.onBoard')}</dt>
            <dd className="mono">
              {n(Math.round(f.econ?.pax ?? f.pax))} / {n(f.econ?.seats ?? aircraft.seats)}
            </dd>
            <dt>{t('plane.timing')}</dt>
            <dd className={f.arrDelay >= 15 ? 'text--caution' : 'text--normal'}>{f.arrDelay >= 15 ? t('plane.late', { min: Math.round(f.arrDelay) }) : t('plane.onTime')}</dd>
          </dl>
          {f.divertedTo && <p className="text--caution">{t('plane.diverted', { planned: city(f.toId), to: city(f.divertedTo) })}</p>}
        </>
      ) : (
        <p>
          {f || now?.next ? t('plane.onGround', { city: city(f ? (f.divertedTo ?? f.toId) : now!.next!.fromId) }) : t('plane.resting')}{' '}
          {now?.next && (now.next.dep - at < 2 * MINUTES_PER_DAY ? t('plane.next', { time: zulu(now.next.dep + now.next.depDelay), city: city(now.next.toId) }) : '')}
        </p>
      )}
      <div className="plane-panel__clock">{bar}</div>
      <label className="plane-panel__follow">
        <input type="checkbox" checked={follow} onChange={(e) => onFollow(e.target.checked)} /> {t('plane.follow')}
      </label>
      {today.length > 0 && (
        <>
          <span className="field__label">{t('plane.day')}</span>
          <ul className="plain-list small plane-panel__day">
            {today.map((x) => (
              <li key={flightId(x)} className={state(x) === 'air' ? 'plane-panel__now' : undefined}>
                <a href={hrefFor('flight', { id: flightId(x) })}>
                  <span className="mono">{zulu(x.dep + x.depDelay)}</span> {code(x.fromId)}–{code(x.divertedTo ?? x.toId)}
                </a>
                <span className={state(x) === 'cancelled' ? 'text--warning' : 'muted'}>{t(`plane.state.${state(x)}`)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <Note>{t('plane.note')}</Note>
      <div className="toolbar-row">
        {f && now?.inAir && (
          <a className="button button--primary" href={hrefFor('flight', { id: flightId(f) })}>
            {t('plane.openFlight')}
          </a>
        )}
        <a className="button" href={hrefFor('plane', { id: aircraftId })}>
          {t('detail.openPage', { name: aircraft.registration })}
        </a>
      </div>
    </aside>
  );
}
