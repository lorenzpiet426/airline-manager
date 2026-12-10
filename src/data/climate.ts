// Climate costs and passenger taxes (Phase 12.2). Sources (read 2026-12-10):
// - EU ETS aviation: Directive 2008/101/EC (aviation from 2012), "stop the clock" (only flights inside the EEA, 2012–2023,
//   extended), Directive (EU) 2023/958 (free allocation 25 % less in 2024, 50 % less in 2025, none from 2026).
//   Allowance prices: yearly averages (EEA "Trends and projections in the EU ETS" 2024/2025; ESMA carbon markets report
//   2026: 2025 average €74/t), earlier years from ICAP's allowance price explorer; months between yearly averages are
//   interpolated. Free allowances as a share of verified aviation emissions from EASA's European Aviation Environmental
//   Report (2013 53.5 Mt emitted / 20.4 Mt bought; 2019 68.2 / 32.4; 2021 27.7 Mt / 23.9 Mt free; 2022 48.8 / 23.1;
//   2023 53.0 / 22.5); 2012, 2020, 2024 and 2025 estimated from the cap and the cuts.
// - UK ETS (from 2021: UK domestic flights and UK → EEA): yearly average UKA prices (ICAP), modelled; free allocation as
//   in the EU (the UK followed the same phase-out).
// - CORSIA (ICAO): offsetting from 2021 on international flights between participating states not covered by an ETS;
//   pilot 2021–23 needed no offsets (emissions below 2019), first phase 2024–26 against 85 % of 2019; second phase from
//   2027 for almost all states. Sector growth factor and unit prices modelled.
// - SAF: ReFuelEU Aviation (Regulation (EU) 2023/2405: 2 % from 2025, 6 % 2030, 20 % 2035, 34 % 2040, 42 % 2045, 70 % 2050
//   at EU airports); UK SAF Mandate (2 % 2025, 10 % 2030, 22 % 2040). SAF price: EASA ReFuelEU reference prices 2024
//   (aviation biofuel €2,085/t against fossil jet €734/t), falling towards 1.5× by 2050 (modelled).
// - Passenger taxes: national laws and tax offices (see DATA_SOURCES "Climate costs and ticket taxes").

/** EU allowance (EUA), euros per tonne of CO2, yearly averages. */
export const EUA_EUR: Readonly<Record<number, number>> = {
  2012: 7.4, 2013: 4.5, 2014: 6.0, 2015: 7.7, 2016: 5.4, 2017: 5.8, 2018: 15.5, 2019: 24.8, 2020: 24.8, 2021: 53.5,
  2022: 80.9, 2023: 83.6, 2024: 64.8, 2025: 74.0, 2026: 73.0,
};

/** UK allowance (UKA), pounds per tonne of CO2, yearly averages (modelled from ICAP). */
export const UKA_GBP: Readonly<Record<number, number>> = { 2021: 52, 2022: 75, 2023: 55, 2024: 37, 2025: 45, 2026: 50 };

/** Free allowances as a share of an established airline's emissions under the EU/UK ETS, by year. */
export const FREE_SHARE: Readonly<Record<number, number>> = {
  2012: 0.65, 2013: 0.62, 2014: 0.6, 2015: 0.585, 2016: 0.57, 2017: 0.555, 2018: 0.54, 2019: 0.525, 2020: 1, 2021: 0.86,
  2022: 0.47, 2023: 0.42, 2024: 0.3, 2025: 0.19,
};
/** Free allowances went to airlines by their 2010 activity: airlines founded later get (almost) none. */
export const FREE_BENCHMARK_YEAR = 2010;

/** CORSIA eligible units, US dollars per tonne (modelled: pilot units ~$1.5, first-phase units ~$20). */
export const CORSIA_USD: Readonly<Record<number, number>> = { 2021: 1.5, 2022: 1.5, 2023: 1.5, 2024: 18, 2025: 20, 2026: 21 };
/** CORSIA baseline: 2019 emissions (pilot), 85 % of 2019 from 2024. Efficiency gain a year (fuel per passenger-km). */
export const CORSIA = { start: 2021, baselineFrom2024: 0.85, efficiency: 0.015, mandatoryFrom: 2027, exemptGdpUsd: 2_500 } as const;
/** States not taking part in the voluntary phases 2021–2026 (modelled from ICAO's lists; all join in 2027 unless exempt). */
export const CORSIA_OUTSIDE: ReadonlySet<string> = new Set(['CN', 'IN', 'RU', 'BR', 'AR', 'VN', 'ZA', 'SA', 'PK', 'IR', 'VE', 'BD', 'EG', 'ID', 'PH', 'TH', 'MY', 'CL', 'CO', 'PE', 'KZ', 'UZ', 'BY', 'IQ', 'DZ', 'MA', 'TN', 'NG', 'ET', 'KE']);

