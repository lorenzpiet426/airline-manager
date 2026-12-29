// Countries whose air travel the gravity model gets wrong in shape, fitted to real airport totals (2026-12-11).
// Each country: a domestic factor per airport (applied at both ends of a domestic pair), one for its other airports,
// and factors for travel abroad by the other country or its demand region.

export interface CountryDemand {
  /** Domestic travel factor per airport id (× the gravity model at both ends of a domestic pair). */
  airports: Readonly<Record<string, number>>;
  /** The country's other airports. */
  other: number;
  /** Travel between this country and another (× the gravity model), by the other country or its demand region. */
  abroad: Readonly<Record<string, number>>;
  /** Travel to every country not listed in `abroad` (default 1). */
  abroadOther?: number;
  /** Travel abroad from single airports, on top of the factors above (default 1; 2026-12-30). */
  airportsAbroad?: Readonly<Record<string, number>>;
}

// ─── India ──────────────────────────────────────────────────────────────────────────────────────────────────────────
// India's air travel, fitted to real totals (2026-12-11). The gravity model sizes travel by people and national wealth,
// which fits Europe but not India: travel there is concentrated in a few rich metros and tourist/gateway airports
// (Delhi–Mumbai ≈ 5.9 m passengers a year, the model had 1.4 m) while big but poorer cities fly much less, and
// Indians travel abroad mainly to the Gulf, far less to East Asia than the populations suggest.
// Sources: Airports Authority of India airport totals FY 2025-26 (Wikipedia "List of the busiest airports in India"),
// DGCA domestic passengers 2024 (161.3 m), IATA "Aviation in India" (2024 international O-D by region:
// Middle East 39.2 %, Asia-Pacific 29.9 %, Europe 15.5 %, North America 12.6 %). See docs/DATA_SOURCES.md.

/**
 * Domestic travel factor per Indian airport (× the gravity model, applied at both ends of a domestic pair). Fitted so
 * that every listed airport's passengers in a simulated year match its real total (± 15 %); the comment gives the real
 * total (million passengers, FY 2025-26).
 */
export const INDIA_AIRPORT_DEMAND: Readonly<Record<string, number>> = {
  VIDP: 2.59, // DEL 78.7 m
  VABB: 2.51, // BOM 55.3 m
  VOBL: 2.62, // BLR 44.5 m
  VOHS: 1.16, // HYD 30.5 m
  VOMM: 1.59, // MAA 23.0 m
  VECC: 0.97, // CCU 21.1 m
  VAAH: 1.21, // AMD 13.8 m
  VOCI: 1.36, // COK 11.3 m
  VAPO: 0.91, // PNQ 11.0 m
  VEGT: 3.51, // GAU 6.6 m (gateway to the North-East)
  VOGO: 3.16, // GOI 6.1 m (Goa: tourism)
  VILK: 0.65, // LKO 6.1 m
  VIJP: 0.78, // JAI 5.6 m
  VOGA: 2.74, // GOX 5.4 m (Goa: tourism)
  VEBS: 1.1, // BBI 5.1 m
  VOTV: 0.45, // TRV 4.7 m
  VEPT: 0.82, // PAT 4.4 m
  VAID: 0.61, // IDR 4.2 m
  VICG: 0.6, // IXC 3.9 m
  VOCL: 0.76, // CCJ 3.9 m
  VEBD: 1.66, // IXB 3.7 m (Darjeeling, Sikkim)
  VOCB: 0.37, // CJB 3.4 m
  VISR: 1.31, // SXR 3.4 m (Kashmir: tourism)
  VANP: 0.45, // NAG 3.0 m
  VOVI: 0.58, // VTZ 3.0 m
  VIAR: 0.31, // ATQ 2.9 m
  VARP: 0.61, // RPR 2.8 m
  VERC: 0.61, // IXR 2.7 m
};
/** Every other Indian airport (together ≈ 40 m real passengers). */
export const INDIA_OTHER_AIRPORTS = 0.39;

/**
 * Travel between India and another country (× the gravity model), by the other country or its demand region; regions
 * not listed (the Gulf, Europe, the Americas, Africa, Oceania) already fit. Fitted to IATA's 2024 regions: South-East
 * Asia ≈ 13 m, East Asia ≈ 2 m, the neighbours ≈ 6 m trips a year (the model had 30, 9.5 and 9.5 m); Israel ≈ 0.3 m.
 */
