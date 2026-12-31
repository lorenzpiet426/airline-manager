// Credit cards with the airline's name (2026-12-31): a bank issues them, pays the airline for every point its customers
// collect by shopping, and pays part of it in advance. All numbers in one place; money in 2025 US$.
// Fitted to: Delta 2025 US$ 8.2 bn from American Express (13 % of revenue, ≈ US$ 40 a passenger); American US$ 6.2 bn from
// its card and other partners (11 %); Alaska's loyalty programme 16 % of revenue; IAG's Avios partners £1 bn (≈ 3 %). In the
// EU shops pay at most 0.3 % of a purchase to the bank since December 2015, so little is left for points there.
// Shares, spending and prices per country are modelled. See docs/DATA_SOURCES.md.

export interface CardMarket {
  /** Share of an attractive programme's members who end up with the card. */
  share: number;
  /** What a holder spends with it a year (US$), and points per dollar. */
  spend: number;
  points: number;
  /** What the bank pays per point (US cents), with marketing and the use of the name. */
  cents: number;
}

const EU: CardMarket = { share: 0.08, spend: 9_000, points: 0.8, cents: 1 };
const EU_BEFORE: CardMarket = { share: 0.12, spend: 9_000, points: 1, cents: 1.4 };
const MARKETS: Readonly<Record<string, CardMarket>> = {
  US: { share: 0.27, spend: 30_000, points: 1.4, cents: 2.1 },
  CA: { share: 0.24, spend: 20_000, points: 1.2, cents: 1.7 },
  AU: { share: 0.3, spend: 24_000, points: 1, cents: 1.7 },
  NZ: { share: 0.25, spend: 18_000, points: 0.9, cents: 1.5 },
  GB: { share: 0.16, spend: 15_000, points: 1.1, cents: 1.4 },
  CH: { share: 0.15, spend: 13_000, points: 1, cents: 1.2 },
  JP: { share: 0.24, spend: 13_000, points: 1, cents: 1.3 },
  KR: { share: 0.22, spend: 13_000, points: 1, cents: 1.2 },
  SG: { share: 0.22, spend: 16_000, points: 1.1, cents: 1.4 },
  HK: { share: 0.22, spend: 16_000, points: 1.1, cents: 1.4 },
  TW: { share: 0.18, spend: 11_000, points: 1, cents: 1.2 },
  AE: { share: 0.18, spend: 20_000, points: 1.1, cents: 1.5 },
  QA: { share: 0.18, spend: 20_000, points: 1.1, cents: 1.5 },
  SA: { share: 0.12, spend: 12_000, points: 1, cents: 1.3 },
  TR: { share: 0.2, spend: 7_000, points: 1, cents: 1.2 },
  BR: { share: 0.18, spend: 7_000, points: 1.2, cents: 1.3 },
  MX: { share: 0.14, spend: 7_000, points: 1.1, cents: 1.3 },
  IN: { share: 0.1, spend: 6_000, points: 1, cents: 1.1 },
};
const OTHER: CardMarket = { share: 0.08, spend: 5_000, points: 1, cents: 1.1 };
/** Countries under the EU's cap on card fees (EU and EEA). */
const CAPPED = new Set(['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'IS', 'NO', 'LI']);
export const cappedFees = (country: string, year: number): boolean => CAPPED.has(country) && year >= 2016;

/** First year such cards were sold: the USA 1987 (American Airlines and Citibank), elsewhere from the early 1990s. */
export const cardsSince = (country: string): number => (country === 'US' ? 1987 : 1992);

export function cardMarket(country: string, year: number): CardMarket {
  const m = MARKETS[country] ?? (CAPPED.has(country) ? (year >= 2016 ? EU : EU_BEFORE) : OTHER);
  // It took about 25 years until everybody paid with plastic.
  const spread = Math.min(1, 0.3 + (0.7 * Math.max(0, year - cardsSince(country))) / 25);
  return { ...m, share: m.share * spread };
}

/** Banks that issue such cards (real names; what they offer is modelled). */
const BANKS: Readonly<Record<string, readonly string[]>> = {
  US: ['American Express', 'Chase', 'Citi', 'Bank of America', 'Barclays US', 'Synchrony'],
  CA: ['TD', 'CIBC', 'RBC', 'American Express Canada'],
  AU: ['NAB', 'ANZ', 'Westpac', 'American Express Australia'],
  NZ: ['Westpac NZ', 'ANZ NZ', 'Kiwibank'],
  GB: ['American Express UK', 'Barclaycard', 'NatWest', 'HSBC UK'],
  IE: ['Bank of Ireland', 'AIB', 'American Express'],
  AT: ['card complete', 'Erste Bank', 'Raiffeisen', 'American Express Austria'],
  DE: ['Deutsche Bank', 'DKB', 'Commerzbank', 'American Express Germany'],
  CH: ['Swisscard', 'UBS', 'Cornèrcard'],
  FR: ['BNP Paribas', 'Société Générale', 'American Express France'],
  ES: ['Santander', 'BBVA', 'CaixaBank'],
  PT: ['Millennium bcp', 'Caixa Geral', 'Santander Portugal'],
  IT: ['UniCredit', 'Intesa Sanpaolo', 'American Express Italia'],
  NL: ['ING', 'ABN AMRO', 'American Express Netherlands'],
  BE: ['Beobank', 'KBC', 'BNP Paribas Fortis'],
  SE: ['SEB', 'Swedbank', 'American Express Sweden'],
  NO: ['DNB', 'Sparebank 1', 'Bank Norwegian'],
  DK: ['Danske Bank', 'Nordea', 'Jyske Bank'],
  FI: ['Nordea', 'OP', 'Danske Bank'],
  PL: ['mBank', 'PKO', 'Santander Poland'],
  JP: ['JCB', 'SMBC Card', 'Mizuho'],
  KR: ['Shinhan Card', 'Samsung Card', 'KB Kookmin'],
  SG: ['DBS', 'UOB', 'OCBC'],
  HK: ['HSBC', 'Standard Chartered', 'Hang Seng Bank'],
  IN: ['HDFC Bank', 'SBI Card', 'Axis Bank', 'ICICI Bank'],
  AE: ['Emirates NBD', 'First Abu Dhabi Bank', 'ADCB'],
  BR: ['Itaú', 'Bradesco', 'Santander Brasil'],
  MX: ['Santander México', 'Banamex', 'BBVA México'],
  TR: ['Garanti BBVA', 'Akbank', 'Yapı Kredi'],
  ZA: ['FNB', 'Nedbank', 'Standard Bank'],
};
export const banksIn = (country: string): readonly string[] => BANKS[country] ?? ['Citi', 'HSBC', 'Standard Chartered'];

export type CardPerks = 'none' | 'bag' | 'lounge';
export const CARD_PERKS: readonly CardPerks[] = ['none', 'bag', 'lounge'];
export type OfferStyle = 'price' | 'signing' | 'growth';

export const CARDS = {
  /** Banks answer after four weeks; their offers hold for eight. */
  answerDays: 28,
  openDays: 56,
  /** Below this expected payment in the third year no bank is interested (US$). */
  minYearUsd: 300_000,
  /** What an airline's customers are worth to a bank, by business model. */
  model: { network: 1, regional: 0.7, leisure: 0.6, lowcost: 0.55, ultralowcost: 0.3 } as Readonly<Record<string, number>>,
  /** Cards reach two thirds of their number in this many weeks. */
  growWeeks: 110,
  /** Each kind of offer: price per point, signing payment and guarantee (share of the third year's payments), growth, years. */
  style: {
    price: { cents: 1.07, signing: 0.15, guarantee: 0.5, push: 1, years: 7 },
    signing: { cents: 0.94, signing: 0.6, guarantee: 0.65, push: 1, years: 7 },
    growth: { cents: 1, signing: 0.2, guarantee: 0.4, push: 1.5, years: 10 },
  } as Readonly<Record<OfferStyle, { cents: number; signing: number; guarantee: number; push: number; years: number }>>,
  /** What one question for more is about, and how far a bank can go at most. */
  ask: { cents: 0.05, signing: 0.3, guarantee: 0.2 },
  maxRoom: 0.16,
  /** Chance that a bank walks away when asked for more than it can give. */
  walk: 0.2,
  /** What the airline gives card holders: how many more want the card, cost per holder and year. */
  perks: { none: { share: 0.8, usd: 0 }, bag: { share: 1, usd: 9 }, lounge: { share: 1.18, usd: 42 } } as Readonly<Record<CardPerks, { share: number; usd: number }>>,
  /** Card holders prefer the airline: its programme pulls this much more when the card is as common as it gets. */
  pull: 0.35,
  /** Points sold in advance: at most this many years of payments, at this discount. */
  advanceYears: 1,
  advanceFee: 0.08,
  /** Months of guaranteed payments due when the airline ends a deal early. */
  exitMonths: 9,
  /** A new deal can be looked for this long before the old one ends; holders who follow to another bank. */
  renewDays: 365,
  follow: 0.8,
} as const;
