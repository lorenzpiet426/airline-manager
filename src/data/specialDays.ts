// Holidays and big events that move air travel day by day (2026-12-23). Dates are real (Easter by computation, moving
// holidays from generated/moving-holidays.json, events by their usual rule or real dates); how much busier or quieter
// each day is, is modelled after the usual pattern: full aircraft before and after a holiday, empty ones on the day
// itself, few business travellers in between. Factors are against an ordinary day of the same month and weekday.
import moving from './generated/moving-holidays.json';

/** Days from the holiday → demand factor. Days left out are ordinary (1). */
export type Curve = Readonly<Record<number, number>>;

export interface Holiday {
  id: string;
  /** 'YYYY-MM-DD' of the main day(s) in a year. */
  dates: (year: number) => string[];
  countries: ReadonlySet<string> | ((country: string, continent: string) => boolean);
  leisure: Curve;
  business: Curve;
}

const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
const plus = (day: string, n: number) => new Date(Date.parse(day) + n * 86_400_000).toISOString().slice(0, 10);
/** Easter Sunday (Gregorian, anonymous algorithm). */
export function easter(y: number): string {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return iso(y, Math.floor(n / 31), (n % 31) + 1);
}
/** The n-th weekday (0 = Sunday) of a month. */
const nth = (y: number, m: number, weekday: number, n: number) => {
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  return iso(y, m, 1 + ((weekday - first + 7) % 7) + (n - 1) * 7);
};
const movingDates = (kind: keyof typeof moving) => (y: number) => moving[kind].filter((d) => d.startsWith(`${y}-`));
const range = (from: number, to: number, f: number): Record<number, number> => Object.fromEntries(Array.from({ length: to - from + 1 }, (_, i) => [from + i, f]));

const MUSLIM = new Set('AE AF AZ BD BH BN DJ DZ EG EH ER GM GN ID IQ IR JO KM KW KZ KG LB LY MA ML MR MV MY NE OM PK PS QA SA SD SN SO SY TD TJ TM TN TR UZ XK YE'.split(' '));
const LUNAR = new Set('CN HK MO TW SG MY VN KR ID'.split(' '));
/** Countries in Asia and Africa where Christmas and Easter are holidays too. */
const CHRISTIAN_AS_AF = new Set('PH CY GE AM LB AO BW CD CG CM CV GA GH GQ KE LS MG MU MW MZ NA NG RW SC SZ TZ UG ZA ZM ZW ET'.split(' '));
const christian = (country: string, continent: string) => (continent === 'AS' || continent === 'AF' ? CHRISTIAN_AS_AF.has(country) : !MUSLIM.has(country));
const EUROPE_HOLIDAYS = new Set('AT BE CH DE DK FI FR IS LI LU NL NO SE'.split(' '));

