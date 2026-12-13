// Phase 11.2: business models (extras, sales channels, turnarounds, crews, head office, airport deals).
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import { getAircraftType } from '../data/aircraft';
import { PRESETS } from '../data/businessModels';
import type { Airport, Country } from '../data/types';
import { advance } from './advance';
import { effectiveModel, minTurn, modelContext, setupOf } from './businessModel';
import { economyCabin } from './cabins';
import { applyCommand } from './commands';
import { crewNeeds, ensureCrew } from './crews';
import { routeWeek, totalCosts } from './economics';
import { createGame } from './game';
import { buildRealAirlines } from './realAirlines';
import { simTime } from './time';
import { DAYS_ALL } from './timetable';
import { groupPay } from './unions';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const A320 = getAircraftType('A20N');
const DAY = 24 * 60;
const ap = (id: string) => world.airportById.get(id)!;

function airline(model?: 'network' | 'lowcost' | 'ultralowcost') {
  const state = createGame({ seed: 2, startYear: 2026, startTime: simTime(2026, 6, 1), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
  const r = applyCommand(state, world, {
    type: 'FoundAirline',
    payload: { name: 'Test Air', iata: 'T7', icao: 'TST', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human', ...(model ? { model } : {}) },
  });
  const airlineId = (r as { id: string }).id;
  state.aircraft.T1 = {
    id: 'T1', typeId: 'A20N', airlineId, registration: 'OE-LT1', builtYear: 2020, seats: 186, cabin: economyCabin(A320, 186), status: 'active', deliveryAt: state.time, locationId: 'LOWW',
    lease: { lessor: 'AerCap', monthlyRent: { amount: 380_000, currency: 'USD' }, deposit: { amount: 760_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 3 * 365 * DAY },
  };
  return { state, airlineId, a: () => state.airlines[airlineId]! };
}

const plan = { type: A320, seats: 186, cabin: economyCabin(A320, 186), frequency: 7, fareFactor: 1, ageYears: 5, rampUp: 1 };
const july = new Date(Date.UTC(2026, 6, 15));

describe('business models (11.2)', () => {
  it('selling only directly keeps few connecting passengers; aggressive fees are seen in full by holidaymakers (2026-12-12)', () => {
    const { state, a } = airline();
    const transfer = [{ pax: 700, yield: 0.5 }, { pax: 700, yield: 0.5 }] as never;
    const ctx = (levers: typeof PRESETS.network) => {
      a().business = { model: 'network', levers, pending: [] };
      return modelContext(state, world, a())!;
    };
    const agents = routeWeek(world, ap('LOWW'), ap('LEPA'), plan, july, { model: ctx({ ...PRESETS.network }), transfer });
    const direct = routeWeek(world, ap('LOWW'), ap('LEPA'), plan, july, { model: ctx({ ...PRESETS.network, sales: 'direct' }), transfer });
    expect(agents.transferPax).toBeGreaterThan(0);
    expect(direct.transferPax).toBeLessThan(agents.transferPax * 0.3);
    const normal = ctx({ ...PRESETS.lowcost });
    const aggressive = ctx({ ...PRESETS.lowcost, fees: 'aggressive' });
    expect(normal.counted.leisure).toBeCloseTo(0.5, 6);
    expect(aggressive.counted.leisure).toBeGreaterThan(0.6);
  });

  it('the network way changes nothing: airlines without a choice and the network model give the same route results', () => {
    const { state, a } = airline();
    expect(modelContext(state, world, a())).toBeUndefined();
    const before = routeWeek(world, ap('LOWW'), ap('LEPA'), plan, july);
    a().business = { model: 'network', levers: { ...PRESETS.network }, pending: [] };
    const model = modelContext(state, world, a())!;
    const after = routeWeek(world, ap('LOWW'), ap('LEPA'), plan, july, { model });
    expect(after.revenue).toBeCloseTo(before.revenue, 6);
    expect(totalCosts(after.costs)).toBeCloseTo(totalCosts(before.costs), 6);
  });

  it('ultra-low-cost: extras per passenger, drip pricing, cheap sales, fewer business travellers, airport deals', () => {
    const { state, a } = airline('ultralowcost');
    const model = modelContext(state, world, a())!;
    expect(effectiveModel(setupOf(a()).levers)).toBe('ultralowcost');
    // About Ryanair/Wizz: €25–35 of extras per passenger.
    const eur = model.ancillaryUsd.short / ((state.fx.USD ?? 1) / (state.fx.EUR ?? 1));
    expect(eur).toBeGreaterThan(24);
    expect(eur).toBeLessThan(36);
    const net = routeWeek(world, ap('LOWW'), ap('LEPA'), plan, july);
    // Travellers count part of the extras: at the same ticket price fewer fly, with a low-cost price more.
    const same = routeWeek(world, ap('LOWW'), ap('LEPA'), plan, july, { model });
    const ulc = routeWeek(world, ap('LOWW'), ap('LEPA'), { ...plan, fareFactor: 0.7 }, july, { model });
    expect(same.pax).toBeLessThan(net.pax);
    expect(ulc.ancillary!).toBeGreaterThan(0);
    expect(ulc.pax).toBeGreaterThan(net.pax);
    expect(ulc.costs.distribution / ulc.revenue).toBeCloseTo(0.015, 3);
    // A business route: business travellers turn away from fees and web-only sales.
    const netB = routeWeek(world, ap('LOWW'), ap('EDDF'), plan, july);
    const ulcB = routeWeek(world, ap('LOWW'), ap('EDDF'), plan, july, { model });
    const biz = (w: typeof netB) => Object.values(w.byFlight).reduce((n, f) => n + Object.values(f.classes).reduce((m, c) => m + (c?.business ?? 0), 0), 0);
    expect(biz(ulcB)).toBeLessThan(biz(netB));
    // Secondary airports give low-cost airlines deals; big hubs don't.
    expect(model.airportDiscount(ap('EGGW'))).toBe(0.5);
    expect(model.airportDiscount(ap('EGLL'))).toBe(0);
  });

  it('levers change after realistic lead times; a head-office cut pays severance; group owners refuse low-cost', () => {
    const { state, airlineId, a } = airline();
    const cash = a().cash.amount;
    expect(applyCommand(state, world, { type: 'SetLever', airlineId, payload: { lever: 'bag', value: 'paid' } }).ok).toBe(true);
    expect(applyCommand(state, world, { type: 'SetLever', airlineId, payload: { lever: 'overhead', value: 'lean' } }).ok).toBe(true);
    expect(a().cash.amount).toBeLessThan(cash);
    expect(setupOf(a()).levers.bag).toBe('included');
    advance(state, world, state.time + 22 * DAY);
    expect(setupOf(a()).levers.bag).toBe('paid');
    expect(setupOf(a()).levers.overhead).toBe('full');
    expect(state.messages.some((m) => m.kind === 'leverChanged')).toBe(true);
    expect(applyCommand(state, world, { type: 'SetLever', airlineId, payload: { lever: 'bag', value: 'free' as never } })).toEqual({ ok: false, error: 'leverInvalid' });
    a().equity!.holders = [{ kind: 'group', name: 'Lufthansa Group', shares: a().equity!.shares }];
    expect(applyCommand(state, world, { type: 'SwitchModel', airlineId, payload: { model: 'ultralowcost' } })).toEqual({ ok: false, error: 'ownerRefuses' });
    expect(applyCommand(state, world, { type: 'SwitchModel', airlineId, payload: { model: 'regional' } }).ok).toBe(true);
    expect(setupOf(a()).model).toBe('regional');
  }, slow(60_000));

  it('quick turnarounds, more hours per crew member and lower pay at a low-cost airline', () => {
    const lcc = airline('lowcost');
    const net = airline();
    expect(minTurn(lcc.state, lcc.airlineId, 'narrowbody')).toBe(25);
    expect(minTurn(net.state, net.airlineId, 'narrowbody')).toBe(40);
    for (const x of [lcc, net]) {
      delete x.a().crew;
      expect(applyCommand(x.state, world, { type: 'OpenRoute', airlineId: x.airlineId, payload: { destinationId: 'LEMG', aircraftId: '', frequency: 0, fareFactor: 1, flights: [{ aircraftId: 'T1', dep: 6 * 60, days: DAYS_ALL, groundMin: minTurn(x.state, x.airlineId, 'narrowbody') }] } }).ok).toBe(true);
      ensureCrew(x.state, world);
    }
    // One aircraft needs few pilots (rounding hides 12 %); its cabin crew shows the difference.
    const cabin = (x: typeof lcc) => crewNeeds(x.state, x.airlineId, world).get('LOWW')!.cabin;
    expect(cabin(lcc)).toBeLessThan(cabin(net));
    expect(groupPay(world, lcc.a(), 'LOWW', 'pilots')).toBeLessThan(groupPay(world, net.a(), 'LOWW', 'pilots'));
  });
});
