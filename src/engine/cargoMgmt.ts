// The head of cargo's freighters and the sales agent's advice (2026-12-13). Real cargo divisions plan the freighter
// network (where the freight goes and on which days), close routes that don't pay, and decide when another freighter or
// a passenger-to-freighter conversion would pay. Each idea is tried on a copy of the game in the freighter model
// (freighterRouteOutlook), with crews costed as the accounts pay them. Without a head of cargo the general sales agent
// sends a monthly report: what it sold, its commission, and whether an own cargo department would pay for itself.
import { clonePlain } from './clone';
import { getAircraftType, isFreighter } from '../data/aircraft';
import { FREIGHT_PLAN, SALES } from '../data/cargo';
import { SALARY_USD } from '../data/managers';
import { stationOf } from './bases';
import { cargoChannel, cargoWeekly, cargoRateUsd, freighterRouteOutlook } from './cargo';
import { conversionQuote } from './conversion';
import { crewCostPerBlockHourUsd } from './crews';
import { checkRoute } from './economics';
import { distanceKm } from './geo';
import { applyCommand, type Command } from './commands';
import { postMessage } from './core';
import { earning } from './fleetPlanning';
import { effectiveModel, setupOf } from './businessModel';
import { gauss, headsOf, noiseOf, propose, proposeChoice, type ChoiceIdea } from './managers';
import { pairsOfAircraft } from './schedule';
import type { Aircraft, Airline, GameState, Manager, Route } from './state';
import { MINUTES_PER_DAY, toDate } from './time';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
const WEEK = 7 * DAY;
const code = (world: EngineWorld, id: string) => world.airportById.get(id)?.iata ?? id;
const usdPerBook = (state: GameState, currency: string) => (state.fx.USD ?? 1) / (state.fx[currency] ?? 1);

/** A copy of the game to try things on (bookings and today's operations shared: they aren't changed here). */
function copyOf(state: GameState): GameState {
  const { bookings, ops, ...rest } = state;
  return { ...clonePlain(rest), bookings, ops } as GameState;
}

interface FreightPlan {
  destinationId: string;
  command: Command;
  /** Weekly result after crews (USD). */
  resultUsd: number;
  revenueUsd: number;
  perWeek: number;
}

/** The best freighter route for an aircraft from its station (tried on copies), best first; at most `n` destinations. */
export function freighterPlans(state: GameState, world: EngineWorld, airline: Airline, aircraft: Aircraft, n = 3): FreightPlan[] {
  const type = getAircraftType(aircraft.typeId);
  const station = world.airportById.get(stationOf(airline, aircraft));
  if (!station) return [];
  const taken = new Set(Object.values(state.routes).filter((r) => r.airlineId === airline.id && r.freight && r.originId === station.id).map((r) => r.destinationId));
  const markets = [...world.airportById.values()]
    .filter((b) => b.id !== station.id && !taken.has(b.id) && b.size !== 'small' && !checkRoute(world, type, station, b))
    .map((b) => {
      const value = (cargoWeekly(world, station, b, state.time) + cargoWeekly(world, b, station, state.time)) * cargoRateUsd(world, station, b);
      return { b, value, perKm: value / Math.max(300, distanceKm(station, b)) };
    });
  // The biggest markets, and those earning most per kilometre flown (shorter routes): half the list each.
  const half = Math.ceil(FREIGHT_PLAN.destinations / 2);
  const byValue = [...markets].sort((x, y) => y.value - x.value).slice(0, half);
  const byKm = [...markets].sort((x, y) => y.perKm - x.perKm).filter((x) => !byValue.includes(x)).slice(0, FREIGHT_PLAN.destinations - half);
  const tried = [...byValue, ...byKm];
  const crewPerBh = crewCostPerBlockHourUsd(world, airline, type, 0, [], station.id, undefined, false);
  const detailed = state.options.scheduling === 'detailed';
  const out: FreightPlan[] = [];
  for (const { b } of tried) {
    let best: FreightPlan | null = null;
    for (const days of FREIGHT_PLAN.days) {
      const perWeek = [...Array(7).keys()].filter((d) => days & (1 << d)).length;
      for (const dep of detailed ? FREIGHT_PLAN.deps : [0]) {
        const payload = detailed
          ? { destinationId: b.id, aircraftId: aircraft.id, frequency: perWeek, fareFactor: 1, freight: {}, flights: [{ aircraftId: aircraft.id, dep, days, groundMin: FREIGHT_PLAN.groundMin }] }
          : { destinationId: b.id, aircraftId: aircraft.id, frequency: perWeek, fareFactor: 1, freight: {} };
        const command = { type: 'OpenRoute', airlineId: airline.id, payload } as Command;
        const sim = copyOf(state);
        const r = applyCommand(sim, world, command);
        if (!r.ok || !r.id) continue;
        const o = freighterRouteOutlook(sim, world, sim.airlines[airline.id]!, sim.routes[r.id]!);
        if (!o) continue;
        const resultUsd = o.resultUsd - crewPerBh * o.week.blockHours;
        if (!best || resultUsd > best.resultUsd) best = { destinationId: b.id, command, resultUsd, revenueUsd: o.revenueUsd, perWeek };
      }
    }
    if (best) out.push(best);
  }
  return out.sort((x, y) => y.resultUsd - x.resultUsd).slice(0, n);
}

