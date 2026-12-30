// The map's look: data sources and drawing layers (coastlines, borders, airports, your routes and aircraft).
// Colours come from the theme tokens in tokens.css.
import type { ExpressionSpecification, LayerSpecification, Map as MapLibreMap, StyleSpecification } from 'maplibre-gl';
import type { FeatureCollection, Point } from 'geojson';
import type { Airport } from '../../data/types';
import type { Basemap } from '../../data/world';

export const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] };
const LABEL_FONT = ['Noto Sans Regular'];

/** Reads a colour token from tokens.css (so the map follows the dark/light theme). */
const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/**
 * Your routes (2026-12-22): cyan, or with "Results" on, by last week's result (property `tone`: good/thin/loss/none)
 * and thicker for more passengers (property `w`, 0…1).
 */
function routeColor(): ExpressionSpecification {
  return ['match', ['coalesce', ['get', 'tone'], ''], 'good', token('--green'), 'thin', token('--amber'), 'loss', token('--red'), 'none', token('--text-faint'), token('--cyan')];
}
function routeWidth(): ExpressionSpecification {
  const w: ExpressionSpecification = ['coalesce', ['get', 'w'], 0.35];
  return ['interpolate', ['linear'], ['zoom'], 1, ['+', 0.6, ['*', 1.6, w]], 6, ['+', 1.5, ['*', 4, w]]];
}

function graticule(stepDeg: number): FeatureCollection {
  const features: FeatureCollection['features'] = [];
  for (let lon = -180; lon <= 180; lon += stepDeg) {
    features.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[lon, -85], [lon, 0], [lon, 85]] } });
  }
  for (let lat = -75; lat <= 75; lat += stepDeg) {
    const coordinates: [number, number][] = [];
    for (let lon = -180; lon <= 180; lon += 5) coordinates.push([lon, lat]);
    features.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } });
  }
  return { type: 'FeatureCollection', features };
}

/**
 * With `own` (airport → weight), these airports carry their codes at every zoom, the most important first; all the
 * others step back (small, pale dots whose codes appear only when you zoom in).
 */
export function airportsGeoJson(airports: Airport[], own?: ReadonlyMap<string, number>): FeatureCollection<Point> {
  const rank = { large: 3, medium: 2, small: 1 } as const;
  return {
    type: 'FeatureCollection',
    features: airports.map((a) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [a.lon, a.lat] },
      properties: { id: a.id, code: a.iata ?? a.icao ?? a.id, size: a.size, rank: rank[a.size] + (own?.has(a.id) ? 3 : 0), tier: own?.has(a.id) ? 'own' : a.size, dim: own && !own.has(a.id) ? 1 : 0, weight: own?.get(a.id) ?? 0 },
    })),
  };
}

/** A value that depends on the airport size (large / medium / small). */
export const sizeValue = (large: number | string, medium: number | string, small: number | string) =>
  ['match', ['get', 'size'], 'large', large, 'medium', medium, small] as ExpressionSpecification;

/** From which zoom the codes of large, medium and small airports appear; later when a network of your own is shown. */
export const LABEL_ZOOM = { large: 2.5, medium: 5, small: 7 };
export const QUIET_LABEL_ZOOM = { large: 5, medium: 6.5, small: 8 };

const faded = (value: ExpressionSpecification, by: number): ExpressionSpecification => ['*', value, ['case', ['==', ['get', 'dim'], 1], by, 1]] as ExpressionSpecification;
const airportColor = (): ExpressionSpecification => ['match', ['get', 'tier'], ['own', 'large'], token('--map-airport-large'), token('--map-airport')];

/** Lines of the highlighted route (or of every route at the highlighted airport) stand out, the others fade. */
export const routeOpacity = (highlight: string | null, faint = false): ExpressionSpecification | number =>
  highlight === null ? (faint ? 0.22 : 0.75) : ['case', ['any', ['==', ['get', 'id'], highlight], ['==', ['get', 'a'], highlight], ['==', ['get', 'b'], highlight]], 1, 0.13];

/** The demand circles: green = short of seats, grey = balanced, amber = full at low fares, red = too many seats, violet = nobody flies. */
const demandColor = (): ExpressionSpecification => ['match', ['get', 'verdict'], 'room', token('--green'), 'cheap', token('--amber'), 'crowded', token('--red'), 'none', token('--magenta'), token('--text-dim')];

