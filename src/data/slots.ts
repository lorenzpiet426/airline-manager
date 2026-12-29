// Slot-coordinated airports (Phase 7.2): IATA "Level 3" airports, where every take-off and landing needs a slot that an
// independent coordinator allocates each season (IATA Worldwide Airport Slot Guidelines; about 215 airports in summer
// 2025, more than half of them in Europe). The game lists the busiest of them, entered by hand (read 2026-10-29).
// `capacity` = declared movements per hour (published by the coordinators: ACL for the UK, FHKD for Germany, SCA for
// Austria …; rounded, partly estimated — "modelled"); `use` = how full the peak hours are today (1 = no free slots,
// Heathrow), estimated from the airports' published capacity reports. Slots can be bought where the law allows trading
// ("secondary trading": the UK, and the US slot-controlled airports); `pairUsd` = price of a daily slot pair at the peak
// (2016 dollars: SAS sold a Heathrow pair for $60 m in 2014, Oman Air paid $75 m in 2016).

export interface SlotAirport {
  id: string;
  capacity: number;
  use: number;
  pairUsd?: number;
}

export const SLOT_PRICE_YEAR = 2016;

/**
 * Coordinated airports added on 2026-12-29 after IATA's own list (WASG Annex 12.7, read that day): holiday and regional
 * airports the first list left out. Capacity and use are estimates. Some are coordinated in one season only (Faro, Ibiza,
 * the Greek islands and Antalya in summer, Innsbruck in winter); the game treats them alike all year, which outside
 * their busy season hardly ever refuses a flight.
 */
