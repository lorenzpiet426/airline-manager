// Every destination from one of your stations with its travellers, seats and how full a new flight of yours would be:
// for the Markets list and the demand colours on the map (2026-12-30: the same numbers in both).
import { useEffect, useMemo, useState } from 'react';
import type { Airport } from '../../data/types';
import { distanceKm } from '../../engine/geo';
import { marketDestinations, seatMarket, trialLoad, withLoad, type SeatMarket } from '../../engine/seatMarket';
import type { Airline, GameState } from '../../engine/state';
import { rightsAllow } from '../../engine/trafficRights';
import type { EngineWorld } from '../../engine/world';
import { conditionsOf } from '../../engine/worldEvents';

const WEEK = 7 * 1440;

export interface MarketRow {
  to: Airport;
  km: number;
  m: SeatMarket;
  /** How full a new daily flight of yours would be; on your own routes last week's load factor. */
  load: number | null;
  routeId?: string;
  /** No traffic rights to be had, or a flight ban. */
  closed?: boolean;
}

/** null while working them out (or without a station). */
export function useMarketRows(game: GameState | null, world: EngineWorld | null, airline: Airline | null | undefined, station: string | null): MarketRow[] | null {
  const [rows, setRows] = useState<MarketRow[] | null>(null);
  const routes = useMemo(
    () => (game && airline && station ? Object.values(game.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight).map((r) => `${r.id}:${r.originId}:${r.destinationId}:${r.frequency}`).join('|') : ''),
    [game?.routes, airline?.id, station], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const week = Math.floor((game?.time ?? 0) / WEEK);

  // About a second for a big airport: after the screen is there, and again only for a new week or changed routes.
  useEffect(() => {
    setRows(null);
    if (!game || !world || !airline || !station) return;
    const timer = setTimeout(() => {
      const from = world.airportById.get(station);
      if (!from) return;
      const conditions = conditionsOf(game, world);
      const last = game.finance[airline.id]?.history.at(-1);
      setRows(
        marketDestinations(game, world, from).map((to) => {
          const km = Math.round(distanceKm(from, to));
          const route = Object.values(game.routes).find(
            (r) => r.airlineId === airline.id && !r.charter && !r.freight && ((r.originId === from.id && r.destinationId === to.id) || (r.destinationId === from.id && r.originId === to.id)),
          );
          const closed = !route && !rightsAllow(game, world, airline, from, to, true);
          const st = route ? last?.routes[route.id] : undefined;
          const load = route ? (st && st.seats > 0 ? st.pax / st.seats : null) : closed ? null : trialLoad(game, world, airline, from, to, km, conditions);
          return {
            to,
            km,
            m: withLoad(seatMarket(game, world, airline.id, from, to, { conditions }), load),
            load,
            ...(route ? { routeId: route.id } : {}),
            ...(closed ? { closed } : {}),
          };
        }),
      );
    }, 30);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world?.realAirlines, station, airline?.id, routes, week]);
  return rows;
}
