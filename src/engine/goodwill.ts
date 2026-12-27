// What aircraft makers remember about the airline (2026-12-27): signed orders, offers it walked away from, cancelled orders.
import { DEALS as D } from '../data/deals';
import type { Airline } from './state';
import { MINUTES_PER_DAY as DAY, type SimTime } from './time';

export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** Goodwill with a maker now (heals with time). */
export function goodwill(airline: Airline, maker: string, time: SimTime): number {
  const g = airline.makers?.[maker];
  if (!g) return 0;
  const healed = (D.healPerYear * (time - g.at)) / (365 * DAY);
  return Math.sign(g.value) * Math.max(0, Math.abs(g.value) - healed);
}
export function changeGoodwill(airline: Airline, maker: string, by: number, time: SimTime): void {
  (airline.makers ??= {})[maker] = { value: clamp(goodwill(airline, maker, time) + by, -1, 1), at: time };
}
/** An ordered aircraft was cancelled. */
export const makerRemembers = (airline: Airline, maker: string, time: SimTime): void => changeGoodwill(airline, maker, D.cancelled, time);