/** The complete map style, with all data included from the start (no waiting for a "loaded" event). */
export function baseStyle(basemap: Basemap, airports: Airport[], own?: ReadonlyMap<string, number>): StyleSpecification {
  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      graticule: { type: 'geojson', data: graticule(15) },
      land: { type: 'geojson', data: basemap.land },
      borders: { type: 'geojson', data: basemap.borders },
      airports: { type: 'geojson', data: airportsGeoJson(airports, own) },
      routes: { type: 'geojson', data: EMPTY },
      'other-routes': { type: 'geojson', data: EMPTY },
      planes: { type: 'geojson', data: EMPTY },
      weather: { type: 'geojson', data: EMPTY },
      night: { type: 'geojson', data: EMPTY },
      demand: { type: 'geojson', data: EMPTY },
      trail: { type: 'geojson', data: EMPTY },
    },
    layers: [
      { id: 'ocean', type: 'background', paint: { 'background-color': token('--map-ocean') } },
      { id: 'graticule', type: 'line', source: 'graticule', paint: { 'line-color': token('--map-grid'), 'line-width': 0.6 } },
      { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': token('--map-land') } },
      { id: 'borders', type: 'line', source: 'borders', paint: { 'line-color': token('--map-border'), 'line-width': 0.6 } },
      // Night in seven steps from sunset to full darkness (2026-12-30).
      { id: 'night', type: 'fill', source: 'night', paint: { 'fill-color': token('--map-night'), 'fill-opacity': 0.13, 'fill-antialias': false } },
      {
        // Demand from one of your stations (2026-12-30): bigger = more travellers; your own destinations have a ring.
        id: 'demand',
        type: 'circle',
        source: 'demand',
        layout: { 'circle-sort-key': ['-', 0, ['get', 'w']] },
        paint: {
          'circle-color': demandColor(),
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, ['+', 2, ['*', 9, ['get', 'w']]], 5, ['+', 5, ['*', 30, ['get', 'w']]]],
          'circle-opacity': 0.55,
          'circle-stroke-color': token('--cyan'),
          'circle-stroke-width': ['case', ['==', ['get', 'mine'], 1], 1.5, 0],
        },
      },
      {
        // Today's weather (detailed weather, 2026-12-12): a soft patch per airport with notable weather; neighbouring
        // airports share a system, so the patches join into fronts and fog areas. Fixed colours per kind.
        id: 'weather',
        type: 'circle',
        source: 'weather',
        paint: {
          'circle-color': ['match', ['get', 'kind'], 'fog', '#9aa3b5', 'snow', '#7cc4ff', 'storm', '#d46cf0', 'wind', '#3cc8b4', '#4f7fe0'],
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, ['*', 6, ['+', 0.6, ['get', 'sev']]], 5, ['*', 26, ['+', 0.6, ['get', 'sev']]]],
          'circle-blur': 0.8,
          'circle-opacity': ['*', 0.75, ['+', 0.35, ['get', 'sev']]],
        },
      },
      {
        // Another airline's network (Airlines screen → "Show on map"), in its own colour.
        id: 'other-routes',
        type: 'line',
        source: 'other-routes',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ['get', 'color'], 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.6, 6, 1.6], 'line-opacity': 0.55 },
      },
      {
        id: 'routes',
        type: 'line',
        source: 'routes',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': routeColor(), 'line-width': routeWidth(), 'line-opacity': 0.75 },
      },
      // The flight you follow (2026-12-30): what is behind it, and what is still to come.
      { id: 'trail-ahead', type: 'line', source: 'trail', filter: ['==', ['get', 'part'], 'ahead'], paint: { 'line-color': token('--text'), 'line-width': 1.6, 'line-opacity': 0.8, 'line-dasharray': [2, 3] } },
      { id: 'trail-flown', type: 'line', source: 'trail', filter: ['==', ['get', 'part'], 'flown'], layout: { 'line-cap': 'round' }, paint: { 'line-color': token('--text'), 'line-width': 3 } },
      {
        id: 'airports',
        type: 'circle',
        source: 'airports',
        layout: { 'circle-sort-key': ['get', 'rank'] },
        paint: {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['zoom'],
            1,
            faded(sizeValue(2, 1.1, 0.7), 0.7),
            5,
            faded(sizeValue(4, 2.5, 1.6), 0.7),
            9,
            faded(sizeValue(7, 5, 3.5), 0.8),
          ],
          'circle-color': airportColor(),
          'circle-opacity': faded(sizeValue(0.95, 0.85, 0.7), 0.5),
        },
      } as LayerSpecification,
      {
        id: 'airport-selected',
        type: 'circle',
        source: 'airports',
        filter: ['==', ['get', 'id'], ''],
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 7, 9, 13],
          'circle-color': 'rgba(0,0,0,0)',
          'circle-stroke-color': token('--cyan'),
          'circle-stroke-width': 2,
        },
      },
      // Invisible, larger circles so small airports are easy to tap with a finger.
      {
        id: 'airport-hit',
        type: 'circle',
        source: 'airports',
        paint: { 'circle-radius': 12, 'circle-opacity': 0 },
      },
      {
        id: 'plane-followed',
        type: 'circle',
        source: 'planes',
        filter: ['==', ['get', 'tail'], '_'],
        paint: { 'circle-radius': 17, 'circle-color': token('--cyan'), 'circle-opacity': 0.18, 'circle-stroke-color': token('--cyan'), 'circle-stroke-width': 2 },
      },
      {
        id: 'planes',
        type: 'symbol',
        source: 'planes',
        layout: {
          'icon-image': 'plane',
          'icon-size': ['interpolate', ['linear'], ['zoom'], 1, 0.7, 6, 1.2],
          'icon-rotate': ['get', 'heading'],
          'icon-rotation-alignment': 'map',
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
        paint: {
          'icon-color': '#ffffff',
          'icon-halo-color': token('--map-label-halo'),
          'icon-halo-width': 2,
        },
      },
      {
        // Flight number and registration next to each aircraft once you zoom in.
        id: 'plane-labels',
        type: 'symbol',
        source: 'planes',
        minzoom: 4.5,
        layout: {
          'text-field': ['get', 'label'],
          'text-font': LABEL_FONT,
          'text-size': 10,
          'text-offset': [0, 1.4],
          'text-anchor': 'top',
          'text-allow-overlap': true,
        },
        paint: {
          'text-color': token('--cyan'),
          'text-halo-color': token('--map-label-halo'),
          'text-halo-width': 1.4,
        },
      },
      ...(['large', 'medium', 'small'] as const).map(
        (size): LayerSpecification => ({
          id: `labels-${size}`,
          type: 'symbol',
          source: 'airports',
          minzoom: (own ? QUIET_LABEL_ZOOM : LABEL_ZOOM)[size],
          filter: ['==', ['get', 'tier'], size],
          layout: {
            'text-field': ['get', 'code'],
            'text-font': LABEL_FONT,
            'text-size': { large: 12, medium: 11, small: 10 }[size],
            'text-anchor': 'top',
            'text-offset': [0, 0.5],
            'text-padding': 3,
          },
          paint: {
            'text-color': token('--map-label'),
            'text-halo-color': token('--map-label-halo'),
            'text-halo-width': 1.4,
          },
        }),
      ),
      {
        // Your own airports: drawn last, so their codes get their place first; hub and bases before the busiest others.
        id: 'labels-own',
        type: 'symbol',
        source: 'airports',
        filter: ['==', ['get', 'tier'], 'own'],
        layout: {
          'symbol-sort-key': ['-', 0, ['get', 'weight']],
          'text-field': ['get', 'code'],
          'text-font': LABEL_FONT,
          'text-size': ['case', ['>=', ['get', 'weight'], 1e9], 14, 11.5],
          'text-anchor': 'top',
          'text-offset': [0, 0.5],
          'text-padding': 4,
        },
        paint: {
          'text-color': token('--map-airport-large'),
          'text-halo-color': token('--map-label-halo'),
          'text-halo-width': 1.6,
        },
      },
    ],
  };
}

