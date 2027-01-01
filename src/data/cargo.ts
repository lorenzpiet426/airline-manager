// Air cargo (Phase 11.5a, 2026-12-10): how much freight moves between airports, what it pays, and who else carries it.
//
// Sources (approximate, rounded; see docs/DATA_SOURCES.md "Air cargo"):
// - Cargo handled per airport: ACI World / airport annual reports 2023–2024 (thousand tonnes, loaded + unloaded, incl.
//   transfer and trucked freight). Vienna 2024: 297,945 t (belly 125,103 t, freighters 82,610 t, trucked 90,199 t).
// - Cargo per country: the airports above plus an estimate for the rest of the country.
// - Direction (share of a country's air cargo that leaves it): trade statistics and airport import/export splits
//   (e.g. Vienna 2024: 135 kt out, 163 kt in). Manufacturing and perishables exporters send more than they receive.
// - Rates: IATA/TAC-index market rates 2023–2024 (global average ≈ USD 2.5/kg; Asia–Europe ≈ 3.5–4, transatlantic
//   ≈ 2, intra-Europe flown freight well below 1), in 2025 dollars.
// - Belly space: manufacturers' hold volumes and typical usable payload after bags (wide-bodies 10–25 t, narrow-bodies
//   1–3 t); extra fuel ≈ 3.5 % of the extra weight per flight hour (airlines' rule of thumb).

/** Air cargo handled by country (thousand tonnes a year, 2024, all airports, international + domestic). */
export const COUNTRY_KT: Readonly<Record<string, number>> = {
  US: 18_000,
  CN: 11_000,
  HK: 4_900,
  KR: 3_000,
  JP: 3_400,
  TW: 2_400,
  SG: 2_000,
  AE: 2_900,
  QA: 2_600,
  DE: 3_200,
  NL: 1_600,
  FR: 2_000,
  GB: 2_300,
  BE: 1_300,
  LU: 950,
  TR: 2_100,
  IN: 3_700,
  TH: 1_400,
  VN: 1_500,
  MY: 1_000,
  SA: 1_000,
  IT: 1_200,
  ES: 1_100,
  CH: 470,
  IE: 160,
  AT: 300,
  PL: 260,
  HU: 330,
  CZ: 110,
  DK: 150,
  SE: 150,
  NO: 200,
  FI: 160,
  PT: 160,
  GR: 90,
  RO: 50,
  KE: 330,
  ET: 720,
  ZA: 330,
  EG: 330,
  NG: 140,
  MA: 90,
  BR: 1_300,
  MX: 1_200,
  CO: 750,
  EC: 320,
  CL: 460,
  PE: 320,
  AR: 230,
  PA: 220,
  CA: 1_300,
  AU: 1_050,
  NZ: 260,
  IL: 360,
  PH: 750,
  ID: 750,
  PK: 330,
  BD: 220,
  LK: 200,
  OM: 200,
  BH: 330,
  KW: 230,
  JO: 80,
  IR: 220,
  RU: 1_100,
  UA: 40,
  KZ: 120,
  AZ: 150,
  UZ: 50,
  GE: 30,
  LT: 70,
  LV: 50,
  EE: 30,
  SK: 40,
  SI: 40,
  HR: 15,
  RS: 30,
  BG: 30,
  IS: 80,
  MT: 20,
  CY: 40,
};
/** Countries not listed: thousand tonnes per billion USD of GDP. */
export const KT_PER_GDP_BN = 0.11;

/** Cargo hubs (thousand tonnes a year, 2024) by airport (ICAO). The rest of a country's cargo goes to its other big
 * airports by their size. */
