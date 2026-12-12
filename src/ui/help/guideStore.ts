// Progress of the guided game on this device (2026-12-12): per game, whether the guide is shown, when each screen was
// last opened, and which weekly-routine screens were opened this game week. Kept out of the save: it is about you, not
// the airline.
import { useSyncExternalStore } from 'react';
import type { Route } from '../navigation';
import type { Seen } from './guide';

export interface GuideGame {
  /** Shown or hidden; unset = the default for this game (on for start-ups). */
  on?: boolean;
  seen: Seen;
  /** The game week and the screens opened in it (for the weekly routine's ticks). */
  week?: number;
  opened?: string[];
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

/** Records that a screen was opened at a game time (for first steps) and in which game week (for the routine). */
export function markOpened(key: string, route: Route, query: string, time: number, week: number) {
  const g = getGuide(key);
  const id = query ? `${route}?${query}` : route;
  const opened = g.week === week ? g.opened ?? [] : [];
  if (g.seen[route] === time && opened.includes(id)) return;
  save({ ...store, [key]: { ...g, seen: { ...g.seen, [route]: time }, week, opened: opened.includes(id) ? opened : [...opened, id] } });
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
