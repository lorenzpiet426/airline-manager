// Asking the managers about the player's own idea (2026-12-13, owner: "I also want to be able to suggest things, like
// buying aircraft, and then my managers give me info on why or why not"). The idea goes to the head who would plan it
// (fleet for an aircraft, network for a route); they answer with a memo like their own proposals — what it would do
// and earn, a verdict with the reasons, each department's part, the other heads' views and better alternatives they
// see — and the player carries it out (or one of the alternatives) from the inbox, or leaves it.
import { clonePlain } from './clone';
import type { Department } from '../data/managers';
import { stationOf } from './bases';
import { applyCommand, draftRoute, type Command } from './commands';
import { opinionsOn } from './committee';
import { competitorsOn } from './economics';
import { askAircraft, type AircraftIdea, type AskAnswer } from './fleetPlanning';
import { distanceKm } from './geo';
import { ensureMgmt, freeHours, headsOf, newRouteSpecs, destinationContext, planDestination, plannedValue, tryCommand, type ChoiceIdea, type DestinationContext, type DestinationPlan } from './managers';
import { getAircraftType, isFreighter } from '../data/aircraft';
import { crewShortWithin } from './crews';
import { rightsAllow } from './trafficRights';
import { closureAt } from './worldEvents';
import type { Airline, AskReason, GameState, Manager, Proposal, ProposalOption } from './state';
import { dayCount } from './timetable';
import { daysText, hhmm } from './networkPlanning';
import type { EngineWorld } from './world';

export interface RouteIdea {
  destinationId: string;
  originId?: string;
  aircraftId?: string;
}
export type AskIdea = ({ kind: 'aircraft' } & AircraftIdea) | ({ kind: 'route' } & RouteIdea);

const DAY = 24 * 60;
/** How long the answer stays in the inbox. */
const ASK_DAYS = 42;
/** Answers kept at most (older ones go). */
const ASK_MAX = 3;

/** Without a head the department's staff answer, with a rough judgement (two stars). */
const staff = (dept: Department): Manager => ({ id: `staff|${dept}`, dept, name: '', skill: 2, experience: 5, specialty: null, salaryUsd: 0 });

/** The route as a proposal option for one destination plan (null when no timetable fits). */
function routeIdea(state: GameState, world: EngineWorld, airline: Airline, m: Manager, ctx: DestinationContext, best: DestinationPlan): { idea: ChoiceIdea; truth: number; crewsShort: boolean; error?: string } | null {
  const { a, origin } = ctx;
  const code = (id: string) => world.airportById.get(id)?.iata ?? id;
  const season = best.season ? { kind: best.season } : undefined;
  let command: Command;
  let freq = best.freq;
  let planned = null as ReturnType<typeof newRouteSpecs>;
  if (state.options.scheduling === 'detailed') {
    planned = newRouteSpecs(state, world, { ...draftRoute(airline.id, origin, best.d), ...(season ? { season } : {}) }, a, best.freq, m, best.fare, true);
    if (!planned) return null;
    freq = planned.reduce((n, sp) => n + dayCount(sp.days), 0);
    command = { type: 'OpenRoute', airlineId: airline.id, payload: { destinationId: best.d.id, originId: origin.id, aircraftId: a.id, frequency: freq, fareFactor: best.fare, flights: planned, ...(season ? { season } : {}) } };
  } else command = { type: 'OpenRoute', airlineId: airline.id, payload: { destinationId: best.d.id, originId: origin.id, aircraftId: a.id, frequency: freq, fareFactor: best.fare, ...(season ? { season } : {}) } };
  // Tried on a copy: slots, curfews, rights and the timetable must work; it gives the true effect.
  const { bookings, ops, ...rest } = state;
  const sim = { ...clonePlain(rest), bookings, ops } as GameState;
  const r = applyCommand(sim, world, command);
  const simRoute = r.ok && r.id ? sim.routes[r.id] : undefined;
  // The year's value of the flights really planned (as the head of network counts it, 2026-12-17).
  const value = simRoute ? plannedValue(sim, world, ctx, simRoute, best, freq) : null;
  const truth = value?.truth ?? best.w.result;
  const est = value?.est ?? best.est;
  const spread = value?.spread ?? 1.3 * ctx.sigma * 0.12 * best.w.revenue;
  const name = `${code(origin.id)}–${code(best.d.id)}${best.season ? (best.season === 'summer' ? ' ☀' : ' ❄') : ''}`;
  const rivals = competitorsOn(world, origin, best.d, undefined, state.ai)?.length ?? 0;
  return {
    truth,
    crewsShort: r.ok && crewShortWithin(sim, world, airline.id, 2 * DAY) > crewShortWithin(state, world, airline.id, 2 * DAY),
    ...(r.ok ? {} : { error: r.error }),
    idea: {
      kind: 'openRoute',
      target: `open|${a.id}`,
      params: { route: name, frequency: freq, registration: a.registration, ...(best.season ? { season: best.season } : {}) },
      command,
      forecastUsd: Math.round(est),
      actualUsd: Math.round(truth),
      ...(planned ? { changes: planned.map((sp) => ({ route: name, flight: `${airline.iata} …`, before: '', after: `${hhmm(sp.dep)} ${daysText(sp.days)} ${a.registration}` })) } : {}),
      memo: {
        low: Math.round(est - spread),
        high: Math.round(est + spread),
        cashNowUsd: 0,
        startAt: state.time + DAY,
        facts: { ...(best.season ? { season: best.season } : {}), distanceKm: Math.round(best.km), frequency: freq, fare: `${Math.round(best.fare * 100)} %`, rivals, loadFactor: `${Math.round(best.w.loadFactor * 100)} %`, marketPax: Math.round(best.w.demand) },
      },
    },
  };
}

