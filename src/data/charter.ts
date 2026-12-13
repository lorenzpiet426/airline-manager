// Charter flying and tour operators (Phase 11.4, 2026-12-08). Tour operators sell package holidays and buy the flights
// from airlines: whole aircraft for a season ("series charter", usually once a week on a fixed day), blocks of seats on
// scheduled flights, single flights for groups ("ad-hoc"), and airlines short of aircraft rent one with crew from
// another airline ("ACMI wet lease": Aircraft, Crew, Maintenance, Insurance). The operators below are real companies;
// their volumes, routes and prices in the game are modelled. Founding/closing years from their Wikipedia articles
// (EN/DE), approximate where marked. No logos.

/** A real tour operator selling package holidays in a country. */
export interface TourOperator {
  id: string;
  name: string;
  /** Countries whose airports it charters flights from (ISO 3166-1 alpha-2; former states as in eras.ts). */
  countries: string[];
  /** Relative size in its home market (1 = market leader). */
  size: number;
  /** First and last year it bought flights under this name (last = still active when absent). */
  since: number;
  until?: number;
}

export const TOUR_OPERATORS: readonly TourOperator[] = [
  // Austria
  { id: 'tui-at', name: 'TUI Austria', countries: ['AT'], size: 1, since: 2001 },
  { id: 'touropa-at', name: 'Touropa Austria', countries: ['AT'], size: 0.8, since: 1970, until: 2000 },
  { id: 'ruefa', name: 'Ruefa', countries: ['AT'], size: 0.6, since: 1970 },
  { id: 'gruber', name: 'Gruber Reisen', countries: ['AT'], size: 0.4, since: 1975 },
  { id: 'neckermann-at', name: 'Neckermann Reisen Österreich', countries: ['AT'], size: 0.6, since: 1970, until: 2019 },
  { id: 'dertour-at', name: 'DERTOUR Austria', countries: ['AT'], size: 0.6, since: 2020 },
  // Germany
  { id: 'tui-de', name: 'TUI Deutschland', countries: ['DE', 'DW'], size: 1, since: 1968 },
  { id: 'neckermann-de', name: 'Neckermann Reisen', countries: ['DE', 'DW'], size: 0.9, since: 1970, until: 2019 },
  { id: 'dertour-de', name: 'DERTOUR', countries: ['DE', 'DW'], size: 0.9, since: 1970 },
  { id: 'fti', name: 'FTI Touristik', countries: ['DE'], size: 0.6, since: 1983, until: 2024 },
  { id: 'alltours', name: 'alltours', countries: ['DE'], size: 0.5, since: 1976 },
  { id: 'schauinsland', name: 'schauinsland-reisen', countries: ['DE', 'DW'], size: 0.5, since: 1970 },
  { id: 'its', name: 'ITS Reisen', countries: ['DE', 'DW'], size: 0.4, since: 1970, until: 2019 },
  { id: 'oger', name: 'Öger Tours', countries: ['DE', 'DW'], size: 0.3, since: 1980, until: 2016 },
  // Switzerland
  { id: 'hotelplan', name: 'Hotelplan Suisse', countries: ['CH'], size: 1, since: 1970 },
  { id: 'kuoni', name: 'Kuoni', countries: ['CH'], size: 0.9, since: 1970, until: 2015 },
  { id: 'dertour-ch', name: 'DERTOUR Suisse', countries: ['CH'], size: 0.8, since: 2016 },
  { id: 'tui-ch', name: 'TUI Suisse', countries: ['CH'], size: 0.4, since: 2001 },
  // United Kingdom and Ireland
  { id: 'thomson', name: 'Thomson Holidays', countries: ['GB', 'IE'], size: 1, since: 1970, until: 2016 },
  { id: 'tui-uk', name: 'TUI UK', countries: ['GB', 'IE'], size: 1, since: 2017 },
  { id: 'thomas-cook', name: 'Thomas Cook', countries: ['GB', 'IE'], size: 0.9, since: 1970, until: 2019 },
  { id: 'airtours', name: 'Airtours', countries: ['GB'], size: 0.7, since: 1980, until: 2002 },
  { id: 'first-choice', name: 'First Choice', countries: ['GB', 'IE'], size: 0.6, since: 1994, until: 2007 },
  { id: 'jet2holidays', name: 'Jet2holidays', countries: ['GB'], size: 1, since: 2007 },
  { id: 'easyjet-holidays', name: 'easyJet holidays', countries: ['GB'], size: 0.5, since: 2019 },
  { id: 'falcon', name: 'Falcon Holidays', countries: ['IE'], size: 0.5, since: 1980, until: 2016 },
  // Benelux
  { id: 'tui-nl', name: 'TUI Nederland', countries: ['NL'], size: 1, since: 2001 },
  { id: 'arke', name: 'Arke', countries: ['NL'], size: 0.8, since: 1970, until: 2000 },
  { id: 'corendon', name: 'Corendon', countries: ['NL', 'BE'], size: 0.8, since: 2000 },
  { id: 'sunweb', name: 'Sunweb', countries: ['NL', 'BE'], size: 0.4, since: 1998 },
  { id: 'tui-be', name: 'TUI Belgium', countries: ['BE', 'LU'], size: 1, since: 2001 },
  { id: 'jetair', name: 'Jetair', countries: ['BE'], size: 0.9, since: 1971, until: 2000 },
  { id: 'luxair-tours', name: 'LuxairTours', countries: ['LU'], size: 0.6, since: 1970 },
  // France, Italy, Spain, Portugal
  { id: 'nouvelles-frontieres', name: 'Nouvelles Frontières', countries: ['FR'], size: 0.8, since: 1970, until: 2013 },
  { id: 'tui-fr', name: 'TUI France', countries: ['FR'], size: 0.8, since: 2001 },
  { id: 'club-med', name: 'Club Med', countries: ['FR', 'BE', 'CH'], size: 0.6, since: 1970 },
  { id: 'fram', name: 'FRAM', countries: ['FR'], size: 0.5, since: 1970 },
  { id: 'alpitour', name: 'Alpitour', countries: ['IT'], size: 1, since: 1970 },
  { id: 'eden-viaggi', name: 'Eden Viaggi', countries: ['IT'], size: 0.4, since: 1984 },
  { id: 'barcelo', name: 'Barceló Viajes', countries: ['ES'], size: 0.6, since: 1970 },
  { id: 'soltour', name: 'Soltour', countries: ['ES', 'PT'], size: 0.5, since: 1987 },
  // Nordic countries
  { id: 'ving', name: 'Ving', countries: ['SE', 'NO', 'DK', 'FI'], size: 1, since: 1970 },
  { id: 'apollo', name: 'Apollo', countries: ['SE', 'NO', 'DK', 'FI'], size: 0.8, since: 1979 },
  { id: 'spies', name: 'Spies', countries: ['DK'], size: 0.8, since: 1970 },
  { id: 'fritidsresor', name: 'Fritidsresor', countries: ['SE', 'NO', 'DK', 'FI'], size: 0.9, since: 1970, until: 2016 },
  { id: 'tui-nordic', name: 'TUI Nordic', countries: ['SE', 'NO', 'DK', 'FI'], size: 0.9, since: 2017 },
  { id: 'aurinkomatkat', name: 'Aurinkomatkat', countries: ['FI'], size: 0.6, since: 1970 },
  // Central and Eastern Europe
  { id: 'itaka', name: 'Itaka', countries: ['PL'], size: 1, since: 1989 },
  { id: 'rainbow', name: 'Rainbow', countries: ['PL'], size: 0.8, since: 1990 },
  { id: 'tui-pl', name: 'TUI Poland', countries: ['PL'], size: 0.6, since: 2003 },
  { id: 'orbis', name: 'Orbis', countries: ['PL'], size: 0.8, since: 1970, until: 1995 },
  { id: 'cedok', name: 'Čedok', countries: ['CZ', 'CS', 'SK'], size: 1, since: 1970 },
  { id: 'fischer', name: 'Fischer', countries: ['CZ'], size: 0.7, since: 1991 },
  { id: 'invia', name: 'Invia', countries: ['CZ', 'SK'], size: 0.5, since: 2002 },
  { id: 'ibusz', name: 'IBUSZ', countries: ['HU'], size: 0.8, since: 1970 },
  { id: 'balkantourist', name: 'Balkantourist', countries: ['BG'], size: 0.6, since: 1970, until: 2000 },
  { id: 'christian-tour', name: 'Christian Tour', countries: ['RO'], size: 0.8, since: 1991 },
  // Turkey (outbound and domestic), Israel
  { id: 'coral', name: 'Coral Travel', countries: ['TR', 'PL'], size: 0.6, since: 1995 },
  { id: 'issta', name: 'ISSTA', countries: ['IL'], size: 0.6, since: 1970 },
  // North America
  { id: 'apple-vacations', name: 'Apple Vacations', countries: ['US'], size: 0.8, since: 1969 },
  { id: 'funjet', name: 'Funjet Vacations', countries: ['US'], size: 0.6, since: 1974 },
  { id: 'sunwing-vac', name: 'Sunwing Vacations', countries: ['CA'], size: 1, since: 2002 },
  { id: 'transat', name: 'Transat', countries: ['CA'], size: 1, since: 1987 },
];

