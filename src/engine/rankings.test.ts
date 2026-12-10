// Phase 13.2: rankings of all airlines and the yearly industry awards.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import { regionOf } from '../data/rankings';
import type { Airport, Country } from '../data/types';
import { advance } from './advance';
import { applyCommand } from './commands';
import { createGame } from './game';
import { judgeAwards, placeOf, ranked, rankingRows } from './rankings';
import { buildRealAirlines } from './realAirlines';
import { simTime } from './time';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);

function game() {
  const state = createGame({ seed: 4, startYear: 2026, timeMode: 'weekly', realism: 'realistic', scheduling: 'simple', startTime: simTime(2026, 6, 1) }, world);
  const r = applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Rank Air', iata: 'R7', icao: 'RNK', primary: '#003366', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 75_000_000, controller: 'human' } }) as { id: string };
  return { state, id: r.id };
}

describe('rankings and awards (13.2)', () => {
  it('regions', () => {
    expect(regionOf('AE', 'AS')).toBe('ME');
    expect(regionOf('MX', 'NA')).toBe('LA');
    expect(regionOf('US', 'NA')).toBe('NA');
    expect(regionOf('TR', 'AS')).toBe('EU');
  });

  it('all airlines are ranked; big real airlines lead by size, service leaders by satisfaction', () => {
    const { state, id } = game();
    const rows = rankingRows(state, world);
    expect(rows.length).toBeGreaterThan(500);
    const bySize = ranked(rows, 'fleet').slice(0, 10).map((r) => r.id);
    expect(bySize).toEqual(expect.arrayContaining(['AAL', 'DAL', 'UAL']));
    const bySat = ranked(rows, 'satisfaction').slice(0, 20).map((r) => r.id);
    expect(bySat.filter((x) => ['QTR', 'SIA', 'CPA', 'UAE', 'ANA'].includes(x)).length).toBeGreaterThanOrEqual(3);
    // A new airline is listed but has no margin or punctuality yet.
    const mine = rows.find((r) => r.id === id)!;
    expect(mine.player).toBe(true);
    expect(mine.margin).toBeNull();
    expect(placeOf(rows, 'margin', id)).toBeNull();
    // Modelled values stay in realistic ranges.
    for (const r of rows.filter((x) => !x.player)) {
      expect(r.onTime!).toBeGreaterThanOrEqual(0.45);
      expect(r.onTime!).toBeLessThanOrEqual(0.95);
      expect(Math.abs(r.margin!)).toBeLessThanOrEqual(0.3);
    }
    const eu = ranked(rows, 'onTime', 'EU');
    expect(eu.every((r) => r.region === 'EU')).toBe(true);
  });

  it('awards: winners per category and region, presented on 20 June with world news', () => {
    const { state } = game();
    const awards = judgeAwards(state, world);
    expect(awards.find((a) => a.kind === 'world')).toBeDefined();
    expect(awards.filter((a) => a.kind === 'region').length).toBeGreaterThanOrEqual(6);
    const lowcost = awards.find((a) => a.kind === 'lowcost')!;
    expect(real.byId.get(lowcost.id)!.model).toBe('lowcost');
    expect(awards.some((a) => a.player)).toBe(false); // a new airline can't win
    advance(state, () => world, simTime(2026, 6, 22));
    expect(state.awards?.some((a) => a.year === 2026 && a.kind === 'world')).toBe(true);
    expect(state.messages.some((m) => m.kind === 'awardsPresented')).toBe(true);
  }, slow(60_000));
});
