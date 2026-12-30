// Marketing campaigns (2026-12-30): what they cost and do. Everyday advertising is part of the overheads (Southwest spent
// about US$ 266 m in 2023, 1 % of its revenue); campaigns come on top. Advertising works, but modestly: research puts the
// extra sales from twice the advertising at about 12 % at first (Sethuraman, Tellis and Briesch 2011), newer work at less.
// All numbers here are modelled from that (docs/DATA_SOURCES.md).
import type { SimTime } from '../engine/time';

/** brand = be known around a station; launch = tell people about a new route; sale = fares off for a few weeks;
 * place = a destination together with its tourist board; sponsor = a team or event for years. */
export type CampaignKind = 'brand' | 'launch' | 'sale' | 'place' | 'sponsor';
export type Audience = 'all' | 'business' | 'leisure';
export type CampaignSize = 'small' | 'normal' | 'big';
export type SponsorTheme = 'football' | 'ski' | 'music' | 'run';

export const CAMPAIGN_KINDS: readonly CampaignKind[] = ['brand', 'launch', 'sale', 'place', 'sponsor'];
export const SIZES: readonly CampaignSize[] = ['small', 'normal', 'big'];
export const AUDIENCES: readonly Audience[] = ['all', 'business', 'leisure'];
export const THEMES: readonly SponsorTheme[] = ['football', 'ski', 'music', 'run'];

/** Share of the people who might fly that hear about it often enough to remember. */
export const REACH: Record<CampaignSize, number> = { small: 0.25, normal: 0.45, big: 0.65 };

/** More flights' worth of preference at full attention (1 = everybody heard it): business travellers, holidaymakers. */
export const GAIN: Record<CampaignKind, { business: number; leisure: number }> = {
  brand: { business: 0.06, leisure: 0.08 },
  launch: { business: 0.14, leisure: 0.18 },
  sale: { business: 0.02, leisure: 0.12 },
  place: { business: 0, leisure: 0.18 },
  sponsor: { business: 0.05, leisure: 0.06 },
};
/** Aimed at one group, a campaign moves it more and the other hardly. */
export const FOCUS = { on: 1.35, off: 0.35 };

export const CAMPAIGN = {
  /** US$ (2025) per person reached in a normal four-week campaign: about 25 contacts at US$ 14 per thousand, plus making it. */
  perPerson: 0.42,
  /** Advertising for single routes goes to people searching for such trips: far fewer have to see it. */
  targeted: 0.07,
  /** Making the adverts, at least (US$). */
  production: 12_000,
  /** Weeks from the order to the first advert. */
  leadWeeks: 2,
  weeks: [2, 12] as const,
  /** Sales are short: fares that are always reduced are just lower fares. */
  saleWeeks: [1, 3] as const,
  /** Days until about two thirds of the reach is there; days until half of it is forgotten afterwards. */
  buildDays: 9,
  forgetDays: 21,
  /** A route launch also makes a new route fill faster: share of what is missing at full attention. */
  launchRamp: 0.7,
  /** Awareness gained a week at full attention, of what is missing. */
  awareness: 0.1,
  /** Weeks such people keep choosing the airline a little more often. */
  knownWeeks: 20,
  /** Sales: fares off; about this share of the seats sold carries the reduced fare. */
  off: [0.1, 0.2, 0.3] as const,
  saleShare: 0.55,
  /** After a sale fewer people book for some weeks: they have their ticket. */
  dip: 0.06,
  dipDays: 21,
  /** The next sale on the same routes within half a year works only half as well: people wait for it. */
  tiredDays: 182,
  tired: 0.5,
  /** Share of the cost a tourist board pays, for a resort (rating 1) and elsewhere. */
  boardShare: [0.2, 0.5] as const,
  /** Stopping: media already booked for the next days is paid. */
  stopDays: 14,
  /** At most this many running or planned at once. */
  max: 6,
};

