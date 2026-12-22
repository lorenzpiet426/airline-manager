// Routes at a glance (2026-12-22): last week's result of every route (revenue minus its flying costs) as bars from
// best to worst, with its load factor next to it, so losing and half-empty routes stand out at once.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Airline, GameState, Route } from '../../engine/state';
import { formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { DivergingBars, ShareBar } from '../charts/Bars';
import { Panel } from '../components/Panel';

const SHOWN = 8;

export function RoutesGlance({ game, airline, routes, code }: { game: GameState; airline: Airline; routes: Route[]; code: (id: string) => string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const [all, setAll] = useState(false);
  const week = game.finance[airline.id]?.history.at(-1);
  if (!week) return null;
  const rows = routes
    .map((r) => ({ r, s: week.routes[r.id] }))
    .filter((x) => x.s)
    .map(({ r, s }) => ({ r, result: s!.revenue - s!.directCosts, lf: s!.seats > 0 ? s!.pax / s!.seats : 0 }))
    .sort((a, b) => b.result - a.result);
  if (rows.length < 2) return null;
  const long = rows.length > SHOWN * 2 && !all;
  const shown = long ? [...rows.slice(0, SHOWN), ...rows.slice(-SHOWN)] : rows;
  const losing = rows.filter((x) => x.result < 0).length;
  const money = (n: number) => formatMoney(language, { amount: Math.round(n), currency: airline.currency });
  return (
    <Panel title={t('charts.routesTitle')} code="RTE" className="panel--wide">
      <p className="small muted">{t('charts.routesIntro', { count: rows.length, losing })}</p>
      <DivergingBars
        label={t('charts.routesTitle')}
        rows={shown.map((x, i) => ({
          key: x.r.id,
          label: (
            <span className="mono">
              {long && i === SHOWN && <span className="muted">⋯ </span>}
              {airline.iata} {x.r.flightNumber} {code(x.r.originId ?? airline.hubId)}–{code(x.r.destinationId)}
            </span>
          ),
          value: x.result,
          text: money(x.result),
          extra: <ShareBar share={x.lf} text={`${formatNumber(language, x.lf * 100)} %`} />,
        }))}
      />
      {rows.length > SHOWN * 2 && (
        <button type="button" className="button button--small" onClick={() => setAll(!all)}>
          {all ? t('charts.routesFewer') : t('charts.routesAll', { count: rows.length })}
        </button>
      )}
      <p className="small muted">{t('charts.routesNote')}</p>
    </Panel>
  );
}