/** Proposals for the freighter network: work for idle freighters, closing routes that lose. */
function freighterNetwork(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const sigma = noiseOf(m, m.specialty === 'longHaul');
  const pending = new Set(airline.mgmt!.proposals.map((p) => p.target));
  // Idle freighters (no flights, not in a shop, not on a wet lease).
  for (const a of Object.values(state.aircraft)) {
    if (a.airlineId !== airline.id || a.status !== 'active' || !isFreighter(getAircraftType(a.typeId)) || a.conversion || pending.has(`freighter|${a.id}`)) continue;
    if (pairsOfAircraft(state, a.id).length) continue;
    if (Object.values(state.charter?.contracts ?? {}).some((c) => c.aircraftId === a.id && (c.status === 'live' || c.status === 'upcoming'))) continue;
    const plans = freighterPlans(state, world, airline, a);
    const ideas: ChoiceIdea[] = plans
      // New freight routes take time and rivals answer: three quarters of a positive forecast (like new passenger routes).
      .map((p, i) => ({ p, est: (p.resultUsd > 0 ? 0.75 : 1) * p.resultUsd + gauss(`fr|${a.id}|${state.time}|${i}`) * sigma * 0.1 * p.revenueUsd }))
      .filter((x) => x.est > 0)
      .map(({ p, est }) => ({
        kind: 'openFreightRoute',
        target: `freighter|${a.id}`,
        params: { route: `${code(world, stationOf(airline, a))}–${code(world, p.destinationId)}`, registration: a.registration, perWeek: p.perWeek },
        command: p.command,
        forecastUsd: Math.round(est),
        actualUsd: Math.round(p.resultUsd),
        memo: { low: Math.round(est - 1.3 * sigma * 0.1 * p.revenueUsd), high: Math.round(est + 1.3 * sigma * 0.1 * p.revenueUsd), cashNowUsd: 0, startAt: state.time, facts: { revenueUsd: Math.round(p.revenueUsd) } },
      }));
    proposeChoice(state, world, airline, 'cargo', m, ideas, true);
  }
  // Freighter routes that have lost money for weeks.
  const hist = state.finance[airline.id]?.history.slice(-FREIGHT_PLAN.losingWeeks) ?? [];
  if (hist.length < FREIGHT_PLAN.losingWeeks) return;
  const usd = usdPerBook(state, airline.currency);
  for (const route of Object.values(state.routes) as Route[]) {
    if (route.airlineId !== airline.id || !route.freight || state.time - route.openedAt < FREIGHT_PLAN.losingWeeks * WEEK || pending.has(`closeFreight|${route.id}`)) continue;
    const rows = hist.map((w) => w.routes[route.id]);
    if (rows.some((r) => !r)) continue;
    const results = rows.map((r) => r!.revenue - r!.directCosts);
    if (results.some((x) => x >= 0)) continue;
    const weekly = (results.reduce((n, x) => n + x, 0) / results.length) * usd;
    propose(state, world, airline, 'cargo', {
      kind: 'closeFreightRoute',
      target: `closeFreight|${route.id}`,
      params: { route: `${code(world, route.originId)}–${code(world, route.destinationId)}`, weeks: FREIGHT_PLAN.losingWeeks, loss: Math.round(-weekly) },
      command: { type: 'CloseRoute', airlineId: airline.id, payload: { routeId: route.id } } as Command,
      forecastUsd: Math.round(-weekly),
      actualUsd: Math.round(-weekly),
    });
  }
}