/** Mandated SAF share of fuel uplifted at EU airports (ReFuelEU), from the year given. */
export const SAF_EU: readonly [number, number][] = [[2025, 0.02], [2030, 0.06], [2035, 0.2], [2040, 0.34], [2045, 0.42], [2050, 0.7]];
/** UK SAF Mandate: linear between the points. */
export const SAF_UK: readonly [number, number][] = [[2025, 0.02], [2030, 0.1], [2040, 0.22], [2050, 0.22]];
/** SAF price as a multiple of fossil jet fuel (EASA 2024: 2,085 / 734 ≈ 2.84; modelled decline). */
export const SAF_PRICE_RATIO: readonly [number, number][] = [[2024, 2.84], [2030, 2.3], [2040, 1.8], [2050, 1.5]];
/** Voluntary SAF the airline may buy on top of the mandate (book and claim), and what corporate buyers make of it. */
export const SAF_VOLUNTARY = { max: 0.2, businessPull: 0.6, leisurePull: 0.1 } as const;

/** Tonnes of CO2 per kg of jet fuel burnt (ICAO). */
export const CO2_PER_KG_FUEL = 0.00316;
/** Market fares carry the typical airline's climate cost per passenger (every airline on a route pays it). */
export const CLIMATE_PASS_THROUGH = 1;
export const CALIBRATION_YEAR = 2024;
/** Average CO2 per passenger (tonnes): a fixed part for take-off and landing, the rest per km (≈ 90 g per passenger-km). */
export const CO2_PER_PAX = { fixed: 0.02, perKm: 0.00009 } as const;

/** Simulated prices after the real data: drift a year and weekly volatility (log), mean reversion a week. */
export const CARBON_WALK = { euaDrift: 0.04, ukaDrift: 0.04, corsiaDrift: 0.03, vol: 0.035, reversion: 0.02 } as const;

// ─── Passenger taxes ────────────────────────────────────────────────────────────

/** A tax on passengers departing a country, in its currency: one amount per band (by great-circle km to the
 * destination, or by destination group), economy and premium cabins (premium = business/first; premium economy pays
 * the premium rate only where the law says so: UK). `pct` = share of the fare (US domestic ticket tax). */
export interface TaxPeriod {
  from: string;
  /** Upper km of each band but the last (e.g. [2500, 6000]). With `eea: true` the first amount is for destinations in
   * Europe (EEA, UK, Switzerland) and the bands split the rest; with `domesticBand: true` the first amount is for flights
   * inside the country. */
  bands?: number[];
  eea?: boolean;
  domesticBand?: boolean;
  economy: number[];
  premium?: number[];
  /** Flights shorter than this many km pay this amount instead (Austria: < 350 km €30). */
  short?: [number, number];
  pct?: number;
  /** Only on domestic or only on international flights (default both). */
  scope?: 'domestic' | 'international';
  /** Also charged on arrivals (US international arrival tax). */
  arrivals?: boolean;
}
export interface TicketTax {
  currency: string;
  /** Periods, oldest first; an empty `economy` ends the tax. */
  periods: TaxPeriod[];
  /** Name shown in the game (not translated: real names). */
  name: string;
}

const NONE = (from: string): TaxPeriod => ({ from, economy: [] });

