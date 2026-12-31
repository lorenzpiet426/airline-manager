// The heads look at pilot training (2026-12-31): the head of flight operations at simulators and an own centre (four times
// a year), the head of HR at cadets (March and September) and a pilot school (January).
import { pilotMarket, ratingFamily } from '../data/crews';
import { CADETS, PILOTS_PER_AIRCRAFT, SCHOOL, SIMULATOR, type ClassSize } from '../data/training';
import { crisisFreeze } from './crisis';
import { earning } from './fleetPlanning';
import { gauss, noiseOf, propose, proposeChoice, type ChoiceIdea } from './managers';
import type { Airline, GameState, Manager } from './state';
import { MINUTES_PER_DAY, toDate } from './time';
import {
  cadetsMost, cadetsNow, centreOutlook, centreRefusal, classQuote, familyCategory, planOf, schoolUsd, schoolYear, simReadyAt, simulatorNeeds, simUsd, trainingYear, hourUsd,
  type TrainingPlan,
} from './training';
import { NEED } from '../data/training';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
/** An investment brings at least this share of its price a year, after write-off and interest (as own piers). */
const WORTH_YEAR = 0.03;
const INTEREST = 0.05;

const settled = (state: GameState, airline: Airline): boolean => (state.finance[airline.id]?.history.length ?? 0) >= 26 && earning(state, airline);
const cashUsd = (state: GameState, airline: Airline): number => (airline.cash.amount * (state.fx.USD ?? 1)) / (state.fx[airline.currency] ?? 1);

/** What one more simulator in the running centre brings a year (USD), and its price. */
export function simOutlook(state: GameState, world: EngineWorld, airline: Airline, plan: TrainingPlan, s: { family: string; used?: boolean }): { usd: number; more: number; net: number } {
  const total = (p: TrainingPlan) => {
    const y = trainingYear(state, world, airline, p, 1);
    const pilots = new Map(simulatorNeeds(airline).map((n) => [n.family, n.pilots]));
    return y.net + y.families.reduce((n, f) => n + (pilots.get(f.family) ?? 0) * NEED.ratingsPerPilot * NEED.rating * f.cover * hourUsd(f.family, state.time), 0);
  };
  const usd = simUsd(s.family, s.used, state.time);
  const more = total({ ...plan, sims: [...plan.sims, s] }) - total(plan);
  return { usd, more, net: more - usd / (s.used ? SIMULATOR.used.lifeYears : SIMULATOR.lifeYears) - (usd / 2) * INTEREST };
}

export function simulatorReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  if (crisisFreeze(airline) || centreRefusal(state, airline) || !settled(state, airline)) return;
  const needs = simulatorNeeds(airline).slice(0, 3);
  if (!needs.length) return;
  const cash = cashUsd(state, airline);
  const estimate = (key: string, net: number, size: number) => net + gauss(`${key}|${state.time}|${m.id}`) * noiseOf(m) * 0.5 * Math.max(Math.abs(net), size * 0.1);
  const ideas: ChoiceIdea[] = [];
  const t = airline.training;
  if (!t?.centre) {
    const [a, b] = needs;
    const mixes: TrainingPlan['sims'][] = [];
    for (const used of [false, true]) {
      const u = used ? { used } : {};
      mixes.push([{ family: a!.family, ...u }], [{ family: a!.family, ...u }, { family: a!.family, ...u }]);
      if (b) mixes.push([{ family: a!.family, ...u }, { family: b.family, ...u }]);
    }
    for (const sims of mixes) {
      const plan: TrainingPlan = { airportId: airline.hubId, bays: 2, sims, others: true, hourPrice: 'usual' };
      const o = centreOutlook(state, world, airline, plan);
      if (cash < o.quote.usd * 3) continue;
      const est = estimate(sims.map((s) => `${s.family}${s.used ? 'u' : ''}`).join('+'), o.net, o.quote.usd);
      if (est < o.quote.usd * WORTH_YEAR) continue;
      ideas.push({
        kind: 'trainingCentre',
        target: 'training|centre',
        params: { airport: world.airportById.get(airline.hubId)?.iata ?? airline.hubId, a: sims[0]!.family, b: sims[1]?.family ?? '', used: sims[0]!.used ? 1 : 0, cost: Math.round(o.quote.usd), at: o.quote.readyAt },
        command: { type: 'BuildTraining', airlineId: airline.id, payload: { airportId: airline.hubId, bays: 2, sims } },
        forecastUsd: Math.round(est / 52),
        actualUsd: Math.round(o.net / 52),
        memo: { low: Math.round((est * 0.5) / 52), high: Math.round((est * 1.5) / 52), cashNowUsd: Math.round(o.quote.now), startAt: o.quote.readyAt, facts: { ownHours: Math.round(o.year.families.reduce((n, f) => n + f.own + f.group, 0)), soldHours: Math.round(o.year.families.reduce((n, f) => n + f.others, 0)) } },
      });
    }
  } else {
    const plan = planOf(airline);
    if (!plan || t.sims.length >= t.centre.bays) return;
    // Simulators on their way count as there.
    const all = { ...plan, sims: t.sims };
    for (const n of needs)
      for (const used of [false, true]) {
        const s = { family: n.family, ...(used ? { used } : {}) };
        const o = simOutlook(state, world, airline, all, s);
        if (cash < o.usd * 3) continue;
        const est = estimate(`${n.family}${used}`, o.net, o.usd);
        if (est < o.usd * WORTH_YEAR) continue;
        const at = simReadyAt(airline, used, state.time);
        ideas.push({
          kind: 'simulator',
          target: 'training|simulator',
          params: { family: n.family, used: used ? 1 : 0, cost: Math.round(o.usd), at },
          command: { type: 'BuySimulator', airlineId: airline.id, payload: s },
          forecastUsd: Math.round(est / 52),
          actualUsd: Math.round(o.net / 52),
          memo: { low: Math.round((est * 0.5) / 52), high: Math.round((est * 1.5) / 52), cashNowUsd: Math.round(o.usd * 0.3), startAt: at, facts: {} },
        });
      }
  }
  ideas.sort((x, y) => (y.forecastUsd ?? 0) - (x.forecastUsd ?? 0));
  if (ideas.length) proposeChoice(state, world, airline, 'flightops', m, ideas.slice(0, 3), true);
}