/** Companies flying aircraft with crew for other airlines (ACMI): the player's rivals for ACMI tenders. */
export const ACMI_PROVIDERS = ['Avion Express', 'SmartLynx Airlines', 'Heston Airlines', 'Titan Airways', 'Hi Fly', 'Wamos Air', 'GetJet Airlines', 'Klasjet', 'AirExplore'] as const;
/** The first year the ACMI rivals above exist (before that: other airlines' spare aircraft). */
export const ACMI_PROVIDERS_SINCE = 2006;

export type CharterSeason = 'summer' | 'winter';

/**
 * Holiday destinations package tours fly to (ICAO), by season. Summer: the Mediterranean, the Canaries, Egypt;
 * winter: the Canaries, the Red Sea, long-haul sun and the Alps' ski airports. Hand-entered from the destination
 * lists of the big European leisure airlines (TUI fly, Condor, SunExpress, Jet2, Corendon, Smartwings).
 */
export const HOLIDAY_AIRPORTS: Record<CharterSeason, readonly string[]> = {
  summer: [
    'LEPA', 'LEIB', 'LEMH', 'LEMG', 'LEAL', 'LERS', 'GCTS', 'GCLP', 'GCRR', 'GCFV',
    'LGIR', 'LGRP', 'LGKR', 'LGKO', 'LGSA', 'LGSR', 'LGMK', 'LGZA', 'LGTS', 'LGPZ',
    'LTAI', 'LTBS', 'LTFE', 'LTBJ', 'LDSP', 'LDDU', 'LDPL', 'LDZD', 'LBWN', 'LBBG',
    'LCLK', 'LCPH', 'HEGN', 'HESH', 'HEMA', 'DTMB', 'DTTJ', 'DTNH', 'LPFR', 'LPMA',
    'LIEO', 'LIEE', 'LICC', 'LICJ', 'LIBD', 'LIRN', 'LMML', 'LYTV', 'GMAD', 'GMMX',
  ],
  winter: [
    'GCTS', 'GCLP', 'GCRR', 'GCFV', 'HEGN', 'HESH', 'HEMA', 'LPMA', 'GMAD', 'GMMX',
    'GVAC', 'GVBA', 'OMDB', 'VRMM', 'VTSP', 'VTBS', 'VCBI', 'HKMO', 'FIMP', 'MDPC',
    'MDPP', 'MMUN', 'MUVR', 'MUHG', 'MKJS', 'LOWI', 'LOWS', 'LSGG', 'LFLS', 'LFLB',
    'LIMF', 'EFRO', 'EFKT',
  ],
};