export const HOLIDAYS: readonly Holiday[] = [
  {
    // Christmas Day as day 0; New Year's Day is day 7.
    id: 'christmas',
    dates: (y) => [iso(y, 12, 25)],
    countries: christian,
    leisure: { '-8': 1.15, '-7': 1.2, '-6': 1.35, '-5': 1.4, '-4': 1.4, '-3': 1.45, '-2': 1.35, '-1': 0.75, 0: 0.5, 1: 1.1, 2: 1.25, 3: 1.25, 4: 1.2, 5: 1.1, 6: 0.65, 7: 0.8, 8: 1.4, 9: 1.45, 10: 1.4, 11: 1.3, 12: 1.2, 13: 1.1 },
    business: { '-5': 0.8, '-4': 0.7, '-3': 0.5, '-2': 0.4, '-1': 0.2, ...range(0, 10, 0.3), 11: 0.6, 12: 0.7, 13: 0.8 },
  },
  {
    id: 'easter',
    dates: (y) => [easter(y)],
    countries: christian,
    leisure: { '-9': 1.2, '-8': 1.2, '-4': 1.2, '-3': 1.4, '-2': 1.25, '-1': 1.1, 0: 0.85, 1: 1.35, 2: 1.25, 6: 1.15, 7: 1.2 },
    business: { '-3': 0.7, '-2': 0.3, '-1': 0.3, 0: 0.4, 1: 0.4, 2: 0.8 },
  },
  {
    // Ascension Day, 39 days after Easter: a long weekend.
    id: 'ascension',
    dates: (y) => [plus(easter(y), 39)],
    countries: EUROPE_HOLIDAYS,
    leisure: { '-1': 1.35, 0: 1.15, 3: 1.35 },
    business: { 0: 0.3, 1: 0.45 },
  },
  {
    // Whit Sunday, 49 days after Easter.
    id: 'pentecost',
    dates: (y) => [plus(easter(y), 49)],
    countries: EUROPE_HOLIDAYS,
    leisure: { '-2': 1.3, '-1': 1.2, 1: 1.35 },
    business: { 1: 0.35 },
  },
  {
    id: 'thanksgiving',
    dates: (y) => [nth(y, 11, 4, 4)],
    countries: new Set(['US']),
    leisure: { '-5': 1.1, '-2': 1.25, '-1': 1.4, 0: 0.65, 1: 0.9, 2: 1.15, 3: 1.5, 4: 1.25 },
    business: { '-2': 0.8, '-1': 0.5, 0: 0.15, 1: 0.2 },
  },
  {
    id: 'lunarNewYear',
    dates: movingDates('lunarNewYear'),
    countries: LUNAR,
    leisure: { ...range(-14, -8, 1.15), ...range(-7, -2, 1.4), '-1': 1.1, 0: 0.8, 1: 1.05, 2: 1.15, 3: 1.2, 4: 1.3, 5: 1.45, 6: 1.5, 7: 1.45, 8: 1.35, ...range(9, 15, 1.15) },
    business: { '-3': 0.7, '-2': 0.5, ...range(-1, 6, 0.25), 7: 0.6 },
  },
  {
    id: 'eidFitr',
    dates: movingDates('eidFitr'),
    countries: MUSLIM,
    leisure: { '-4': 1.2, '-3': 1.35, '-2': 1.45, '-1': 1.35, 0: 0.85, 1: 1.1, 2: 1.15, 3: 1.3, 4: 1.35, 5: 1.25 },
    business: { '-1': 0.6, ...range(0, 3, 0.35), 4: 0.7 },
  },
  {
    id: 'eidAdha',
    dates: movingDates('eidAdha'),
    countries: MUSLIM,
    leisure: { '-4': 1.2, '-3': 1.3, '-2': 1.4, '-1': 1.25, 0: 0.85, 1: 1.05, 2: 1.15, 3: 1.3, 4: 1.35, 5: 1.25 },
    business: { '-1': 0.6, ...range(0, 3, 0.35), 4: 0.7 },
  },
  {
    id: 'diwali',
    dates: movingDates('diwali'),
    countries: new Set(['IN', 'NP']),
    leisure: { '-4': 1.15, '-3': 1.3, '-2': 1.35, '-1': 1.2, 0: 0.8, 1: 0.95, 2: 1.2, 3: 1.25, 4: 1.2 },
    business: { '-1': 0.6, 0: 0.3, 1: 0.4 },
  },
  {
    // China's National Day week (seven days off since 1999).
    id: 'goldenWeekChina',
    dates: (y) => (y >= 1999 ? [iso(y, 10, 1)] : []),
    countries: new Set(['CN']),
    leisure: { '-2': 1.2, '-1': 1.45, 0: 1.5, 1: 1.3, 2: 1.1, 4: 1.15, 5: 1.4, 6: 1.5, 7: 1.3 },
    business: { ...range(0, 6, 0.3) },
  },
  {
    // Japan's Golden Week, from 29 April to 5 May.
    id: 'goldenWeekJapan',
    dates: (y) => [iso(y, 5, 3)],
    countries: new Set(['JP']),
    leisure: { '-5': 1.25, '-4': 1.3, '-1': 1.4, 0: 1.45, 1: 1.15, 2: 1.35, 3: 1.4 },
    business: { ...range(0, 2, 0.3) },
  },
  {
    id: 'obon',
    dates: (y) => [iso(y, 8, 13)],
    countries: new Set(['JP']),
    leisure: { '-3': 1.2, '-2': 1.35, '-1': 1.35, 0: 1.2, 2: 1.3, 3: 1.4, 4: 1.2 },
    business: { ...range(-1, 3, 0.45) },
  },
];

