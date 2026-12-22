// Aircraft noise rules (Phase 12.3), entered by hand from public sources (read 2026-12-10; see docs/DATA_SOURCES.md).
//
// Noise certification (ICAO Annex 16 Vol. I): jets are certified against limits that depend on weight and engines.
//  - Chapter 2: the early jets (707, DC-8, DC-9, 727, 737-100/200, One-Eleven, Trident, Tu-134/154, Il-62/86 …).
//  - Chapter 3 (from 1977): the cumulative margin below its limits (three measuring points, EPNdB) says how quiet a type
//    is. Chapter 4 (from 2006) = ≥ 10 EPNdB below Chapter 3, Chapter 14 (from 2017/2020) = ≥ 17 below.
// `margin` = a typical cumulative margin below the Chapter 3 limits (EPNdB) of the type in service (modelled from
// EASA type-certificate noise data sheets where published, else from its engine generation). Chapter 2 types: negative.
//
// Bans of Chapter 2 jets: USA (Airport Noise and Capacity Act 1990: Stage 2 above 75,000 lb out from 31 Dec 1999;
// FAA Modernization and Reform Act 2012: all Stage 2 jets from 31 Dec 2015); EU (Directive 92/14/EEC: from 1 Apr 2002);
// other states that phased them out in 2002 (modelled). Hush kits made many Chapter 2 jets "Chapter 3" (marginally).
// "Marginally compliant" Chapter 3 aircraft (margin < 5 EPNdB: Directive 2002/30/EC; < 10 EPNdB: Regulation (EU)
// 598/2014 from 13 June 2016) may be kept out of EU airports at night (operating restrictions).

export interface NoiseCert {
  /** Cumulative margin below the Chapter 3 limits (EPNdB); negative = Chapter 2. */
  margin: number;
  /** A hush kit exists (Chapter 2 → Chapter 3, marginally): price (USD of its time) and days in the shop. */
  hushkit?: { priceUsd: number; year: number; days: number };
}

