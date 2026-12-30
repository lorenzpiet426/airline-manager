// Day and night on the map (2026-12-30): where the sun is down at a moment, as shapes in steps from sunset to full
// darkness. Sun position from the US Naval Observatory's low-precision formulas (good to about 0.01°).
import type { Feature, FeatureCollection, Polygon } from 'geojson';
import { toDate, type SimTime } from '../../engine/time';

const RAD = Math.PI / 180;
/** Days from the reference moment (noon UTC on 1 January 2000). */
const J2000_MS = Date.UTC(2000, 0, 1, 12);

/** The point on Earth right under the sun. */
export function sunAt(time: SimTime): { lat: number; lon: number } {
  const d = (toDate(time).getTime() - J2000_MS) / 86_400_000;
  const g = (357.529 + 0.98560028 * d) * RAD;
  const q = 280.459 + 0.98564736 * d;
  const l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const e = (23.439 - 0.00000036 * d) * RAD;
  const lat = Math.asin(Math.sin(e) * Math.sin(l)) / RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)) / RAD;
  // Greenwich sidereal time in degrees: how far the Earth has turned under the stars.
  const turned = 280.46061837 + 360.98564736629 * d;
  return { lat, lon: ((((ra - turned + 180) % 360) + 360) % 360) - 180 };
}

/** From sunset to the end of twilight (civil 6°, nautical 12°, astronomical 18°): degrees of the sun below the horizon. */
const STEPS = [0.83, 3, 6, 9, 12, 15, 18];

/** The part of the world where the sun is at least `below` degrees under the horizon: a cap around the point opposite the sun. */
function cap(time: SimTime, below: number): Feature<Polygon> {
  const sun = sunAt(time);
  const lat0 = -sun.lat * RAD;
  const lon0 = sun.lon + 180;
  const r = (90 - below) * RAD;
  const ring: [number, number][] = [];
  let shift = 0;
  for (let b = 0; b <= 360; b += 1) {
    const t = b * RAD;
    const lat = Math.asin(Math.sin(lat0) * Math.cos(r) + Math.cos(lat0) * Math.sin(r) * Math.cos(t));
    let lon = lon0 + Math.atan2(Math.sin(t) * Math.sin(r) * Math.cos(lat0), Math.cos(r) - Math.sin(lat0) * Math.sin(lat)) / RAD + shift;
    const last = ring.at(-1);
    if (last && lon - last[0] > 180) (shift -= 360), (lon -= 360);
    else if (last && last[0] - lon > 180) (shift += 360), (lon += 360);
    ring.push([lon, lat / RAD]);
  }
  const first = ring[0]!;
  const end = ring.at(-1)!;
  // The edge runs once around the world: the night takes in the pole that is turned away from the sun.
  if (Math.abs(end[0] - first[0]) > 180) {
    const pole = lat0 > 0 ? 90 : -90;
    ring.push([end[0], pole], [first[0], pole]);
  }
  ring.push([...first]);
  // Kept around the middle of the map, whatever turn of the world the ring began in.
  const mid = (Math.min(...ring.map((p) => p[0])) + Math.max(...ring.map((p) => p[0]))) / 2;
  const move = -Math.round(mid / 360) * 360;
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring.map(([x, y]) => [x + move, y])] } };
}

export const nightShapes = (time: SimTime): FeatureCollection<Polygon> => ({ type: 'FeatureCollection', features: STEPS.map((below) => cap(time, below)) });

/** Is the sun down here? */
export function isNight(at: { lat: number; lon: number }, time: SimTime): boolean {
  const s = sunAt(time);
  const up = Math.sin(at.lat * RAD) * Math.sin(s.lat * RAD) + Math.cos(at.lat * RAD) * Math.cos(s.lat * RAD) * Math.cos((at.lon - s.lon) * RAD);
  return up < Math.sin(-STEPS[0]! * RAD);
}
