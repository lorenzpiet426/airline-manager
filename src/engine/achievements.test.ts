// Phase 13.3: achievements and milestones (no rewards).
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import type { Airport, Country } from '../data/types';
import { ACHIEVEMENTS, achievementsDailyStep, achievementsView } from './achievements';
import { applyCommand } from './commands';
import { createGame } from './game';
import { buildRealAirlines } from './realAirlines';
import { simTime } from './time';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const start = simTime(2026, 11, 2); // a Monday

describe('achievements (13.3)', () => {
  it('ids are unique and every achievement has a target', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    for (const a of ACHIEVEMENTS) expect(a.target).toBeGreaterThan(0);
  });

  it('a new airline has none; its first aircraft is noticed with a message and kept in the career', () => {
    const state = createGame({ seed: 2, startYear: 2026, timeMode: 'weekly', realism: 'realistic', scheduling: 'simple', startTime: start }, world);
    const r = applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Proud Air', iata: 'P8', icao: 'PRD', primary: '#000000', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 75_000_000, controller: 'human' } }) as { id: string };
    achievementsDailyStep(state, world, true);
    expect(Object.keys(state.career?.achievements ?? {})).toHaveLength(0);
    const offer = state.market.offers[0]!;
    expect(applyCommand(state, world, { type: 'LeaseAircraft', airlineId: r.id, payload: { offerId: offer.id } })).toMatchObject({ ok: true });
    // Ordered aircraft count once they are delivered: make it active for the check.
    for (const a of Object.values(state.aircraft)) a.status = 'active';
    achievementsDailyStep(state, world, true);
    expect(state.career!.achievements!.firstAircraft).toBeDefined();
    expect(state.messages.some((m) => m.kind === 'achievement' && m.params?.id === 'firstAircraft')).toBe(true);
    const view = achievementsView(state, world);
    expect(view.find((v) => v.achievement.id === 'fleet10')!.value).toBe(1);
  });

  it('taking over Austrian reaches the size achievements at once (one summary message)', () => {
    const state = createGame({ seed: 2, startYear: 2026, timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed', startTime: start }, world);
    expect(applyCommand(state, world, { type: 'TakeOverAirline', payload: { realId: 'AUA' } })).toMatchObject({ ok: true });
    achievementsDailyStep(state, world, true);
    const done = state.career!.achievements!;
    expect(done.fleet50).toBeDefined();
    expect(done.firstLongHaul).toBeDefined();
    expect(done.staff1000).toBeDefined();
    expect(done.fleet250).toBeUndefined();
    expect(state.messages.some((m) => m.kind === 'achievements')).toBe(true);
  }, slow(60_000));
});