/** Types by id (others: from their entry into service, see `marginOf`). */
export const NOISE_CERT: Readonly<Record<string, NoiseCert>> = {
  // Chapter 2 jets (and hush kits where they were made: Quiet 707, FedEx/Raisbeck 727, Nordam/ABS 737-200, ABS DC-9,
  // Stage 3 One-Eleven); priced 1990–2000 at about $1.5–3 m.
  B701: { margin: -8 }, COMT: { margin: -12 }, S210: { margin: -6 }, B720: { margin: -6 }, DC85: { margin: -6 },
  B703: { margin: -5, hushkit: { priceUsd: 3_000_000, year: 1995, days: 21 } },
  'B703-F': { margin: -5, hushkit: { priceUsd: 3_000_000, year: 1995, days: 21 } },
  B721: { margin: -4, hushkit: { priceUsd: 2_200_000, year: 1995, days: 14 } },
  TRID: { margin: -5 }, VC10: { margin: -7 },
  BA11: { margin: -3, hushkit: { priceUsd: 1_500_000, year: 1995, days: 14 } },
  DC86: { margin: -5 }, 'DC86-F': { margin: -5 },
  DC93: { margin: -3, hushkit: { priceUsd: 1_500_000, year: 1995, days: 14 } },
  IL62: { margin: -6 }, T134: { margin: -4 },
  B731: { margin: -3, hushkit: { priceUsd: 1_800_000, year: 1995, days: 14 } },
  B732: { margin: -3, hushkit: { priceUsd: 1_800_000, year: 1995, days: 14 } },
  YK40: { margin: -2 }, F28: { margin: -1 },
  B722: { margin: -2, hushkit: { priceUsd: 2_500_000, year: 1995, days: 14 } },
  'B722-F': { margin: -2, hushkit: { priceUsd: 2_500_000, year: 1995, days: 14 } },
  T154: { margin: -4 }, IL86: { margin: -3 },
  DC95: { margin: -2, hushkit: { priceUsd: 1_500_000, year: 1995, days: 14 } },
  // Concorde: not certified to Chapter 2/3 at all; exempted from the phase-outs by name (see CONCORDE below).
  CONC: { margin: -15 },
  // Early wide-bodies and the 1980s: Chapter 3, many of them marginally.
  B741: { margin: 1 }, B742: { margin: 2 }, 'B742-F': { margin: 2 }, B74S: { margin: 3 }, B743: { margin: 4 },
  DC10: { margin: 3 }, 'DC10-F': { margin: 3 }, L101: { margin: 5 }, A30B: { margin: 4 }, 'A30B-F': { margin: 4 },
  YK42: { margin: 2 }, MD82: { margin: 5 }, MD87: { margin: 6 }, B762: { margin: 8 }, B462: { margin: 15 },
  B752: { margin: 12 }, 'B752-F': { margin: 12 }, B733: { margin: 9 }, B734: { margin: 9 }, B735: { margin: 10 },
  A310: { margin: 9 }, A306: { margin: 9 }, A320: { margin: 12 }, B763: { margin: 10 }, 'B763-F': { margin: 10 },
  'B763-BCF': { margin: 10 }, F100: { margin: 15 }, F70: { margin: 18 }, B744: { margin: 8 }, 'B744-F': { margin: 8 },
  MD11: { margin: 9 }, 'MD11-F': { margin: 9 }, IL96: { margin: 10 }, T204: { margin: 10 }, MD90: { margin: 14 },
  A321: { margin: 10 }, 'A321-F': { margin: 10 }, 'A320-F': { margin: 12 }, A319: { margin: 14 }, A318: { margin: 16 },
  A342: { margin: 14 }, A343: { margin: 14 }, A345: { margin: 15 }, A346: { margin: 15 },
  A332: { margin: 14 }, A333: { margin: 14 }, 'A332-F': { margin: 14 }, 'A333-F': { margin: 14 },
  B736: { margin: 12 }, B737: { margin: 12 }, B738: { margin: 11 }, 'B738-F': { margin: 11 }, B739: { margin: 11 },
  B753: { margin: 12 }, B764: { margin: 12 }, B712: { margin: 17 }, B772: { margin: 14 }, B773: { margin: 12 },
  B77W: { margin: 16 }, 'B77W-F': { margin: 16 }, B77L: { margin: 16 }, 'B77L-F': { margin: 16 },
  B748: { margin: 15 }, 'B748-F': { margin: 15 }, A388: { margin: 22 },
  CRJ1: { margin: 18 }, CRJ2: { margin: 18 }, CRJ7: { margin: 18 }, CRJ9: { margin: 18 }, CRJX: { margin: 17 },
  E135: { margin: 18 }, E145: { margin: 18 }, J328: { margin: 20 }, RJ1H: { margin: 18 },
  E170: { margin: 18 }, E175: { margin: 18 }, E190: { margin: 17 }, E195: { margin: 17 }, SU95: { margin: 17 },
  AJ27: { margin: 13 },
  // Today's generation (Chapter 14).
  B788: { margin: 22 }, B789: { margin: 22 }, B78X: { margin: 20 }, A359: { margin: 20 }, A35K: { margin: 18 },
  A35F: { margin: 18 }, A339: { margin: 20 }, A338: { margin: 20 }, A20N: { margin: 18 }, A19N: { margin: 19 },
  A21N: { margin: 17 }, 'A21N-XLR': { margin: 16 }, BCS1: { margin: 24 }, BCS3: { margin: 24 }, B38M: { margin: 17 },
  B39M: { margin: 17 }, B37M: { margin: 17 }, B3XM: { margin: 17 }, E290: { margin: 22 }, E295: { margin: 21 },
  C919: { margin: 16 }, MC21: { margin: 18 }, B779: { margin: 20 }, 'B778-F': { margin: 18 },
  // Future types (2026-12-22): makers' targets of a few dB quieter than today's (open fans are no quieter than turbofans).
  BCS5: { margin: 23 }, E275: { margin: 22 }, AT7E: { margin: 20 }, E3TP: { margin: 20 }, ES30: { margin: 25 }, C929: { margin: 20 },
  'ANSA-200': { margin: 20 }, 'ANSA-240': { margin: 19 }, 'BNSA-180': { margin: 20 }, 'BNSA-220': { margin: 19 }, BNWB: { margin: 24 }, ANWB: { margin: 24 },
};

