import { describe, expect, it } from 'vitest';
import { columnPath, niceTicks, smoothPath, type Point } from './line';

/** Values along the drawn curve. */
function heights(d: string): number[] {
  const n = d.match(/-?[\d.]+/g)!.map(Number);
  const out: number[] = [];
  let y0 = n[1]!;
  for (let i = 2; i < n.length; i += 6) {
    const [, a, , b, , c] = n.slice(i, i + 6) as [number, number, number, number, number, number];
    for (let t = 0; t <= 1.0001; t += 0.05) out.push((1 - t) ** 3 * y0 + 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t ** 3 * c);
    y0 = c;
  }
  return out;
}

describe('chart shapes', () => {
  it('draws a soft line through every value that never overshoots', () => {
    const points: Point[] = [[0, 10], [1, 10], [2, 80], [3, 20], [7, 25], [8, 90]];
    const ys = heights(smoothPath(points));
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(9.99);
    expect(Math.max(...ys)).toBeLessThanOrEqual(90.01);
    for (const [, y] of points) expect(ys.some((v) => Math.abs(v - y) < 0.02)).toBe(true);
    expect(smoothPath([])).toBe('');
  });

  it('finds round values with zero among them', () => {
    expect(niceTicks(-5.7e6, 2.1e6)).toEqual([-5e6, 0]);
    expect(niceTicks(0, 100)).toEqual([0, 50, 100]);
    expect(niceTicks(0, 0)).toEqual([0]);
  });

  it('keeps tiny columns inside their height', () => {
    expect(columnPath(0, 20, 50, 49)).toContain('V50Q');
  });
});
