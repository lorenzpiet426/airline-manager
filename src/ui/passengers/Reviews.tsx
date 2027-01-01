import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Topic } from '../../data/passengers';
import { reviewsOf } from '../../engine/passengers';
import type { Airline, GameState } from '../../engine/state';
import { startOfDay, toDate } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { formatGameDate, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { FilterChips } from '../components/ShortList';
import { Note } from '../components/Note';
import { Panel } from '../components/Panel';
import { PassengerCard, Stars } from './PassengerList';
import { fixOf, usePassengerText } from './text';

const ASKED = 120;
const SHOWN = 6;
type Show = 'all' | 'happy' | 'unhappy';

/** What a random sample of last week's passengers writes, and how often each thing is praised or complained about. */
export function ReviewsPanel({ game, world, airline }: { game: GameState; world: EngineWorld; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const text = usePassengerText(world, airline);
  // The flights change once a day.
  const day = startOfDay(game.time);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const r = useMemo(() => reviewsOf(game, world, airline, ASKED), [day, game.seed, airline.id, world]);
  const [show, setShow] = useState<Show>('all');
  const [topic, setTopic] = useState<Topic | null>(null);
  const [count, setCount] = useState(SHOWN);
  if (!r) return (
    <Panel title={t('reviews.title')} className="panel--wide">
      <p className="muted">{t('reviews.none')}</p>
    </Panel>
  );
  const about = topic ? r.list.filter(({ passenger: p }) => [...p.good, ...p.bad].some((v) => v.topic === topic)) : r.list;
  const match = (s: Show) => about.filter(({ passenger: p }) => s === 'all' || (s === 'happy' ? p.stars >= 4 : p.stars <= 2));
  const list = match(show);
  const mean = r.stars.reduce((n, k, i) => n + k * (i + 1), 0) / r.list.length;
  const topics = r.topics.filter((x) => x.good + x.bad >= 0.05).slice(0, 10);
  const most = Math.max(0.01, ...topics.flatMap((x) => [x.good, x.bad]));
  const pct = (v: number) => `${formatNumber(language, v * 100)} %`;
  return (
    <Panel title={t('reviews.title')} className="panel--wide">
      <Note>{t('reviews.intro', { count: r.list.length })}</Note>
      <div className="reviews">
        <div className="reviews__sum">
          <p className="reviews__mean">
            <span className="kpi__value">{formatNumber(language, mean, 1)}</span> <Stars n={Math.round(mean)} />
            <span className="visually-hidden">{t('reviews.average', { stars: formatNumber(language, mean, 1) })}</span>
          </p>
          <ul className="reviews__stars">
            {[5, 4, 3, 2, 1].map((n) => (
              <li key={n}>
                <span>{n} ★</span>
                <span className="meter" aria-hidden="true">
                  <span className="meter__fill" style={{ width: `${(r.stars[n - 1]! / r.list.length) * 100}%` }} />
                </span>
                <span className="mono">{pct(r.stars[n - 1]! / r.list.length)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="reviews__topics">
          <span className="field__label">{t('reviews.topics')}</span>
          <ul>
            {topics.map((x) => {
              const fix = fixOf(x.topic);
              return (
                <li key={x.topic} className={topic === x.topic ? 'reviews__topic reviews__topic--on' : 'reviews__topic'}>
                  <button type="button" aria-pressed={topic === x.topic} onClick={() => { setTopic(topic === x.topic ? null : x.topic); setShow('all'); setCount(SHOWN); }}>
                    <span className="reviews__name">{t(`pax.topic.${x.topic}`)}</span>
                    <span className="reviews__bar reviews__bar--bad"><span style={{ width: `${(x.bad / most) * 100}%` }} /></span>
                    <span className="reviews__bar reviews__bar--good"><span style={{ width: `${(x.good / most) * 100}%` }} /></span>
                    <span className="mono reviews__n" aria-label={`${t('reviews.complaints')} ${pct(x.bad)}, ${t('reviews.praise')} ${pct(x.good)}`}>−{formatNumber(language, x.bad * 100)} / +{formatNumber(language, x.good * 100)} %</span>
                  </button>
                  {fix && x.bad >= x.good ? <a className="small" href={fix}>{t('pax.fix')}</a> : <span />}
                </li>
              );
            })}
          </ul>
          <p className="small muted">{t('reviews.topicsNote')}</p>
        </div>
      </div>
      {topic && (
        <button type="button" className="filter-chip" aria-pressed="true" onClick={() => setTopic(null)}>
          {t('reviews.only', { topic: t(`pax.topic.${topic}`) })} ✕
        </button>
      )}
      <FilterChips<Show> label={t('reviews.title')} value={show} onChange={(v) => { setShow(v); setCount(SHOWN); }} options={(['all', 'happy', 'unhappy'] as const).map((v) => ({ value: v, label: t(`reviews.${v}`), count: match(v).length }))} />
      {list.length ? (
        <div className="pax-cards">
          {list.slice(0, count).map(({ passenger: p, flight: f }) => (
            <PassengerCard key={`${p.flight}|${p.n}`} p={p} text={text} where={`${airline.iata} ${f.flightNumber} · ${world.airportById.get(f.fromId)?.iata ?? f.fromId}–${world.airportById.get(f.toId)?.iata ?? f.toId} · ${formatGameDate(language, toDate(f.dep), false)}`} />
          ))}
        </div>
      ) : (
        <p className="muted">{t('reviews.nobody')}</p>
      )}
      {list.length > count && (
        <button type="button" className="button button--small" onClick={() => setCount(count + SHOWN)}>
          {t('reviews.more')}
        </button>
      )}
    </Panel>
  );
}