export const INDIA_ABROAD: Readonly<Record<string, number>> = {
  SEA: 0.41,
  EAS: 0.16,
  NP: 0.6,
  LK: 0.6,
  BD: 0.6,
  MV: 0.6,
  BT: 0.6,
  PK: 0.6,
  IL: 0.1,
};

// ─── Indonesia ──────────────────────────────────────────────────────────────────────────────────────────────────────
// Fitted 2026-12-11 so each airport's passengers (both directions, domestic + international) match its real total × 0.82
// (Wikipedia "List of the busiest airports in Indonesia", 2018 = last complete year, scaled to BPS 2024: 63.7 m domestic
// passengers). Ternate and Pangkalan Bun aren't in that list. The gravity model had Indonesia's domestic travel at 25 m a year (2.5× too low):
// thousands of islands make flying the only way to travel, and cities are bigger than their airports' catchments say.
export const INDONESIA_AIRPORT_DEMAND: Readonly<Record<string, number>> = {
  WIII: 1.48, // CGK
  WADD: 3.88, // DPS
  WARR: 0.95, // SUB
  WAAA: 2.37, // UPG
  WIMM: 0.72, // KNO
  WAHI: 1.65, // YIA
  WIHH: 0.97, // HLP
  WIDD: 0.77, // BTH
  WIPP: 0.84, // PLM
  WICC: 0.91, // BDO
  WIOO: 1.16, // PNK
  WADL: 2.08, // LOP
  WIBB: 1.4, // PKU
  WAMM: 1.73, // MDC
  WILL: 2.76, // TKG
  WAJJ: 5.91, // DJJ
  WIPK: 3.06, // PGK
  WATT: 2.05, // KOE
  WASS: 3.85, // SOQ
  WAWW: 3.75, // KDI
  WAPP: 1.92, // AMQ
  WAOO: 1.29, // BDJ
  WAFF: 1.59, // PLW
  WARA: 0.63, // MLG
  WITT: 1.51, // BTJ
  WIOD: 4.62, // TJQ
  WAGG: 1.48, // PKY
  WALL: 2.03, // BPN
  WAMG: 3.46, // GTO
  WALS: 1.2, // AAP
  WAQT: 6.64, // BEJ
  // Connected again on 2026-12-22 (their routes were lost under new ICAO codes), fitted to the same totals:
  WARS: 0.6, // SRG
  WIPT: 1.46, // PDG
  WARQ: 0.99, // SOC
  WIPA: 1.8, // DJB
  WIPL: 1.81, // BKS
  WALR: 2.68, // TRK
  WASR: 4.59, // MKW
  WAKK: 4.88, // MKQ
  WABP: 3.03, // TIM
};
export const INDONESIA_OTHER_AIRPORTS = 3.99;

/**
 * Thailand's domestic travel (2026-12-11): factor per Thai airport on domestic pairs, fitted so each airport's domestic
 * passengers match its 2023 total (CAAT, via Wikipedia "List of the busiest airports in Thailand") × an estimated
 * domestic share (Phuket 0.5, Chiang Mai 0.8, Krabi 0.75, Samui 0.7, Hat Yai 0.9, U-Tapao 0.5, Chiang Rai 0.95, others
 * 1.0) × 1.03 for 2024. Bangkok's two airports stay at 1 (their totals already fit); Trang has no routes in the data.
 * Before: 8.6 m domestic passengers a year (Phuket 3.2 m and Samui 1.8 m in all); after: 26.3 m.
 */
export const THAILAND_AIRPORT_DEMAND: Readonly<Record<string, number>> = {
  VTSP: 9.6, // HKT
  VTCC: 5.93, // CNX
  VTSS: 2.72, // HDY
  VTSG: 2.1, // KBV
  VTSM: 2.43, // USM
  VTCT: 3.82, // CEI
  VTUD: 1.89, // UTH
  VTUK: 3.73, // KKC
  VTSB: 6.62, // URT
  VTUU: 5.44, // UBP
  VTSF: 7.16, // NST
  VTBU: 0.24, // UTP
  VTPP: 5.41, // PHS
  VTCN: 11.63, // NNT
  VTUI: 3.76, // SNO
  VTUW: 3.99, // KOP
  VTUV: 3.64, // ROI
  VTUO: 2.73, // BFV
  VTSC: 0.62, // NAW
  VTUL: 4.07, // LOE
  VTSR: 3.4, // UNN
  VTSE: 3.44, // CJM
};
export const THAILAND_OTHER_AIRPORTS = 0.67;
/** Travel to and from Thailand (2026-12-23): Suvarnabhumi had 62.2 m passengers in 2024, the model 41 m local ones once
 * Hong Kong, Macau and Myanmar were fitted; × 1.3 gives 50 m (the rest change planes). */