/** A hush-kitted Chapter 2 jet: Chapter 3 by a small margin. */
export const HUSHKIT_MARGIN = 1;

export const CONCORDE = 'CONC';

/** Chapter 2 phase-outs by country: from this day, above this maximum take-off mass (t; 0 = all). */
export const CHAPTER2_BANS: readonly { countries: readonly string[]; from: string; minMtowT: number; source: string }[] = [
  { countries: ['US'], from: '2000-01-01', minMtowT: 34, source: 'Airport Noise and Capacity Act 1990 (Stage 2 > 75,000 lb)' },
  { countries: ['US'], from: '2016-01-01', minMtowT: 0, source: 'FAA Modernization and Reform Act 2012 (all Stage 2 jets)' },
  {
    countries: ['AT', 'BE', 'BG', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GB', 'GR', 'HR', 'HU', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PL', 'PT', 'RO', 'SE', 'SI', 'SK', 'NO', 'IS', 'CH', 'LI'],
    from: '2002-04-01', minMtowT: 34, source: 'Council Directive 92/14/EEC (and EEA, Switzerland)',
  },
  { countries: ['CA', 'AU', 'NZ', 'JP'], from: '2002-04-01', minMtowT: 34, source: 'national phase-outs following ICAO Resolution A33-7 (modelled date)' },
];

/** Night restrictions on marginally compliant aircraft at EU airports with night rules: margin below this from the date. */
export const MARGINAL_RULES: readonly { from: string; below: number }[] = [
  { from: '2002-03-28', below: 5 }, // Directive 2002/30/EC
  { from: '2016-06-13', below: 10 }, // Regulation (EU) 598/2014
];

/**
 * Airports whose landing charges depend on the aircraft's noise (most big European and Japanese airports; the US forbids
 * noise-based charges). The model's landing fee is the airport's average; the classes move it up or down so a typical
 * aircraft pays the same as before (`factors` for margins ≥ 20 / 15–20 / 10–15 / 5–10 / < 5 EPNdB). `night` multiplies
 * landings and take-offs in the night period (local times, replaces the flat double fee of a quota period).
 * Structure from the airports' published charges; the factors are modelled.
 */
export interface NoiseCharges {
  id: string;
  since: number;
  factors: readonly [number, number, number, number, number];
  night: { from: string; until: string; mult: number };
}

const STRONG = [0.6, 0.8, 1.0, 1.6, 3.0] as const;
const MEDIUM = [0.75, 0.9, 1.0, 1.3, 2.0] as const;
const MILD = [0.9, 0.95, 1.0, 1.15, 1.4] as const;

