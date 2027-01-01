// Follow a passenger (2027-01-01): a few made-up people on a flight that has been flown. Who they are is invented; what
// happened to them isn't: the fare bucket and price, the seat on the aircraft that flew, meal, Wi-Fi, lounge, bus, delay
// and connection come from the flight and the airline's product, and their rating uses the same points the reputation does.
// Nothing is saved and nothing here changes a result: the same flight always has the same passengers.
import { getAircraftType } from '../data/aircraft';
import { ON_TIME_MIN } from '../data/delays';
import { BOOKING_DAYS, salesOpenDays } from '../data/fares';
import { holidayKind } from '../data/holidays';
import type { IfeLevel, MealLevel, WifiLevel } from '../data/onboard';
import { AGAIN, CONNECTION, MOOD_SPREAD, passengerName, SEAT_PLACE, STARS, TASTE, TASTE_SPREAD, type Topic } from '../data/passengers';
import { bucketsOf } from './bookings';
import { modelContext } from './businessModel';
import { CLASSES, expectedScore, haul as haulOf, MODEL_REPUTATION, sectionScore } from './cabins';
import { flightId, knownFlights, ON_TIME_EXPERIENCE } from './delays';
import { competitorsOn, rivalExtrasUsd } from './economics';
import { unit } from './hash';
import { groundContext, PARTNER_LOUNGE_EXPERIENCE, REMOTE_EXPERIENCE } from './hub';
import { hardwareOf } from './onboard';
import { journey, type Journey } from './products';
import { cabinAgePoints } from './reputation';
import { pairById } from './schedule';
import { seatMap, type SeatRow } from './seatMap';
import type { Airline, CabinClass, GameState, OpsFlight, Route, TravellerKind } from './state';
import { MINUTES_PER_DAY, toDate, type SimTime } from './time';
import { playerConnections } from './transfers';
import { mixFares } from './travellerMix';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;

/** What one passenger felt about something: points against what they expected (0 = as expected). */
export interface Feeling {
  topic: Topic;
  points: number;
  /** What it was, where the text needs it: the meal, the screen, the kind of seat, the cause of a delay. */
  what?: string;
  /** A number to go with it: seat pitch (inches), minutes late, years since the cabin was new, load (%). */
  n?: number;
}
export type StageId = 'booked' | 'airport' | 'departed' | 'cabin' | 'service' | 'landed' | 'connection';
export interface Stage {
  id: StageId;
  at?: SimTime;
  feelings: Feeling[];
  /** Their rating up to here (60 = as expected). */
  mood: number;
}
export type ChoseBy = 'only' | 'connect' | 'cheapest' | 'time' | 'points' | 'liked' | 'frequent';
export type Purpose = 'meeting' | 'fair' | 'site' | 'training' | 'beach' | 'tour' | 'city' | 'family' | 'event';
export type Company = 'alone' | 'couple' | 'family' | 'friends' | 'colleague';

export interface Passenger {
  /** Their number on the flight (0, 1, 2 …): the same every time. */
  n: number;
  flight: string;
  name: string;
  age: number;
  /** The airport near which they live, and whether they are on the way out or going home. */
  homeId: string;
  /** The other end of their trip. */
  awayId: string;
  way: 'out' | 'home';
  kind: TravellerKind;
  purpose: Purpose;
  company: Company;
  cls: CabinClass;
  seat?: { row: number; /** Which one across, from the left. */ at: number; letter: string; place: 'window' | 'middle' | 'aisle'; pitch: number };
  /** Fare bucket, what this flight cost them (book currency), and how many days before they booked. */
  fare?: { name: string; price: number };
  bookedDays: number;
  /** Where their journey began or goes on when they change planes (none = with a partner airline), the minutes between. */
  connection?: { way: 'from' | 'to'; airportId?: string; wait?: number; missed?: boolean };
  chose: { by: ChoseBy; rival?: { name: string; price: number } };
  stages: Stage[];
  rating: number;
  stars: number;
  again: 'yes' | 'maybe' | 'no';
  /** What was served (none on a cancelled flight). */
  meal?: MealLevel;
  /** What they write about: at most two good and two bad things, the strongest first. */
  good: Feeling[];
  bad: Feeling[];
}

const pick = <T>(list: readonly (readonly [T, number])[], u: number): T => {
  let left = u * list.reduce((n, x) => n + x[1], 0);
  for (const [v, w] of list) if ((left -= w) < 0) return v;
  return list.at(-1)![0];
};

