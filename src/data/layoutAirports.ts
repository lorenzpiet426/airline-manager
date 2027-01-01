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

/** Who uses what: Wikipedia's airport articles (January 2027), simplified. */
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
};

export const LAYOUT_AIRPORTS: readonly string[] = Object.keys(LAYOUTS);