export const AIRPORT_KT: Readonly<Record<string, number>> = {
  VHHH: 4_900,
  KMEM: 3_900,
  ZSPD: 3_800,
  PANC: 2_700,
  KSDF: 2_900,
  OTHH: 2_600,
  RKSI: 2_950,
  RCTP: 2_300,
  OMDB: 2_200,
  KLAX: 2_000,
  KMIA: 2_700,
  WSSS: 1_990,
  EDDF: 1_950,
  RJAA: 2_000,
  KORD: 1_900,
  LTFM: 1_950,
  LFPG: 1_950,
  VIDP: 1_100,
  ZGGG: 2_000,
  EHAM: 1_440,
  EGLL: 1_400,
  KJFK: 1_400,
  KCVG: 1_350,
  EDDP: 1_300,
  ZGSZ: 1_800,
  VTBS: 1_300,
  OMDW: 600,
  ZBAA: 1_100,
  KIND: 1_000,
  KONT: 750,
  KEWR: 1_000,
  KATL: 650,
  KDFW: 900,
  KIAH: 550,
  KSEA: 450,
  KOAK: 550,
  KBOS: 300,
  EBLG: 1_100,
  EBBR: 700,
  ELLX: 950,
  EDDK: 850,
  LIMC: 700,
  LEMD: 650,
  LEZG: 200,
  LSZH: 400,
  EGNX: 400,
  LOWW: 300,
  EPWA: 160,
  LHBP: 230,
  LKPR: 90,
  EKCH: 120,
  ESSA: 70,
  ENGM: 160,
  EFHK: 160,
  LPPT: 140,
  LGAV: 85,
  LIRF: 200,
  HKJK: 320,
  HAAB: 720,
  FAOR: 280,
  HECA: 320,
  OEJN: 400,
  OERK: 450,
  OBBI: 330,
  OOMS: 180,
  OKKK: 230,
  LLBG: 360,
  VABB: 1_000,
  VOMM: 400,
  VOBL: 450,
  VTBD: 120,
  VVTS: 600,
  VVNB: 750,
  WMKK: 750,
  RPLL: 650,
  WIII: 600,
  OPKC: 200,
  VGHS: 200,
  VCBI: 200,
  SBGR: 650,
  SBKP: 600,
  MMMX: 600,
  MMSM: 300,
  SKBO: 700,
  SEQM: 300,
  SCEL: 450,
  SPIM: 300,
  SAEZ: 200,
  MPTO: 220,
  CYYZ: 550,
  CYVR: 300,
  YSSY: 550,
  YMML: 300,
  NZAA: 240,
  UUEE: 400,
  UUDD: 300,
  UBBB: 150,
  BIKF: 75,
  KDEN: 300,
  KPHL: 500,
  KMSP: 200,
  KSFO: 500,
  KHNL: 300,
  RJBB: 800,
  RJTT: 600,
  ZUCK: 700,
  ZUUU: 750,
  ZSHC: 900,
  ZSNJ: 400,
  ZHCC: 600,
  ZLXY: 400,
  ZSAM: 350,
  ZSQD: 250,
  ZJHK: 200,
};

/** Share of a country's air cargo leaving it (exports); the rest arrives. Not listed: 0.45. */
export const EXPORT_SHARE: Readonly<Record<string, number>> = {
  CN: 0.62,
  HK: 0.55,
  KR: 0.56,
  TW: 0.62,
  JP: 0.5,
  VN: 0.66,
  MY: 0.55,
  TH: 0.55,
  SG: 0.5,
  IN: 0.52,
  BD: 0.7,
  PK: 0.6,
  LK: 0.55,
  PH: 0.5,
  ID: 0.5,
  KE: 0.85,
  ET: 0.6,
  CO: 0.78,
  EC: 0.85,
  CL: 0.68,
  PE: 0.7,
  NO: 0.72,
  NZ: 0.6,
  IE: 0.62,
  CH: 0.6,
  DE: 0.5,
  NL: 0.55,
  BE: 0.5,
  LU: 0.5,
  US: 0.42,
  GB: 0.45,
  FR: 0.47,
  IT: 0.52,
  AT: 0.45,
  HU: 0.4,
  PL: 0.45,
  CZ: 0.5,
  AE: 0.45,
  QA: 0.5,
  SA: 0.25,
  OM: 0.35,
  KW: 0.25,
  BH: 0.4,
  IL: 0.5,
  ZA: 0.5,
  EG: 0.45,
  NG: 0.25,
  BR: 0.42,
  MX: 0.45,
  AR: 0.45,
  CA: 0.45,
  AU: 0.4,
  RU: 0.35,
  KZ: 0.3,
  MA: 0.5,
  IS: 0.65,
  TR: 0.5,
};
export const DEFAULT_EXPORT_SHARE = 0.45;

/** Freight on direct flights between two airports: none below this distance (trucks), all from FULL_KM up. */
export const TRUCK_KM = 500;
export const FULL_KM = 3000;
/** Market scale of the gravity model (exports of the origin × imports of the destination × distance factor, held to
 * both airports' totals), × this factor: freight changing planes at a hub counts at both ends and the airport figures
 * include trucked freight. Calibrated so Austrian carries ≈ 45–55 kt a year in its holds with long-haul holds
 * 50–90 % full (Vienna 2024: 125 kt belly cargo of all airlines; DATA_SOURCES "Air cargo"). */
