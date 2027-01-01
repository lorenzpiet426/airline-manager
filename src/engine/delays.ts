// Delays and punctuality (Phase 9.1). At the start of every day the player's flights of that day are played through
// aircraft by aircraft: each flight may be held up by the airline (late boarding, a small technical snag, handling), air
// traffic flow management, airport congestion or the weather; an aircraft that arrives late leaves late again unless
// the timetable has buffer (knock-on delay), and makes up a little in the air. Late arrivals into a night curfew divert
// (or the flight is cancelled), very bad weather diverts some flights. The next night the day is settled: costs of
// delay, care and EU 261 compensation where the airline is to blame, missed connections at the hub, the passengers'
// verdict for the reputation, and punctuality statistics per route. Random numbers come from stable hashes, so the
// rest of the game's random events stay the same.
import { WORK_RULES } from "../data/airportProjects";
import { roomAt } from "./airportWorks";
import { HANDLING } from "../data/facilities";
import { stationWork } from "./facilities";
import { leant } from "./directions";
import { LEAN } from "../data/directions";
import { charterOff } from "./charter";
import { minTurn } from "./businessModel";
import { getAircraftType } from "../data/aircraft";
import { curfewAtTime } from "../data/curfews";
import {
  AIRLINE_DELAY,
  AIRPORT_DELAY,
  ATC_DELAY,
  ATC_REGION,
  CARE_FROM_MIN,
  CURFEW_GRACE_MIN,
  COMPENSATION_FROM_MIN,
  DELAY_COST_EUR_MIN,
  DIVERSION_EUR_PAX,
  MAX_PADDING_MIN,
  MEAL_EUR,
  MISSED_CONNECTION_EUR,
  missedShare,
  ON_TIME_MIN,
  PADDING_SHARE,
  QUICK_TURN_SHARE,
  TIGHT_BUFFER_MIN,
  TIGHT_EXTRA_CHANCE,
  type DelayCause,
} from "../data/delays";
import {
  CLAIM_SHARE,
  careEur,
  EU261_COUNTRIES,
  eu261Eur,
} from "../data/maintenance";
import { slotAirport } from "../data/slots";
import type { Airport } from "../data/types";
import { stationsOf } from "./bases";
import { crewPlan, standbyCrews, type Duty } from "./duty";
import { DISCRETION_ACCEPT, POST_FLIGHT_MIN, RECOVERY_CANCEL_MIN, REST_AWAY_MIN } from "../data/ftl";
import { ratingFamily } from "../data/crews";
import { closureCancelsPair } from "./closures";
import { book, postMessage } from "./core";
import { crewCancelsPair } from "./crews";
import { priceLevelAt } from "./era";
import { bookPnl } from "./fleet";
import { distanceKm } from "./geo";
import { money } from "./money";
import { addExperience } from "./reputation";
import { aogCancels, grounded, pairBlocks, pairDepartureUtc, datedPairsOfAircraft, pairById } from "./schedule";
import {
  freeForSwap,
  lineDay,
  planTails,
  subfleetOf,
  swapThresholdMin,
  tailOn,
} from "./occ";
import type { Airline, GameState, OpsFlight, RouteStats } from "./state";
import {
  MINUTES_PER_DAY,
  startOfDay,
  toDate,
  utcOffsetMin,
  type SimTime,
} from "./time";
import { strikeCancelsPair } from "./unions";
import type { EngineWorld } from "./world";
import { badness, deiceUsd, flightWeather, weatherOn } from "./weather";

/** Rating points of a passenger who arrived on time (−6 an hour late, −20 diverted, −40 cancelled overnight). */
export const ON_TIME_EXPERIENCE = 1.5;
import { WX_CANCEL_CARE_EUR } from "../data/weather";

const EU261_FROM_DAY = "2005-02-17";

function h01(text: string): number {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}
/** Minutes of one cause: happens with `chance`, then lasts on average `mean` (exponential). */
const draw = (key: string, chance: number, mean: number) =>
  h01(`${key}|c`) < chance
    ? Math.round(-mean * Math.log(Math.max(1e-6, h01(`${key}|m`))))
    : 0;

/** How bad the weather is at an airport on a day (0 fine … 1 very bad): the worst kind (detailed weather, 2026-12-12). */
export function weatherAt(airport: Airport, day: SimTime): number {
  return badness(weatherOn(airport, day));
}

