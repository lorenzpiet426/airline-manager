// "Watch the week pass" (2026-12-28): after "End week" the seven days run by on your own map — the flights as they
// were really flown, the cash, and the news of each day as it comes in. The engine simulates the days in the
// background; this screen plays them back at its own pace, so it can be paused, sped up or skipped at any time.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Feature, Point } from 'geojson';
import { bearing, intermediatePoint } from '../../engine/geo';
import type { Airline, GameState } from '../../engine/state';
import { MINUTES_PER_DAY, nextMonday, startOfDay, toDate } from '../../engine/time';
import { newsOf } from '../../engine/watch';
import { closeWatch, useGame, useWatch, type WatchState } from '../../game/store';
import { formatGameDate, formatMoney, formatNumber, formatZulu, localeFor } from '../../i18n/format';
import { updateSettings, useSettings } from '../../settings/settings';
import { Segmented } from '../components/Segmented';
import { useResolvedTheme } from '../hooks/useApplyTheme';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { nightShapes } from '../map/night';
import { useNetworkOverlay } from '../map/useNetworkOverlay';
import { useOwnNetwork } from '../map/useOwnNetwork';
import { WorldMap, type MapOverlay } from '../map/WorldMap';
import { MessageLog } from './MessageLog';
import { useEngineWorld, useGameWorld } from './useEngineWorld';
import { Note } from '../components/Note';

/** Seconds a day takes on the screen. */
const DAY_SECONDS = { normal: 4, fast: 1.5 };
const TICK_MS = 50;
/** A warning stops the clock for a moment, so it can be read (normal speed only). */
const HOLD_MS = 1600;
/** The last picture stays for a moment before the week in review opens. */
const END_MS = 900;

export default function WatchWeek() {
  const watch = useWatch();
  const game = useGame();
  const airline = watch && game ? game.airlines[watch.airlineId] : undefined;
  // Nothing to show the week with (the game was closed): don't leave "End week" waiting.
  const lost = !!watch && !airline;
  useEffect(() => {
    if (lost) closeWatch();
  }, [lost]);
  return watch && game && airline ? <Playback key={watch.from} watch={watch} game={game} airline={airline} /> : null;
}