/** Sponsoring: US$ (2025) a year per person around the station, and how many know it at the end of the first months. */
export const SPONSOR: Record<CampaignSize, { perPersonYear: number; attention: number }> = {
  small: { perPersonYear: 0.12, attention: 0.06 },
  normal: { perPersonYear: 0.35, attention: 0.15 },
  big: { perPersonYear: 1.2, attention: 0.32 },
};
export const SPONSOR_YEARS = [1, 2, 3] as const;
/** Leaving a sponsoring contract early costs this share of what is left. */
export const SPONSOR_EXIT = 0.5;
export const THEME_FIT: Record<SponsorTheme, { business: number; leisure: number }> = {
  football: { business: 0.9, leisure: 1.15 },
  ski: { business: 0.9, leisure: 1.15 },
  music: { business: 1.3, leisure: 0.8 },
  run: { business: 1.05, leisure: 1 },
};

/** Where adverts ran in those years. */
export type Medium = 'print' | 'radio' | 'tv' | 'posters' | 'online' | 'social' | 'video';
export function mediaOf(year: number, size: CampaignSize): Medium[] {
  const old: Medium[] = size === 'small' ? ['print', 'radio'] : size === 'normal' ? ['print', 'radio', 'posters'] : ['tv', 'print', 'radio', 'posters'];
  if (year < 1998) return old;
  if (year < 2009) return size === 'small' ? ['online', 'print'] : size === 'normal' ? ['online', 'print', 'posters'] : ['tv', 'online', 'print', 'posters'];
  return size === 'small' ? ['online', 'social'] : size === 'normal' ? ['online', 'social', 'posters'] : ['video', 'online', 'social', 'posters'];
}

export interface CampaignSpec {
  kind: CampaignKind;
  size: CampaignSize;
  audience: Audience;
  /** The station whose people are addressed. */
  stationId: string;
  /** Single routes (launch, sale, place). */
  routeIds?: string[];
  /** Fares off (sale). */
  off?: number;
  weeks: number;
  startAt: SimTime;
  theme?: SponsorTheme;
  /** What the poster says; the game writes one when empty. */
  slogan?: string;
}

export interface Campaign extends CampaignSpec {
  id: string;
  endAt: SimTime;
  /** The airline's share of the cost (US$), and what has been paid so far. */
  costUsd: number;
  paidUsd: number;
  /** Paid by the tourist board (US$). */
  boardUsd?: number;
  /** How many remember it now (0–1). */
  heard: number;
  /** Half as strong: the last sale on these routes was not long ago. */
  tired?: boolean;
  stopped?: boolean;
  /** What it has brought so far: passengers and result (US$), estimated each Monday. */
  pax: number;
  usd: number;
  done?: boolean;
  /** Rivals' answers, drawn on the first day. Those with `from` in the future are secret. */
  answers?: RivalAnswer[];
}

// ─── Rivals' answers (2026-12-30) ───────────────────────────────────────────────

/** match = the rival takes its own fares down too; ads = it advertises against you. */
export type AnswerKind = 'match' | 'ads';
export interface RivalAnswer {
  airlineId: string;
  how: AnswerKind;
  /** Fares off (match), as advertised. */
  off?: number;
  /** Its share of the flights on each of the campaign's routes it flies (route id → 0–1). */
  shares: Record<string, number>;
  from: SimTime;
  until: SimTime;
  /** The player has been told. */
  told?: boolean;
}

/**
 * How likely a rival on the same routes answers. A sale by Southwest was matched by American, Delta and United on many
 * routes by the next morning (press reports, June 2017); adverts mostly get no answer at all, and those who react
 * answer a price with a price and an advert with an advert (Steenkamp, Nijs, Hanssens and Dekimpe 2005). The numbers are
 * modelled after that. `home` = the network airline at your airport.
 */
