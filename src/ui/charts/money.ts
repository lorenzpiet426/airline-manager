// Money grouped for the charts (2026-12-22): the P&L's cost lines in nine groups a beginner can follow.
import { pnlCosts, type PnlLines, type PnlWeek } from '../../engine/state';

export type CostGroup = 'fuel' | 'crew' | 'aircraft' | 'airports' | 'sales' | 'holidays' | 'disruption' | 'overhead' | 'finance';
export const COST_GROUPS: Record<CostGroup, (keyof PnlLines)[]> = {
  fuel: ['fuel'],
  crew: ['crew'],
  aircraft: ['lease', 'depreciation', 'maintenance', 'disposals', 'manufacturer'],
  airports: ['airport', 'handling', 'navigation', 'climate'],
  sales: ['distribution', 'service', 'loyalty', 'marketing'],
  holidays: ['holidayCosts'],
  disruption: ['disruption'],
  overhead: ['overhead'],
  finance: ['interest', 'hedging', 'investments'],
};
export const GROUP_ORDER = Object.keys(COST_GROUPS) as CostGroup[];

export const groupCost = (l: PnlLines, g: CostGroup): number => COST_GROUPS[g].reduce((n, k) => n + ((l[k] as number | undefined) ?? 0), 0);

/** Weeks the cash would pay the cash costs for (average of the last four weeks, without write-offs). */
export function cashWeeks(cash: number, history: PnlWeek[]): number | null {
  const last = history.slice(-4);
  if (!last.length) return null;
  const weekly = last.reduce((n, w) => n + pnlCosts(w.lines) - (w.lines.depreciation ?? 0), 0) / last.length;
  return weekly > 0 ? cash / weekly : null;
}
