// Ground and travel extras (2026-12-22): fast-track security, priority boarding, a chauffeur for business and first,
// and lounge access sold to other classes. Each class has each extra included in the ticket, sold as an extra, or not
// at all; what is typical for the airline's kind of business is already in the calibrated costs and ratings, so only
// the difference counts (as for the onboard product). Modelled from public figures (docs/DATA_SOURCES.md "Ground and
// travel extras"): fast-track lanes cost airlines about US$ 2–5 a passenger where airports sell them (Heathrow, Vienna,
// Frankfurt), passengers buy them for US$ 8–15; priority boarding sells for US$ 6–20 (Ryanair, Wizz Air, easyJet) to
// 5–15 % of passengers; contract lounges charge airlines US$ 25–40 a visit, airlines sell lounge access for US$ 35–70 to
// 1–4 % of economy passengers; chauffeur services (Emirates, Etihad, Virgin Atlantic, Air India) cost US$ 60–200 a ride.
import type { CabinClass } from '../engine/state';

export type GroundExtra = 'fastTrack' | 'priority' | 'lounge' | 'chauffeur';
export type GroundMode = 'none' | 'included' | 'sold';
export const GROUND_EXTRAS: readonly GroundExtra[] = ['fastTrack', 'priority', 'lounge', 'chauffeur'];

/** Which modes each extra can have in a class. Lounges for business and first are the lounge settings (Hub screen). */
export function groundModes(extra: GroundExtra, cls: CabinClass): readonly GroundMode[] {
  const premium = cls === 'J' || cls === 'F';
  switch (extra) {
    case 'fastTrack':
    case 'priority':
      return ['none', 'included', 'sold'];
    case 'lounge':
      return premium ? [] : ['none', 'sold'];
    case 'chauffeur':
      return premium ? ['none', 'included'] : [];
  }
}

/** Per passenger, US$ 2025; t = 0 short … 1 long haul. Points like the seat score (cabins.ts). */
export const GROUND = {
  fastTrack: {
    costUsd: 3,
    points: (t: number, premium: boolean) => (premium ? 2 - t : 1.5 - 0.5 * t),
    sold: { take: (cls: CabinClass) => (cls === 'W' ? 0.06 : 0.03), priceUsd: (t: number) => 10 + 4 * t },
  },
  priority: {
    costUsd: 0.3,
    points: (t: number, premium: boolean) => (premium ? 1 - 0.5 * t : 0.6 - 0.3 * t),
    sold: { take: (cls: CabinClass) => (cls === 'W' ? 0.12 : 0.08), priceUsd: (t: number) => 8 + 8 * t },
  },
  lounge: {
    /** A contract lounge's fee a visit (an own lounge at the airport costs about half). */
    costUsd: 28,
    points: (_t: number, _premium: boolean) => 0,
    sold: { take: (cls: CabinClass) => (cls === 'W' ? 0.05 : 0.02), priceUsd: (t: number) => 40 + 20 * t },
  },
  chauffeur: {
    costUsd: 70,
    costLongUsd: 140,
    points: (t: number, _premium: boolean, first = false) => (first ? 3 + 4 * t : 2 + 3 * t),
    sold: { take: () => 0, priceUsd: () => 0 },
  },
};

/** Bags (2026-12-22): a fare bucket can include the checked bag or not, whatever the airline's rule. */
export type BagRule = 'included' | 'paid';
