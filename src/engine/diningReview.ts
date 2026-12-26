// The head of product's look at food, drink and the cabin's look (2026-12-26): drinks, menus and service of a few products
// in turn, the caterer's contract before it ends, and once a year new covers or coloured light for the fleet.
import { LIGHT, type CabinLook, COVER } from '../data/cabinLook';
import { CATERING, catererById } from '../data/dining';
import { lookFleet, lookOf } from './cabinLook';
import { catererOffer, caterersFor, cateringWeekUsd } from './catering';
import { gauss, noiseOf, proposeChoice, type ChoiceIdea } from './managers';
import { productKind } from './onboard';
import { catererEffects, lookEffect, productEffects } from './productEffects';
import { partKey, settled } from './productMemory';
import { journey, productsOf } from './products';
import type { Airline, GameState, Manager } from './state';
import { looks } from './teams';
import { MINUTES_PER_DAY, toDate, yearOf } from './time';
import type { EngineWorld } from './world';

const MIN_WEEK_USD = 500;

/** Drinks, menu or service of a few standard and own products a month, the best change of each. */
export function diningReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const products = productsOf(state, airline).filter((v) => v.routes.length && v.pax > 0);
  if (!products.length) return;
  const mg = airline.mgmt!;
  const sigma = noiseOf(m);
  const ideas: ChoiceIdea[] = [];
  const rounds = Math.min(products.length, looks(m, 1 + Math.floor(m.skill / 2)));
  for (let i = 0; i < rounds; i++) {
    const turn = (mg.reviewed.dining ?? 0) % products.length;
    mg.reviewed.dining = turn + 1;
    const v = products[turn]!;
    let best: ChoiceIdea | null = null;
    for (const c of journey(state, world, airline, v, false)?.steps.find((s) => s.id === 'food')?.choices ?? []) {
      if (c.locked || (c.part.part !== 'drinks' && c.part.part !== 'menu' && c.part.part !== 'style')) continue;
      if (settled(airline, partKey(v.id, c.part), state.time)) continue;
      const at = c.options.findIndex((o) => o.value === c.now);
      const usual = c.options.findIndex((o) => o.value === c.typical);
      // One step at a time, and on long flights, in business and first not below what guests expect (see serviceReview).
      const near = [at - 1, at + 1].filter((k) => c.options[k] && !(k < at && k < usual && (v.scope === 'long' || v.cls === 'J' || v.cls === 'F'))).map((k) => c.options[k]!.value);
      const by = productEffects(state, world, airline.id, v.id, c.part, near);
      for (const [to, truth] of Object.entries(by)) {
        const est = truth + gauss(`dining|${airline.id}|${v.id}|${c.part.part}|${to}|${state.time}`) * sigma * 0.15 * Math.max(2000, Math.abs(truth));
        if (est < MIN_WEEK_USD || (best && est <= (best.forecastUsd ?? 0))) continue;
        best = {
          kind: 'diningChange',
          target: `dining|${v.id}|${c.part.part}`,
          params: { part: c.part.part, cls: v.cls, ...(v.name ? { name: v.name } : {}), scope: v.scope ?? 'near', ...(c.part.part === 'drinks' ? { band: c.part.band } : {}), from: c.now, to },
          command: { type: 'SetProductPart', airlineId: airline.id, payload: { productId: v.id, part: c.part, value: to } },
          forecastUsd: Math.round(est),
          actualUsd: truth,
          memo: { low: Math.round(est * 0.6), high: Math.round(est * 1.4), cashNowUsd: 0, startAt: state.time, facts: { flownOn: v.routes.length } },
        };
      }
    }
    if (best) ideas.push(best);
  }
  if (ideas.length) proposeChoice(state, world, airline, 'product', m, ideas, false);
}

