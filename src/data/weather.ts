// Detailed weather (2026-12-12): what each kind of weather does to flights. The airports' climates come from NOAA's
// station reports (tools/build-weather.ts → generated/weather.json); these are the operational effects.
//  - Fog: low-visibility procedures cut an airport's landing rate to about half (ICAO Doc 9365; at Vienna and Frankfurt
//    arrival rates fall from 40–60 to 20–30 an hour), mostly mornings; ATC holds departures to busy airports, some
//    flights are cancelled there.
//  - Snow: every departure is de-iced (Type I/IV fluid; ≈ US$ 1,000–3,000 for a narrow-body, more for wide-bodies;
//    10–30 minutes in the queue); heavy snow closes runways for clearing.
//  - Thunderstorms: build in the afternoon and evening, stop ground handling (lightning) and block approaches: long
//    delays, some diversions.
//  - Strong wind: crosswinds and gusts cause go-arounds, slower arrival rates, sometimes diversions.
//  - Heavy rain: slower arrival rates.
export type WxKind = 'fog' | 'snow' | 'storm' | 'wind' | 'rain';
export const WX_KINDS: readonly WxKind[] = ['fog', 'snow', 'storm', 'wind', 'rain'];

/** Weather systems: spacing of the noise lattice in degrees (≈ 450–550 km: a front or fog spell covers a region) … */
export const WX_SPACE_DEG = 5;
/** … and in days per kind (fitted so runs of days match the stations' 2015–2024 records, see DATA_SOURCES). */
export const WX_TIME_DAYS: Readonly<Record<WxKind, number>> = { fog: 1.6, snow: 1.6, storm: 1.2, wind: 1.6, rain: 1.2 };

/** Hours (local) when each kind hurts most; outside them the effect is this share. */
export const WX_HOURS: Readonly<Record<WxKind, [number, number, number]>> = {
  fog: [4, 11, 0.25],
  snow: [0, 24, 1],
  storm: [12, 22, 0.3],
  wind: [0, 24, 1],
  rain: [0, 24, 1],
};

/** Delay per flight: chance × severity, mean minutes × (1 + severity); arrivals and departures separately. */
export const WX_DELAY: Readonly<Record<WxKind, { dep: [number, number]; arr: [number, number] }>> = {
  fog: { dep: [0.35, 18], arr: [0.6, 28] },
  snow: { dep: [0.75, 20], arr: [0.35, 18] },
  storm: { dep: [0.3, 20], arr: [0.4, 22] },
  wind: { dep: [0.1, 12], arr: [0.3, 15] },
  rain: { dep: [0.1, 10], arr: [0.2, 12] },
};
/** Busy (coordinated) airports lose more to a cut landing rate: delays × this at slot airports. */
export const WX_CONGESTED = 1.5;

/** Cancellations: at slot airports in thick fog ATC cuts arrivals (share × (severity − from)); heavy snow closes runways. */
export const WX_CANCEL: Readonly<Partial<Record<WxKind, { from: number; share: number; busyOnly?: boolean }>>> = {
  fog: { from: 0.6, share: 0.35, busyOnly: true },
  snow: { from: 0.7, share: 0.7 },
  storm: { from: 0.85, share: 0.3 },
  wind: { from: 0.9, share: 0.3 },
};
/** Diversions at the destination (chance × (severity − from) / (1 − from)). */
export const WX_DIVERT: Readonly<Partial<Record<WxKind, { from: number; chance: number }>>> = {
  fog: { from: 0.85, chance: 0.06 },
  storm: { from: 0.6, chance: 0.08 },
  wind: { from: 0.6, chance: 0.08 },
  snow: { from: 0.85, chance: 0.04 },
};

/** De-icing per departure in snow (2025 US dollars): base + per seat. */
export const DEICE_USD = { base: 400, perSeat: 7 } as const;
/** Weather cancellations: passengers rebooked and looked after (EUR each; no EU 261 compensation: extraordinary). */
export const WX_CANCEL_CARE_EUR = 35;

/** Where an airport has no station data: a rough climate by latitude (per mille of days, northern months). */
export const FALLBACK_CLIMATE = { snowWinter: 70, stormSummer: 90, fogAutumn: 40, wind: 25, rain: 20 } as const;
