// The look of the cabin (2026-12-26, product redesign step 3): colours, seat covers and light. Weights after reports on
// E-Leather (1.5 kg against 2.7 kg for natural leather) and LED lights (about 50 kg lighter on an A320, fitted in under six
// hours); prices, cleaning costs and points are modelled (docs/DATA_SOURCES.md "Food, drink and the look of the cabin").
export type CoverId = 'fabric' | 'leather' | 'light';
export type LightId = 'white' | 'mood';
export type ThemeId = 'livery' | 'night' | 'warm' | 'bright';

export const COVERS: readonly CoverId[] = ['fabric', 'leather', 'light'];
export const LIGHTS: readonly LightId[] = ['white', 'mood'];
export const THEMES: readonly ThemeId[] = ['livery', 'night', 'warm', 'bright'];

export interface CabinLook {
  cover: CoverId;
  light: LightId;
  theme: ThemeId;
}

export const COVER: Record<CoverId, { usdPerSeat: number; kg: number; monthlyPerSeat: number; from: number; points: (t: number) => number }> = {
  fabric: { usdPerSeat: 120, kg: 1.6, monthlyPerSeat: 4.5, from: 0, points: (t) => 0.8 * t },
  leather: { usdPerSeat: 380, kg: 2.7, monthlyPerSeat: 2, from: 0, points: (t) => 1 - 0.4 * t },
  light: { usdPerSeat: 260, kg: 1.5, monthlyPerSeat: 1.8, from: 2007, points: (t) => 0.6 - 0.1 * t },
};
export const LIGHT = {
  moodFrom: 2009,
  usd: { turboprop: 25_000, regional: 45_000, narrowbody: 70_000, widebody: 240_000 },
  kg: { turboprop: 0, regional: -20, narrowbody: -50, widebody: -110 },
  points: (t: number) => 0.4 + 1.8 * t,
};
/** Carpets, curtains and wall trims in the new colours. */
export const TRIM_USD = { turboprop: 3_000, regional: 5_000, narrowbody: 9_000, widebody: 28_000 };
/** Types built with coloured light from the start, and the year other new aircraft came with it. */
export const MOOD_TYPES: ReadonlySet<string> = new Set(['B788', 'B789', 'B78X', 'A359', 'A35K', 'A388', 'B748', 'B779', 'A339', 'A338', 'BCS1', 'BCS3', 'A20N', 'A21N', 'A19N', 'B37M', 'B38M', 'B39M', 'B3XM', 'E290', 'E295']);
export const MOOD_BUILT_FROM = 2013;
/** One aircraft per so many in the fleet gets the new look each night. */
export const LOOK_FLEET_PER_NIGHT = 60;
export const LOOK_YEARS = 6;
