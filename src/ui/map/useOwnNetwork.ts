// What a map of your own network needs (the start screen's map and "watch the week"): only your airports, the area
// they cover, and which codes matter most.
import { useMemo } from 'react';
import type { World } from '../../data/world';
import type { Airline, GameState } from '../../engine/state';
import { networkBounds, ownAirports } from './networkArea';
import type { MapBounds } from './WorldMap';

/** The view fits the nearest part of the network, so a few very long routes don't shrink the rest to a dot. */
const FIT_SHARE = 0.75;

export function useOwnNetwork(game: GameState, airline: Airline, world: World | null) {
  const key = Object.values(game.routes)
    .filter((r) => r.airlineId === airline.id)
    .map((r) => `${r.originId}${r.destinationId}`)
    .join() + (airline.bases ?? []).map((b) => b.airportId).join();
  // Hub and bases big, destinations medium.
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
    return hub && networkBounds(hub, airports, FIT_SHARE);
  }, [airports, airline.hubId]);
  const week = game.finance[airline.id]?.history.at(-1);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const own = useMemo(() => ownAirports(game, airline, null), [key, week, airline.id]);
  return { airports, fit, own };
}
