// Tap one of your route lines on the map (2026-12-22): the route's key facts, last week's figures, its 13-week trend and
// who else flies it, with links to change it or see its flights.
import { useTranslation } from 'react-i18next';
import { getAircraftType } from '../../data/aircraft';
import { conditionsOf, flightsNow } from '../../engine/worldEvents';
import { NormalFlights } from '../network/NormalFlights';
import { competitorsOn } from '../../engine/economics';
import type { EngineWorld } from '../../engine/world';
import { distanceKm } from '../../engine/geo';
import { pairsOfRoute } from '../../engine/schedule';
import type { Airline, GameState, Route } from '../../engine/state';
import { formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { airlineName } from '../game/airlineName';
import { hrefFor } from '../navigation';
import { lfClass } from '../network/lfClass';
import { SeatMarketBar, useSeatMarket } from '../network/SeatMarketBar';
import { RouteTrend } from '../network/RouteTrend';
import { Note } from '../components/Note';

export function RoutePanel({ game, world, airline, route, onClose, onAirport }: { game: GameState; world: EngineWorld | null; airline: Airline; route: Route; onClose: () => void; onAirport: (id: string) => void }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const from = world?.airportById.get(route.originId);
  const to = world?.airportById.get(route.destinationId);
  const history = game.finance[airline.id]?.history ?? [];
  const st = history.at(-1)?.routes[route.id];
  const pairs = pairsOfRoute(game, route.id);
  const types = [...new Set(pairs.map((p) => game.aircraft[p.aircraftId]?.typeId).filter((x): x is string => !!x))].map((id) => getAircraftType(id).name);
  const weekly = pairs.reduce((n, p) => n + countDays(p.days), 0);
  const result = st ? st.revenue - st.directCosts : null;
  const lf = st && st.seats > 0 ? st.pax / st.seats : null;
  const rivals = world && from && to ? (competitorsOn(world, from, to, undefined, game.ai) ?? []).map((c) => ({ ...c, ...flightsNow(conditionsOf(game, world), from, to, c) })).sort((a, b) => b.weekly - a.weekly) : [];
  const plain = !route.freight && !route.charter;
  const seats = useSeatMarket(game, world, airline, plain ? from : undefined, plain ? to : undefined);
  const money = (n: number) => formatMoney(language, { amount: Math.round(n), currency: airline.currency });
  const code = (id: string) => world?.airportById.get(id)?.iata ?? id;

  return (
    <aside className="airport-panel" aria-label={`${code(route.originId)}–${code(route.destinationId)}`}>
      <header className="airport-panel__header">
        <div className="airport-panel__codes">
          <span className="airport-panel__iata">
            {code(route.originId)} ⇄ {code(route.destinationId)}
          </span>
          <span className="airport-panel__icao mono">
            {airline.iata} {route.flightNumber}
          </span>
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label={t('common.close')}>
          ×
        </button>
      </header>
      <p className="muted">
        {from?.city} – {to?.city}
      </p>
      <dl className="facts facts--compact">
        {from && to && (
          <>
            <dt>{t('network.distance')}</dt>
            <dd className="mono">{formatNumber(language, Math.round(distanceKm(from, to)))} km</dd>
          </>
        )}
        <dt>{t('mapRoute.flights')}</dt>
        <dd className="mono">{t('network.perWeek', { count: weekly })}</dd>
        {types.length > 0 && (
          <>
            <dt>{t('mapRoute.aircraft')}</dt>
            <dd>{types.join(', ')}</dd>
          </>
        )}
        {st ? (
          <>
            <dt>{t('network.lastWeekPax')}</dt>
            <dd className="mono">
              {formatNumber(language, Math.round(st.pax))}
              {lf !== null && <span className={lfClass(lf)}> · {formatNumber(language, lf * 100)} %</span>}
            </dd>
            {st.transfer ? (
              <>
                <dt>{t('mapRoute.connecting')}</dt>
                <dd className="mono">{formatNumber(language, Math.round(st.transfer))}</dd>
              </>
            ) : null}
            <dt>{t('network.revenue')}</dt>
            <dd className="mono">{money(st.revenue)}</dd>
            <dt>{t('network.lastWeekResult')}</dt>
            <dd className={`mono ${result! >= 0 ? 'text--normal' : 'text--warning'}`}>{money(result!)}</dd>
          </>
        ) : (
          <>
            <dt>{t('network.lastWeekPax')}</dt>
            <dd className="muted">{t('network.noDataYet')}</dd>
          </>
        )}
      </dl>
      <RouteTrend history={history} routeId={route.id} currency={airline.currency} />
      {seats && world && <SeatMarketBar m={seats} world={world} compact />}
      <span className="field__label">{t('network.competition')}</span>
      {rivals.length === 0 ? (
        <Note>{t('network.noCompetition')}</Note>
      ) : (
        <ul className="plain-list small">
          {rivals.slice(0, 6).map((c) => (
            <li key={c.airlineId}>
              <a href={hrefFor('airlines', { id: c.airlineId })}>{airlineName(t, language, c.name)}</a> <span className="mono muted">{t('network.perWeek', { count: Math.round(c.weekly) })}</span> <NormalFlights normally={c.normally} />
            </li>
          ))}
        </ul>
      )}
      <div className="toolbar-row">
        <a className="button button--primary" href={hrefFor('route', { id: route.id })}>
          {t('detail.openPage', { name: `${code(route.originId)}–${code(route.destinationId)}` })}
        </a>
        <a className="button" href={hrefFor('network', { edit: route.id })}>
          {t('network.edit')}
        </a>
        <button type="button" className="button" onClick={() => onAirport(route.destinationId)}>
          {t('mapRoute.airport', { code: code(route.destinationId) })}
        </button>
      </div>
    </aside>
  );
}

const countDays = (mask: number) => {
  let n = 0;
  for (let m = mask; m; m &= m - 1) n++;
  return n;
};