export interface BigEvent {
  id: string;
  /** Airports whose routes it fills (ICAO). */
  airports: readonly string[];
  /** First and last day in a year, or null. */
  when: (year: number) => [string, string] | null;
  /** Demand on the event's days (and two days either side). */
  leisure: number;
  business: number;
}

const yearly = (from: number, start: (y: number) => string, days: number) => (y: number): [string, string] | null => (y >= from ? [start(y), plus(start(y), days - 1)] : null);
const once = (table: Readonly<Record<number, [string, string]>>) => (y: number): [string, string] | null => (table[y] ? [`${y}-${table[y][0]}`, `${y}-${table[y][1]}`] : null);

/** Events that come back every year, and the Olympic Summer Games and football World Cups with their host airports. */
export const EVENTS: readonly BigEvent[] = [
  { id: 'oktoberfest', airports: ['EDDM'], when: yearly(1970, (y) => plus(nth(y, 10, 0, 1), -15), 16), leisure: 1.25, business: 1.05 },
  { id: 'carnivalRio', airports: ['SBGL', 'SBRJ'], when: yearly(1970, (y) => plus(easter(y), -51), 5), leisure: 1.5, business: 0.6 },
  { id: 'cannes', airports: ['LFMN'], when: yearly(1970, (y) => nth(y, 5, 2, 2), 12), leisure: 1.15, business: 1.5 },
  { id: 'monacoGp', airports: ['LFMN'], when: yearly(1970, (y) => plus(nth(y, 5, 0, 4), -3), 4), leisure: 1.3, business: 1.3 },
  { id: 'hannoverMesse', airports: ['EDDV'], when: yearly(1970, (y) => nth(y, 4, 1, 3), 5), leisure: 1, business: 1.9 },
  { id: 'bookFair', airports: ['EDDF'], when: yearly(1970, (y) => nth(y, 10, 3, 3), 5), leisure: 1, business: 1.2 },
  { id: 'davos', airports: ['LSZH'], when: yearly(1987, (y) => nth(y, 1, 1, 3), 5), leisure: 1, business: 1.35 },
  { id: 'mwc', airports: ['LEBL'], when: yearly(2006, (y) => plus(nth(y, 3, 1, 1), 0), 4), leisure: 1, business: 1.8 },
  { id: 'ces', airports: ['KLAS'], when: yearly(1978, (y) => nth(y, 1, 2, 1), 4), leisure: 1, business: 2 },
  { id: 'edinburghFestival', airports: ['EGPH'], when: yearly(1970, (y) => nth(y, 8, 5, 1), 25), leisure: 1.25, business: 1 },
  { id: 'munichTrade', airports: ['EDDM'], when: (y) => (y % 3 === 1 && y >= 1971 ? [nth(y, 4, 1, 2), plus(nth(y, 4, 1, 2), 6)] : null), leisure: 1, business: 1.6 },
  { id: 'milanDesign', airports: ['LIMC', 'LIML'], when: yearly(1991, (y) => nth(y, 4, 2, 3), 6), leisure: 1.05, business: 1.5 },
  { id: 'parisAirShow', airports: ['LFPB', 'LFPG', 'LFPO'], when: (y) => (y % 2 === 1 ? [nth(y, 6, 1, 3), plus(nth(y, 6, 1, 3), 6)] : null), leisure: 1, business: 1.12 },
  { id: 'singaporeGp', airports: ['WSSS'], when: yearly(2008, (y) => plus(nth(y, 9, 0, 3), -3), 4), leisure: 1.15, business: 1.1 },
  {
    id: 'hajj',
    airports: ['OEJN', 'OEMA'],
    when: (y) => {
      const d = moving.eidAdha.filter((x) => x.startsWith(`${y}-`)).at(-1);
      return d ? [plus(d, -12), plus(d, 10)] : null;
    },
    leisure: 1.6,
    business: 0.8,
  },
  ...([
    ['EDDM', { 1972: ['08-26', '09-11'] }],
    ['CYUL', { 1976: ['07-17', '08-01'] }],
    ['UUEE', { 1980: ['07-19', '08-03'] }],
    ['KLAX', { 1984: ['07-28', '08-12'], 2028: ['07-14', '07-30'] }],
    ['RKSS', { 1988: ['09-17', '10-02'] }],
    ['LEBL', { 1992: ['07-25', '08-09'] }],
    ['KATL', { 1996: ['07-19', '08-04'] }],
    ['YSSY', { 2000: ['09-15', '10-01'] }],
    ['LGAV', { 2004: ['08-13', '08-29'] }],
    ['ZBAA', { 2008: ['08-08', '08-24'] }],
    ['EGLL', { 2012: ['07-27', '08-12'] }],
    ['SBGL', { 2016: ['08-05', '08-21'] }],
    ['LFPG', { 2024: ['07-26', '08-11'] }],
    ['YBBN', { 2032: ['07-23', '08-08'] }],
  ] as [string, Record<number, [string, string]>][]).map(([airport, t]) => ({ id: 'olympics', airports: [airport], when: once(t), leisure: 1.3, business: 0.95 })),
  ...([
    [['EDDF', 'EDDM', 'EDDL', 'EDDH', 'EDDB'], { 1974: ['06-13', '07-07'], 2006: ['06-09', '07-09'] }],
    [['LEMD', 'LEBL'], { 1982: ['06-13', '07-11'] }],
    [['MMMX', 'MMGL'], { 1970: ['05-31', '06-21'], 1986: ['05-31', '06-29'] }],
    [['LIRF', 'LIMC'], { 1990: ['06-08', '07-08'] }],
    [['KLAX', 'KJFK', 'KDFW', 'KORD'], { 1994: ['06-17', '07-17'] }],
    [['LFPG', 'LFPO', 'LFML'], { 1998: ['06-10', '07-12'] }],
    [['FAOR', 'FACT', 'FALE'], { 2010: ['06-11', '07-11'] }],
    [['SBGL', 'SBGR'], { 2014: ['06-12', '07-13'] }],
    [['UUEE', 'UUDD', 'ULLI'], { 2018: ['06-14', '07-15'] }],
    [['OTHH'], { 2022: ['11-20', '12-18'] }],
    [['KJFK', 'KEWR', 'KDFW', 'KATL', 'KLAX', 'KMIA', 'MMMX', 'CYYZ', 'CYVR'], { 2026: ['06-11', '07-19'] }],
    [['LEMD', 'LEBL', 'LPPT', 'GMMN'], { 2030: ['06-08', '07-21'] }],
  ] as [string[], Record<number, [string, string]>][]).map(([airports, t]) => ({ id: 'worldCup', airports, when: once(t), leisure: 1.2, business: 1 })),
];

/** Days before the first and after the last day of an event on which people already travel. */
export const EVENT_MARGIN_DAYS = 2;
/** From this factor a day counts as a peak, below this one as quiet (all travellers of a route together). */
export const PEAK_FROM = 1.12;
export const QUIET_BELOW = 0.75;
/** Extra flights: how far ahead they can be planned, and the pay supplement of crews flying on their days off (share of
 * the normal crew cost per hour; their salaries are paid anyway). */
export const PLAN_AHEAD_DAYS = 120;
export const EXTRA_CREW_SHARE = 0.6;
/** Resting a flight this many days ahead costs nothing but the lost sales; later, passengers are owed compensation. */
export const FREE_CANCEL_DAYS = 14;
/** Share of a rested flight's travellers who take another flight of the airline that day. */
export const RECAPTURE = 0.6;
/** An extra flight brings the airline this much more of the market per flight added (share of the day's flights). */
export const EXTRA_PULL = 0.35;