/** Ski airports: winter flights to them come from countries without mountains of their own nearby. */
export const SKI_AIRPORTS = new Set(['LOWI', 'LOWS', 'LSGG', 'LFLS', 'LFLB', 'LIMF']);
/** Lapland's Christmas flights (December only). */
export const LAPLAND_AIRPORTS = new Set(['EFRO', 'EFKT']);

/** How often contracts come and how they are judged. */
export const CHARTER = {
  /** Series tenders for a season are published from this many days before it starts … */
  publishFromDays: 210,
  /** … until this many days before (later ones are short series for the current season). */
  publishUntilDays: 60,
  /** A tender stays open this many days (series; ad-hoc and ACMI below). */
  openDays: [21, 42] as [number, number],
  adhocOpenDays: [2, 5] as [number, number],
  acmiOpenDays: [7, 14] as [number, number],
  /** Series tenders per season at a station: base + by the station's size (passengers of its market). */
  seriesPerSeason: { base: 3, max: 14 },
  /** Ad-hoc requests per month at a station (more at big airports). */
  adhocPerMonth: { base: 0.6, max: 3 },
  /** ACMI requests a month in the airline's region (more in spring, before the summer peak). */
  acmiPerMonth: 1.2,
  /** Charter flights carry this share of the seats (tour operators fill their aircraft). */
  loadFactor: 0.92,
  /** Seat blocks: share of a flight's economy seats a tour operator asks for, and how full it fills them. */
  blockShare: [0.12, 0.3] as [number, number],
  blockFill: 0.88,
  /** Price of a block seat relative to the economy market fare (net rates, the operator carries the risk). */
  blockFare: 0.72,
  /** The tour operator's reference price: full cost of a typical aircraft for the flying plus this margin. */
  margin: 0.08,
  /** Head office, sales and insurance on top of the flying costs in the reference price. */
  overhead: 0.07,
  /** Ad-hoc flights cost more: short notice, positioning, empty legs. */
  adhocPremium: [1.25, 1.6] as [number, number],
  /** Rivals' bids around the reference price (low, high) and how much trust is worth. */
  rivalBid: [0.9, 1.12] as [number, number],
  /** A 0…1 trust difference changes the price an operator accepts by this share. */
  trustWeight: 0.15,
  /** Trust of an operator that never worked with the airline. */
  trustStart: 0.5,
  /** Trust gained per flight flown as agreed, lost per cancelled flight, lost when the airline breaks a contract. */
  trustPerFlight: 0.004,
  trustPerCancel: 0.06,
  trustBreak: 0.3,
  /** A cancelled charter flight: another airline flies it at short notice for this multiple of the price. */
  subCharter: 1.6,
  /** Breaking a contract: this share of the remaining contract value. */
  breakFee: 0.3,
  /** ACMI: guaranteed block hours a month (narrow-body, wide-body), crews' hotels and allowances per block hour (USD). */
  acmiHours: { narrow: [240, 330] as [number, number], wide: [330, 450] as [number, number] },
  acmiCrewTravelUsdPerBh: 140,
  /** ACMI reference rate = (crew + maintenance + aircraft + insurance) per block hour × this. */
  acmiMarkup: 1.15,
  /** Insurance per block hour as a share of the aircraft's monthly rent (hull and liability). */
  insuranceShareOfRent: 0.06,
  /** Block hours a year an aircraft can fly (for the aircraft cost per hour in reference prices). */
  yearlyHours: { turboprop: 2200, regional: 2600, narrowbody: 3000, widebody: 4300 } as Record<string, number>,
} as const;

