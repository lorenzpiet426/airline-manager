// Which game week's review was last seen on this device, per game (2026-12-13). Kept out of the save: it is about you.
import { useSyncExternalStore } from 'react';

const KEY = 'am.weekSeen.v1';
type Store = Record<string, number>;

function load(): Store {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Store;
  } catch {
    return {};
  }
}

let store: Store = load();
const listeners = new Set<() => void>();

export const weekKey = (seed: number, airlineId: string): string => `${seed}:${airlineId}`;

/** The quarterly reports read, by the day the quarter closed. */
export const reportSeenKey = (seed: number, airlineId: string): string => `${weekKey(seed, airlineId)}:report`;

export function markWeekSeen(key: string, start: number): void {
  if ((store[key] ?? -Infinity) >= start) return;
  store = { ...store, [key]: start };
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    // Storage blocked: the banner comes back after a reload, nothing worse.
  }
  listeners.forEach((l) => l());
}

export function useWeekSeen(key: string | null): number | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => (key ? (store[key] ?? null) : null),
  );
}