/** Departure taxes by country (real dates and amounts; bands by distance where the law uses country lists are modelled). */
export const TICKET_TAXES: Readonly<Record<string, TicketTax[]>> = {
  AT: [{ name: 'Flugabgabe', currency: 'EUR', periods: [
    { from: '2011-04-01', bands: [2500, 6000], economy: [8, 20, 35] },
    { from: '2013-01-01', bands: [2500, 6000], economy: [7, 15, 35] },
    { from: '2018-01-01', bands: [2500, 6000], economy: [3.5, 7.5, 17.5] },
    { from: '2020-09-01', economy: [12], short: [350, 30] },
  ] }],
  DE: [{ name: 'Luftverkehrsteuer', currency: 'EUR', periods: [
    { from: '2011-01-01', bands: [2500, 6000], economy: [8, 25, 45] },
    { from: '2012-01-01', bands: [2500, 6000], economy: [7.5, 23.43, 42.18] },
    { from: '2016-01-01', bands: [2500, 6000], economy: [7.38, 23.05, 41.49] },
    { from: '2020-04-01', bands: [2500, 6000], economy: [13.03, 33.01, 59.43] },
    { from: '2024-05-01', bands: [2500, 6000], economy: [15.53, 39.34, 70.83] },
    { from: '2026-07-01', bands: [2500, 6000], economy: [13.03, 33.01, 59.43] },
  ] }],
  GB: [{ name: 'Air Passenger Duty', currency: 'GBP', periods: [
    { from: '1994-11-01', eea: true, economy: [5, 10], premium: [5, 10] },
    { from: '1997-11-01', eea: true, economy: [10, 20], premium: [10, 20] },
    { from: '2001-04-01', eea: true, economy: [5, 20], premium: [10, 40] },
    { from: '2007-02-01', eea: true, economy: [10, 40], premium: [20, 80] },
    { from: '2009-11-01', bands: [3200, 6400, 9700], economy: [11, 45, 50, 55], premium: [22, 90, 100, 110] },
    { from: '2010-11-01', bands: [3200, 6400, 9700], economy: [12, 60, 75, 85], premium: [24, 120, 150, 170] },
    { from: '2012-04-01', bands: [3200, 6400, 9700], economy: [13, 65, 81, 92], premium: [26, 130, 162, 184] },
    { from: '2013-04-01', bands: [3200, 6400, 9700], economy: [13, 67, 83, 94], premium: [26, 134, 166, 188] },
    { from: '2014-04-01', bands: [3200, 6400, 9700], economy: [13, 69, 85, 97], premium: [26, 138, 170, 194] },
    { from: '2015-04-01', bands: [3200], economy: [13, 71], premium: [26, 142] },
    { from: '2016-04-01', bands: [3200], economy: [13, 73], premium: [26, 146] },
    { from: '2017-04-01', bands: [3200], economy: [13, 75], premium: [26, 150] },
    { from: '2018-04-01', bands: [3200], economy: [13, 78], premium: [26, 172] },
    { from: '2020-04-01', bands: [3200], economy: [13, 80], premium: [26, 176] },
    { from: '2021-04-01', bands: [3200], economy: [13, 82], premium: [26, 180] },
    { from: '2022-04-01', bands: [3200], economy: [13, 84], premium: [26, 185] },
    { from: '2023-04-01', domesticBand: true, bands: [3200, 8850], economy: [6.5, 13, 87, 91], premium: [13, 26, 191, 200] },
    { from: '2024-04-01', domesticBand: true, bands: [3200, 8850], economy: [6.5, 13, 88, 92], premium: [13, 26, 194, 202] },
    { from: '2025-04-01', domesticBand: true, bands: [3200, 8850], economy: [7, 15, 94, 102], premium: [15, 32, 224, 244] },
    { from: '2026-04-01', domesticBand: true, bands: [3200, 8850], economy: [8, 15, 102, 106], premium: [16, 32, 244, 253] },
  ] }],
  FR: [{ name: 'Taxe de solidarité (TSBA)', currency: 'EUR', periods: [
    { from: '2006-07-01', eea: true, economy: [1, 4], premium: [10, 40] },
    { from: '2014-04-01', eea: true, economy: [1.13, 4.51], premium: [11.27, 45.07] },
    { from: '2020-01-01', eea: true, economy: [2.63, 7.51], premium: [20.27, 63.07] },
    { from: '2025-03-01', eea: true, bands: [5500], economy: [7.4, 15, 40], premium: [30, 80, 120] },
  ] }],
  NL: [{ name: 'Vliegbelasting', currency: 'EUR', periods: [
    { from: '2008-07-01', bands: [2500], economy: [11.25, 45] },
    NONE('2009-07-01'),
    { from: '2021-01-01', economy: [7.845] },
    { from: '2022-01-01', economy: [7.947] },
    { from: '2023-01-01', economy: [26.43] },
    { from: '2024-01-01', economy: [29.05] },
    { from: '2025-01-01', economy: [29.4] },
    { from: '2026-01-01', economy: [30.25] },
  ] }],
  SE: [{ name: 'Flygskatt', currency: 'SEK', periods: [
    { from: '2018-04-01', bands: [6000, 10000], economy: [60, 250, 400] },
    { from: '2020-01-01', bands: [6000, 10000], economy: [62, 260, 416] },
    { from: '2023-01-01', bands: [6000, 10000], economy: [72, 301, 482] },
    { from: '2024-01-01', bands: [6000, 10000], economy: [76, 316, 506] },
    NONE('2025-07-01'),
  ] }],
  NO: [{ name: 'Flypassasjeravgift', currency: 'NOK', periods: [
    { from: '2016-06-01', economy: [80] },
    { from: '2019-04-01', eea: true, economy: [75, 200] },
    NONE('2020-04-01'),
    { from: '2021-04-01', eea: true, economy: [70, 200] },
    { from: '2024-01-01', eea: true, economy: [76, 207] },
  ] }],
  DK: [{ name: 'Passagerafgift', currency: 'DKK', periods: [
    { from: '2025-01-01', bands: [2000, 6000], economy: [30, 230, 410] },
  ] }],
  BE: [{ name: 'Taxe d’embarquement', currency: 'EUR', periods: [
    { from: '2022-04-01', eea: true, economy: [2, 4], short: [500, 10] },
  ] }],
  IE: [{ name: 'Air Travel Tax', currency: 'EUR', periods: [
    { from: '2009-03-30', bands: [300], economy: [2, 10] },
    { from: '2011-03-01', economy: [3] },
    NONE('2014-04-01'),
  ] }],
  IT: [{ name: 'Addizionale comunale', currency: 'EUR', periods: [
    { from: '2004-01-01', economy: [1] },
    { from: '2005-01-01', economy: [2] },
    { from: '2008-01-01', economy: [4.5] },
    { from: '2013-07-01', economy: [6.5] },
  ] }],
  PT: [{ name: 'Taxa de carbono', currency: 'EUR', periods: [{ from: '2021-07-01', economy: [2] }] }],
  US: [
    { name: 'Federal ticket tax', currency: 'USD', periods: [
      { from: '1970-07-01', economy: [], pct: 0.08, scope: 'domestic' },
      { from: '1990-12-01', economy: [], pct: 0.1, scope: 'domestic' },
      { from: '1997-10-01', economy: [], pct: 0.09, scope: 'domestic' },
      { from: '1998-10-01', economy: [], pct: 0.08, scope: 'domestic' },
      { from: '1999-10-01', economy: [], pct: 0.075, scope: 'domestic' },
    ] },
    { name: 'Segment fee + security fee', currency: 'USD', periods: [
      { from: '1997-10-01', economy: [1], scope: 'domestic' },
      { from: '2002-02-01', economy: [5.5], scope: 'domestic' },
      { from: '2014-07-21', economy: [9.6], scope: 'domestic' },
      { from: '2020-01-01', economy: [9.9], scope: 'domestic' },
      { from: '2024-01-01', economy: [10.8], scope: 'domestic' },
      { from: '2025-01-01', economy: [10.9], scope: 'domestic' },
    ] },
    { name: 'International departure/arrival tax', currency: 'USD', periods: [
      { from: '1970-07-01', economy: [3], scope: 'international' },
      { from: '1990-12-01', economy: [6], scope: 'international' },
      { from: '1997-10-01', economy: [12], scope: 'international', arrivals: true },
      { from: '2008-01-01', economy: [15.4], scope: 'international', arrivals: true },
      { from: '2015-01-01', economy: [17.8], scope: 'international', arrivals: true },
      { from: '2020-01-01', economy: [19.1], scope: 'international', arrivals: true },
      { from: '2024-01-01', economy: [22.2], scope: 'international', arrivals: true },
      { from: '2025-01-01', economy: [22.9], scope: 'international', arrivals: true },
    ] },
  ],
};

/** How strongly travellers react to the price they pay (same as cheaper fares in the market model). */
export const TAX_ELASTICITY = { business: 0.6, leisure: 1.6 } as const;