/** Seat letters as airlines usually paint them, by the blocks between the aisles (I is left out). */
const LETTERS: Readonly<Record<string, string>> = {
  'n3-3': 'ABCDEF', 'n2-3': 'ACDEF', 'n2-2': 'ACDF', 'n1-2': 'ABC', 'n1-1': 'AF',
  'w3-5-3': 'ABCDEFGHJKL', 'w3-4-3': 'ABCDEFGHJK', 'w3-3-3': 'ABCDEFGHJ', 'w2-4-2': 'ACDEFGHK', 'w2-3-2': 'ACDEFHK', 'w2-2-2': 'ACDGHK', 'w2-1-2': 'ACDHK', 'w1-2-1': 'ADGK', 'w1-1-1': 'AEK', 'w1-1': 'AK',
};
const lettersOf = (groups: readonly number[], across: number): string => LETTERS[`${across > 6 ? 'w' : 'n'}${groups.join('-')}`] ?? 'ABCDEFGHJKLM'.slice(0, groups.reduce((a, b) => a + b, 0));

function placeOf(groups: readonly number[], i: number): 'window' | 'middle' | 'aisle' {
  const n = groups.reduce((a, b) => a + b, 0);
  if (i === 0 || i === n - 1) return 'window';
  let start = 0;
  for (const g of groups) {
    if (i < start + g) return i === start || i === start + g - 1 ? 'aisle' : 'middle';
    start += g;
  }
  return 'middle';
}

/** Everything about a flight its passengers have in common; worked out once per flight. */
interface Setting {
  state: GameState;
  world: EngineWorld;
  airline: Airline;
  route: Route;
  f: OpsFlight;
  id: string;
  t: number;
  hours: number;
  classes: [CabinClass, number][];
  kinds: [TravellerKind, number][];
  rows: SeatRow[];
  across: number;
  ground: ReturnType<typeof groundContext>;
  rivals: { name: string; price: number; weekly: number; rating: number }[];
  market: number;
  arriving: { from: string; to: string; wait: number; pax: number }[];
  leaving: { from: string; to: string; wait: number; pax: number }[];
}
/** Journeys are the same for all flights of a route: kept while one list is made. */
type Shared = Map<string, Journey | null>;

function settingOf(state: GameState, world: EngineWorld, airline: Airline, f: OpsFlight): Setting | null {
  const route = state.routes[f.routeId];
  const aircraft = state.aircraft[f.aircraftId];
  const from = world.airportById.get(f.fromId);
  const to = world.airportById.get(f.toId);
  if (!route || route.charter || route.freight || !aircraft || !from || !to) return null;
  const e = f.econ;
  if (!e && f.status !== 'cancelled') return null;
  const type = getAircraftType(aircraft.typeId);
  const classes: [CabinClass, number][] = e
    ? CLASSES.flatMap((c) => ((e.classes[c]?.pax ?? 0) >= 0.5 ? [[c, e.classes[c]!.pax] as [CabinClass, number]] : []))
    : aircraft.cabin.filter((s) => s.seats > 0).map((s) => [s.cls, s.seats * (s.cls === 'Y' ? 0.8 : 0.5)]);
  if (!classes.length) return null;
  const mix = e?.mix?.pax;
  const transfer = f.pax > 0 ? Math.min(1, f.transfer / f.pax) : 0;
  const kinds: [TravellerKind, number][] = mix ? [['business', mix.business], ['leisure', mix.leisure], ['transfer', mix.transfer]] : [['business', 0.25 * (1 - transfer)], ['leisure', 0.75 * (1 - transfer)], ['transfer', transfer]];
  const geo = seatMap(type, aircraft.cabin);
  // What an economy ticket costs on average with everybody here: the fare level of the route against the market's.
  const level = route.fareFactor * (pairById(state, f.pairId)?.fares?.[f.dir] ?? 1);
  const y = e?.classes.Y;
  const fare = y && y.pax >= 1 ? y.revenue / y.pax : 0;
  const market = fare > 0 && level > 0 ? fare / level : 0;
  const usd = (state.fx[airline.currency] ?? 1) / (state.fx.USD ?? 1);
  const long = route.distanceKm > 4500;
  const rivals = (competitorsOn(world, from, to, undefined, state.ai) ?? [])
    .filter((c) => !(airline.partners ?? []).includes(c.airlineId))
    .map((c) => ({ name: c.name, price: market * c.fareFactor + rivalExtrasUsd(c.model, long, 1) * usd, weekly: c.weekly, rating: MODEL_REPUTATION[c.model] }));
  const key = `${f.pairId}:${f.dir}`;
  const stations = new Set([airline.hubId, ...(airline.bases ?? []).map((b) => b.airportId)]);
  const links = (at: string) => (stations.has(at) ? playerConnections(world, state, airline.id, at).connections : []);
  return {
    state, world, airline, route, f, id: flightId(f), t: haulOf(route.distanceKm), hours: (f.arr - f.dep) / 60, classes, kinds, rows: geo.rows, across: geo.economyAbreast,
    ground: groundContext(state, world, airline.id), rivals, market,
    arriving: links(f.toId).filter((c) => c.arrival === key),
    leaving: links(f.fromId).filter((c) => c.departure === key),
  };
}

