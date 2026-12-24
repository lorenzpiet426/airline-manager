// The regular work of each department (2026-12-24): what its head does and how often, as shown on the department's page.
// The days are the ones the reviews really run on (managers.ts); `auto` = work that goes on by itself every day.
import type { Department } from './managers';

export type TaskEvery =
  | { every: 'day' }
  /** Day of the week, 0 = Sunday. */
  | { every: 'week'; on: number }
  | { every: 'month'; on: number }
  /** Only in these months (0 = January). */
  | { every: 'months'; on: number; months: readonly number[] };

export type DeptTask = { id: string } & TaskEvery;
const quarter = (on: number, first: 0 | 1 | 2) => ({ every: 'months' as const, on, months: [first, first + 3, first + 6, first + 9] });

export const DEPT_TASKS: Readonly<Record<Department, readonly DeptTask[]>> = {
  network: [
    { id: 'network', every: 'month', on: 3 },
    { id: 'idle', every: 'week', on: 4 },
    { id: 'special', every: 'week', on: 1 },
    { id: 'rights', every: 'month', on: 4 },
    { id: 'deals', every: 'month', on: 6 },
    { id: 'slots', every: 'month', on: 9 },
    { id: 'partners', ...quarter(7, 2) },
  ],
  revenue: [
    { id: 'fares', every: 'week', on: 1 },
    { id: 'limits', every: 'week', on: 1 },
    { id: 'flightFares', every: 'week', on: 1 },
    { id: 'buckets', ...quarter(12, 0) },
    { id: 'model', every: 'month', on: 5 },
    { id: 'loyalty', ...quarter(13, 1) },
  ],
  charter: [{ id: 'charter', every: 'week', on: 1 }],
  cargo: [
    { id: 'cargoBids', every: 'week', on: 1 },
    { id: 'cargoRates', every: 'month', on: 24 },
    { id: 'freighters', every: 'month', on: 24 },
  ],
  fleet: [
    { id: 'fleet', every: 'month', on: 10 },
    { id: 'aircraftAsked', every: 'day' },
  ],
  product: [
    { id: 'arrivalCabin', every: 'day' },
    { id: 'cabins', every: 'month', on: 20 },
    { id: 'brand', every: 'month', on: 20 },
    { id: 'onboard', every: 'month', on: 20 },
    { id: 'lounges', ...quarter(21, 0) },
  ],
  maintenance: [
    { id: 'checks', every: 'day' },
    { id: 'hangar', every: 'month', on: 17 },
    { id: 'upgrades', ...quarter(17, 1) },
    { id: 'noise', every: 'month', on: 17 },
  ],
  operations: [
    { id: 'tails', every: 'day' },
    { id: 'gates', every: 'month', on: 8 },
    { id: 'spares', every: 'month', on: 11 },
    { id: 'buffers', every: 'month', on: 11 },
  ],
  hr: [
    { id: 'crewPlan', every: 'week', on: 1 },
    { id: 'surplus', every: 'week', on: 1 },
    { id: 'standby', every: 'week', on: 1 },
    { id: 'pay', every: 'month', on: 14 },
    { id: 'seasonalCrew', every: 'months', on: 14, months: [8] },
    { id: 'wages', every: 'day' },
  ],
  finance: [
    { id: 'costs', every: 'month', on: 15 },
    { id: 'treasury', every: 'month', on: 15 },
    { id: 'dividend', every: 'months', on: 15, months: [3] },
    { id: 'ipo', every: 'months', on: 15, months: [3, 9] },
  ],
};