export const DIRECT_SHARE = 2.6;
/** Other ways to ship (via another hub, by truck to a big hub, by sea): how much they count against direct flights,
 * as a share of the market. */
export const OTHER_WAYS = 0.6;

/** Market rate (USD per kg, 2025): base + per km; the stronger direction of a route pays more. */
export const RATE = { base: 0.45, perKm: 0.00028, imbalance: 0.25 } as const;
/** Shippers' price sensitivity between carriers (share weight ∝ rate^−x) and of the whole market. */
export const RATE_ELASTICITY = { share: 3, market: 0.6 } as const;
/** Rate levels an airline can set (share of the market rate). */
export const RATE_RANGE = [0.7, 1.4] as const;

/** Month factors (January = 0): low after New Year, peak before Christmas. */
export const CARGO_SEASON = [0.9, 0.88, 0.98, 0.98, 0.99, 0.98, 0.96, 0.96, 1.0, 1.06, 1.12, 1.07] as const;

/** Belly capacity (tonnes) before bags: per seat by category; bags per passenger (t); highest load by weight. */
export const BELLY_T_PER_SEAT = {
  widebody: 0.075,
  narrowbody: 0.028,
  regional: 0.012,
  turboprop: 0.008,
} as const;
export const BAG_T_PER_PAX = 0.02;
/** Freight fills belly space and freighters only this far by weight (volume, density, contour limits). */
export const MAX_LOAD = 0.9;
/** On flights near the aircraft's range, fuel takes weight from freight: full belly up to this share of the range. */
export const RANGE_PAYLOAD = 0.75;
/** Other airlines' belly per flight (tonnes, after bags), by haul. */
export const RIVAL_BELLY_T = {
  long: 15,
  medium: 2.5,
  short: 1.6,
  regional: 0.3,
} as const;

/** Costs: ground handling per kg (both ends together, 2025 USD); extra fuel per kg per flight hour (kg). */
export const HANDLING_USD_PER_KG = 0.22;
export const FUEL_KG_PER_KG_HOUR = 0.035;

/** Selling the space (2026-12-10, owner: "make it realistic"): without a head of cargo a general sales agent (GSA)
 * sells it for a commission and reaches fewer shippers; with one, the airline's own cargo sales cost less and reach
 * more with a better head. A group airline's cargo is sold by the group's cargo company (Austrian: Lufthansa Cargo). */
export const SALES = {
  gsa: { commission: 0.12, reach: 0.85 },
  group: { commission: 0.08, reach: 1.0 },
  own: { commission: 0.04, reachBase: 0.88, reachPerStar: 0.03 },
} as const;
/** Real general sales agents (made-up choice per game; names only). */
export const GSA_NAMES = [
  'ECS Group',
  'Kales Airline Services',
  'ATC Aviation Services',
  'AirlinePros',
  'Air Logistics Group',
  'CargoHub',
  'GSA Cargo Network',
] as const;
/** Group cargo companies that sell their airlines' belly (by the takeover scenario's group). */
export const GROUP_CARGO: Readonly<Record<string, string>> = {
  'Lufthansa Group': 'Lufthansa Cargo',
  'Air France-KLM': 'Air France KLM Martinair Cargo',
  'International Airlines Group': 'IAG Cargo',
};

