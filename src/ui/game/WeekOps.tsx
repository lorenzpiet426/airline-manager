// Turn-based games (2026-12-19): the last seven days' operation and what is coming in the next seven, so the Ops
// screen answers "how did the week go?" instead of showing yesterday.
import { useTranslation } from 'react-i18next';
import type { Airline, GameState } from '../../engine/state';
import { toDate } from '../../engine/time';
import { weekAhead, weekOps } from '../../engine/weekOps';
import type { EngineWorld } from '../../engine/world';
import { formatNumber, localeFor } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { hrefFor } from '../navigation';
import { routeCode } from './opsSummary';

export function WeekOpsPanel({ game, world, airline }: { game: GameState; world: EngineWorld; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const w = weekOps(game, airline.id);
  const num = (v: number) => formatNumber(language, v);
  const pct = (v: number) => `${formatNumber(language, v * 100)} %`;
  const day = (time: number) => toDate(time).toLocaleDateString(localeFor(language), { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const route = (id: string) => {
    const r = game.routes[id];
    return r ? routeCode(world, r) : id;
  };
  if (!w) {
    return (
      <Panel title={t('weekOps.title')} code="7D" className="panel--wide">
        <p className="muted small">{t('weekOps.none')}</p>
      </Panel>
    );
  }
  const share = w.flown ? w.onTime / w.flown : 0;
  return (
    <Panel title={t('weekOps.title')} code="7D" className="panel--wide">
      <p className="small muted">{t('weekOps.period', { from: day(w.from), to: day(w.until - 1), count: w.days })}</p>
      <div className="key-numbers">
        <div className="key-numbers__cell">
          <span className="key-numbers__label">{t('weekOps.flights')}</span>
          <span className="key-numbers__value mono">{num(w.flown)}</span>
        </div>
        <div className="key-numbers__cell">
          <span className="key-numbers__label">{t('weekOps.onTime')}</span>
          <span className={`key-numbers__value mono ${share < 0.72 ? 'text--caution' : 'text--normal'}`}>{pct(share)}</span>
        </div>
        <div className="key-numbers__cell">
          <span className="key-numbers__label">{t('weekOps.cancelled')}</span>
          <span className={`key-numbers__value mono ${w.cancelled ? 'text--warning' : ''}`}>{num(w.cancelled)}</span>
        </div>
        <div className="key-numbers__cell">
          <span className="key-numbers__label">{t('weekOps.pax')}</span>
          <span className="key-numbers__value mono">{num(w.pax)}</span>
        </div>
      </div>
      <dl className="facts facts--compact">
        <dt>{t('weekOps.delayed')}</dt>
        <dd className="mono">
          {num(w.delayed)}
          {w.avgLate > 0 && <span className="muted small"> · {t('weekOps.avgLate', { min: Math.round(w.avgLate) })}</span>}
        </dd>
        {w.diverted > 0 && (
          <>
            <dt>{t('weekOps.diverted')}</dt>
            <dd className="mono">{num(w.diverted)}</dd>
          </>
        )}
        {w.causes.length > 0 && (
          <>
            <dt>{t('weekOps.causes')}</dt>
            <dd>
              {w.causes
                .slice(0, 3)
                .map(([cause, min]) => `${t(`board.cause.${cause}`)} ${formatNumber(language, (min / w.causes.reduce((n, [, m]) => n + m, 0)) * 100)} %`)
                .join(' · ')}
            </dd>
          </>
        )}
        {w.reasons.length > 0 && (
          <>
            <dt>{t('weekOps.reasons')}</dt>
            <dd>{w.reasons.map(([reason, n]) => `${t(`board.reason.${reason}`)} ${num(n)}`).join(' · ')}</dd>
          </>
        )}
        {w.lateRoutes.length > 0 && (
          <>
            <dt>{t('weekOps.lateRoutes')}</dt>
            <dd className="mono">
              {w.lateRoutes.map((r, i) => (
                <span key={r.routeId}>
                  {i > 0 && ' · '}
                  <a href={hrefFor('route', { id: r.routeId })}>{route(r.routeId)}</a> {pct(r.onTime / r.flights)}
                </span>
              ))}
            </dd>
          </>
        )}
        {w.cancelRoutes.length > 0 && (
          <>
            <dt>{t('weekOps.cancelRoutes')}</dt>
            <dd className="mono">
              {w.cancelRoutes.map((r, i) => (
                <span key={r.routeId}>
                  {i > 0 && ' · '}
                  <a href={hrefFor('route', { id: r.routeId })}>{route(r.routeId)}</a> {num(r.cancelled)}
                </span>
              ))}
            </dd>
          </>
        )}
      </dl>
      <p className="small muted">{t('weekOps.note')}</p>
    </Panel>
  );
}

/** The next seven days: things the player may want to prepare for before pressing "End week". */
export function WeekAheadPanel({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const items = weekAhead(game, airline.id, 7);
  const day = (time: number) => toDate(time).toLocaleDateString(localeFor(language), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  return (
    <Panel title={t('weekOps.aheadTitle')} code="NEXT" className="panel--wide">
      {items.length === 0 ? (
        <p className="muted small">{t('weekOps.aheadNone')}</p>
      ) : (
        <ul className="plain-list">
          {items.map((x, i) => (
            <li key={`${x.key}${i}`} className="small">
              <span className="mono">{day(x.at)}</span> ·{' '}
              {x.key === 'dates' ? [Number(x.params.extras) ? t('special.extras', { count: Number(x.params.extras) }) : '', Number(x.params.rests) ? t('special.rests', { count: Number(x.params.rests) }) : ''].filter(Boolean).join(', ') : t(`weekOps.ahead.${x.key}`, {
                ...x.params,
                ...(x.params.kind ? { kind: t(`charter.kind.${x.params.kind}`) } : {}),
                ...(x.params.group ? { group: t(`overview.group.${x.params.group}`) } : {}),
                count: Number(x.params.count ?? 0),
              })}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
