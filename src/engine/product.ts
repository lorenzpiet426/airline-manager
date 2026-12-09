// The head of product (2026-12-08): cabins and on-board product. Once a month they look at each aircraft type the
// airline flies: without standard layouts they propose a few (the cabins that earn most on the routes the type flies
// now, judged with the network department's timetable and the revenue department's fares), and they propose bringing
// non-standard aircraft into a layout — at the next C- or D-check when it is due within about a year (no extra days out
// of service), else now.
import { getAircraftType, isFreighter } from '../data/aircraft';
import { cabinCode, refitQuote, stylesFor, standardCabin, modelCabin, totalSeats, type CabinStyle } from './cabins';
import { effectiveModel, setupOf } from './businessModel';
import { layoutStatus, layoutsOf } from './layouts';
import { dueOf } from './maintenance';
import { gauss, noiseOf, proposeChoice, routeOutlook, type ChoiceIdea } from './managers';
import { pairsOfAircraft } from './schedule';
import type { Aircraft, Airline, CabinLayout, GameState, Manager } from './state';
import { MINUTES_PER_DAY } from './time';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
/** A refit waits for the next heavy check when that is due within this many days. */
const WAIT_FOR_CHECK_DAYS = 400;

/** Weekly result (USD) of the routes a type's aircraft fly, if all of them had this cabin (null: they fly nothing). */
export function cabinScore(state: GameState, world: EngineWorld, fleet: Aircraft[], cabin: CabinLayout | null): number | null {
  const ids = new Set(fleet.map((a) => a.id));
  const routes = new Set(Object.values(state.flights).filter((p) => ids.has(p.aircraftId)).map((p) => p.routeId));
  if (!routes.size) return null;
  const saved = fleet.map((a) => ({ a, cabin: a.cabin, seats: a.seats }));
  if (cabin) for (const a of fleet) {
    a.cabin = cabin;
    a.seats = totalSeats(cabin);
  }
  let sum = 0;
  try {
    for (const id of routes) {
      const r = state.routes[id];
      if (!r || r.charter || r.freight) continue;
      sum += routeOutlook(state, world, r)?.result ?? 0;
    }
  } finally {
    for (const s of saved) {
      s.a.cabin = s.cabin;
      s.a.seats = s.seats;
    }
  }
  return sum;
}

const STYLE_NAME: Record<CabinStyle, string> = { dense: 'High density', single: 'Economy', twoShort: 'Europe', twoLong: 'Long-haul', threeLong: 'Long-haul 3-class', fourLong: 'Long-haul 4-class' };

/** Candidate layouts for a type: the cabins flying now, the type's standard styles and the business model's cabin. */
function candidates(airline: Airline, fleet: Aircraft[]): { name: string; cabin: CabinLayout }[] {
  const type = getAircraftType(fleet[0]!.typeId);
  const out = new Map<string, { name: string; cabin: CabinLayout }>();
  const add = (name: string, cabin: CabinLayout) => {
    const key = JSON.stringify(cabin);
    if (!out.has(key)) out.set(key, { name, cabin });
  };
  const counts = new Map<string, { n: number; cabin: CabinLayout }>();
  for (const a of fleet) {
    const k = JSON.stringify(a.cabin);
    counts.set(k, { n: (counts.get(k)?.n ?? 0) + 1, cabin: a.cabin });
  }
  for (const { cabin } of [...counts.values()].sort((x, y) => y.n - x.n).slice(0, 2)) add(cabinCode(cabin), cabin);
  for (const s of stylesFor(type)) add(STYLE_NAME[s], standardCabin(type, s));
  const setup = setupOf(airline);
  const m = effectiveModel(setup.levers, setup.model);
  const model = m === 'lowcost' || m === 'ultralowcost' ? 'lowcost' : m === 'leisure' ? 'charter' : m === 'regional' ? 'regional' : 'legacy';
  add(STYLE_NAME[model === 'lowcost' ? 'dense' : 'single'], modelCabin(type, model, type.category === 'widebody'));
  return [...out.values()];
}