/** Real all-cargo airlines and integrators (modelled networks from their hubs; names and colours only). */
export interface CargoAirline {
  id: string;
  name: string;
  hub: string;
  /** Freighter type ids of their fleet (data/aircraft.ts). */
  types: readonly string[];
  /** Freighter departures from the hub a week (round trips), 2024, approximate. */
  weekly: number;
  /** How many destinations they serve from the hub. */
  destinations: number;
  /** Years flying. */
  from: number;
  to?: number;
  color: string;
}
export const CARGO_AIRLINES: readonly CargoAirline[] = [
  {
    id: 'cargolux',
    name: 'Cargolux',
    hub: 'ELLX',
    types: ['B748-F', 'B744-F'],
    weekly: 110,
    destinations: 45,
    from: 1970,
    color: '#d21f2b',
  },
  {
    id: 'fedex',
    name: 'FedEx Express',
    hub: 'KMEM',
    types: ['B77L-F', 'MD11-F', 'B763-F'],
    weekly: 900,
    destinations: 120,
    from: 1973,
    color: '#4d148c',
  },
  {
    id: 'fedex-cdg',
    name: 'FedEx Express',
    hub: 'LFPG',
    types: ['B77L-F', 'B763-F'],
    weekly: 280,
    destinations: 40,
    from: 1999,
    color: '#4d148c',
  },
  {
    id: 'ups',
    name: 'UPS Airlines',
    hub: 'KSDF',
    types: ['B744-F', 'B763-F', 'MD11-F'],
    weekly: 800,
    destinations: 110,
    from: 1988,
    color: '#5f3f2b',
  },
  {
    id: 'ups-cgn',
    name: 'UPS Airlines',
    hub: 'EDDK',
    types: ['B744-F', 'B763-F'],
    weekly: 180,
    destinations: 30,
    from: 1988,
    color: '#5f3f2b',
  },
  {
    id: 'dhl-lej',
    name: 'DHL / European Air Transport',
    hub: 'EDDP',
    types: ['B77L-F', 'A332-F', 'B763-F', 'B752-F'],
    weekly: 420,
    destinations: 60,
    from: 2008,
    color: '#ffcc00',
  },
  {
    id: 'dhl-cvg',
    name: 'DHL / ABX',
    hub: 'KCVG',
    types: ['B763-F', 'B77L-F'],
    weekly: 300,
    destinations: 45,
    from: 2009,
    color: '#ffcc00',
  },
  {
    id: 'lhcargo',
    name: 'Lufthansa Cargo',
    hub: 'EDDF',
    types: ['B77L-F'],
    weekly: 70,
    destinations: 30,
    from: 1977,
    color: '#05164d',
  },
  {
    id: 'qrcargo',
    name: 'Qatar Airways Cargo',
    hub: 'OTHH',
    types: ['B77L-F', 'B748-F'],
    weekly: 280,
    destinations: 60,
    from: 2003,
    color: '#5c0632',
  },
  {
    id: 'ekcargo',
    name: 'Emirates SkyCargo',
    hub: 'OMDB',
    types: ['B77L-F'],
    weekly: 160,
    destinations: 40,
    from: 1985,
    color: '#c8102e',
  },
  {
    id: 'cxcargo',
    name: 'Cathay Cargo',
    hub: 'VHHH',
    types: ['B748-F', 'B77L-F'],
    weekly: 170,
    destinations: 40,
    from: 1982,
    color: '#006564',
  },
  {
    id: 'kecargo',
    name: 'Korean Air Cargo',
    hub: 'RKSI',
    types: ['B77L-F', 'B748-F'],
    weekly: 150,
    destinations: 35,
    from: 1971,
    color: '#154d9a',
  },
  {
    id: 'cicargo',
    name: 'China Airlines Cargo',
    hub: 'RCTP',
    types: ['B77L-F', 'B744-F'],
    weekly: 110,
    destinations: 30,
    from: 1980,
    color: '#e5007e',
  },
  {
    id: 'ckcargo',
    name: 'China Cargo Airlines',
    hub: 'ZSPD',
    types: ['B77L-F'],
    weekly: 120,
    destinations: 30,
    from: 1998,
    color: '#003a8c',
  },
  {
    id: 'tkcargo',
    name: 'Turkish Cargo',
    hub: 'LTFM',
    types: ['B77L-F', 'A332-F'],
    weekly: 200,
    destinations: 60,
    from: 2000,
    color: '#c70a0c',
  },
  {
    id: 'sqcargo',
    name: 'Singapore Airlines Cargo',
    hub: 'WSSS',
    types: ['B744-F', 'B77L-F'],
    weekly: 60,
    destinations: 20,
    from: 1994,
    color: '#1d2b5a',
  },
  {
    id: 'atlas',
    name: 'Atlas Air',
    hub: 'KMIA',
    types: ['B748-F', 'B744-F'],
    weekly: 150,
    destinations: 40,
    from: 1992,
    color: '#00205b',
  },
  {
    id: 'kalitta',
    name: 'Kalitta Air',
    hub: 'KORD',
    types: ['B744-F', 'B77L-F'],
    weekly: 90,
    destinations: 30,
    from: 2000,
    color: '#bd1e2d',
  },
  {
    id: 'silkway',
    name: 'Silk Way West Airlines',
    hub: 'UBBB',
    types: ['B744-F', 'B77L-F'],
    weekly: 40,
    destinations: 20,
    from: 2012,
    color: '#1b4f9c',
  },
  {
    id: 'abc',
    name: 'AirBridgeCargo',
    hub: 'UUEE',
    types: ['B748-F', 'B744-F'],
    weekly: 90,
    destinations: 30,
    from: 2004,
    to: 2022,
    color: '#e30613',
  },
  {
    id: 'martinair',
    name: 'Martinair Cargo',
    hub: 'EHAM',
    types: ['B744-F'],
    weekly: 40,
    destinations: 20,
    from: 1958,
    color: '#e2001a',
  },
  {
    id: 'etcargo',
    name: 'Ethiopian Cargo',
    hub: 'HAAB',
    types: ['B77L-F'],
    weekly: 80,
    destinations: 40,
    from: 1998,
    color: '#078930',
  },
  {
    id: 'sfair',
    name: 'SF Airlines',
    hub: 'ZGSZ',
    types: ['B763-F', 'B752-F'],
    weekly: 300,
    destinations: 50,
    from: 2009,
    color: '#111111',
  },
  {
    id: 'amazon',
    name: 'Amazon Air',
    hub: 'KCVG',
    types: ['B763-F', 'A332-F', 'B738-F'],
    weekly: 600,
    destinations: 70,
    from: 2016,
    color: '#ff9900',
  },
  {
    id: 'aerologic',
    name: 'AeroLogic',
    hub: 'EDDP',
    types: ['B77L-F'],
    weekly: 60,
    destinations: 15,
    from: 2009,
    color: '#05164d',
  },
  {
    id: 'asl',
    name: 'ASL Airlines',
    hub: 'EBLG',
    types: ['B738-F', 'B763-F'],
    weekly: 220,
    destinations: 40,
    from: 1998,
    color: '#1f3c88',
  },
];

