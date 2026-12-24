// Teams under the heads of department (2026-12-24): analysts, planners, engineers, controllers. How many a department
// needs follows from the airline's aircraft and routes; the overheads (economics.ts) already contain a normally staffed
// office, so only more or fewer people than needed cost or save money. Headcounts are modelled on the size of such
// offices at mid-size European airlines (network planning 20–40 people, an operations control centre 40–80).
import type { Levers } from './businessModels';
import type { Department } from './managers';

export type TeamSize = 'lean' | 'normal' | 'strong';
export type TeamTraining = 'none' | 'usual' | 'more';
export const TEAM_SIZES: readonly TeamSize[] = ['lean', 'normal', 'strong'];
export const TEAM_TRAININGS: readonly TeamTraining[] = ['none', 'usual', 'more'];

/** People needed: a base, per aircraft and per route. */
export const TEAM_NEED: Readonly<Record<Department, readonly [number, number, number]>> = {
  network: [1, 0.15, 0.06],
  revenue: [1, 0.1, 0.15],
  charter: [0.5, 0.04, 0],
  cargo: [0.5, 0.08, 0],
  fleet: [1, 0.08, 0],
  product: [1, 0.12, 0],
  maintenance: [2, 0.5, 0],
  operations: [3, 0.6, 0],
  hr: [1, 0.25, 0],
  finance: [2, 0.3, 0],
  flightops: [1, 0.25, 0],
  safety: [1, 0.1, 0],
};
/** A lean head office (business model) works with simpler processes and fewer people. */
export const TEAM_OFFICE: Readonly<Record<Levers['overhead'], number>> = { full: 1, lean: 0.8, minimal: 0.65 };

export const TEAM = {
  size: { lean: 0.75, normal: 1, strong: 1.25 } as Readonly<Record<TeamSize, number>>,
  /** Yearly cost of one person (2025 USD at Austrian wage level, with social costs and desk), severance months. */
  costUsd: 90_000, severanceMonths: 3,
  /** Training a year per person beyond the usual, with the working days it takes (or saved without any). */
  trainingUsd: { none: -1500, usual: 0, more: 7000 } as Readonly<Record<TeamTraining, number>>,
  /** Share of the team hired or let go in a week at most (at least one person every other week). */
  hireWeek: 0.07, cutWeek: 0.06,
  /** People leaving a year, by mood. */
  turnover: 0.08, turnoverLow: 2.5, turnoverHigh: 0.6,
  /** Experience (0…1, 0.5 usual): new people bring this much; weekly learning and forgetting. */
  newcomer: 0.3, learn: 0.008, forget: 0.007, learnBy: { none: 0.5, usual: 1, more: 2.4 } as Readonly<Record<TeamTraining, number>>,
  /** Mood (0…1, 0.6 usual): what moves it, and how fast. */
  mood: 0.6, moodWork: 0.7, moodTraining: { none: -0.08, usual: 0, more: 0.06 } as Readonly<Record<TeamTraining, number>>, moodSkill: 0.03, moodUnhappy: -0.06, moodNoHead: -0.12, moodCut: 0.12, moodSpeed: 0.1,
  low: 0.4, high: 0.7,
  /** Errors in the head's judgement: too few people, more than needed, experience, bad mood. */
  noiseShort: 0.8, noiseSpare: 0.3, noiseExperience: 0.5, noiseMood: 1.06,
  /** Overworked from this share of the people needed. */
  strained: 0.82,
  /** A deputy from this many people on; a new one after this many weeks. */
  deputyFrom: 5, deputyWeeks: 8,
  /** An acting head's pay (share of the market) and errors; days until an ambitious one wants a decision. */
  actingPay: 0.85, actingNoise: 1.05, actingDays: 182, confirmPay: 0.95,
  /** Deputies as good as their boss look around: monthly chance, ambitious ones more. */
  deputyQuit: 0.01, deputyQuitAmbitious: 0.04, passedOverLeaves: 0.5,
} as const;