export const NOISE_CHARGES: readonly NoiseCharges[] = [
  { id: 'EGLL', since: 1994, factors: STRONG, night: { from: '23:30', until: '06:00', mult: 2.5 } },
  { id: 'EGKK', since: 1996, factors: MEDIUM, night: { from: '23:30', until: '06:00', mult: 2 } },
  { id: 'EGSS', since: 1996, factors: MEDIUM, night: { from: '23:30', until: '06:00', mult: 2 } },
  { id: 'EDDF', since: 2001, factors: STRONG, night: { from: '22:00', until: '06:00', mult: 3 } },
  { id: 'EDDM', since: 2003, factors: MEDIUM, night: { from: '22:00', until: '06:00', mult: 2.5 } },
  { id: 'EDDL', since: 2003, factors: MEDIUM, night: { from: '22:00', until: '06:00', mult: 3 } },
  { id: 'EDDH', since: 2003, factors: MEDIUM, night: { from: '22:00', until: '06:00', mult: 3 } },
  { id: 'EDDB', since: 2020, factors: MEDIUM, night: { from: '22:00', until: '06:00', mult: 3 } },
  { id: 'EDDS', since: 2003, factors: MEDIUM, night: { from: '22:00', until: '06:00', mult: 3 } },
  { id: 'EDDK', since: 2003, factors: MEDIUM, night: { from: '22:00', until: '06:00', mult: 2 } },
  { id: 'LOWW', since: 2010, factors: MEDIUM, night: { from: '22:00', until: '06:00', mult: 2 } },
  { id: 'LSZH', since: 1980, factors: STRONG, night: { from: '22:00', until: '06:00', mult: 3 } },
  { id: 'LSGG', since: 1990, factors: STRONG, night: { from: '22:00', until: '06:00', mult: 3 } },
  { id: 'EHAM', since: 2004, factors: STRONG, night: { from: '23:00', until: '07:00', mult: 2.5 } },
  { id: 'EBBR', since: 2005, factors: STRONG, night: { from: '23:00', until: '06:00', mult: 3 } },
  { id: 'LFPG', since: 2005, factors: MEDIUM, night: { from: '22:00', until: '06:00', mult: 2.5 } },
  { id: 'LFPO', since: 2005, factors: MEDIUM, night: { from: '22:00', until: '06:00', mult: 2.5 } },
  { id: 'LFMN', since: 2005, factors: MEDIUM, night: { from: '22:00', until: '06:00', mult: 2.5 } },
  { id: 'EKCH', since: 2005, factors: MILD, night: { from: '23:00', until: '06:00', mult: 1.5 } },
  { id: 'ESSA', since: 2005, factors: MILD, night: { from: '22:00', until: '06:00', mult: 1.5 } },
  { id: 'ENGM', since: 2005, factors: MILD, night: { from: '23:00', until: '06:00', mult: 1.5 } },
  { id: 'LEMD', since: 2008, factors: MILD, night: { from: '23:00', until: '07:00', mult: 1.5 } },
  { id: 'LEBL', since: 2008, factors: MILD, night: { from: '23:00', until: '07:00', mult: 1.5 } },
  { id: 'LIRF', since: 2008, factors: MILD, night: { from: '23:00', until: '06:00', mult: 1.5 } },
  { id: 'LIML', since: 2008, factors: MILD, night: { from: '23:00', until: '06:00', mult: 1.5 } },
  { id: 'EIDW', since: 2022, factors: MILD, night: { from: '23:00', until: '07:00', mult: 1.5 } },
  { id: 'RJAA', since: 1978, factors: MEDIUM, night: { from: '23:00', until: '06:00', mult: 2 } },
  { id: 'RJTT', since: 1975, factors: MEDIUM, night: { from: '23:00', until: '06:00', mult: 1.5 } },
  { id: 'RJBB', since: 1994, factors: MILD, night: { from: '23:00', until: '06:00', mult: 1.5 } },
  { id: 'YSSY', since: 1995, factors: MILD, night: { from: '23:00', until: '06:00', mult: 2 } },
];

/**
 * Night quotas: a limit per IATA season on movements (and at London on Quota Count points) in the night period. Most of
 * it is used by the airlines flying there today (`use`); a newcomer gets what is left, plus what it already flies.
 * London: UK Department for Transport decisions (2022 and Dec 2024, unchanged Oct 2025 – Oct 2028). Frankfurt: 133
 * movements a night on yearly average (planning approval 2007, in force Oct 2011). Amsterdam: 32,000 a year, 27,000 from
 * 1 Nov 2025 (Airport Traffic Decree; kept by the Council of State in March 2026). Brussels: 16,000 night slots a year
 * (2009). Lisbon: 91 movements a week 00:00–06:00. Dublin: 65 a night on average (north runway planning conditions, 2022).
 */
