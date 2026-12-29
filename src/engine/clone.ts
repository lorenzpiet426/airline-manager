/**
 * A deep copy of plain game data (objects, arrays, text, numbers), several times faster than structuredClone
 * (2026-12-29: the managers try their ideas on copies of the game, up to a hundred on a busy day).
 */
export function clonePlain<T>(value: T): T {
  if (typeof value !== 'object' || value === null) return value;
  if (Array.isArray(value)) {
    const n = value.length;
    const out = new Array(n);
    for (let i = 0; i < n; i++) {
      const v = value[i];
      out[i] = typeof v === 'object' && v !== null ? clonePlain(v) : v;
    }
    return out as T;
  }
  const from = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const k in from) {
    const v = from[k];
    out[k] = typeof v === 'object' && v !== null ? clonePlain(v) : v;
  }
  return out as T;
}
