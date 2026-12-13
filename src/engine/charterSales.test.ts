// The head of charter and wet-lease sales (2026-12-13).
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
import { economyCabin } from './cabins';
import { ensureCharter, seriesRefUsd } from './charter';
import { charterReview, charterSeller, winChance } from './charterSales';
import { applyCommand } from './commands';
import { createGame } from './game';
import { addCandidate, ensureMgmt } from './managers';
import { buildRealAirlines } from './realAirlines';
import type { CharterTender, GameState } from './state';
import { simTime, weekdayOf } from './time';
import { dayBit } from './timetable';
import { buildEngineWorld } from './world';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const DAY = 1440;
const B738 = getAircraftType('B738');

function startup() {
  const state = createGame({ seed: 4, startYear: 2026, startTime: simTime(2027, 3, 1), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
  const airlineId = (applyCommand(state, world, {
    type: 'FoundAirline',
    payload: { name: 'Alpine Sun', iata: 'A7', icao: 'ASU', primary: '#0055a4', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 75_000_000, controller: 'human' },
  }) as { id: string }).id;
  delete state.airlines[airlineId]!.crew;
  state.aircraft.T1 = {
    id: 'T1', typeId: 'B738', airlineId, registration: 'OE-IT1', builtYear: 2015, seats: 189, cabin: economyCabin(B738, 189), status: 'active', deliveryAt: state.time, locationId: 'LOWW',
    lease: { lessor: 'AerCap', monthlyRent: { amount: 300_000, currency: 'USD' }, deposit: { amount: 600_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 1e7 },
  };
  ensureMgmt(state, world);
  return { state, airlineId, airline: state.airlines[airlineId]! };
}

function hire(state: GameState, airlineId: string, dept: 'charter' | 'revenue', skill: number) {
  const airline = state.airlines[airlineId]!;
  const c = addCandidate(state, world, airline, dept);
  c.skill = skill;
  expect(applyCommand(state, world, { type: 'HireManager', airlineId, payload: { candidateId: c.id } }).ok).toBe(true);
}

function series(state: GameState, airlineId: string): CharterTender {
  const ch = ensureCharter(state);
  let from = Math.floor(state.time / DAY) * DAY + 30 * DAY;
  while (weekdayOf(from) !== 5) from += DAY;
  const airline = state.airlines[airlineId]!;
  const t: CharterTender = {
    id: 'CTS1', kind: 'series', client: 'tui-at', airlineId, originId: 'LOWW', destinationId: 'LTAI', days: dayBit(5), depWindow: [360, 720], groundMin: 60,
    from, until: from + 12 * 7 * DAY, seats: 180, refUsd: seriesRefUsd(state, world, airline, world.airportById.get('LOWW')!, world.airportById.get('LTAI')!, 186, from), closesAt: state.time + 10 * DAY,
  };
  ch.tenders[t.id] = t;
  return t;
}

describe('head of charter and wet-lease sales', () => {
  it('cheaper bids win more often, and trust helps', () => {
    expect(winChance(0.92, 0.5)).toBeGreaterThan(winChance(1.0, 0.5));
    expect(winChance(1.0, 0.5)).toBeGreaterThan(winChance(1.08, 0.5));
    expect(winChance(1.0, 0.9)).toBeGreaterThan(winChance(1.0, 0.5));
    expect(winChance(0.85, 0.5)).toBeGreaterThan(0.95);
    expect(winChance(1.15, 0.5)).toBeLessThan(0.02);
  });

  it('proposes bids with an aircraft, a time and prices for a tour operator series; approving places the bid', () => {
    const { state, airlineId, airline } = startup();
    expect(charterSeller(state, airline)).toBeNull();
    hire(state, airlineId, 'charter', 4);
    const t = series(state, airlineId);
    charterReview(state, world, airline);
    const p = airline.mgmt!.proposals.find((x) => x.target === `charter|${t.id}`)!;
    expect(p).toBeDefined();
    expect(p.options!.length).toBeGreaterThan(1);
    const o = p.options![0]!;
    expect(o.params.registration).toBe('OE-IT1');
    expect(o.forecastUsd!).toBeGreaterThan(0);
    expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId, payload: { id: p.id, optionId: o.id } }).ok).toBe(true);
    expect(state.charter!.tenders[t.id]!.bid?.aircraftId).toBe('T1');
    // Looked at once: no second proposal for the same request.
    charterReview(state, world, airline);
    expect(airline.mgmt!.proposals.filter((x) => x.target === `charter|${t.id}`)).toHaveLength(0);
  });

  it('without a head of charter the head of revenue stands in', () => {
    const { state, airlineId, airline } = startup();
    hire(state, airlineId, 'revenue', 3);
    const seller = charterSeller(state, airline)!;
    expect(seller.standIn).toBe(true);
    expect(seller.m.skill).toBe(2);
    const t = series(state, airlineId);
    charterReview(state, world, airline);
    const p = airline.mgmt!.proposals.find((x) => x.target === `charter|${t.id}`);
    expect(p?.dept).toBe('revenue');
  });
});
