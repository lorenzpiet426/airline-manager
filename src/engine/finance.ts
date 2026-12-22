// Accounting periods: adding up profit-and-loss figures from days into weeks, months, quarters and years.
import type { DelayCause } from '../data/delays';
import { emptyPnl, type CabinClass, type ClassStats, type PnlLines, type PnlWeek, type RouteStats } from './state';
import type { SimTime } from './time';
import { addMix, emptyMix } from './travellerMix';

/** A profit-and-loss period (a day, week, month, quarter or year): same shape as a week. */
export type PnlPeriod = PnlWeek;

export const newPeriod = (start: SimTime): PnlPeriod => ({ start, lines: emptyPnl(), routes: {} });

/** Adds all figures of `src` into `target`. */
export function mergePnl(target: PnlPeriod, src: PnlPeriod): void {
  for (const key of Object.keys(src.lines) as (keyof PnlLines)[]) target.lines[key] = (target.lines[key] ?? 0) + (src.lines[key] ?? 0);
  for (const [id, s] of Object.entries(src.routes)) {
    const t: RouteStats = (target.routes[id] ??= { flights: 0, seats: 0, pax: 0, revenue: 0, directCosts: 0 });
    t.flights += s.flights;
    t.seats += s.seats;
    t.pax += s.pax;
    t.revenue += s.revenue;
    t.directCosts += s.directCosts;
    if (s.ask !== undefined) t.ask = (t.ask ?? 0) + s.ask;
    if (s.rpk !== undefined) t.rpk = (t.rpk ?? 0) + s.rpk;
    if (s.blockHours !== undefined) t.blockHours = (t.blockHours ?? 0) + s.blockHours;
    if (s.transfer !== undefined) t.transfer = (t.transfer ?? 0) + s.transfer;
    if (s.opsFlights !== undefined) t.opsFlights = (t.opsFlights ?? 0) + s.opsFlights;
    if (s.onTime !== undefined) t.onTime = (t.onTime ?? 0) + s.onTime;
    if (s.delayMin !== undefined) t.delayMin = (t.delayMin ?? 0) + s.delayMin;
    if (s.diverted !== undefined) t.diverted = (t.diverted ?? 0) + s.diverted;
    if (s.cargoT !== undefined) t.cargoT = (t.cargoT ?? 0) + s.cargoT;
    for (const f of ['noShows', 'upgrades', 'volunteers', 'denied'] as const) if (s[f] !== undefined) t[f] = (t[f] ?? 0) + s[f]!;
    if (s.cargoCap !== undefined) t.cargoCap = (t.cargoCap ?? 0) + s.cargoCap;
    if (s.cargoRevenue !== undefined) t.cargoRevenue = (t.cargoRevenue ?? 0) + s.cargoRevenue;
    if (s.mix) addMix((t.mix ??= emptyMix()), s.mix);
    for (const [cause, min] of Object.entries(s.causes ?? {}) as [DelayCause, number][]) (t.causes ??= {})[cause] = (t.causes[cause] ?? 0) + min;
    for (const [cls, c] of Object.entries(s.classes ?? {}) as [CabinClass, ClassStats][]) {
      const tc = ((t.classes ??= {})[cls] ??= { seats: 0, pax: 0, revenue: 0 });
      tc.seats += c.seats;
      tc.pax += c.pax;
      tc.revenue += c.revenue;
    }
  }
}

/** Sums several periods into one that starts at `start`. */
export function sumPeriods(start: SimTime, periods: readonly PnlPeriod[]): PnlPeriod {
  const total = newPeriod(start);
  for (const p of periods) mergePnl(total, p);
  return total;
}
