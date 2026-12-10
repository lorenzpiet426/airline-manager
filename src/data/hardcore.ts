// Hardcore realism (Phase 12.4): the detailed sub-models a "Hardcore" game switches on. Values are hand-entered
// approximations of published figures (sources in docs/DATA_SOURCES.md, "Hardcore realism"). Each sub-model is
// calibrated so a typical airline pays about what the Realistic model charges: routes and airports differ more,
// the average stays.

// ─── En-route charges (EUROCONTROL formula) ───────────────────────────────────

/**
 * En-route unit rates (EUR per service unit) of the EUROCONTROL charging zones, 2025, rounded. One service unit =
 * (great-circle km in the zone / 100) × √(MTOW t / 50); 20 km are left out for each departure and arrival.
 * Spain's mainland and the Canary Islands are separate zones (`IC` here for the Canaries).
 */
export const UNIT_RATES_EUR: Readonly<Record<string, number>> = {
  AT: 72, BE: 104, LU: 104, CH: 101, DE: 86, FR: 69, GB: 78, IE: 30, NL: 83, DK: 63, SE: 63, NO: 47, FI: 56, IS: 30,
  ES: 54, IC: 47, PT: 41, IT: 78, MT: 29, GR: 34, CY: 32, SI: 70, HR: 55, BA: 46, RS: 39, ME: 39, MK: 55, AL: 52,
  BG: 32, RO: 42, MD: 47, HU: 36, SK: 60, CZ: 50, PL: 45, LT: 44, LV: 26, EE: 33, TR: 26, AM: 30, GE: 29, AZ: 30,
  UA: 47, MA: 40,
};

/** En-route charge level outside EUROCONTROL (USD per service unit), by country or continent. */
export const OTHER_RATES_USD: Readonly<Record<string, number>> = {
  // USA: no en-route charges for flights within the country (air traffic control is paid by ticket taxes);
  // the FAA charges foreign overflights about $61 per 100 nautical miles (≈ $33 per 100 km).
  US: 0, CA: 26, MX: 30, RU: 36, CN: 22, IN: 25, JP: 40, KR: 28, AU: 31, NZ: 32, BR: 22, AE: 24, SA: 28, QA: 24,
  EG: 34, IL: 38, ZA: 30,
};
/** By continent: ASECNA and other African agencies charge a lot, Asia and South America less. */
export const CONTINENT_RATES_USD: Readonly<Record<string, number>> = { AF: 48, AS: 26, SA: 30, NA: 30, OC: 30, EU: 45 };

/** Over the oceans (North Atlantic, Pacific): small flat oceanic charges spread over the distance. */
export const OCEANIC_USD = 6;
/** A point of the flight path more than this far from any airport counts as oceanic airspace. */
export const OCEANIC_KM = 380;
/** Service units are counted on points of the great circle this far apart. */
export const NAV_STEP_KM = 40;
/** Euro to US dollar for the unit rates (2024 average; costs are calibrated in 2024 dollars). */
export const EUR_USD_2024 = 1.08;
/** The US charges overflights only to flights that don't land in the US. */
export const US_OVERFLIGHT_USD = 33;

// ─── Airport charges ──────────────────────────────────────────────────────────

/**
 * Published charges at big airports, 2025, approximate: per departing passenger (passenger, security and PRM
 * charges; long-haul where different) and per tonne of MTOW per landing, in the airport's currency.
 */
export interface AirportCharges {
  currency: string;
  /** Per departing passenger: short-haul / long-haul (over 4,000 km or outside the airport's region). */
  pax: [number, number];
  /** Landing charge per tonne of MTOW. */
  perTonne: number;
}

