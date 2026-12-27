// What the heads of department need to know about the business plan (2026-12-27). Apart from engine/businessPlan.ts so that
// the planners can ask without importing the market model in a circle.
import { BUSINESS_PLAN, GROWTH_GOALS, type PlanGoalKind } from '../data/businessPlan';
import type { Airline, PlanGoal, Proposal } from './state';

/** The plan's goal of this kind while it isn't reached. */
export function pursued(airline: Airline | undefined, kind: PlanGoalKind): PlanGoal | undefined {
  return airline?.strategy?.now?.goals.find((g) => g.kind === kind && g.reachedAt === undefined);
}
/** Does the plan ask for more flying than today? */
export const growing = (airline: Airline | undefined): boolean => GROWTH_GOALS.some((k) => pursued(airline, k));

/** How far the plan makes a head of network lean (0–1): towards growth, or towards routes that pay. */
export function planLean(airline: Airline | undefined, dept: string, to: string): number {
  if (dept !== 'network' || !airline?.strategy?.now) return 0;
  if (to === 'grow') return growing(airline) ? BUSINESS_PLAN.lean : 0;
  if (to === 'profit') return !growing(airline) && pursued(airline, 'margin') ? BUSINESS_PLAN.lean : 0;
  return 0;
}

const HELPS: Readonly<Record<string, readonly PlanGoalKind[]>> = {
  openRoute: ['destinations', 'longHaul', 'hubShare'],
  addFlights: ['hubShare'],
  acquire: ['fleet', 'destinations', 'longHaul', 'hubShare'],
  growthOrder: ['fleet', 'destinations', 'longHaul', 'hubShare'],
  basePlan: ['bases', 'fleet'],
  closeRoute: ['margin'],
  retireAircraft: ['margin'],
};
/** The goal of the running plan this proposal would help (a replacement doesn't make the fleet bigger). */
export function helpsPlan(airline: Airline, p: Proposal): PlanGoalKind | undefined {
  if (!airline.strategy?.now) return undefined;
  const command = p.options?.[0]?.command ?? p.command;
  if ((command?.payload as { plan?: { replaces?: string } } | undefined)?.plan?.replaces) return undefined;
  return HELPS[p.kind]?.find((k) => pursued(airline, k));
}
