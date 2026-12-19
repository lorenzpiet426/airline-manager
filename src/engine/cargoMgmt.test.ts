// The head of cargo's freighters, freighter wet leases and the sales agent's report (2026-12-13).
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import type { Airport, Country } from '../data/types';
import { cargoFleetReview, freighterPlans, freightersFit } from './cargoMgmt';
import { cargoAcmiRefUsd } from './cargoContracts';
import { ensureCharter } from './charter';
import { charterReview } from './charterSales';
import { applyCommand } from './commands';
import { createGame } from './game';
import { addCandidate, ensureMgmt } from './managers';
import { buildRealAirlines } from './realAirlines';
import type { GameState } from './state';
import { simTime } from './time';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);

const HUB = 'EDDF';
function startup() {
  const state = createGame({ seed: 7, startYear: 2026, startTime: simTime(2027, 3, 24), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' }, world);
  const id = (applyCommand(state, world, {
    type: 'FoundAirline',
    payload: { name: 'Danube Cargo', iata: 'D7', icao: 'DNB', primary: '#c8102e', secondary: '#ffffff', hubId: HUB, capitalEur: 200_000_000, controller: 'human' },
  }) as { id: string }).id;
  delete state.airlines[id]!.crew;
  state.aircraft.F1 = { id: 'F1', typeId: 'B77L-F', airlineId: id, registration: 'OE-FAA', builtYear: 2015, seats: 0, cabin: [], status: 'active', deliveryAt: state.time, locationId: HUB } as unknown as GameState['aircraft'][string];
  ensureMgmt(state, world);
  return { state, id, airline: state.airlines[id]! };
}

describe('head of cargo: freighters', () => {
  it('own freighters only for big network airlines (or one that has some): not for low-cost or small airlines', () => {
    const { state, id, airline } = startup();
    expect(freightersFit(state, airline)).toBe(true); // it flies a freighter already
    delete state.aircraft.F1;
    expect(freightersFit(state, airline)).toBe(false); // no aircraft at all
    for (let i = 0; i < 20; i++) state.aircraft[`P${i}`] = { id: `P${i}`, typeId: 'A20N', airlineId: id, registration: `OE-P${i}`, builtYear: 2020, seats: 180, cabin: [], status: 'active', deliveryAt: state.time, locationId: HUB } as unknown as GameState['aircraft'][string];
    expect(freightersFit(state, airline)).toBe(true);
    airline.business = { model: 'lowcost', levers: { bag: 'paid', seats: 'paid', catering: 'paid', fees: 'normal', sales: 'direct', turnaround: 'quick', crewPay: 'low', crewHours: 'high', overhead: 'lean' }, pending: [] };
    expect(freightersFit(state, airline)).toBe(false);
  });

  it('finds work for an idle freighter, tried on copies; approving opens the freighter route', () => {
    const { state, id, airline } = startup();
    const plans = freighterPlans(state, world, airline, state.aircraft.F1!);
    expect(plans.length).toBeGreaterThan(0);
    // Tried on copies: the game itself is unchanged.
    expect(Object.values(state.routes).filter((r) => r.airlineId === id)).toHaveLength(0);
    const c = addCandidate(state, world, airline, 'cargo');
    c.skill = 4;
    expect(applyCommand(state, world, { type: 'HireManager', airlineId: id, payload: { candidateId: c.id } }).ok).toBe(true);
    cargoFleetReview(state, world, airline);
    const p = airline.mgmt!.proposals.find((x) => x.target === 'freighter|F1');
    expect(p).toBeDefined();
    const o = p!.options?.[0];
    expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId: id, payload: { id: p!.id, ...(o ? { optionId: o.id } : {}) } }).ok).toBe(true);
    const route = Object.values(state.routes).find((r) => r.airlineId === id && r.freight);
    expect(route?.aircraftId ?? state.flights[Object.keys(state.flights)[0]!]?.aircraftId).toBe('F1');
  }, slow(120_000));

  it('without a head of cargo the sales agent reports and says when a head would pay', () => {
    const { state, id, airline } = startup();
    const fin = state.finance[id]!;
    for (let i = 0; i < 4; i++) fin.history.push({ start: state.time - (4 - i) * 7 * 1440, lines: { ...fin.week.lines, cargo: 400_000 }, routes: {} });
    cargoFleetReview(state, world, airline);
    const msg = state.messages.find((m) => m.kind === 'cargoAgentReport');
    expect(msg).toBeDefined();
    expect(Number(msg!.params.commission)).toBeGreaterThan(0);
    // €1.6 m of freight a month: an own department would earn more than a head costs.
    expect(Number(msg!.params.pays)).toBe(1);
  });

  it('bids for an integrator\'s freighter wet lease with the idle freighter', () => {
    const { state, id, airline } = startup();
    const c = addCandidate(state, world, airline, 'cargo');
    c.skill = 3;
    expect(applyCommand(state, world, { type: 'HireManager', airlineId: id, payload: { candidateId: c.id } }).ok).toBe(true);
    // Standing without flights for two months (wet leases only for aircraft the network has no use for).
    state.aircraft.F1!.deliveryAt = state.time - 60 * 1440;
    // A converted A330 freighter: a 777F's own costs are more than an integrator pays for a wide-body freighter hour.
    state.aircraft.F1!.typeId = 'A332-F';
    const from = state.time + 40 * 1440;
    const t = {
      id: 'CTA1', kind: 'cargoAcmi' as const, client: 'dhl', airlineId: id, originId: 'EDDL', days: 0b1111111, from, until: from + 365 * 1440, seats: 0, hoursPerMonth: 300, wide: true,
      refUsd: cargoAcmiRefUsd(state, world, airline, true, world.airportById.get('EDDL')!, from), closesAt: state.time + 10 * 1440,
    };
    ensureCharter(state).tenders[t.id] = t;
    charterReview(state, world, airline, true);
    const p = airline.mgmt!.proposals.find((x) => x.target === 'charter|CTA1');
    expect(p?.dept).toBe('cargo');
    const o = p!.options?.[0] ?? p!;
    expect((o.command.payload as { aircraftId?: string }).aircraftId).toBe('F1');
  });
});
