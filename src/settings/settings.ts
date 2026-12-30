// Device settings (language, theme). These belong to this device, not to a save game.
// A tiny store: components read it with useSettings() and re-render when it changes.
import { useSyncExternalStore } from 'react';
import { DEFAULT_PLAY_WEEKS, DEFAULT_STOPS, type StopKind } from '../engine/playOn';

export type Language = 'en' | 'de';
export type ThemePreference = 'system' | 'dark' | 'light';
export type MapProjection = 'mercator' | 'globe';

export interface Settings {
  language: Language;
  theme: ThemePreference;
  mapProjection: MapProjection;
  /** Today's weather drawn on the map (detailed weather, 2026-12-12). */
  mapWeather: boolean;
  /** Your routes on the map coloured by last week's result (2026-12-22). */
  mapResults: boolean;
  /** Where the sun is down (2026-12-30). */
  mapNight: boolean;
  /** Travellers and seats from your hub to every destination, as coloured circles (2026-12-30). */
  mapDemand: boolean;
  /** The week in review opens after each game week (2026-12-13). */
  weekReview: boolean;
  /** "End week" shows the days passing on the map (2026-12-28), and how fast. */
  watchWeek: 'off' | 'normal' | 'fast';
  /** Turn-based "play on" (2026-12-19): what stops the game, and the most weeks it runs. */
  playStops: StopKind[];
  playWeeks: number;
  /** Aircraft pictures all drawn to one scale (2026-12-21). */
  aircraftToScale: boolean;
}

const STORAGE_KEY = 'am.settings.v1';

function defaultSettings(): Settings {
  const browserLang = typeof navigator !== 'undefined' ? navigator.language : 'en';
  return {
    language: browserLang.toLowerCase().startsWith('de') ? 'de' : 'en',
    theme: 'system',
    mapProjection: 'mercator',
    mapWeather: false,
    mapResults: false,
    mapNight: true,
    mapDemand: false,
    weekReview: true,
    watchWeek: 'normal',
    playStops: [...DEFAULT_STOPS],
    playWeeks: DEFAULT_PLAY_WEEKS,
    aircraftToScale: false,
  };
}

function load(): Settings {
  const defaults = defaultSettings();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...defaults, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    // Storage blocked (private mode) or corrupt: fall back to defaults.
  }
  return defaults;
}

let current: Settings = load();
const listeners = new Set<() => void>();

export function getSettings(): Settings {
  return current;
}

export function updateSettings(patch: Partial<Settings>): void {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Not fatal: the setting still applies until the page is closed.
  }
  listeners.forEach((listener) => listener());
}

export function subscribeSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribeSettings, getSettings);
}
