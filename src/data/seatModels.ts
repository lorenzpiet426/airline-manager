// Seats by real makers and Wi-Fi by real suppliers (2026-12-26), for the cabin programmes. Makers and model names are
// real (sources in docs/DATA_SOURCES.md "Cabin programmes"); prices, comfort and weights against the usual seat of the
// same kind and each maker's waiting list are modelled: airlines and makers keep the real figures to themselves.
import type { SeatProduct } from '../engine/state';
import type { WifiTech } from './onboard';

export interface SeatModel {
  id: string;
  maker: string;
  model: string;
  product: SeatProduct;
  /** Sold from this year. */
  from: number;
  /** Price against the usual seat of its kind. */
  price: number;
  /** Rating points against the usual seat of its kind, on short and on long flights. */
  comfort: [short: number, long: number];
  /** Weight against the usual seat of its kind (kg a seat). */
  kg: number;
  /** An airline known to fly it (public reports). */
  flownBy?: string;
}

const m = (id: string, maker: string, model: string, product: SeatProduct, from: number, price: number, comfort: [number, number], kg: number, flownBy?: string): SeatModel => ({ id, maker, model, product, from, price, comfort, kg, ...(flownBy ? { flownBy } : {}) });

export const SEAT_MODELS: readonly SeatModel[] = [
  // Economy
  m('cl3710', 'Recaro', 'CL3710', 'economy', 2013, 1.05, [0.5, 2], 0.5, 'Singapore Airlines'),
  m('cl3810', 'Recaro', 'CL3810', 'economy', 2022, 1.2, [1, 2], -1, 'Qatar Airways'),
  m('bl3530', 'Recaro', 'BL3530', 'economy', 2011, 0.9, [0, -1.5], -0.5),
  m('pinnacle', 'Collins Aerospace', 'Pinnacle', 'economy', 2008, 1, [0, 1], 0),
  // Slimline economy
  m('sl3710', 'Recaro', 'SL3710', 'slim', 2020, 1.05, [0.5, 0.5], -0.5, 'Frontier Airlines'),
  m('sl3510', 'Recaro', 'SL3510', 'slim', 2011, 0.95, [0, -0.5], 0.5),
  m('kestrel', 'Mirus', 'Kestrel', 'slim', 2023, 1.1, [1, -0.5], -1.5, 'easyJet (2028)'),
  m('tiseat', 'Expliseat', 'TiSeat E2', 'slim', 2019, 1.3, [0, -1], -1.8, 'Jazeera Airways'),
  m('essenza', 'Geven', 'Essenza', 'slim', 2016, 0.85, [-0.5, -1], 0),
  // Premium economy
  m('pl3530', 'Recaro', 'PL3530', 'premium', 2016, 1, [0, 1], 0, 'Emirates'),
  m('pl3810', 'Recaro', 'PL3810', 'premium', 2024, 1.15, [0.5, 2], -3),
  m('miqW', 'Collins Aerospace', 'MiQ', 'cradle', 2015, 1, [0, 0.5], 0),
  m('zimW', 'ZIM', 'ZIMprivacy', 'cradle', 2020, 1.15, [1, 2], 1),
  // Business: armchairs
  m('miqJ', 'Collins Aerospace', 'MiQ', 'recliner', 2015, 1.05, [1, 0.5], 0),
  m('comoda', 'Geven', 'Comoda', 'recliner', 2018, 0.85, [0, 0], -1),
  // Business: beds
  m('diamond', 'Collins Aerospace', 'Diamond', 'flatClose', 2008, 1, [0, 1], 0),
  m('vantage', 'Thompson Aero', 'Vantage', 'flat', 2010, 0.9, [0, -1], -5),
  m('solstys', 'Stelia', 'Solstys', 'flat', 2009, 0.95, [0, -0.5], 0),
  m('cirrus', 'Safran', 'Cirrus', 'flat', 2010, 1, [0, 1], 0),
  m('superdiamond', 'Collins Aerospace', 'Super Diamond', 'flat', 2014, 1.1, [1, 2.5], 4),
  m('venture', 'Jamco', 'Venture', 'flat', 2016, 1.05, [0, 0.5], -12),
  m('cl6720', 'Recaro', 'CL6720', 'flat', 2022, 1.05, [0.5, 1.5], -6, 'Iberia'),
  m('vantagexl', 'Thompson Aero', 'VantageXL', 'flat', 2015, 1.15, [1, 3], 6, 'Qantas'),
  // Business: suites with a door
  m('ascent', 'Adient', 'Ascent', 'door', 2021, 0.95, [0, 0.5], -4, 'Hawaiian Airlines'),
  m('unity', 'Safran', 'Unity', 'door', 2023, 1.15, [1, 3], 8, 'Japan Airlines'),
  m('superdoor', 'Collins Aerospace', 'Super Diamond suite', 'door', 2019, 1, [0, 1], 0),
];
export const seatModelById: ReadonlyMap<string, SeatModel> = new Map(SEAT_MODELS.map((x) => [x.id, x]));

