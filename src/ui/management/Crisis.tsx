// The crisis on the Management screen (2026-12-25): how many people travel against normal times, the plan in force with
// what rests because of it, and the button to end it early.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CRISIS } from '../../data/crisis';
import type { Airline, CrisisState, GameState } from '../../engine/state';
import type { EngineWorld } from '../../engine/world';
import { rivalFlightsShare } from '../../engine/worldEvents';
import { toDate } from '../../engine/time';
import { headsOf } from '../../engine/managers';
import { sendCommand } from '../../game/store';
import { formatGameDate } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { hrefFor } from '../navigation';
import { Panel } from '../components/Panel';
import { Note } from '../components/Note';

export function CrisisPanel({ game, world, airline }: { game: GameState; world: EngineWorld; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const [ask, setAsk] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const c = airline.crisis;
  if (!c) return null;
  const date = (at: number) => formatGameDate(language, toDate(at), false);
  const pct = (x: number) => Math.round(x * 100);
  const now = c.index.at(-1)?.[1] ?? 1;
  const plan = c.plan;
  const rivals = rivalFlightsShare(game, world, airline.id);
  const waiting = airline.mgmt?.proposals.some((p) => p.kind === 'crisisPlan');
  const h = headsOf(game, airline);
  const end = async () => {
    const r = await sendCommand({ type: 'ReturnFromCrisis', airlineId: airline.id, payload: { aircraft: [], end: true } });
    setError(r.ok ? null : r.error);
    setAsk(false);
  };
  return (
    <Panel title={t('crisis.title')} className="panel--wide">
      <p className="small">
        {t(plan ? `crisis.why.${c.cause}` : waiting ? `crisis.waitingFor.${c.cause}` : `crisis.watch.${c.cause}`, { drop: 100 - pct(now) })} <span className="muted">{t('crisis.since', { date: date(c.since) })}</span>
      </p>
      {!plan && !(h.finance ?? h.network ?? h.fleet ?? h.revenue) && <p className="small text--caution">{t('crisis.nobody')}</p>}
      <dl className="facts">
        <dt>{t('crisis.index')}</dt>
        <dd>
          <span className={`mono ${now >= CRISIS.overIndex ? 'text--normal' : now > CRISIS.planIndex ? 'text--caution' : 'text--warning'}`}>{t('crisis.ofNormal', { pct: pct(now) })}</span>{' '}
          <span className="small muted">({t('crisis.lowest', { pct: pct(c.low) })})</span>
        </dd>
        {rivals < 0.995 && (
          <>
            <dt>{t('crisis.rivals')}</dt>
            <dd className="mono">{t('crisis.ofNormal', { pct: pct(rivals) })}</dd>
          </>
        )}
        {plan && (
          <>
            <dt>{t('crisis.plan')}</dt>
            <dd>
              {t(`crisis.level.${plan.level}`)}{' '}
              <span className="small muted">({plan.start > game.time ? t('crisis.from', { date: date(plan.start) }) : t('crisis.sinceShort', { date: date(plan.start) })})</span>
            </dd>
            <dt>{t('crisis.cut')}</dt>
            <dd className="mono">{t('crisis.ofBefore', { cut: plan.cut, before: plan.before })}</dd>
            <dt>{t('crisis.parked')}</dt>
            <dd>
              {plan.parked.length
                ? plan.parked.map((x, i) => (
                    <span key={x.aircraftId}>
                      {i > 0 && ', '}
                      <a className="mono" href={hrefFor('plane', { id: x.aircraftId })}>
                        {game.aircraft[x.aircraftId]?.registration ?? '—'}
                      </a>
                    </span>
                  ))
                : '0'}
            </dd>
          </>
        )}
      </dl>
      <IndexLine c={c} />
      {plan && (
        <>
          <Note>{t('crisis.frozen')}</Note>
          <div className="toolbar-row">
            {ask ? (
              <>
                <span className="small">{t('crisis.endAsk')}</span>
                <button type="button" className="button button--small button--primary" onClick={() => void end()}>
                  {t('crisis.endYes')}
                </button>
                <button type="button" className="button button--small" onClick={() => setAsk(false)}>
                  {t('crisis.endNo')}
                </button>
              </>
            ) : (
              <button type="button" className="button button--small" onClick={() => setAsk(true)}>
                {t('crisis.end')}
              </button>
            )}
          </div>
          {error && <p className="small notice--error">{t(`errors.${error}`)}</p>}
        </>
      )}
    </Panel>
  );
}

/** Travellers week by week; the dashed line is normal times. */
function IndexLine({ c }: { c: CrisisState }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const levels = c.index.map(([, v]) => v);
  // A steady level needs no chart: the figure above says it.
  if (c.index.length < 3 || Math.max(...levels) - Math.min(...levels) < 0.01) return null;
  const W = 300;
  const H = 70;
  const low = Math.min(0.8, c.low - 0.05);
  const x = (i: number) => (i / (c.index.length - 1)) * W;
  const y = (v: number) => H - ((Math.min(1.05, v) - low) / (1.05 - low)) * H;
  return (
    <figure className="conf-line">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={t('crisis.chart')}>
        <line x1="0" x2={W} y1={y(1)} y2={y(1)} className="conf-line__warn" />
        <path d={c.index.map(([, v], i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join(' ')} className="conf-line__path" vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption className="small muted">
        {t('crisis.chart')} · {formatGameDate(language, toDate(c.index[0]![0]), false)} – {formatGameDate(language, toDate(c.index.at(-1)![0]), false)}
      </figcaption>
    </figure>
  );
}
