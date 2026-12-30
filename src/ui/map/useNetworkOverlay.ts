import { useMemo } from 'react';
import { grounded } from '../../engine/schedule';
import { tailOn } from '../../engine/occ';
import type { Feature, FeatureCollection, LineString, Point } from 'geojson';
import { airborne, weeklyLegs, type LegAdjust } from '../../engine/flights';
import { greatCirclePoints } from '../../engine/geo';
import type { GameState } from '../../engine/state';
import type { SimTime } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { playerAirlineId } from '../../game/store';
import type { MapOverlay } from './WorldMap';

/** Longitudes that keep going past ±180°, so a line across the Pacific doesn't jump around the world. */
export function unwrap(points: { lat: number; lon: number }[]): [number, number][] {
  const out: [number, number][] = [];
  let shift = 0;
  points.forEach((p, i) => {
    if (i > 0) {
      const prev = points[i - 1]!.lon;
      if (p.lon - prev > 180) shift -= 360;
      else if (prev - p.lon > 180) shift += 360;
    }
    out.push([p.lon + shift, p.lat]);
  });
  return out;
}

/** Your routes as great-circle lines plus every aircraft that is airborne now (or at another time, for a replay). */
export function useNetworkOverlay(game: GameState | null, world: EngineWorld | null, byResult = false, at?: SimTime): MapOverlay | null {
  const airlineId = game ? playerAirlineId(game) : null;
  const airline = game && airlineId ? game.airlines[airlineId] : undefined;
  // Only rebuild lines and timetables when routes change, not on every clock tick.
  const routeKey = game
    ? JSON.stringify(Object.values(game.routes).map((r) => [r.id, r.destinationId, r.aircraftId, r.frequency, r.flightNumber]))
    : '';
  const lastWeek = game && airlineId ? game.finance[airlineId]?.history.at(-1) : undefined;

  const network = useMemo(() => {
    if (!game || !world || !airlineId) return null;
    const routes = Object.values(game.routes).filter((r) => r.airlineId === airlineId);
    // With "Results" on: colour by last week's result per passenger-seat (good / thin margin / loss), width by passengers.
    const stats = byResult ? lastWeek?.routes : undefined;
    const maxPax = Math.max(1, ...routes.map((r) => stats?.[r.id]?.pax ?? 0));
    const look = (id: string): Record<string, string | number> => {
      if (!stats) return {};
      const st = stats[id];
      if (!st || st.revenue <= 0) return { tone: 'none', w: 0.1 };
      const margin = (st.revenue - st.directCosts) / st.revenue;
      return { tone: margin < 0 ? 'loss' : margin < 0.1 ? 'thin' : 'good', w: Math.sqrt(st.pax / maxPax) };
    };
    const lines: Feature<LineString>[] = routes.flatMap((r) => {
      const from = world.airportById.get(r.originId);
      const to = world.airportById.get(r.destinationId);
      if (!from || !to) return [];
      return [{ type: 'Feature', properties: { id: r.id, a: r.originId, b: r.destinationId, ...look(r.id) }, geometry: { type: 'LineString', coordinates: unwrap(greatCirclePoints(from, to, 50)) } }];
    });
    const aircraftIds = [...new Set(routes.map((r) => r.aircraftId))];
    const routesFc: FeatureCollection<LineString> = { type: 'FeatureCollection', features: lines };
    return { routes: routesFc, legs: aircraftIds.map((id) => weeklyLegs(game, world, id)) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey, world, airlineId, byResult, lastWeek, game?.extraFlights, Math.floor((game?.time ?? 0) / 10080)]);

  // The flights of the last days as they really go (delays, diversions, cancellations; Phase 9.1); a long flight home can belong to the day before.
  const ops = game?.ops;
  const flown = useMemo(() => {
    if (!ops) return null;
    // Flights are found by their rotation (another aircraft may fly it today).
    return new Map([...(ops.history ?? []), ...ops.prev, ...ops.flights].map((f) => [`${f.line ?? f.aircraftId}|${f.flightNumber}|${f.dep}`, f]));
  }, [ops]);
  const adjust = useMemo<LegAdjust | undefined>(() => {
    if (!flown) return undefined;
    return (leg, dep) => {
      const f = flown.get(`${leg.aircraftId}|${leg.flightNumber}|${dep}`);
      if (!f) return { dep: 0, arr: 0 };
      if (f.status === 'cancelled') return null;
      return { dep: f.depDelay, arr: f.arrDelay, ...(f.divertedTo ? { toId: f.divertedTo } : {}) };
    };
  }, [flown]);

  return useMemo(() => {
    if (!game || !world || !network || !airline) return null;
    const time = at ?? game.time;
    const planes: Feature<Point>[] = [];
    for (const legs of network.legs) {
      const line = legs[0] && game.aircraft[legs[0].aircraftId];
      if (!line || line.status !== 'active') continue;
      const flight = airborne(legs, world, time, adjust);
      if (!flight) continue;
      // The aircraft ops control put on this rotation (2026-12-08): another of the subfleet, a wet-leased one, or none.
      // Who really flew it, when the flight is on record (swaps during the day), else the plan.
      const real = flown?.get(`${flight.leg.aircraftId}|${flight.leg.flightNumber}|${flight.scheduledDep}`);
      const tail = real ? (real.wet ? 'wet' : real.aircraftId) : tailOn(game, line.id, flight.scheduledDep);
      if (tail === null) continue;
      const aircraft = tail === 'wet' ? line : game.aircraft[tail];
      if (!aircraft || grounded(aircraft, time)) continue;
      // Grounded by a technical failure: it stays where it is.
      const aog = aircraft.maint?.aog;
      if (tail !== 'wet' && aog && time >= aog.from && time < aog.until) continue;
      planes.push({
        type: 'Feature',
        properties: { tail: tail === 'wet' ? '' : aircraft.id, route: flight.leg.routeId, heading: flight.heading, label: `${airline.iata}${flight.leg.flightNumber} ${tail === 'wet' ? 'ACMI' : aircraft.registration}`, flight: `${flight.leg.pairId}|${flight.leg.dir}|${flight.scheduledDep}` },
        geometry: { type: 'Point', coordinates: [flight.lon, flight.lat] },
      });
    }
    return {
      routes: network.routes,
      planes: { type: 'FeatureCollection', features: planes },
      color: airline.colors.primary,
    };
  }, [game, world, network, airline, adjust, flown, at]);
}
