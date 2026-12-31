import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BILATERAL } from '../../data/trafficRights';
import type { Airport } from '../../data/types';
import type { Airline, GameState } from '../../engine/state';
import { toDate } from '../../engine/time';
import {
  bilateralView,
  designationFor,
  designationsOf,
  legRights,
  routeLegs,
  type BilateralView,
  type LegRights,
} from '../../engine/trafficRights';
import type { EngineWorld } from '../../engine/world';
import { sendCommand } from '../../game/store';
import { countryName, formatGameDate, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { Note } from '../components/Note';

const DAY = 1440;

function useNames() {
  const { language } = useSettings();
  return {
    language,
    country: (c: string) => countryName(language, c, c),
    date: (time: number) => formatGameDate(language, toDate(time), false),
    day: (iso: string) => formatGameDate(language, new Date(`${iso}T00:00:00Z`), false),
    n: (x: number) => formatNumber(language, Math.round(x * 10) / 10),
  };
}

/** One line about the agreement a leg flies under. */
function AgreementText({ r }: { r: LegRights }) {
  const { t } = useTranslation();
  const f = useNames();
  if (r.kind === 'domestic') return <>{t('rights.kind.domestic')}</>;
  if (r.kind === 'singleMarket') return <>{t('rights.kind.singleMarket')}</>;
  if (r.kind === 'openSkies') {
    return <>{t(`rights.agreement.${r.agreement}`, { side: f.country(r.side), other: f.country(r.other), date: r.since ? f.day(r.since) : '' })}{r.freedom === 5 && ` · ${t('rights.fifth')}`}{r.freedom === 7 && ` · ${t('rights.seventh')}`}</>;
  }
  return <>{t('rights.kind.bilateral', { side: f.country(r.side), other: f.country(r.other) })}</>;
}

/** The bilateral agreement's limits and who uses them. */
function BilateralFacts({ v }: { v: BilateralView }) {
  const { t } = useTranslation();
  const f = useNames();
  const names = v.holders.slice(0, 4).map((h) => `${h.name} ${f.n(h.weekly)}`).join(', ');
  return (
    <>
      {t('rights.limits', { cap: f.n(v.cap), designations: Number.isFinite(v.designations) ? v.designations : t('rights.anyNumber') })}{' '}
      {v.holders.length ? t('rights.holders', { names }) : t('rights.noHolders')}{' '}
      {t('rights.yours', { allowed: f.n(v.allowed), used: f.n(v.used) })}
    </>
  );
}

/** Route planner: may this route fly, and under which agreement (Phase 12.1)? */
export function RightsNote({ game, world, airline, from, to, viaId, freight }: { game: GameState; world: EngineWorld; airline: Airline; from: Airport; to: Airport; viaId?: string; freight?: boolean }) {
  const { t } = useTranslation();
  const f = useNames();
  const [busy, setBusy] = useState(false);
  const legs = routeLegs(world, from.id, to.id, viaId);
  return (
    <div className="rights-note small">
      {legs.map(([a, b, fromStation]) => {
        const r = legRights(game, world, airline, a, b, { fromStation, ...(freight && { freight: true }) });
        const label = legs.length > 1 ? `${a.iata ?? a.id}–${b.iata ?? b.id}: ` : '';
        if (!('error' in r)) {
          const v = r.kind === 'bilateral' ? bilateralView(game, world, airline, r.side, r.other) : null;
          return (
            <p key={a.id + b.id} className="muted">
              <strong>{t('rights.title')}:</strong> {label}
              <AgreementText r={r} />
              {v && (
                <>
                  {' '}
                  <BilateralFacts v={v} />
                </>
              )}
            </p>
          );
        }
        const need = r.error === 'noDesignation' || r.error === 'designationPending' ? designationFor(game, world, airline, a, b) : null;
        const v = need ? bilateralView(game, world, airline, need.side, need.other) : null;
        const d = v?.designation;
        const full = v ? v.holders.length >= v.designations : false;
        const retryAt = d?.status === 'refused' ? d.at + BILATERAL.retryDays * DAY : 0;
        const apply = async () => {
          if (!need) return;
          setBusy(true);
          await sendCommand({ type: 'ApplyDesignation', airlineId: airline.id, payload: need });
          setBusy(false);
        };
        return (
          <div key={a.id + b.id} className="notice notice--planned">
            <p>
              <strong>{t('rights.title')}:</strong> {label}
              {t(`errors.${r.error}`)}
            </p>
            {v && (
              <p className="muted">
                {t('rights.kind.bilateral', { side: f.country(v.side), other: f.country(v.other) })}: <BilateralFacts v={v} />
              </p>
            )}
            {r.error === 'designationPending' && d?.decideAt && <p>{t('rights.pending', { date: f.date(d.at), answer: f.date(d.decideAt) })}</p>}
            {r.error === 'noDesignation' && v && d?.status === 'refused' && retryAt > game.time && <p>{t('rights.refusedRetry', { date: f.date(d.at), retry: f.date(retryAt) })}</p>}
            {r.error === 'noDesignation' && v && full && <p>{t('rights.full', { n: v.designations, side: f.country(v.side) })}</p>}
            {r.error === 'noDesignation' && v && !full && !(retryAt > game.time) && (
              <button type="button" className="button button--small" disabled={busy} onClick={() => void apply()}>
                {t('rights.apply', { side: f.country(v.side) })}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Network → Rights: the airline's designations and the agreements its routes fly under (Phase 12.1). */
export function RightsView({ game, world, airline }: { game: GameState; world: EngineWorld; airline: Airline }) {
  const { t } = useTranslation();
  const f = useNames();
  const views = useMemo(() => designationsOf(game, world, airline), [game, world, airline]);
  const byAgreement = useMemo(() => {
    const out = new Map<string, { r: LegRights; routes: string[] }>();
    for (const route of Object.values(game.routes)) {
      if (route.airlineId !== airline.id || route.charter) continue;
      for (const [a, b, fromStation] of routeLegs(world, route.originId, route.destinationId, route.freight?.viaId)) {
        const r = legRights(game, world, airline, a, b, { fromStation, ...(route.freight && { freight: true }) });
        if ('error' in r) continue;
        const k = r.kind === 'domestic' || r.kind === 'singleMarket' ? r.kind : `${r.agreement}|${r.side}|${r.other}`;
        const e = out.get(k) ?? { r, routes: [] };
        e.routes.push(`${a.iata ?? a.id}–${b.iata ?? b.id}`);
        out.set(k, e);
      }
    }
    return [...out.values()].sort((x, y) => y.routes.length - x.routes.length);
  }, [game, world, airline]);

  return (
    <>
      <Panel title={t('rights.title')}>
        <Note>{t('rights.intro')}</Note>
        {views.length === 0 ? (
          <p className="muted">{t('rights.none')}</p>
        ) : (
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>{t('rights.col.agreement')}</th>
                  <th>{t('rights.col.status')}</th>
                  <th className="num">{t('rights.col.used')}</th>
                  <th>{t('rights.col.others')}</th>
                </tr>
              </thead>
              <tbody>
                {views.map((v) => {
                  const d = v.designation!;
                  return (
                    <tr key={`${v.side}|${v.other}`}>
                      <td>
                        {f.country(v.side)} – {f.country(v.other)}
                      </td>
                      <td>
                        <span className={`chip chip--${d.status === 'granted' ? 'normal' : d.status === 'pending' ? 'planned' : 'caution'}`}>{t(`rights.status.${d.status}`)}</span>{' '}
                        <span className="muted small">
                          {d.status === 'pending' && d.decideAt ? t('rights.answerBy', { date: f.date(d.decideAt) }) : f.date(d.at)}
                          {d.historic !== undefined && ` · ${t('rights.historic')}`}
                        </span>
                      </td>
                      <td className="num mono">
                        {f.n(v.used)} / {f.n(v.allowed)}
                      </td>
                      <td className="small">{v.holders.slice(0, 3).map((h) => `${h.name} ${f.n(h.weekly)}`).join(', ') || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <Panel title={t('rights.networkTitle')}>
        {byAgreement.length === 0 ? (
          <p className="muted">{t('rights.noRoutes')}</p>
        ) : (
          <ul className="plain-list">
            {byAgreement.map(({ r, routes }) => (
              <li key={`${r.agreement}|${r.side}|${r.other}`}>
                <AgreementText r={r} /> <span className="muted small">({routes.length}: {routes.slice(0, 8).join(', ')}{routes.length > 8 ? ' …' : ''})</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
