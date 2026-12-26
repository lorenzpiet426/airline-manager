// The head of product's look at the cabin crews (2026-12-26): how many look after a class (one or two products a quarter),
// service training (each February) and the uniform (each September).
import { UNIFORM, TRAININGS, type UniformDesign, type UniformTier } from '../data/crewService';
import { uniformQuote } from './crewService';
import { gauss, noiseOf, proposeChoice, type ChoiceIdea } from './managers';
import { crewEffect, productEffects } from './productEffects';
import { partKey, settled } from './productMemory';
import { journey, productsOf } from './products';
import type { Airline, GameState, Manager } from './state';
import { looks } from './teams';
import { MINUTES_PER_DAY, toDate } from './time';
import type { EngineWorld } from './world';

const MIN_WEEK_USD = 800;
/** Share of the weekly revenue a training programme must add. */
const TRAINING_MIN_SHARE = 0.0008;
const DESIGNER_PEOPLE = 1500;
const YEAR = 365 * MINUTES_PER_DAY;

/** Revenue in an average week of the last month (USD). */
function weekRevenueUsd(state: GameState, airline: Airline): number {
  const weeks = (state.finance[airline.id]?.history ?? []).slice(-4);
  return weeks.length ? ((weeks.reduce((n, w) => n + w.lines.revenue, 0) / weeks.length) * (state.fx.USD ?? 1)) / (state.fx[airline.currency] ?? 1) : 0;
}

/** More or fewer crew for one product, where the guests' answer pays for it. */
export function careReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const products = productsOf(state, airline).filter((v) => v.routes.length && v.pax > 0);
  if (!products.length) return;
  const mg = airline.mgmt!;
  const ideas: ChoiceIdea[] = [];
  for (let i = 0; i < Math.min(products.length, looks(m, 2)); i++) {
    const turn = (mg.reviewed.care ?? 0) % products.length;
    mg.reviewed.care = turn + 1;
    const v = products[turn]!;
    const c = journey(state, world, airline, v, false)?.steps.find((s) => s.id === 'crew')?.choices[0];
    if (!c) continue;
    if (settled(airline, partKey(v.id, c.part), state.time)) continue;
    const at = c.options.findIndex((o) => o.value === c.now);
    // Business and first class guests pay for being looked after: never fewer crew than usual there.
    const ok = (k: number) => c.options[k] && !(k < at && c.options[k]!.value === 'lean' && (v.cls === 'J' || v.cls === 'F'));
    const by = productEffects(state, world, airline.id, v.id, c.part, [at - 1, at + 1].filter(ok).map((k) => c.options[k]!.value));
    const [to, truth] = Object.entries(by).sort((a, b) => b[1] - a[1])[0] ?? [];
    if (!to || truth === undefined) continue;
    const est = truth + gauss(`care|${airline.id}|${v.id}|${to}|${state.time}`) * noiseOf(m) * 0.15 * Math.max(3000, Math.abs(truth));
    if (est < MIN_WEEK_USD) continue;
    ideas.push({
      kind: 'crewCare',
      target: `care|${v.id}`,
      params: { cls: v.cls, ...(v.name ? { name: v.name } : {}), scope: v.scope ?? 'near', from: c.now, to },
      command: { type: 'SetProductPart', airlineId: airline.id, payload: { productId: v.id, part: c.part, value: to } },
      forecastUsd: Math.round(est),
      actualUsd: truth,
      memo: { low: Math.round(est * 0.5), high: Math.round(est * 1.5), cashNowUsd: 0, startAt: state.time, facts: { flownOn: v.routes.length } },
    });
  }
  if (ideas.length) proposeChoice(state, world, airline, 'product', m, ideas, false);
}

/** Once a year: more or less service training. */
export function trainingReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  if (toDate(state.time).getUTCMonth() !== 1 || !airline.crew) return;
  if (settled(airline, 'training', state.time, 104)) return;
  const now = airline.crewTraining?.level ?? 'usual';
  // A new programme for every crew has to be worth the trouble.
  const least = Math.max(MIN_WEEK_USD, TRAINING_MIN_SHARE * weekRevenueUsd(state, airline));
  const ideas: ChoiceIdea[] = [];
  for (const level of TRAININGS) {
    if (level === now) continue;
    const truth = crewEffect(state, world, airline.id, { training: level });
    const est = truth + gauss(`training|${airline.id}|${level}|${state.time}`) * noiseOf(m) * 0.2 * Math.max(2000, Math.abs(truth));
    if (est < least) continue;
    ideas.push({
      kind: 'crewTraining',
      target: 'crewTraining',
      params: { from: now, to: level },
      command: { type: 'SetCrewTraining', airlineId: airline.id, payload: { level } },
      forecastUsd: Math.round(est),
      actualUsd: truth,
      memo: { low: Math.round(est * 0.5), high: Math.round(est * 1.5), cashNowUsd: 0, startAt: state.time, facts: {} },
    });
  }
  ideas.sort((a, b) => (b.forecastUsd ?? 0) - (a.forecastUsd ?? 0));
  if (ideas.length) proposeChoice(state, world, airline, 'product', m, ideas.slice(0, 1), true);
}

/** Once a year: a new uniform when today's is at least nine years old (or nobody remembers), and it pays over ten years. */
export function uniformReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  if (toDate(state.time).getUTCMonth() !== 8 || airline.uniformNext || !airline.crew) return;
  if (airline.uniform && state.time - airline.uniform.since < 9 * YEAR) return;
  const rate = (state.fx[airline.currency] ?? 1) / (state.fx.USD ?? 1);
  const ideas: ChoiceIdea[] = [];
  for (const tier of ['ready', 'tailored', 'designer'] as UniformTier[]) {
    const d: UniformDesign = { style: airline.uniform?.style ?? 'modern', colour: airline.uniform?.colour ?? 'livery', tier };
    const q = uniformQuote(state, airline, d, true);
    // Fashion houses design for big airlines.
    if (tier === 'designer' && q.people < DESIGNER_PEOPLE) continue;
    const cost = q.startUsd + q.clothesUsd * (1 + UNIFORM.trouble.tested * UNIFORM.troubleCost);
    const truth = Math.round(crewEffect(state, world, airline.id, { uniform: d }) - cost / 520);
    const est = truth + gauss(`uniform|${airline.id}|${tier}|${state.time}`) * noiseOf(m) * 0.2 * Math.max(2000, Math.abs(truth));
    if (est < MIN_WEEK_USD || cost * rate > airline.cash.amount * 0.1) continue;
    ideas.push({
      kind: 'newUniform',
      target: 'newUniform',
      params: { tier, people: q.people },
      command: { type: 'OrderUniform', airlineId: airline.id, payload: { ...d, tested: true } },
      forecastUsd: Math.round(est),
      actualUsd: truth,
      memo: { low: Math.round(est * 0.4), high: Math.round(est * 1.6), cashNowUsd: -q.startUsd, startAt: q.launchAt, facts: { clothesUsd: q.clothesUsd } },
    });
  }
  ideas.sort((a, b) => (b.forecastUsd ?? 0) - (a.forecastUsd ?? 0));
  if (ideas.length) proposeChoice(state, world, airline, 'product', m, ideas, true);
}