/**
 * The head of network on a route the player has in mind: which aircraft would fly it (the one named, or of each type at
 * the station that can reach it the one that earns most), the best timetable, frequency and entry fare they find, what it
 * would earn over a year after crews, the rivals, rights, slots and crews — and up to two destinations they think would
 * pay more for the same aircraft.
 */
export function askRoute(state: GameState, world: EngineWorld, airline: Airline, m: Manager, idea: RouteIdea): AskAnswer {
  const originId = idea.originId ?? airline.hubId;
  const origin = world.airportById.get(originId);
  const d = world.airportById.get(idea.destinationId);
  if (!origin || !d || d.id === origin.id) return { error: 'airportUnknown', ideas: [] };
  if (Object.values(state.routes).some((r) => r.airlineId === airline.id && r.originId === originId && r.destinationId === d.id && !r.charter && !r.freight)) return { error: 'routeExists', ideas: [] };
  const km = distanceKm(origin, d);
  const reasons: AskReason[] = [];
  const fits = (id: string) => {
    const t = getAircraftType(state.aircraft[id]!.typeId);
    return t.rangeKm * 0.9 >= km && t.takeoffM <= d.longestRunwayM && t.takeoffM <= origin.longestRunwayM;
  };
  const candidates = Object.values(state.aircraft)
    .filter((a) => a.airlineId === airline.id && a.status === 'active' && !a.spare && !isFreighter(getAircraftType(a.typeId)) && stationOf(airline, a) === originId && (!idea.aircraftId || a.id === idea.aircraftId))
    .map((a) => ({ a, f: freeHours(state, a) }));
  // The aircraft: the one named, or — of each type and cabin at the station that can fly it — the one with the most free
  // hours, tried on the route; the head takes the one that earns most (not just the emptiest: a 777 with free hours is no
  // aircraft for a 1,400 km route).
  let a = idea.aircraftId ? candidates[0]?.a : undefined;
  let chosen: { ctx: DestinationContext; v: ReturnType<typeof planDestination> } | null = null;
  if (!idea.aircraftId) {
    const byKind = new Map<string, (typeof candidates)[number]>();
    for (const x of candidates.filter((c) => fits(c.a.id))) {
      const k = `${x.a.typeId}|${x.a.seats}`;
      const cur = byKind.get(k);
      if (!cur || Math.max(x.f.summer, x.f.winter) > Math.max(cur.f.summer, cur.f.winter)) byKind.set(k, x);
    }
    for (const x of [...byKind.values()].slice(0, 6)) {
      const ctx = destinationContext(state, world, airline, m, x.a, x.f);
      const v = planDestination(state, world, airline, ctx, d, km);
      if (v.best && (!chosen || v.best.est > chosen.v.best!.est)) chosen = { ctx, v };
    }
    a = chosen?.ctx.a ?? candidates.filter((x) => fits(x.a.id))[0]?.a;
  }
  if (!a) {
    // No aircraft for it: none that could reach it, or none with hours free.
    const reaches = Object.values(state.aircraft).filter((x) => x.airlineId === airline.id && !isFreighter(getAircraftType(x.typeId))).some((x) => fits(x.id));
    return { error: reaches ? 'noFreeAircraft' : 'noAircraftReaches', ideas: [] };
  }
  const type = getAircraftType(a.typeId);
  if (type.rangeKm * 0.9 < km) reasons.push({ key: 'routeRange', tone: 'bad', params: { km: Math.round(km), range: type.rangeKm, registration: a.registration } });
  if (type.takeoffM > d.longestRunwayM) reasons.push({ key: 'runway', tone: 'bad', params: { airport: d.iata ?? d.id, need: type.takeoffM, have: d.longestRunwayM } });
  if (!rightsAllow(state, world, airline, origin, d)) reasons.push({ key: 'rights', tone: 'bad', params: { airport: d.iata ?? d.id } });
  if (closureAt(state, d, state.time, origin).share >= 0.5 || closureAt(state, origin, state.time, d).share >= 0.5) reasons.push({ key: 'closed', tone: 'bad', params: { airport: d.iata ?? d.id } });
  const ctx = chosen?.ctx ?? destinationContext(state, world, airline, m, a, freeHours(state, a));
  const v = chosen?.v ?? planDestination(state, world, airline, ctx, d, km);
  // Not enough free hours on it for three round trips a week.
  if (!v.best) return { ideas: [], error: 'noHours' };
  const mine = routeIdea(state, world, airline, m, ctx, v.best);
  if (!mine) return { error: 'noTimetable', ideas: [] };
  const est = v.best.est;
  reasons.unshift({ key: est > 0.02 * v.best.w.revenue ? 'routePays' : est > 0 ? 'paysLittle' : 'routeLoses', tone: est > 0.02 * v.best.w.revenue ? 'good' : 'bad', params: { usd: Math.round(Math.abs(est)) } });
  reasons.push({ key: 'routePlan', tone: 'info', params: { registration: a.registration, frequency: Number(mine.idea.params.frequency), fare: Math.round(v.best.fare * 100), load: Math.round(v.best.w.loadFactor * 100), ...(v.best.season ? { season: v.best.season } : {}) } });
  const rivals = Number(mine.idea.memo.facts.rivals ?? 0);
  reasons.push({ key: rivals ? 'rivals' : 'noRivals', tone: rivals ? 'info' : 'good', params: { count: rivals } });
  if (mine.crewsShort) reasons.push({ key: 'crewsShort', tone: 'bad', params: { registration: a.registration } });
  if (mine.error) reasons.push({ key: 'cannot', tone: 'bad', params: { error: mine.error } });
  const bad = reasons.filter((r) => r.tone === 'bad' && r.key !== 'paysLittle').length;
  const verdict = est > 0.02 * v.best.w.revenue && !bad ? 'go' : est > 0 && bad <= 1 ? 'doubt' : 'against';
  const answer: AskAnswer = { ideas: [{ ...mine.idea, reasons, verdict }] };
  // Better destinations for the same aircraft: the biggest markets and busiest real routes from the station it can reach.
  const real = world.realAirlines;
  const served = new Set(Object.values(state.routes).filter((r) => r.airlineId === airline.id && r.originId === originId).map((r) => r.destinationId));
  const reach = [...world.airportById.values()]
    .filter((x) => x.id !== originId && x.id !== d.id && !served.has(x.id) && (x.size === 'large' || x.size === 'medium') && x.longestRunwayM >= type.takeoffM)
    .map((x) => ({ x, km: distanceKm(origin, x) }))
    .filter((y) => y.km >= 300 && y.km <= type.rangeKm * 0.9 && rightsAllow(state, world, airline, origin, y.x));
  const pool = [...new Set([...[...reach].sort((p, q) => q.x.marketPop - p.x.marketPop).slice(0, 8), ...(real ? [...reach].map((y) => ({ y, pax: real.observedWeeklyPax(originId, y.x.id) ?? 0 })).filter((z) => z.pax > 0).sort((p, q) => q.pax - p.pax).slice(0, 8).map((z) => z.y) : [])])];
  const better = pool
    .map((y) => planDestination(state, world, airline, ctx, y.x, y.km).best)
    .filter((b): b is DestinationPlan => !!b && b.est > Math.max(est, 0) + Math.max(1000, 0.1 * Math.abs(est)))
    .sort((p, q) => q.est - p.est);
  for (const b of better) {
    if (answer.ideas.length >= 3) break;
    const alt = routeIdea(state, world, airline, m, ctx, b);
    if (!alt || alt.error) continue;
    answer.ideas.push({ ...alt.idea, reasons: [{ key: 'better', tone: 'good', params: { usd: Math.round(b.est - est) } }], verdict: 'go' });
  }
  if (answer.ideas.length > 1) reasons.push({ key: 'alternatives', tone: 'info', params: { count: answer.ideas.length - 1 } });
  return answer;
}