/** Single flights are kept this many days (older ones live on in the route and finance statistics). */
export const HISTORY_DAYS = 7;
const eurToBook = (state: GameState, currency: string) =>
  (state.fx[currency] ?? 1) / (state.fx.EUR ?? 1);

/** Why a pair doesn't fly on a day (null = it flies). */
function cancelReason(
  state: GameState,
  world: EngineWorld,
  routeId: string,
  pairId: string,
  time: SimTime,
  tail: string | null,
): string | null {
  const route = state.routes[routeId]!;
  const pair = pairById(state, pairId)!;
  // Ops control found no aircraft for the rotation (2026-12-08): the reason its own aircraft is out.
  if (tail === null)
    return lineDay(state, pair.aircraftId, time)?.reason ?? "noAircraft";
  const a = tail === "wet" ? undefined : state.aircraft[tail];
  if (a && grounded(a, time)) return "maintenance";
  if (a && aogCancels(world, route, pair, a, time)) return "technical";
  if (closureCancelsPair(state, world, route, pair, time)) return "closure";
  if (strikeCancelsPair(state, world, route, pair, time)) return "strike";
  if (crewCancelsPair(state, world, route, pair, time)) return "crew";
  return null;
}

const localMinute = (a: Airport, t: SimTime) =>
  t - startOfDay(t) + utcOffsetMin(a.tz, t);
const inBan = (a: Airport, t: SimTime) =>
  curfewAtTime(a.id, localMinute(a, t), toDate(t).getUTCFullYear())?.kind ===
  "ban";
/** Too late even for the grace a curfew gives delayed flights. */
const pastGrace = (a: Airport, t: SimTime) =>
  inBan(a, t) && inBan(a, t - CURFEW_GRACE_MIN);

/** The nearest other airport a diverted flight can land at. */
function diversionFor(world: EngineWorld, to: Airport): Airport | null {
  let best: Airport | null = null;
  let bestKm = 400;
  for (const d of world.diversionAirports) {
    if (d.id === to.id) continue;
    const km = distanceKm(d, to);
    if (km < bestKm) {
      best = d;
      bestKm = km;
    }
  }
  return best;
}

/** Last week's passengers per flight of a route (and the transfer share). */
function loadOf(
  state: GameState,
  airlineId: string,
  routeId: string,
): { pax: number; transfer: number } {
  const s = state.finance[airlineId]?.history.at(-1)?.routes[routeId];
  if (!s || !s.flights) return { pax: 0, transfer: 0 };
  return { pax: s.pax / s.flights, transfer: (s.transfer ?? 0) / s.flights };
}

