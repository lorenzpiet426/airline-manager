// Takeover scenarios (Phase 6.2, past years 6.4): real airlines the player can run as CEO, with what open data doesn't
// say filled in as "modelled" facts (see docs/DATA_SOURCES.md). Today's fleet registrations come from the official
// registers, the routes from Wikipedia + Eurostat (networks.json); the rest is here.
import { QUALIFLYER, STAR_ALLIANCE, type Membership } from './alliances';
import { JOB_AIRLINES, type JobAirline } from './jobs';

/**
 * A fleet line of a past year: `count` aircraft of a type from `from` until `until` (the year it left; null = still
 * flying). New aircraft arrive over the first three years, old ones leave over the last two, unless `atOnce` (a whole
 * fleet taken over from another airline). `series` = the registration series (OE-L + letter).
 */
export interface FleetEra {
  type: string;
  from: number;
  until: number | null;
  count: number;
  series: string;
  atOnce?: boolean;
  /** "wikipedia" when the count is stated there, else "modelled". */
  source: 'wikipedia' | 'modelled';
}

export interface TakeoverScenario {
  /** The real airline's id in airlines.json. */
  realId: string;
  /** Cash at the start (euro): the airline's own balance sheet isn't published, ≈ 15 % of yearly revenue. */
  cashEur: number;
  /** First and last build year per type (the registers give no years for these aircraft): spread over the fleet. */
  builtYears: Record<string, [number, number]>;
  /** Types flown on lease: the lessor and the years until the leases end (spread over the aircraft). */
  leased: Record<string, { lessor: string; endYears: [number, number] }>;
  /** Aircraft allocated by the group and still to come: leased from the group on delivery, one a month. */
  incoming: { typeId: string; count: number; seats: number }[];
  /** Months from the start until the first incoming aircraft arrives. */
  firstIncomingMonths: number;
  /** Months between them (default 1). */
  incomingEveryMonths?: number;
  /** The types each incoming type takes the place of (the aircraft whose lease ends first, then the oldest). */
  replaces?: Readonly<Record<string, readonly string[]>>;
  /** The group whose airlines are partners (by the `parent` field), plus partners outside that field. */
  group: string;
  extraPartners: string[];
  /** Approximate livery (no logo): the airline's real colours. */
  livery: { tail: 'solid' | 'band' | 'split'; titles: string };
  /** The day the airline joined `group` (before: no group partners). */
  groupFrom: string;
  /** Subsidiaries and partners outside the group's parent field, with their periods. */
  ownGroup: readonly Membership[];
  /** Alliances: the airline's partners are the other members while it is a member itself. */
  alliances: readonly (readonly Membership[])[];
  /** Phase 6.4: the airline's own fleet over the years (takeovers in past years). */
  fleetHistory: readonly FleetEra[];
  /** Phase 7.3: its own lounges at the hub today (seats in all of them, quality); past years scaled with the fleet. */
  /** The caterer under contract, with the years it runs (2026-12-26). */
  caterer?: { id: string; since: number; until: number };
  hubLounge: { seats: number; quality: 'standard' | 'premium' | 'flagship' };
  /** Lenders' view of the owner behind the airline (Phase 10.1): before and from a year (state, then group). */
  parentRating?: { before: string; from: number; after: string };
  /** The group's frequent-flyer programme the airline belongs to, from a year (Phase 9.4). */
  loyalty?: { name: string; from: number };
  /** Hub when it isn't the first of the airline's listed hubs (Phase 13.1: Swissair at Zurich, Alitalia at Rome). */
  hubId?: string;
  /** Registration prefix before the series letters (default Austrian's "OE-L"). */
  regPrefix?: string;
  /** Rescue scenarios: main destinations from the hub in the crisis year (Wikipedia destination lists of the time). */
  destinations?: readonly string[];
  /** Only playable as a rescue scenario (Phase 13.1), not as a free takeover. */
  rescueOnly?: boolean;
  /** A job offered to CEOs with a good record (2027-01-01, data/jobs.ts): fleet, orders and partners from the game's data on
   * airlines, as they stand in this game on the day. Only from 2026 on. */
  job?: JobAirline;
}