/** One passenger of a flight. */
function personOf(x: Setting, n: number, shared: Shared): Passenger {
  const { state, world, airline, route, f } = x;
  const u = (what: string) => unit(`${state.seed}|pax|${x.id}|${n}|${what}`);
  // The first ones come one from each cabin from the front, so a flight's classes can all be met.
  const front = x.classes.filter(([c]) => c !== 'Y');
  const cls = n < front.length && x.classes.length > 1 ? front[n]![0] : pick(x.classes, u('class'));
  const premium = cls === 'J' || cls === 'F';
  const kind = pick(x.kinds.map(([k, w]) => [k, w * (k === 'business' ? (premium ? 4 : cls === 'W' ? 1.5 : 0.8) : 1)] as const), u('kind'));
  const taste = (topic: Topic) => (TASTE[kind][topic] ?? 1) * (1 - TASTE_SPREAD + 2 * TASTE_SPREAD * u(`taste|${topic}`));

  // ── Who, where from and why ──
  const links = kind === 'transfer' ? [...x.arriving.map((c) => ({ c, way: 'to' as const })), ...x.leaving.map((c) => ({ c, way: 'from' as const }))] : [];
  const link = links.length ? pick(links.map((l) => [l, Math.max(0.01, l.c.pax)] as const), u('link')) : null;
  const atHub = airline.hubId === f.toId || (airline.bases ?? []).some((b) => b.airportId === f.toId);
  const startId = link?.way === 'from' ? link.c.from : f.fromId;
  const endId = link?.way === 'to' ? link.c.to : f.toId;
  const way: Passenger['way'] = u('way') < 0.5 ? 'out' : 'home';
  const homeId = way === 'out' ? startId : endId;
  const awayId = way === 'out' ? endId : startId;
  const business = kind === 'business' || (kind === 'transfer' && u('trip') < (premium ? 0.6 : 0.2));
  const place = holidayKind(awayId, route.distanceKm);
  const purpose: Purpose = business
    ? pick([['meeting', 5], ['fair', 2], ['site', 2], ['training', 1.5]] as const, u('purpose'))
    : pick([[place === 'sun' ? 'beach' : place === 'far' ? 'tour' : 'city', place === 'sun' ? 8 : place ? 4 : 2], ['family', place === 'sun' ? 2 : 4], ['event', 1]] as const, u('purpose'));
  const company: Company = business ? (u('with') < 0.8 ? 'alone' : 'colleague') : pick([['alone', purpose === 'family' ? 4 : 2], ['couple', 4], ['family', 3], ['friends', purpose === 'beach' || purpose === 'city' || purpose === 'event' ? 2 : 0.5]] as const, u('with'));
  const [young, old] = business ? [25, 63] : company === 'family' ? [31, 50] : company === 'friends' ? [19, 45] : [20, 79];
  const country = world.airportById.get(homeId)?.country ?? '';

  // ── Ticket ──
  const long = x.hours >= 6;
  const typical = BOOKING_DAYS[business ? 'business' : 'leisure'][long ? 'long' : 'short'];
  const buckets = bucketsOf(airline, cls);
  const sold = f.econ?.buckets?.[cls];
  const there = buckets.filter((b) => (sold?.[b.id] ?? 0) > 0.3);
  const bucket = there.length ? pick(there.map((b) => [b, sold![b.id]! * (b.flexible === (kind === 'business') ? 1.6 : 0.8)] as const), u('bucket')) : null;
  const open = salesOpenDays(route.distanceKm);
  const bookedDays = Math.max(bucket?.closeDays ?? 0, Math.min(open, Math.round(-Math.log(1 - 0.95 * u('booked')) * typical)));
  const c = f.econ?.classes[cls];
  let fare: Passenger['fare'];
  let relative = 1;
  if (bucket && c && c.pax >= 0.5) {
    const all = buckets.reduce((k, b) => k + (sold?.[b.id] ?? 0), 0);
    const mean = buckets.reduce((k, b) => k + (sold?.[b.id] ?? 0) * b.factor, 0) / Math.max(0.01, all);
    // Connecting passengers pay this flight's share of a through fare.
    const fares = f.econ?.mix ? mixFares(f.econ.mix) : null;
    const avg = f.econ!.pax > 0 ? f.econ!.revenue / f.econ!.pax : 0;
    const through = kind === 'transfer' && fares?.transfer && avg > 0 ? Math.max(0.4, Math.min(1, fares.transfer / avg)) : 1;
    fare = { name: bucket.name, price: Math.round((c.revenue / c.pax) * (bucket.factor / mean) * through) };
    relative = bucket.factor * route.fareFactor * (pairById(state, f.pairId)?.fares?.[f.dir] ?? 1) * (cls === 'Y' ? 1 : (route.classFares?.[cls] ?? 1));
  }

  // ── Seat ──
  const aircraft = state.aircraft[f.aircraftId]!;
  const section = aircraft.cabin.find((s) => s.cls === cls && s.seats > 0);
  const rows = x.rows.filter((r) => r.cls === cls);
  let seat: Passenger['seat'];
  for (let i = 0; i < 12 && rows.length && !seat; i++) {
    const row = rows[Math.floor(u(`row${i}`) * rows.length)]!;
    const wide = row.groups.reduce((a, b) => a + b, 0);
    const at = Math.floor(u(`seat${i}`) * Math.min(wide, row.seats + row.blocked.length));
    const letter = lettersOf(row.groups, x.across)[at];
    if (row.blocked.includes(at) || !letter) continue;
    seat = { row: row.row, at, letter, place: placeOf(row.groups, at), pitch: row.pitch };
  }

  // ── What they felt, stage by stage ──
  let served: MealLevel | undefined;
  const stages: Stage[] = [];
  const feelings: Feeling[] = [];
  let mood = 60 + (u('mood') - 0.5) * 2 * MOOD_SPREAD;
  const stage = (id: StageId, at: SimTime | undefined, list: (Feeling | null | undefined)[]) => {
    const own = list.flatMap((v) => (v && Math.abs(v.points) > 0.05 ? [{ ...v, points: v.points * taste(v.topic) }] : []));
    mood = Math.min(100, Math.max(0, mood + own.reduce((k, v) => k + v.points, 0)));
    feelings.push(...own);
    stages.push({ id, ...(at !== undefined ? { at } : {}), feelings: own, mood });
  };
  const fees = (cls === 'Y' || cls === 'W') ? (modelContext(state, world, airline)?.experience ?? 0) : 0;
  stage('booked', f.dep - bookedDays * DAY, [
    fare ? { topic: 'price', points: Math.min(8, Math.max(-10, (1 - relative) * 20)) } : null,
    fees ? { topic: 'fees', points: -fees } : null,
  ]);

  if (f.status === 'cancelled') {
    stage('departed', f.dep, [{ topic: 'cancelled', points: -40, ...(f.reason ? { what: f.reason } : {}) }]);
  } else {
    const jk = `${route.id}|${cls}`;
    if (!shared.has(jk)) shared.set(jk, journey(state, world, airline, { id: jk, cls, scope: long ? 'long' : 'near', routes: [route], pax: 0 }, false, route));
    const j = shared.get(jk);
    const step = (id: string) => j?.steps.find((s) => s.id === id);
    const points = (id: string) => step(id)?.points ?? 0;
    const key = `${f.pairId}:${f.dir}`;
    const g = x.ground;
    const lounge = premium ? (g?.lounges?.get(f.fromId)?.experience ?? (g?.partnerLounges?.has(f.fromId) ? PARTNER_LOUNGE_EXPERIENCE : 0)) : 0;
    stage('airport', f.dep - (x.hours >= 6 ? 150 : 90), [
      { topic: 'transfer', points: points('transfer') },
      { topic: 'security', points: points('security') },
      lounge ? { topic: 'lounge', points: lounge } : null,
      { topic: 'boarding', points: points('boarding') },
      g?.gateOf?.get(key) === 'remote' ? { topic: 'bus', points: REMOTE_EXPERIENCE } : null,
      g?.piers?.get(key) ? { topic: 'pier', points: g.piers.get(key)!.points } : null,
    ]);
    stage('departed', f.dep + Math.max(0, f.depDelay), []);
    const year = toDate(f.dep).getUTCFullYear();
    const cabinAge = Math.max(0, year - (aircraft.cabinYear ?? aircraft.builtYear));
    const load = c && c.seats > 0 ? c.pax / c.seats : 0;
    stage('cabin', undefined, [
      section ? { topic: 'seat', points: sectionScore(section, x.t) - expectedScore(cls, x.t), what: section.product, n: section.pitch } : null,
      seat && cls !== 'J' && cls !== 'F' ? { topic: 'middle', points: seat.place === 'middle' ? SEAT_PLACE.middle : SEAT_PLACE.other, what: seat.place } : null,
      { topic: 'age', points: cabinAgePoints(cabinAge), n: cabinAge },
      { topic: 'crowd', points: load > 0.9 ? -(load - 0.9) * 40 : 0, n: Math.round(load * 100) },
      { topic: 'crew', points: points('crew') },
    ]);
    const hw = hardwareOf(aircraft, 'network', year);
    const mine = j?.hardware ?? hw;
    const wifi: WifiLevel = aircraft.onboard?.wifi ?? mine.wifi;
    const ife: IfeLevel = aircraft.onboard?.ife ?? mine.ife;
    const meal = step('food')?.choices.find((k) => k.part.part === 'meal')?.now as MealLevel | undefined;
    served = meal;
    stage('service', undefined, [
      { topic: 'food', points: points('food'), ...(meal ? { what: meal } : {}) },
      { topic: 'screen', points: points('screen'), what: wifi === 'free' ? 'wifiFree' : ife === 'seatback' ? 'films' : wifi === 'paid' ? 'wifiPaid' : ife === 'stream' ? 'stream' : 'none' },
      { topic: 'sleep', points: points('sleep') },
      { topic: 'shopping', points: points('shopping') },
    ]);
    const late = f.arrDelay > ON_TIME_MIN;
    stage('landed', f.arr + f.arrDelay, [
      f.status === 'diverted' ? { topic: 'diverted', points: -20, ...(f.divertedTo ? { what: f.divertedTo } : {}) } : null,
      late ? { topic: 'delay', points: -((f.arrDelay - ON_TIME_MIN) / 60) * 6, n: Math.round(f.arrDelay), ...(f.cause ? { what: f.cause } : {}) } : f.status === 'ok' ? { topic: 'ontime', points: ON_TIME_EXPERIENCE } : null,
    ]);
  }

  // ── Changing planes ──
  let connection: Passenger['connection'];
  if (kind === 'transfer') {
    const to = link ? link.way === 'to' : atHub;
    const missed = to && !!link && f.status !== 'cancelled' && (f.status === 'diverted' || link.c.wait - f.arrDelay < CONNECTION.mct);
    connection = { way: to ? 'to' : 'from', ...(link ? { airportId: to ? link.c.to : link.c.from, wait: Math.round(link.c.wait) } : {}), ...(missed ? { missed } : {}) };
    if (to && link && f.status !== 'cancelled') stage('connection', f.arr + Math.max(f.arrDelay, 0) + (missed ? 0 : Math.max(0, link.c.wait - f.arrDelay)), [missed ? { topic: 'missed', points: CONNECTION.missed } : { topic: 'made', points: CONNECTION.made }]);
  }

  // ── Why this airline ──
  const own = { price: x.market * route.fareFactor + (modelContext(state, world, airline)?.ancillaryUsd[long ? 'long' : 'short'] ?? 0) * ((state.fx[airline.currency] ?? 1) / (state.fx.USD ?? 1)), weekly: route.frequency, rating: state.reputation[airline.id]?.score ?? 50 };
  const cheapest = [...x.rivals].sort((a, b) => a.price - b.price)[0];
  let by: ChoseBy = 'time';
  if (kind === 'transfer') by = 'connect';
  else if (!x.rivals.length) by = 'only';
  else {
    const member = airline.loyalty ? airline.loyalty.memberShare ?? 0.2 : 0;
    const reasons: [ChoseBy, number][] = [['time', business ? 4 : 1.5], ['points', member * (business ? 4 : 1.5)]];
    if (cheapest && x.market > 0 && own.price < cheapest.price * 0.97) reasons.push(['cheapest', business ? 0.5 : 5]);
    if (own.rating > Math.max(...x.rivals.map((r) => r.rating)) + 2) reasons.push(['liked', 2]);
    if (own.weekly > Math.max(...x.rivals.map((r) => r.weekly)) * 1.1) reasons.push(['frequent', business ? 2 : 0.5]);
    by = pick(reasons, u('why'));
  }

  // Nobody writes about a window or aisle seat.
  const loud = feelings.filter((v) => Math.abs(v.points) >= 1 && !(v.topic === 'middle' && v.points > 0)).sort((a, b) => Math.abs(b.points) - Math.abs(a.points));
  return {
    n, flight: x.id, name: passengerName(country, u('first'), u('last')), age: Math.round(young! + u('age') * (old! - young!)), homeId, awayId, way, kind, purpose, company, cls,
    ...(seat ? { seat } : {}), ...(fare ? { fare } : {}), bookedDays, ...(connection ? { connection } : {}),
    chose: { by, ...(cheapest && by === 'cheapest' ? { rival: { name: cheapest.name, price: Math.round(cheapest.price) } } : {}) },
    ...(served ? { meal: served } : {}),
    stages, rating: mood,
    stars: 5 - STARS.filter((s) => mood < s).length,
    again: mood >= AGAIN.yes ? 'yes' : mood < AGAIN.no ? 'no' : 'maybe',
    good: loud.filter((v) => v.points > 0).slice(0, 2),
    bad: loud.filter((v) => v.points < 0).slice(0, 2),
  };
}