/** Plays through one airline's flights of the UTC day starting at `day`. */
function simulateAirline(
  state: GameState,
  world: EngineWorld,
  airline: Airline,
  day: SimTime,
  ready: Record<string, SimTime>,
  roots: Record<string, DelayCause>,
): OpsFlight[] {
  const result: OpsFlight[] = [];
  const congested = (a: Airport) =>
    (slotAirport(a.id) ? AIRPORT_DELAY.congested : 1) * (roomAt(state, a.id)?.slots ? WORK_RULES.delays : 1);
  const atcFactor = (a: Airport) =>
    (ATC_REGION[world.countries[a.country]?.continent ?? ""] ?? 0.5) *
    (toDate(day).getUTCMonth() >= 5 && toDate(day).getUTCMonth() <= 8
      ? 1.5
      : 0.8);
  // Every rotation (the timetable's aircraft), flown by the aircraft ops control chose (2026-12-08).
  const swapAfter = swapThresholdMin(airline);
  // Told to put punctuality first (or cost): more or fewer ground staff and buffers (directions, 2026-12-24).
  // Own ground staff keep more flights on time (2026-12-29).
  const work = stationWork(airline, state.time);
  const ownDelays = leant(airline, "operations", 1, { punctual: LEAN.punctualDelays, thrifty: LEAN.thriftyDelays });
  const swapsUsed = new Set<string>();
  // Crew duty limits (2026-12-12): each flight's duty, the standby crews left today per base and family.
  const dutyOf = new Map<OpsFlight, { duty: Duty; pairDep: SimTime; first: boolean }>();
  const standbyLeft = standbyCrews(state, airline);
  // A duty whose crew started later (delayed reporting or a standby crew): minutes later, by pair.
  const dutyLater = new Map<string, number>();
  const stations = new Set(stationsOf(airline));
  for (const a of Object.values(state.aircraft)) {
    if (a.airlineId !== airline.id || a.status !== "active") continue;
    const turn = minTurn(state, airline.id, getAircraftType(a.typeId).category);
    const legs: OpsFlight[] = [];
    for (const pair of datedPairsOfAircraft(state, a.id)) {
      const route = state.routes[pair.routeId];
      if (!route || charterOff(state, route, day)) continue;
      const dep = pairDepartureUtc(world, route, pair, day);
      if (dep === null) continue;
      const { out, back } = pairBlocks(world, a.typeId, route);
      const tail = tailOn(state, a.id, dep);
      const reason = cancelReason(state, world, route.id, pair.id, dep, tail);
      const load = loadOf(state, airline.id, route.id);
      const flier = tail && tail !== "wet" ? tail : a.id;
      const base = {
        airlineId: airline.id,
        routeId: route.id,
        pairId: pair.id,
        aircraftId: flier,
        depDelay: 0,
        arrDelay: 0,
        cause: null,
        pax: load.pax,
        transfer: load.transfer / 2,
        ...(flier !== a.id || tail === "wet" ? { line: a.id } : {}),
        ...(tail === "wet" ? { wet: true } : {}),
      };
      const status = reason ? ("cancelled" as const) : ("ok" as const);
      const backDep = dep + out + pair.groundMin;
      legs.push({
        ...base,
        dir: 0,
        flightNumber: pair.flightNumber,
        fromId: route.originId,
        toId: route.destinationId,
        dep,
        arr: dep + out,
        status,
        ...(reason ? { reason } : {}),
      });
      const outLeg = legs.at(-1)!;
      legs.push({
        ...base,
        dir: 1,
        flightNumber: pair.flightNumber + 1,
        fromId: route.destinationId,
        toId: route.originId,
        dep: backDep,
        arr: backDep + back,
        status,
        ...(reason ? { reason } : {}),
      });
      const plan = crewPlan(world, a.typeId, route, pair, dep);
      for (const duty of plan.duties)
        for (const [i, leg] of [outLeg, legs.at(-1)!].entries())
          if (duty.legs.includes(i as 0 | 1)) dutyOf.set(leg, { duty, pairDep: dep, first: duty.legs[0] === i });
    }
    legs.sort((x, y) => x.dep - y.dep);
    // Readiness per aircraft; a wet-leased aircraft has its own (since 2026-12-10 the line's planned aircraft may fly
    // another line the same day).
    const rk = (f: OpsFlight) => (f.wet ? `wet:${a.id}` : f.aircraftId);
    const firstLeg = legs.find((f) => f.status !== "cancelled");
    let current = firstLeg ? rk(firstLeg) : a.id;
    let readyAt = ready[current] ?? 0;
    // What began the delay the aircraft carries (2026-12-28; see `causedByAirline`).
    let root: DelayCause | undefined = roots[current];
    const leave = () => {
      ready[current] = readyAt;
      if (root) roots[current] = root;
      else delete roots[current];
    };
    let prevArr: number | null = null;
    let swappedTo: string | null = null;
    for (const f of legs) {
      if (f.status === "cancelled") continue;
      // Another aircraft took over from here (a failure cover, or a swap earlier today).
      if (swappedTo) {
        f.aircraftId = swappedTo;
        f.line = a.id;
        f.swapped = true;
      } else if (rk(f) !== current) {
        leave();
        current = rk(f);
        readyAt = Math.max(ready[current] ?? 0, prevArr ?? 0);
        root = roots[current];
      }
      // Very late at its base: ops control swaps in a free aircraft of the subfleet (2026-12-08).
      if (!swappedTo && !f.wet && f.dir === 0 && readyAt - f.dep >= swapAfter) {
        const group = subfleetOf(airline, a);
        const free = freeForSwap(state, world, airline, group, day).find(
          (b) => !swapsUsed.has(b.id) && (ready[b.id] ?? 0) <= f.dep,
        );
        if (free) {
          swapsUsed.add(free.id);
          leave();
          swappedTo = free.id;
          current = free.id;
          readyAt = ready[free.id] ?? 0;
          root = roots[free.id];
          f.aircraftId = free.id;
          f.line = a.id;
          f.swapped = true;
        }
      }
      const from = world.airportById.get(f.fromId)!;
      const to = world.airportById.get(f.toId)!;
      const key = `${f.pairId}|${f.dir}|${day}`;
      const tight =
        prevArr !== null && f.dep - prevArr - turn < TIGHT_BUFFER_MIN;
      // The weather at both ends at the flight's own hours (detailed weather, 2026-12-12).
      const fw = flightWeather(
        from,
        to,
        f.dep,
        f.arr,
        Math.floor(localMinute(from, f.dep) / 60) % 24,
        Math.floor(localMinute(to, f.arr) / 60) % 24,
        [slotAirport(from.id) !== undefined, slotAirport(to.id) !== undefined],
        (k, chance, mean) => draw(`${key}|wx|${k}`, chance, mean),
        (k) => h01(`${key}|wx|${k}`),
      );
      f.weather = fw.severity;
      if (fw.kinds[0] || fw.kinds[1]) f.wx = fw.kinds;
      if (fw.deice) f.deiced = true;
      if (fw.cancel) {
        f.status = "cancelled";
        f.reason = "weather";
        f.cause = "weather";
        continue;
      }
      const causes: [DelayCause, number][] = [
        [
          "airline",
          draw(
            `${key}|al`,
            (AIRLINE_DELAY.chance + (tight ? TIGHT_EXTRA_CHANCE : 0)) * ownDelays * (work.get(f.fromId)?.handling ? HANDLING.delays : 1),
            AIRLINE_DELAY.mean,
          ),
        ],
        [
          "atc",
          draw(
            `${key}|atc`,
            ATC_DELAY.chance * Math.max(atcFactor(from), atcFactor(to)),
            ATC_DELAY.mean,
          ),
        ],
        [
          "airport",
          draw(
            `${key}|ap`,
            AIRPORT_DELAY.chance * congested(from),
            AIRPORT_DELAY.mean,
          ),
        ],
        ["weather", fw.minutes],
      ];
      const [primaryCause, primary] = causes.reduce((x, y) =>
        y[1] > x[1] ? y : x,
      );
      const others = causes.reduce((n, c) => n + c[1], 0) - primary;
      const knockOn = Math.max(0, readyAt - f.dep);
      // Recovery (2026-12-12): an aircraft 6 h or more behind at its base (stuck at a destination after a crew ran out of
      // hours, a diversion …) doesn't fly the pair hours late: ops control cancels it to get the day back on time.
      if (f.dir === 0 && knockOn >= RECOVERY_CANCEL_MIN && stations.has(f.fromId)) {
        f.status = "cancelled";
        f.reason = "lateAircraft";
        f.cause = "reactionary";
        if (root) f.root = root;
        const back = legs.find((g) => g.pairId === f.pairId && g.dir === 1 && g.dep > f.dep);
        if (back && back.status !== "cancelled") {
          back.status = "cancelled";
          back.reason = "lateAircraft";
          back.cause = "reactionary";
          if (root) back.root = root;
        }
        continue;
      }
      const depDelay = Math.round(
        Math.max(primary, knockOn) +
          0.3 * Math.min(primary + others, knockOn) +
          (knockOn > 0 ? 0 : 0.3 * others),
      );
      const block = f.arr - f.dep;
      const pad = Math.min(MAX_PADDING_MIN, PADDING_SHARE * block);
      f.depDelay = depDelay;
      f.arrDelay = Math.round(depDelay - pad);
      f.cause =
        depDelay <= 0
          ? null
          : knockOn >= primary
            ? "reactionary"
            : primaryCause;
      if (depDelay <= 0) root = undefined;
      else if (knockOn < primary) root = primaryCause;
      if (root && root !== f.cause) f.root = root;
      // Crew duty limits (2026-12-12): would the crew's duty end past its limit? The captain may extend it (sometimes
      // refuses); at a base a standby crew takes over; otherwise the flight (a turnaround: both) is cancelled, and a
      // crew out of hours at the destination rests first, so the aircraft comes back the next day.
      const d = dutyOf.get(f);
      if (d && depDelay > 0) {
        const back = d.first && d.duty.legs.length === 2 ? legs.find((g) => g.pairId === f.pairId && g.dir === 1) : undefined;
        const end = back
          ? Math.max(back.dep, f.arr + depDelay + turn) + (back.arr - back.dep) + POST_FLIGHT_MIN
          : f.arr + depDelay + POST_FLIGHT_MIN;
        // Delayed reporting: a crew starting its duty with this flight is told to come later when the aircraft is known to
        // be late (its knock-on delay); only the rest of the delay eats into its duty time.
        const later = d.first ? Math.min(knockOn, depDelay) : (dutyLater.get(f.pairId) ?? 0);
        if (d.first) dutyLater.set(f.pairId, later);
        const over = end - (d.pairDep + d.duty.start + later + d.duty.limit);
        if (over > 0) {
          const family = `${f.fromId}|${ratingFamily(state.aircraft[f.aircraftId]?.typeId ?? a.typeId)}`;
          // Known before leaving a base: a standby crew is called (discretion is for the unforeseen); else the captain.
          if (d.first && stations.has(f.fromId) && (standbyLeft.get(family) ?? 0) > 0) {
            standbyLeft.set(family, standbyLeft.get(family)! - 1);
            f.duty = "standby";
            dutyLater.set(f.pairId, depDelay);
          } else if (over <= d.duty.discretion && h01(`${key}|disc`) < DISCRETION_ACCEPT) {
            f.duty = "discretion";
          } else {
            f.status = "cancelled";
            f.reason = "crewDuty";
            f.cause = f.cause ?? "reactionary";
            if (back) {
              back.status = "cancelled";
              back.reason = "crewDuty";
              back.cause = f.cause;
              if (f.root) back.root = f.root;
            }
            if (!stations.has(f.fromId)) readyAt = f.dep + depDelay + REST_AWAY_MIN + 60;
            continue;
          }
        }
      }
      // A late departure into the night ban at the origin: cancelled. A late arrival into it at the destination: diverted.
      if (
        depDelay > 0 &&
        pastGrace(from, f.dep + depDelay) &&
        !inBan(from, f.dep)
      ) {
        f.status = "cancelled";
        f.reason = "curfew";
        f.cause = "curfew";
        if (root) f.root = root;
        readyAt = f.dep + depDelay;
        continue;
      }
      const lateIntoBan =
        f.arrDelay > 0 &&
        pastGrace(to, f.arr + f.arrDelay) &&
        !inBan(to, f.arr);
      if (lateIntoBan || fw.divert) {
        const alt = diversionFor(world, to);
        if (alt) {
          f.status = "diverted";
          f.divertedTo = alt.id;
          if (lateIntoBan) {
            f.cause = "curfew";
            if (root) f.root = root;
          }
          else if (!f.cause) f.cause = "weather";
          // Passengers reach their airport by bus; the aircraft is back after a ferry flight the next morning.
          f.arrDelay += 150;
        }
      }
      prevArr = f.arr;
      // Late aircraft are turned around faster than the planned minimum.
      readyAt =
        f.arr +
        f.arrDelay +
        (f.arrDelay > 0 ? turn * QUICK_TURN_SHARE : turn) +
        (f.status === "diverted" ? 120 : 0);
    }
    leave();
    result.push(...legs);
  }
  return result;
}

