// US routes (2026-12-08): travellers and fares from the US DOT's DB1B ticket sample instead of the European-fitted model.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import btsJson from '../data/generated/routes-bts.json';
import type { Airport, Country } from '../data/types';
import { applyCommand } from './commands';
import { competitorsOn, knownUnserved, market, marketFareUsd } from './economics';
import { unflown } from './fleetPlanning';
import { createGame } from './game';
import { buildRealAirlines } from './realAirlines';
import { simTime } from './time';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson, undefined, btsJson as never);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const ap = (id: string) => world.airportById.get(id)!;

describe('US routes from the DB1B ticket sample', () => {
  it('Chicago–LaGuardia: the real travellers, fare and airlines', () => {
    const trips = real.travellers!('KORD', 'KLGA')!;
    // One of the busiest US routes: well over ten thousand travellers a week each way, nearly all non-stop.
    expect(trips.weekly).toBeGreaterThan(10_000);
    expect(trips.nonstop).toBeGreaterThan(0.9);
    const m = market(world, ap('KORD'), ap('KLGA'));
    expect(m.observed).toBe(true);
    expect(m.trips).toBe(true);
    expect(m.weeklyPax).toBeGreaterThan(0.8 * trips.weekly);
    expect(m.weeklyPax).toBeLessThan(1.25 * trips.weekly);
    expect(knownUnserved(world, ap('KORD'), ap('KLGA'))).toBe(false);
    // The fare travellers paid, without US taxes (≈ 15 %), at the 2024 fuel price.
    const fare = marketFareUsd(world, ap('KORD'), ap('KLGA'), new Date(Date.UTC(2024, 6, 1)), 2.5);
    expect(fare).toBeGreaterThan(0.8 * 0.85 * trips.fareUsd!);
    expect(fare).toBeLessThan(1.2 * 0.85 * trips.fareUsd!);
    // American and United fly it many times a week (not a thin three).
    const rivals = competitorsOn(world, ap('KORD'), ap('KLGA'))!;
    expect(rivals.reduce((n, c) => n + c.weekly, 0)).toBeGreaterThan(80);
  });

  it('destinations many travellers fly to with a change today (where start-ups such as Breeze begin)', () => {
    const list = unflown(world, ap('KORD'), [...world.airportById.values()], 10);
    expect(list.length).toBeGreaterThan(3);
    for (const d of list) {
      expect(real.on('KORD', d.id).length).toBe(0);
      expect(real.travellers!('KORD', d.id)!.nonstop).toBeLessThanOrEqual(0.3);
    }
  });

  it('a startup at Chicago gets start-up plans; where nothing pays the founders say why', () => {
    const found = (hub: string) => {
      const state = createGame({ seed: 11, startYear: 2026, startTime: simTime(2026, 12, 8), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
      const r = applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Lake Air', iata: 'L7', icao: 'LKA', primary: '#c8102e', secondary: '#ffffff', hubId: hub, capitalEur: 75_000_000, controller: 'human' } });
      const a = state.airlines[(r as { id: string }).id]!;
      return { plan: a.mgmt!.proposals.find((p) => p.kind === 'startupPlan'), told: state.messages.some((m) => m.kind === 'startupNoPlan' && m.airlineId === a.id) };
    };
    // Chicago and Denver: a plan or the founders' explanation, never silence. (Since 12.2 Chicago's best plan, which
    // includes flights to Europe, is borderline: France's and Denmark's passenger taxes rose in 2025.)
    for (const hub of ['KORD', 'KDEN']) {
      const r = found(hub);
      expect(!!r.plan || r.told).toBe(true);
    }
  }, slow(120_000));
});
