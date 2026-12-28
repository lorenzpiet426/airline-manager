import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { endWeek, getState, playerAirlineId, playOn, setSpeed, toMeeting, useGame, useSpeed } from '../../game/store';
import { nextMeetingAt } from '../../engine/weekOps';
import { hasFlown } from '../../engine/weekReview';
import { toDate } from '../../engine/time';
import { localeFor } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { SPEEDS, type Speed } from '../../worker/protocol';
import { getSettings } from '../../settings/settings';
import { hrefFor } from '../navigation';

const SPEED_KEYS: Record<Speed, string> = {
  0: 'sim.pause',
  1: 'sim.speed1',
  10: 'sim.speed2',
  60: 'sim.speed3',
  1440: 'sim.speed4',
};
const SPEED_SYMBOLS: Record<Speed, string> = { 0: 'II', 1: '▶', 10: '▶▶', 60: '▶▶▶', 1440: '▶▶▶▶' };

/** Real-time mode: pause and four speeds. Turn-based mode: an "End week" button. Real clock: a LIVE sign. */
export function SimControls({ compact = false }: { /** Short words, for the phone. */ compact?: boolean }) {
  const { t } = useTranslation();
  const game = useGame();
  const speed = useSpeed();
  const [busy, setBusy] = useState<false | 'week' | 'meeting' | 'play'>(false);
  const { language } = useSettings();
  if (!game) return null;

  if (game.options.timeMode === 'realclock') {
    return (
      <span className="sim-live" title={t('sim.liveHint')} data-guide="time">
        <span className="dot dot--normal" aria-hidden="true" /> {t('sim.live')}
      </span>
    );
  }

  if (game.options.timeMode === 'weekly') {
    // Next to "End week": play on to the next monthly management meeting (2026-12-19).
    const meeting = nextMeetingAt(game.time);
    const airline = game.airlines[playerAirlineId(game) ?? ''];
    const heads = !!airline?.mgmt && Object.values(airline.mgmt.heads ?? {}).some(Boolean);
    const day = toDate(meeting).toLocaleDateString(localeFor(language), { day: 'numeric', month: 'short', timeZone: 'UTC' });
    return (
      <span className="sim-weekly" data-guide="time">
        <button
          type="button"
          className="button button--primary sim-endweek"
          disabled={busy !== false}
          onClick={async () => {
            setBusy('week');
            // The days pass on your map while the week is played (Settings); without routes there is nothing to watch.
            const show = airline && getSettings().watchWeek !== 'off' && Object.values(game.routes).some((r) => r.airlineId === airline.id);
            try {
              await endWeek(show ? airline.id : undefined);
            } finally {
              setBusy(false);
            }
            // The week in review opens after each week (switchable in Settings).
            // Before the first flight there is nothing to review: back to Ops instead.
            const now = getState();
            if (getSettings().weekReview && now && hasFlown(now, playerAirlineId(now) ?? '')) window.location.hash = hrefFor('week');
          }}
        >
          {busy === 'week' ? t('sim.playing') : t('sim.endWeek')}
        </button>
        {/* Without heads of department there is no meeting to play on to. */}
        {heads && <button
          type="button"
          className="button sim-endweek"
          disabled={busy !== false}
          title={t(heads ? 'sim.toMeetingHint' : 'sim.toMonthHint', { date: day })}
          onClick={async () => {
            setBusy('meeting');
            await toMeeting();
            setBusy(false);
            // The meeting's report is on the Management screen.
            if (heads) window.location.hash = hrefFor('management', { show: 'meeting' });
          }}
        >
          {busy === 'meeting' ? t('sim.playing') : t(compact ? 'home.meeting' : 'sim.toMeeting', { date: day })}
        </button>}
        <button
          type="button"
          className="button sim-endweek"
          disabled={busy !== false}
          title={t('sim.playOnHint', { weeks: getSettings().playWeeks })}
          onClick={async () => {
            setBusy('play');
            const { playWeeks, playStops } = getSettings();
            await playOn(playWeeks, playStops);
            setBusy(false);
            // The report of the weeks played is on Ops.
            window.location.hash = hrefFor('ops');
          }}
        >
          {busy === 'play' ? t('sim.playing') : t(compact ? 'home.playOn' : 'sim.playOn')}
        </button>
      </span>
    );
  }

  return (
    <div className="simcontrols" role="radiogroup" aria-label={t('sim.speed')} data-guide="time">
      {SPEEDS.map((s) => (
        <button
          key={s}
          type="button"
          role="radio"
          aria-checked={s === speed}
          className={`simcontrols__button${s === 0 ? ' simcontrols__button--pause' : ''}`}
          title={t(SPEED_KEYS[s])}
          aria-label={t(SPEED_KEYS[s])}
          onClick={() => void setSpeed(s)}
        >
          {SPEED_SYMBOLS[s]}
        </button>
      ))}
    </div>
  );
}