/** How far a seat is made to the airline's wishes: as in the catalogue, in its own materials and trim, or its own design. */
export type SeatFinish = 'tailored' | 'own';
export const FINISH: Record<'catalogue' | SeatFinish, { price: number; comfort: number; months: number; engineering: number; risk: number }> = {
  catalogue: { price: 1, comfort: 0, months: 0, engineering: 1, risk: 1 },
  tailored: { price: 1.1, comfort: 1, months: 3, engineering: 2, risk: 1.2 },
  own: { price: 1.35, comfort: 3.5, months: 20, engineering: 7, risk: 2 },
};

export interface WifiSupplier {
  id: string;
  name: string;
  tech: WifiTech;
  from: number;
  /** Fitting price against the usual one of its technology; months until the first kits arrive; days in the hangar. */
  price: number;
  months: number;
  days: number;
}
export const WIFI_SUPPLIERS: readonly WifiSupplier[] = [
  { id: 'panasonic', name: 'Panasonic Avionics', tech: 'ku', from: 2010, price: 0.8, months: 3, days: 10 },
  { id: 'viasat', name: 'Viasat', tech: 'ka', from: 2016, price: 1, months: 4, days: 8 },
  { id: 'starlink', name: 'Starlink', tech: 'leo', from: 2023, price: 1, months: 5, days: 4 },
  { id: 'amazonleo', name: 'Amazon Leo', tech: 'leo', from: 2028, price: 0.9, months: 7, days: 4 },
];

/** Cabin programmes: times (months), money and delays (modelled after the sources in DATA_SOURCES). */
export const CABIN_PROGRAMME = {
  /** Months to choose, design and order. */
  design: { economy: 2, premium: 4, wifi: 1, screens: 3 },
  /** Months for certification and the first shipset. */
  approval: { economy: 6, premium: 12, wifi: 4, screens: 6 },
  /** Certification is slower than usual between these years (makers short of staff and parts). */
  slowFrom: 2022,
  slowUntil: 2028,
  slowFactor: 1.25,
  /** The makers' waiting list: 0 … this many months, new every quarter. */
  queueMonths: 7,
  /** One-off engineering and approval per aircraft type (US$ 2025). */
  engineering: { economy: 400_000, premium: 2_000_000, wifi: 500_000, screens: 800_000 },
  /** Share of the seats' price paid on signing. */
  deposit: 0.2,
  /** The first aircraft takes longer, and flies this many days before the others follow. */
  firstFactor: 2,
  secondFactor: 1.4,
  trialDays: 28,
  /** Days between one aircraft leaving a hangar line and the next one going in. */
  gapDays: 3,
  /** Chance of a delay in development and its length (months). */
  delay: { economy: 0.2, premium: 0.4, wifi: 0.25, screens: 0.3 },
  delayMonths: { economy: [1, 3], premium: [2, 7], wifi: [1, 4], screens: [1, 4] },
  /** Chance that an aircraft waits for late parts, and how long (days). */
  lateChance: 0.1,
  lateDays: [7, 25],
  maxLines: 3,
  /** Programmes running at the same time. */
  max: 4,
} as const;
