// Airports drawn from their real layout (OpenStreetMap, 2027-01-01) and which airlines use which part of them. All
// other airports keep the made-up terminal. To add one: its ICAO code here, then `npm run data:layouts`.
import type { RealAllianceId } from './allianceRules.ts';

export interface TerminalUse {
  name: string;
  /** Its stands: by number, or by place (x1, y1, x2, y2 in the layout's metres). */
  stands: RegExp;
  area?: [number, number, number, number];
  alliances?: RealAllianceId[];
  airlines?: string[];
  models?: string[];
  /** Everybody who has no place elsewhere. */
  rest?: true;
}

export interface LayoutInfo {
  /** The layout of today fits from this year on. */
  since: number;
  terminals: TerminalUse[];
}

/** Who uses what, simplified: LOWW, EGLL, LEBL and KJFK after Wikipedia's airport articles (January 2027), the others from
 * general knowledge. */
export const LAYOUTS: Readonly<Record<string, LayoutInfo>> = {
  LOWW: {
    since: 2012,
    terminals: [
      { name: 'Terminal 3', stands: /^F/, alliances: ['star'], airlines: ['UAE', 'KAL', 'QTR'] },
      { name: 'Pier D', stands: /^D/ },
      { name: 'Terminal 1', stands: /^C/, rest: true },
    ],
  },
  EDDM: {
    since: 2016,
    terminals: [
      { name: 'Terminal 2', stands: /^[23]/, alliances: ['star'], airlines: ['DLA', 'LHX', 'OCN'] },
      { name: 'Terminal 1', stands: /^1/, rest: true },
    ],
  },
  EGLL: {
    since: 2015,
    terminals: [
      { name: 'Terminal 5', stands: /^5/, airlines: ['BAW', 'IBE', 'IBS'] },
      { name: 'Terminal 2', stands: /^2/, alliances: ['star'], airlines: ['EIN', 'ICE', 'CAL'] },
      { name: 'Terminal 3', stands: /^3/, alliances: ['oneworld'], airlines: ['VIR', 'DAL', 'AMX', 'UAE'] },
      { name: 'Terminal 4', stands: /^4/, alliances: ['skyteam'], airlines: ['QTR', 'MAS', 'RAM', 'ETD'], rest: true },
    ],
  },
  LEBL: {
    since: 2009,
    terminals: [
      { name: 'Terminal 2', stands: /^(9|1)\d/, airlines: ['RYR', 'MAY', 'EZY', 'EJU', 'TRA', 'TVF'], models: ['lowcost'] },
      { name: 'Terminal 1', stands: /^2/, airlines: ['VLG'], rest: true },
    ],
  },
  KJFK: {
    since: 2026,
    terminals: [
      { name: 'Terminal 8', stands: /^\d/, area: [-950, -950, -200, -350], alliances: ['oneworld'] },
      { name: 'Terminal 4', stands: /^[AB]/, airlines: ['DAL', 'KLM', 'VIR', 'AMX', 'SIA', 'AIC', 'UAE'], rest: true },
      { name: 'Terminal 5', stands: /^5\d\d/, models: ['lowcost'], airlines: ['KAP', 'SCX', 'JBU'] },
      { name: 'Terminal 6', stands: /^6\d\d/, airlines: ['CPA', 'ANA', 'ETH', 'EIN', 'CFG', 'ICE'] },
      { name: 'Terminal 1', stands: /^\d/, area: [-950, -350, 150, 600], alliances: ['star', 'skyteam'], airlines: ['RAM'] },
    ],
  },
  EDDF: {
    since: 2026,
    terminals: [
      { name: 'Terminal 1', stands: /^[ABC]/, alliances: ['star'], airlines: ['CFG', 'DLA', 'LHX', 'OCN', 'EWG'] },
      { name: 'Terminal 3', stands: /^[GHJ]/, rest: true },
    ],
  },
  LFPG: {
    since: 2022,
    terminals: [
      { name: 'Terminal 2E–2G', stands: /^[EFGHJKLM]/, alliances: ['skyteam'], airlines: ['HOP'] },
      { name: 'Terminal 2A, 2C', stands: /^[AC]/, alliances: ['oneworld'], airlines: ['UAE', 'ETD'] },
      { name: 'Terminal 2B, 2D', stands: /^[BD]/, airlines: ['EZY', 'EJU', 'FIN'], models: ['lowcost'] },
      { name: 'Terminal 1', stands: /^[T-Z]/, alliances: ['star'], rest: true },
    ],
  },
  EHAM: {
    since: 2000,
    terminals: [
      { name: 'Piers B–F', stands: /^[BCDEF]/, alliances: ['skyteam'], airlines: ['KLC'] },
      { name: 'Piers H, M', stands: /^[HM]/, airlines: ['EZY', 'EJU'], models: ['lowcost'] },
      { name: 'Pier G', stands: /^G/, rest: true },
    ],
  },
  LEMD: {
    since: 2006,
    terminals: [
      { name: 'Terminal 4', stands: /^[35]\d\d/, alliances: ['oneworld'], airlines: ['VLG', 'IBS', 'IBE', 'ANE', 'UAE'] },
      { name: 'Terminal 2', stands: /^T(1[4-9]|2\d|3\d)/, alliances: ['star', 'skyteam'] },
      { name: 'Terminal 1', stands: /^(T\d|7\d$)/, rest: true },
    ],
  },
  LSZH: {
    since: 2011,
    terminals: [
      { name: 'Dock A', stands: /^A/, alliances: ['star'], airlines: ['EDW'] },
      { name: 'Dock E', stands: /^E/ },
      { name: 'Docks B, D', stands: /^[BCD]/, rest: true },
    ],
  },
  EKCH: {
    since: 2019,
    terminals: [
      { name: 'Piers B–D', stands: /^[BCD]/, alliances: ['skyteam', 'star'], airlines: ['SAS'] },
      { name: 'CPH Go', stands: /^(E36|F)/, airlines: ['EZY', 'EJU', 'RYR', 'TRA'], models: ['lowcost'] },
      { name: 'Pier E', stands: /^E/ },
      { name: 'Pier A', stands: /^A/, rest: true },
    ],
  },
  ESSA: {
    since: 2020,
    terminals: [
      { name: 'Terminal 4', stands: /^(3[3-9]|4\d)/ },
      { name: 'Terminal 3', stands: /^5/ },
      { name: 'Terminal 2', stands: /^6/ },
      { name: 'Terminal 5', stands: /^(\d$|1\d|F|3[12])/, rest: true },
    ],
  },
  ENGM: { since: 2017, terminals: [{ name: 'Terminal', stands: /./, rest: true }] },
  EFHK: { since: 2022, terminals: [{ name: 'Terminal', stands: /./, rest: true }] },
  EBBR: {
    since: 2015,
    terminals: [
      { name: 'Pier A', stands: /^1/, alliances: ['star'] },
      { name: 'Pier B', stands: /^2/, rest: true },
    ],
  },
  EIDW: {
    since: 2011,
    terminals: [
      { name: 'Terminal 2', stands: /^4/, airlines: ['EIN', 'DAL', 'UAL', 'AAL', 'JBU'] },
      { name: 'Terminal 1', stands: /^[123]/, rest: true },
    ],
  },
  EGKK: {
    since: 2017,
    terminals: [
      { name: 'North Terminal', stands: /^(4[6-9]|5|6)/, airlines: ['EZY', 'EJU', 'UAE', 'QTR', 'DAL'] },
      { name: 'South Terminal', stands: /^([1-3]|4[0-5])/, rest: true },
    ],
  },
  EGCC: {
    since: 2026,
    terminals: [
      { name: 'Terminal 3', stands: /^\d\d?[LR]?$/, airlines: ['RYR', 'MAY', 'BAW'] },
      { name: 'Terminal 2', stands: /^[123]\d\d/, rest: true },
    ],
  },
  EGSS: {
    since: 2009,
    terminals: [
      { name: 'Satellites 2, 3', stands: /^[3-6]/, airlines: ['RYR', 'MAY', 'RUK'], models: ['lowcost'] },
      { name: 'Satellite 1', stands: /^[12]/, rest: true },
    ],
  },
  LTFM: { since: 2019, terminals: [{ name: 'Terminal', stands: /./, rest: true }] },
  EPWA: { since: 2015, terminals: [{ name: 'Terminal A', stands: /./, rest: true }] },
  LKPR: {
    since: 2006,
    terminals: [
      { name: 'Terminal 1', stands: /^(\d|1[0-6]|5[12])[AB]?$/, airlines: ['UAE', 'KAL', 'BAW'] },
      { name: 'Terminal 2', stands: /./, rest: true },
    ],
  },
  LPPT: {
    since: 2014,
    terminals: [
      { name: 'Terminal 2', stands: /^2/, airlines: ['RYR', 'EZY', 'EJU', 'WZZ'] },
      { name: 'Terminal 1', stands: /^1/, rest: true },
    ],
  },
  EDDB: { since: 2020, terminals: [{ name: 'Terminal 1', stands: /./, rest: true }] },
  LGAV: { since: 2001, terminals: [{ name: 'Terminal', stands: /./, rest: true }] },
  LIMC: { since: 2013, terminals: [{ name: 'Terminal 1', stands: /./, rest: true }] },
};

export const LAYOUT_AIRPORTS: readonly string[] = Object.keys(LAYOUTS);
