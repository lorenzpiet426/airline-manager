// The crisis plan (2026-12-25): early warning, three plans, parked aircraft, the owners' money and the way back.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import winterJson from '../data/generated/routes-eurostat-winter.json';
import type { Airport, Country } from '../data/types';
import { slow } from '../testing/slow';
import { advance } from './advance';
import { applyCommand } from './commands';
import { demandIndex, ownerHelp } from './crisis';
import { crewPayPerDayUsd } from './crews';
import { createGame } from './game';
import { openNow } from './agenda';
import { newRoutesLeft } from './managers';
import { buildRealAirlines } from './realAirlines';
import { pairsOfAircraft, pairsOfRoute, validateSpecs } from './schedule';
import { emptyPnl, type GameState } from './state';
import { simTime } from './time';
import { buildEngineWorld } from './world';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson, undefined, undefined, winterJson as never);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const DAY = 24 * 60;
const trips = (s: GameState, id: string) => Object.values(s.routes).filter((r) => r.airlineId === id && !r.charter && !r.freight).reduce((n, r) => n + r.frequency, 0);

describe('the crisis plan', () => {
  it('a pandemic: warning, a choice of plans, parked aircraft, cheaper crews, and everything back afterwards', { timeout: slow(240_000) }, () => {
    const state = createGame({ seed: 3, startYear: 2026, startTime: simTime(2026, 10, 29), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' }, world);
    const r = applyCommand(state, world, { type: 'TakeOverAirline', payload: { realId: 'AUA' } });
    const id = (r as { id: string }).id;
    const a = () => state.airlines[id]!;
    advance(state, world, simTime(2026, 11, 3));
    // Normal times: nothing to warn of.
    expect(a().crisis).toBeUndefined();
    expect(demandIndex(state, world, a())).toBeGreaterThan(0.95);
    const from = state.time;
    state.world!.events.push({ id: 'EVX', kind: 'pandemicSevere', start: from - 60 * DAY, end: from + 400 * DAY, depth: 0.6, profile: [[from - 60 * DAY, 1], [from + 400 * DAY, 1]] });
    advance(state, world, simTime(2026, 11, 10));
    expect(a().crisis?.cause).toBe('market');
    expect(a().crisis!.index.at(-1)![1]).toBeLessThan(0.6);
    expect(state.messages.some((m) => m.kind === 'crisisWarning')).toBe(true);
    advance(state, world, simTime(2026, 11, 17));
    // It doesn't wait for a meeting.
    const p = openNow(a()).find((x) => x.kind === 'crisisPlan')!;
    expect(p.urgent?.reason).toBe('crisis');
    const of = (level: string) => p.options!.find((o) => o.params.level === level)!;
    const parked = (level: string) => (of(level).command.payload as { parked: unknown[] }).parked.length;
    expect(p.options!.length).toBeGreaterThanOrEqual(2);
    // The hardest plan is the heads' pick this deep in a crisis, and parks more than a careful one would.
    expect(p.options![0]!.params.level).toBe('drastic');
    if (p.options!.some((o) => o.params.level === 'careful')) expect(parked('drastic')).toBeGreaterThan(parked('careful'));
    expect(parked('drastic')).toBeGreaterThanOrEqual(6);
    expect(of('drastic').actualUsd).toBeGreaterThan(0);
    const before = trips(state, id);
    expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId: id, payload: { id: p.id, optionId: of('drastic').id } }).ok).toBe(true);
    const payBefore = crewPayPerDayUsd(state, world, a());
    advance(state, world, a().crisis!.plan!.start + DAY);
    const away = Object.values(state.aircraft).filter((x) => x.airlineId === id && x.winter?.crisis);
    expect(away.length).toBeGreaterThanOrEqual(5);
    for (const x of away) expect(pairsOfAircraft(state, x.id)).toHaveLength(0);
    expect(trips(state, id)).toBeLessThan(before * 0.95);
    expect(crewPayPerDayUsd(state, world, a())).toBeLessThan(payBefore * 0.85);
    // The timetable that is left can be flown.
    for (const route of Object.values(state.routes)) {
      if (route.airlineId !== id || route.charter || route.freight) continue;
      const specs = pairsOfRoute(state, route.id);
      expect(validateSpecs(state, world, route, specs), route.id).toBeNull();
    }
    // The pandemic is over: the aircraft come back with most of their flights.
    state.world!.events = state.world!.events.filter((e) => e.id !== 'EVX');
    const low = trips(state, id);
    expect(applyCommand(state, world, { type: 'ReturnFromCrisis', airlineId: id, payload: { aircraft: [], end: true } }).ok).toBe(true);
    expect(a().crisis?.plan).toBeUndefined();
    expect(Object.values(state.aircraft).some((x) => x.airlineId === id && x.winter?.crisis)).toBe(false);
    expect(trips(state, id) - low).toBeGreaterThan((before - low) * 0.7);
    expect(newRoutesLeft(state, a())).toBeGreaterThan(0);
  });

  it('investors put money in for new shares, once a year and only while they trust the CEO', { timeout: slow(60_000) }, () => {
    const state = createGame({ seed: 7, startYear: 2026, startTime: simTime(2026, 11, 2), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' }, world);
    const id = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Test Air', iata: 'T7', icao: 'TST', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 75_000_000, controller: 'human' } }) as { id: string }).id;
    advance(state, world, state.time + 2 * DAY);
    const a = () => state.airlines[id]!;
    expect(ownerHelp(state, a())).toBe(0);
    state.finance[id]!.months.push({ start: state.time - 30 * DAY, lines: { ...emptyPnl(), crew: 10_000_000 }, routes: {} } as never);
    a().cash.amount = 5_000_000;
    const amount = ownerHelp(state, a());
    expect(amount).toBeGreaterThan(10_000_000);
    const e = a().equity!;
    const mine = e.holders.find((h) => h.kind === 'player')!.shares / e.shares;
    const plan = { level: 'firm' as const, routes: [], parked: [], close: [], defer: [], help: amount, cut: 0 };
    expect(applyCommand(state, world, { type: 'StartCrisisPlan', airlineId: id, payload: plan }).ok).toBe(true);
    expect(a().cash.amount).toBe(5_000_000 + amount);
    expect(e.holders.find((h) => h.kind === 'player')!.shares / e.shares).toBeLessThan(mine);
    expect(a().board!.events.at(-1)!.kind).toBe('ownerHelp');
    a().cash.amount = 5_000_000;
    expect(ownerHelp(state, a())).toBe(0);
  });
});
