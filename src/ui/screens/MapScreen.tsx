import { useEffect, useMemo, useState } from 'react';
import type { Feature, FeatureCollection, LineString } from 'geojson';
import { greatCirclePoints } from '../../engine/geo';
import { hrefFor, useRouteParam } from '../navigation';
import { useRealAirlines } from '../game/useEngineWorld';
import { airlineName } from '../game/airlineName';
import { unwrap } from '../map/useNetworkOverlay';
import { useTranslation } from 'react-i18next';
import { useGameWorld } from '../game/useEngineWorld';
import { updateSettings, useSettings } from '../../settings/settings';
import { useResolvedTheme } from '../hooks/useApplyTheme';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { WorldMap, type MapFocus } from '../map/WorldMap';
import { AirportPanel } from '../map/AirportPanel';
import { AirportActions } from '../map/AirportActions';
import { RoutePanel } from '../map/RoutePanel';
import { usePlayer } from '../game/usePlayer';
import { AirportSearch } from '../map/AirportSearch';
import { formatNumber } from '../../i18n/format';
import { useGame } from '../../game/store';
import { useEngineWorld } from '../game/useEngineWorld';
import { useNetworkOverlay } from '../map/useNetworkOverlay';
import { MapFilters, RouteTip, useMapFilters } from '../map/MapFilters';
import { globeBounds, networkBounds, ownAirports } from '../map/networkArea';
import { mainKind, weatherOn } from '../../engine/weather';
import { fromDate, startOfDay } from '../../engine/time';

const EMPTY_LINES: FeatureCollection<LineString> = { type: 'FeatureCollection', features: [] };
const EMPTY_POINTS: FeatureCollection<import('geojson').Point> = { type: 'FeatureCollection', features: [] };

