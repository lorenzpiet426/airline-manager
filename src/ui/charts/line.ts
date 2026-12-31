// Shapes of the small charts (2026-12-31): soft lines that still go through every value and never rise above a peak or
// dip below a low that isn't there (monotone cubic curves, Fritsch and Carlson 1980).

export type Point = readonly [x: number, y: number];

const f = (n: number) => +n.toFixed(2);

/** An SVG path through the points, from left to right. */
export function smoothPath(points: readonly Point[]): string {
  const n = points.length;
  if (n === 0) return '';
  if (n === 1) return `M${f(points[0]![0])},${f(points[0]![1])}`;
  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(points[i + 1]![0] - points[i]![0]);
    slope.push(dx[i]! > 0 ? (points[i + 1]![1] - points[i]![1]) / dx[i]! : 0);
  }
  // Steepness at each point: flat where the line turns, otherwise between its two neighbours.
  const m = points.map((_, i) => {
    if (i === 0) return slope[0]!;
    if (i === n - 1) return slope[n - 2]!;
    const a = slope[i - 1]!;
    const b = slope[i]!;
    return a * b <= 0 ? 0 : (3 * (dx[i - 1]! + dx[i]!)) / ((2 * dx[i]! + dx[i - 1]!) / a + (dx[i]! + 2 * dx[i - 1]!) / b);
  });
  let d = `M${f(points[0]![0])},${f(points[0]![1])}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = points[i]!;
    const [x1, y1] = points[i + 1]!;
    const h = dx[i]! / 3;
    d += `C${f(x0 + h)},${f(y0 + m[i]! * h)} ${f(x1 - h)},${f(y1 - m[i + 1]! * h)} ${f(x1)},${f(y1)}`;
  }
  return d;
}

/** The area between the line and a base (the zero line or the bottom). */
export function areaPath(points: readonly Point[], base: number): string {
  if (points.length < 2) return '';
  return `${smoothPath(points)}L${f(points.at(-1)![0])},${f(base)}L${f(points[0]![0])},${f(base)}Z`;
}

/** Round values for the lines behind a chart: about `count` of them between lo and hi, zero always among them. */
export function niceTicks(lo: number, hi: number, count = 3): number[] {
  const span = hi - lo;
  if (!(span > 0)) return [0];
  const raw = span / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * pow).find((s) => s >= raw) ?? 10 * pow;
  const out: number[] = [];
  for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + step * 1e-9; k++) out.push(k === 0 ? 0 : +(k * step).toPrecision(12));
  return out;
}

/** A column with round corners only at the end away from the zero line. */
export function columnPath(x: number, w: number, zero: number, end: number, r = 4): string {
  const h = Math.abs(end - zero);
  const c = Math.min(r, w / 2, h);
  const s = end < zero ? 1 : -1; // up or down
  return `M${f(x)},${f(zero)}V${f(end + s * c)}Q${f(x)},${f(end)} ${f(x + c)},${f(end)}H${f(x + w - c)}Q${f(x + w)},${f(end)} ${f(x + w)},${f(end + s * c)}V${f(zero)}Z`;
}