/** Re-applies theme colours to an existing map (no reload needed). */
export function applyThemeColors(map: MapLibreMap, byDay = false) {
  map.setPaintProperty('ocean', 'background-color', token(byDay ? '--map-ocean-day' : '--map-ocean'));
  map.setPaintProperty('graticule', 'line-color', token('--map-grid'));
  map.setPaintProperty('land', 'fill-color', token(byDay ? '--map-land-day' : '--map-land'));
  map.setPaintProperty('borders', 'line-color', token('--map-border'));
  map.setPaintProperty('airports', 'circle-color', airportColor());
  map.setPaintProperty('airport-selected', 'circle-stroke-color', token('--cyan'));
  map.setPaintProperty('routes', 'line-color', routeColor());
  map.setPaintProperty('night', 'fill-color', token('--map-night'));
  map.setPaintProperty('demand', 'circle-color', demandColor());
  map.setPaintProperty('demand', 'circle-stroke-color', token('--cyan'));
  map.setPaintProperty('trail-ahead', 'line-color', token('--text'));
  map.setPaintProperty('trail-flown', 'line-color', token('--text'));
  map.setPaintProperty('plane-followed', 'circle-color', token('--cyan'));
  map.setPaintProperty('plane-followed', 'circle-stroke-color', token('--cyan'));
  map.setPaintProperty('planes', 'icon-halo-color', token('--map-label-halo'));
  map.setPaintProperty('plane-labels', 'text-color', token('--cyan'));
  map.setPaintProperty('plane-labels', 'text-halo-color', token('--map-label-halo'));
  map.setPaintProperty('labels-own', 'text-color', token('--map-airport-large'));
  map.setPaintProperty('labels-own', 'text-halo-color', token('--map-label-halo'));
  for (const size of ['large', 'medium', 'small']) {
    map.setPaintProperty(`labels-${size}`, 'text-color', token('--map-label'));
    map.setPaintProperty(`labels-${size}`, 'text-halo-color', token('--map-label-halo'));
  }
}