/** Puts the heads' answer to the player's idea at the top of the inbox. */
export function askManagers(state: GameState, world: EngineWorld, airlineId: string, idea: AskIdea): { error: string } | { id: string } {
  const airline = state.airlines[airlineId];
  if (!airline) return { error: 'airlineUnknown' };
  if (!airline.mgmt) ensureMgmt(state, world);
  const mg = airline.mgmt!;
  const dept: Department = idea.kind === 'aircraft' ? 'fleet' : 'network';
  const m = headsOf(state, airline)[dept] ?? staff(dept);
  const answer = idea.kind === 'aircraft' ? askAircraft(state, world, airline, m, idea) : askRoute(state, world, airline, m, idea);
  if (!answer.ideas.length) return { error: answer.error ?? 'nothingToAsk' };
  const id = `P${state.nextId++}`;
  const options: ProposalOption[] = answer.ideas.map((x, i) => {
    const r = tryCommand(state, world, x.command);
    const o: ProposalOption = {
      id: String.fromCharCode(97 + i),
      kind: x.kind,
      params: { ...x.params, asked: 1, ...(i === 0 ? { yours: 1 } : {}) },
      command: x.command,
      forecastUsd: x.forecastUsd,
      actualUsd: x.actualUsd,
      memo: x.memo,
      verdict: r.ok ? x.verdict : 'against',
      reasons: r.ok ? x.reasons : [...x.reasons, { key: 'cannot', tone: 'bad', params: { error: r.error } }],
      ...(x.changes ? { changes: x.changes } : {}),
      ...(x.parts ? { parts: x.parts } : {}),
      ...(r.ok ? {} : { unavailable: r.error }),
    };
    const views = opinionsOn(state, world, airline, dept, x.command, `${id}${o.id}`);
    if (views.length) o.opinions = views;
    return o;
  });
  const first = options[0]!;
  const p: Proposal = {
    id,
    dept,
    kind: first.kind,
    params: { ...first.params, ...(m.id.startsWith('staff|') ? { staff: 1 } : {}) },
    target: `ask|${id}`,
    command: first.command,
    forecastUsd: first.forecastUsd,
    actualUsd: first.actualUsd,
    at: state.time,
    expiresAt: state.time + ASK_DAYS * DAY,
    advice: false,
    options,
    exclusive: true,
    asked: true,
    ...(first.parts ? { parts: first.parts } : {}),
  };
  const asked = mg.proposals.filter((x) => x.asked);
  if (asked.length >= ASK_MAX) {
    const drop = new Set(asked.slice(0, asked.length - ASK_MAX + 1).map((x) => x.id));
    mg.proposals = mg.proposals.filter((x) => !drop.has(x.id));
  }
  mg.proposals.unshift(p);
  return { id };
}