/** At the start of a day: the day before is settled, today's flights are played through. */
export function opsDailyStep(state: GameState, world: EngineWorld): void {
  if (!Object.values(state.airlines).some((a) => a.controller === "human"))
    return;
  const day = startOfDay(state.time);
  const ops = (state.ops ??= { day, flights: [], prev: [], ready: {} });
  if (ops.day < day && ops.flights.length) {
    settleDay(state, world, ops.flights);
    // Kept seven days for the flight pages (Phase 9.2).
    ops.history = [
      ...(ops.history ?? []).filter(
        (f) => f.dep >= day - HISTORY_DAYS * MINUTES_PER_DAY,
      ),
      ...ops.flights,
    ];
  }
  ops.prev = ops.day < day ? ops.flights : ops.prev;
  // Carried delays only matter until the next morning.
  for (const [id, t] of Object.entries(ops.ready))
    if (t < day) {
      delete ops.ready[id];
      delete ops.roots?.[id];
    }
  ops.day = day;
  ops.flights = [];
  // Which aircraft flies each rotation today (ops control).
  planTails(state, world);
  for (const airline of Object.values(state.airlines)) {
    if (airline.controller !== "human") continue;
    ops.flights.push(...simulateAirline(state, world, airline, day, ops.ready, (ops.roots ??= {})));
  }
}

