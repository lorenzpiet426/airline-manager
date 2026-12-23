// Routes handed to a new subsidiary (2026-12-19). When a group founds a low-cost (or leisure, regional) airline for
// some of its routes — Lufthansa's point-to-point routes to Germanwings/Eurowings (2013–15), Air France's leisure
// routes to Transavia France, Iberia's short routes to Iberia Express — the routes move on the day the new airline's
// certificate is ready: the parent closes them, the aircraft flying only those routes move over (the paint shop is part
// of the hand-over), the new airline opens them with the same timetable, and the crews for them move with them (in
// reality partly seconded at first, then hired on the new airline's own terms).
import { applyCommand } from './commands';
import { crewNeeds, grantCrewForNeeds } from './crews';
import { transferAircraft } from './group';
import { postMessage } from './core';
import type { GameState } from './state';
import type { EngineWorld } from './world';
import type { FlightSpec } from './schedule';

export function subsidiaryHandovers(state: GameState, world: EngineWorld): void {
  for (const sub of Object.values(state.airlines)) {
    const h = sub.handover;
    if (!h || !sub.parentId || h.at > state.time) continue;
    delete sub.handover;
    const parent = state.airlines[sub.parentId];
    if (!parent) continue;
    const ids = new Set(h.routes.filter((id) => state.routes[id]?.airlineId === parent.id));
    const pairs = Object.values(state.flights);
    // Aircraft that fly only these routes move; a route flown also by an aircraft that stays, stays with the parent.
    const flyingOther = new Set(pairs.filter((f) => f.airlineId === parent.id && !ids.has(f.routeId)).map((f) => f.aircraftId));
    let moved = 0;
    const kept: string[] = [];
    for (const id of ids) {
      const route = state.routes[id]!;
      const own = pairs.filter((f) => f.routeId === id);
      const to = world.airportById.get(route.destinationId)?.iata ?? route.destinationId;
      if (!own.length || own.some((f) => flyingOther.has(f.aircraftId))) {
        kept.push(to);
        continue;
      }
      const flights: FlightSpec[] = own.map((f) => ({ aircraftId: f.aircraftId, dep: f.dep, days: f.days, groundMin: f.groundMin, ...(f.fares ? { fares: f.fares } : {}) }));
      const settings = { destinationId: route.destinationId, originId: route.originId, aircraftId: '', frequency: 0, fareFactor: route.fareFactor, ...(route.classFares ? { classFares: route.classFares } : {}), ...(route.season ? { season: route.season } : {}), flights };
      // (Its booked passengers fly with the subsidiary: nobody is refunded or compensated.)
      for (const [k, b] of Object.entries(state.bookings ?? {})) if (b.routeId === id) delete state.bookings![k];
      if (!applyCommand(state, world, { type: 'CloseRoute', airlineId: parent.id, payload: { routeId: id } }).ok) {
        kept.push(to);
        continue;
      }
      for (const a of new Set(flights.map((f) => f.aircraftId))) if (state.aircraft[a]?.airlineId === parent.id) transferAircraft(state, a, sub.id);
      if (applyCommand(state, world, { type: 'OpenRoute', airlineId: sub.id, payload: settings }).ok) moved++;
      else kept.push(to);
    }
    // The crews for the moved flying go with it (as many as the new airline's timetable needs, taken from the parent).
    const before = crewNeeds(state, sub.id, world);
    grantCrewForNeeds(state, world, sub.id);
    for (const [station, need] of before) {
      const from = parent.crew?.stations[station];
      if (!from) continue;
      for (const [family, p] of need.pilots) {
        const have = from.pilots[family];
        if (!have) continue;
        have.captains = Math.max(0, have.captains - Math.ceil(p.captains));
        have.firstOfficers = Math.max(0, have.firstOfficers - Math.ceil(p.firstOfficers));
      }
      from.cabin = Math.max(0, from.cabin - Math.ceil(need.cabin));
    }
    postMessage(state, { airlineId: parent.id, kind: 'subsidiaryHandover', level: 'info', params: { name: sub.name, count: moved, kept: kept.join(', ') } });
  }
}
