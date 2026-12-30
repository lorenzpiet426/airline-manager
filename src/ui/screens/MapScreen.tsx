import { useEffect, useMemo, useRef, useState } from 'react';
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
import { stationsOf } from '../../engine/bases';
import { useMarketRows } from '../network/useMarketRows';
import { useKept } from '../components/ShortList';
import { DayBar, useDayClock } from '../map/DayBar';
import { nightShapes } from '../map/night';
import { planeNow } from '../map/planeNow';
import { PlanePanel } from '../map/PlanePanel';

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
  const clock = useDayClock(game, player?.id);
  const everything = useNetworkOverlay(game, engineWorld, settings.mapResults, clock.at);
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

  // Day and night at the moment shown (the real time without a game), in steps of a few minutes.
  const moment = clock.at ?? game?.time ?? fromDate(new Date());
  const nightAt = Math.floor(moment / 5) * 5;
  const night = useMemo(() => (settings.mapNight ? nightShapes(nightAt) : null), [settings.mapNight, nightAt]);

  // Demand from one of your stations.
  const stations = player ? stationsOf(player) : [];
  const [station, setStation] = useKept('map.station', player?.hubId ?? '');
  const from = stations.includes(station) ? station : (player?.hubId ?? null);
  const market = useMarketRows(game, engineWorld, player, settings.mapDemand && !shown ? from : null);
  const demand = useMemo((): FeatureCollection | null => {
    if (!settings.mapDemand || shown || !player) return null;
    const most = Math.max(1, ...(market ?? []).map((x) => x.m.travellers));
    return {
      type: 'FeatureCollection',
      features: (market ?? []).filter((x) => !x.closed).map((x) => ({ type: 'Feature', properties: { verdict: x.m.verdict, w: Math.sqrt(x.m.travellers / most), mine: x.routeId ? 1 : 0 }, geometry: { type: 'Point', coordinates: [x.to.lon, x.to.lat] } })),
    };
  }, [settings.mapDemand, shown, player?.id, market]); // eslint-disable-line react-hooks/exhaustive-deps

  // The aircraft you watch, and whether the map goes with it.
  const [planeId, setPlaneId] = useState<string | null>(null);
  const [follow, setFollow] = useState(true);
  const plane = planeId && game && player && game.aircraft[planeId]?.airlineId === player.id ? planeId : null;
  const planeAt = useMemo(() => (plane && game && engineWorld ? planeNow(game, engineWorld, plane, moment) : null), [plane, game, engineWorld, moment]);
  const flying = planeAt?.inAir ? planeAt.flight : undefined;
  const trail = useMemo((): FeatureCollection | null => {
    const a = flying && world?.airportById.get(flying.fromId);
    const b = flying && world?.airportById.get(flying.divertedTo ?? flying.toId);
    if (!a || !b || !planeAt) return null;
    const all = unwrap(greatCirclePoints(a, b, 50));
    const cut = Math.max(1, Math.round((planeAt.progress ?? 0) * (all.length - 1)));
    // The line ends exactly under the aircraft, on the same turn of the world.
    const lon = planeAt.lon + 360 * Math.round((all[cut]![0] - planeAt.lon) / 360);
    const here: [number, number] = [lon, planeAt.lat];
    const part = (name: string, coordinates: [number, number][]): Feature => ({ type: 'Feature', properties: { part: name }, geometry: { type: 'LineString', coordinates } });
    return { type: 'FeatureCollection', features: [part('flown', [...all.slice(0, cut), here]), part('ahead', [here, ...all.slice(cut + 1), all.at(-1)!])] };
  }, [flying, planeAt, world]);
  const pickPlane = (id: string) => {
    setSelectedId(null);
    setRouteId(null);
    setPlaneId(id);
    setFollow(true);
    // A replay slows down so the flight can be watched.
    if (clock.at !== undefined) clock.set({ speed: 0.5 });
  };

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
    setPlaneId(null);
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
  const wantedPlane = useRouteParam('plane');
  useEffect(() => {
    if (!wantedPlane || !game?.aircraft[wantedPlane]) return;
    pickPlane(wantedPlane);
    window.history.replaceState(null, '', hrefFor('map'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantedPlane, !game]);
  const pickRoute = (id: string) => {
    setPlaneId(null);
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
            night={night}
            demand={demand}
            followed={plane}
            trail={trail}
            camera={plane && follow && planeAt ? planeAt : null}
            {...(game && player ? { onPlane: pickPlane } : {})}
            onDrag={() => setFollow(false)}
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
            <Layers inGame={!!game} />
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

        <div className="mapview__stack">
          {!selected && !route && !plane && (
            <>
              {settings.mapResults && game && (
                <div className="mapview__key small">
                  {(['good', 'thin', 'loss'] as const).map((k) => (
                    <span key={k}>
                      <span className={`res-line res-line--${k}`} /> {t(`map.result.${k}`)}
                    </span>
                  ))}
                  <span className="muted">{t('map.resultWidth')}</span>
                </div>
              )}
              {demand && (
                <div className="mapview__key small">
                  {stations.length > 1 ? (
                    <select className="map-filters__select" aria-label={t('markets.from')} value={from ?? ''} onChange={(e) => setStation(e.target.value)}>
                      {stations.map((s) => (
                        <option key={s} value={s}>
                          {t('mapRoute.fromStation', { code: world?.airportById.get(s)?.iata ?? s })}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <b>{t('mapRoute.fromStation', { code: world?.airportById.get(from ?? '')?.iata ?? from })}</b>
                  )}
                  {market ? (
                    (['room', 'cheap', 'balanced', 'crowded', 'none'] as const).map((k) => (
                      <span key={k}>
                        <span className={`demand-dot demand-dot--${k}`} /> {t(`seatMarket.verdict.${k}`)}
                      </span>
                    ))
                  ) : (
                    <span className="muted">{t('markets.working')}</span>
                  )}
                  <span className="muted">{t('map.demandHint')}</span>
                </div>
              )}
              {weather && (
                <div className="mapview__key small">
                  {(['fog', 'snow', 'storm', 'wind', 'rain'] as const).map((k) => (
                    <span key={k}>
                      <span className={`wx-dot wx-dot--${k}`} /> {t(`weather.kind.${k}`)}
                    </span>
                  ))}
                </div>
              )}
              {world && (
                <div className="mapview__key small">
                  <span className="mapview__count">
                    <span className="mono">{formatNumber(settings.language, world.airports.length)}</span> {t('map.airportsCount')}
                  </span>
                  {overlay && overlay.routes.features.length > 0 && (
                    <span>
                      <span className="mono text--info">{ids ? t('mapFilter.of', { count: overlay.routes.features.length, all: filters.total }) : overlay.routes.features.length}</span> {t('map.legendRoutes')} · <span className="mono text--info">{overlay.planes.features.length}</span> {t('map.legendAirborne')}
                    </span>
                  )}
                </div>
              )}
            </>
          )}
          {game && !shown && <DayBar clock={clock} />}
        </div>

        {selected && (
          <AirportPanel airport={selected} country={world?.countries[selected.country]} onClose={() => setSelectedId(null)}>
            {game && player && engineWorld && <AirportActions game={game} world={engineWorld} airline={player} airportId={selected.id} onRoute={pickRoute} />}
          </AirportPanel>
        )}
        {plane && game && player && engineWorld && !selected && !route && (
          <PlanePanel game={game} world={engineWorld} airline={player} aircraftId={plane} at={moment} now={planeAt} follow={follow} onFollow={setFollow} onClose={() => setPlaneId(null)} bar={<DayBar clock={clock} />} />
        )}
        {route && player && game && !selected && (
          <RoutePanel game={game} world={engineWorld} airline={player} route={route} onClose={() => setRouteId(null)} onAirport={(id) => pickAirport(id)} />
        )}
      </div>
    </div>
  );
}

/** What the map shows on top of land and sea. */
function Layers({ inGame }: { inGame: boolean }) {
  const { t } = useTranslation();
  const s = useSettings();
  // Tapping anywhere else closes the menu.
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (box.current?.open && !box.current.contains(e.target as Node)) box.current.open = false;
    };
    document.addEventListener('pointerdown', close, true);
    return () => document.removeEventListener('pointerdown', close, true);
  }, []);
  const row = (label: string, on: boolean, change: () => void) => (
    <label className="map-layers__row">
      <input type="checkbox" checked={on} onChange={change} /> {label}
    </label>
  );
  return (
    <details ref={box} className="map-layers">
      <summary className="map-button">{t('map.layers')}</summary>
      <div className="map-layers__list">
        {inGame && row(t('map.demand'), s.mapDemand, () => updateSettings({ mapDemand: !s.mapDemand, ...(!s.mapDemand ? { mapResults: false } : {}) }))}
        {inGame && row(t('map.resultsLayer'), s.mapResults, () => updateSettings({ mapResults: !s.mapResults, ...(!s.mapResults ? { mapDemand: false } : {}) }))}
        {row(t('map.night'), s.mapNight, () => updateSettings({ mapNight: !s.mapNight }))}
        {row(t('weather.mapLayer'), s.mapWeather, () => updateSettings({ mapWeather: !s.mapWeather }))}
        {row(t('map.globe'), s.mapProjection === 'globe', () => updateSettings({ mapProjection: s.mapProjection === 'globe' ? 'mercator' : 'globe' }))}
      </div>
    </details>
  );
}