function Playback({ watch, game, airline }: { watch: WatchState; game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const settings = useSettings();
  const { language } = settings;
  const theme = useResolvedTheme();
  const world = useGameWorld();
  const engineWorld = useEngineWorld();
  const calm = useMediaQuery('(prefers-reduced-motion: reduce)');
  const speed = settings.watchWeek === 'fast' ? 'fast' : 'normal';

  const { days, done, from } = watch;
  const ready = days.at(-1)?.to ?? from;
  const [now, setNow] = useState(from);
  const [paused, setPaused] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const hold = useRef(0);
  const at = useRef(from);

  // The clock: runs as far as the days already simulated.
  useEffect(() => {
    if (paused || skipping) return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const t1 = performance.now();
      const seconds = Math.min(1, (t1 - last) / 1000);
      last = t1;
      if (t1 < hold.current) return;
      const before = at.current;
      const next = Math.min(ready, before + (seconds / DAY_SECONDS[speed]) * MINUTES_PER_DAY);
      if (next === before) return;
      if (speed === 'normal' && days.some((d) => d.to > before && d.messages.some((m) => m.level === 'warning' && m.at > before && m.at <= next))) hold.current = t1 + HOLD_MS;
      at.current = next;
      setNow(next);
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [paused, skipping, ready, speed, days]);

  const ended = done && now >= ready;
  useEffect(() => {
    if (skipping && done) closeWatch();
    else if (ended && !paused) {
      const id = window.setTimeout(closeWatch, END_MS);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [skipping, done, ended, paused]);

  // Keyboard: Escape skips; the focus starts on "Skip" and stays in this view.
  const box = useRef<HTMLDivElement>(null);
  const skip = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    skip.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSkipping(true);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') e.stopPropagation();
      if (e.key !== 'Tab' || !box.current) return;
      const all = [...box.current.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], [tabindex="0"]')];
      const i = all.indexOf(document.activeElement as HTMLElement);
      if (!e.shiftKey && i === all.length - 1) (e.preventDefault(), all[0]?.focus());
      else if (e.shiftKey && i <= 0) (e.preventDefault(), all.at(-1)?.focus());
    };
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('keydown', key, true);
      before?.focus?.();
    };
  }, []);

  const { airports, fit, own } = useOwnNetwork(game, airline, world);
  const lines = useNetworkOverlay(game, engineWorld, settings.mapResults, from);
  // At the very end of the week the clock still belongs to its last day.
  const current = days.findIndex((d) => now < d.to);
  const index = current >= 0 ? current : Math.max(0, days.length - 1);
  const today = days[index];
  // Without motion: one still picture a day, at midday.
  const time = calm ? (today?.from ?? from) + 12 * 60 : now;
  const flights = useMemo(() => days.flatMap((d) => d.flights), [days]);
  const overlay = useMemo((): MapOverlay | null => {
    if (!lines || !engineWorld) return null;
    const planes = flights.flatMap((f): Feature<Point>[] => {
      if (time < f.dep || time >= f.arr) return [];
      const a = engineWorld.airportById.get(f.fromId);
      const b = engineWorld.airportById.get(f.toId);
      if (!a || !b) return [];
      const share = (time - f.dep) / (f.arr - f.dep);
      const here = intermediatePoint(a, b, share);
      const ahead = intermediatePoint(a, b, Math.min(1, share + 0.01));
      return [{ type: 'Feature', properties: { route: f.routeId, heading: bearing(here, ahead), label: `${airline.iata}${f.no}` }, geometry: { type: 'Point', coordinates: [here.lon, here.lat] } }];
    });
    return { ...lines, planes: { type: 'FeatureCollection', features: planes } };
  }, [lines, engineWorld, flights, time, airline.iata]);

  const nightAt = Math.floor(time / 15) * 15;
  const night = useMemo(() => (settings.mapNight ? nightShapes(nightAt) : null), [settings.mapNight, nightAt]);

  // Cash moves evenly through the day; flights and passengers count as they land.
  const before = index > 0 ? days[index - 1]!.cash : watch.cash;
  const share = today ? Math.min(1, Math.max(0, (now - today.from) / Math.max(1, today.to - today.from))) : 0;
  const cash = today ? before + (today.cash - before) * share : watch.cash;
  const change = cash - watch.cash;
  const landed = useMemo(() => flights.filter((f) => f.arr <= now).length, [flights, now]);
  const news = useMemo(() => newsOf(days).filter((m) => m.at <= now), [days, now]);
  const money = (v: number) => formatMoney(language, { amount: Math.round(v), currency: airline.currency });
  const first = startOfDay(from);
  const past = days.filter((d) => d.to <= now);
  const last = past.at(-1);
  const shownDay = toDate(Math.min(now, ready > from ? ready - 1 : from));

  return (
    <div className="watch" role="dialog" aria-modal="true" aria-label={t('watch.title')} ref={box}>
      <header className="watch__head">
        <div className="watch__when">
          <strong className="watch__date">{shownDay.toLocaleDateString(localeFor(language), { weekday: 'long', timeZone: 'UTC' })}</strong>
          <span className="mono muted">
            {formatGameDate(language, shownDay, false)} · {formatZulu(shownDay)}
          </span>
        </div>
        <div className="watch__numbers">
          <span>
            <span className="muted small">{t('watch.cash')}</span>
            <span className="mono watch__value">{money(cash)}</span>
            <span className={`mono small ${change >= 0 ? 'text--normal' : 'text--warning'}`}>{`${change >= 0 ? '+' : '−'}\u2060${money(Math.abs(change))}`}</span>
          </span>
          <span>
            <span className="muted small">{t('watch.landed')}</span>
            <span className="mono watch__value">{formatNumber(language, landed)}</span>
            <span className="mono small text--info">{t('watch.inAir', { count: overlay?.planes.features.length ?? 0 })}</span>
          </span>
        </div>
        <div className="watch__controls">
          <button type="button" className="button" aria-pressed={paused} disabled={skipping} onClick={() => setPaused(!paused)}>
            {t(paused ? 'watch.play' : 'watch.pause')}
          </button>
          <Segmented<'normal' | 'fast'>
            label={t('watch.speed')}
            value={speed}
            options={[
              { value: 'normal', label: t('watch.normal') },
              { value: 'fast', label: t('watch.fast') },
            ]}
            onChange={(v) => updateSettings({ watchWeek: v })}
          />
          <button ref={skip} type="button" className="button button--primary" disabled={skipping} onClick={() => setSkipping(true)}>
            {t(skipping ? 'watch.finishing' : 'watch.skip')}
          </button>
        </div>
      </header>

      <ol className="watch__days">
        {Array.from({ length: Math.round((nextMonday(from) - first) / MINUTES_PER_DAY) }, (_, i) => {
          const start = first + i * MINUTES_PER_DAY;
          const d = days.find((x) => startOfDay(x.from) === start);
          const over = !!d && d.to <= now;
          const total = d ? d.flights.length : 0;
          const rate = total ? d!.onTime / total : null;
          const filled = Math.min(1, Math.max(0, (now - start) / MINUTES_PER_DAY));
          return (
            <li key={i} className="watch__day" aria-current={filled > 0 && filled < 1 ? 'date' : undefined}>
              <span className="watch__bar" style={{ width: `${filled * 100}%` }} aria-hidden="true" />
              <span className="watch__name">{toDate(start).toLocaleDateString(localeFor(language), { weekday: 'short', timeZone: 'UTC' })}</span>
              {over && rate !== null && <span className={`mono small ${rate < 0.72 ? 'text--caution' : 'text--normal'}`} title={t('watch.onTime')}>{formatNumber(language, rate * 100)} %</span>}
              {over && d!.cancelled > 0 && <span className="mono small text--warning" title={t('watch.cancelledTitle')}>−{d!.cancelled}</span>}
            </li>
          );
        })}
      </ol>

      <div className="watch__body">
        <div className="mapview watch__map">
          {world && fit ? (
            <WorldMap
              night={night}
              overlay={overlay}
              airports={airports}
              basemap={world.basemap}
              selectedId={null}
              onSelect={() => undefined}
              focus={null}
              projection="mercator"
              theme={theme}
              initialZoom={3}
              fit={fit}
              own={own}
            />
          ) : (
            <div className="mapview__loading">{t('map.loading')}</div>
          )}
        </div>
        <section className="watch__news" aria-label={t('watch.news')}>
          <h2 className="watch__title">{t('watch.news')}</h2>
          {last && (last.flights.length > 0 || last.cancelled > 0) && (
            <p className="small watch__yesterday">
              {t('watch.day', { day: toDate(last.from).toLocaleDateString(localeFor(language), { weekday: 'long', timeZone: 'UTC' }), flights: formatNumber(language, last.flights.length), pax: formatNumber(language, Math.round(last.pax)) })}
              {last.cancelled > 0 && <span className="text--warning"> {t('watch.cancelled', { count: last.cancelled, reason: t(`board.reason.${last.reason ?? 'other'}`) })}</span>}
            </p>
          )}
          {news.length ? <MessageLog messages={news} world={world} limit={40} /> : <Note>{t('watch.quiet')}</Note>}
        </section>
      </div>
    </div>
  );
}