export const TAKEOVERS: Record<string, TakeoverScenario> = {
  AUA: {
    realId: 'AUA',
    // Revenue 2024: €2,457 m (Lufthansa Group annual report 2024).
    cashEur: 350_000_000,
    builtYears: {
      A320: [1999, 2016],
      A20N: [2017, 2024],
      A321: [1998, 2008],
      B763: [1991, 2004],
      B772: [1997, 2007],
      B789: [2018, 2023],
      E195: [2008, 2012],
    },
    leased: {
      // The Embraer 195s leave the fleet by 2028 (Austrian's fleet plan); here as leases ending 2027–2028.
      E195: { lessor: 'Lufthansa Group', endYears: [0.6, 1.7] },
      A20N: { lessor: 'Lufthansa Group', endYears: [8, 12] },
      B789: { lessor: 'Lufthansa Group', endYears: [8, 12] },
    },
    // A320neo-family allocation for the European fleet renewal (Wikipedia fleet table: 11 A320neo + 6 A321neo on order).
    incoming: [
      { typeId: 'A20N', count: 11, seats: 180 },
      { typeId: 'A21N', count: 6, seats: 215 },
    ],
    firstIncomingMonths: 2,
    // One for one: the Embraers leave by the end of 2028 (most to Air Dolomiti) and Airbuses fly their routes; the oldest
    // A320s and A321s go next (austrianairlines.ag, "Fleet rollover of Austrian Airlines' short- and medium-haul fleet").
    incomingEveryMonths: 1.5,
    replaces: { A20N: ['E195', 'A320'], A21N: ['A321', 'E195', 'A320'] },
    group: 'Lufthansa Group',
    // Lufthansa City Airlines (2024) and ITA Airways (Lufthansa share since 2025); Edelweiss via SWISS.
    extraPartners: ['LHX', 'ITY'],
    livery: { tail: 'band', titles: 'Austrian' },
    // Lufthansa took over Austrian in September 2009 (EU approval 28 Aug 2009, closing 3 Sep 2009).
    groupFrom: '2009-09-03',
    ownGroup: [
      // Tyrolean: 85.7 % from December 1997, wholly owned from 1999; merged into Austrian on 1 April 2015 (here from
      // 1 January 2015, when its fleet lines below begin).
      { id: 'Q660191', from: '1997-12-01', until: '2015-01-01' },
      // Lauda Air: 35 % from March 1997, majority from January 2001; flights integrated October 2004, merged 2012.
      { id: 'Q1807298', from: '2001-01-01', until: '2013-04-15' },
    ],
    alliances: [QUALIFLYER, STAR_ALLIANCE],
    // Austrian's business and Senator lounges at Vienna (several, ≈ 600 seats in all; modelled from the airport's plans).
    // DO & CO since 2007; extended in March 2021 until 2027 (austrianairlines.ag).
    caterer: { id: 'doco', since: 2007, until: 2027 },
    hubLounge: { seats: 600, quality: 'premium' },
    // Austrian's passengers earn and burn Miles & More (the Lufthansa Group's programme; certain at least since Austrian
    // joined the group in 2009).
    loyalty: { name: 'Miles & More', from: 2009 },
    // Largely owned by the Republic of Austria (ÖIAG) until 2009, then the Lufthansa Group (rated BBB− by S&P).
    parentRating: { before: 'A', from: 2009, after: 'BBB' },
    // Wikipedia (EN "Austrian Airlines" history + historical fleet table, DE "Austrian Airlines" Geschichte/Flotte):
    // years from the historical fleet table, counts where the text states them, otherwise modelled.
    fleetHistory: [
      { type: 'VISC', from: 1960, until: 1971, count: 6, series: 'A', source: 'wikipedia' }, // six Viscount 837
      { type: 'S210', from: 1963, until: 1973, count: 4, series: 'C', source: 'modelled' }, // Caravelle until 1973
      { type: 'A748', from: 1966, until: 1969, count: 2, series: 'H', source: 'wikipedia' }, // two HS 748
      { type: 'DC93', from: 1971, until: 1990, count: 9, series: 'D', source: 'wikipedia' }, // nine DC-9-32
      { type: 'DC95', from: 1975, until: 1985, count: 5, series: 'D', source: 'wikipedia' }, // five DC-9-51
      { type: 'MD82', from: 1980, until: 2005, count: 13, series: 'D', source: 'wikipedia' }, // 13 MD-81 (6 → MD-82)
      { type: 'MD82', from: 1990, until: 2005, count: 2, series: 'M', source: 'modelled' }, // MD-83
      { type: 'MD87', from: 1987, until: 2005, count: 5, series: 'M', source: 'modelled' },
      { type: 'A310', from: 1988, until: 2004, count: 4, series: 'A', source: 'modelled' }, // first long-haul, JFK 1989
      { type: 'F50', from: 1988, until: 1996, count: 3, series: 'F', source: 'modelled' },
      { type: 'F70', from: 1995, until: 2004, count: 6, series: 'F', source: 'modelled' }, // the last three went to Tyrolean
      { type: 'A342', from: 1995, until: 2007, count: 2, series: 'A', source: 'modelled' },
      { type: 'A343', from: 1997, until: 2007, count: 2, series: 'A', source: 'wikipedia' }, // four A340 in all
      { type: 'A332', from: 1998, until: 2007, count: 4, series: 'A', source: 'wikipedia' }, // four A330
      { type: 'A321', from: 1995, until: null, count: 3, series: 'B', source: 'wikipedia' }, // A321-100 (DE fleet table)
      { type: 'A321', from: 1999, until: null, count: 3, series: 'B', source: 'wikipedia' }, // A321-200
      { type: 'A320', from: 1995, until: null, count: 7, series: 'B', source: 'modelled' },
      { type: 'A320', from: 2012, until: null, count: 8, series: 'B', source: 'wikipedia' }, // replaced the 737s
      { type: 'A320', from: 2017, until: null, count: 5, series: 'X', source: 'wikipedia', atOnce: true }, // ex Air Berlin
      { type: 'A320', from: 2019, until: null, count: 9, series: 'B', source: 'modelled' }, // 29 in 2026
      { type: 'A319', from: 2004, until: 2022, count: 7, series: 'D', source: 'modelled' },
      // Lauda Air's flights became Austrian's in October 2004: its Boeings joined the fleet at once.
      { type: 'B738', from: 2004, until: 2013, count: 7, series: 'N', source: 'modelled', atOnce: true },
      { type: 'B737', from: 2004, until: 2013, count: 2, series: 'N', source: 'modelled', atOnce: true },
      { type: 'B736', from: 2004, until: 2012, count: 2, series: 'N', source: 'modelled', atOnce: true }, // 11 Boeing 737
      { type: 'B763', from: 2004, until: 2020, count: 3, series: 'A', source: 'modelled', atOnce: true },
      { type: 'B763', from: 2004, until: 2025, count: 1, series: 'A', source: 'modelled', atOnce: true },
      { type: 'B763', from: 2004, until: null, count: 2, series: 'A', source: 'wikipedia', atOnce: true }, // 2 left in 2026
      { type: 'B772', from: 2004, until: null, count: 4, series: 'P', source: 'modelled', atOnce: true },
      { type: 'B772', from: 2014, until: null, count: 1, series: 'P', source: 'wikipedia' }, // fifth 777 in 2014
      { type: 'B772', from: 2018, until: null, count: 1, series: 'P', source: 'wikipedia' }, // sixth in 2018
      // Tyrolean merged into Austrian on 1 April 2015: its Dash 8 and Fokker fleets (23 Fokker), replaced by 17 E195.
      { type: 'DH8D', from: 2015, until: 2021, count: 18, series: 'G', source: 'modelled', atOnce: true },
      { type: 'F70', from: 2015, until: 2017, count: 9, series: 'F', source: 'modelled', atOnce: true },
      { type: 'F100', from: 2015, until: 2018, count: 15, series: 'V', source: 'modelled', atOnce: true },
      { type: 'E195', from: 2016, until: null, count: 13, series: 'W', source: 'wikipedia' },
      { type: 'E195', from: 2016, until: 2025, count: 4, series: 'W', source: 'wikipedia' }, // 17, 13 left in 2026
      { type: 'A20N', from: 2023, until: null, count: 7, series: 'Z', source: 'wikipedia' },
      { type: 'B789', from: 2024, until: null, count: 4, series: 'P', source: 'wikipedia' },
    ],
  },
  // ─── Rescue scenarios (Phase 13.1): fleets of the crisis year, hand-entered from Wikipedia's fleet history (counts
  // rounded, `modelled` where Wikipedia gives none); everything else modelled like Austrian's past years.
  Q694098: {
    rescueOnly: true,
    realId: 'Q694098', // Swissair, grounded 2 Oct 2001
    cashEur: 900_000_000,
    builtYears: {},
    leased: {},
    incoming: [],
    firstIncomingMonths: 0,
    group: 'SAirGroup',
    extraPartners: [],
    livery: { tail: 'solid', titles: 'swissair' },
    groupFrom: '2100-01-01',
    ownGroup: [{ id: 'Q667656', from: '1998-01-01', until: '2002-04-01' }], // Crossair
    alliances: [QUALIFLYER],
    hubLounge: { seats: 400, quality: 'premium' },
    parentRating: { before: 'BBB', from: 2001, after: 'B' },
    hubId: 'LSZH',
    regPrefix: 'HB-I',
    destinations: ['EGLL', 'LFPG', 'EDDF', 'EDDM', 'EDDT', 'EDDH', 'EDDL', 'EHAM', 'EBBR', 'LEMD', 'LEBL', 'LIRF', 'LIMC', 'LOWW',
      'EKCH', 'ESSA', 'ENGM', 'EFHK', 'LPPT', 'LGAV', 'LTBA', 'EPWA', 'LKPR', 'LHBP', 'UUEE', 'EIDW', 'LFMN', 'LSGG',
      'KJFK', 'KEWR', 'KBOS', 'KORD', 'KMIA', 'KLAX', 'CYUL', 'SBGR', 'SAEZ', 'FAJS', 'HECA', 'LLBG', 'OMDB', 'VIDP', 'VABB',
      'VTBD', 'WSSS', 'VHHK', 'RJAA', 'ZBAA'],
    fleetHistory: [
      { type: 'MD11', from: 1991, until: null, count: 16, series: 'W', source: 'wikipedia' },
      { type: 'A332', from: 1998, until: null, count: 13, series: 'Q', source: 'wikipedia' },
      { type: 'A321', from: 1995, until: null, count: 12, series: 'O', source: 'modelled' },
      { type: 'A320', from: 1995, until: null, count: 20, series: 'J', source: 'modelled' },
      { type: 'A319', from: 1996, until: null, count: 9, series: 'P', source: 'modelled' },
    ],
  },
  Q153975: {
    rescueOnly: true,
    realId: 'Q153975', // Alitalia, bankrupt August 2008
    cashEur: 500_000_000,
    builtYears: {},
    leased: {},
    incoming: [],
    firstIncomingMonths: 0,
    group: 'Alitalia',
    extraPartners: [],
    livery: { tail: 'band', titles: 'Alitalia' },
    groupFrom: '2100-01-01',
    ownGroup: [{ id: 'Q1057130', from: '1997-01-01' }], // Alitalia Express
    alliances: [[
      { id: 'Q153975', from: '2001-07-27', until: '2021-10-15' }, { id: 'AFR', from: '2000-06-22' }, { id: 'DAL', from: '2000-06-22' },
      { id: 'KLM', from: '2004-09-13' }, { id: 'KAL', from: '2000-06-22' }, { id: 'CSA', from: '2001-03-25' },
    ]],
    hubLounge: { seats: 300, quality: 'standard' },
    parentRating: { before: 'BB', from: 2008, after: 'CCC' },
    hubId: 'LIRF',
    regPrefix: 'I-',
    destinations: ['LIML', 'LIMC', 'LICC', 'LICJ', 'LIRN', 'LIBD', 'LIEE', 'LIPZ', 'LIMF', 'LIPE', 'LIMJ', 'LIRQ', 'LIPX', 'LIEO',
      'LICA', 'LIBR', 'LFPG', 'EGLL', 'EDDF', 'EDDM', 'LEMD', 'LEBL', 'EHAM', 'EBBR', 'LSZH', 'LSGG', 'LOWW', 'LGAV',
      'LTBA', 'HECA', 'LLBG', 'DTTA', 'DAAG', 'GMMN', 'KJFK', 'KEWR', 'KBOS', 'KMIA', 'KORD', 'SBGR', 'SAEZ', 'CYYZ',
      'RJAA', 'VHHK', 'OSDI', 'OKBK'],
    fleetHistory: [
      { type: 'MD82', from: 1985, until: null, count: 44, series: 'DA', source: 'wikipedia' },
      { type: 'A321', from: 1994, until: null, count: 23, series: 'BIX', source: 'wikipedia' },
      { type: 'A320', from: 1999, until: null, count: 11, series: 'BIK', source: 'wikipedia' },
      { type: 'A319', from: 1999, until: null, count: 12, series: 'BIM', source: 'wikipedia' },
      { type: 'B763', from: 1995, until: null, count: 12, series: 'DE', source: 'wikipedia' },
      { type: 'B772', from: 2002, until: null, count: 10, series: 'DIS', source: 'wikipedia' },
    ],
  },
  Q208372: {
    rescueOnly: true,
    realId: 'Q208372', // Malév Hungarian Airlines, stopped flying 3 Feb 2012
    cashEur: 40_000_000,
    builtYears: {},
    leased: {},
    incoming: [],
    firstIncomingMonths: 0,
    group: 'Malév',
    extraPartners: [],
    livery: { tail: 'band', titles: 'MALÉV' },
    groupFrom: '2100-01-01',
    ownGroup: [],
    alliances: [[
      { id: 'Q208372', from: '2007-03-29', until: '2012-02-03' }, { id: 'BAW', from: '1999-02-01' }, { id: 'AAL', from: '1999-02-01' },
      { id: 'IBE', from: '1999-09-01' }, { id: 'FIN', from: '1999-09-01' }, { id: 'QFA', from: '1999-02-01' }, { id: 'CPA', from: '1999-02-01' },
    ]],
    hubLounge: { seats: 120, quality: 'standard' },
    parentRating: { before: 'B', from: 2011, after: 'CCC' },
    regPrefix: 'HA-L',
    destinations: ['EGLL', 'LFPG', 'EDDF', 'EDDM', 'EDDT', 'EHAM', 'EBBR', 'LIRF', 'LIMC', 'LEMD', 'LEBL', 'LSZH', 'LOWW',
      'EKCH', 'ESSA', 'EPWA', 'LKPR', 'LROP', 'LBSF', 'LWSK', 'LYBE', 'LGAV', 'LTBA', 'UKBB', 'UUEE', 'LLBG', 'HECA', 'OLBA',
      'EIDW', 'EFHK'],
    fleetHistory: [
      { type: 'B736', from: 2003, until: null, count: 6, series: 'O', source: 'wikipedia' },
      { type: 'B737', from: 2003, until: null, count: 6, series: 'O', source: 'modelled' },
      { type: 'B738', from: 2003, until: null, count: 6, series: 'O', source: 'modelled' },
      { type: 'DH8D', from: 2007, until: null, count: 4, series: 'Q', source: 'wikipedia' },
    ],
  },
};

for (const j of JOB_AIRLINES) {
  TAKEOVERS[j.id] = {
    realId: j.id,
    job: j,
    // About 15 % of a year's revenue, as for Austrian.
    cashEur: Math.round((j.revenueEur * 0.15) / 1e7) * 1e7,
    builtYears: {},
    leased: {},
    incoming: [],
    firstIncomingMonths: 3,
    // Partners: every airline of the same parent company, and today's members of its alliance (partnersAt).
    group: j.ownerName,
    extraPartners: [],
    livery: { tail: 'solid', titles: '' },
    groupFrom: '2026-01-01',
    ownGroup: [],
    alliances: [],
    hubLounge: { seats: j.lounge, quality: 'premium' },
    parentRating: { before: j.rating, from: 2026, after: j.rating },
    hubId: j.hubId,
    fleetHistory: [],
    ...(j.loyalty ? { loyalty: { name: j.loyalty, from: 2026 } } : {}),
  };
}