// ─── Freighters (Phase 11.5b) ──────────────────────────────────────────────────

/** Freight that changes aircraft at the airline's hub or base: share of the market between a feeder airport and the
 * freighter's destination that the connection can win (before shippers compare it with the others). */
export const CONNECT_PULL = 0.35;
/** At most this share of a feeder flight's space carries freight for connecting freighters. */
export const FEEDER_SHARE = 0.3;
/** A connection via the hub only counts when the detour is at most this much longer than the direct way. */
export const CONNECT_DETOUR = 1.4;

/**
 * Passenger-to-freighter conversion programmes (shop price in USD of `priceYear`, days in the shop, the youngest
 * aircraft converted, the years the programme takes aircraft). Prices and times from the programmes' public figures
 * (Boeing BCF, Airbus/EFW P2F, IAI Bedek, AEI, Mammoth, Precision); see docs/DATA_SOURCES.md.
 */
export interface Conversion {
  from: readonly string[];
  to: string;
  shop: string;
  costUsdM: number;
  priceYear: number;
  days: number;
  minAge: number;
  since: number;
  until?: number;
}
export const CONVERSIONS: readonly Conversion[] = [
  { from: ['B738'], to: 'B738-F', shop: 'Boeing / IAI Bedek / AEI', costUsdM: 4.5, priceYear: 2024, days: 100, minAge: 12, since: 2018 },
  { from: ['A320'], to: 'A320-F', shop: 'EFW (Elbe Flugzeugwerke)', costUsdM: 5, priceYear: 2024, days: 100, minAge: 15, since: 2022 },
  { from: ['A321'], to: 'A321-F', shop: 'EFW (Elbe Flugzeugwerke)', costUsdM: 6, priceYear: 2024, days: 110, minAge: 15, since: 2020 },
  { from: ['B752'], to: 'B752-F', shop: 'Precision Aircraft Solutions', costUsdM: 4, priceYear: 2015, days: 90, minAge: 15, since: 2001 },
  { from: ['B763'], to: 'B763-BCF', shop: 'Boeing / IAI Bedek', costUsdM: 14, priceYear: 2018, days: 120, minAge: 15, since: 2008 },
  { from: ['A333'], to: 'A333-F', shop: 'EFW (Elbe Flugzeugwerke)', costUsdM: 16, priceYear: 2022, days: 130, minAge: 12, since: 2017 },
  { from: ['A332'], to: 'A332-F', shop: 'EFW (Elbe Flugzeugwerke)', costUsdM: 15, priceYear: 2022, days: 130, minAge: 12, since: 2017 },
  { from: ['B77W'], to: 'B77W-F', shop: 'IAI Bedek / Mammoth', costUsdM: 35, priceYear: 2024, days: 150, minAge: 10, since: 2023 },
  { from: ['B744'], to: 'B744-F', shop: 'Boeing / IAI Bedek', costUsdM: 25, priceYear: 2008, days: 140, minAge: 12, since: 2005, until: 2017 },
  { from: ['MD11'], to: 'MD11-F', shop: 'Boeing (McDonnell Douglas)', costUsdM: 15, priceYear: 2000, days: 120, minAge: 5, since: 1994, until: 2010 },
  { from: ['B722'], to: 'B722-F', shop: 'FedEx / Pemco', costUsdM: 3, priceYear: 1985, days: 80, minAge: 10, since: 1983, until: 2005 },
  { from: ['DC10'], to: 'DC10-F', shop: 'McDonnell Douglas / Pemco', costUsdM: 8, priceYear: 1990, days: 100, minAge: 10, since: 1986, until: 2010 },
  { from: ['A30B', 'A306'], to: 'A30B-F', shop: 'EADS EFW', costUsdM: 6, priceYear: 1995, days: 100, minAge: 12, since: 1990, until: 2012 },
  { from: ['B742'], to: 'B742-F', shop: 'Boeing / Pemco', costUsdM: 10, priceYear: 1985, days: 120, minAge: 8, since: 1980, until: 2000 },
  { from: ['DC86'], to: 'DC86-F', shop: 'McDonnell Douglas', costUsdM: 4, priceYear: 1975, days: 90, minAge: 6, since: 1975, until: 1995 },
  { from: ['B703'], to: 'B703-F', shop: 'Boeing', costUsdM: 2.5, priceYear: 1972, days: 80, minAge: 5, since: 1970, until: 1990 },
];