/** The costs, statistics and passengers' verdict of a day's flights. */
function settleDay(
  state: GameState,
  world: EngineWorld,
  flights: OpsFlight[],
): void {
  const level = priceLevelAt(state.time);
  const byAirline = new Map<string, OpsFlight[]>();
  for (const f of flights)
    (
      byAirline.get(f.airlineId) ??
      byAirline.set(f.airlineId, []).get(f.airlineId)!
    ).push(f);
  for (const [airlineId, list] of byAirline) {
    const airline = state.airlines[airlineId];
    const fin = state.finance[airlineId];
    if (!airline || !fin) continue;
    const euCarrier = EU261_COUNTRIES.has(
      world.airportById.get(airline.hubId)?.country ?? "",
    );
    const stations = new Set(stationsOf(airline));
    const work = stationWork(airline, state.time);
    let eur = 0;
    let unhappy = 0;
    let pax = 0;
    // Arriving on time is noticed too (2026-12-19): reviews praise punctual airlines, not only blame late ones.
    let happy = 0;
    for (const f of list) {
      if (f.status === "cancelled" && f.reason !== "curfew" && f.reason !== "weather" && f.reason !== "crewDuty" && f.reason !== "lateAircraft") continue;
      const eurBefore = eur;
      const route = state.routes[f.routeId];
      const a = state.aircraft[f.aircraftId];
      if (!route || !a) continue;
      const seats = a.seats;
      const people = Math.round(f.pax);
      const own = causedByAirline(f);
      const day = toDate(f.dep).toISOString().slice(0, 10);
      const covered =
        day >= EU261_FROM_DAY &&
        (euCarrier ||
          EU261_COUNTRIES.has(world.airportById.get(f.fromId)?.country ?? ""));
      const comp =
        covered && own ? CLAIM_SHARE * eu261Eur(route.distanceKm) : 0;
      // De-icing in snow, before departure (detailed weather, 2026-12-12).
      if (f.deiced && f.status !== "cancelled") eur += deiceUsd(seats) / (state.fx.USD ?? 1) * (state.fx.EUR ?? 1);
      if (f.status === "cancelled" && f.reason === "weather") {
        // Cancelled for the weather: passengers rebooked and looked after, no compensation (extraordinary).
        eur += people * WX_CANCEL_CARE_EUR;
        unhappy += people * 25;
      } else if (f.status === "cancelled") {
        // Cancelled for the curfew: everybody is put up for the night and rebooked.
        eur += people * (careEur(12) + comp);
        unhappy += people * 40;
      } else {
        if (f.status === "ok" && f.arrDelay <= ON_TIME_MIN) happy += people * ON_TIME_EXPERIENCE;
        eur += Math.max(0, f.depDelay) * DELAY_COST_EUR_MIN * (seats / 150);
        if (f.depDelay >= CARE_FROM_MIN) eur += people * MEAL_EUR;
        if (f.arrDelay >= COMPENSATION_FROM_MIN) eur += people * comp;
        if (f.status === "diverted") eur += people * DIVERSION_EUR_PAX;
        unhappy +=
          people * (Math.max(0, f.arrDelay - ON_TIME_MIN) / 60) * 6 +
          (f.status === "diverted" ? people * 20 : 0);
        // Passengers changing planes at the airline's hub miss their connection when the arrival is too late.
        if (stations.has(f.toId) && f.transfer > 0) {
          const missed =
            f.transfer *
            (work.get(f.toId)?.missed ?? 1) *
            missedShare(f.arrDelay);
          eur += missed * (MISSED_CONNECTION_EUR + comp);
          unhappy += missed * 20;
        }
      }
      pax += people;
      f.disruption = Math.round(
        (eur - eurBefore) * level * eurToBook(state, airline.currency),
      );
      // Punctuality statistics for the route (in the running week and month).
      for (const period of [fin.week, fin.month]) {
        const s: RouteStats = (period.routes[f.routeId] ??= {
          flights: 0,
          seats: 0,
          pax: 0,
          revenue: 0,
          directCosts: 0,
        });
        s.opsFlights = (s.opsFlights ?? 0) + 1;
        if (f.status === "ok" && f.arrDelay <= ON_TIME_MIN)
          s.onTime = (s.onTime ?? 0) + 1;
        s.delayMin = (s.delayMin ?? 0) + Math.max(0, f.depDelay);
        if (f.status === "diverted") s.diverted = (s.diverted ?? 0) + 1;
        if (f.cause && f.depDelay > 0)
          (s.causes ??= {})[f.cause] = (s.causes[f.cause] ?? 0) + f.depDelay;
      }
      if (f.status === "diverted") {
        postMessage(state, {
          airlineId,
          kind: "flightDiverted",
          level: "caution",
          params: {
            flight: f.flightNumber,
            from: f.fromId,
            to: f.toId,
            alt: f.divertedTo ?? "",
            cause: f.cause ?? "weather",
          },
        });
      }
    }
    if (eur > 0) {
      const cost = -book(
        state,
        airlineId,
        "compensation",
        money(-Math.round(eur * level), "EUR"),
      ).amount;
      bookPnl(state, airlineId, "disruption", cost);
    }
    const rep = state.reputation[airlineId];
    if (rep && pax > 0 && (unhappy > 0 || happy > 0))
      addExperience(rep, {
        Y: {
          pax: 0,
          product: 0,
          age: 0,
          value: 0,
          crowd: 0,
          disruption: happy - unhappy,
        },
      });
  }
}