/** First officers of a family an airline will need in about two years beyond those there and in class: people who leave,
 * upgrades to captain and aircraft on order. */
export function cadetsWanted(state: GameState, airline: Airline): { family: string; count: number } | null {
  const horizon = state.time + (CADETS.months + 8) * 30.4 * DAY;
  let best: { family: string; count: number } | null = null;
  for (const n of simulatorNeeds(airline)) {
    const coming = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'delivering' && ratingFamily(a.typeId) === n.family && a.deliveryAt > state.time + 270 * DAY && a.deliveryAt <= horizon && !a.plan?.replaces).length;
    const inClass = (airline.training?.classes ?? []).reduce((k, c) => k + (c.family === n.family ? c.count : 0), 0);
    // About 6 % leave a year; the class covers a year of that.
    const count = Math.round(n.pilots * 0.06 + coming * PILOTS_PER_AIRCRAFT[familyCategory(n.family)] - inClass);
    if (count > 0 && (!best || count > best.count)) best = { family: n.family, count };
  }
  return best;
}

export function cadetReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  if (crisisFreeze(airline) || !settled(state, airline)) return;
  const year = toDate(state.time).getUTCFullYear();
  if (toDate(state.time).getUTCMonth() === 0) {
    if (centreRefusal(state, airline) || airline.training?.school) return;
    const y = schoolYear(state, airline, undefined, 1);
    const usd = schoolUsd(state.time);
    const net = y.net - usd / SCHOOL.lifeYears - (usd / 2) * INTEREST;
    const est = net + gauss(`school|${state.time}|${m.id}`) * noiseOf(m) * 0.5 * Math.max(Math.abs(net), usd * 0.1);
    if (est < usd * WORTH_YEAR || cashUsd(state, airline) < usd * 3) return;
    propose(state, world, airline, 'hr', {
      kind: 'pilotSchool',
      target: 'training|school',
      params: { cost: Math.round(usd), cadets: Math.round(y.cadets), students: Math.round(y.students) },
      command: { type: 'OpenSchool', airlineId: airline.id, payload: {} },
      forecastUsd: Math.round(est / 52),
      actualUsd: Math.round(net / 52),
    });
    return;
  }
  // Only while pilots are scarce: otherwise the job market has plenty, and cheaper ones.
  if (pilotMarket(year) >= 1) return;
  const want = cadetsWanted(state, airline);
  if (!want || want.count < 10) return;
  const size: ClassSize = want.count >= 40 ? 48 : want.count >= 20 ? 24 : 12;
  if (cadetsNow(airline) + size > cadetsMost(airline)) return;
  // The airline pays more the harder pilots are to find.
  const pay = pilotMarket(year) < 0.65 ? 'airline' : 'half';
  const q = classQuote(state, airline, size, pay);
  if (cashUsd(state, airline) < q.total * 5) return;
  propose(state, world, airline, 'hr', {
    kind: 'cadetClass',
    target: 'training|cadets',
    params: { count: size, family: want.family, pay, cost: Math.round(q.total), at: q.readyAt, need: want.count },
    command: { type: 'StartClass', airlineId: airline.id, payload: { station: airline.hubId, family: want.family, size, pay } },
    forecastUsd: null,
    actualUsd: null,
  });
}