/** Months to wait for a slot at the conversion shop: long in the 2021–2026 e-commerce boom, easing after it. */
export function conversionWaitMonths(year: number): number {
  if (year >= 2021 && year <= 2026) return 10;
  if (year === 2027) return 8;
  if (year === 2028) return 6;
  return 3;
}

// ─── Cargo contracts (Phase 11.5c) ─────────────────────────────────────────────

/**
 * Freight forwarders that buy block space (hard blocks: a fixed number of tonnes on a flight for a season, paid whether
 * used or not). Real companies with the years they traded under that name; `countries` = only offices there (else
 * worldwide); `size` = share of air freight (relative). Names only, no logos; their requests and figures are modelled.
 */
export interface Forwarder {
  id: string;
  name: string;
  since: number;
  until?: number;
  countries?: readonly string[];
  size: number;
}
export const FORWARDERS: readonly Forwarder[] = [
  { id: 'kn', name: 'Kuehne+Nagel', since: 1970, size: 10 },
  { id: 'danzas', name: 'Danzas', since: 1970, until: 2002, size: 7 },
  { id: 'dhlgf', name: 'DHL Global Forwarding', since: 2003, size: 10 },
  { id: 'schenker', name: 'Schenker', since: 1970, until: 2006, size: 7 },
  { id: 'dbschenker', name: 'DB Schenker', since: 2007, until: 2024, size: 8 },
  { id: 'dsv', name: 'DSV', since: 1976, size: 7 },
  { id: 'expeditors', name: 'Expeditors', since: 1979, size: 7 },
  { id: 'panalpina', name: 'Panalpina', since: 1970, until: 2019, size: 6 },
  { id: 'ceva', name: 'CEVA Logistics', since: 2007, size: 4 },
  { id: 'nippon', name: 'Nippon Express', since: 1970, size: 5 },
  { id: 'kwe', name: 'Kintetsu World Express', since: 1970, size: 3 },
  { id: 'yusen', name: 'Yusen Logistics', since: 2010, size: 3 },
  { id: 'bollore', name: 'Bolloré Logistics', since: 2008, until: 2023, size: 3 },
  { id: 'geodis', name: 'Geodis', since: 1995, size: 3 },
  { id: 'hellmann', name: 'Hellmann Worldwide Logistics', since: 1970, size: 2.5 },
  { id: 'agility', name: 'Agility', since: 2006, size: 2 },
  { id: 'emery', name: 'Emery Worldwide', since: 1970, until: 2004, size: 4 },
  { id: 'aei', name: 'Air Express International', since: 1970, until: 2000, size: 3 },
  { id: 'chr', name: 'C.H. Robinson', since: 2012, size: 2 },
  { id: 'upsscs', name: 'UPS Supply Chain Solutions', since: 2001, size: 3 },
  { id: 'dachser', name: 'Dachser', since: 1970, size: 2 },
  { id: 'rhenus', name: 'Rhenus Logistics', since: 1970, size: 1.5 },
  { id: 'gw', name: 'Gebrüder Weiss', since: 1970, countries: ['AT', 'CH', 'DE', 'CZ', 'SK', 'HU', 'SI', 'HR', 'RS', 'RO', 'BG'], size: 1.5 },
  { id: 'cargopartner', name: 'cargo-partner', since: 1983, countries: ['AT', 'CZ', 'SK', 'HU', 'SI', 'HR', 'RO', 'BG', 'PL', 'RS'], size: 1.5 },
  { id: 'sinotrans', name: 'Sinotrans', since: 1970, countries: ['CN', 'HK'], size: 3 },
  { id: 'kerry', name: 'Kerry Logistics', since: 1981, countries: ['HK', 'CN', 'TW', 'SG', 'TH', 'VN', 'MY'], size: 2 },
];