export const AIRPORT_CHARGES: Readonly<Record<string, AirportCharges>> = {
  LOWW: { currency: 'EUR', pax: [27, 27], perTonne: 5.6 },
  EDDF: { currency: 'EUR', pax: [25, 40], perTonne: 3.5 },
  EDDM: { currency: 'EUR', pax: [23, 33], perTonne: 3.2 },
  EDDB: { currency: 'EUR', pax: [21, 25], perTonne: 4 },
  EDDH: { currency: 'EUR', pax: [20, 22], perTonne: 5 },
  EDDL: { currency: 'EUR', pax: [20, 24], perTonne: 4.5 },
  EGLL: { currency: 'GBP', pax: [33, 52], perTonne: 3 },
  EGKK: { currency: 'GBP', pax: [16, 16], perTonne: 3 },
  EGSS: { currency: 'GBP', pax: [12, 12], perTonne: 3 },
  EGCC: { currency: 'GBP', pax: [14, 16], perTonne: 3 },
  LFPG: { currency: 'EUR', pax: [20, 27], perTonne: 3.8 },
  LFPO: { currency: 'EUR', pax: [17, 20], perTonne: 3.8 },
  EHAM: { currency: 'EUR', pax: [30, 30], perTonne: 6 },
  EBBR: { currency: 'EUR', pax: [26, 30], perTonne: 5 },
  LSZH: { currency: 'CHF', pax: [32, 38], perTonne: 4 },
  LSGG: { currency: 'CHF', pax: [28, 32], perTonne: 4.5 },
  LEMD: { currency: 'EUR', pax: [15, 17], perTonne: 2.5 },
  LEBL: { currency: 'EUR', pax: [14, 16], perTonne: 2.5 },
  LEPA: { currency: 'EUR', pax: [12, 12], perTonne: 2.5 },
  LIRF: { currency: 'EUR', pax: [27, 32], perTonne: 3 },
  LIMC: { currency: 'EUR', pax: [24, 28], perTonne: 3 },
  LPPT: { currency: 'EUR', pax: [18, 18], perTonne: 4 },
  EIDW: { currency: 'EUR', pax: [10, 10], perTonne: 2 },
  EKCH: { currency: 'DKK', pax: [140, 140], perTonne: 30 },
  ESSA: { currency: 'SEK', pax: [140, 140], perTonne: 40 },
  ENGM: { currency: 'NOK', pax: [90, 90], perTonne: 40 },
  EFHK: { currency: 'EUR', pax: [12, 12], perTonne: 5 },
  LGAV: { currency: 'EUR', pax: [20, 20], perTonne: 3 },
  LKPR: { currency: 'CZK', pax: [350, 350], perTonne: 90 },
  EPWA: { currency: 'PLN', pax: [55, 55], perTonne: 18 },
  LHBP: { currency: 'HUF', pax: [6500, 6500], perTonne: 1800 },
  LTFM: { currency: 'USD', pax: [15, 20], perTonne: 4 },
  OMDB: { currency: 'USD', pax: [22, 22], perTonne: 3 },
  OTHH: { currency: 'USD', pax: [16, 16], perTonne: 3 },
  KJFK: { currency: 'USD', pax: [10, 10], perTonne: 14 },
  KLAX: { currency: 'USD', pax: [10, 10], perTonne: 12 },
  KORD: { currency: 'USD', pax: [9, 9], perTonne: 18 },
  KATL: { currency: 'USD', pax: [8, 8], perTonne: 3 },
  RJAA: { currency: 'JPY', pax: [3200, 3200], perTonne: 1300 },
  RJTT: { currency: 'JPY', pax: [3000, 3000], perTonne: 1500 },
  VHHH: { currency: 'HKD', pax: [200, 200], perTonne: 70 },
  WSSS: { currency: 'SGD', pax: [62, 62], perTonne: 9 },
  YSSY: { currency: 'AUD', pax: [32, 32], perTonne: 10 },
  CYYZ: { currency: 'CAD', pax: [35, 35], perTonne: 15 },
};

/** Exchange rates (units per EUR) for the charge tables: 2024 averages (ECB). */
export const RATES_2024: Readonly<Record<string, number>> = {
  EUR: 1, USD: 1.082, GBP: 0.847, CHF: 0.953, DKK: 7.459, SEK: 11.43, NOK: 11.63, CZK: 25.12, PLN: 4.306, HUF: 395.3,
  JPY: 163.9, HKD: 8.45, SGD: 1.446, AUD: 1.64, CAD: 1.482,
};

// ─── Fuel price by airport ─────────────────────────────────────────────────────

/** Into-plane price differential by country or continent (1 = big European hub; supply, taxes, transport). */
export const FUEL_DIFF: Readonly<Record<string, number>> = {
  US: 0.95, CA: 1.0, AE: 0.92, QA: 0.92, SA: 0.9, KW: 0.9, BH: 0.92, OM: 0.94, RU: 0.88, KZ: 0.95, CN: 1.02, IN: 1.1,
  JP: 1.05, KR: 1.0, SG: 0.97, HK: 1.0, AU: 1.04, NZ: 1.08, BR: 1.1, AR: 1.12, CL: 1.06, NG: 1.25, KE: 1.18,
  ZA: 1.05, EG: 1.05, IS: 1.12, NO: 1.04, CH: 1.03, IC: 1.08, MT: 1.04, CY: 1.04,
};
export const CONTINENT_FUEL: Readonly<Record<string, number>> = { AF: 1.2, AS: 1.03, SA: 1.1, NA: 1.02, OC: 1.1, EU: 1.0 };
/** Small airports pay more (trucked fuel, few suppliers). */
export const FUEL_SMALL_AIRPORT = { medium: 1.03, small: 1.08 } as const;

// ─── Payload limits ───────────────────────────────────────────────────────────

