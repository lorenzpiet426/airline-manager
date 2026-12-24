// Personality and careers of the heads of department (2026-12-24): how someone decides (bold, careful, thorough) and what
// they are like to work with (loyal, ambitious, outspoken), how they grow, what makes them ask for a raise, listen to
// another airline, or stay. Numbers are modelled on common practice: yearly salary reviews, three months' notice for
// senior staff, six months' trial before a boss really knows someone, internal promotion to the executive board.
import type { Direction } from './directions';
import type { Department } from './managers';

export type Style = 'bold' | 'careful' | 'thorough';
export type Attitude = 'loyal' | 'ambitious' | 'outspoken';
export interface Traits {
  style: Style | null;
  attitude: Attitude | null;
}
/** Shares among all people (the rest is balanced / easygoing). */
export const STYLE_ODDS: readonly (readonly [Style, number])[] = [['bold', 0.25], ['careful', 0.25], ['thorough', 0.2]];
export const ATTITUDE_ODDS: readonly (readonly [Attitude, number])[] = [['loyal', 0.22], ['ambitious', 0.25], ['outspoken', 0.2]];

/** Which way someone leans without being told to (see data/directions.ts), and how far (1 = as if directed). */
export const TEMPER_STRENGTH = 0.3;
export const TEMPER: Readonly<Record<'bold' | 'careful', Partial<Record<Department, Direction>>>> = {
  bold: { network: 'grow', revenue: 'yield', charter: 'volume', cargo: 'volume', fleet: 'young', product: 'premium', maintenance: 'lean', flightops: 'slim', hr: 'firm', finance: 'invest' },
  careful: { network: 'profit', revenue: 'fill', charter: 'margin', cargo: 'margin', fleet: 'cheap', product: 'save', maintenance: 'reliable', operations: 'punctual', flightops: 'reserve', hr: 'generous', safety: 'vigilant', finance: 'safety' },
};
/** Forecasts coloured by temperament (share of the effect); the track record shows it. */
export const FORECAST_BIAS: Readonly<Record<Style, number>> = { bold: 0.15, careful: -0.12, thorough: 0 };
/** A thorough head judges better but brings one option fewer. */
export const THOROUGH_NOISE = 0.8;

/** Members of the executive board: one of the heads in the area leads the others as well as their own department. */
export type Chief = 'commercial' | 'operations' | 'finance';
/** Safety answers to the CEO alone and belongs to no area. */
export const CHIEF_AREA: Readonly<Record<Department, Chief | null>> = {
  network: 'commercial', revenue: 'commercial', charter: 'commercial', cargo: 'commercial', product: 'commercial',
  maintenance: 'operations', operations: 'operations', flightops: 'operations', hr: 'operations', safety: null,
  finance: 'finance', fleet: 'finance',
};

export const CAREER = {
  /** Days in office until the CEO knows the second half of someone's personality. */
  knownDays: 182,
  /** Yearly chance to gain a star, by stars 1–4, and what changes it. */
  grow: [0.35, 0.22, 0.12, 0.05] as readonly number[],
  growAmbitious: 1.4, growGoodYear: 1.4, growBadYear: 0.4, growTrained: 2, growOld: 0.6, oldExperience: 25,
  /** Salary review once a year: what they think they are worth (share of the market's pay), and how far below it they ask. */
  worth: { ambitious: 1.1, loyal: 0.92, usual: 1 }, askBelow: 0.95, maxRaise: 0.35,
  /** After a refused raise (or being passed over): a year of a bit less care and more interest in other airlines. */
  slightDays: 365, slightNoise: 1.05, slightQuit: 2.2, slightQuitLoyal: 1.4,
  /** Chance of leaving by attitude (factor). */
  quit: { ambitious: 1.5, loyal: 0.5 }, quitChief: 0.5,
  /** Another airline's offer: how much more it pays; chances to stay when it is matched, met halfway or not. */
  offer: [1.15, 1.4] as const, resignOutright: 0.35,
  stay: { agree: 0.9, half: 0.55, refuse: 0.15 }, stayLoyal: 0.25, stayAmbitious: -0.1, stayGrudge: -0.25,
  /** After staying, no other offer for this long. */
  settledDays: 365,
  answerDays: 21,
  noticeDays: 91, noticeNoise: 1.1,
  /** Years of experience at which people retire (announced half a year ahead). */
  retireExperience: 36, retireNoticeDays: 182,
  /** A management course (USD of 2025), once a year. */
  trainingUsd: 60_000, trainingDays: 365,
  /** The executive board: conditions, pay rise, and what the others gain from being led (error factor by the chief's stars). */
  chiefTenureDays: 365, chiefSkill: 3, chiefPay: 1.3, led: [1, 1, 0.96, 0.93, 0.9] as readonly number[],
  /** Former heads come back onto the job market: earliest after, and the chance each week. */
  alumniDays: 540, alumniChance: 0.006, alumniMax: 12,
} as const;