/** The monthly review of the head of product. */
export function productReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const byType = new Map<string, Aircraft[]>();
  for (const a of Object.values(state.aircraft)) if (a.airlineId === airline.id && a.status === 'active' && !isFreighter(getAircraftType(a.typeId))) (byType.get(a.typeId) ?? byType.set(a.typeId, []).get(a.typeId)!).push(a);
  const sigma = noiseOf(m);
  let refits = 1 + m.skill;
  for (const [typeId, fleet] of byType) {
    const flying = fleet.filter((a) => pairsOfAircraft(state, a.id).length);
    if (!flying.length) continue;
    const type = getAircraftType(typeId);
    const base = cabinScore(state, world, flying, null) ?? 0;
    const layouts = layoutsOf(airline, typeId);
    if (!layouts.length) {
      // Standard layouts: the candidates that earn most on the type's routes (refit costs shown next to them).
      const ideas: ChoiceIdea[] = [];
      for (const c of candidates(airline, flying)) {
        const score = cabinScore(state, world, flying, c.cabin) ?? 0;
        const truth = score - base;
        const est = truth + gauss(`layout|${airline.id}|${typeId}|${c.name}|${state.time}`) * sigma * 0.15 * Math.max(1000, Math.abs(base));
        const refitUsd = fleet.reduce((n, a) => n + refitQuote(type, a.cabin, c.cabin).costUsd, 0);
        ideas.push({
          kind: 'createLayout',
          target: `layout|${typeId}`,
          params: { type: type.name, name: c.name, cabin: cabinCode(c.cabin), aircraft: fleet.length },
          command: { type: 'SetLayout', airlineId: airline.id, payload: { typeId, name: `${type.name} ${c.name}`.slice(0, 30), cabin: c.cabin } },
          forecastUsd: Math.round(est),
          actualUsd: Math.round(truth),
          memo: { low: Math.round(est - sigma * 0.2 * Math.abs(base)), high: Math.round(est + sigma * 0.2 * Math.abs(base)), cashNowUsd: 0, startAt: state.time, facts: { cabin: cabinCode(c.cabin), seats: totalSeats(c.cabin), refitAllUsd: Math.round(refitUsd) } },
        });
      }
      proposeChoice(state, world, airline, 'product', m, ideas, false);
      continue;
    }
    // Aircraft not (yet) in a layout: the best layout for them, at the next heavy check if due within about a year.
    const scores = layouts.map((l) => ({ l, gain: (cabinScore(state, world, flying, l.cabin) ?? base) - base }));
    for (const a of fleet) {
      if (refits <= 0) break;
      const status = layoutStatus(airline, a);
      if (status === 'standard' || a.refitAtCheck) continue;
      const due = dueOf(state, world, a);
      const atCheck = !!due && due.next.due - state.time < WAIT_FOR_CHECK_DAYS * DAY;
      const ideas: ChoiceIdea[] = scores.map(({ l, gain }) => {
        const truth = gain / Math.max(1, flying.length);
        const est = truth + gauss(`refit|${a.id}|${l.id}|${state.time}`) * sigma * 0.15 * Math.max(500, Math.abs(base) / Math.max(1, flying.length));
        const q = refitQuote(type, a.cabin, l.cabin);
        return {
          kind: atCheck ? 'refitAtCheck' : 'refitNow',
          target: `refit|${a.id}`,
          params: { registration: a.registration, layout: l.name, cabin: cabinCode(l.cabin), days: q.days, ...(due ? { due: new Date(Date.UTC(1950, 0, 1) + due.next.due * 60_000).toISOString().slice(0, 10) } : {}) },
          command: { type: 'AssignLayout', airlineId: airline.id, payload: { aircraftId: a.id, layoutId: l.id, when: atCheck ? 'atCheck' : 'now' } },
          forecastUsd: Math.round(est),
          actualUsd: Math.round(truth),
          memo: { low: Math.round(est * 0.6), high: Math.round(est * 1.4), cashNowUsd: atCheck ? 0 : q.costUsd, startAt: atCheck && due ? due.next.due : state.time + (q.days + 1) * DAY, facts: { cabin: cabinCode(l.cabin), seats: totalSeats(l.cabin), refitUsd: q.costUsd, days: atCheck ? 0 : q.days } },
        };
      });
      proposeChoice(state, world, airline, 'product', m, ideas, true);
      refits--;
    }
  }
}
