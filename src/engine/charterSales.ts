// The head of charter and wet-lease sales (2026-12-13). Each week the head looks at the open requests from tour
// operators, groups and other airlines (charter.ts) that the airline hasn't bid for: picks an aircraft and a departure
// time that fit (the same checks as a bid by hand), works out what the flying costs on top of what the airline pays
// anyway (fuel, fees, handling, catering, maintenance, crews per hour; seat blocks: the economy seats they take from
// sale), and offers a few prices around the client's reference price with the chance to win each (rivals bid 90–112 % of
// it, trust counts). Proposed as a choice, or bid alone when allowed. Without a head of charter the head of revenue
// answers one or two requests a week, judging less well.
import { looks } from './teams';
import { leaning } from './directions';
import { BID_STEPS, BID_TIME_STEP, CHARTER, CHARTER_LOOKS, MIN_WIN_CHANCE, STAND_IN_PENALTY } from '../data/charter';
import { PAX_COST_USD } from '../data/fares';
import { bestRival, bidEstimate, checkBid, contractValueUsd, inBook, isAcmi, isCargoKind, operatingDays, trustOf } from './charter';
import { cmiEstimate } from './cargoContracts';
import { stationOf } from './bases';
import { gauss, headsOf, noiseOf, proposeChoice, type ChoiceIdea } from './managers';
import type { Airline, CharterTender, GameState, Manager } from './state';
import { MINUTES_PER_DAY, toDate } from './time';
import { getAircraftType } from '../data/aircraft';
import { typicalRentUsd } from './market';
import { pairsOfAircraft } from './schedule';
import type { EngineWorld } from './world';

const ACMI_IDLE_DAYS = 56;
const DAY = MINUTES_PER_DAY;
const WEEK = 7 * DAY;

/** The head who sells charter flying: the head of charter, else the head of revenue standing in (judging worse). */
export function charterSeller(state: GameState, airline: Airline): { m: Manager; standIn: boolean } | null {
  const h = headsOf(state, airline);
  if (h.charter) return { m: h.charter, standIn: false };
  if (h.revenue) return { m: { ...h.revenue, skill: Math.max(1, h.revenue.skill - STAND_IN_PENALTY) }, standIn: true };
  return null;
}

/** The chance a price wins against 2–4 rival bids (what a sales head can know: the rivals' usual range, not their bids). */
export function winChance(priceShare: number, trust: number): number {
  const [lo, hi] = CHARTER.rivalBid;
  const mine = priceShare * (1 - CHARTER.trustWeight * (trust - 0.5));
  // One rival: price uniform in [lo, hi], trust uniform in [0.45, 0.8]; P(its seen price > mine).
  const N = 24;
  let beat = 0;
  for (let i = 0; i < N; i++) {
    const p = lo + ((i + 0.5) / N) * (hi - lo);
    for (let j = 0; j < N; j++) {
      const tr = 0.45 + ((j + 0.5) / N) * 0.35;
      if (p * (1 - CHARTER.trustWeight * (tr - 0.5)) > mine) beat++;
    }
  }
  const one = beat / (N * N);
  return (one ** 2 + one ** 3 + one ** 4) / 3;
}

interface Fit {
  aircraftId?: string;
  dep?: number;
  /** What one unit costs on top (USD): a round trip, a block hour, or a seat block's round trip. */
  unitCostUsd: number;
  /** Units over the contract (round trips, block hours, or seat-round-trips). */
  units: number;
}

