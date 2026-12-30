// Fleet planning: the head of fleet proposes aircraft to lease, buy or order — for growth, resizing and renewal.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import { getAircraftType } from '../data/aircraft';
import type { Airport, Country } from '../data/types';
import { advance } from './advance';
import { economyCabin } from './cabins';
import { applyCommand } from './commands';
import { addCandidate } from './managers';
import { ensureCrew } from './crews';
import { earning, mayGrow, plannedArrival } from './fleetPlanning';
import { auctionFleet } from './auctions';
import { createGame } from './game';
import { buildRealAirlines } from './realAirlines';
import { pairsOfAircraft } from './schedule';
import type { Department } from '../data/managers';
import { pnlCosts, type Aircraft, type GameState } from './state';
import { simTime } from './time';
import { DAYS_ALL } from './timetable';
import { startModel } from './businessModel';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);

/** A startup with one aircraft flying Vienna–Palma (an established route) and a head of fleet. */
function airline(typeId: string, seats: number, builtYear: number, deps: number[], owned = false, fare = 0.9, dest = 'LEPA') {
  const state = createGame({ seed: 5, startYear: 2026, startTime: simTime(2026, 5, 4), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
  const r = applyCommand(state, world, {
    type: 'FoundAirline',
    payload: { name: 'Test Air', iata: 'T7', icao: 'TST', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' },
  });
  const airlineId = (r as { id: string }).id;
  // Austrian as a partner: Vienna's home rival doesn't fight the test airline (with it, few new routes from Vienna pay
  // for another aircraft — realistic, but these tests are about how fleet planning works).
  partnerWithAustrian(state, airlineId);
  const type = getAircraftType(typeId);
  state.aircraft.T1 = {
    id: 'T1', typeId, airlineId, registration: 'OE-LT1', builtYear, seats, cabin: economyCabin(type, seats), status: 'active', deliveryAt: 0, locationId: 'LOWW',
    ...(owned
      ? { owned: { price: 40_000_000, boughtAt: 0, residual: 4_000_000, writtenOffAt: simTime(2026, 1, 1) } }
      : { lease: { lessor: 'AerCap', monthlyRent: { amount: 330_000, currency: 'USD' }, deposit: { amount: 660_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 2000 * 24 * 60 } }),
  };
  delete state.airlines[airlineId]!.crew;
  const open = applyCommand(state, world, {
    type: 'OpenRoute',
    airlineId,
    payload: { destinationId: dest, aircraftId: '', frequency: 0, fareFactor: fare, flights: deps.map((dep) => ({ aircraftId: 'T1', dep, days: DAYS_ALL, groundMin: 40 })) },
  });
  expect(open.ok).toBe(true);
  state.routes[Object.keys(state.routes)[0]!]!.openedAt = 0;
  advance(state, world, state.time + 24 * 60);
  return { state, airlineId, mg: () => state.airlines[airlineId]!.mgmt! };
}

/** An own alliance with Austrian Airlines (a codeshare with the home rival would end, 2026-12-23): a partner
 * neither follows the test airline's fares nor adds flights. */
function partnerWithAustrian(state: GameState, airlineId: string) {
  const a = state.airlines[airlineId]!;
  a.ownAlliance = { name: 'Test Alliance', founded: state.time, members: [{ id: 'AUA', since: state.time }] };
  a.partners = ['AUA'];
}

function hire(state: GameState, airlineId: string, dept: Department, skill: number) {
  const mg = state.airlines[airlineId]!.mgmt!;
  const c = mg.candidates.find((x) => x.dept === dept) ?? addCandidate(state, world, state.airlines[airlineId]!, dept);
  c.skill = skill;
  expect(applyCommand(state, world, { type: 'HireManager', airlineId, payload: { candidateId: c.id } }).ok).toBe(true);
}

describe('fleet planning (head of fleet)', () => {
  it('a busy fleet: a joint plan for another aircraft (routes, fares, cabin, crews); its routes open on arrival', () => {
    const { state, airlineId, mg } = airline('A20N', 180, 2018, [6 * 60, 12 * 60, 18 * 60]);
    hire(state, airlineId, 'fleet', 4);
    hire(state, airlineId, 'network', 4);
    // Heads add aircraft only while the airline makes money (the last eight weeks): made profitable for the test.
    advance(state, world, simTime(2026, 7, 1));
    for (const w of state.finance[airlineId]!.history.slice(-8)) w.lines.revenue += 1_000_000;
    advance(state, world, simTime(2026, 7, 3));
    // Full routes may also bring a proposal for more flights on them (2026-12-10: rivals' overflow fills them); the
    // aircraft for new routes is the one looked at here.
    const p = mg().proposals.find((x) => x.kind === 'acquire' && x.params.reason === 'newRoute');
    expect(p).toBeDefined();
    // A startup with a weak rating: leases, or used aircraft paid from plenty of own cash — no factory orders. Forecasts
    // are after crews, rent or ownership, and head office.
    const hows = (p!.options ?? [p!]).map((o) => String(o.params.how));
    expect(hows.every((h) => h === 'lease' || h === 'buy' || h === 'auction')).toBe(true);
    expect(p!.actualUsd!).toBeGreaterThan(0);
    // The review is reported on the Management screen.
    expect(mg().fleetReport!.needs).toBeGreaterThan(0);
    expect(mg().fleetReport!.proposed).toBeGreaterThan(0);
    // Fleet proposals wait at least six weeks for an answer.
    expect(p!.expiresAt - p!.at).toBeGreaterThanOrEqual(42 * 24 * 60);
    // A joint plan (2026-12-09): each department's part travels with the aircraft.
    const parts = (p!.options?.[0] ?? p!).parts ?? [];
    expect(parts.map((x) => x.dept)).toEqual(expect.arrayContaining(['network', 'revenue', 'product', 'flightops']));
    expect(parts.find((x) => x.dept === 'network')?.key).toBe('routes');
    expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId, payload: { id: p!.id } }).ok).toBe(true);
    const a = Object.values(state.aircraft).find((x) => x.plan)!;
    expect(a.plan!.reason).toBe('newRoute');
    expect(a.plan!.destinations!.length).toBeGreaterThan(0);
    advance(state, world, a.deliveryAt + 2 * 24 * 60);
    // Approved together: its routes open on arrival (or as soon as its crews or the traffic rights are there) without a
    // second proposal.
    const flying = () => Object.values(state.flights).some((f) => f.aircraftId === a.id);
    expect(flying() || state.messages.some((m) => m.kind === 'planWaitsCrews' || m.kind === 'planWaitsRights')).toBe(true);
    for (let w = 0; w < 12 && !flying(); w++) advance(state, world, state.time + 7 * 24 * 60);
    expect(flying()).toBe(true);
  }, slow(300_000));

  it('an aircraft at auction: the head proposes a limit, a won one arrives with its plan (2026-12-30)', () => {
    const { state, airlineId, mg } = airline('A20N', 180, 2018, [6 * 60, 12 * 60, 18 * 60]);
    hire(state, airlineId, 'fleet', 4);
    advance(state, world, simTime(2026, 7, 1));
    for (const w of state.finance[airlineId]!.history.slice(-8)) w.lines.revenue += 1_000_000;
    // Nothing else on the market: only an auction.
    state.market.auctions = [];
    auctionFleet(state, { id: 'gone', name: 'Gone Air' }, [['A20N', 2017, 8]], 'failed');
    const lot = state.market.auctions[0]!;
    lot.floorUsd /= lot.count;
    lot.count = 1;
    state.market.auctions = [lot];
    state.market.offers = [];
    state.market.sales = [];
    advance(state, world, simTime(2026, 7, 3));
    const p = mg().proposals.find((x) => x.kind === 'acquire');
    expect(p).toBeDefined();
    const o = p!.options?.find((x) => x.params.how === 'auction');
    expect((o ?? p!).params.how).toBe('auction');
    expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId, payload: { id: p!.id, ...(o ? { optionId: o.id } : {}) } }).ok).toBe(true);
    const bid = state.market.auctions!.find((l) => l.id === lot.id)!.bid!;
    expect(bid.plan).toBeDefined();
    // High enough to win in any case.
    bid.usd *= 1.6;
    advance(state, world, lot.closesAt + 24 * 60);
    const a = Object.values(state.aircraft).find((x) => x.plan)!;
    expect(a.typeId).toBe('A20N');
    expect(a.owned).toBeDefined();
    expect(state.messages.some((m) => m.kind === 'auctionWon')).toBe(true);
  }, slow(300_000));

  it('a young airline may grow while only its head office makes the loss, not when its flights lose money or the cash runs out', () => {
    const { state, airlineId } = airline('A20N', 180, 2018, [6 * 60, 12 * 60, 18 * 60]);
    advance(state, world, simTime(2026, 7, 1));
    const a = state.airlines[airlineId]!;
    // Eight weeks with a result of `share` of the head office: 0 = the flights pay for themselves only.
    const weeks = (share: number) => {
      for (const w of state.finance[airlineId]!.history) {
        w.lines.interest = 0;
        w.lines.overhead = 100_000;
        w.lines.revenue += (share - 1) * 100_000 - (w.lines.revenue - pnlCosts(w.lines));
      }
    };
    weeks(0.9);
    expect(earning(state, a)).toBe(false);
    expect(mayGrow(state, a)).toBe(true);
    // Not on interest: the start capital in the bank says nothing about the flights.
    weeks(-0.5);
    for (const w of state.finance[airlineId]!.history) w.lines.interest = -140_000;
    expect(mayGrow(state, a)).toBe(false);
    weeks(-0.5);
    expect(mayGrow(state, a)).toBe(false);
    weeks(0.9);
    a.cash.amount = 300_000;
    expect(mayGrow(state, a)).toBe(false);
  });

  it('too big for its route: a smaller aircraft takes over all its flights and the old one leaves the fleet', () => {
    const { state, airlineId, mg } = airline('A320', 170, 2001, [6 * 60, 12 * 60], true, 1);
    hire(state, airlineId, 'fleet', 4);
    advance(state, world, simTime(2026, 6, 12));
    const p = mg().proposals.find((x) => x.kind === 'acquire' && (x.params.reason === 'smaller' || x.params.reason === 'renewal'));
    expect(p).toBeDefined();
    expect(p!.params.registration).toBe('OE-LT1');
    // The option arriving first (the head may well prefer a factory order years away; what this test checks is the
    // handover), or another one if that aircraft was taken by another airline in the meantime (offerGone).
    const tries = [...(p!.options ?? [])].sort((x, y) => x.memo.startAt - y.memo.startAt).map((o) => o.id);
    if (!tries.length) tries.push(undefined as never);
    expect(tries.some((optionId) => applyCommand(state, world, { type: 'ApproveProposal', airlineId, payload: { id: p!.id, ...(optionId ? { optionId } : {}) } }).ok)).toBe(true);
    const next = Object.values(state.aircraft).find((x) => x.plan?.replaces === 'T1')!;
    expect(next).toBeDefined();
    const flights = pairsOfAircraft(state, 'T1').length;
    advance(state, world, next.deliveryAt + 2 * 24 * 60);
    expect(state.messages.some((m) => m.kind === 'replacementDone')).toBe(true);
    expect(pairsOfAircraft(state, next.id).length).toBe(flights);
    expect(state.aircraft.T1?.airlineId === airlineId && state.aircraft.T1.status === 'active').toBe(false);
  }, slow(300_000));

  it('a replacement of another type waits for its crews: the old aircraft keeps flying meanwhile (2026-12-24)', () => {
    const { state, airlineId } = airline('A320', 170, 2001, [6 * 60, 12 * 60], true, 1);
    ensureCrew(state, world);
    expect(state.airlines[airlineId]!.crew!.stations.LOWW!.pilots.A320!.captains).toBeGreaterThan(0);
    const flights = pairsOfAircraft(state, 'T1').length;
    const next: Aircraft = (state.aircraft.T2 = { ...structuredClone(state.aircraft.T1!), id: 'T2', typeId: 'E195', registration: 'OE-LT2', builtYear: 2015, seats: 118, cabin: economyCabin(getAircraftType('E195'), 118), plan: { reason: 'renewal', station: 'LOWW', replaces: 'T1' } });
    plannedArrival(state, world, next);
    expect(state.messages.some((m) => m.kind === 'replacementWaits')).toBe(true);
    expect(pairsOfAircraft(state, 'T1').length).toBe(flights);
    expect(next.plan?.retryAt).toBeGreaterThan(state.time);
    // At the latest after three months it takes over.
    state.time = next.plan!.waitUntil! + 24 * 60;
    plannedArrival(state, world, next);
    expect(pairsOfAircraft(state, 'T2').length).toBe(flights);
    expect(next.plan).toBeUndefined();
  }, slow(60_000));

  it('an old aircraft on lease: no three-year extensions, only a year at a time in its last months', () => {
    const { state, airlineId, mg } = airline('A320', 170, 2005, [6 * 60, 12 * 60], false, 1, 'LEBL');
    hire(state, airlineId, 'fleet', 4);
    state.aircraft.T1!.lease!.endAt = simTime(2027, 2, 20);
    const extension = () => [...mg().proposals, ...mg().decisions].filter((x) => x.kind === 'extendLease');
    advance(state, world, simTime(2026, 7, 12));
    expect(extension()).toEqual([]);
    advance(state, world, simTime(2026, 12, 12));
    expect(extension().length).toBeGreaterThan(0);
    expect(extension()[0]!.params.years).toBe(1);
  }, slow(300_000));

  it('without a head of fleet nothing is proposed; with cash below the reserve nothing that needs cash', () => {
    const { state, airlineId, mg } = airline('A20N', 180, 2018, [6 * 60, 12 * 60, 18 * 60]);
    advance(state, world, simTime(2026, 6, 12));
    expect(mg().proposals.some((x) => x.kind === 'acquire')).toBe(false);
    hire(state, airlineId, 'fleet', 4);
    state.airlines[airlineId]!.cash.amount = 100_000;
    advance(state, world, simTime(2026, 7, 12));
    expect(mg().proposals.some((x) => x.kind === 'acquire')).toBe(false);
  }, slow(300_000));

  it('fleet plan order: firm aircraft with what they replace, purchase options to firm up or let lapse', () => {
    const { state, airlineId } = airline('A20N', 180, 2018, [6 * 60, 12 * 60, 18 * 60]);
    const a = () => state.airlines[airlineId]!;
    const r = applyCommand(state, world, {
      type: 'OrderFleet',
      airlineId,
      payload: { typeId: 'A20N', cabin: 'single', firm: 2, options: 2, plans: [{ reason: 'renewal', station: 'LOWW', replaces: 'T1' }, null] },
    });
    expect(r.ok).toBe(true);
    const ordered = Object.values(state.aircraft).filter((x) => x.order).sort((x, y) => x.deliveryAt - y.deliveryAt);
    expect(ordered.length).toBe(2);
    expect(ordered[0]!.plan?.replaces).toBe('T1');
    expect(ordered[1]!.plan).toBeUndefined();
    // Two options at the same (volume) price, later delivery positions, deadlines 18 months before.
    const opts = a().purchaseOptions!;
    expect(opts.length).toBe(2);
    expect(opts[0]!.priceUsd).toBe(ordered[0]!.order!.priceUsd);
    expect(opts[0]!.slotAt).toBeGreaterThan(ordered[1]!.deliveryAt);
    // Firming one up orders it at the agreed price (the fee counts as its deposit).
    expect(applyCommand(state, world, { type: 'ExerciseOption', airlineId, payload: { optionId: opts[0]!.id } }).ok).toBe(true);
    const firmed = Object.values(state.aircraft).filter((x) => x.order).sort((x, y) => x.deliveryAt - y.deliveryAt);
    expect(firmed.length).toBe(3);
    expect(firmed[2]!.order!.priceUsd).toBe(opts[0]!.priceUsd);
    expect(a().purchaseOptions!.length).toBe(1);
    // The other lapses at its deadline.
    const last = a().purchaseOptions![0]!;
    // No board here: this small loss-making airline's would dismiss the CEO before the deadline, years away.
    state.options.sandbox = true;
    advance(state, world, last.deadline + 2 * 24 * 60);
    expect(a().purchaseOptions!.length).toBe(0);
    expect(state.messages.some((m) => m.kind === 'optionLapsed')).toBe(true);
  }, slow(480_000));

  it('several old aircraft of a kind: the head proposes a fleet plan order as a choice of types', () => {
    // City routes: holiday routes such as Palma carry few business travellers since 2026-12-22, and renewing an old
    // aircraft there pays a little less (leisure airlines keep old aircraft longer).
    const { state, airlineId, mg } = airline('A320', 170, 2003, [6 * 60, 12 * 60], true, 1, 'LEBL');
    const type = getAircraftType('A320');
    // Three more old A320s, each with its own route.
    for (const [id, dest] of [['T2', 'LEMD'], ['T3', 'LIRF'], ['T4', 'LFPG']] as const) {
      state.aircraft[id] = {
        id, typeId: 'A320', airlineId, registration: `OE-L${id}`, builtYear: 2003, seats: 170, cabin: economyCabin(type, 170), status: 'active', deliveryAt: 0, locationId: 'LOWW',
        owned: { price: 40_000_000, boughtAt: 0, residual: 4_000_000, writtenOffAt: simTime(2026, 1, 1) },
      };
      expect(applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: dest, aircraftId: '', frequency: 0, fareFactor: 1, flights: [{ aircraftId: id, dep: 7 * 60, days: DAYS_ALL, groundMin: 45 }] } }).ok).toBe(true);
    }
    hire(state, airlineId, 'fleet', 5);
    // Owned old aircraft: a credit rating good enough to order (a new airline's own rating would only allow leases).
    state.airlines[airlineId]!.parentRating = 'A';
    // The fleet review on the 2nd of the month, before the management meeting.
    advance(state, world, simTime(2026, 6, 3));
    const p = mg().proposals.find((x) => x.kind === 'fleetOrder');
    expect(p).toBeDefined();
    expect(p!.exclusive || !p!.options).toBeTruthy();
    const o = p!.options?.[0] ?? { command: p!.command, memo: null };
    const cmd = o.command as { type: string; payload: { firm: number; options: number; plans: unknown[] } };
    expect(cmd.type).toBe('OrderFleet');
    expect(cmd.payload.firm).toBeGreaterThanOrEqual(3);
    expect(cmd.payload.plans.length).toBe(cmd.payload.firm);
  }, slow(300_000));

  it("a new airline: the founders' start-up plans wait in the inbox; the plan taken opens its routes when the aircraft arrive", () => {
    const state = createGame({ seed: 4, startYear: 2026, startTime: simTime(2026, 3, 2), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' }, world);
    const r = applyCommand(state, world, {
      type: 'FoundAirline',
      payload: { name: 'Test Air', iata: 'T7', icao: 'TST', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 75_000_000, controller: 'human' },
    });
    const airlineId = (r as { id: string }).id;
    const mg = state.airlines[airlineId]!.mgmt!;
    // As above: with a codeshare with Austrian, the founders plan again the next day.
    partnerWithAustrian(state, airlineId);
    mg.proposals = mg.proposals.filter((x) => x.kind !== 'startupPlan');
    mg.reviewed.startup = -Infinity;
    advance(state, world, state.time + 24 * 60);
    const p = mg.proposals.find((x) => x.kind === 'startupPlan')!;
    expect(p).toBeDefined();
    // Several different plans to choose one from, each with its routes, cash and lease-or-buy costs over the years.
    expect(p.options!.length).toBeGreaterThanOrEqual(2);
    expect(p.exclusive).toBe(true);
    // A plan spreads its aircraft over several routes at sensible frequencies (not one route at the most it can fly);
    // how many aircraft earn their keep depends on the market and the pilots that can be found in time.
    const items = p.options!.flatMap((x) => (x.command as { payload: { items: { plan: { destinations: string[]; frequencies?: number[] } }[] } }).payload.items);
    expect(items.every((i) => i.plan.frequencies?.length === i.plan.destinations.length)).toBe(true);
    expect(items.some((i) => i.plan.destinations.length >= 2)).toBe(true);
    const o = p.options![0]!;
    expect(String(o.memo.facts.routes)).toContain('VIE–');
    expect(Number(o.memo.facts.cost10yUsd)).toBeGreaterThan(Number(o.memo.facts.cost5yUsd));
    expect(Number(o.memo.facts.cashAfterUsd)).toBeGreaterThan(0);
    expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId, payload: { id: p.id, optionId: o.id } }).ok).toBe(true);
    const planned = Object.values(state.aircraft).filter((a) => a.airlineId === airlineId);
    expect(planned.length).toBe(Number(o.memo.facts.count));
    expect(planned.every((a) => a.plan?.reason === 'startup' && a.plan.destinations!.length > 0)).toBe(true);
    // Once they have arrived and their crews are there (up to six weeks after arrival, see CREW_GRACE_DAYS), their routes fly.
    advance(state, world, Math.max(...planned.map((a) => a.deliveryAt)) + 50 * 24 * 60);
    expect(state.messages.some((m) => m.kind === 'planRoutesOpened')).toBe(true);
    expect(Object.values(state.routes).filter((x) => x.airlineId === airlineId).length).toBeGreaterThan(0);
    // No more start-up plans once the airline has aircraft.
    expect(mg.proposals.some((x) => x.kind === 'startupPlan')).toBe(false);
  }, slow(300_000));

  it('a profitable airline with busy aircraft gets a growth fleet plan (firm aircraft + options) to choose a type for', () => {
    const { state, airlineId, mg } = airline('A20N', 180, 2018, [6 * 60, 12 * 60, 18 * 60]);
    const type = getAircraftType('A20N');
    state.aircraft.T2 = {
      id: 'T2', typeId: 'A20N', airlineId, registration: 'OE-LT2', builtYear: 2018, seats: 180, cabin: economyCabin(type, 180), status: 'active', deliveryAt: 0, locationId: 'LOWW',
      lease: { lessor: 'AerCap', monthlyRent: { amount: 330_000, currency: 'USD' }, deposit: { amount: 660_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 2000 * 24 * 60 },
    };
    expect(applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: 'LEBL', aircraftId: '', frequency: 0, fareFactor: 0.9, flights: [6 * 60, 12 * 60, 18 * 60].map((dep) => ({ aircraftId: 'T2', dep, days: DAYS_ALL, groundMin: 40 })) } }).ok).toBe(true);
    for (const r of Object.values(state.routes)) r.openedAt = 0;
    state.airlines[airlineId]!.parentRating = 'A';
    // A low-cost airline (crews paid less and flying more): its new routes pay for new aircraft, a network airline's at
    // Vienna don't (2026-12-08, crews costed as the accounts pay them).
    startModel(state.airlines[airlineId]!, 'lowcost');
    advance(state, world, simTime(2026, 8, 1));
    // Twelve good weeks (made profitable for the test: a young airline's first weeks rarely are); the head looks at
    // growth on the 2nd.
    for (const w of state.finance[airlineId]!.history.slice(-12)) w.lines.revenue += 1_000_000;
    hire(state, airlineId, 'fleet', 5);
    advance(state, world, simTime(2026, 8, 3));
    // The head looks at growth (twice a year per category). Whether brand-new aircraft pay for the extra routes depends on
    // the market: at Vienna, next to Austrian, a used lease for one more route usually beats a factory order
    // (2026-12-08 calibration). A growth order, when proposed, is firm aircraft plus options for growth.
    expect(Object.keys(mg().reviewed)).toContain('growthplan|narrowbody');
    expect(mg().proposals.some((x) => x.kind === 'growthOrder' || x.kind === 'acquire')).toBe(true);
    const p = mg().proposals.find((x) => x.kind === 'growthOrder');
    if (p) {
      const cmd = (p.options?.[0] ?? p).command as { type: string; payload: { firm: number; options: number; plans: { reason: string }[] } };
      expect(cmd.type).toBe('OrderFleet');
      expect(cmd.payload.firm).toBeGreaterThanOrEqual(2);
      expect(cmd.payload.plans.every((x) => x.reason === 'growth')).toBe(true);
    }
  }, slow(300_000));
});
