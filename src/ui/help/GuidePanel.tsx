import { useEffect, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { Airline, GameState } from '../../engine/state';
import type { EngineWorld } from '../../engine/world';
import { formatMoney } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { usePlayer } from '../game/usePlayer';
import { hrefFor, useRoute } from '../navigation';
import { firstSteps, firstStepsDone, guideByDefault, weekOf, weeklyRoutine, type GuideLink } from './guide';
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

/** The guide on the Ops screen: first steps for a new airline, then the weekly routine. */
export function GuidePanel({ game, world, airline }: { game: GameState; world: EngineWorld | null; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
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
        <ol className="guide__steps">
          {steps.map((s) => {
            const isCurrent = s === current;
            return (
              <li key={s.id} className={`guide__step${s.done ? ' guide__step--done' : ''}${isCurrent ? ' guide__step--current' : ''}`}>
                <span className="guide__mark" aria-hidden="true">
                  {s.done ? '✓' : isCurrent ? '▶' : '·'}
                </span>
                <div className="guide__body">
                  <span className="guide__title">{t(`guide.step.${s.id}.title`)}</span>
                  {isCurrent && (
                    <>
                      <p className="guide__text">
                        <RichText text={t(`guide.step.${s.id}.text`)} />
                      </p>
                      <p className="guide__why">
                        <RichText text={t(`guide.step.${s.id}.why`)} />
                      </p>
                      <button type="button" className="button button--primary button--small" onClick={() => showMe(s)}>
                        {t('guide.showMe')}
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
        <div className="guide__foot">
          <span className="muted small">{t('guide.firstFoot')}</span>
          {hide}
        </div>
      </Panel>
    );
  }

  const items = weeklyRoutine(game, world, airline);
  const opened = g.week === weekOf(game.time) ? (g.opened ?? []) : [];
  const idOf = (it: GuideLink) => (it.query ? `${it.route}?${new URLSearchParams(it.query)}` : it.route);
  const needing = items.filter((it) => it.needs).length;
  const money = (v: number) => formatMoney(language, { amount: v, currency: airline.currency }, false);
  return (
    <Panel title={t('guide.routineTitle', { count: needing })} code="WEEKLY" className="panel--wide guide">
      <p className="muted small">{t('guide.routineIntro')}</p>
      <ul className="guide__routine">
        {items.map((it) => {
          const checked = opened.includes(idOf(it));
          const params = it.id === 'result' ? { value: money(Number(it.params.value)) } : it.params;
          return (
            <li key={it.id} className={`guide__item${it.needs ? ' guide__item--needs' : ''}`}>
              <span className={`dot dot--${it.needs ? 'caution' : 'normal'}`} aria-hidden="true" />
              <div className="guide__body">
                <span className="guide__title">
                  <RichText text={t(`guide.routine.${it.id}.${it.needs ? 'needs' : 'ok'}`, params)} />
                </span>
                {it.needs && (
                  <span className="guide__hint">
                    <RichText text={t(`guide.routine.${it.id}.hint`)} />
                  </span>
                )}
              </div>
              {checked ? (
                <span className="guide__checked">{t('guide.checked')}</span>
              ) : (
                <button type="button" className="button button--small" onClick={() => showMe(it)}>
                  {t('guide.look')}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <div className="guide__foot">
        <span className="muted small">{t('guide.routineFoot')}</span>
        {hide}
      </div>
    </Panel>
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
 * Mounted once in the app: records which screens you open (first steps and the routine's ticks) and runs the "Show me"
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
  const query = hash.split('?')[1] ?? '';
  useEffect(() => {
    highlightSoon();
  }, [hash]);
  // Recorded when you open a screen (not on every tick of the clock): the time is the game time at that moment.
  useEffect(() => {
    if (key) markOpened(key, route, query, time, weekOf(time));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, hash, game ? weekOf(time) : 0]);
  return null;
}