/** The cheapest way to fly a request (aircraft and time), or null when nothing fits. */
function fitFor(state: GameState, world: EngineWorld, airline: Airline, t: CharterTender): Fit | null {
  if (t.kind === 'block') {
    const route = t.routeId ? state.routes[t.routeId] : undefined;
    if (!route || checkBid(state, world, t, { airlineId: airline.id, priceUsd: t.refUsd })) return null;
    // The economy seats the block takes from sale: those that would have sold (last four weeks' load) at the route's yield.
    const hist = state.finance[airline.id]?.history.slice(-4) ?? [];
    let pax = 0, seats = 0, revenue = 0;
    for (const w of hist) {
      const r = w.routes[route.id];
      if (r) { pax += r.pax; seats += r.seats; revenue += r.revenue; }
    }
    const usd = (state.fx.USD ?? 1) / (state.fx[airline.currency] ?? 1);
    const lf = seats > 0 ? pax / seats : 0.75;
    const yieldUsd = pax > 0 ? (revenue / pax) * usd : t.refUsd / 2 / CHARTER.blockFare;
    // On a full route most block seats would have sold anyway; on an empty one hardly any.
    const displaced = Math.min(1, Math.max(0, (lf - 0.5) / 0.4));
    const perSeat = displaced * 2 * yieldUsd + CHARTER.blockFill * 2 * (route.distanceKm > 4000 ? PAX_COST_USD.long : PAX_COST_USD.short);
    return { unitCostUsd: perSeat, units: operatingDays(t.from, t.until, t.days) * t.seats };
  }
  const hoursOf = () => (((t.until - t.from) / DAY) * (t.hoursPerMonth ?? 0) * 12) / 365;
  // Crews, line maintenance and insurance for an integrator's own freighter (CMI, Phase 11.5c): no aircraft of ours.
  if (t.kind === 'cmi') {
    if (checkBid(state, world, t, { airlineId: airline.id, priceUsd: t.refUsd })) return null;
    const est = cmiEstimate(state, world, t);
    return est ? { unitCostUsd: est.costsUsd + est.crewUsd, units: hoursOf() } : null;
  }
  let best: Fit | null = null;
  const fleet = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.seats >= t.seats && !a.spare).sort((a, b) => a.seats - b.seats);
  for (const a of fleet) {
    if (!isAcmi(t.kind) && stationOf(airline, a) !== t.originId) continue;
    const est = bidEstimate(state, world, t, a.id);
    if (!est) continue;
    if (isAcmi(t.kind)) {
      // A whole aircraft for months: only one the network has had no use for (no flights, no plan, here for 8 weeks),
      // and priced to cover what the aircraft itself costs (its rent, or what it would earn leased out) (play-test
      // 2026-12-13: start-ups wet-leased out their new aircraft before the planned routes opened, below their rent).
      if (a.status !== 'active' || a.plan || state.time - a.deliveryAt < ACMI_IDLE_DAYS * DAY || pairsOfAircraft(state, a.id).length) continue;
      if (checkBid(state, world, t, { airlineId: airline.id, aircraftId: a.id, priceUsd: t.refUsd })) continue;
      const year = toDate(state.time).getUTCFullYear();
      const rentUsd = a.lease ? a.lease.monthlyRent.amount * ((state.fx.USD ?? 1) / (state.fx[a.lease.monthlyRent.currency] ?? 1)) : typicalRentUsd(getAircraftType(a.typeId), Math.max(0, year - a.builtYear), year);
      const own = rentUsd / Math.max(50, t.hoursPerMonth ?? 300);
      const fit = { aircraftId: a.id, unitCostUsd: est.costsUsd + est.crewUsd + own, units: hoursOf() };
      if (!best || fit.unitCostUsd < best.unitCostUsd) best = fit;
      continue;
    }
    const [from, to] = t.depWindow ?? [360, 1260];
    for (let dep = Math.ceil(from / BID_TIME_STEP) * BID_TIME_STEP; dep <= to; dep += BID_TIME_STEP) {
      if (checkBid(state, world, t, { airlineId: airline.id, aircraftId: a.id, dep, priceUsd: t.refUsd })) continue;
      const fit = { aircraftId: a.id, dep, unitCostUsd: est.costsUsd + est.crewUsd, units: operatingDays(t.from, t.until, t.days) };
      if (!best || fit.unitCostUsd < best.unitCostUsd) best = fit;
      break;
    }
    if (best) break; // the smallest aircraft that fits is the cheapest
  }
  return best;
}

/**
 * The weekly look at open requests (Mondays): passenger work by the head of charter (or revenue standing in), freighter
 * ACMI and CMI for integrators by the head of cargo (2026-12-13; cargo blocks are bid for by whoever sells the space).
 */
