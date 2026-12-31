// What each department looks after (2026-12-22): the screens where its work lives, the screens that show who
// decides there, and a few weekly figures (last 13 weeks) for its page in Management.
import type { Department } from '../../data/managers';
import { pnlCosts, type Airline, type GameState, type PnlWeek } from '../../engine/state';
import type { Route } from '../navigation';

/** Which departments decide what a screen shows. */
export const ROUTE_DEPTS: Partial<Record<Route, Department[]>> = {
  network: ['network'],
  markets: ['network'],
  flows: ['network', 'revenue'],
  route: ['network', 'revenue'],
  plane: ['fleet', 'maintenance'],
  timetable: ['network', 'operations'],
  fares: ['revenue'],
  hub: ['network'],
  rules: ['network'],
  alliances: ['network'],
  fleet: ['fleet'],
  acquire: ['fleet'],
  maintenance: ['maintenance'],
  crews: ['flightops', 'hr'],
  product: ['product'],
  charter: ['charter'],
  cargo: ['cargo'],
  finance: ['finance'],
  marketing: ['revenue'],
  holidays: ['charter'],
  loyalty: ['revenue'],
  business: ['network', 'revenue'],
};

/** The screens where a department's settings and results are. */
export const DEPT_SCREENS: Record<Department, { route: Route; query?: Record<string, string> }[]> = {
  network: [{ route: 'network' }, { route: 'markets' }, { route: 'flows' }, { route: 'timetable' }, { route: 'hub' }, { route: 'rules' }, { route: 'alliances' }],
  revenue: [{ route: 'fares' }, { route: 'marketing' }, { route: 'loyalty' }, { route: 'business' }],
  charter: [{ route: 'charter' }, { route: 'holidays' }],
  cargo: [{ route: 'cargo' }],
  fleet: [{ route: 'fleet' }, { route: 'acquire' }],
  product: [{ route: 'product' }],
  maintenance: [{ route: 'maintenance' }],
  operations: [{ route: 'ops', query: { tab: 'today' } }, { route: 'timetable' }],
  hr: [{ route: 'crews' }],
  flightops: [{ route: 'crews' }, { route: 'timetable' }],
  safety: [{ route: 'management', query: { dept: 'safety' } }],
  finance: [{ route: 'finance' }],
};

export type FigureKind = 'money' | 'pct' | 'num' | 'score';
export interface Figure {
  key: string;
  kind: FigureKind;
  /** One value per completed week, oldest first (null where nothing was measured). */
  values: (number | null)[];
  /** Up is good (results, load) or bad (costs). */
  goodUp: boolean;
  /** Week starts, for the readout. */
  weeks: number[];
}

interface WeekSums {
  pax: number;
  seats: number;
  tickets: number;
  ops: number;
  onTime: number;
  cargoT: number;
  cargoCap: number;
  blockHours: number;
}

function sums(w: PnlWeek): WeekSums {
  const s: WeekSums = { pax: 0, seats: 0, tickets: 0, ops: 0, onTime: 0, cargoT: 0, cargoCap: 0, blockHours: 0 };
  for (const r of Object.values(w.routes)) {
    s.pax += r.pax;
    s.seats += r.seats;
    s.tickets += r.revenue - (r.cargoRevenue ?? 0);
    s.ops += r.opsFlights ?? 0;
    s.onTime += r.onTime ?? 0;
    s.cargoT += r.cargoT ?? 0;
    s.cargoCap += r.cargoCap ?? 0;
    s.blockHours += r.blockHours ?? 0;
  }
  return s;
}

const ratio = (a: number, b: number) => (b > 0 ? a / b : null);

/** A department's weekly figures for its page (the last 13 completed weeks). */
export function deptFigures(game: GameState, airline: Airline, dept: Department): Figure[] {
  const weeks = (game.finance[airline.id]?.history ?? []).slice(-13);
  if (!weeks.length) return [];
  const s = weeks.map(sums);
  const starts = weeks.map((w) => w.start);
  const line = (f: (w: PnlWeek) => number) => weeks.map(f);
  const fig = (key: string, kind: FigureKind, values: (number | null)[], goodUp = true): Figure => ({ key, kind, values, goodUp, weeks: starts });
  const result = line((w) => w.lines.revenue - pnlCosts(w.lines));
  const aircraft = Object.values(game.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'active').length;
  switch (dept) {
    case 'network':
      return [fig('result', 'money', result), fig('pax', 'num', s.map((x) => x.pax)), fig('lf', 'pct', s.map((x) => ratio(x.pax, x.seats)))];
    case 'revenue':
      return [fig('fare', 'money', s.map((x) => ratio(x.tickets, x.pax))), fig('lf', 'pct', s.map((x) => ratio(x.pax, x.seats))), fig('extras', 'money', line((w) => w.lines.ancillary ?? 0))];
    case 'charter':
      return [fig('charter', 'money', line((w) => w.lines.charter ?? 0))];
    case 'cargo':
      return [fig('cargo', 'money', line((w) => w.lines.cargo ?? 0)), fig('cargoLoad', 'pct', s.map((x) => ratio(x.cargoT, x.cargoCap)))];
    case 'fleet':
      return [fig('utilisation', 'num', s.map((x) => (aircraft ? x.blockHours / aircraft / 7 : null))), fig('lease', 'money', line((w) => w.lines.lease), false)];
    case 'product': {
      const rep = game.reputation[airline.id];
      const brand = starts.map((t) => {
        const h = rep?.history.filter((x) => x.start <= t).at(-1);
        return h ? h.score : null;
      });
      return [fig('brand', 'score', brand), fig('service', 'money', line((w) => w.lines.service ?? 0), false)];
    }
    case 'maintenance':
      return [fig('maintenance', 'money', line((w) => w.lines.maintenance), false), fig('disruption', 'money', line((w) => w.lines.disruption), false)];
    case 'operations':
      return [fig('onTime', 'pct', s.map((x) => ratio(x.onTime, x.ops))), fig('disruption', 'money', line((w) => w.lines.disruption), false)];
    case 'safety':
      return [];
    case 'hr':
      return [fig('crewShare', 'pct', weeks.map((w) => ratio(w.lines.crew, w.lines.revenue)), false), fig('crew', 'money', line((w) => w.lines.crew), false)];
    case 'flightops':
      return [fig('crew', 'money', line((w) => w.lines.crew), false), fig('perBlockHour', 'money', s.map((x, i) => ratio(weeks[i]!.lines.crew, x.blockHours)), false)];
    case 'finance':
      return [fig('result', 'money', result), fig('interest', 'money', line((w) => (w.lines.interest ?? 0) + (w.lines.hedging ?? 0)), false)];
  }
}
