// The map's clock (2026-12-30): play yesterday's flights, slower or faster, or pull the day to any moment.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GameState } from '../../engine/state';
import { MINUTES_PER_DAY, startOfDay, toDate, type SimTime } from '../../engine/time';
import { formatGameDate, formatZulu } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { useMediaQuery } from '../hooks/useMediaQuery';

const TICK_MS = 100;
/** Game minutes a tick: a day in five minutes, 72 seconds or 18 seconds. */
export const DAY_SPEEDS = [0.5, 2, 8] as const;
/** 05:00 UTC, when the first wave leaves. */
const START_MIN = 5 * 60;

export interface DayClock {
  /** The moment shown when a replay runs; undefined = now. */
  at: SimTime | undefined;
  minute: number;
  playing: boolean;
  speed: number;
  /** Weekly games always stand at midnight, when hardly anything flies: they always show the day before. */
  always: boolean;
  can: boolean;
  set: (patch: { minute?: number; playing?: boolean; speed?: number; on?: boolean }) => void;
}

export function useDayClock(game: GameState | null, airlineId: string | undefined): DayClock {
  const calm = useMediaQuery('(prefers-reduced-motion: reduce)');
  const always = game?.options.timeMode === 'weekly';
  const can = !!game && !!airlineId && !!game.ops?.prev.some((f) => f.airlineId === airlineId);
  const [s, setS] = useState({ minute: START_MIN, playing: !calm, speed: DAY_SPEEDS[1] as number, on: false });
  const on = can && (always || s.on);
  useEffect(() => {
    if (!on || !s.playing) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setS((x) => ({ ...x, minute: (x.minute + x.speed) % MINUTES_PER_DAY }));
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [on, s.playing]);
  return { at: on && game ? startOfDay(game.time) - MINUTES_PER_DAY + s.minute : undefined, minute: s.minute, playing: s.playing, speed: s.speed, always, can, set: (patch) => setS((x) => ({ ...x, ...patch })) };
}

export function DayBar({ clock }: { clock: DayClock }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  if (!clock.can) return null;
  if (clock.at === undefined)
    return (
      <button type="button" className="map-button daybar__start" onClick={() => clock.set({ on: true, playing: true })}>
        ▶ {t('daybar.start')}
      </button>
    );
  const date = toDate(clock.at);
  return (
    <div className="daybar small" role="group" aria-label={t('daybar.title')}>
      <button type="button" className="homemap__pause" aria-label={t(clock.playing ? 'home.pause' : 'home.play')} title={t(clock.playing ? 'home.pause' : 'home.play')} onClick={() => clock.set({ playing: !clock.playing })}>
        {clock.playing ? 'II' : '▶'}
      </button>
      <span className="daybar__time">
        <span className="mono text--normal">{formatZulu(date)}</span> <span className="muted daybar__date">{formatGameDate(language, date, false)}</span>
      </span>
      <input type="range" min={0} max={MINUTES_PER_DAY - 1} step={1} value={Math.round(clock.minute)} aria-label={t('daybar.time')} aria-valuetext={formatZulu(date)} onChange={(e) => clock.set({ minute: Number(e.target.value), playing: false })} />
      <button type="button" className="daybar__speed mono" title={t('daybar.speed')} aria-label={t('daybar.speed')} onClick={() => clock.set({ speed: DAY_SPEEDS[(DAY_SPEEDS.indexOf(clock.speed as 2) + 1) % DAY_SPEEDS.length]! })}>
        {clock.speed === 0.5 ? '¼×' : clock.speed === 2 ? '1×' : '4×'}
      </button>
      {!clock.always && (
        <button type="button" className="icon-button" aria-label={t('daybar.now')} title={t('daybar.now')} onClick={() => clock.set({ on: false })}>
          ×
        </button>
      )}
    </div>
  );
}
