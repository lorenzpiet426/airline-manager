// Upgrade kits and better new-built aircraft (2026-12-22).
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import { getAircraftType } from '../data/aircraft';
import type { Airport, Country } from '../data/types';
import { buildFuelFactor, UPGRADES, upgradeById } from '../data/upgrades';
import { advance } from './advance';
import { economyCabin } from './cabins';
import { applyCommand } from './commands';
import { routeWeek } from './economics';
import { createGame } from './game';
import { addCandidate } from './managers';
import { specFlights } from './schedule';
import type { Aircraft, Route } from './state';
import { MINUTES_PER_DAY, simTime } from './time';
import { fits, kitsOn, upgradeFrom, upgradeReview, upgradeSavingUsdYear, upgradesFor, upgradesWithCheck } from './upgrades';
import { buildEngineWorld } from './world';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);

function startup(time = simTime(2027, 3, 1)) {
  const state = createGame({ seed: 5, startYear: 2026, startTime: time, timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
  const r = applyCommand(state, world, {
    type: 'FoundAirline',
    payload: { name: 'Danube Air', iata: 'D8', icao: 'DNF', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' },
  }) as { ok: true; id: string };
  delete state.airlines[r.id]!.crew;
  const ty = getAircraftType('A320');
  const a: Aircraft = {
    id: 'X1', typeId: 'A320', airlineId: r.id, registration: 'OE-X1', builtYear: 2010, seats: 180, cabin: economyCabin(ty, 180), status: 'active', deliveryAt: time, locationId: 'LOWW',
    lease: { lessor: 'AerCap', monthlyRent: { amount: 200_000, currency: 'USD' }, deposit: { amount: 400_000, currency: 'USD' }, startAt: time, endAt: time + 9 * 365 * MINUTES_PER_DAY },
  };
  state.aircraft.X1 = a;
  const o = applyCommand(state, world, {
    type: 'OpenRoute', airlineId: r.id,
    payload: { destinationId: 'LEMD', aircraftId: 'X1', fareFactor: 1, weeklyFrequency: 14, flights: [{ aircraftId: 'X1', dep: 420, days: 127, groundMin: 60 }, { aircraftId: 'X1', dep: 900, days: 127, groundMin: 60 }] },
  } as never);
  return { state, airlineId: r.id, a, opened: o };
}

describe('technology trend', () => {
  it('newer-built aircraft burn a little less; today’s figures are unchanged', () => {
    const neo = getAircraftType('A20N');
    expect(buildFuelFactor(neo, 2020)).toBe(1);
    expect(buildFuelFactor(neo, 2026)).toBe(1);
    expect(buildFuelFactor(neo, 2036)).toBeCloseTo(0.97);
    expect(buildFuelFactor(neo, 2080)).toBeCloseTo(0.95);
    expect(buildFuelFactor(getAircraftType('ANSA-200'), 2037)).toBe(1);
  });

  it('every kit names real types, and later ones slip per game', () => {
    for (const u of UPGRADES) for (const id of u.types) expect(getAircraftType(id).id).toBe(id);
    const u = upgradeById.get('leapPip')!;
    expect(new Set([1, 2, 3, 4, 5, 6].map((s) => upgradeFrom(s, u))).size).toBeGreaterThan(2);
    expect(upgradeFrom(1, upgradeById.get('leap1b')!)).toBe(simTime(2026, 7, 1));
  });

  it('kits fit by type, engine and year built; factory-fitted aircraft save maintenance too', () => {
    const u = upgradeById.get('leap1a')!;
    const n = (engine: string, builtYear: number) => ({ id: 'a', typeId: 'A20N', engine, builtYear });
    expect(fits(u, n('LEAP-1A', 2019))).toBe(true);
    expect(fits(u, n('PW1100G', 2019))).toBe(false);
    expect(fits(u, n('LEAP-1A', 2026))).toBe(false);
    expect(kitsOn(n('LEAP-1A', 2026))!.maint).toBeCloseTo(0.92);
    expect(kitsOn(n('LEAP-1A', 2019))).toBeNull();
  });

  it('fitting: the shop now or the next heavy check, written off, and the flights burn less', () => {
    const { state, airlineId, a, opened } = startup();
    expect(opened).toMatchObject({ ok: true });
    expect(upgradesFor(state, a).map((x) => `${x.upgrade.id}:${x.status}`)).toEqual(['sharklets:available']);
    const route = Object.values(state.routes)[0] as Route;
    const pair = Object.values(state.flights)[0]!;
    const cost = () =>
      routeWeek(world, world.airportById.get('LOWW')!, world.airportById.get('LEMD')!, { type: getAircraftType('A320'), seats: 180, cabin: a.cabin, frequency: 7, fareFactor: 1, ageYears: 17, rampUp: 1, flights: specFlights(world, route, a, 17, pair, state.time) }, new Date('2027-03-10')).costs.fuel;
    const before = cost();
    const cash = state.airlines[airlineId]!.cash.amount;
    const fit = (when: 'now' | 'atCheck' | 'cancel') => applyCommand(state, world, { type: 'FitUpgrade', airlineId, payload: { aircraftId: 'X1', upgradeId: 'sharklets', when } });
    expect(fit('atCheck').ok).toBe(true);
    expect(fit('cancel').ok).toBe(true);
    expect(a.upgradesAtCheck).toBeUndefined();
    fit('atCheck');
    upgradesWithCheck(state, a);
    expect(a.upgrades).toEqual(['sharklets']);
    expect(state.airlines[airlineId]!.cash.amount).toBeLessThan(cash);
    expect(a.upgradeDepreciation!.perDay).toBeGreaterThan(0);
    expect(cost() / before).toBeCloseTo(0.97, 3);
    expect(fit('now')).toEqual({ ok: false, error: 'noUpgrade' });
    // In the shop now: out of service, back after the days, the cabin's age untouched.
    delete a.upgrades;
    expect(fit('now').ok).toBe(true);
    expect(a.refitUntil).toBe(state.time + 14 * MINUTES_PER_DAY);
    advance(state, world, state.time + 15 * MINUTES_PER_DAY);
    expect(a.refitUntil).toBeUndefined();
    expect(a.cabinYear).toBeUndefined();
  });

  it('the head of maintenance proposes kits that pay', () => {
    const { state, airlineId, a } = startup();
    const saving = upgradeSavingUsdYear(state, world, a, upgradeById.get('sharklets')!);
    // About 3 % of an A320's yearly fuel on two Madrid round trips a day.
    expect(saving).toBeGreaterThan(200_000);
    expect(saving).toBeLessThan(700_000);
    const airline = state.airlines[airlineId]!;
    advance(state, world, state.time + MINUTES_PER_DAY);
    airline.mgmt!.delegation.maintenance = 'approve';
    const m = addCandidate(state, world, airline, 'maintenance');
    airline.mgmt!.proposals = [];
    upgradeReview(state, world, airline, m as never);
    const p = airline.mgmt!.proposals.find((x) => x.kind === 'upgrade')!;
    expect(p).toBeDefined();
    expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId, payload: { id: p.id } }).ok).toBe(true);
    expect(a.upgradesAtCheck).toEqual(['sharklets']);
  });
});
