// The founders' start-up plans side by side (2026-12-28): the first big decision of a new game, so each plan says in
// plain words what you would fly, where, for how much, and what it should earn. The full decision memo (the other
// heads' options show it too) is one tap away.
import { Fragment, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { getAircraftType } from '../../data/aircraft';
import { cityOf } from '../../data/cityNames';
import type { ProposalOption } from '../../engine/state';
import { toDate } from '../../engine/time';
import { formatGameDate, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { useGameWorld } from '../game/useEngineWorld';

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function StartupPlan({ o, pick, only, twin, money, memo, choose }: { o: ProposalOption; pick: boolean; /** There is no other plan to compare it with. */ only: boolean; /** Another plan has the same strategy: the name says how the aircraft come. */ twin: boolean; money: (usd: number) => string; memo: ReactNode; choose: ReactNode }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const world = useGameWorld();
  if (o.command.type !== 'StartupPlan') return null;
  const items = o.command.payload.items;
  // "2 × 737-800 (leased)": by type and by how they come.
  const planes = new Map<string, { type: string; how: 'lease' | 'buy'; count: number }>();
  for (const i of items) {
    const type = i.typeId ? getAircraftType(i.typeId).name : '';
    const key = `${type}|${i.how}`;
    planes.set(key, { type, how: i.how, count: (planes.get(key)?.count ?? 0) + 1 });
  }
  const routes = items.flatMap((i) =>
    (i.plan.destinations ?? []).map((id, n) => ({ id, weekly: i.plan.frequencies?.[n], fare: i.plan.fares?.[n] ?? 1, season: i.plan.seasons?.[n] ?? null })),
  );
  const fares = [...new Set(routes.map((r) => Math.round((r.fare - 1) * 100)))];
  const forecast = o.forecastUsd ?? 0;
  const q = o.params;
  return (
    <div className={`option startup${pick ? ' option--pick' : ''}${o.unavailable ? ' option--off' : ''}`}>
      <div className="option__head">
        <strong className="startup__name">{q.strategy ? t(`mgmt.strategy.${q.strategy}`) : o.id.toUpperCase()}{twin && o.memo.facts.how ? ` · ${t(`mgmt.how.${o.memo.facts.how}`)}` : ''}</strong>
        {pick && !only && <span className="chip">{t('mgmt.pick')}</span>}
      </div>
      {q.strategy && <p className="small muted">{sentence(t(`startup.hint.${q.strategy}`, { defaultValue: t(`mgmt.strategyHint.${q.strategy}`) }))}</p>}
      <p>
        <strong className={`mono startup__result ${forecast >= 0 ? 'text--normal' : 'text--warning'}`}>
          {forecast >= 0 ? '+' : ''}
          {money(forecast)}
        </strong>{' '}
        <span className="small muted">{t('startup.perWeek')}</span>
      </p>
      <dl className="facts">
        <dt>{t('startup.aircraft')}</dt>
        <dd>
          {[...planes.values()].map((p) => (
            <div key={`${p.type}${p.how}`}>{t(`startup.${p.how}`, { count: p.count, type: p.type })}</div>
          ))}
        </dd>
        <dt>{t('startup.cash')}</dt>
        <dd>{t('startup.cashNow', { now: money(o.memo.cashNowUsd), left: money(Number(o.memo.facts.cashAfterUsd ?? 0)) })}</dd>
        <dt>{t('startup.first')}</dt>
        <dd>{formatGameDate(language, toDate(o.memo.startAt), false)}</dd>
      </dl>
      <div>
        <span className="field__label">{t('startup.routes', { count: routes.length })}</span>
        <ul className="plain-list startup__routes small">
          {routes.map((r) => {
            const a = world?.airportById.get(r.id);
            return (
              <li key={r.id}>
                <span className="mono startup__code">{a?.iata ?? r.id}</span>
                <span className="startup__city">
                  {a ? cityOf(a.iata, a.city) : ''}
                  {r.season && <span className="muted"> · {t(`startup.${r.season}`)}</span>}
                </span>
                {r.weekly !== undefined && <span className="mono muted">{t('startup.weekly', { count: r.weekly })}</span>}
              </li>
            );
          })}
        </ul>
        <p className="small muted">
          {fares.length === 1 ? t(fares[0]! < 0 ? 'startup.fareBelow' : 'startup.fareMarket', { pct: formatNumber(language, Math.abs(fares[0]!)) }) : t('startup.fareMixed', { pct: formatNumber(language, Math.abs(Math.min(...fares))) })}
        </p>
      </div>
      {q.charters ? <p className="small">{t('mgmt.proposal.startupCharters', { charters: q.charters })}</p> : null}
      {q.stop && q.stop !== 'offers' && pick ? <p className="small muted">{t(`mgmt.proposal.startupStop.${q.stop}`)}</p> : null}
      <details>
        <summary className="small">{t('mgmt.allFigures')}</summary>
        <Fragment>{memo}</Fragment>
      </details>
      {choose}
    </div>
  );
}