/** The first `count` passengers one can meet on a flight (none on charter and cargo flights and before it has flown). */
export function passengersOn(state: GameState, world: EngineWorld, airline: Airline, f: OpsFlight, count: number): Passenger[] {
  const x = f.airlineId === airline.id ? settingOf(state, world, airline, f) : null;
  if (!x) return [];
  const aboard = Math.floor(x.classes.reduce((n, c) => n + c[1], 0));
  const shared: Shared = new Map();
  return Array.from({ length: Math.min(count, aboard) }, (_, n) => personOf(x, n, shared));
}

/** One passenger by number. */
export function passengerOn(state: GameState, world: EngineWorld, airline: Airline, f: OpsFlight, n: number): Passenger | null {
  const x = f.airlineId === airline.id ? settingOf(state, world, airline, f) : null;
  return x && n < Math.max(1, x.classes.reduce((k, c) => k + c[1], 0)) ? personOf(x, n, new Map()) : null;
}

export interface Reviews {
  list: { passenger: Passenger; flight: OpsFlight }[];
  stars: [number, number, number, number, number];
  mean: number;
  /** How often something was praised or complained about, by topic (share of the people asked). */
  topics: { topic: Topic; good: number; bad: number }[];
}

/** Asks some passengers of the last seven days (busier flights more often), newest first. */
export function reviewsOf(state: GameState, world: EngineWorld, airline: Airline, count = 80): Reviews | null {
  const flights = knownFlights(state)
    .filter((f) => f.airlineId === airline.id && (f.econ ? f.econ.pax >= 1 : f.status === 'cancelled' && f.pax >= 1) && f.dep <= state.time)
    .filter((f) => { const r = state.routes[f.routeId]; return !!r && !r.charter && !r.freight; })
    .sort((a, b) => b.dep - a.dep);
  const people = (f: OpsFlight) => f.econ?.pax ?? f.pax;
  const total = flights.reduce((n, f) => n + people(f), 0);
  if (!total) return null;
  const shared: Shared = new Map();
  const list: Reviews['list'] = [];
  let at = total / count / 2;
  let seen = 0;
  for (const f of flights) {
    let n = 0;
    let x: Setting | null = null;
      while (at < seen + people(f)) {
      x ??= settingOf(state, world, airline, f);
      // Not the first ones, who stand for the premium cabins: anybody on board.
      if (x) list.push({ passenger: personOf(x, 10 + n, shared), flight: f });
      n++;
      at += total / count;
    }
    seen += people(f);
  }
  const stars: Reviews['stars'] = [0, 0, 0, 0, 0];
  const topics = new Map<Topic, { topic: Topic; good: number; bad: number }>();
  for (const { passenger: p } of list) {
    stars[p.stars - 1]!++;
    for (const [side, feelings] of [['good', p.good], ['bad', p.bad]] as const)
      for (const v of feelings) (topics.get(v.topic) ?? topics.set(v.topic, { topic: v.topic, good: 0, bad: 0 }).get(v.topic)!)[side] += 1 / list.length;
  }
  return { list, stars, mean: list.reduce((n, x) => n + x.passenger.rating, 0) / list.length, topics: [...topics.values()].sort((a, b) => b.good + b.bad - a.good - a.bad) };
}
