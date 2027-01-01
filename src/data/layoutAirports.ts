// Airports drawn from their real layout (OpenStreetMap, 2027-01-01) and which airlines use which part of them. All
// other airports keep the made-up terminal. To add one: its ICAO code here, then `npm run data:layouts`.
import type { RealAllianceId } from './allianceRules.ts';

export interface TerminalUse {
  name: string;
  /** Its stands: by number, by the name of the building next to them, or by place (x1, y1, x2, y2 in metres). */
  stands?: RegExp;
  building?: RegExp;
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
  LIRF: {
    since: 2022,
    terminals: [
      { name: 'Terminal 3', stands: /^[678]/, alliances: ['oneworld'] },
      { name: 'Terminal 1', stands: /^[345]/, alliances: ['star', 'skyteam'], airlines: ['ITY'], rest: true },
    ],
  },
  EDDL: {
    since: 2013,
    terminals: [
      { name: 'Pier A', building: /Terminal A/, alliances: ['star'], airlines: ['EWG', 'DLA'] },
      { name: 'Pier C', building: /Terminal C/ },
      { name: 'Pier B', building: /Terminal B|Main/, rest: true },
    ],
  },
  EDDH: {
    since: 2005,
    terminals: [
      { name: 'Terminals 1, 2', stands: /./, rest: true },
    ],
  },
  EDDK: {
    since: 2000,
    terminals: [
      { name: 'Terminal 1', building: /Terminal 1|^$/, alliances: ['star'], airlines: ['EWG'] },
      { name: 'Terminal 2', building: /Terminal 2/, rest: true },
    ],
  },
  LFPO: {
    since: 2019,
    terminals: [
      { name: 'Orly 3', building: /Orly 3/, airlines: ['TVF', 'TRA', 'VLG'] },
      { name: 'Orly 1, 2', building: /1 et 2/, airlines: ['EZY', 'EJU'] },
      { name: 'Orly 4', building: /./, rest: true },
    ],
  },
  LFMN: {
    since: 2002,
    terminals: [
      { name: 'Terminal 2', building: /Terminal 2/, alliances: ['skyteam'], airlines: ['EZY', 'EJU'] },
      { name: 'Terminal 1', building: /Terminal 1/, rest: true },
    ],
  },
  LSGG: {
    since: 2021,
    terminals: [
      { name: 'East Wing', stands: /^1[5-9]/ },
      { name: 'Terminal 1', stands: /./, rest: true },
    ],
  },
  LPPR: {
    since: 2007,
    terminals: [
      { name: 'Terminal', stands: /./, rest: true },
    ],
  },
  LIPZ: {
    since: 2002,
    terminals: [
      { name: 'Terminal', stands: /./, rest: true },
    ],
  },
  LEPA: {
    since: 1997,
    terminals: [
      { name: 'Module A', building: / A$/ },
      { name: 'Module B', building: / B$/, airlines: ['ANE', 'SWT'] },
      { name: 'Module D', building: / D$/, airlines: ['RYR'] },
      { name: 'Module C', building: / C$/, rest: true },
    ],
  },
  LEMG: {
    since: 2010,
    terminals: [
      { name: 'Terminal 3', building: /3/, rest: true },
      { name: 'Terminals 1, 2', building: /[12]/, airlines: ['RYR', 'MAY'] },
    ],
  },
  LHBP: {
    since: 2018,
    terminals: [
      { name: 'Terminal 2B', building: /B utas|2B/, alliances: ['oneworld', 'skyteam'] },
      { name: 'Terminal 2A', building: /./, rest: true },
    ],
  },
  OMDB: {
    since: 2016,
    terminals: [
      { name: 'Concourses A–C', building: /Concourse/, airlines: ['UAE'] },
      { name: 'Terminal 2', building: /٢/, airlines: ['FDB'] },
      { name: 'Concourse D', building: /./, rest: true },
    ],
  },
  OTHH: {
    since: 2022,
    terminals: [
      { name: 'Terminal', stands: /./, rest: true },
    ],
  },
  OMAA: {
    since: 2024,
    terminals: [
      { name: 'Terminal A', building: /زايد/, rest: true },
      { name: 'Old terminals', building: /Terminal [123]/ },
    ],
  },
  WSSS: {
    since: 2018,
    terminals: [
      { name: 'Terminal 3', building: /3/, alliances: ['skyteam'], airlines: ['SIA'] },
      { name: 'Terminal 2', building: /2/, airlines: ['SIA', 'MAS'] },
      { name: 'Terminal 4', building: /4/, airlines: ['CPA', 'KAL', 'HVN', 'AXM', 'AIQ', 'AWQ', 'CEB', 'JJA'] },
      { name: 'Terminal 1', building: /1/, rest: true },
    ],
  },
  VHHH: {
    since: 2022,
    terminals: [
      { name: 'Midfield', building: /中場/ },
      { name: 'Satellite', building: /衛星/ },
      { name: 'Terminal 1', building: /一號/, rest: true },
    ],
  },
  RJTT: {
    since: 2020,
    terminals: [
      { name: 'Terminal 1', building: /第1/, alliances: ['oneworld'], airlines: ['JAL', 'SKY', 'SFJ'] },
      { name: 'Terminal 2', building: /第2/, airlines: ['ANA', 'ADO', 'SNJ'] },
      { name: 'Terminal 3', building: /第3/, rest: true },
    ],
  },
  RJAA: {
    since: 2015,
    terminals: [
      { name: 'Terminal 1', building: /第1/, alliances: ['star', 'skyteam'] },
      { name: 'Terminal 3', building: /第3/, airlines: ['JJP', 'SJO'], models: ['lowcost'] },
      { name: 'Terminal 2', building: /第2/, alliances: ['oneworld'], rest: true },
    ],
  },
  RKSI: {
    since: 2024,
    terminals: [
      { name: 'Terminal 2', building: /제2/, alliances: ['skyteam'], airlines: ['KAL', 'AAR', 'JNA', 'ABL', 'ASV'] },
      { name: 'Concourse', building: /탑승동/ },
      { name: 'Terminal 1', building: /제1/, rest: true },
    ],
  },
  RCTP: {
    since: 2000,
    terminals: [
      { name: 'Terminals 1, 2', stands: /./, rest: true },
    ],
  },
  VTBS: {
    since: 2023,
    terminals: [
      { name: 'Satellite 1', stands: /^S/, airlines: ['THA', 'TAX', 'TVJ'] },
      { name: 'Terminal', stands: /./, rest: true },
    ],
  },
  WMKK: {
    since: 2014,
    terminals: [
      { name: 'Terminal 2', building: /Pier/, airlines: ['AXM', 'XAX', 'AIQ', 'AWQ'], models: ['lowcost'] },
      { name: 'Satellite', building: /Satellite/, alliances: ['oneworld'] },
      { name: 'Terminal 1', building: /./, rest: true },
    ],
  },
  WIII: {
    since: 2016,
    terminals: [
      { name: 'Terminal 3', building: /3/, alliances: ['skyteam', 'star', 'oneworld'], airlines: ['GIA'], rest: true },
      { name: 'Terminal 2', building: /2/, airlines: ['AWQ', 'AXM'] },
      { name: 'Terminal 1', building: /1/, airlines: ['LNI', 'CTV'], models: ['lowcost'] },
    ],
  },
  ZBAA: {
    since: 2008,
    terminals: [
      { name: 'Terminal 3', building: /3号/, alliances: ['star', 'oneworld'], rest: true },
      { name: 'Terminal 2', building: /2号|T2/, alliances: ['skyteam'], airlines: ['CHH'] },
    ],
  },
  ZSPD: {
    since: 2019,
    terminals: [
      { name: 'Terminal 1', building: /1号|S1/, alliances: ['skyteam'], airlines: ['CES', 'CSH', 'DKH'] },
      { name: 'Terminal 2', building: /2号|S2/, rest: true },
    ],
  },
  ZGGG: {
    since: 2018,
    terminals: [
      { name: 'Terminal 2', building: /T2/, alliances: ['skyteam'], airlines: ['CSN', 'CXA', 'CSZ'] },
      { name: 'Terminal 1', building: /T1/, rest: true },
    ],
  },
  YSSY: {
    since: 2000,
    terminals: [
      { name: 'Terminal 3', building: /3/, airlines: ['QFA', 'QLK'] },
      { name: 'Terminal 2', building: /2/, airlines: ['VOZ', 'JST', 'RXA'], models: ['lowcost'] },
      { name: 'Terminal 1', building: /1/, rest: true },
    ],
  },
  YMML: {
    since: 2015,
    terminals: [
      { name: 'Terminal 1', building: /T1/, airlines: ['QFA', 'QLK'] },
      { name: 'Terminal 3', building: /T3/, airlines: ['VOZ'] },
      { name: 'Terminal 4', building: /T4/, airlines: ['JST', 'RXA'], models: ['lowcost'] },
      { name: 'Terminal 2', stands: /^D/, rest: true },
    ],
  },
  NZAA: {
    since: 2010,
    terminals: [
      { name: 'Domestic', building: /Domestic/, airlines: ['ANZ', 'JST'] },
      { name: 'International', building: /International/, rest: true },
    ],
  },
  FAOR: {
    since: 2009,
    terminals: [
      { name: 'Terminal', stands: /./, rest: true },
    ],
  },
  FACT: {
    since: 2009,
    terminals: [
      { name: 'Terminal', stands: /./, rest: true },
    ],
  },
  HKJK: {
    since: 2014,
    terminals: [
      { name: 'Terminal 1', stands: /./, rest: true },
    ],
  },
  HAAB: {
    since: 2019,
    terminals: [
      { name: 'Terminal 2', stands: /./, rest: true },
    ],
  },
  HECA: {
    since: 2016,
    terminals: [
      { name: 'Terminal 3', building: /^[جف]/, alliances: ['star'], airlines: ['MSR'] },
      { name: 'Terminal 2', building: /Terminal 2/, alliances: ['skyteam'], airlines: ['UAE', 'ETD', 'QTR', 'BAW', 'SVA'] },
      { name: 'Terminal 1', building: /./, rest: true },
    ],
  },
  LLBG: {
    since: 2018,
    terminals: [
      { name: 'Terminal 3', stands: /./, rest: true },
    ],
  },
  SBGR: {
    since: 2014,
    terminals: [
      { name: 'Terminal 1', building: /1/, airlines: ['AZU'] },
      { name: 'Terminal 3', building: /3/, alliances: ['star', 'oneworld', 'skyteam'] },
      { name: 'Terminal 2', building: /2|^$/, airlines: ['GLO', 'TAM'], rest: true },
    ],
  },
  SCEL: {
    since: 2022,
    terminals: [
      { name: 'Terminal 1', building: /1 Nac|Espigón [AB]|T1M/ },
      { name: 'Terminal 2', building: /./, rest: true },
    ],
  },
  SKBO: {
    since: 2018,
    terminals: [
      { name: 'Terminal 2', building: /T2/ },
      { name: 'Terminal 1', building: /T1/, rest: true },
    ],
  },
  MMMX: {
    since: 2007,
    terminals: [
      { name: 'Terminal 2', building: /2/, airlines: ['AMX', 'SLI', 'DAL', 'LAN'] },
      { name: 'Terminal 1', building: /1/, rest: true },
    ],
  },
  CYYZ: {
    since: 2007,
    terminals: [
      { name: 'Terminal 1', building: /Terminal 1/, alliances: ['star'], airlines: ['ACA', 'UAE', 'MSR'] },
      { name: 'Infield', building: /Infield/ },
      { name: 'Terminal 3', building: /Terminal 3/, rest: true },
    ],
  },
  CYUL: {
    since: 2016,
    terminals: [
      { name: 'Terminal', stands: /./, rest: true },
    ],
  },
  CYVR: {
    since: 2021,
    terminals: [
      { name: 'South Terminal', building: /South/ },
      { name: 'Domestic', building: /Dome/, airlines: ['ACA', 'WJA', 'FLE', 'JZA'], rest: true },
      { name: 'International', building: /Inte/, alliances: ['skyteam', 'oneworld', 'star'] },
    ],
  },
  KATL: {
    since: 2012,
    terminals: [
      { name: 'Concourses A–D', stands: /^[ABD]/, airlines: ['DAL'], rest: true },
      { name: 'Concourses E, F', stands: /^[EF]/, alliances: ['skyteam'] },
      { name: 'Concourse T', stands: /^T/, alliances: ['star', 'oneworld'] },
      { name: 'Concourse C', stands: /^C/, airlines: ['SWA'], models: ['lowcost'] },
    ],
  },
  KORD: {
    since: 2013,
    terminals: [
      { name: 'Terminal 1', stands: /^[BC]/, alliances: ['star'] },
      { name: 'Terminal 2', stands: /^[EF]/, airlines: ['JZA'] },
      { name: 'Terminal 3', stands: /^[GHKL]/, airlines: ['AAL', 'ASA', 'IBE', 'JAL'] },
      { name: 'Terminal 5', stands: /^M/, rest: true },
    ],
  },
  KLAX: {
    since: 2021,
    terminals: [
      { name: 'Terminal 1', stands: /^1\d[AB]?$/, airlines: ['SWA'] },
      { name: 'Terminals 2, 3', stands: /^(2\d|3\d)[AB]?$/, airlines: ['DAL', 'WJA', 'AMX', 'VIR'] },
      { name: 'Terminals 4, 5', stands: /^(4\d|5\d)[A-IW]?$/, airlines: ['AAL', 'JBU', 'FFT'] },
      { name: 'Terminals 6–8', stands: /^[678]\d[ABW]?$/, airlines: ['UAL', 'ASA', 'ACA'] },
      { name: 'Midfield West', stands: /^[24]\d\d/ },
      { name: 'International', stands: /^1\d\d/, rest: true },
    ],
  },
  KDFW: {
    since: 2011,
    terminals: [
      { name: 'Terminals A, C', stands: /^[AC]/, airlines: ['AAL'] },
      { name: 'Terminal B', stands: /^B/, airlines: ['ENY'] },
      { name: 'Terminal D', stands: /^D/, alliances: ['oneworld', 'star', 'skyteam'] },
      { name: 'Terminal E', stands: /^E/, airlines: ['DAL', 'UAL', 'ASA', 'JBU', 'FFT'], models: ['lowcost'], rest: true },
    ],
  },
  KDEN: {
    since: 2022,
    terminals: [
      { name: 'Concourse B', stands: /^B/, airlines: ['UAL'] },
      { name: 'Concourse C', stands: /^C/, airlines: ['SWA'] },
      { name: 'Concourse A', stands: /^A/, rest: true },
    ],
  },
  KSFO: {
    since: 2024,
    terminals: [
      { name: 'Terminal 3', stands: /^[EF]/, airlines: ['UAL'] },
      { name: 'International G', stands: /^G/, alliances: ['star'] },
      { name: 'Terminal 2', stands: /^D/, airlines: ['DAL', 'ASA'] },
      { name: 'Terminal 1', stands: /^[BC]/, airlines: ['AAL', 'SWA', 'JBU', 'HAL'], models: ['lowcost'] },
      { name: 'International A', stands: /^A/, rest: true },
    ],
  },
  KEWR: {
    since: 2023,
    terminals: [
      { name: 'Terminal C', building: /Terminal C/, airlines: ['UAL'] },
      { name: 'Terminal A', building: /Terminal A/, airlines: ['AAL', 'DAL', 'JBU', 'ACA'] },
      { name: 'Terminal B', building: /Terminal B/, rest: true },
    ],
  },
  KIAD: {
    since: 2010,
    terminals: [
      { name: 'Concourses C, D', stands: /^[CD]/, airlines: ['UAL'] },
      { name: 'Gates Z', stands: /^Z/ },
      { name: 'Concourses A, B', stands: /^[AB]/, rest: true },
    ],
  },
  KIAH: {
    since: 2023,
    terminals: [
      { name: 'Terminals C, E', stands: /^[CE]/, airlines: ['UAL'] },
      { name: 'Terminal B', stands: /^B/ },
      { name: 'Terminal D', stands: /^D/, alliances: ['star', 'skyteam'], rest: true },
      { name: 'Terminal A', stands: /^A/, airlines: ['DAL', 'AAL', 'FFT', 'SWA', 'ACA'], models: ['lowcost'] },
    ],
  },
  KBOS: {
    since: 2021,
    terminals: [
      { name: 'Terminal A', stands: /^A/, airlines: ['DAL'] },
      { name: 'Terminal B', stands: /^B/, airlines: ['AAL', 'UAL', 'ACA'] },
      { name: 'Terminal C', stands: /^C/, airlines: ['JBU', 'KAP', 'EIN'] },
      { name: 'Terminal E', stands: /^E/, rest: true },
    ],
  },
  KMIA: {
    since: 2014,
    terminals: [
      { name: 'Concourse D', stands: /^D/, airlines: ['AAL'] },
      { name: 'Concourses E–G', stands: /^[EFG]/, alliances: ['oneworld'] },
      { name: 'Concourses H, J', stands: /^[HJ]/, rest: true },
    ],
  },
  KSEA: {
    since: 2022,
    terminals: [
      { name: 'Gates N', stands: /^N/, airlines: ['ASA', 'HAL'] },
      { name: 'Gates S', stands: /^S/, alliances: ['skyteam', 'oneworld', 'star'] },
      { name: 'Gates A, B', stands: /^[AB]/, airlines: ['DAL', 'UAL', 'SWA'], rest: true },
      { name: 'Gates C, D', stands: /^[CDQ]/, airlines: ['QXE'] },
    ],
  },
  KMCO: {
    since: 2022,
    terminals: [
      { name: 'Terminal C', building: /Terminal C/, airlines: ['JBU', 'EIN', 'BAW', 'VIR', 'DLH', 'UAE', 'ICE'] },
      { name: 'Airside 1', building: /Airside 1/, airlines: ['SWA', 'AAL'] },
      { name: 'Airside 2', building: /Airside 2/, airlines: ['SWA'] },
      { name: 'Airside 3', building: /Airside 3/, airlines: ['UAL', 'FFT'], models: ['lowcost'] },
      { name: 'Airside 4', building: /Airside 4/, airlines: ['DAL'], rest: true },
    ],
  },
  KLAS: {
    since: 2012,
    terminals: [
      { name: 'Concourses A–C', stands: /^[ABC]\d/, airlines: ['SWA', 'AAY'] },
      { name: 'Terminal 3', stands: /^E/, alliances: ['oneworld', 'star', 'skyteam'], airlines: ['FFT', 'WJA'] },
      { name: 'Concourse D', stands: /^D/, airlines: ['DAL', 'AAL', 'UAL', 'ASA'], rest: true },
    ],
  },
  KCLT: {
    since: 2023,
    terminals: [
      { name: 'Concourses A–C', stands: /^[ABC]/, airlines: ['AAL'], rest: true },
      { name: 'Concourses D, E', stands: /^[DE]/, alliances: ['oneworld', 'star'] },
    ],
  },
  KPHL: {
    since: 2003,
    terminals: [
      { name: 'Terminals B, C', stands: /^[BC]/, airlines: ['AAL'] },
      { name: 'Terminal A', stands: /^A/, alliances: ['oneworld'] },
      { name: 'Terminal F', stands: /^F/ },
      { name: 'Terminals D, E', stands: /^[DE]/, rest: true },
    ],
  },
  KMSP: {
    since: 2020,
    terminals: [
      { name: 'Terminal 2', stands: /^H/, airlines: ['SCX', 'SWA', 'JBU', 'ICE'], models: ['lowcost'] },
      { name: 'Concourse E', stands: /^E/, alliances: ['oneworld', 'star'], rest: true },
      { name: 'Concourses A–G', stands: /^[ABCDFG]/, alliances: ['skyteam'], airlines: ['DAL'] },
    ],
  },
  KDTW: {
    since: 2008,
    terminals: [
      { name: 'McNamara', stands: /^[ABC]/, alliances: ['skyteam'], airlines: ['DAL'] },
      { name: 'Evans', stands: /^D/, rest: true },
    ],
  },
  KLGA: {
    since: 2022,
    terminals: [
      { name: 'Terminal C', building: /Terminal C/, airlines: ['DAL', 'WJA'] },
      { name: 'Terminal A', building: /Terminal A/ },
      { name: 'Terminal B', building: /./, rest: true },
    ],
  },
};

export const LAYOUT_AIRPORTS: readonly string[] = Object.keys(LAYOUTS);
