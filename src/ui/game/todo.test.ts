// The to-do list on Ops (2026-12-23): one list of everything that waits, and what was set aside comes back in time.
import { describe, expect, it } from 'vitest';
import airportsJson from '../../data/generated/airports.json';
import countriesJson from '../../data/generated/countries.json';
import airlinesJson from '../../data/generated/airlines.json';
import networksJson from '../../data/generated/networks.json';
import detailsJson from '../../data/generated/airline-details.json';
import registersJson from '../../data/generated/registers.json';
import eurostatJson from '../../data/generated/routes-eurostat.json';
import type { Airport, Country } from '../../data/types';
import { applyCommand } from '../../engine/commands';
import { createGame } from '../../engine/game';
import { buildRealAirlines } from '../../engine/realAirlines';
import { simTime } from '../../engine/time';
import { buildEngineWorld } from '../../engine/world';
import { fineChecks, isAside, todoItems, weekOf } from './todo';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);

const WEEK = 7 * 1440;

function start() {
  const state = createGame({ seed: 6, startYear: 2026, timeMode: 'weekly', realism: 'realistic', scheduling: 'simple', startTime: simTime(2026, 11, 2) }, world);
  const r = applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Todo Air', iata: 'T9', icao: 'TDO', primary: '#000000', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 75_000_000, controller: 'human' } }) as { id: string };
  for (const offer of state.market.offers.slice(0, 2)) applyCommand(state, world, { type: 'LeaseAircraft', airlineId: r.id, payload: { offerId: offer.id } });
  for (const a of Object.values(state.aircraft)) a.status = 'active';
  return { state, airline: state.airlines[r.id]! };
}

describe('to-do list', () => {
  it('lists each proposal once, urgent matters first, and names advice in one line', () => {
    const { state, airline } = start();
    const base = { dept: 'network' as const, kind: 'closeRoute', params: {}, target: 'x', command: {} as never, forecastUsd: 1, actualUsd: null, at: state.time };
    airline.mgmt!.proposals = [
      { ...base, id: 'P1', advice: false, expiresAt: state.time + 9 },
      { ...base, id: 'P2', advice: false, expiresAt: state.time + 5 },
      { ...base, id: 'P3', advice: true, expiresAt: state.time + 5 },
      // A meeting's decisions are one line; papers for a later meeting don't show yet (2026-12-24).
      { ...base, id: 'P4', advice: false, expiresAt: state.time + 5, meeting: { kind: 'monthly', at: state.time } },
      { ...base, id: 'P5', advice: false, expiresAt: state.time + 5, meeting: { kind: 'monthly', at: state.time } },
      { ...base, id: 'P6', advice: false, expiresAt: state.time + 5, held: true, meeting: { kind: 'monthly', at: state.time + 9 } },
    ];
    airline.cash.amount = -1;
    const { open } = todoItems(state, world, airline);
    expect(open[0]!.action!.key).toBe('cashNegative');
    expect(open.filter((i) => i.proposal).map((i) => i.proposal!.id)).toEqual(['P2', 'P1']);
    expect(open.find((i) => i.action?.key === 'agenda_monthly')!.amount).toBe(2);
    expect(open.some((i) => i.action?.key === 'proposals')).toBe(false);
    expect(open.find((i) => i.action?.key === 'advice')!.amount).toBe(1);
    expect(new Set(open.map((i) => i.id)).size).toBe(open.length);
    expect(open.map((i) => ['urgent', 'decide', 'check'].indexOf(i.group))).toEqual([...open.map((i) => ['urgent', 'decide', 'check'].indexOf(i.group))].sort());
  });

  it('a matter set aside stays away until next week, unless it grows', () => {
    const { state, airline } = start();
    const idle = todoItems(state, world, airline).open.find((i) => i.action?.key === 'idle')!;
    expect(idle.amount).toBe(2);
    const aside = { [idle.id]: { week: weekOf(state.time), rest: 1, amount: 2 } };
    const later = todoItems(state, world, airline, aside);
    expect(later.open.some((i) => i.id === idle.id)).toBe(false);
    expect(later.aside.map((i) => i.id)).toEqual([idle.id]);
    expect(isAside({ ...idle, amount: 3 }, aside, state.time)).toBe(false);
    expect(isAside(idle, aside, state.time + WEEK)).toBe(false);
    // An older copy of the game: what was set aside later doesn't count yet.
    expect(isAside(idle, aside, state.time - WEEK)).toBe(false);
  });

  it('offers a new quarterly report to read', () => {
    const { state, airline } = start();
    const report = { year: 2026, quarter: 4, closedAt: state.time, readyAt: state.time, ready: true, facts: { cash: 0, debt: 0, equity: 0, aircraft: 0, idle: 0, staff: 0 }, notes: [], decisions: [] };
    expect(todoItems(state, world, airline, {}, undefined, report).open.find((i) => i.report)).toMatchObject({ group: 'check', report: { year: 2026, quarter: 4 } });
  });

  it('names nothing as fine before the first week is over', () => {
    const { state, airline } = start();
    expect(fineChecks(state, world, airline)).toEqual([]);
  });
});
