// One of your aircraft at a moment (2026-12-30): the flight it is on, or where it stands and what comes next, with the
// height and speed such a flight usually has.
import { getAircraftType } from '../../data/aircraft';
import { knownFlights } from '../../engine/delays';
import { bearing, distanceKm, intermediatePoint } from '../../engine/geo';
import type { GameState, OpsFlight } from '../../engine/state';
import type { SimTime } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';

export interface PlaneNow {
  /** The flight in the air, or the last one it landed from. */
  flight?: OpsFlight;
  next?: OpsFlight;
  inAir: boolean;
  lat: number;
  lon: number;
  /** In the air: share of the flight done, minutes to landing, height in feet and speed over the ground (typical values). */
  progress?: number;
  left?: number;
  feet?: number;
  kmh?: number;
}

const off = (f: OpsFlight) => f.dep + f.depDelay;
const on = (f: OpsFlight) => Math.max(off(f) + 1, f.arr + f.arrDelay);
/** Climb and descent take about this many minutes to and from cruising height. */
const CLIMB = 22;
const DESCENT = 26;

/** Cruising height: lower for propellers and short flights; eastbound on odd thousands of feet, westbound on even ones (ICAO). */
export function cruiseFeet(category: string, km: number, heading: number): number {
  const top = category === 'turboprop' ? 25 : category === 'widebody' ? 39 : 37;
  const reach = Math.max(9, Math.min(top, Math.round(9 + km / 38)));
  const east = heading < 180;
  return (reach % 2 === 1) === east ? reach * 1000 : (reach - 1) * 1000;
}

export function planeNow(game: GameState, world: EngineWorld, aircraftId: string, time: SimTime): PlaneNow | null {
  const aircraft = game.aircraft[aircraftId];
  if (!aircraft) return null;
  const flights = knownFlights(game).filter((f) => f.aircraftId === aircraftId && !f.wet && f.status !== 'cancelled').sort((a, b) => a.dep - b.dep);
  const now = flights.find((f) => time >= off(f) && time < on(f));
  const next = flights.find((f) => off(f) > time);
  if (now) {
    const from = world.airportById.get(now.fromId);
    const to = world.airportById.get(now.divertedTo ?? now.toId);
    if (!from || !to) return null;
    const total = on(now) - off(now);
    const done = time - off(now);
    const progress = done / total;
    const here = intermediatePoint(from, to, progress);
    const km = distanceKm(from, to);
    const type = getAircraftType(aircraft.typeId);
    const top = cruiseFeet(type.category, km, bearing(from, to));
    const height = Math.min(1, done / Math.min(CLIMB, total * 0.45), (total - done) / Math.min(DESCENT, total * 0.45));
    return { flight: now, ...(next ? { next } : {}), inAir: true, lat: here.lat, lon: here.lon, progress, left: total - done, feet: Math.round((top * height) / 500) * 500, kmh: Math.round(type.cruiseKmh * (0.42 + 0.58 * Math.min(1, height * 1.15)) / 10) * 10 };
  }
  const last = flights.filter((f) => on(f) <= time).at(-1);
  const place = world.airportById.get(last ? (last.divertedTo ?? last.toId) : (next?.fromId ?? aircraft.locationId));
  if (!place) return null;
  return { ...(last ? { flight: last } : {}), ...(next ? { next } : {}), inAir: false, lat: place.lat, lon: place.lon };
}
