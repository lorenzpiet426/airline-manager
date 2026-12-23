// The routes or aircraft list as it was last shown (filter, search, sorting), so the detail pages can step through it.
const shown: Record<'network' | 'fleet', string[]> = { network: [], fleet: [] };

export const rememberOrder = (list: 'network' | 'fleet', ids: string[]): void => {
  shown[list] = ids;
};

export function stepsOf(list: 'network' | 'fleet', id: string): { prev?: string; next?: string; at: number; count: number } {
  const ids = shown[list];
  const at = ids.indexOf(id);
  if (at < 0) return { at, count: 0 };
  return { prev: ids[at - 1], next: ids[at + 1], at, count: ids.length };
}
