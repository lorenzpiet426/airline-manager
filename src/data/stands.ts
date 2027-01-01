// Which stands of a real layout can be used at the same time (2027-01-01): many positions have a centre line for one
// wide-body and lines left and right of it for two smaller aircraft.
import type { LayoutStand } from './layoutTypes.ts';

type P = [number, number];
/** The room an aircraft takes, metres (a little less than its span, so that neighbours painted close together still fit). */
export const NARROW = { w: 34, d: 38 };
export const WIDE = { w: 58, d: 62 };

/** The rectangle behind a nose at (x, y) that points to `h` (radians). */
export function standBox(x: number, y: number, h: number, w: number, d: number): P[] {
  const [fx, fy] = [Math.cos(h), Math.sin(h)];
  const at = (side: number, back: number): P => [x - fx * back - fy * side, y - fy * back + fx * side];
  return [at(-w / 2, 0), at(w / 2, 0), at(w / 2, d), at(-w / 2, d)];
}

export function overlap(a: P[], b: P[]): boolean {
  for (const q of [a, b])
    for (let i = 0; i < 2; i++) {
      const [nx, ny] = [q[i + 1]![1] - q[i]![1], q[i]![0] - q[i + 1]![0]];
      const [x, y] = [a.map((p) => p[0] * nx + p[1] * ny), b.map((p) => p[0] * nx + p[1] * ny)];
      if (Math.max(...x) <= Math.min(...y) || Math.max(...y) <= Math.min(...x)) return false;
    }
  return true;
}

const boxes = new WeakMap<LayoutStand, [P[], P[]]>();
function boxOf(s: LayoutStand, wide: boolean): P[] {
  let b = boxes.get(s);
  if (!b) {
    const h = (s.h * Math.PI) / 180;
    boxes.set(s, (b = [standBox(s.x, s.y, h, NARROW.w, NARROW.d), standBox(s.x, s.y, h, WIDE.w, WIDE.d)]));
  }
  return b[wide ? 1 : 0];
}
export const clash = (a: LayoutStand, aWide: boolean, b: LayoutStand, bWide: boolean): boolean => Math.hypot(a.x - b.x, a.y - b.y) < 140 && overlap(boxOf(a, aWide), boxOf(b, bWide));

/** As many stands as can be in use together: those with the fewest others in their way first. */
export function mostStands(list: readonly LayoutStand[], wide = false): LayoutStand[] {
  const ways = new Map(list.map((s) => [s, list.filter((o) => o !== s && clash(s, wide, o, wide)).length]));
  const out: LayoutStand[] = [];
  for (const s of [...list].sort((a, b) => ways.get(a)! - ways.get(b)!)) if (!out.some((o) => clash(o, wide, s, wide))) out.push(s);
  return out;
}
