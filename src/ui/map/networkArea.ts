// The part of the world a network covers, and how much each of its airports matters on the map (2026-12-28).
import { distanceKm } from '../../engine/geo';
import type { Airline, GameState } from '../../engine/state';
import type { MapBounds } from './WorldMap';

interface Point {
  lat: number;
  lon: number;
}

/** The box around a network, seen from its hub: the nearest `share` of the airports, so a few very long routes don't shrink the rest to a dot. */
export function networkBounds(hub: Point, airports: readonly Point[], share: number): MapBounds {
  // Longitudes counted from the hub, so a network across the Pacific stays in one piece.
  const near = [hub, ...airports.filter((a) => a !== hub)]
    .map((a) => ({ km: distanceKm(hub, a), lat: a.lat, lon: hub.lon + ((((a.lon - hub.lon + 180) % 360) + 360) % 360) - 180 }))
    .sort((a, b) => a.km - b.km);
  const kept = near.slice(0, Math.max(4, Math.ceil(near.length * share)));
  const lats = kept.map((a) => a.lat);
  const lons = kept.map((a) => a.lon);
  // A new airline has only its hub: show the region around it.
  const pad = kept.length < 2 ? 12 : 1;
  return [
    [Math.min(...lons) - pad, Math.max(-80, Math.min(...lats) - pad)],
    [Math.max(...lons) + pad, Math.min(82, Math.max(...lats) + pad)],
  ];
}

/** On the globe the hub stays in the middle: a box around it, at most the half of the world you can see. */
export function globeBounds(hub: Point, box: MapBounds): MapBounds {
  const lon = Math.min(55, Math.max(hub.lon - box[0][0], box[1][0] - hub.lon));
  const lat = Math.min(38, Math.max(hub.lat - box[0][1], box[1][1] - hub.lat));
  return [
    [hub.lon - lon, Math.max(-80, hub.lat - lat)],
    [hub.lon + lon, Math.min(82, hub.lat + lat)],
  ];
}

/** Hub and bases always win a place for their code; the others by last week's passengers. */
export const STATION_WEIGHT = 1e9;

/** The airline's airports with their weight; `ids` = only these routes. */
export function ownAirports(game: GameState, airline: Airline, ids: ReadonlySet<string> | null): Map<string, number> {
  const week = game.finance[airline.id]?.history.at(-1);
  const out = new Map<string, number>([airline.hubId, ...(airline.bases ?? []).map((b) => b.airportId)].map((id) => [id, STATION_WEIGHT]));
  for (const r of Object.values(game.routes)) {
    if (r.airlineId !== airline.id || (ids && !ids.has(r.id))) continue;
    for (const id of [r.originId, r.destinationId]) if (out.get(id) !== STATION_WEIGHT) out.set(id, (out.get(id) ?? 0) + (week?.routes[r.id]?.pax ?? 0));
  }
  return out;
}