export const ADDED_SLOT_AIRPORTS: readonly SlotAirport[] = [
  // Portugal and Spain
  { id: 'LPPR', capacity: 26, use: 0.75 },
  { id: 'LPMA', capacity: 14, use: 0.75 },
  { id: 'LPFR', capacity: 26, use: 0.75 },
  { id: 'LEMG', capacity: 50, use: 0.8 },
  { id: 'LEAL', capacity: 40, use: 0.75 },
  { id: 'LEIB', capacity: 36, use: 0.85 },
  { id: 'LEMH', capacity: 24, use: 0.75 },
  { id: 'GCTS', capacity: 44, use: 0.7 },
  { id: 'GCXO', capacity: 30, use: 0.6 },
  { id: 'GCLP', capacity: 50, use: 0.6 },
  { id: 'GCRR', capacity: 30, use: 0.65 },
  { id: 'GCFV', capacity: 28, use: 0.6 },
  { id: 'LEVC', capacity: 36, use: 0.7 },
  { id: 'LEBB', capacity: 28, use: 0.6 },
  // Italy
  { id: 'LIPZ', capacity: 38, use: 0.8 },
  { id: 'LIME', capacity: 26, use: 0.9 },
  { id: 'LIRN', capacity: 30, use: 0.85 },
  { id: 'LICC', capacity: 22, use: 0.85 },
  { id: 'LIPE', capacity: 24, use: 0.8 },
  { id: 'LIRQ', capacity: 15, use: 0.9 },
  { id: 'LICJ', capacity: 20, use: 0.65 },
  { id: 'LIBD', capacity: 16, use: 0.65 },
  { id: 'LIEE', capacity: 16, use: 0.6 },
  { id: 'LIMF', capacity: 18, use: 0.5 },
  { id: 'LIEO', capacity: 22, use: 0.75 },
  // Greek islands and Antalya
  { id: 'LGIR', capacity: 20, use: 0.8 },
  { id: 'LGRP', capacity: 22, use: 0.75 },
  { id: 'LGKR', capacity: 14, use: 0.75 },
  { id: 'LGSA', capacity: 14, use: 0.7 },
  { id: 'LGKO', capacity: 12, use: 0.7 },
  { id: 'LGSR', capacity: 12, use: 0.9 },
  { id: 'LGMK', capacity: 12, use: 0.85 },
  { id: 'LGZA', capacity: 10, use: 0.8 },
  { id: 'LTAI', capacity: 60, use: 0.8 },
  // Rest of Europe and Israel
  { id: 'LFMN', capacity: 50, use: 0.75 },
  { id: 'LFRS', capacity: 20, use: 0.7 },
  { id: 'EGGW', capacity: 35, use: 0.85 },
  { id: 'EGBB', capacity: 40, use: 0.6 },
  { id: 'EGGD', capacity: 26, use: 0.75 },
  { id: 'EHEH', capacity: 20, use: 0.9 },
  { id: 'EHRD', capacity: 14, use: 0.9 },
  { id: 'EKBI', capacity: 24, use: 0.5 },
  { id: 'EPKK', capacity: 30, use: 0.7 },
  { id: 'EDDK', capacity: 52, use: 0.5 },
  { id: 'EDDV', capacity: 35, use: 0.4 },
  { id: 'LOWI', capacity: 14, use: 0.75 },
  { id: 'ENBR', capacity: 38, use: 0.5 },
  { id: 'ENZV', capacity: 30, use: 0.4 },
  { id: 'ENVA', capacity: 28, use: 0.4 },
  { id: 'LROP', capacity: 40, use: 0.6 },
  { id: 'LLBG', capacity: 46, use: 0.8 },
  // Asia, Australia, Africa
  { id: 'RPLL', capacity: 48, use: 0.98 },
  { id: 'VVTS', capacity: 44, use: 0.95 },
  { id: 'VVNB', capacity: 42, use: 0.85 },
  { id: 'VTBD', capacity: 57, use: 0.8 },
  { id: 'VTSP', capacity: 25, use: 0.95 },
  { id: 'WADD', capacity: 32, use: 0.9 },
  { id: 'RKPC', capacity: 35, use: 0.98 },
  { id: 'RKSS', capacity: 41, use: 0.85 },
  { id: 'RKPK', capacity: 26, use: 0.9 },
  { id: 'RJFF', capacity: 38, use: 0.95 },
  { id: 'ZGSZ', capacity: 60, use: 0.95 },
  { id: 'YMML', capacity: 56, use: 0.7 },
  { id: 'YBBN', capacity: 60, use: 0.6 },
  { id: 'OEJN', capacity: 60, use: 0.8 },
  { id: 'FAOR', capacity: 60, use: 0.6 },
  { id: 'FACT', capacity: 30, use: 0.7 },
];

