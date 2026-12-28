// What an airport means for your airline (2026-12-22), shown in the map's airport panel: your routes there, or the
// market from your hub and bases with the airlines already flying it, and a button to open a route.
import { useTranslation } from 'react-i18next';
import { competitorsOn, market } from '../../engine/economics';
import { distanceKm } from '../../engine/geo';
import type { Airline, GameState } from '../../engine/state';
import type { EngineWorld } from '../../engine/world';
import { formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { loadOn, seatMarket, withLoad } from '../../engine/seatMarket';
import { hrefFor } from '../navigation';
import { SeatMarketBar } from '../network/SeatMarketBar';

export function AirportActions({ game, world, airline, airportId, onRoute }: { game: GameState; world: EngineWorld; airline: Airline; airportId: string; onRoute: (id: string) => void }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const code = (id: string) => world.airportById.get(id)?.iata ?? id;
  const stations = [airline.hubId, ...(airline.bases ?? []).map((b) => b.airportId)];
  const mine = Object.values(game.routes).filter((r) => r.airlineId === airline.id && (r.destinationId === airportId || r.originId === airportId));
  const here = world.airportById.get(airportId);
  const n = (v: number) => formatNumber(language, v);
  return (
    <section className="airport-actions">
      <span className="field__label">{t('mapRoute.forYou', { airline: airline.name })}</span>
      {stations.includes(airportId) && <p className="small text--info">{t(airportId === airline.hubId ? 'mapRoute.yourHub' : 'mapRoute.yourBase', { count: mine.length })}</p>}
      {mine.length > 0 && !stations.includes(airportId) && (
        <ul className="plain-list small">
          {mine.map((r) => (
            <li key={r.id}>
              <button type="button" className="linklike" onClick={() => onRoute(r.id)}>
                {airline.iata} {r.flightNumber} {code(r.originId)}–{code(r.destinationId)}
              </button>
            </li>
          ))}
        </ul>
      )}
      {here &&
        !stations.includes(airportId) &&
        stations
          .filter((s) => !mine.some((r) => r.originId === s && r.destinationId === airportId))
          .slice(0, 3)
          .map((s) => {
            const from = world.airportById.get(s);
            if (!from) return null;
            const m = market(world, from, here);
            const rivals = competitorsOn(world, from, here, m, game.ai) ?? [];
            const flights = rivals.reduce((x, c) => x + c.weekly, 0);
            return (
              <div key={s} className="airport-actions__from">
                <dl className="facts facts--compact">
                  <dt>{t('mapRoute.fromStation', { code: code(s) })}</dt>
                  <dd className="mono">{n(Math.round(distanceKm(from, here)))} km</dd>
                  <dt>{t('network.market')}</dt>
                  <dd className="mono">{t('network.marketValue', { pax: n(Math.round(m.annualPax / 1000) * 1000) })}</dd>
                  <dt>{t('network.competition')}</dt>
                  <dd className="small">
                    {rivals.length === 0
                      ? t('network.noCompetition')
                      : t('mapRoute.rivals', { count: rivals.length, flights: Math.round(flights), names: rivals.slice(0, 3).map((c) => c.name).join(', ') })}
                  </dd>
                </dl>
                <SeatMarketBar m={withLoad(seatMarket(game, world, airline.id, from, here), loadOn(game, world, airline, from, here))} world={world} compact />
                <a className="button button--primary button--small" href={hrefFor('network', { open: airportId, from: s })}>
                  {t('mapRoute.open', { from: code(s), to: code(airportId) })}
                </a>
              </div>
            );
          })}
    </section>
  );
}
