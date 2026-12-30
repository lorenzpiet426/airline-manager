import { describe, expect, it } from 'vitest';
import { simTime } from '../../engine/time';
import { isNight, nightShapes, sunAt } from './night';

const VIE = { lat: 48.11, lon: 16.57 };
const minutes = (h: number, m = 0) => h * 60 + m;

describe('day and night', () => {
  it('the sun stands over the tropics at midsummer and over the equator in March', () => {
    expect(sunAt(simTime(2026, 6, 21) + minutes(12)).lat).toBeCloseTo(23.44, 1);
    expect(Math.abs(sunAt(simTime(2026, 3, 20) + minutes(15)).lat)).toBeLessThan(0.1);
    // The sun is over Greenwich around noon UTC (up to 16 minutes off over the year).
    expect(Math.abs(sunAt(simTime(2026, 11, 3) + minutes(12)).lon)).toBeLessThan(4.3);
  });

  it('sunset in Vienna on 21 June 2026 is at about 18:58 UTC, on 21 December at about 15:03', () => {
    expect(isNight(VIE, simTime(2026, 6, 21) + minutes(18, 50))).toBe(false);
    expect(isNight(VIE, simTime(2026, 6, 21) + minutes(19, 6))).toBe(true);
    expect(isNight(VIE, simTime(2026, 12, 21) + minutes(14, 55))).toBe(false);
    expect(isNight(VIE, simTime(2026, 12, 21) + minutes(15, 11))).toBe(true);
  });

  it('the shapes agree with the sun, closed and without jumps, all year round', () => {
    for (const month of [1, 3, 6, 9, 12]) {
      for (const hour of [0, 5, 12, 19]) {
        const time = simTime(2026, month, 20) + minutes(hour);
        const [dark] = nightShapes(time).features;
        const ring = dark!.geometry.coordinates[0]!;
        expect(ring[0]).toEqual(ring.at(-1));
        for (const p of [VIE, { lat: 40.6, lon: -73.8 }, { lat: -33.9, lon: 151.2 }, { lat: 1.4, lon: 104 }, { lat: 64, lon: -22 }]) {
          const inside = [-360, 0, 360].some((d) => within(ring as [number, number][], p.lon + d, p.lat));
          expect(inside, `${month}/${hour} ${p.lat}`).toBe(isNight(p, time));
        }
      }
    }
  });
});

function within(ring: [number, number][], x: number, y: number) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
