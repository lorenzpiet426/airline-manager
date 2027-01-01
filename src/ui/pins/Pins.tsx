// The pin button in the top bar, and the pinned things: in the sidebar on a computer, as a strip on the start screen on a
// phone or a narrow window (2027-01-01).
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { livePins, MAX_PINS } from '../../engine/pins';
import { useSettings } from '../../settings/settings';
import { Icon } from '../components/Icon';
import { TailFin } from '../components/TailFin';
import { useEngineWorld } from '../game/useEngineWorld';
import { usePlayer } from '../game/usePlayer';
import { pinFor, pinViews, togglePin } from './pinViews';

const subscribe = (l: () => void) => {
  window.addEventListener('hashchange', l);
  return () => window.removeEventListener('hashchange', l);
};
const useHash = () => useSyncExternalStore(subscribe, () => window.location.hash);

export function PinButton() {
  const { t } = useTranslation();
  const { game, airline } = usePlayer();
  const pin = pinFor(useHash());
  if (!game || !airline || game.dismissed || !pin) return null;
  const pins = livePins(game);
  const on = pins.includes(pin);
  const full = !on && pins.length >= MAX_PINS;
  const label = t(on ? 'pins.remove' : full ? 'pins.full' : 'pins.add', { count: MAX_PINS });
  return (
    <button type="button" className={`helpbutton pinbutton${on ? ' pinbutton--on' : ''}`} aria-pressed={on} disabled={full} title={label} aria-label={label} onClick={() => togglePin(game, airline, pin)}>
      <Icon name="pin" size={16} />
    </button>
  );
}

function useViews() {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { game, airline } = usePlayer();
  const world = useEngineWorld();
  return { game, airline, views: game && airline && game.pins?.length ? pinViews(t, language, game, world, airline) : [] };
}

const Mark = ({ view, size }: { view: ReturnType<typeof useViews>['views'][number]; size: number }) =>
  view.colors ? <TailFin primary={view.colors.primary} secondary={view.colors.secondary} size={size} /> : <Icon name={view.icon} size={size} />;

/** The sidebar's pinned things, each with what matters about it. */
export function PinnedRail() {
  const { t } = useTranslation();
  const { game, airline, views } = useViews();
  const here = pinFor(useHash());
  if (!views.length || !game || !airline) return null;
  return (
    <div className="pinned" role="group" aria-label={t('pins.title')}>
      <span className="pinned__title">{t('pins.title')}</span>
      {views.map((v) => (
        <span key={v.pin} className="pinned__item">
          <a href={v.href} className="pinned__link" aria-current={v.pin === here ? 'page' : undefined} title={v.label}>
            <Mark view={v} size={16} />
            <span className="pinned__label">{v.label}</span>
            {v.value && <span className={`pinned__value mono ${v.tone ? `text--${v.tone}` : ''}`}>{v.value}</span>}
          </a>
          <button type="button" className="pinned__drop" aria-label={t('pins.removeNamed', { name: v.label })} title={t('pins.remove')} onClick={() => togglePin(game, airline, v.pin)}>
            ×
          </button>
        </span>
      ))}
    </div>
  );
}

/** The same as a strip (shown where there is no room in a sidebar). */
export function PinnedStrip() {
  const { t } = useTranslation();
  const { views } = useViews();
  if (!views.length) return null;
  return (
    <nav className="pinstrip" aria-label={t('pins.title')}>
      {views.map((v) => (
        <a key={v.pin} href={v.href} className="pinstrip__link">
          <Mark view={v} size={16} />
          {v.label}
          {v.value && <span className={`mono small ${v.tone ? `text--${v.tone}` : 'muted'}`}>{v.value}</span>}
        </a>
      ))}
    </nav>
  );
}
