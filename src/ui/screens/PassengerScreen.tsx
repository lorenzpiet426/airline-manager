import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { getAircraftType } from '../../data/aircraft';
import { ON_TIME_MIN } from '../../data/delays';
import { findFlight } from '../../engine/delays';
import { passengerOn, type Stage } from '../../engine/passengers';
import { toDate } from '../../engine/time';
import { formatGameDate, formatNumber, localeFor } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Note } from '../components/Note';
import { Panel } from '../components/Panel';
import { SeatMap } from '../fleet/SeatMap';
import { useEngineWorld } from '../game/useEngineWorld';
import { usePlayer } from '../game/usePlayer';
import { hrefFor, useRouteParam } from '../navigation';
import { Stars } from '../passengers/PassengerList';
import { usePassengerText } from '../passengers/text';
import type { Airline, GameState } from '../../engine/state';
import type { EngineWorld } from '../../engine/world';

/** One passenger's trip, step by step (2027-01-01): `#/passenger?id=<flight>&n=<number>`. */
export function PassengerScreen() {
  const { game, airline } = usePlayer();
  const world = useEngineWorld();
  const id = useRouteParam('id');
  const n = Math.max(0, Math.floor(Number(useRouteParam('n') ?? 0)) || 0);
  if (!game || !airline || !world) return null;
  return <PassengerView key={`${id}|${n}`} game={game} world={world} airline={airline} id={id ?? ''} n={n} />;
}