/** Average daily high in July at the equator-ish band and how it falls with latitude (°C); southern seasons flip. */
export const TEMP = { equator: 32, perDegree: 0.32, swingPerDegree: 0.28 };
/** Take-off run grows by this share per 1,000 ft of elevation and per °C above 15 °C (rule of thumb). */
export const PER_1000FT = 0.07;
export const PER_DEGREE_C = 0.01;
/** Seats that can't be sold per 1 % of take-off run missing (weight to off-load: passengers first, bags with them). */
export const SEATS_PER_RUN = 1.6;
/** Beyond this share of the type's range, payload falls (fuel takes its place); at the full range ×0.9 of seats. */
export const RANGE_PAYLOAD_FROM = 0.85;
export const RANGE_PAYLOAD_LOSS = 0.1;
/** Never fewer than this share of seats (below it airlines would not fly the route). */
export const PAYLOAD_FLOOR = 0.6;

// ─── Corporate income tax ─────────────────────────────────────────────────────

/** Statutory corporate tax (incl. typical local taxes) by country: [from year, rate], oldest first. */
export const CORPORATE_TAX: Readonly<Record<string, readonly (readonly [number, number])[]>> = {
  AT: [[1970, 0.55], [1989, 0.3], [1994, 0.34], [2005, 0.25], [2023, 0.24], [2024, 0.23]],
  DE: [[1970, 0.56], [1990, 0.5], [2001, 0.38], [2008, 0.3]],
  GB: [[1970, 0.52], [1984, 0.35], [1999, 0.3], [2008, 0.28], [2011, 0.26], [2014, 0.21], [2017, 0.19], [2023, 0.25]],
  FR: [[1970, 0.5], [1986, 0.42], [1993, 0.33], [2018, 0.31], [2020, 0.28], [2022, 0.25]],
  US: [[1970, 0.5], [1979, 0.46], [1988, 0.39], [2018, 0.25]],
  IE: [[1970, 0.45], [1999, 0.28], [2003, 0.125]],
  NL: [[1970, 0.48], [1988, 0.35], [2007, 0.255], [2022, 0.258]],
  ES: [[1970, 0.35], [2015, 0.28], [2016, 0.25]],
  IT: [[1970, 0.36], [1998, 0.41], [2008, 0.31], [2017, 0.28]],
  CH: [[1970, 0.25], [2020, 0.19]],
  HU: [[1970, 0.4], [1995, 0.18], [2017, 0.09]],
  PL: [[1970, 0.4], [2004, 0.19]],
  CZ: [[1970, 0.4], [2010, 0.19], [2024, 0.21]],
  BG: [[1970, 0.4], [2007, 0.1]],
  RO: [[1970, 0.38], [2005, 0.16]],
  GR: [[1970, 0.4], [2019, 0.24], [2021, 0.22]],
  PT: [[1970, 0.4], [2014, 0.23], [2018, 0.21]],
  BE: [[1970, 0.4], [2018, 0.29], [2020, 0.25]],
  DK: [[1970, 0.4], [2016, 0.22]],
  SE: [[1970, 0.52], [1991, 0.3], [2013, 0.22], [2021, 0.206]],
  NO: [[1970, 0.5], [1992, 0.28], [2019, 0.22]],
  FI: [[1970, 0.45], [2014, 0.2]],
  TR: [[1970, 0.4], [2006, 0.2], [2023, 0.25]],
  AE: [[1970, 0], [2023, 0.09]],
  QA: [[1970, 0.1]], SA: [[1970, 0.2]], SG: [[1970, 0.4], [2008, 0.18], [2010, 0.17]], HK: [[1970, 0.165]],
  JP: [[1970, 0.5], [1999, 0.41], [2015, 0.32], [2018, 0.3]],
  CN: [[1970, 0.33], [2008, 0.25]], IN: [[1970, 0.4], [2019, 0.25]], AU: [[1970, 0.46], [2001, 0.3]],
  NZ: [[1970, 0.45], [2011, 0.28]], CA: [[1970, 0.45], [2012, 0.265]], BR: [[1970, 0.34]], MX: [[1970, 0.35], [2014, 0.3]],
  ZA: [[1970, 0.4], [2023, 0.27]], KR: [[1970, 0.3], [2023, 0.24]], RU: [[1970, 0.3], [2009, 0.2], [2025, 0.25]],
  IS: [[1970, 0.3], [2008, 0.2]], LU: [[1970, 0.3], [2019, 0.249]], MT: [[1970, 0.35]], CY: [[1970, 0.25], [2013, 0.125]],
};
export const DEFAULT_TAX = 0.25;
/** Losses carried into later years offset this share of a year's taxable profit (Germany: 60 % above €1 m, Austria 75 %). */
export const LOSS_OFFSET: Readonly<Record<string, number>> = { DE: 0.6, AT: 0.75, PL: 0.5, ES: 0.7, IT: 0.8, FR: 0.5 };
