// Cabin crew as part of the product (2026-12-26, product redesign step 4): how many look after a class, how well they are
// trained, and what they wear. Real orders of magnitude: Singapore flies its A350 with one crew member per 21 guests, Cathay
// with one per 28; the law asks for one per 50 seats; Delta's 2018 uniforms cost about $20 m for 64,000 people, took three
// years with 1,000 people testing them, the ones before had lasted twelve years; American had to replace a uniform that made
// people ill. Prices, points and speeds here are modelled (docs/DATA_SOURCES.md "Crew service, uniforms and lounges").
import type { CabinClass } from '../engine/state';

export type CareLevel = 'lean' | 'usual' | 'more';
export const CARE_LEVELS: readonly CareLevel[] = ['lean', 'usual', 'more'];
/** One crew member more (or fewer) per so many seats of the class. */
export const CARE_SEATS: Record<'lean' | 'more', Record<CabinClass, number>> = {
  more: { F: 10, J: 36, W: 80, Y: 220 },
  lean: { F: 14, J: 36, W: 80, Y: 180 },
};
/** Guests notice it most in the premium cabins and on long flights. */
export const carePoints = (level: CareLevel, cls: CabinClass, t: number): number => {
  if (level === 'usual') return 0;
  const p = (cls === 'F' || cls === 'J' ? 3 : cls === 'W' ? 2.2 : 1.8) * (0.5 + 0.5 * t);
  return level === 'more' ? p : -p * 1.35;
};

export type TrainingLevel = 'basic' | 'usual' | 'hospitality';
export const TRAININGS: readonly TrainingLevel[] = ['basic', 'usual', 'hospitality'];
export const TRAINING = {
  /** Days a year away from flying, and course costs per crew member (US$ 2025), against the usual. */
  days: { basic: -1, usual: 0, hospitality: 2.5 } as Record<TrainingLevel, number>,
  usd: { basic: -80, usual: 0, hospitality: 220 } as Record<TrainingLevel, number>,
  target: { basic: -1, usual: 0, hospitality: 1 } as Record<TrainingLevel, number>,
  /** Weeks until everybody has been through it. */
  weeks: 52,
  workDays: 215,
  points: (cls: CabinClass, t: number) => (cls === 'F' || cls === 'J' ? 1.4 : 0.75) * (0.5 + 0.5 * t),
};
/** Happy crews are friendlier: points at the best (or worst) mood. */
export const MOOD_POINTS = (cls: CabinClass, t: number): number => (cls === 'F' || cls === 'J' ? 1.4 : 1) * (0.5 + 0.5 * t);

export type UniformStyle = 'classic' | 'modern' | 'heritage' | 'casual';
export type UniformColour = 'livery' | 'accent' | 'navy';
export type UniformTier = 'ready' | 'tailored' | 'designer';
export const UNIFORM_STYLES: readonly UniformStyle[] = ['classic', 'modern', 'heritage', 'casual'];
export const UNIFORM_COLOURS: readonly UniformColour[] = ['livery', 'accent', 'navy'];
export const UNIFORM_TIERS: readonly UniformTier[] = ['ready', 'tailored', 'designer'];
export interface UniformDesign {
  style: UniformStyle;
  colour: UniformColour;
  tier: UniformTier;
}
export const UNIFORM = {
  usdEach: { ready: 260, tailored: 380, designer: 470 } as Record<UniformTier, number>,
  designUsd: { ready: 30_000, tailored: 250_000, designer: 1_500_000 } as Record<UniformTier, number>,
  /** Months from the decision to the first day in it; trying them out in daily work takes this much longer. */
  months: { ready: 7, tailored: 12, designer: 20 } as Record<UniformTier, number>,
  testMonths: 7,
  testUsdEach: 25,
  casualCost: 0.7,
  points: { ready: 0.06, tailored: 0.14, designer: 0.24 } as Record<UniformTier, number>,
  casualPoints: 0.7,
  /** Fresh for some years, then ordinary, tired in the end. */
  fadeYears: 9,
  tiredFrom: 12,
  tiredPerYear: 0.04,
  tiredMax: 0.3,
  /** Chance that many can't wear them (rashes, bad fit): part of them is replaced and the crews are angry. */
  trouble: { tested: 0.03, quick: 0.3 },
  troubleCost: 0.35,
  troubleMood: -0.2,
  launchMood: { ready: 0, tailored: 0.06, designer: 0.1 } as Record<UniformTier, number>,
  /** Counter and gate staff wear them too. */
  groundShare: 0.3,
};