function PassengerView({ game, world, airline, id, n }: { game: GameState; world: EngineWorld; airline: Airline; id: string; n: number }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const x = usePassengerText(world, airline);
  const f = findFlight(game, id);
  const p = useMemo(() => (f ? passengerOn(game, world, airline, f, n) : null), [game, world, airline, f, n]);
  if (!f || !p)
    return (
      <div className="screen">
        <h1 className="screen__title">{t('pax.title')}</h1>
        <Panel>
          <p className="muted">{t('pax.notFound')}</p>
          <a href={hrefFor('ops')} className="button">{t('flight.toBoard')}</a>
        </Panel>
      </div>
    );
  const aircraft = game.aircraft[f.aircraftId];
  const code = (a: string) => world.airportById.get(a)?.iata ?? a;
  const late = (min: number, on: string, key: string) => (min > ON_TIME_MIN ? t(`pax.fact.${key}`, { count: Math.round(min) }) : t(`pax.fact.${on}`));
  const fact = (s: Stage): string => {
    if (s.id === 'booked') return t('pax.fact.booked', { count: p.bookedDays });
    if (f.status === 'cancelled') return t('pax.fact.cancelled', { reason: t(`board.reason.${f.reason ?? 'other'}`) });
    if (s.id === 'departed') return late(f.depDelay, 'departedOn', 'departedLate');
    if (s.id === 'cabin') return p.seat ? t('pax.fact.seat', { seat: `${p.seat.row}${p.seat.letter}`, place: t(`pax.place.${p.seat.place}`), pitch: p.seat.pitch }) : '';
    if (s.id === 'service') return p.meal ? t(`pax.fact.meal.${p.meal}`) : '';
    if (s.id === 'landed') return f.status === 'diverted' ? t('pax.fact.diverted', { city: x.city(f.divertedTo) }) : late(f.arrDelay, 'landedOn', 'landedLate');
    if (s.id === 'connection') return t('pax.fact.to', { city: x.city(p.connection?.airportId), minutes: p.connection?.wait ?? 0 });
    return '';
  };
  const at = (s: Stage) => (s.at === undefined ? '' : s.id === 'booked' ? new Intl.DateTimeFormat(localeFor(language), { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(toDate(s.at)) : x.time(s.id === 'landed' || s.id === 'connection' ? (f.status === 'diverted' ? (f.divertedTo ?? f.toId) : f.toId) : f.fromId, s.at));
  const said = [...p.good, ...p.bad].sort((a, b) => Math.abs(b.points) - Math.abs(a.points));
  const level = (v: number) => (v >= 64 ? 'normal' : v >= 54 ? 'plain' : v >= 44 ? 'caution' : 'warning');
  return (
    <div className="screen">
      <div className="screen__head">
        <h1 className="screen__title">{t('pax.ageYears', { name: p.name, age: p.age })}</h1>
        <Stars n={p.stars} />
      </div>
      <div className="pax-page">
        <Panel>
          <blockquote className="pax-quote">{t('pax.quote', { text: said.length ? said.map((v) => x.say(p, v)).join(' ') : t('pax.nothing') })}</blockquote>
          <p className={`text--${p.again === 'yes' ? 'normal' : p.again === 'maybe' ? 'caution' : 'warning'}`}>{t(`pax.again.${p.again}`)}</p>
          <dl className="facts">
            <dt>{t('flight.title')}</dt>
            <dd>
              <a href={hrefFor('flight', { id })}>{airline.iata} {f.flightNumber} · {code(f.fromId)}–{code(f.toId)}</a> · {formatGameDate(language, toDate(f.dep), false)}
            </dd>
            <dt>{t('pax.trip')}</dt>
            <dd>{x.trip(p)}</dd>
            <dt>{t('pax.lives')}</dt>
            <dd>{x.city(p.homeId)}</dd>
            <dt>{t('pax.cabin')}</dt>
            <dd>{[t(`cabin.class.${p.cls}`), p.seat && `${p.seat.row}${p.seat.letter} (${t(`pax.place.${p.seat.place}`)})`].filter(Boolean).join(', ')}</dd>
            {p.fare && (
              <>
                <dt>{t('pax.ticket')}</dt>
                <dd>{t('pax.ticketValue', { name: p.fare.name, price: x.money(p.fare.price) })} {p.kind === 'transfer' && <span className="small muted">{t('pax.thisFlight')}</span>}</dd>
              </>
            )}
            <dt>{t('pax.choseTitle')}</dt>
            <dd>{t(`pax.chose.${p.chose.by}`, { name: p.chose.rival?.name, price: p.chose.rival ? x.money(p.chose.rival.price) : '' })}</dd>
            {p.connection && !(p.connection.way === 'to' && p.connection.airportId) && (
              <>
                <dt>{t('pax.stage.connection')}</dt>
                <dd>{p.connection.airportId ? t('pax.fact.from', { city: x.city(p.connection.airportId) }) : t('pax.fact.partner')}</dd>
              </>
            )}
          </dl>
          <div className="toolbar-row toolbar-row--start">
            <a className="button button--small" href={hrefFor('passenger', { id, n: String(n + 1) })}>{t('pax.next')}</a>
            <a className="button button--small" href={hrefFor('flight', { id })}>{t('pax.toFlight')}</a>
          </div>
        </Panel>
        <Panel title={t('pax.journey')}>
          <Note>{t('pax.journeyNote')}</Note>
          <ol className="pax-trip">
            {p.stages.map((s) => (
              <li key={s.id} className={`pax-trip__stage pax-trip__stage--${level(s.mood)}`}>
                <span className="pax-trip__time mono">{at(s)}</span>
                <div className="pax-trip__body">
                  <strong>{t(`pax.stage.${s.id}`)}</strong>
                  {(fact(s) || !s.feelings.length) && <span className="muted">{fact(s) || t('pax.fact.nothing')}</span>}
                  {s.feelings.filter((v) => Math.abs(v.points) >= 0.5).map((v) => (
                    <span key={v.topic} className="pax-trip__say">
                      <span>{x.say(p, v)}</span>
                      <span className={`mono small text--${v.points > 0 ? 'normal' : 'warning'}`}>{x.points(v.points)}</span>
                    </span>
                  ))}
                </div>
                <span className={`pax-trip__mood mono text--${level(s.mood)}`}>{formatNumber(language, s.mood)}</span>
              </li>
            ))}
          </ol>
        </Panel>
        {aircraft && p.seat && f.status !== 'cancelled' && (
          <Panel title={`${aircraft.registration} · ${getAircraftType(aircraft.typeId).name}`} className="panel--wide">
            <SeatMap type={getAircraftType(aircraft.typeId)} cabin={aircraft.cabin} mark={p.seat} />
          </Panel>
        )}
      </div>
    </div>
  );
}
