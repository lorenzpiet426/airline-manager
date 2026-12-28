import { useEffect, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { Airline, GameState } from '../../engine/state';
import { Panel } from '../components/Panel';
import { getAircraftType } from '../../data/aircraft';
import { toDate } from '../../engine/time';
import { formatGameDate } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { useGameWorld } from '../game/useEngineWorld';
import { usePlayer } from '../game/usePlayer';
import { hrefFor, useRoute } from '../navigation';
import { firstSteps, firstStepsDone, guideByDefault, type GuideLink } from './guide';
import { guideKey, markOpened, setGuideOn, setPendingTarget, takePendingTarget, useGuide } from './guideStore';
import { RichText } from './Term';

/** Opens a screen and highlights the element the guide points at. */
function showMe(link: GuideLink) {
  setPendingTarget(link.target ?? null);
  const href = hrefFor(link.route, link.query);
  if (window.location.hash === href) highlightSoon();
  else window.location.hash = href;
}

/** The guide's key for the airline in view. */
export const useGuideKey = (game: GameState | null, airline: Airline | null): string | null =>
  game && airline ? guideKey(game.seed, airline.id) : null;

/** Whether the guide is shown in this game (the player's choice, else on for start-ups). */
export function useGuideOn(game: GameState | null, airline: Airline | null): boolean {
  const key = useGuideKey(game, airline);
  const g = useGuide(key);
  if (!game || !airline) return false;
  return g.on ?? guideByDefault(game, airline);
}

/** The guide on the Ops screen: first steps for a new airline, then nothing (the to-do list takes over). */
export function GuidePanel({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const key = guideKey(game.seed, airline.id);
  const g = useGuide(key);
  const on = g.on ?? guideByDefault(game, airline);
  if (!on) return null;

  const steps = firstSteps(game, airline, g.seen);
  const hide = (
    <button type="button" className="button button--small" onClick={() => setGuideOn(key, false)}>
      {t('guide.hide')}
    </button>
  );

  if (!firstStepsDone(steps)) {
    const current = steps.find((s) => !s.done)!;
    const done = steps.filter((s) => s.done).length;
    return (
      <Panel title={t('guide.firstTitle', { done, total: steps.length })} code="GUIDE" className="panel--wide guide">
        {/* One line for the way ahead, the current step in full (2026-12-28: eight lines pushed the map and the to-do
            list off the screen). */}
        <ol className="guide__way" aria-label={t('guide.way')}>
          {steps.map((s) => (
            <li key={s.id} className={`guide__dot${s.done ? ' guide__dot--done' : ''}${s === current ? ' guide__dot--current' : ''}`} aria-current={s === current ? 'step' : undefined}>
              <span aria-hidden="true">{s.done ? '✓' : s === current ? '▶' : '○'}</span> {t(`guide.short.${s.id}`)}
            </li>
          ))}
        </ol>
        <div className="guide__now">
          <strong className="guide__title">{t(`guide.step.${current.id}.title`)}</strong>
          <p className="guide__text">
            <RichText text={t(`guide.step.${current.id}.text`)} />
          </p>
          {current.id === 'arrive' && <Coming game={game} airline={airline} />}
          <p className="guide__why">
            <RichText text={t(`guide.step.${current.id}.why`)} />
          </p>
        </div>
        <div className="guide__foot">
          <button type="button" className="button button--primary button--small" onClick={() => showMe(current)}>
            {t('guide.showMe')}
          </button>
          {hide}
        </div>
      </Panel>
    );
  }

  return null;
}

/** What is on its way: each aircraft with the routes it opens, and the crews in training. */
function Coming({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const world = useGameWorld();
  const code = (id: string) => world?.airportById.get(id)?.iata ?? id;
  const planes = Object.values(game.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'delivering');
  const crews = Object.values(airline.crew?.stations ?? {}).flatMap((s) => s.pipeline);
  const people = new Map<number, { pilots: number; cabin: number }>();
  for (const b of crews) {
    const day = people.get(b.readyAt) ?? { pilots: 0, cabin: 0 };
    if (b.role === 'cabin') day.cabin += b.count;
    else day.pilots += b.count;
    people.set(b.readyAt, day);
  }
  const rows = [
    ...planes.map((a) => ({
      at: a.deliveryAt,
      key: a.id,
      text: t(a.plan?.destinations?.length ? 'guide.coming.planeRoutes' : 'guide.coming.plane', { type: getAircraftType(a.typeId).name, registration: a.registration, routes: (a.plan?.destinations ?? []).map(code).join(', ') }),
    })),
    ...[...people].map(([at, n]) => ({
      at,
      key: `crew${at}`,
      text: [n.pilots ? t('guide.coming.pilots', { count: n.pilots }) : '', n.cabin ? t('guide.coming.cabin', { count: n.cabin }) : ''].filter(Boolean).join(', '),
    })),
  ].sort((x, y) => x.at - y.at);
  if (!rows.length) return null;
  return (
    <ul className="plain-list guide__coming">
      {rows.slice(0, 7).map((r) => (
        <li key={r.key}>
          <span className="mono muted">{formatGameDate(language, toDate(r.at), false)}</span> <span>{r.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** Pulses the element "Show me" pointed at, once it is on screen (waits up to 3 s for the screen to render). */
function highlightSoon() {
  const target = takePendingTarget();
  if (!target) return;
  const started = Date.now();
  const tryFind = () => {
    const el = [...document.querySelectorAll<HTMLElement>(`[data-guide="${target}"]`)].find((e) => e.offsetParent !== null);
    if (el) {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      el.classList.add('guide-pulse');
      window.setTimeout(() => el.classList.remove('guide-pulse'), 4000);
    } else if (Date.now() - started < 3000) window.setTimeout(tryFind, 150);
  };
  window.setTimeout(tryFind, 100);
}

/**
 * Mounted once in the app: records which screens you open (for the first steps) and runs the "Show me"
 * highlight after a screen change.
 */
export function GuideTracker() {
  const route = useRoute();
  const { game, airline } = usePlayer();
  const key = useGuideKey(game, airline);
  const time = game?.time ?? 0;
  const hash = useSyncExternalStore(
    (l) => {
      window.addEventListener('hashchange', l);
      return () => window.removeEventListener('hashchange', l);
    },
    () => window.location.hash,
  );
  useEffect(() => {
    highlightSoon();
  }, [hash]);
  // Recorded when you open a screen (not on every tick of the clock): the time is the game time at that moment.
  useEffect(() => {
    if (key) markOpened(key, route, time);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, hash]);
  return null;
}
