// The world map. MapLibre draws it on the graphics card (WebGL), so it stays smooth
// with thousands of airports now and thousands of moving aircraft later.
// Coastlines and borders come from Natural Earth (public domain) and are bundled with
// the game, so the map works offline. Only label fonts are fetched from OpenFreeMap (then cached).
import { hrefFor } from '../navigation';
import { useTranslation } from 'react-i18next';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as maplibregl from 'maplibre-gl';
import type { GeoJSONSource } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import type { FeatureCollection, LineString, Point } from 'geojson';
import { airportsGeoJson, applyThemeColors, baseStyle, EMPTY, LABEL_ZOOM, QUIET_LABEL_ZOOM, routeOpacity } from './mapStyle';
import type { Airport } from '../../data/types';
import type { Basemap } from '../../data/world';
import type { MapProjection } from '../../settings/settings';
import type { ResolvedTheme } from '../hooks/useApplyTheme';

export interface MapFocus {
  lon: number;
  lat: number;
  /** Change this number to fly to the same place again. */
  seq: number;
}

/** Your network on the map: route lines and the aircraft currently in the air. */
export interface MapOverlay {
  routes: FeatureCollection<LineString>;
  planes: FeatureCollection<Point>;
  /** Livery main colour for the aircraft symbols. */
  color: string;
  /** Another airline's network to show (lines with a "color" property), if any. */
  otherRoutes?: FeatureCollection<LineString>;
}

/** South-west and north-east corner. */
export type MapBounds = [[number, number], [number, number]];

interface Props {
  overlay: MapOverlay | null;
  /** Today's weather patches (or null when the layer is off). */
  weather?: FeatureCollection | null;
  airports: Airport[];
  basemap: Basemap;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  focus: MapFocus | null;
  projection: MapProjection;
  theme: ResolvedTheme;
  initialZoom: number;
  /** Zoom to fly to an airport at (default 6); no room is kept for a docked panel when set. */
  focusZoom?: number;
  /** One of your route lines was tapped (2026-12-22). */
  onRoute?: (routeId: string) => void;
  /** Part of a page (the start screen): plain scrolling moves the page, not the map. */
  embedded?: boolean;
  /** The area to show; the map moves when it changes. */
  fit?: MapBounds;
  /** Airports that matter here with their weight: their codes always show, all others step back. */
  own?: ReadonlyMap<string, number>;
  /** A route, or an airport whose routes stand out while the others fade. */
  highlight?: string | null;
  /** Where the sun is down (2026-12-30). */
  night?: FeatureCollection | null;
  /** Demand circles from one of your stations; your lines step back behind them. */
  demand?: FeatureCollection | null;
  /** The aircraft you watch, its flight's line, and where the camera goes with it. */
  followed?: string | null;
  trail?: FeatureCollection | null;
  camera?: { lon: number; lat: number } | null;
  onPlane?: (aircraftId: string) => void;
  /** The map was moved by hand while the camera followed an aircraft. */
  onDrag?: () => void;
  /** What to say about a route line under the mouse. */
  routeTip?: (routeId: string) => ReactNode;
}

// MapLibre does its heavy lifting in a background worker shipped as a separate file.
maplibregl.setWorkerUrl(maplibreWorkerUrl);

/** Room for the buttons above and the line of text below. */
const FIT_PADDING = { top: 44, bottom: 44, left: 20, right: 20 };

const VIE: [number, number] = [16.5697, 48.1103];

/** The aircraft symbol (same shape as the Fleet icon), drawn as a tintable "SDF" image. */
function planeImage(): ImageData {
  const size = 48;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(size / 24, size / 24);
  ctx.fillStyle = '#000';
  ctx.fill(
    new Path2D(
      'M12 2.5c.9 0 1.5 1 1.5 2.3v5l7.5 4.4v2l-7.5-2.3v4.5l2.3 1.7v1.4L12 20.6l-3.8.9v-1.4l2.3-1.7v-4.5L3 16.2v-2l7.5-4.4v-5c0-1.3.6-2.3 1.5-2.3z',
    ),
  );
  return ctx.getImageData(0, 0, size, size);
}

