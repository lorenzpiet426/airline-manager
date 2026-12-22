// Paid extras on board (2026-12-22): seats with more legroom (exit and front rows), an empty middle seat next to you,
// meals ordered ahead, duty-free and shopping on board, and Wi-Fi sold in plans. Like the ground extras, each class has
// each extra in one mode, and only the difference from what is typical for the airline's kind counts (the calibrated
// costs and ratings already include the typical). Modelled from public figures (docs/DATA_SOURCES.md "Paid extras on
// board"):
// - Extra-legroom seats: US$ 15–40 short haul (Lufthansa Group, BA, easyJet "Extra legroom"), US$ 60–150 long haul;
//   about 5–8 % of economy passengers buy one. Network airlines sell them since about 2012; before, they were given out
//   at check-in. Passengers dislike paying for what used to be free (a little on the rating).
// - Empty middle seat ("neighbour-free seat": Lufthansa Group, Etihad, Air Europa): US$ 25–40 short, 80–150 long haul,
//   offered only on flights with empty seats; 1–2 % buy.
// - Meals ordered ahead (Austrian, Lufthansa "Delights", Eurowings, British Airways "Speedbird Café" pre-order, Jet2):
//   US$ 10–25, 3–8 % of passengers, catering costs about 45 % of the price.
// - Duty-free and shopping on board: airlines keep about US$ 0.4–1.6 a passenger (more in premium cabins, on long and
//   leisure flights; Ryanair's onboard sales ≈ €3.5 a passenger incl. food); the trolley rounds and announcements cost
//   a little on the rating, the crew earns a commission.
// - Wi-Fi in plans (free messaging + browsing + streaming, e.g. Emirates, Qatar, Lufthansa from 2016): about 1.8 × as
//   many passengers pay, at about 60 % of a single price; free messaging earns a little goodwill.
import type { CabinClass } from '../engine/state';

export type SaleExtra = 'legroom' | 'emptyMiddle' | 'preorder' | 'dutyFree' | 'wifiPlans';
/** 'included' = free to passengers, 'sold' = for a fee, 'none' = not offered; Wi-Fi: 'sold' one price, 'tiers' in plans. */
export type SaleMode = 'none' | 'included' | 'sold' | 'tiers';
export const SALE_EXTRAS: readonly SaleExtra[] = ['legroom', 'emptyMiddle', 'preorder', 'dutyFree', 'wifiPlans'];

/** Which modes each extra can have in a class (`seatsPaid`: the airline sells all seats, so legroom is sold with them). */
export function saleModes(extra: SaleExtra, cls: CabinClass, seatsPaid = false): readonly SaleMode[] {
  const cheap = cls === 'Y' || cls === 'W';
  switch (extra) {
    case 'legroom':
      return cheap && !seatsPaid ? ['included', 'sold'] : [];
    case 'emptyMiddle':
      return cls === 'Y' ? ['none', 'sold'] : [];
    case 'preorder':
      return cheap ? ['none', 'sold'] : [];
    case 'dutyFree':
      return ['none', 'sold'];
    case 'wifiPlans':
      return ['sold', 'tiers'];
  }
}

/** Per passenger, US$ 2025; t = 0 short … 1 long haul; points like the seat score (cabins.ts). */
export const SALES_ON_BOARD = {
  legroom: {
    take: (cls: CabinClass) => (cls === 'W' ? 0.04 : 0.06),
    priceUsd: (t: number) => 20 + 80 * t,
    /** Points of selling them against giving them out. */
    soldPoints: (t: number) => -(0.6 + 0.6 * t),
    /** Sold by network and regional airlines from this year. */
    soldFrom: 2012,
  },
  emptyMiddle: { take: (t: number) => 0.012 + 0.008 * t, priceUsd: (t: number) => 30 + 90 * t, from: 2010 },
  preorder: { take: (t: number) => 0.04 + 0.03 * t, priceUsd: (t: number) => 12 + 10 * t, costShare: 0.45, points: 0.3 },
  dutyFree: {
    /** What the airline keeps a passenger (premium cabins × 2). */
    netUsd: (t: number, premium: boolean) => (0.4 + 0.8 * t) * (premium ? 2 : 1),
    points: -0.3,
  },
  wifiPlans: { takeFactor: 1.8, priceFactor: 0.6, points: (t: number) => 0.8 + 0.7 * t, from: 2014 },
};
