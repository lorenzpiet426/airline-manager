import { useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { setActiveAirline } from '../../game/store';
import { useSettings } from '../../settings/settings';
import { Icon } from '../components/Icon';
import { useEngineWorld } from '../game/useEngineWorld';
import { usePlayer } from '../game/usePlayer';
import { buildEntries } from './entries';
import { prepare, search, type SearchEntry } from './searchIndex';

/** What was opened from the search lately (while the app is open), newest first. */
let recent: string[] = [];
const START = ['screen:losing', 'screen:idle', 'screen:lease', 'screen:fares', 'screen:crews', 'screen:finance', 'screen:map', 'screen:settings'];

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/** The search button in the top bar; Ctrl/Cmd + K or "/" opens it from anywhere. */
export function SearchButton({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
      if ((e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
        e.preventDefault();
        setOpen(true);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  return (
    <>
      <button type="button" className={`searchbutton${compact ? ' searchbutton--round' : ''}`} onClick={() => setOpen(true)} aria-label={t('search.button')} title={t('search.button')}>
        <Icon name="search" size={16} />
        {!compact && (
          <>
            <span className="searchbutton__label">{t('search.title')}</span>
            <kbd>{isMac ? '⌘K' : 'Ctrl K'}</kbd>
          </>
        )}
      </button>
      {open && createPortal(<SearchDialog onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

function SearchDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const live = usePlayer();
  // The game as it was when the search opened: a running clock must not rebuild the list every tick.
  const [{ game, airline }] = useState(live);
  const world = useEngineWorld();
  const worldReady = !!world;
  const index = useMemo(
    () => prepare(buildEntries({ t, language, game, airline, world })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, language, game, airline, worldReady],
  );
  const [query, setQuery] = useState('');
  const wanted = useDeferredValue(query);
  const [at, setAt] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const before = useRef(document.activeElement);

  const { hits, more, heading } = useMemo(() => {
    if (wanted.trim()) return { ...search(index, wanted), heading: null };
    const byKey = new Map(index.map((p) => [p.entry.key, p.entry]));
    const pick = (keys: string[]) => keys.flatMap((k) => byKey.get(k) ?? []);
    const last = pick(recent);
    return last.length ? { hits: last, more: 0, heading: t('search.recent') } : { hits: pick(START), more: 0, heading: t('search.start') };
  }, [index, wanted, t]);

  useEffect(() => setAt(0), [wanted]);
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [at]);
  // Closing gives the keyboard back to where it was.
  useEffect(() => {
    const el = before.current;
    return () => (el instanceof HTMLElement ? el.focus({ preventScroll: true }) : undefined);
  }, []);

  const go = (e: SearchEntry | undefined) => {
    if (!e) return;
    recent = [e.key, ...recent.filter((k) => k !== e.key)].slice(0, 8);
    if (e.airlineId && e.airlineId !== airline?.id) setActiveAirline(e.airlineId);
    onClose();
    window.location.hash = e.href;
  };

  const onKey = (e: ReactKeyboardEvent) => {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'ArrowDown' && hits.length) setAt((at + 1) % hits.length);
    else if (e.key === 'ArrowUp' && hits.length) setAt((at + hits.length - 1) % hits.length);
    // With the text just typed, in case the list is still catching up.
    else if (e.key === 'Enter') go(query === wanted ? hits[at] : search(index, query).hits[0]);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div className="search" role="presentation" onClick={onClose}>
      <div className="search__box" role="dialog" aria-modal="true" aria-label={t('search.title')} onClick={(e) => e.stopPropagation()} onKeyDown={onKey}>
        <div className="search__top">
          <Icon name="search" size={18} />
          <input
            autoFocus
            className="search__input"
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="search-hits"
            aria-activedescendant={hits[at] ? `search-hit-${at}` : undefined}
            aria-label={t('search.button')}
            placeholder={t('search.placeholder')}
            value={query}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="go"
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="button" className="button button--small" onClick={onClose}>
            {t('help.close')}
          </button>
        </div>
        {heading && <p className="search__heading">{heading}</p>}
        <ul ref={list} id="search-hits" className="search__list" role="listbox" aria-label={heading ?? t('search.results')}>
          {hits.map((e, i) => (
            <li key={e.key} id={`search-hit-${i}`} role="option" aria-selected={i === at} className="search__hit" onMouseMove={() => i !== at && setAt(i)} onClick={() => go(e)}>
              <Icon name={e.icon} size={18} />
              <span>
                <span className="search__title">{e.title}</span>
                {e.sub && <span className="search__sub">{e.sub}</span>}
              </span>
              <span className="search__kind">{t(`search.kind.${e.kind}`)}</span>
            </li>
          ))}
        </ul>
        {wanted.trim() && !hits.length && <p className="search__note">{t('search.none', { query: wanted.trim() })}</p>}
        {more > 0 && <p className="search__note">{t('search.more', { count: more })}</p>}
        <p className="search__note search__hint">{t('search.hint')}</p>
      </div>
    </div>
  );
}
