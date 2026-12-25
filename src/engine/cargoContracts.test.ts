// Phase 11.5c: cargo contracts (hard blocks for forwarders, freighter ACMI and CMI for integrators).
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
import { cargoBlockOn, routeCargo } from './cargo';
import { cargoAcmiRefUsd, cargoBlockRefUsd, cmiRefUsd, outboundSpace } from './cargoContracts';
import { ensureCharter, trustOf } from './charter';
import { applyCommand } from './commands';
import { crewNeeds } from './crews';
import { createGame } from './game';
import { planFor } from './operations';
import { buildRealAirlines } from './realAirlines';
import type { CharterTender, GameState } from './state';
import { simTime } from './time';
import { DAYS_ALL } from './timetable';
import { conditionsOf } from './worldEvents';
import { buildEngineWorld } from './world';
import { grantRights } from '../testing/rights';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const DAY = 1440;
const A333 = getAircraftType('A333');

function startup(time = simTime(2027, 3, 1)) {
  const state = createGame({ seed: 11, startYear: 2026, startTime: time, timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
  const r = applyCommand(state, world, {
    type: 'FoundAirline',
    payload: { name: 'Danube Freight', iata: 'D8', icao: 'DNF', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' },
  }) as { ok: true; id: string };
  grantRights(state, r.id, [['AT', 'AE']]);
  return { state, airlineId: r.id };
}

function addAircraft(state: GameState, airlineId: string, id: string, typeId: string) {
  const type = getAircraftType(typeId);
  const seats = type.payloadT !== undefined ? 0 : type.seats.typical;
  state.aircraft[id] = {
    id, typeId, airlineId, registration: `OE-${id}`, builtYear: 2016, seats, cabin: seats ? economyCabin(type, seats) : [], status: 'active', deliveryAt: state.time, locationId: 'LOWW',
    lease: { lessor: 'AerCap', monthlyRent: { amount: 400_000, currency: 'USD' }, deposit: { amount: 800_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 1e7 },
  };
}

function tender(state: GameState, airlineId: string, t: Partial<CharterTender> & Pick<CharterTender, 'kind'>): CharterTender {
  const ch = ensureCharter(state);
  const full: CharterTender = {
    id: `CTC${Object.keys(ch.tenders).length}`, client: 'fwd:kn', who: 'Kuehne+Nagel', airlineId, originId: 'LOWW', days: DAYS_ALL,
    from: state.time + 5 * DAY, until: state.time + 5 * DAY + 8 * 7 * DAY, seats: 0, refUsd: 1, closesAt: state.time + 3 * DAY, ...t,
  };
  ch.tenders[full.id] = full;
  return full;
}
const bid = (state: GameState, airlineId: string, tenderId: string, priceUsd: number, aircraftId?: string) =>
  applyCommand(state, world, { type: 'BidCharter', airlineId, payload: { tenderId, price: (priceUsd * state.fx[state.airlines[airlineId]!.currency]!) / state.fx.USD!, ...(aircraftId ? { aircraftId } : {}) } });

describe('cargo contracts (11.5c)', () => {
  it('prices: block rates below the market, freighter ACMI and CMI per block hour like the market', () => {
    const { state, airlineId } = startup();
    const airline = state.airlines[airlineId]!;
    addAircraft(state, airlineId, 'W1', 'A333');
    const opened = applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: 'OMDB', aircraftId: '', frequency: 0, fareFactor: 1, flights: [{ aircraftId: 'W1', dep: 780, days: DAYS_ALL, groundMin: 120 }] } });
    expect(opened).toMatchObject({ ok: true });
    const route = Object.values(state.routes).find((r) => r.airlineId === airlineId)!;
    const space = outboundSpace(state, route);
    // An A330-300's hold on a 6-hour flight: about 12–22 tonnes of freight besides the bags.
    expect(space.perFlight).toBeGreaterThan(8);
    expect(space.perFlight).toBeLessThan(25);
    expect(space.perWeek).toBe(7);
    const rate = cargoBlockRefUsd(state, world, route, state.time);
    // Europe–Gulf air freight 2024–26: about US$ 1.5–3.5/kg open market; blocks a little less.
    expect(rate).toBeGreaterThan(0.9);
    expect(rate).toBeLessThan(3.5);
    // Freighter ACMI (737-800BCF ≈ US$ 2,000–3,500, 777F ≈ US$ 5,000–9,000 a block hour) and CMI (a fraction of it).
    const narrow = cargoAcmiRefUsd(state, world, airline, false, world.airportById.get('EDDP')!, state.time);
    const wide = cargoAcmiRefUsd(state, world, airline, true, world.airportById.get('EDDP')!, state.time);
    expect(narrow).toBeGreaterThan(1_500);
    expect(narrow).toBeLessThan(4_000);
    expect(wide).toBeGreaterThan(narrow * 1.4);
    const cmi = cmiRefUsd(state, world, airline, 'B77L-F', state.time);
    expect(cmi).toBeGreaterThan(600);
    expect(cmi).toBeLessThan(wide * 0.6);
    void A333;
  });

  it('a hard block: won, paid for every flight, taken out of the space sold freely; closing the route breaks it', { timeout: slow(120_000) }, () => {
    const { state, airlineId } = startup();
    delete state.airlines[airlineId]!.crew;
    addAircraft(state, airlineId, 'W1', 'A333');
    applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: 'OMDB', aircraftId: '', frequency: 0, fareFactor: 1, flights: [{ aircraftId: 'W1', dep: 780, days: DAYS_ALL, groundMin: 120 }] } });
    const route = Object.values(state.routes).find((r) => r.airlineId === airlineId)!;
    const t = tender(state, airlineId, { kind: 'cargoBlock', destinationId: 'OMDB', routeId: route.id, tonnes: 4, perWeek: 7, refUsd: 2 });
    // Too big a block is refused.
    const tooBig = tender(state, airlineId, { kind: 'cargoBlock', destinationId: 'OMDB', routeId: route.id, tonnes: 40, perWeek: 7, refUsd: 2 });
    expect(bid(state, airlineId, tooBig.id, 1.8)).toMatchObject({ ok: false, error: 'blockTooBig' });
    expect(bid(state, airlineId, t.id, 1.6).ok).toBe(true);
    // Before it starts: the whole hold is sold freely.
    const plan = planFor(state, world, route, state.time, true)!;
    const before = routeCargo(state, world, state.airlines[airlineId]!, route, plan.flights!, conditionsOf(state, world))!;
    expect(before[0].block).toBeUndefined();
    advance(state, world, state.time + 4 * DAY);
    const contract = Object.values(state.charter!.contracts).find((c) => c.kind === 'cargoBlock')!;
    expect(contract).toBeDefined();
    expect(contract.tonnes).toBe(4);
    advance(state, world, contract.from + 15 * DAY);
    expect(contract.status).toBe('live');
    expect(cargoBlockOn(state, route.id, state.time).tonnes).toBe(4);
    // 14 days flown: paid 4 t × 1,000 × US$ 1.60 a flight.
    expect(contract.flown).toBeGreaterThanOrEqual(13);
    const perFlight = (4 * 1000 * 1.6 * state.fx[state.airlines[airlineId]!.currency]!) / state.fx.USD!;
    expect(contract.revenue / contract.flown).toBeCloseTo(perFlight, -1);
    const after = routeCargo(state, world, state.airlines[airlineId]!, route, plan.flights!, conditionsOf(state, world))!;
    expect(after[0].block).toBeCloseTo(28, 5);
    expect(after[0].capacity).toBeCloseTo(before[0].capacity - 28, 5);
    expect(after[1].block).toBeUndefined();
    expect(trustOf(state, airlineId, 'fwd:kn')).toBeGreaterThan(0.5);
    // Closing the route breaks the contract (fee, trust).
    applyCommand(state, world, { type: 'CloseRoute', airlineId, payload: { routeId: route.id } });
    advance(state, world, state.time + 2 * DAY);
    expect(contract.status).toBe('broken');
    expect(contract.penalties).toBeGreaterThan(0);
    expect(trustOf(state, airlineId, 'fwd:kn')).toBeLessThan(0.5);
  });

  it('freighter ACMI for an integrator: only a freighter of the size asked for, paid per guaranteed hour', { timeout: slow(120_000) }, () => {
    const { state, airlineId } = startup();
    delete state.airlines[airlineId]!.crew;
    addAircraft(state, airlineId, 'P1', 'B738');
    addAircraft(state, airlineId, 'F1', 'B738-F');
    const t = tender(state, airlineId, { kind: 'cargoAcmi', client: 'int:dhl', who: 'DHL Express', originId: 'EDDP', wide: false, hoursPerMonth: 240, refUsd: 2_600 });
    expect(bid(state, airlineId, t.id, 2_500, 'P1')).toMatchObject({ ok: false, error: 'notFreighter' });
    expect(bid(state, airlineId, t.id, 2_500, 'F1').ok).toBe(true);
    const cash0 = state.airlines[airlineId]!.cash.amount;
    advance(state, world, t.from + 11 * DAY);
    const c = Object.values(state.charter!.contracts).find((x) => x.kind === 'cargoAcmi')!;
    expect(c.status).toBe('live');
    expect(c.flown).toBeGreaterThanOrEqual(10);
    // 240 h a month ≈ 7.9 h a day × US$ 2,500.
    const perDay = ((240 * 12) / 365) * 2_500 * (state.fx[state.airlines[airlineId]!.currency]! / state.fx.USD!);
    expect(c.revenue / c.flown).toBeCloseTo(perDay, -2);
    // Revenue goes into the freight line.
    const fin = state.finance[airlineId]!;
    const cargo = [...fin.months, fin.month].reduce((s, m) => s + (m.lines.cargo ?? 0), 0);
    expect(cargo).toBeGreaterThan(0.9 * c.revenue);
    expect(state.airlines[airlineId]!.cash.amount).not.toBe(cash0);
  });

  it('CMI: needs the family on the certificate, adds pilots to the crew needs, pays per hour', { timeout: slow(120_000) }, () => {
    const { state, airlineId } = startup();
    const t = tender(state, airlineId, { kind: 'cmi', client: 'int:dhl', who: 'DHL Express', originId: 'EDDP', typeId: 'B77L-F', wide: true, hoursPerMonth: 300, refUsd: 1_500 });
    expect(bid(state, airlineId, t.id, 1_400)).toMatchObject({ ok: false, error: 'noTypeRating' });
    addAircraft(state, airlineId, 'W7', 'B77W');
    expect(bid(state, airlineId, t.id, 1_400).ok).toBe(true);
    advance(state, world, state.time + 4 * DAY);
    const c = Object.values(state.charter!.contracts).find((x) => x.kind === 'cmi')!;
    expect(c).toBeDefined();
    // The contract's pilots are planned at the hub (plus the idle 777's).
    const need = crewNeeds(state, airlineId, world, true, false).get(`LOWW|${'B777'}`) ?? [...crewNeeds(state, airlineId, world, true, false).values()][0];
    expect(need).toBeDefined();
    const pilots = [...need!.pilots.values()].reduce((s, p) => s + p.captains + p.firstOfficers, 0);
    // 300 h a month ≈ 69 h a week, 3 pilots on long flights, 750 h a year each: about 14–20 pilots.
    expect(pilots).toBeGreaterThan(10);
    expect(pilots).toBeLessThan(26);
    // Without pilots yet, the days aren't flown.
    advance(state, world, c.from + 3 * DAY);
    expect(c.status).toBe('live');
    expect(c.cancelled).toBeGreaterThan(0);
  });

  it('requests: forwarders ask for blocks at a station with freight space; integrators ask airlines with freighters', { timeout: slow(240_000) }, () => {
    const { state, airlineId } = startup(simTime(2027, 6, 1));
    delete state.airlines[airlineId]!.crew;
    addAircraft(state, airlineId, 'W1', 'A333');
    addAircraft(state, airlineId, 'F1', 'B738-F');
    applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: 'OMDB', aircraftId: '', frequency: 0, fareFactor: 1, flights: [{ aircraftId: 'W1', dep: 780, days: DAYS_ALL, groundMin: 120 }] } });
    // Requests close within weeks: look every week for half a year.
    const kinds = new Set<string>();
    while (state.time < simTime(2027, 12, 1)) {
      advance(state, world, state.time + 7 * DAY);
      for (const t of Object.values(state.charter?.tenders ?? {})) kinds.add(t.kind);
    }
    const results = state.charter!.results.filter((r) => r.kind === 'cargoBlock');
    expect(kinds.has('cargoBlock')).toBe(true);
    expect(kinds.has('cargoAcmi')).toBe(true);
    // Two aircraft are too few to be trusted with another company's freighter (2026-12-25); with ten they ask.
    expect(kinds.has('cmi')).toBe(false);
    for (let i = 0; i < 10; i++) addAircraft(state, airlineId, `N${i}`, 'B738');
    while (!kinds.has('cmi') && state.time < simTime(2028, 9, 1)) {
      advance(state, world, state.time + 7 * DAY);
      for (const t of Object.values(state.charter?.tenders ?? {})) kinds.add(t.kind);
    }
    expect(kinds.has('cmi')).toBe(true);
    // Block requests the player left alone got a bid from the GSA.
    const blocks = results.filter((r) => r.kind === 'cargoBlock');
    expect(blocks.length).toBeGreaterThan(0);
    expect(blocks.every((r) => r.priceUsd > 0)).toBe(true);
  });
});