export function WorldMap({ overlay, weather, airports, basemap, selectedId, onSelect, focus, projection, theme, initialZoom, focusZoom, onRoute, embedded = false, fit, own, highlight = null, routeTip, night, demand, followed = null, trail, camera = null, onPlane, onDrag }: Props) {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const loadedRef = useRef(false);
  /** Actions waiting for the map to finish loading. */
  const pendingRef = useRef<((map: maplibregl.Map) => void)[]>([]);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const tipRef = useRef(!!routeTip);
  tipRef.current = !!routeTip;
  const onRouteRef = useRef(onRoute);
  onRouteRef.current = onRoute;
  const onPlaneRef = useRef(onPlane);
  onPlaneRef.current = onPlane;
  const onDragRef = useRef(onDrag);
  onDragRef.current = onDrag;

  // Create the map once.
  useEffect(() => {
    const map = new maplibregl.Map({
      container: containerRef.current!,
      style: baseStyle(basemap, airports, own),
      center: VIE,
      zoom: initialZoom,
      minZoom: 0.5,
      maxZoom: 12,
      renderWorldCopies: true,
      ...(fit ? { bounds: fit, fitBoundsOptions: { padding: FIT_PADDING } } : {}),
      cooperativeGestures: embedded,
      locale: {
        'CooperativeGesturesHandler.WindowsHelpText': t('home.zoomCtrl'),
        'CooperativeGesturesHandler.MacHelpText': t('home.zoomCmd'),
        'CooperativeGesturesHandler.MobileHelpText': t('home.zoomTouch'),
      },
      attributionControl: { compact: true, customAttribution: 'Natural Earth · OurAirports · GeoNames · World Bank' },
    });
    mapRef.current = map;
    if (import.meta.env.DEV) (window as unknown as { __map: maplibregl.Map }).__map = map; // for debugging
    map.touchPitch.disable();
    map.dragRotate.disable();
    map.keyboard.disableRotation();

    // "style.load" = layers exist and can be changed; it does not wait for anything to be drawn.
    map.on('style.load', () => {
      if (!map.hasImage('plane')) map.addImage('plane', planeImage(), { sdf: true, pixelRatio: 2 });
      // Start with the data credits folded into the small ⓘ button (MapLibre opens it once on start).
      const foldCredits = () =>
        map.getContainer().querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
      foldCredits();
      map.once('idle', foldCredits);
      loadedRef.current = true;
      pendingRef.current.splice(0).forEach((fn) => fn(map));
    });

    map.on('click', (e) => {
      // One of your aircraft: open its flight (Phase 9.2). A small box around the finger makes it easy to hit.
      const box: [[number, number], [number, number]] = [[e.point.x - 10, e.point.y - 10], [e.point.x + 10, e.point.y + 10]];
      const plane = map.getLayer('planes') ? map.queryRenderedFeatures(box, { layers: ['planes'] })[0] : undefined;
      if (plane?.properties?.tail && onPlaneRef.current) return onPlaneRef.current(String(plane.properties.tail));
      if (plane?.properties?.flight) {
        window.location.hash = hrefFor('flight', { id: String(plane.properties.flight) });
        return;
      }
      const hits = map.queryRenderedFeatures(e.point, { layers: ['airport-hit'] });
      if (!hits.length) {
        // One of your route lines (2026-12-22): a wider box, lines are thin.
        const wide: [[number, number], [number, number]] = [[e.point.x - 6, e.point.y - 6], [e.point.x + 6, e.point.y + 6]];
        const line = onRouteRef.current && map.getLayer('routes') ? map.queryRenderedFeatures(wide, { layers: ['routes'] })[0] : undefined;
        if (line?.properties?.id) return onRouteRef.current!(String(line.properties.id));
        return onSelectRef.current(null);
      }
      // Several airports under the finger: prefer the biggest, then the closest.
      const best = hits
        .map((f) => ({ f, d: map.project((f.geometry as Point).coordinates as [number, number]).dist(e.point) }))
        .sort((a, b) => (b.f.properties.rank as number) - (a.f.properties.rank as number) || a.d - b.d)[0]!;
      onSelectRef.current(best.f.properties.id as string);
    });
    map.on('dragstart', () => onDragRef.current?.());
    map.on('mouseenter', 'airport-hit', () => (map.getCanvas().style.cursor = 'pointer'));
    map.on('mouseenter', 'planes', () => (map.getCanvas().style.cursor = 'pointer'));
    map.on('mouseenter', 'routes', () => (map.getCanvas().style.cursor = 'pointer'));
    map.on('mouseleave', 'routes', () => (map.getCanvas().style.cursor = ''));
    map.on('mouseleave', 'planes', () => (map.getCanvas().style.cursor = ''));
    map.on('mouseleave', 'airport-hit', () => (map.getCanvas().style.cursor = ''));

    // Pointing at a route line with a mouse (a finger has nothing to point with: it taps).
    if (window.matchMedia('(hover: hover)').matches) {
      map.on('mousemove', (e) => {
        if (!tipRef.current || !map.getLayer('routes') || map.isMoving()) return;
        const near: [[number, number], [number, number]] = [[e.point.x - 4, e.point.y - 4], [e.point.x + 4, e.point.y + 4]];
        const id = map.queryRenderedFeatures(near, { layers: ['routes'] })[0]?.properties?.id;
        setHover((h) => (id ? { id: String(id), x: e.point.x, y: e.point.y } : h && null));
      });
      map.on('movestart', () => setHover(null));
      map.on('mouseout', () => setHover(null));
    }

    // Keep the map sized to its box (e.g. when the sidebar collapses).
    const observer = new ResizeObserver(() => map.resize());
    observer.observe(containerRef.current!);

    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      loadedRef.current = false;
      pendingRef.current = [];
    };
  }, []); // created only once; later changes go through the effects below

  /** Runs `fn` now if the map is ready, otherwise as soon as it is. */
  const whenReady = (fn: (map: maplibregl.Map) => void) => {
    const map = mapRef.current;
    if (!map) return;
    if (loadedRef.current) fn(map);
    else pendingRef.current.push(fn);
  };

  useEffect(
    () => whenReady((map) => map.setFilter('airport-selected', ['==', ['get', 'id'], selectedId ?? ''])),
    [selectedId],
  );

  // With day and night shown, the day side is brighter.
  const byDay = !!night;
  useEffect(() => whenReady((map) => applyThemeColors(map, byDay)), [theme, byDay]);

  // The lines only change with the network: the aircraft move many times a second.
  const lines = overlay?.routes;
  useEffect(() => whenReady((map) => (map.getSource('routes') as GeoJSONSource | undefined)?.setData(lines ?? EMPTY)), [lines]);

  const drawnAirports = useRef({ airports, own });
  useEffect(() => {
    if (drawnAirports.current.airports === airports && drawnAirports.current.own === own) return;
    drawnAirports.current = { airports, own };
    whenReady((map) => (map.getSource('airports') as GeoJSONSource | undefined)?.setData(airportsGeoJson(airports, own)));
  }, [airports, own]);
  const quiet = !!own;
  useEffect(
    () =>
      whenReady((map) => {
        for (const size of ['large', 'medium', 'small'] as const) map.setLayerZoomRange(`labels-${size}`, (quiet ? QUIET_LABEL_ZOOM : LABEL_ZOOM)[size], 24);
      }),
    [quiet],
  );

  // The line under the mouse (or the chosen route or airport) stands out.
  const lit = hover?.id ?? highlight;
  const faint = !!demand;
  useEffect(() => whenReady((map) => map.setPaintProperty('routes', 'line-opacity', routeOpacity(lit, faint))), [lit, faint]);

  useEffect(() => whenReady((map) => (map.getSource('night') as GeoJSONSource | undefined)?.setData(night ?? EMPTY)), [night]);
  useEffect(() => whenReady((map) => (map.getSource('demand') as GeoJSONSource | undefined)?.setData(demand ?? EMPTY)), [demand]);
  useEffect(() => whenReady((map) => (map.getSource('trail') as GeoJSONSource | undefined)?.setData(trail ?? EMPTY)), [trail]);
  useEffect(() => whenReady((map) => map.setFilter('plane-followed', ['==', ['get', 'tail'], followed ?? '_'])), [followed]);

  // The camera goes with the aircraft: a short glide to it, then step by step (never against a zoom by hand).
  const arrived = useRef(false);
  const riding = !!camera;
  useEffect(() => {
    arrived.current = false;
  }, [followed, riding]);
  useEffect(() => {
    if (!camera) return;
    whenReady((map) => {
      const { clientWidth, clientHeight } = map.getContainer();
      const padding = clientWidth >= 768 ? { right: 384, top: 0, bottom: 0, left: 0 } : { bottom: clientHeight * 0.5, top: 40, left: 0, right: 0 };
      const center: [number, number] = [camera.lon, camera.lat];
      if (!arrived.current) {
        arrived.current = true;
        map.easeTo({ center, zoom: Math.max(map.getZoom(), 4.8), duration: 700, padding });
      } else if (!map.isMoving()) map.jumpTo({ center, padding });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera?.lon, camera?.lat]);

  const fitKey = fit?.flat().join();
  const drawnFit = useRef(fitKey);
  useEffect(() => {
    if (!fit || drawnFit.current === fitKey) return;
    drawnFit.current = fitKey;
    whenReady((map) => map.fitBounds(fit, { padding: FIT_PADDING, animate: !embedded, duration: 700, maxZoom: 6 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);

  useEffect(
    () =>
      whenReady((map) => {
        (map.getSource('planes') as GeoJSONSource | undefined)?.setData(overlay?.planes ?? EMPTY);
        (map.getSource('other-routes') as GeoJSONSource | undefined)?.setData(overlay?.otherRoutes ?? EMPTY);
        if (overlay) map.setPaintProperty('planes', 'icon-color', overlay.color);
      }),
    [overlay],
  );

  useEffect(() => whenReady((map) => (map.getSource('weather') as GeoJSONSource | undefined)?.setData(weather ?? EMPTY)), [weather]);

  useEffect(() => whenReady((map) => map.setProjection({ type: projection })), [projection]);

  useEffect(() => {
    if (!focus) return;
    whenReady((map) => {
      // Keep the airport visible next to the detail panel (right side) or above the phone's bottom sheet.
      const { clientWidth, clientHeight } = map.getContainer();
      const padding = focusZoom !== undefined ? 0 : clientWidth >= 768 ? { right: 384, top: 0, bottom: 0, left: 0 } : { bottom: clientHeight * 0.6, top: 0, left: 0, right: 0 };
      map.flyTo({ center: [focus.lon, focus.lat], zoom: focusZoom ?? Math.max(map.getZoom(), 6), speed: 1.4, padding });
    });
  }, [focus]);

  const tip = hover && routeTip?.(hover.id);
  return (
    <>
      <div ref={containerRef} className="worldmap" />
      {tip && (
        <div className="map-tip small" style={{ left: hover.x, top: hover.y }} role="status">
          {tip}
        </div>
      )}
    </>
  );
}
