// An airline's own holiday company (2026-12-31): flight, hotel and transfer sold together, as easyJet holidays, Jet2holidays,
// Austrian Holidays or TUI do. All numbers in one place. Money in 2025 US$ per person.
// Fitted to easyJet holidays, year to September 2025: 3.1 m customers, £698 a package on average, £1.4 bn revenue without
// the flights (≈ £450 a customer), £250 m profit before tax (≈ £80 a customer). It grew for six years to get there.
// The rest (shares by destination, hotel discounts, room shortages) is modelled. See docs/DATA_SOURCES.md.
import { RESORTS } from './resorts';

export type HolidayKind = 'sun' | 'far' | 'city';
export type HotelLevel = 'simple' | 'mid' | 'upscale';
export const HOTEL_LEVELS: readonly HotelLevel[] = ['simple', 'mid', 'upscale'];

/** Cities people book as a short break with a hotel. */
const CITIES: ReadonlySet<string> = new Set([
  'LEBL', 'LEMD', 'LEVC', 'LEZL', 'LPPT', 'LPPR', 'LFPG', 'LFPO', 'LFMN', 'LIRF', 'LIRA', 'LIPZ', 'LIRQ', 'LIMC', 'LIRN', 'EGLL', 'EGKK', 'EGPH', 'EIDW', 'EHAM', 'EBBR',
  'EDDB', 'EDDH', 'EDDM', 'LOWW', 'LOWS', 'LKPR', 'LHBP', 'EPKK', 'EPWA', 'EKCH', 'ESSA', 'ENGM', 'EFHK', 'BIKF', 'EETN', 'EVRA', 'LGAV', 'LTFM', 'LTBA', 'GMMX', 'OMDB', 'LLBG',
  'KJFK', 'KEWR', 'KBOS', 'KSFO', 'KLAX', 'KMIA', 'KMSY', 'KORD', 'KDCA', 'CYUL', 'CYYZ', 'CYVR', 'MMMX', 'SBGL', 'SAEZ', 'RJTT', 'RJAA', 'RJBB', 'RKSI', 'VHHH', 'WSSS', 'VTBS', 'YSSY', 'YMML', 'FACT',
]);

export function holidayKind(destinationId: string, distanceKm: number): HolidayKind | null {
  const resort = RESORTS[destinationId] ?? 0;
  if (resort >= 0.4) return distanceKm > 4500 ? 'far' : 'sun';
  return CITIES.has(destinationId) ? 'city' : null;
}

export const HOLIDAYS = {
  /** Licence, insolvency insurance, booking system, first hotel contracts; then so many weeks until the first sale. */
  setupUsd: 2_500_000,
  setupWeeks: 10,
  /** Nights a customer stays. */
  nights: { sun: 7, far: 10, city: 3 } as Readonly<Record<HolidayKind, number>>,
  /** What a customer pays per night for hotel, transfer and service in a mid-class hotel where wages are Austrian. */
  perNight: 112,
  /** Hotels are cheaper where wages are lower, but less so than the wages. */
  placeBase: 0.55,
  /** Island resorts with few, dear hotels. */
  dear: { MV: 2.2, SC: 2, PF: 2.2, MU: 1.5, AE: 1.3, IS: 1.3 } as Readonly<Record<string, number>>,
  level: { simple: 0.75, mid: 1, upscale: 1.7 } as Readonly<Record<HotelLevel, number>>,
  /** Of the price: the hotel (rooms on request), transfers and staff at the resort, selling and cards. */
  hotel: 0.72,
  transfer: 0.05,
  selling: 0.05,
  /** Head office of the holiday company, and what each customer adds (service, IT). */
  officeUsdYear: 900_000,
  perCustomer: 9,
  /** Share of the leisure travellers who book the hotel with a well-known holiday company too. */
  share: { sun: 0.19, far: 0.16, city: 0.045 } as Readonly<Record<HolidayKind, number>>,
  /** Leisure airlines' passengers expect a package, regional ones' hardly. */
  model: { network: 0.8, regional: 0.4, leisure: 2, lowcost: 1.1, ultralowcost: 0.8 } as Readonly<Record<string, number>>,
  /** Where people book packages: Europe's north and Canada; Americans mostly book by themselves. */
  home: { US: 0.45, AU: 0.6, NZ: 0.6 } as Readonly<Record<string, number>>,
  /** Everybody booked at a travel agency before the internet. */
  oldDays: 1.4,
  /** Never more than this share of a flight's leisure travellers. */
  most: 0.7,
  /** Of ten customers, this many would not have flown with you without the package. */
  extra: 0.4,
  /** Travellers' reaction to the price of the package. */
  elasticity: 4.5,
  price: [0.85, 1.25] as readonly [number, number],
  /** Who likes which hotels: low-cost airlines' passengers rarely want an upscale one. */
  taste: {
    network: { simple: 0.7, mid: 1, upscale: 0.75 },
    regional: { simple: 0.7, mid: 1, upscale: 0.75 },
    leisure: { simple: 0.9, mid: 1, upscale: 0.6 },
    lowcost: { simple: 1.05, mid: 1, upscale: 0.45 },
    ultralowcost: { simple: 1.15, mid: 0.95, upscale: 0.3 },
  } as Readonly<Record<string, Readonly<Record<HotelLevel, number>>>>,
  /** How well known and trusted the company is at the start (0–1), and how fast that changes a week. */
  trustStart: 0.15,
  trustSpeed: 1 / 140,
  trustLevel: { simple: -0.06, mid: 0, upscale: 0.08 } as Readonly<Record<HotelLevel, number>>,
  /** Beds guaranteed for a season: cheaper than rooms on request the earlier they are signed (days before the season). */
  bedDiscount: [
    [120, 0.14],
    [45, 0.1],
    [-60, 0.05],
  ] as readonly (readonly [number, number])[],
  /** Days until a new company's flights are booked as well as later: people book holidays months ahead. */
  firstBookings: 100,
  /** Beds can be signed from this many days before the season. */
  bedsFrom: 300,
  /** Of the rest, what giving beds back costs. */
  bedsExit: 0.75,
  maxBeds: 5000,
} as const;

/** Rooms hotels still have on request, by month: in August only for about six in ten who ask. */
export function roomsOnRequest(kind: HolidayKind, month: number, south = false): number {
  if (kind === 'city') return 1;
  const m = south ? (month + 6) % 12 : month;
  if (kind === 'far') return m === 11 || m <= 2 ? 0.75 : 1;
  return m === 6 || m === 7 ? 0.6 : m === 5 || m === 8 ? 0.8 : 1;
}
