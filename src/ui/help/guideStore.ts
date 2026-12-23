// Progress of the guided game on this device (2026-12-12): per game, whether the guide is shown and when each screen
// was last opened. Kept out of the save: it is about you, not
// the airline.
import { useSyncExternalStore } from 'react';
import type { Route } from '../navigation';
import type { Seen } from './guide';

export interface GuideGame {
  /** Shown or hidden; unset = the default for this game (on for start-ups). */
  on?: boolean;
  seen: Seen;
}

const KEY = 'am.guide.v1';
type Store = Record<string, GuideGame>;

function load(): Store {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Store;
  } catch {
    return {};
  }
}

let store: Store = load();
const listeners = new Set<() => void>();
const empty: GuideGame = { seen: {} };

function save(next: Store) {
  store = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    // Storage blocked: the guide still works until the page closes.
  }
  listeners.forEach((l) => l());
}

export const guideKey = (seed: number, airlineId: string): string => `${seed}:${airlineId}`;

export function getGuide(key: string): GuideGame {
  return store[key] ?? empty;
}

export function setGuideOn(key: string, on: boolean) {
  save({ ...store, [key]: { ...getGuide(key), on } });
}

/** Records that a screen was opened at a game time (for the first steps). */
export function markOpened(key: string, route: Route, time: number) {
  const g = getGuide(key);
  if (g.seen[route] === time) return;
  save({ ...store, [key]: { ...g, seen: { ...g.seen, [route]: time } } });
}

export function useGuide(key: string | null): GuideGame {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => (key ? getGuide(key) : empty),
  );
}

// "Show me": the element to highlight once the next screen has opened.
let pendingTarget: string | null = null;
export const setPendingTarget = (target: string | null) => {
  pendingTarget = target;
};
export const takePendingTarget = (): string | null => {
  const t = pendingTarget;
  pendingTarget = null;
  return t;
};
