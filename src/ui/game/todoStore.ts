// What the player set aside on the to-do list (2026-12-23), per game on this device. Kept out of the save: it is about
// you, not the airline.
import { useMemo, useSyncExternalStore } from 'react';
import type { Airline, GameState } from '../../engine/state';
import type { EngineWorld } from '../../engine/world';
import { hasFlown } from '../../engine/weekReview';
import { useSettings } from '../../settings/settings';
import { reportSeenKey, useWeekSeen, weekKey } from '../week/weekSeen';
import { restWeeks, todoItems, weekOf, type Aside, type TodoItem } from './todo';

const KEY = 'am.todo.v1';
type Store = Record<string, Aside>;

function load(): Store {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Store;
  } catch {
    return {};
  }
}

let store: Store = load();
const listeners = new Set<() => void>();
const NONE: Aside = {};

function save(next: Store) {
  store = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    // Storage blocked: set aside until the page closes.
  }
  listeners.forEach((l) => l());
}

/** Sets a matter aside until next week (slow ones four weeks); finished entries are dropped on the way. */
export function setAside(game: GameState, item: TodoItem) {
  const key = String(game.seed);
  const now = weekOf(game.time);
  const kept = Object.fromEntries(Object.entries(store[key] ?? {}).filter(([, a]) => now < a.week + a.rest));
  save({ ...store, [key]: { ...kept, [item.id]: { week: now, rest: restWeeks(item), amount: item.amount } } });
}

/** Puts matters back on the list. */
export function bringBack(game: GameState, items: TodoItem[]) {
  const key = String(game.seed);
  const ids = new Set(items.map((i) => i.id));
  save({ ...store, [key]: Object.fromEntries(Object.entries(store[key] ?? {}).filter(([id]) => !ids.has(id))) });
}

/** The to-do list of the airline in view. */
export function useTodo(game: GameState | null, world: EngineWorld | null, airline: Airline | null) {
  const { weekReview } = useSettings();
  const aside = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => (game ? (store[String(game.seed)] ?? NONE) : NONE),
  );
  const seen = useWeekSeen(game && airline ? weekKey(game.seed, airline.id) : null);
  const seenReport = useWeekSeen(game && airline ? reportSeenKey(game.seed, airline.id) : null);
  return useMemo(() => {
    if (!game || !airline) return { open: [], aside: [] };
    const last = game.finance[airline.id]?.history.at(-1)?.start;
    const unseen = weekReview && last !== undefined && hasFlown(game, airline.id) && (seen === null || seen < last) ? last : undefined;
    const report = airline.reports?.filter((r) => r.ready).at(-1);
    return todoItems(game, world, airline, aside, unseen, report && (seenReport === null || seenReport < report.closedAt) ? report : undefined);
  }, [game, world, airline, aside, seen, seenReport, weekReview]);
}