/**
 * Is the delay the airline's own fault, so that it owes compensation? A knock-on delay or a night ban isn't when the
 * weather or air traffic control held up the aircraft's earlier flight (Court of Justice of the EU, press release 68/20,
 * 11 June 2020: a direct link is enough). Until 2026-12-28 every knock-on delay was paid.
 */
export function causedByAirline(f: Pick<OpsFlight, "cause" | "root">): boolean {
  if (f.cause === "reactionary" || f.cause === "curfew") return !f.root || f.root === "airline";
  return f.cause === "airline";
}

/** Today's delay of a flight on the map (minutes), if known. */
export function delayOf(
  state: GameState,
  aircraftId: string,
  flightNumber: number,
  dep: SimTime,
): OpsFlight | undefined {
  const ops = state.ops;
  if (!ops) return undefined;
  return [...ops.flights, ...ops.prev].find(
    (f) =>
      f.aircraftId === aircraftId &&
      f.flightNumber === flightNumber &&
      Math.abs(f.dep - dep) < 5,
  );
}

/** On-time share and average delay of a set of route statistics (null without data). */
export function punctuality(
  stats: Iterable<RouteStats>,
): {
  onTime: number;
  avgDelay: number;
  flights: number;
  diverted: number;
  causes: Partial<Record<DelayCause, number>>;
} | null {
  let flights = 0;
  let onTime = 0;
  let delay = 0;
  let diverted = 0;
  const causes: Partial<Record<DelayCause, number>> = {};
  for (const s of stats) {
    flights += s.opsFlights ?? 0;
    onTime += s.onTime ?? 0;
    delay += s.delayMin ?? 0;
    diverted += s.diverted ?? 0;
    for (const [c, m] of Object.entries(s.causes ?? {}) as [
      DelayCause,
      number,
    ][])
      causes[c] = (causes[c] ?? 0) + m;
  }
  return flights
    ? {
        onTime: onTime / flights,
        avgDelay: delay / flights,
        flights,
        diverted,
        causes,
      }
    : null;
}

// ─── Single flights for the screens (Phase 9.2) ──────────────────────────────────

/** A flight's id in links: pair, direction and scheduled departure. */
export const flightId = (f: Pick<OpsFlight, "pairId" | "dir" | "dep">) =>
  `${f.pairId}|${f.dir}|${f.dep}`;

/** The last seven days' flights and today's, oldest first. */
export function knownFlights(state: GameState): OpsFlight[] {
  const ops = state.ops;
  if (!ops) return [];
  const seen = new Set<string>();
  const all: OpsFlight[] = [];
  for (const f of [...(ops.history ?? []), ...ops.prev, ...ops.flights]) {
    const id = flightId(f);
    if (seen.has(id)) continue;
    seen.add(id);
    all.push(f);
  }
  return all.sort((a, b) => a.dep - b.dep);
}

export const findFlight = (
  state: GameState,
  id: string,
): OpsFlight | undefined => knownFlights(state).find((f) => flightId(f) === id);

/** A flight's result before crews, leases and overheads (book currency), once known. */
export const flightResult = (f: OpsFlight): number | null =>
  f.econ
    ? f.econ.revenue -
      Object.values(f.econ.costs).reduce((a, b) => a + b, 0) -
      (f.disruption ?? 0)
    : null;