/**
 * Another freighter, once a quarter: converting an owned passenger aircraft standing idle, or leasing a freighter from
 * the market, each valued on its best route from the hub against what it costs.
 */
/** Passenger aircraft a network airline flies before it runs freighters of its own (2026-12-19). */
const FREIGHTER_MIN_FLEET = 20;

/**
 * Own freighters fit only big network airlines (Lufthansa, Air France-KLM, Turkish, Emirates, Qatar, Cathay, Korean,
 * China Airlines …) or an airline that has some already; low-cost, leisure and regional airlines — and small network
 * airlines like Austrian — sell their belly space and leave freighters to cargo airlines (realism check 2026-12-19:
 * heads of cargo leased freighters for a 2-aircraft Dallas start-up and for low-cost airlines).
 */
export function freightersFit(state: GameState, airline: Airline): boolean {
  const own = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'active');
  if (own.some((a) => isFreighter(getAircraftType(a.typeId)))) return true;
  // In a group, its cargo company flies the freighters (Austrian: Lufthansa Cargo; 2026-12-25: it had leased two 747Fs).
  if (cargoChannel(state, airline).kind === 'group') return false;
  const setup = setupOf(airline);
  return effectiveModel(setup.levers, setup.model) === 'network' && own.length >= FREIGHTER_MIN_FLEET;
}