/**
 * Express integrators that lease freighters with crews (ACMI) or crews for their own freighters (CMI): real companies,
 * their hubs by years and the freighter types they lease. Names only; contracts modelled.
 */
export interface Integrator {
  id: string;
  name: string;
  since: number;
  until?: number;
  hubs: readonly { id: string; since: number; until?: number }[];
  /** Freighter types they wet-lease (narrow, wide), newest last; the first type in service in a year is asked for. */
  narrow: readonly string[];
  wide: readonly string[];
  size: number;
}
export const INTEGRATORS: readonly Integrator[] = [
  {
    id: 'dhl', name: 'DHL Express', since: 1970, size: 10,
    hubs: [{ id: 'EBBR', since: 1985, until: 2007 }, { id: 'EDDP', since: 2008 }, { id: 'EGNX', since: 2000 }, { id: 'KCVG', since: 2009 }, { id: 'VHHH', since: 2004 }],
    narrow: ['B722-F', 'B752-F', 'B738-F', 'A321-F'], wide: ['A30B-F', 'B763-BCF', 'A333-F', 'B77L-F'],
  },
  {
    id: 'ups', name: 'UPS Airlines', since: 1988, size: 6,
    hubs: [{ id: 'KSDF', since: 1988 }, { id: 'EDDK', since: 1988 }, { id: 'ZGSZ', since: 2010 }],
    narrow: ['B752-F'], wide: ['DC86-F', 'B763-F', 'MD11-F', 'B77L-F'],
  },
  {
    id: 'fedex', name: 'FedEx Express', since: 1973, size: 7,
    hubs: [{ id: 'KMEM', since: 1973 }, { id: 'LFPG', since: 1999 }, { id: 'RPLC', since: 1995, until: 2009 }, { id: 'ZGGG', since: 2009 }],
    narrow: ['B722-F', 'B752-F'], wide: ['DC10-F', 'A30B-F', 'MD11-F', 'B763-F', 'B77L-F'],
  },
  {
    id: 'tnt', name: 'TNT Express', since: 1970, until: 2016, size: 4,
    hubs: [{ id: 'EDDK', since: 1987, until: 1997 }, { id: 'EBLG', since: 1998, until: 2016 }],
    narrow: ['B722-F', 'B752-F', 'B738-F'], wide: ['A30B-F', 'B77L-F'],
  },
  {
    id: 'amazon', name: 'Amazon Air', since: 2016, size: 5,
    hubs: [{ id: 'KCVG', since: 2017 }, { id: 'EDDP', since: 2020 }],
    narrow: ['B738-F', 'A321-F'], wide: ['B763-BCF', 'A333-F'],
  },
  {
    id: 'cainiao', name: 'Cainiao', since: 2013, size: 3,
    hubs: [{ id: 'ZSHC', since: 2013 }],
    narrow: ['B738-F'], wide: ['B763-BCF', 'A333-F', 'B77L-F'],
  },
  {
    id: 'sf', name: 'SF Express', since: 1993, size: 3,
    hubs: [{ id: 'ZGSZ', since: 1993, until: 2021 }, { id: 'ZHEC', since: 2022 }],
    narrow: ['B752-F', 'B738-F'], wide: ['B763-BCF', 'B77L-F'],
  },
];