export function charterReview(state: GameState, world: EngineWorld, airline: Airline, cargo = false): void {
  const head = headsOf(state, airline).cargo;
  const seller = cargo ? (head ? { m: head, standIn: false } : null) : charterSeller(state, airline);
  if (!seller || !state.charter) return;
  const { m, standIn } = seller;
  const mg = airline.mgmt!;
  const pending = new Set(mg.proposals.map((p) => p.target));
  const tenders = Object.values(state.charter.tenders)
    .filter((t) => t.airlineId === airline.id && !t.bid && (cargo ? t.kind === 'cargoAcmi' || t.kind === 'cmi' : !isCargoKind(t.kind)) && t.closesAt - state.time > DAY && !pending.has(`charter|${t.id}`) && !mg.reviewed[`charter|${t.id}`])
    .sort((a, b) => a.closesAt - b.closesAt)
    .slice(0, looks(m, standIn ? CHARTER_LOOKS.standIn : CHARTER_LOOKS.base + CHARTER_LOOKS.perStar * m.skill));
  const usdToBook = (usd: number) => inBook(state, airline.id, usd);
  // Forget requests that have been decided.
  for (const k of Object.keys(mg.reviewed)) if (k.startsWith('charter|') && !state.charter.tenders[k.slice(8)]) delete mg.reviewed[k];
  for (const t of tenders) {
    mg.reviewed[`charter|${t.id}`] = state.time;
    const fit = fitFor(state, world, airline, t);
    if (!fit || fit.units <= 0) continue;
    const trust = trustOf(state, airline.id, t.client);
    const match = cargo ? m.specialty === 'longHaul' : (m.specialty === 'acmi') === (t.kind === 'acmi') && !!m.specialty && !standIn;
    const sigma = noiseOf(m, match);
    const weeks = Math.max(1, (t.until - t.from) / WEEK);
    const rival = bestRival(state, t);
    const myTrust = 1 - CHARTER.trustWeight * (trust - 0.5);
    const ideas: ChoiceIdea[] = [];
    for (const [i, share] of BID_STEPS.entries()) {
      const priceUsd = t.refUsd * share;
      const profit = (priceUsd - fit.unitCostUsd) * fit.units;
      if (profit <= 0) continue;
      const chance = winChance(share, trust);
      if (chance < MIN_WIN_CHANCE) continue;
      // The head's reading of the costs and the market is off by their judgement.
      const est = chance * profit * (1 + gauss(`charter|${t.id}|${i}`) * sigma * 0.5);
      if (est <= 0) continue;
      // Told to win business: the chance counts more; told to look at the margin: the profit does (directions, 2026-12-24).
      const lean = leaning(airline, cargo ? 'cargo' : 'charter', 'volume') - leaning(airline, cargo ? 'cargo' : 'charter', 'margin');
      if (lean < 0 && share < 1 - 0.12 * (1 + lean)) continue;
      const won = priceUsd * myTrust < rival.seen;
      const value = contractValueUsd({ ...t, priceUsd });
      ideas.push({
        rank: est * chance ** lean,
        kind: 'charterBid',
        target: `charter|${t.id}`,
        params: {
          kind: t.kind,
          client: t.client,
          who: t.who ?? '',
          origin: world.airportById.get(t.originId)?.iata ?? t.originId,
          destination: t.destinationId ? (world.airportById.get(t.destinationId)?.iata ?? t.destinationId) : '',
          price: Math.round(share * 100),
          chance: Math.round(chance * 100),
          registration: fit.aircraftId ? (state.aircraft[fit.aircraftId]?.registration ?? '') : '',
          standIn: standIn ? 1 : 0,
        },
        command: {
          type: 'BidCharter',
          airlineId: airline.id,
          payload: { tenderId: t.id, ...(fit.aircraftId ? { aircraftId: fit.aircraftId } : {}), ...(fit.dep !== undefined ? { dep: fit.dep } : {}), price: usdToBook(priceUsd) },
        },
        // Per week of the contract, as the head expects it (chance × profit) and as it turns out (won or lost).
        forecastUsd: Math.round(est / weeks),
        actualUsd: Math.round((won ? profit : 0) / weeks),
        memo: {
          low: Math.round((est * (1 - 1.3 * sigma)) / weeks),
          high: Math.round(((profit * Math.min(1, chance + 0.25)) * (1 + 1.3 * sigma * 0.5)) / weeks),
          cashNowUsd: 0,
          startAt: t.from,
          facts: { contractUsd: Math.round(value), profitUsd: Math.round(profit), winChance: `${Math.round(chance * 100)} %` },
        },
      });
    }
    proposeChoice(state, world, airline, cargo ? 'cargo' : standIn ? 'revenue' : 'charter', m, ideas, true);
  }
}