export const THAILAND_ABROAD = 1.3;

/**
 * China (2026-12-11): the gravity model (East Asia × 1.6) gave China's airports far more travel than they have since
 * COVID. 2024 (Ministry of Transport via Global Times; CAAC via China Daily): Chinese airlines carried 665 m domestic
 * passengers (9.6 m of them to Hong Kong, Macau and Taiwan) and 65.6 m international; with foreign airlines' share
 * ≈ 100 m international and ≈ 20 m to Hong Kong/Macau/Taiwan. The model carried 891 m domestic, 349 m international
 * and 117 m to Hong Kong/Macau/Taiwan, so start-ups at Singapore or Tokyo found full, very profitable flights to
 * China's second-tier cities. Domestic × 0.855² ≈ 0.73, abroad × 0.3, Hong Kong/Macau/Taiwan × 0.17.
 */
export const CHINA_OTHER_AIRPORTS = 0.855;
export const CHINA_ABROAD: Readonly<Record<string, number>> = {
  // Hong Kong and Macau apart (2026-12-23): as one lump Macau got two thirds of these travellers. ≈ 12 m and 2.5 m a year.
  HK: 0.082, MO: 0.031, TW: 0.17,
  EAS: 0.3, SEA: 0.3, SAS: 0.3, ME: 0.3, EU: 0.3, US: 0.3, CA: 0.3, LA: 0.3, OC: 0.3, AF: 0.3,
};

/**
 * South Africa (2026-12-12): the gravity model gave the trunk routes far too few travellers and Lanseria (which shares
 * Johannesburg's people with O. R. Tambo) far too many. Johannesburg–Cape Town carried 3.3 m passengers in 2024 (IATA, via
 * Time Out), the model 1.34 m; Cape Town had ≈ 7.4 m domestic passengers (10.4 m in all, 3.0 m international: ACSA via
 * Wesgro), the model 5.0 m; Cape Town–Lanseria ≈ 1.2 m (model 1.22 m). Fitted to those; other airports unchanged.
 */
export const SOUTH_AFRICA_AIRPORT_DEMAND: Readonly<Record<string, number>> = {
  FAOR: 1.6, // JNB
  FACT: 1.55, // CPT
  FALE: 0.9, // DUR
  FALA: 0.65, // HLA
  // Secondary airports (2026-12-20): the model gave them 3–10× their real traffic (Bloemfontein 3.5 m passengers a
  // year against ≈ 0.42 m, Kimberley 1.6 m against ≈ 0.21 m), so a start-up's one turboprop on Johannesburg–Bloemfontein
  // flew 81 % full at a 45 % route margin. Fitted to ACSA's 2019 airport totals (approximate, pre-Covid; KMIA and
  // Hoedspruit from their operators), with the trunk airports' ≈ 1.3× of model over real kept.
  FAPE: 0.7, // PLZ ≈ 1.9 m
  FAGG: 0.75, // GRJ ≈ 0.81 m
  FAEL: 0.35, // ELS ≈ 0.75 m
  FABL: 0.16, // BFN ≈ 0.42 m
  FAKM: 0.17, // KIM ≈ 0.21 m
  FAKN: 0.35, // MQP ≈ 0.35 m
  FAHT: 0.33, // HDS ≈ 0.1 m
  FAUP: 0.19, // UTN ≈ 0.06 m
};
/** Other South African airports: small regional fields (Polokwane, Mthatha, Richards Bay, Pietermaritzburg …), each
 * well under 0.15 m passengers a year in 2019; the model gave them 0.5–2.4 m. */
export const SOUTH_AFRICA_OTHER_AIRPORTS = 0.15;

/**
 * Places the gravity model made several times too busy (2026-12-23). It sizes travel by wealth, tourist arrivals and
 * people, which overrates Macau (casino visitors who come by road and ferry), Hong Kong, and countries whose travel is held back
 * by war, sanctions or visas. Modelled travellers on the real airlines' routes against the airports' real totals: Macau
 * 47 m (7.64 m in 2024), Hong Kong 118 m (53.1 m, about a quarter changing planes), Beirut 19 m (7.13 m in 2023), Amman 21 m
 * (8.80 m), Kuwait 30 m (15.4 m), Bahrain 18 m (8.7 m in 2023), Cairo 50 m (28.97 m), Yangon 13 m (3.25 m in 2023),
 * Baghdad 33 m (≈ 3.4 m in 2023, government figure). Fitted together to those totals without connecting passengers
 * (Hong Kong and Macau–mainland split and the domestic parts of Iraq and Myanmar are estimates).
 */