/** Freighter ACMI providers that bid against the player (real airlines, with their years). */
export const CARGO_ACMI_PROVIDERS: readonly { name: string; since: number; until?: number }[] = [
  { name: 'Flying Tiger Line', since: 1970, until: 1988 },
  { name: 'Seaboard World Airlines', since: 1970, until: 1980 },
  { name: 'Evergreen International Airlines', since: 1975, until: 2013 },
  { name: 'Air Atlanta Icelandic', since: 1986 },
  { name: 'Atlas Air', since: 1993 },
  { name: 'Air Contractors', since: 1998, until: 2014 },
  { name: 'ASL Airlines', since: 2015 },
  { name: 'Kalitta Air', since: 2000 },
  { name: 'ABX Air', since: 1980 },
  { name: 'Air Transport International', since: 1988 },
  { name: 'Southern Air', since: 1999, until: 2020 },
  { name: 'Swiftair', since: 1986 },
  { name: 'West Atlantic', since: 2008 },
  { name: 'Bluebird Nordic', since: 2001 },
  { name: 'Western Global Airlines', since: 2013, until: 2024 },
  { name: 'MNG Airlines', since: 1997 },
];

export const CARGO_CONTRACTS = {
  /** Block space: price of a hard block relative to the open-market rate (forwarders get volume rates). */
  blockRate: 0.85,
  /** Share of a flight's freight space (out of the station) a forwarder asks for, how full it fills it, and how much of
   * its freight would have come to the airline anyway (it doesn't add to the market all of it). */
  blockShare: [0.15, 0.35] as [number, number],
  blockFill: 0.85,
  blockOverlap: 0.5,
  /** Smallest block (tonnes a flight) and the smallest freight space a flight must have to get requests. */
  blockMinT: 1,
  minSpaceT: 3,
  /** Block requests per season at a station: base + 1 per this many tonnes of weekly freight space, at most `max`. */
  blocksPerSeason: { base: 0.6, perT: 400, max: 6 },
  /** A block for a whole year instead of one season (two IATA seasons). */
  yearShare: 0.3,
  /** Freighter ACMI for integrators: requests a month (airlines with freighters), hours a month, contract years. */
  acmiPerMonth: 0.45,
  acmiHours: { narrow: [200, 280] as [number, number], wide: [300, 420] as [number, number] },
  acmiMonths: [12, 48] as [number, number],
  /** CMI (crews, maintenance and insurance for the integrator's own freighter): requests a month (airlines whose pilots
   * fly a family the integrators use), hours a month, contract months. */
  cmiPerMonth: 0.3,
  cmiHours: [250, 380] as [number, number],
  cmiMonths: [12, 36] as [number, number],
  /** CMI freighters crewed at once: one, plus one per this many own aircraft (2026-12-23: a 13-aircraft airline crewed nine
   * of the integrators' freighters; none would rest its network on such a small operator). */
  cmiPerFleet: 10,
  /** Aircraft in service before an integrator asks at all (2026-12-25: real CMI operators, e.g. Sun Country for Amazon,
   * ASL for DHL, are established airlines; one-aircraft start-ups had been asked too). */
  cmiMinFleet: 10,
  /** The operator's share of maintenance in CMI (line maintenance; heavy checks are the owner's). */
  cmiMaintShare: 0.5,
  openDays: [14, 30] as [number, number],
} as const;

// ─── Head of cargo: freighters and advice (2026-12-13) ─────────────────────────
/** Freighter planning: destinations tried per aircraft, departure times (local, freighters fly mostly at night), weekly
 * patterns (bit 0 = Monday) and the ground time at the far end. */
export const FREIGHT_PLAN = {
  destinations: 8,
  deps: [1320, 60, 600] as const,
  days: [0b1111111, 0b0011111, 0b0010101, 0b0101010, 0b0100010] as const,
  groundMin: 150,
  /** A freighter route losing money this many weeks running is proposed for closing. */
  losingWeeks: 8,
  /** Conversions are proposed only when the freighter would pay its conversion back within this many years. */
  paybackYears: 5,
};