export const ANSWER: Record<CampaignKind, Record<'home' | 'legacy' | 'lowcost' | 'regional' | 'charter', number>> = {
  sale: { home: 0.85, legacy: 0.6, lowcost: 0.8, regional: 0.3, charter: 0.15 },
  launch: { home: 0.55, legacy: 0.25, lowcost: 0.35, regional: 0.1, charter: 0.05 },
  place: { home: 0.2, legacy: 0.1, lowcost: 0.1, regional: 0, charter: 0.1 },
  brand: { home: 0.2, legacy: 0.05, lowcost: 0.05, regional: 0, charter: 0 },
  sponsor: { home: 0, legacy: 0, lowcost: 0, regional: 0, charter: 0 },
};
export const ANSWERS = {
  /** Small campaigns are overlooked more often. */
  size: { small: 0.8, normal: 1, big: 1.15 } as Record<CampaignSize, number>,
  /** A newcomer with few flights is not worth an answer: chance × (base + slope × your share of the flights), at most 1. */
  notice: [0.4, 1.8] as const,
  max: 0.95,
  /** Below this chance the forecast doesn't mention a rival. */
  mention: 0.1,
  /** Days until the answer comes. */
  days: { sale: [1, 3], launch: [5, 12], place: [10, 20], brand: [10, 20], sponsor: [10, 20] } as Record<CampaignKind, readonly [number, number]>,
  /** Network airlines match a sale only on part of their seats; low-cost airlines go all the way. */
  part: { legacy: 0.75, lowcost: 1 },
  /** A low-cost airline greets a new route with a sale of its own. */
  launchOff: 0.1,
  launchWeeks: 3,
  adWeeks: 4,
  /** Days a rival's cheaper fares stay after you stop your sale. */
  afterStop: 3,
  /** How strongly travellers choose between airlines by price: the exponents of the route model (economics.ts, `pull`). */
  price: { business: 1.2, leisure: 2.6 },
  /** Its adverts draw this much preference to it where everybody else's flights are its own. */
  pull: { business: 0.03, leisure: 0.05 },
};

// ─── Rivals' own campaigns (2026-12-30) ─────────────────────────────────────────

/** sale = fares off on part of its routes; launch = it tells people about a new route of its own; brand = image adverts. */
export type RivalAdKind = 'sale' | 'launch' | 'brand';
export interface RivalAd {
  id: string;
  airlineId: string;
  kind: RivalAdKind;
  /** Fares off, as advertised (sale, launch). */
  off?: number;
  /** Its share of the flights on each of the player's routes it speaks about (route id → 0–1). */
  shares: Record<string, number>;
  from: SimTime;
  until: SimTime;
  /** Where the player's airlines match its fares: airline id → routes. */
  matched?: Record<string, string[]>;
}

/**
 * How often airlines run campaigns, a year. Sales cluster in January, after the summer and around Black Friday and cover
 * selected routes only (easyJet's sales: up to 20 % off on part of the flights); in the autumn of 2008 at least eight US
 * airlines began one. The numbers are modelled after that.
 */
export const RIVAL_ADS = {
  sales: { legacy: 3, lowcost: 6, regional: 1, charter: 2 },
  brand: { legacy: 1, lowcost: 0.5, regional: 0, charter: 0.5 },
  /** Sales by month (average 1). */
  months: [2, 1, 0.8, 0.7, 0.7, 0.6, 0.5, 0.7, 1.5, 1, 1.9, 0.6],
  /** When travellers stay away everybody sells: chance × up to this. */
  slump: 2,
  /** Share of a rival's routes a sale covers. */
  scope: 0.4,
  weeks: [2, 3] as const,
  off: { legacy: [0.1, 0.15, 0.2], lowcost: [0.15, 0.2, 0.3] },
  /** Weeks between two campaigns of one rival. */
  pause: 5,
  /** A rival's new route on one of yours is advertised this often, for some weeks, with first fares off. */
  launch: 0.8,
  launchWeeks: 4,
  launchOff: { legacy: 0.1, lowcost: 0.2 },
  brandWeeks: [4, 8] as const,
  /** Rivals with fewer of the flights than this don't matter on a route. */
  minShare: 0.03,
  /** You are told about a sale from this share of your passengers (weighted by the rival's share of the flights). */
  tell: 0.01,
  /** Finished ones stay in the list this long (days). */
  keepDays: 60,
};