const FITTED_ABROAD: Readonly<Record<string, CountryDemand>> = {
  HK: { airports: {}, other: 1, abroad: { CN: 1 }, abroadOther: 0.29 },
  MO: { airports: {}, other: 1, abroad: { CN: 1 }, abroadOther: 0.15 },
  LB: { airports: {}, other: 1, abroad: {}, abroadOther: 0.39 },
  JO: { airports: {}, other: 1, abroad: {}, abroadOther: 0.415 },
  KW: { airports: {}, other: 1, abroad: {}, abroadOther: 0.55 },
  BH: { airports: {}, other: 1, abroad: {}, abroadOther: 0.51 },
  EG: { airports: {}, other: 1, abroad: {}, abroadOther: 0.54 },
  MM: { airports: {}, other: 0.7, abroad: {}, abroadOther: 0.225 },
  IQ: { airports: {}, other: 0.5, abroad: {}, abroadOther: 0.09 },
};
/** Zhuhai shares its people with Macau, Hong Kong and Guangzhou: 39 m modelled, ≈ 12.7 m real (approximate). */
const CHINA_AIRPORT_DEMAND: Readonly<Record<string, number>> = { ZGSD: 0.28 };

/**
 * Canada, fitted to real totals (2026-12-30). The region's factor (× 3.5) had been set by the airlines' size alone: Canada–US
 * routes carried 49.8 m passengers a year (31.8 m in 2024), Montréal and Québec City were far too busy, Vancouver and
 * Edmonton half empty. Statistics Canada, passengers at Canadian airports 2024: domestic 85.9 m, to the US 31.8 m,
 * other countries 39.0 m; Toronto 45.7 m, Vancouver 25.3 m, Montréal 21.6 m, Calgary 18.5 m; smaller airports from
 * Wikipedia's list of the busiest airports in Canada. Each airport's split by kind of travel and the share changing planes
 * (about a quarter at the big hubs) are estimates.
 */
const CANADA: CountryDemand = {
  airports: { CYYZ: 1.45, CYVR: 2.4, CYUL: 0.46, CYYC: 1.6, CYEG: 2.35, CYOW: 0.83, CYWG: 1.25, CYHZ: 1.25, CYLW: 1.1, CYTZ: 1.05, CYYJ: 0.85, CYQB: 0.29, CYXE: 0.6, CYYT: 1.25, CYQR: 0.85, CYXX: 1.3, CYHM: 0.09, CYQG: 0.16, CYXU: 0.27, CYKF: 0.95, CYHU: 0.05, CYQT: 1.5, CYQM: 1.1, CYXS: 1.05, CYFC: 0.87, CYYG: 1.9 },
  other: 0.8,
  abroad: { US: 0.48 },
  abroadOther: 0.68,
  airportsAbroad: { CYYZ: 0.4, CYVR: 1.75, CYUL: 0.38, CYYC: 0.3, CYEG: 0.6, CYOW: 0.43, CYWG: 2, CYHZ: 0.3, CYLW: 0.85, CYTZ: 0.35, CYQB: 0.27, CYXE: 0.7, CYYT: 0.3, CYQR: 0.55, CYHM: 0.12, CYQG: 0.4, CYHU: 0.3 },
};

/** All fitted countries (see each table's notes). */
export const COUNTRY_DEMAND: Readonly<Record<string, CountryDemand>> = {
  CA: CANADA,
  IN: { airports: INDIA_AIRPORT_DEMAND, other: INDIA_OTHER_AIRPORTS, abroad: INDIA_ABROAD },
  ID: { airports: INDONESIA_AIRPORT_DEMAND, other: INDONESIA_OTHER_AIRPORTS, abroad: {} },
  TH: { airports: THAILAND_AIRPORT_DEMAND, other: THAILAND_OTHER_AIRPORTS, abroad: {}, abroadOther: THAILAND_ABROAD },
  CN: { airports: CHINA_AIRPORT_DEMAND, other: CHINA_OTHER_AIRPORTS, abroad: CHINA_ABROAD },
  ZA: { airports: SOUTH_AFRICA_AIRPORT_DEMAND, other: SOUTH_AFRICA_OTHER_AIRPORTS, abroad: {} },
  ...FITTED_ABROAD,
};