export default function MapScreen() {
  const { t } = useTranslation();
  const world = useGameWorld();
  const settings = useSettings();
  const theme = useResolvedTheme();
  const isWide = useMediaQuery('(min-width: 768px)');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const game = useGame();
  const { airline: player } = usePlayer();
  const engineWorld = useEngineWorld();
  const everything = useNetworkOverlay(game, engineWorld, settings.mapResults);
  // Only the routes the filters leave, with the aircraft flying them.
  const filters = useMapFilters(game, engineWorld, player);
  const { ids } = filters;
  const lines = useMemo((): FeatureCollection<LineString> | undefined => (ids && everything ? { type: 'FeatureCollection', features: everything.routes.features.filter((f) => ids.has(String(f.properties!.id))) } : everything?.routes), [everything?.routes, ids]); // eslint-disable-line react-hooks/exhaustive-deps
  const ownOverlay = useMemo(
    () => (everything && lines && ids ? { ...everything, routes: lines, planes: { ...everything.planes, features: everything.planes.features.filter((f) => ids.has(String(f.properties!.route))) } } : everything),
    [everything, lines, ids],
  );
  // "Show network on the map" from an airline page: #/map?airline=AUA
  const shownId = useRouteParam('airline');
  const real = useRealAirlines();
  const shown = shownId ? real?.byId.get(shownId) : undefined;
  const otherRoutes = useMemo((): FeatureCollection<LineString> | undefined => {
    if (!shown || !real || !world) return undefined;
    const features: Feature<LineString>[] = real.routesOf(shown.id).flatMap((r) => {
      const a = world.airportById.get(r.a);
      const b = world.airportById.get(r.b);
      return a && b
        ? [{ type: 'Feature', properties: { color: shown.colors.primary }, geometry: { type: 'LineString', coordinates: unwrap(greatCirclePoints(a, b, 150)) } }]
        : [];
    });
    return { type: 'FeatureCollection', features };
  }, [shown, real, world]);
  const overlay = useMemo(
    () =>
      otherRoutes
        ? { routes: ownOverlay?.routes ?? EMPTY_LINES, planes: ownOverlay?.planes ?? EMPTY_POINTS, color: ownOverlay?.color ?? '#ffffff', otherRoutes }
        : ownOverlay,
    [ownOverlay, otherRoutes],
  );

  // Today's weather (game day, or the real day without a game) at large and medium airports.
  const wxDay = startOfDay(game?.time ?? fromDate(new Date()));
  const weather = useMemo((): FeatureCollection | null => {
    if (!settings.mapWeather || !world) return null;
    const features: Feature[] = [];
    for (const a of world.airports) {
      if (a.size === 'small') continue;
      const w = weatherOn(a, wxDay);
      const kind = mainKind(w);
      if (kind && w[kind] > 0.15) features.push({ type: 'Feature', properties: { kind, sev: w[kind] }, geometry: { type: 'Point', coordinates: [a.lon, a.lat] } });
    }
    return { type: 'FeatureCollection', features };
  }, [settings.mapWeather, world, wxDay]);

  const selected = selectedId && world ? world.airportById.get(selectedId) : undefined;
  // Whose airports carry their codes: another airline's when its network is shown, else yours (as filtered).
  const week = game && player ? game.finance[player.id]?.history.at(-1) : undefined;
  const drawn = lines?.features.length ?? 0;
  const own = useMemo((): Map<string, number> | undefined => {
    if (shown && real) {
      const n = new Map<string, number>();
      for (const r of real.routesOf(shown.id)) for (const id of [r.a, r.b]) n.set(id, (n.get(id) ?? 0) + 1);
      return n.size ? n : undefined;
    }
    return game && player && drawn ? ownAirports(game, player, ids) : undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, real, player?.id, ids, drawn, week]);
  // A filter moves the map to what is left.
  const fit = useMemo(() => {
    const hub = player && world?.airportById.get(player.hubId);
    if (!hub || !ids?.size || !own || shown) return undefined;
    const box = networkBounds(hub, [...own.keys()].flatMap((id) => world!.airportById.get(id) ?? []), 1);
    return settings.mapProjection === 'globe' ? globeBounds(hub, box) : box;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, world, shown]);
  const [routeId, setRouteId] = useState<string | null>(null);
  const route = routeId && game && player ? game.routes[routeId] : undefined;
  const pickAirport = (id: string | null) => {
    setRouteId(null);
    setSelectedId(id);
  };
  // From the quick search: #/map?airport=LEMD
  const wantedAirport = useRouteParam('airport');
  useEffect(() => {
    const a = wantedAirport ? world?.airportById.get(wantedAirport) : undefined;
    if (!a) return;
    setRouteId(null);
    setSelectedId(a.id);
    setFocus((f) => ({ lon: a.lon, lat: a.lat, seq: (f?.seq ?? 0) + 1 }));
    // Done: searching for the same airport again must open it again.
    window.history.replaceState(null, '', hrefFor('map'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantedAirport, !world]);
  const pickRoute = (id: string) => {
    setSelectedId(null);
    setRouteId(id);
  };

  return (
    <div className="screen screen--map">
      <div className="mapview">
        {world ? (
          <WorldMap
            overlay={overlay}
            weather={weather}
            airports={world.airports}
            basemap={world.basemap}
            selectedId={selectedId}
            onSelect={pickAirport}
            onRoute={game && player ? pickRoute : undefined}
            focus={focus}
            projection={settings.mapProjection}
            theme={theme}
            initialZoom={isWide ? 3.2 : 2.6}
            {...(fit ? { fit } : {})}
            {...(own ? { own } : {})}
            highlight={routeId ?? (selectedId && lines?.features.some((f) => f.properties!.a === selectedId || f.properties!.b === selectedId) ? selectedId : null)}
            {...(game && player && !shown ? { routeTip: (id: string) => <RouteTip game={game} world={engineWorld} airline={player} id={id} /> } : {})}
          />
        ) : (
          <div className="mapview__loading">{t('map.loading')}</div>
        )}

        {world && (
          <div className="mapview__toolbar">
            <AirportSearch
              world={world}
              onPick={(a) => {
                pickAirport(a.id);
                setFocus((f) => ({ lon: a.lon, lat: a.lat, seq: (f?.seq ?? 0) + 1 }));
              }}
            />
            <button
              type="button"
              className="map-button"
              onClick={() => updateSettings({ mapProjection: settings.mapProjection === 'globe' ? 'mercator' : 'globe' })}
              aria-pressed={settings.mapProjection === 'globe'}
              title={t('map.globe')}
            >
              {t('map.globe')}
            </button>
            <button
              type="button"
              className="map-button"
              onClick={() => updateSettings({ mapWeather: !settings.mapWeather })}
              aria-pressed={settings.mapWeather}
              title={t('weather.mapLayer')}
            >
              {t('weather.mapLayer')}
            </button>
            {game && (
              <button
                type="button"
                className="map-button"
                onClick={() => updateSettings({ mapResults: !settings.mapResults })}
                aria-pressed={settings.mapResults}
                title={t('map.results')}
              >
                {t('map.results')}
              </button>
            )}
            {game && !shown && <MapFilters s={filters} code={(id) => world.airportById.get(id)?.iata ?? id} />}
          </div>
        )}

        {shown && (
          <div className="mapview__shown">
            <span className="mapview__swatch" style={{ background: shown.colors.primary }} />
            <span>{t('map.showing', { name: airlineName(t, settings.language, shown.name), count: real?.routesOf(shown.id).length ?? 0 })}</span>
            <a href={hrefFor('map')} className="muted small">
              {t('common.close')}
            </a>
          </div>
        )}

        {settings.mapResults && game && !selected && !route && (
          <div className="mapview__wxlegend mapview__reslegend small">
            {(['good', 'thin', 'loss'] as const).map((k) => (
              <span key={k}>
                <span className={`res-line res-line--${k}`} /> {t(`map.result.${k}`)}
              </span>
            ))}
            <span className="muted">{t('map.resultWidth')}</span>
          </div>
        )}

        {weather && !selected && !route && (
          <div className="mapview__wxlegend small">
            {(['fog', 'snow', 'storm', 'wind', 'rain'] as const).map((k) => (
              <span key={k}>
                <span className={`wx-dot wx-dot--${k}`} /> {t(`weather.kind.${k}`)}
              </span>
            ))}
          </div>
        )}

        {world && !selected && !route && (
          <div className="mapview__legend">
            <span className="mapview__count"><span className="mono">{formatNumber(settings.language, world.airports.length)}</span> {t('map.airportsCount')}{overlay && overlay.routes.features.length > 0 && ' · '}</span>
            {overlay && overlay.routes.features.length > 0 && (
              <>
                <span className="mono text--info">{ids ? t('mapFilter.of', { count: overlay.routes.features.length, all: filters.total }) : overlay.routes.features.length}</span> {t('map.legendRoutes')} ·{' '}
                <span className="mono text--info">{overlay.planes.features.length}</span> {t('map.legendAirborne')}
              </>
            )}
          </div>
        )}

        {selected && (
          <AirportPanel airport={selected} country={world?.countries[selected.country]} onClose={() => setSelectedId(null)}>
            {game && player && engineWorld && <AirportActions game={game} world={engineWorld} airline={player} airportId={selected.id} onRoute={pickRoute} />}
          </AirportPanel>
        )}
        {route && player && game && !selected && (
          <RoutePanel game={game} world={engineWorld} airline={player} route={route} onClose={() => setRouteId(null)} onAirport={(id) => pickAirport(id)} />
        )}
      </div>
    </div>
  );
}
