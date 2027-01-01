import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { passengersOn, type Passenger } from '../../engine/passengers';
import type { Airline, GameState, OpsFlight } from '../../engine/state';
import type { EngineWorld } from '../../engine/world';
import { Note } from '../components/Note';
import { Panel } from '../components/Panel';
import { hrefFor } from '../navigation';
import { usePassengerText } from './text';

export const passengerHref = (p: Passenger): string => hrefFor('passenger', { id: p.flight, n: String(p.n) });

export function Stars({ n }: { n: number }) {
  const { t } = useTranslation();
  return (
    <span className="stars" role="img" aria-label={t('pax.stars', { count: n })}>
      {'★'.repeat(n)}
      <span className="stars__off">{'★'.repeat(5 - n)}</span>
    </span>
  );
}

/** A passenger in short: who, how many stars, and what they write. */
export function PassengerCard({ p, text, where }: { p: Passenger; text: ReturnType<typeof usePassengerText>; where?: string }) {
  const { t } = useTranslation();
  const said = [...p.good, ...p.bad].sort((a, b) => Math.abs(b.points) - Math.abs(a.points));
  return (
    <a className="pax-card" href={passengerHref(p)}>
      <span className="pax-card__head">
        <span className="pax-card__face" aria-hidden="true">{p.name.split(' ').map((x) => x[0]).slice(0, 2).join('')}</span>
        <span className="pax-card__who">
          <strong>{t('pax.ageYears', { name: p.name, age: p.age })}</strong>
          <span className="small muted">{where ?? [t(`cabin.class.${p.cls}`), p.seat && `${p.seat.row}${p.seat.letter}`].filter(Boolean).join(' · ')}</span>
        </span>
        <Stars n={p.stars} />
      </span>
      <span className="pax-card__say">{t('pax.quote', { text: said.length ? said.map((v) => text.say(p, v)).join(' ') : t('pax.nothing') })}</span>
      <span className="small muted">{text.trip(p)}</span>
    </a>
  );
}

const FIRST = 4;

/** Some of the people who were on a flight. */
export function PassengerList({ game, world, airline, f }: { game: GameState; world: EngineWorld; airline: Airline; f: OpsFlight }) {
  const { t } = useTranslation();
  const text = usePassengerText(world, airline);
  const [count, setCount] = useState(FIRST);
  const route = game.routes[f.routeId];
  const flown = !!f.econ || (f.status === 'cancelled' && f.dep <= game.time);
  // One more than shown, to know whether there are more.
  const list = useMemo(() => (flown ? passengersOn(game, world, airline, f, count + 1) : []), [game, world, airline, f, count, flown]);
  if (!route || route.charter || route.freight || (flown && !list.length)) return null;
  return (
    <Panel title={t('pax.some')} className="panel--wide">
      {flown ? (
        <>
          <Note>{t('pax.intro')}</Note>
          <div className="pax-cards">
            {list.slice(0, count).map((p) => (
              <PassengerCard key={p.n} p={p} text={text} />
            ))}
          </div>
          {list.length > count && (
            <button type="button" className="button button--small" onClick={() => setCount(count + FIRST)}>
              {t('pax.more')}
            </button>
          )}
        </>
      ) : (
        <p className="muted">{t('pax.later')}</p>
      )}
    </Panel>
  );
}
