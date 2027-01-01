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
    { id: 'network', every: 'month', on: 28 },
    { id: 'idle', every: 'week', on: 4 },
    { id: 'special', every: 'week', on: 1 },
    { id: 'rights', every: 'month', on: 4 },
    { id: 'deals', every: 'month', on: 6 },
    { id: 'slots', every: 'month', on: 9 },
    { id: 'partners', ...quarter(7, 0) },
    { id: 'hubBuild', ...quarter(10, 0) },
  ],
  revenue: [
    { id: 'fares', every: 'week', on: 1 },
    { id: 'rivalSales', every: 'week', on: 1 },
    { id: 'limits', every: 'week', on: 1 },
    { id: 'flightFares', every: 'week', on: 1 },
    { id: 'buckets', ...quarter(12, 0) },
    { id: 'model', every: 'month', on: 5 },
    { id: 'campaigns', every: 'month', on: 26 },
    { id: 'loyalty', ...quarter(13, 0) },
    { id: 'cards', every: 'month', on: 14 },
  ],
  charter: [
    { id: 'charter', every: 'week', on: 1 },
    { id: 'holidays', every: 'month', on: 15 },
  ],
  cargo: [
    { id: 'cargoBids', every: 'week', on: 1 },
    { id: 'cargoRates', every: 'month', on: 24 },
    { id: 'freighters', every: 'month', on: 24 },
  ],
  fleet: [
    { id: 'fleet', every: 'month', on: 2 },
    { id: 'leaseOut', every: 'week', on: 1 },
    { id: 'aircraftAsked', every: 'day' },
  ],
  product: [
    { id: 'arrivalCabin', every: 'day' },
    { id: 'cabins', every: 'month', on: 25 },
    { id: 'brand', every: 'month', on: 25 },
    { id: 'newSeats', ...quarter(25, 0) },
    { id: 'onboard', every: 'month', on: 25 },
    { id: 'dining', every: 'month', on: 25 },
    { id: 'caterer', every: 'month', on: 25 },
    { id: 'look', every: 'months', on: 25, months: [10] },
    { id: 'care', ...quarter(25, 1) },
    { id: 'training', every: 'months', on: 25, months: [1] },
    { id: 'uniform', every: 'months', on: 25, months: [8] },
    { id: 'lounges', ...quarter(21, 0) },
  ],
  maintenance: [
    { id: 'checks', every: 'day' },
    { id: 'hangar', every: 'month', on: 26 },
    { id: 'upgrades', ...quarter(26, 1) },
    { id: 'noise', every: 'month', on: 26 },
  ],
  operations: [
    { id: 'tails', every: 'day' },
    { id: 'gates', every: 'month', on: 8 },
    { id: 'spares', every: 'month', on: 11 },
    { id: 'buffers', every: 'month', on: 11 },
  ],
  flightops: [
    { id: 'crewPlan', every: 'week', on: 1 },
    { id: 'standby', every: 'week', on: 1 },
    { id: 'flying', ...quarter(17, 1) },
    { id: 'simulators', ...quarter(18, 0) },
  ],
  safety: [
    { id: 'reports', every: 'day' },
    { id: 'findings', every: 'week', on: 2 },
    { id: 'measures', ...quarter(16, 0) },
  ],
  hr: [
    { id: 'surplus', every: 'week', on: 1 },
    { id: 'pay', every: 'month', on: 14 },
    { id: 'seasonalCrew', every: 'months', on: 14, months: [8] },
    { id: 'cadets', every: 'months', on: 18, months: [0, 2, 8] },
    { id: 'wages', every: 'day' },
  ],
  finance: [
    { id: 'crisis', every: 'week', on: 1 },
    { id: 'costs', every: 'month', on: 27 },
    { id: 'treasury', every: 'month', on: 27 },
    { id: 'dividend', every: 'months', on: 27, months: [3] },
    { id: 'ipo', every: 'months', on: 27, months: [3, 9] },
  ],
};
