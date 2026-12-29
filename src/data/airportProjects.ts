// What airports themselves build (2026-12-29, step 4 of the own airports). The real projects as they stood in December
// 2026, from press reports (docs/DATA_SOURCES.md); capacity gained, gates, odds and later charges are estimates. Projects
// that had just been given up are left out (Vienna's and Munich's third runways). Everything after is drawn per game.
export type WorkKind = 'terminal' | 'runway' | 'newAirport';

export interface RealWork {
  id: string;
  airport: string;
  kind: WorkKind;
  /** Name as people know it (the same in both languages). */
  name: string;
  /** Billions of US dollars. */
  usdBn: number;
  /** Still needs its permit, expected then; without: being built. */
  decision?: string;
  opens: string;
  /** Movements an hour gained (share of today's), contact gates, and how much the airport's charges rise. */
  slots: number;
  gates: number;
  rise: number;
  /** Chance that it is approved. */
  chance?: number;
}

export const REAL_WORKS: readonly RealWork[] = [
  { id: 'vie-t3', airport: 'LOWW', kind: 'terminal', name: 'Terminal 3 South', usdBn: 0.49, opens: '2027-06', slots: 0.05, gates: 6, rise: 0.04 },
  { id: 'ams-a', airport: 'EHAM', kind: 'terminal', name: 'Pier A', usdBn: 1.6, opens: '2027-04', slots: 0, gates: 10, rise: 0.06 },
  { id: 'jfk-nto', airport: 'KJFK', kind: 'terminal', name: 'New Terminal One', usdBn: 9.5, opens: '2027-03', slots: 0, gates: 14, rise: 0.08 },
  { id: 'cph-t3', airport: 'EKCH', kind: 'terminal', name: 'Terminal 3', usdBn: 0.78, opens: '2028-06', slots: 0.08, gates: 8, rise: 0.05 },
  { id: 'ath', airport: 'LGAV', kind: 'terminal', name: 'Terminal 40m', usdBn: 1.5, opens: '2032-06', slots: 0.2, gates: 16, rise: 0.08 },
  { id: 'bud-t3', airport: 'LHBP', kind: 'terminal', name: 'Terminal 3', usdBn: 1.17, opens: '2035-06', slots: 0.25, gates: 14, rise: 0.09 },
  { id: 'lgw-n', airport: 'EGKK', kind: 'runway', name: 'Northern Runway', usdBn: 2.9, opens: '2030-04', slots: 0.2, gates: 10, rise: 0.1 },
  { id: 'lhr-r3', airport: 'EGLL', kind: 'runway', name: 'Third Runway', usdBn: 62, decision: '2029-06', opens: '2039-06', slots: 0.4, gates: 25, rise: 0.35, chance: 0.6 },
  { id: 'zrh-rwy', airport: 'LSZH', kind: 'runway', name: 'Runways 28/32', usdBn: 0.28, decision: '2029-03', opens: '2037-03', slots: 0.05, gates: 0, rise: 0.02, chance: 0.75 },
  { id: 'muc-t2', airport: 'EDDM', kind: 'terminal', name: 'Terminal 2', usdBn: 1.5, decision: '2028-06', opens: '2035-06', slots: 0.1, gates: 12, rise: 0.06, chance: 0.9 },
  { id: 'mad', airport: 'LEMD', kind: 'terminal', name: 'Barajas 90m', usdBn: 5.2, opens: '2031-12', slots: 0.15, gates: 20, rise: 0.09 },
  { id: 'bcn', airport: 'LEBL', kind: 'runway', name: 'El Prat', usdBn: 3.7, decision: '2030-06', opens: '2036-06', slots: 0.18, gates: 16, rise: 0.09, chance: 0.5 },
  { id: 'lis', airport: 'LPPT', kind: 'newAirport', name: 'Luís de Camões', usdBn: 9.8, decision: '2028-06', opens: '2036-06', slots: 1.1, gates: 40, rise: 0.25, chance: 0.85 },
  { id: 'waw', airport: 'EPWA', kind: 'newAirport', name: 'CPK', usdBn: 11, opens: '2032-12', slots: 0.6, gates: 30, rise: 0.15 },
  { id: 'sin-r3', airport: 'WSSS', kind: 'runway', name: 'Runway 3', usdBn: 1.5, opens: '2027-10', slots: 0.2, gates: 0, rise: 0.02 },
  { id: 'sin-t5', airport: 'WSSS', kind: 'terminal', name: 'Terminal 5', usdBn: 12, opens: '2036-01', slots: 0.35, gates: 60, rise: 0.15 },
  { id: 'bkk', airport: 'VTBS', kind: 'runway', name: 'South Terminal', usdBn: 4, decision: '2028-01', opens: '2033-06', slots: 0.6, gates: 40, rise: 0.12, chance: 0.85 },
];

/** Projects drawn per game: airports as full as `from` begin to plan. */
export const NEW_WORKS = {
  since: '2027-06',
  from: 0.92,
  /** Chance a month, and the years an airport rests after its last project. */
  chance: 0.012,
  pause: 6,
  /** Share that are terminals; the others are runways. */
  terminals: 0.65,
  terminal: { usdBn: [0.4, 2], planMonths: [14, 30], buildMonths: [36, 60], slots: [0.08, 0.2], gates: 0.2, rise: [0.04, 0.1], chance: 0.88 },
  runway: { usdBn: [1, 5], planMonths: [30, 72], buildMonths: [48, 84], slots: [0.2, 0.4], gates: 0.1, rise: [0.08, 0.18], chance: 0.5 },
} as const;

export const WORK_RULES = {
  /** Not approved at first: this share goes to court and is decided again later (months). */
  court: 0.45,
  courtMonths: [12, 30],
  /** On time; the others are late (months) and dearer. */
  onTime: 0.35,
  late: { terminal: [4, 24], runway: [6, 36], newAirport: [12, 60] },
  dearer: [0.05, 0.6],
  /** New room is taken up by all airlines: this share at once, all of what they want after some years. */
  takenAtOnce: 0.35,
  fillYears: 6,
  /** Your word: a little for everybody flying there, more with your share of the flights. */
  say: { base: 0.03, perShare: 0.4, max: 0.2, pay: 0.05 },
  /** An airport that heard you oppose it has to defend its charges: this part of the rise falls away, times your share. */
  opposeRise: 0.5,
  payShares: [0.05, 0.1, 0.2],
  payFirst: 0.1,
  /** Your money buys: no higher charges for some years, and this many times your share of the new gates kept free. */
  waiverYears: 15,
  gatesKept: 3,
  /** Back when the project is refused. */
  refund: 0.5,
  /** Fewer hold-ups at an airport with new room. */
  delays: 0.7,
  /** News for everybody from this size on (billions). */
  bigBn: 3,
} as const;