/** Reference aircraft for a tender of `seats` seats (today's types; the cost level of the year scales the price). */
export function referenceType(seats: number): string {
  if (seats <= 72) return 'AT76';
  if (seats <= 118) return 'E190';
  if (seats <= 189) return 'B738';
  if (seats <= 235) return 'A321';
  if (seats <= 300) return 'A332';
  return 'B789';
}

/** Kinds of groups that book a whole aircraft for one trip (ad-hoc charters). */
export type AdhocClient = 'sports' | 'incentive' | 'event' | 'cruise' | 'pilgrims';

// ─── Head of charter and wet-lease sales (2026-12-13) ──────────────────────────
// Real airlines sell charter and ACMI flying through a sales team: big ones at leisure airlines (Condor, TUIfly, Smartwings
// and the like run whole charter departments), small ones at network airlines. Without such a head the head of revenue
// answers the occasional request, judging less well and looking at fewer.
/** Prices the head tries, as shares of the client's reference price. */
export const BID_STEPS = [0.88, 0.92, 0.96, 1.0, 1.04, 1.08] as const;
/** Requests a head looks at a week: base + per star; the head of revenue standing in looks at one or two. */
export const CHARTER_LOOKS = { base: 2, perStar: 1, standIn: 1 } as const;
/** A head of revenue standing in judges like a head with this many stars less. */
export const STAND_IN_PENALTY = 1;
/** Departure times tried within a client's window (minutes). */
export const BID_TIME_STEP = 30;
/** Prices with less chance to win than this aren't worth proposing. */
export const MIN_WIN_CHANCE = 0.05;