export const SLOT_AIRPORTS: readonly SlotAirport[] = [
  // United Kingdom and Ireland (trading allowed in the UK)
  { id: 'EGLL', capacity: 88, use: 1.0, pairUsd: 60_000_000 },
  { id: 'EGKK', capacity: 55, use: 0.97, pairUsd: 6_000_000 },
  { id: 'EGSS', capacity: 50, use: 0.85, pairUsd: 1_500_000 },
  { id: 'EGLC', capacity: 45, use: 0.8, pairUsd: 2_000_000 },
  { id: 'EGCC', capacity: 61, use: 0.75, pairUsd: 1_000_000 },
  { id: 'EIDW', capacity: 48, use: 0.9 },
  // Western and central Europe
  { id: 'LFPG', capacity: 120, use: 0.85 },
  { id: 'LFPO', capacity: 72, use: 0.95 },
  { id: 'EHAM', capacity: 68, use: 0.98 },
  { id: 'EBBR', capacity: 74, use: 0.8 },
  { id: 'EDDF', capacity: 104, use: 0.92 },
  { id: 'EDDM', capacity: 90, use: 0.8 },
  { id: 'EDDL', capacity: 47, use: 0.9 },
  { id: 'EDDH', capacity: 53, use: 0.7 },
  { id: 'EDDB', capacity: 52, use: 0.7 },
  { id: 'EDDS', capacity: 40, use: 0.6 },
  { id: 'LOWW', capacity: 74, use: 0.7 },
  { id: 'LSZH', capacity: 66, use: 0.95 },
  { id: 'LSGG', capacity: 40, use: 0.85 },
  { id: 'LIRF', capacity: 90, use: 0.8 },
  { id: 'LIML', capacity: 18, use: 0.95 },
  { id: 'LIMC', capacity: 70, use: 0.7 },
  { id: 'LEMD', capacity: 100, use: 0.85 },
  { id: 'LEBL', capacity: 78, use: 0.9 },
  { id: 'LEPA', capacity: 66, use: 0.9 },
  { id: 'LPPT', capacity: 40, use: 0.98 },
  { id: 'LGAV', capacity: 64, use: 0.8 },
  { id: 'LTFM', capacity: 120, use: 0.8 },
  { id: 'LTFJ', capacity: 44, use: 0.9 },
  { id: 'EKCH', capacity: 83, use: 0.7 },
  { id: 'ESSA', capacity: 82, use: 0.6 },
  { id: 'ENGM', capacity: 72, use: 0.65 },
  { id: 'EFHK', capacity: 75, use: 0.55 },
  { id: 'EPWA', capacity: 42, use: 0.8 },
  { id: 'LKPR', capacity: 46, use: 0.65 },
  { id: 'LHBP', capacity: 50, use: 0.65 },
  // Middle East and Asia
  { id: 'OMDB', capacity: 70, use: 0.95 },
  { id: 'OTHH', capacity: 70, use: 0.7 },
  { id: 'RJTT', capacity: 90, use: 0.98 },
  { id: 'RJAA', capacity: 68, use: 0.9 },
  { id: 'RJBB', capacity: 60, use: 0.75 },
  { id: 'RKSI', capacity: 90, use: 0.85 },
  { id: 'VHHH', capacity: 68, use: 0.95 },
  { id: 'WSSS', capacity: 68, use: 0.9 },
  { id: 'ZBAA', capacity: 88, use: 0.95 },
  { id: 'ZSPD', capacity: 74, use: 0.9 },
  { id: 'ZGGG', capacity: 65, use: 0.9 },
  { id: 'RCTP', capacity: 50, use: 0.85 },
  { id: 'VTBS', capacity: 68, use: 0.95 },
  { id: 'WMKK', capacity: 78, use: 0.7 },
  { id: 'VIDP', capacity: 80, use: 0.95 },
  { id: 'VABB', capacity: 46, use: 0.98 },
  { id: 'YSSY', capacity: 80, use: 0.95 },
  // Americas (US slot-controlled airports: transfers between airlines allowed)
  { id: 'KJFK', capacity: 81, use: 0.95, pairUsd: 25_000_000 },
  { id: 'KLGA', capacity: 71, use: 0.98, pairUsd: 10_000_000 },
  { id: 'KDCA', capacity: 67, use: 0.98, pairUsd: 10_000_000 },
  { id: 'KEWR', capacity: 79, use: 0.9 },
  { id: 'CYYZ', capacity: 90, use: 0.85 },
  { id: 'MMMX', capacity: 61, use: 0.98 },
  { id: 'SBGR', capacity: 58, use: 0.85 },
  ...ADDED_SLOT_AIRPORTS,
];

export const slotAirport = (() => {
  const map = new Map(SLOT_AIRPORTS.map((a) => [a.id, a]));
  return (id: string): SlotAirport | undefined => map.get(id);
})();

/**
 * How busy an hour of the day is compared with the busiest one (local time): hub airports have morning and evening
 * peaks and quiet nights. Fitted roughly to the hourly movement profiles in airports' capacity reports.
 */
export const HOUR_PROFILE: readonly number[] = [
  0.1, 0.05, 0.03, 0.03, 0.05, 0.3, 0.8, 1, 0.95, 0.9, 0.85, 0.8, 0.8, 0.85, 0.85, 0.9, 0.95, 1, 1, 0.95, 0.85, 0.7, 0.5, 0.25,
];