/** A tender: when the contract runs out within nine months, or once a year for airlines without one that spend enough. */
export function catererReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  if (airline.cateringNext) return;
  const now = airline.catering;
  const week = cateringWeekUsd(state, airline);
  if (now ? now.until - state.time > CATERING.tenderMonths * 30 * MINUTES_PER_DAY : week < 40_000 || toDate(state.time).getUTCMonth() !== 2) return;
  const sigma = noiseOf(m);
  const years = 5;
  const kitchens = caterersFor(state, world, airline);
  const by = catererEffects(state, world, airline.id, kitchens, years);
  const ideas: ChoiceIdea[] = [];
  for (const c of kitchens) {
    const truth = by[c.id];
    if (truth === undefined) continue;
    const o = catererOffer(state, airline, c, years, false);
    const once = o.changeUsd / (years * 52);
    const est = truth - once + gauss(`caterer|${airline.id}|${c.id}|${state.time}`) * sigma * 0.1 * Math.max(2000, week * 0.05);
    // With a contract running out, somebody has to cook: the best three; else only what pays.
    if (!now && est < MIN_WEEK_USD * 2) continue;
    ideas.push({
      kind: 'catererTender',
      target: 'catererTender',
      params: { caterer: c.name, years, ...(now ? { now: catererById.get(now.id)?.name ?? now.id } : {}), renew: now?.id === c.id ? 1 : 0 },
      command: { type: 'SignCaterer', airlineId: airline.id, payload: { caterer: c.id, years } },
      forecastUsd: Math.round(est),
      actualUsd: Math.round(truth - once),
      memo: { low: Math.round(est - week * 0.03), high: Math.round(est + week * 0.03), cashNowUsd: o.changeUsd, startAt: o.startAt, facts: { cateringYearUsd: Math.round(week * 52), pricePct: Math.round(o.price * 100) } },
    });
  }
  ideas.sort((a, b) => (b.forecastUsd ?? 0) - (a.forecastUsd ?? 0));
  if (ideas.length) proposeChoice(state, world, airline, 'product', m, ideas.slice(0, 3), true);
}

/** Once a year (November): coloured light or other covers for the fleet, when they pay for themselves within six years. */
export function lookReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  if (toDate(state.time).getUTCMonth() !== 10) return;
  const y = yearOf(state.time);
  const fleet = lookFleet(state, airline);
  if (!fleet.length || (airline.cabinLook && state.time - airline.cabinLook.since < 3 * 365 * MINUTES_PER_DAY)) return;
  const kind = productKind(airline);
  const first = lookOf(fleet[0]!, kind, y);
  const theme = airline.cabinLook?.theme ?? first.theme;
  const designs: CabinLook[] = [];
  for (const cover of ['fabric', 'leather', 'light'] as const) for (const light of ['white', 'mood'] as const) if (COVER[cover].from <= y && (light === 'white' || y >= LIGHT.moodFrom)) designs.push({ cover, light, theme });
  const sigma = noiseOf(m);
  const ideas: ChoiceIdea[] = [];
  for (const look of designs) {
    const e = lookEffect(state, world, airline.id, look);
    if (!e || e.costUsd <= 0) continue;
    const truth = e.weekUsd - e.costUsd / (6 * 52);
    const est = truth + gauss(`look|${airline.id}|${look.cover}|${look.light}|${state.time}`) * sigma * 0.2 * Math.max(1000, Math.abs(e.weekUsd));
    const rate = (state.fx[airline.currency] ?? 1) / (state.fx.USD ?? 1);
    if (est < MIN_WEEK_USD || e.costUsd * rate > airline.cash.amount * 0.15) continue;
    ideas.push({
      kind: 'cabinLook',
      target: 'cabinLook',
      params: { cover: look.cover, light: look.light, aircraft: fleet.length },
      command: { type: 'SetCabinLook', airlineId: airline.id, payload: { look } },
      forecastUsd: Math.round(est),
      actualUsd: Math.round(truth),
      memo: { low: Math.round(est * 0.6), high: Math.round(est * 1.4), cashNowUsd: 0, startAt: state.time, facts: { fitAllUsd: e.costUsd } },
    });
  }
  ideas.sort((a, b) => (b.forecastUsd ?? 0) - (a.forecastUsd ?? 0));
  if (ideas.length) proposeChoice(state, world, airline, 'product', m, ideas.slice(0, 2), true);
}
