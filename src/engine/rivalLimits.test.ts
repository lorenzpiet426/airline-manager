import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import { SLOT_AIRPORTS } from '../data/slots';
import type { Airport, Country } from '../data/types';
import { aiRouteKey } from './economics';
import { createGame } from './game';
import { buildRealAirlines } from './realAirlines';
import { allowExtra, crewRoom, rivalPunctualityStep } from './rivalLimits';
import { aiMovementsChanged, freeSlots, HOURS_OF_WEEK } from './slots';
import { MINUTES_PER_DAY, simTime } from './time';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const ap = (id: string) => world.airportById.get(id)!;
const game = () => createGame({ seed: 3, startYear: 2026, timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
const daytimeSlots = (state: ReturnType<typeof game>, id: string) => {
  let n = 0;
  for (let h = 0; h < HOURS_OF_WEEK; h++) if (h % 24 >= 6 && h % 24 < 23) n += freeSlots(state, world, id, h);
  return n;
};

describe('rivals with real limits (2026-12-13)', () => {
  it("flights a rival adds take slots from the player's pool, and flights it drops free them", () => {
    const state = game();
    // The least busy coordinated airport in the game's world: room in every hour.
    const quiet = [...SLOT_AIRPORTS].filter((a) => world.airportById.has(a.id)).sort((x, y) => x.use - y.use)[0]!.id;
    const before = daytimeSlots(state, quiet);
    state.ai.routes[aiRouteKey('AUA', 'LOWW', quiet)] = { weeklyAB: 60, weeklyBA: 60, fare: 1, added: true, base: 0, badReviews: 0, since: state.time };
    aiMovementsChanged(state);
    const after = daytimeSlots(state, quiet);
    expect(before - after).toBeGreaterThan(100);
    expect(before - after).toBeLessThanOrEqual(120 + 119);
    // The route closes: the slots come back the next day.
    state.ai.routes[aiRouteKey('AUA', 'LOWW', quiet)]!.closed = true;
    state.time += MINUTES_PER_DAY;
    expect(daytimeSlots(state, quiet)).toBe(before);
  });

  it('a rival can only add the flights slots and the pilots it can hire allow', () => {
    const state = game();
    const austrian = real.byId.get('AUA')!;
    // Heathrow has no slots to spare (peak use ≈ 100 %).
    expect(allowExtra(state, world, austrian, ap('LOWW'), ap('EGLL'), 1240, 'A20N', 7)).toBe(0);
    // Vienna–Paris has slots to spare: limited by the pilots it can hire this month.
    const room = crewRoom(state, austrian);
    expect(room).toBeGreaterThan(10);
    let added = 0;
    for (let i = 0; i < 20; i++) added += allowExtra(state, world, austrian, ap('LOWW'), ap('LFPG'), 1030, 'A20N', 14);
    expect(added).toBeGreaterThan(0);
    expect(added).toBeLessThan(20 * 14);
    expect(crewRoom(state, austrian)).toBeLessThan(5);
    // Next month there are new pilots.
    state.time = simTime(2026, 2, 2);
    expect(crewRoom(state, austrian)).toBeCloseTo(room, 0);
  });

  it("a rival's punctuality follows its hubs' conditions and stays at the usual level on average", () => {
    const state = game();
    for (let t = simTime(2026, 1, 5); t < simTime(2027, 1, 4); t += 7 * MINUTES_PER_DAY) {
      state.time = t;
      rivalPunctualityStep(state, world);
    }
    const values = [...real.byId.keys()].map((id) => state.ai.airlines[id]?.punctual).filter((x): x is number => x !== undefined);
    expect(values.length).toBeGreaterThan(300);
    const mean = values.reduce((s, x) => s + x, 0) / values.length;
    expect(mean).toBeGreaterThan(-0.04);
    expect(mean).toBeLessThan(0.03);
    // Bad seasons, strikes and closures at some hubs show.
    expect(Math.min(...values)).toBeLessThan(-0.01);
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0.02);
  }, slow(30_000));
});