export interface NightQuota {
  id: string;
  since: number;
  /** Exact first and last day ("YYYY-MM-DD") when the year isn't enough. */
  from?: string;
  until?: string;
  /** Movements per summer / winter season (or per week with `perWeek`). */
  movements: [number, number];
  /** Quota Count points per summer / winter season (London). */
  qc?: [number, number];
  perWeek?: boolean;
  use: number;
  /** The night period(s), local "HH:MM" from–until. */
  windows: readonly (readonly [string, string])[];
}

export const NIGHT_QUOTAS: readonly NightQuota[] = [
  { id: 'EGLL', since: 1993, movements: [3250, 2550], qc: [2735, 2415], use: 0.97, windows: [['23:30', '06:00']] },
  { id: 'EGKK', since: 1993, movements: [11200, 3250], qc: [5150, 1785], use: 0.92, windows: [['23:30', '06:00']] },
  { id: 'EGSS', since: 1993, movements: [8100, 5600], qc: [4650, 3310], use: 0.9, windows: [['23:30', '06:00']] },
  { id: 'EDDF', since: 2011, movements: [931, 931], perWeek: true, use: 0.95, windows: [['22:00', '23:00'], ['05:00', '06:00']] },
  { id: 'EHAM', since: 2008, until: '2025-11-01', movements: [32000 * 214 / 365, 32000 * 151 / 365], use: 0.97, windows: [['23:00', '07:00']] },
  { id: 'EHAM', since: 2025, from: '2025-11-01', movements: [27000 * 214 / 365, 27000 * 151 / 365], use: 0.97, windows: [['23:00', '07:00']] },
  { id: 'EBBR', since: 2009, movements: [16000 * 214 / 365, 16000 * 151 / 365], use: 0.9, windows: [['23:00', '06:00']] },
  { id: 'LPPT', since: 2004, movements: [91, 91], perWeek: true, use: 0.95, windows: [['00:00', '06:00']] },
  { id: 'EIDW', since: 2022, movements: [455, 455], perWeek: true, use: 0.9, windows: [['23:00', '07:00']] },
];

/** Weeks in an IATA summer / winter season. */
export const SEASON_WEEKS: [number, number] = [31, 21];

/**
 * Quota Count bands (UK Department for Transport): certified noise (EPNdB) → points per movement.
 * Below 81 EPNdB: QC/0 (still counts as a movement).
 */
export const QC_BANDS: readonly [number, number][] = [
  [81, 0.125], [84, 0.25], [87, 0.5], [90, 1], [93, 2], [96, 4], [99, 8], [102, 16],
];

/**
 * Yearly movement caps (all flights). The game's slot capacities describe today's airports; a cap in force at another
 * time scales the hourly capacity by cap / cap today. Heathrow: 480,000 (Terminal 5 planning condition, 2008).
 * Amsterdam: 500,000 (Alders agreement 2008), 478,000 from 1 Nov 2025, back to 500,000 after the Council of State's
 * ruling of 11 March 2026 (modelled: the capacity declaration). London City: 120,000 (2009), 111,000 (2017 permission).
 */
export const MOVEMENT_CAPS: readonly { id: string; from: string; cap: number }[] = [
  { id: 'EGLL', from: '2008-03-27', cap: 480_000 },
  { id: 'EHAM', from: '2008-11-01', cap: 500_000 },
  { id: 'EHAM', from: '2025-11-01', cap: 478_000 },
  { id: 'EHAM', from: '2026-03-11', cap: 500_000 },
  { id: 'EGLC', from: '2009-07-09', cap: 120_000 },
  { id: 'EGLC', from: '2017-01-01', cap: 111_000 },
];

/** The date the slot capacities describe. */
export const CAPS_REFERENCE = '2026-10-24';
