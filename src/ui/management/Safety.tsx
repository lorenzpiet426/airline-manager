// Safety and compliance (2026-12-24): the safety level and what moves it, the authority's audit, measures and events; and
// the fuel-saving way of flying on the page of flight operations.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MEASURES, SAFETY } from '../../data/safety';
import type { Command, CommandError } from '../../engine/commands';
import { fixCostUsd, flyingCostUsd, flyingFactor, measureCostUsd, running, safetyFactors, safetyTarget } from '../../engine/safety';
import type { Airline, GameState } from '../../engine/state';
import { toDate } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { sendCommand } from '../../game/store';
import { formatGameDate, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { DivergingBars } from '../charts/Bars';
import { Panel } from '../components/Panel';
import { Sparkline } from '../game/Dashboard';
import { RichText } from '../help/Term';

function useRun() {
  const [error, setError] = useState<CommandError | null>(null);
  return { error, run: (c: Command) => void sendCommand(c).then((r) => setError(r.ok ? null : r.error)) };
}
const tone = (level: number) => (level < 55 ? 'text--warning' : level < 66 ? 'text--caution' : 'text--normal');

export function SafetyPanel({ game, world, airline, fmt }: { game: GameState; world: EngineWorld; airline: Airline; fmt: (usd: number) => string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { error, run } = useRun();
  const [hover, setHover] = useState<number | null>(null);
  const s = airline.safety;
  const date = (at: number) => formatGameDate(language, toDate(at), false);
  if (!s) return <Panel title={t('safety.title')} code="SAFE"><p className="small muted">{t('safety.soon')}</p></Panel>;
  const factors = safetyFactors(game, world, airline);
  const target = Math.round(safetyTarget(factors));
  const f = s.findings;
  return (
    <Panel title={t('safety.title')} code="SAFE" className="panel--wide">
      <p className="small muted">
        <RichText text={t('safety.intro')} />
      </p>
      <p>
        <span className={`dept-figure__value mono ${tone(s.level)}`}>{Math.round(s.level)}</span> <span className="small muted">/ 100 · {t(Math.abs(target - s.level) < 1 ? 'safety.steady' : 'safety.heading', { target })}</span>
      </p>
      {s.months.length > 1 && <Sparkline values={s.months.map((m) => m.level)} hover={hover} onHover={setHover} />}
      {hover !== null && s.months[hover] && <p className="small muted mono">{date(s.months[hover]!.start)}: {Math.round(s.months[hover]!.level)}</p>}
      {factors.length > 0 && (
        <>
          <p className="field__label">{t('safety.factors', { usual: SAFETY.usual })}</p>
          <div className="safety-factors">
            <DivergingBars label={t('safety.title')} rows={factors.map((x) => ({ key: x.key, label: t(`safety.factor.${x.key}`), value: x.points, text: `${x.points > 0 ? '+' : '−'}${formatNumber(language, Math.abs(x.points), 1)}` }))} />
          </div>
        </>
      )}
      <p className="field__label">{t('safety.audit')}</p>
      {f ? (
        <div className="notice notice--error">
          <p className="small">{t('safety.findings', { count: f.count, date: date(f.due), late: fmt(fixCostUsd(game, airline, f.count) * SAFETY.audit.lateFactor) })}</p>
          <button type="button" className="button button--small button--primary" onClick={() => run({ type: 'CloseFindings', airlineId: airline.id, payload: {} })}>
            {t('safety.fix', { cost: fmt(fixCostUsd(game, airline, f.count)) })}
          </button>
        </div>
      ) : (
        <p className="small">
          {s.lastAudit && `${t('safety.lastAudit', { date: date(s.lastAudit.at), count: s.lastAudit.count })} `}
          {t('safety.nextAudit', { date: date(s.nextAudit) })}
        </p>
      )}
      <p className="field__label">{t('safety.measures')}</p>
      <ul className="safety-list">
        {MEASURES.map((m) => (
          <li key={m}>
            <span className="small">
              <strong>{t(`safety.measure.${m}.name`)}</strong>: {t(`safety.measure.${m}.does`)}
            </span>
            {running(s, m, game.time) ? (
              <span className="chip chip--normal">{t('safety.until', { date: date(s.measures[m]!) })}</span>
            ) : (
              <button type="button" className="button button--small" onClick={() => run({ type: 'SafetyMeasure', airlineId: airline.id, payload: { measure: m } })}>
                {t('safety.start', { cost: fmt(measureCostUsd(game, airline, m)) })}
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="field__label">{t('safety.events')}</p>
      {s.log.length === 0 ? <p className="small muted">{t('safety.noEvents')}</p> : (
        <ul className="small career-events">
          {[...s.log].reverse().slice(0, 8).map((e, i) => (
            <li key={i}>
              <span className="mono muted">{date(e.at)}</span>{' · '}<span className="mono">{e.registration}</span>: {t(`safety.event.${e.kind}`)} ({t('safety.hours', { count: e.hours })})
            </li>
          ))}
        </ul>
      )}
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </Panel>
  );
}

export function FlyingPanel({ game, airline, fmt }: { game: GameState; airline: Airline; fmt: (usd: number) => string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { error, run } = useRun();
  return (
    <Panel title={t('flying.title')} code="FUEL">
      <p className="small">{t('flying.does')}</p>
      {airline.efficientFlying !== undefined ? (
        <p className="small text--normal">{t('flying.runs', { date: formatGameDate(language, toDate(airline.efficientFlying), false), pct: formatNumber(language, (1 - flyingFactor(airline)) * 100, 1) })}</p>
      ) : (
        <button type="button" className="button button--small" onClick={() => run({ type: 'EfficientFlying', airlineId: airline.id, payload: {} })}>
          {t('flying.start', { cost: fmt(flyingCostUsd(game, airline)) })}
        </button>
      )}
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </Panel>
  );
}