function freighterFleet(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  // Another freighter only while the airline earns money (play-test 2026-12-13: start-ups leased freighters in their
  // first months and lost on them).
  if (!earning(state, airline) || !freightersFit(state, airline)) return;
  const sigma = noiseOf(m, m.specialty === 'longHaul');
  const pending = new Set(airline.mgmt!.proposals.map((p) => p.target));
  const ideas: ChoiceIdea[] = [];
  // Conversions of idle owned passenger aircraft.
  for (const a of Object.values(state.aircraft)) {
    if (a.airlineId !== airline.id || a.status !== 'active' || isFreighter(getAircraftType(a.typeId)) || pairsOfAircraft(state, a.id).length || pending.has(`convert|${a.id}`)) continue;
    const q = conversionQuote(state, a);
    if ('error' in q) continue;
    const sim = copyOf(state);
    const f = sim.aircraft[a.id]!;
    f.typeId = q.programme.to;
    f.seats = 0;
    f.cabin = [];
    const best = freighterPlans(sim, world, sim.airlines[airline.id]!, f, 1)[0];
    if (!best) continue;
    const yearly = best.resultUsd * 0.75 * 52;
    if (yearly * FREIGHT_PLAN.paybackYears < q.costUsd) continue;
    const est = best.resultUsd + gauss(`cv|${a.id}|${state.time}`) * sigma * 0.1 * best.revenueUsd;
    if (est <= 0) continue;
    ideas.push({
      kind: 'convertFreighter',
      target: `convert|${a.id}`,
      params: { registration: a.registration, to: getAircraftType(q.programme.to).name, shop: q.programme.shop, route: `${code(world, stationOf(airline, a))}–${code(world, best.destinationId)}`, months: Math.round(q.waitMonths + q.programme.days / 30) },
      command: { type: 'ConvertAircraft', airlineId: airline.id, payload: { aircraftId: a.id } },
      forecastUsd: Math.round(est),
      actualUsd: Math.round(best.resultUsd),
      memo: { low: Math.round(est - 1.3 * sigma * 0.1 * best.revenueUsd), high: Math.round(est + 1.3 * sigma * 0.1 * best.revenueUsd), cashNowUsd: -q.costUsd, startAt: q.until, facts: { revenueUsd: Math.round(best.revenueUsd) } },
    });
  }
  // A leased freighter: the three cheapest offers of different types, each put at the hub on a copy.
  const seen = new Set<string>();
  const offers = state.market.offers
    .filter((o) => isFreighter(getAircraftType(o.typeId)))
    .sort((x, y) => x.monthlyRent.amount - y.monthlyRent.amount)
    .filter((o) => !seen.has(o.typeId) && seen.add(o.typeId))
    .slice(0, 3);
  for (const o of offers) {
    if (pending.has(`leaseFreighter|${o.id}`)) continue;
    const sim = copyOf(state);
    const id = '__freighter';
    sim.aircraft[id] = { id, typeId: o.typeId, airlineId: airline.id, registration: 'TRIAL', builtYear: o.builtYear, seats: 0, cabin: [], status: 'active', deliveryAt: state.time, locationId: airline.hubId } as Aircraft;
    const best = freighterPlans(sim, world, sim.airlines[airline.id]!, sim.aircraft[id]!, 1)[0];
    if (!best) continue;
    const rentUsd = (o.monthlyRent.amount * usdPerBook(state, o.monthlyRent.currency) * 12) / 52;
    const result = best.resultUsd * 0.75 - rentUsd;
    const est = result + gauss(`lf|${o.id}|${state.time}`) * sigma * 0.1 * best.revenueUsd;
    if (est <= 0) continue;
    ideas.push({
      kind: 'leaseFreighter',
      target: `leaseFreighter|${o.id}`,
      params: { type: getAircraftType(o.typeId).name, built: o.builtYear, route: `${code(world, airline.hubId)}–${code(world, best.destinationId)}`, days: o.deliveryDays },
      command: { type: 'LeaseAircraft', airlineId: airline.id, payload: { offerId: o.id } },
      forecastUsd: Math.round(est),
      actualUsd: Math.round(result),
      memo: { low: Math.round(est - 1.3 * sigma * 0.1 * best.revenueUsd), high: Math.round(est + 1.3 * sigma * 0.1 * best.revenueUsd), cashNowUsd: -Math.round(o.deposit.amount * usdPerBook(state, o.deposit.currency)), startAt: state.time + o.deliveryDays * DAY, facts: { revenueUsd: Math.round(best.revenueUsd), rentWeekUsd: Math.round(rentUsd) } },
    });
  }
  proposeChoice(state, world, airline, 'cargo', m, ideas, true);
}

/** The general sales agent's monthly report when the airline has no head of cargo (24th of the month). */
function agentReport(state: GameState, world: EngineWorld, airline: Airline): void {
  const channel = cargoChannel(state, airline);
  if (channel.kind !== 'gsa') return;
  const last = state.finance[airline.id]?.history.slice(-4) ?? [];
  const revenue = last.reduce((n, w) => n + (w.lines.cargo ?? 0), 0);
  if (revenue <= 0) return;
  // An own department (a 3-star head) reaches more shippers and pays a smaller commission.
  const own = SALES.own.reachBase + 3 * SALES.own.reachPerStar;
  const gainMonth = revenue * (own / channel.reach - 1) + revenue * (own / channel.reach) * (channel.commission - SALES.own.commission);
  const salaryMonth = (SALARY_USD[2] / 12) / usdPerBook(state, airline.currency);
  const pays = gainMonth > salaryMonth;
  postMessage(state, {
    airlineId: airline.id,
    kind: 'cargoAgentReport',
    level: pays ? 'caution' : 'info',
    params: { name: channel.name, revenue: Math.round(revenue), commission: Math.round(revenue * channel.commission), gain: Math.round(gainMonth), salary: Math.round(salaryMonth), currency: airline.currency, pays: pays ? 1 : 0 },
  });
  void world;
}

/** The head of cargo's monthly look at freighters (24th; fleet ideas each quarter), or the agent's report. */
export function cargoFleetReview(state: GameState, world: EngineWorld, airline: Airline): void {
  const m = headsOf(state, airline).cargo;
  if (!m) return agentReport(state, world, airline);
  freighterNetwork(state, world, airline, m);
  if (toDate(state.time).getUTCMonth() % 3 === 0) freighterFleet(state, world, airline, m);
}
