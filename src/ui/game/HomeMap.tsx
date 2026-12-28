// The map on the start screen (2026-12-28): only your own airports, routes and aircraft, zoomed to your network.
// Turn-based games always stand at midnight, when hardly anything flies, so they show yesterday's flights as a replay
// (a day in about a minute, with the real delays and cancellations); other games show the aircraft where they are now.
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { distanceKm } from '../../engine/geo';
import type { Airline, GameState } from '../../engine/state';
import { MINUTES_PER_DAY, startOfDay, toDate } from '../../engine/time';
import { formatGameDate, formatNumber, formatZulu } from '../../i18n/format';
import { updateSettings, useSettings } from '../../settings/settings';
import { useResolvedTheme } from '../hooks/useApplyTheme';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useNetworkOverlay } from '../map/useNetworkOverlay';
import { WorldMap, type MapBounds } from '../map/WorldMap';
import { hrefFor } from '../navigation';
import { useEngineWorld, useGameWorld } from './useEngineWorld';

/** Game minutes per tick and ticks per second: a day takes 72 seconds. */
const STEP_MIN = 2;
const TICK_MS = 100;
/** The replay starts at 05:00 UTC, when the first wave leaves. */
const START_MIN = 5 * 60;
/** The view fits the nearest part of the network, so a few very long routes don't shrink the rest to a dot. */
const FIT_SHARE = 0.75;

export default function HomeMap({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const settings = useSettings();
  const theme = useResolvedTheme();
  const world = useGameWorld();
  const engineWorld = useEngineWorld();
  const calm = useMediaQuery('(prefers-reduced-motion: reduce)');
  const weekly = game.options.timeMode === 'weekly';

  const [minute, setMinute] = useState(START_MIN);
  const [paused, setPaused] = useState(false);
  const still = paused || calm;
  const flown = Object.values(game.routes).some((r) => r.airlineId === airline.id) && !!game.ops?.prev.some((f) => f.airlineId === airline.id);
  const replay = weekly && flown;
  useEffect(() => {
    if (!replay || still) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setMinute((m) => (m + STEP_MIN) % MINUTES_PER_DAY);
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [replay, still]);
  const at = replay ? startOfDay(game.time) - MINUTES_PER_DAY + (calm ? 10 * 60 : minute) : undefined;
  const overlay = useNetworkOverlay(game, engineWorld, settings.mapResults, at);

  // Your airports only: hub and bases big, destinations medium.
  const key = Object.values(game.routes)
    .filter((r) => r.airlineId === airline.id)
    .map((r) => `${r.originId}${r.destinationId}`)
    .join() + (airline.bases ?? []).map((b) => b.airportId).join();
  const airports = useMemo(() => {
    if (!world) return [];
    const stations = new Set([airline.hubId, ...(airline.bases ?? []).map((b) => b.airportId)]);
    const all = new Set(stations);
    for (const r of Object.values(game.routes)) if (r.airlineId === airline.id) all.add(r.originId).add(r.destinationId);
    return [...all].flatMap((id) => {
      const a = world.airportById.get(id);
      return a ? [{ ...a, size: stations.has(id) ? ('large' as const) : ('medium' as const) }] : [];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world, airline.id, airline.hubId, key]);

  const fit = useMemo((): MapBounds | undefined => {
    const hub = airports.find((a) => a.id === airline.hubId);
    if (!hub) return undefined;
    // Longitudes counted from the hub, so a network across the Pacific stays in one piece.
    const near = airports
      .map((a) => ({ km: distanceKm(hub, a), lat: a.lat, lon: hub.lon + ((((a.lon - hub.lon + 180) % 360) + 360) % 360) - 180 }))
      .sort((a, b) => a.km - b.km);
    const kept = near.slice(0, Math.max(4, Math.ceil(near.length * FIT_SHARE)));
    const lats = kept.map((a) => a.lat);
    const lons = kept.map((a) => a.lon);
    // A new airline has only its hub: show the region around it.
    const pad = kept.length < 2 ? 12 : 1;
    return [
      [Math.min(...lons) - pad, Math.max(-80, Math.min(...lats) - pad)],
      [Math.max(...lons) + pad, Math.min(82, Math.max(...lats) + pad)],
    ];
  }, [airports, airline.hubId]);

  if (!world || !fit) return <div className="homemap mapview"><div className="mapview__loading">{t('map.loading')}</div></div>;
  const inAir = overlay?.planes.features.length ?? 0;
  return (
    <div className="homemap mapview" role="region" aria-label={t('home.map')}>
      <WorldMap
        key={airline.id}
        overlay={overlay}
        airports={airports}
        basemap={world.basemap}
        selectedId={null}
        onSelect={(id) => {
          if (id) window.location.hash = hrefFor('map', { airport: id });
        }}
        onRoute={(id) => {
          window.location.hash = hrefFor('route', { id });
        }}
        focus={null}
        projection="mercator"
        theme={theme}
        initialZoom={3}
        embedded
        fit={fit}
      />
      <div className="homemap__top">
        <button type="button" className="map-button" aria-pressed={settings.mapResults} onClick={() => updateSettings({ mapResults: !settings.mapResults })}>
          {t('map.results')}
        </button>
        <a className="map-button homemap__open" href={hrefFor('map')}>
          {t('home.openMap')}
        </a>
      </div>
      <div className="homemap__foot small">
        {replay && !calm && (
          <button type="button" className="homemap__pause" aria-label={t(paused ? 'home.play' : 'home.pause')} title={t(paused ? 'home.play' : 'home.pause')} onClick={() => setPaused(!paused)}>
            {paused ? '▶' : 'II'}
          </button>
        )}
        <span>
          {at !== undefined && (
            <>
              {t('home.replay')}<span className="homemap__date">, {formatGameDate(settings.language, toDate(at), false)}</span> <span className="mono text--normal">{formatZulu(toDate(at))}</span> ·{' '}
            </>
          )}
          <span className="mono text--info">{formatNumber(settings.language, inAir)}</span> {t('map.legendAirborne')}
        </span>
        {settings.mapResults && (
          <span className="homemap__key">
            {(['good', 'thin', 'loss'] as const).map((k) => (
              <span key={k}>
                <span className={`res-line res-line--${k}`} /> {t(`map.result.${k}`)}
              </span>
            ))}
          </span>
        )}
      </div>
    </div>
  );
}
