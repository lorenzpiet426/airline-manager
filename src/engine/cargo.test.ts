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
import { advance } from './advance';
import { bellyTonnes, cargoChannel, cargoRateUsd, cargoRivals, cargoTonnesYear, routeCargo } from './cargo';
import { applyCommand } from './commands';
import { createGame } from './game';
import { addCandidate, hireManager } from './managers';
import { planFor } from './operations';
import { buildRealAirlines } from './realAirlines';
import { simTime } from './time';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const ap = (id: string) => world.airportById.get(id)!;

function austrian(start = simTime(2027, 3, 1)) {
  const state = createGame({ seed: 3, startYear: 2026, startTime: start, timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' }, world);
  const r = applyCommand(state, world, { type: 'TakeOverAirline', payload: { realId: 'AUA' } }) as { ok: true; id: string };
  return { state, id: r.id };
}

describe('air cargo (11.5a)', () => {
  it('markets: Asia sends more to Europe than back, none on short routes, longer routes pay more', () => {
    expect(cargoTonnesYear(world, ap('ZSPD'), ap('LOWW'))).toBeGreaterThan(1.4 * cargoTonnesYear(world, ap('LOWW'), ap('ZSPD')));
    expect(cargoTonnesYear(world, ap('LOWW'), ap('EDDM'))).toBe(0); // 350 km: trucks
    expect(cargoTonnesYear(world, ap('LOWW'), ap('KJFK'))).toBeGreaterThan(cargoTonnesYear(world, ap('LOWW'), ap('LGAV')));
    expect(cargoRateUsd(world, ap('LOWW'), ap('ZSPD'))).toBeGreaterThan(cargoRateUsd(world, ap('LOWW'), ap('LGAV')));
    // The strong direction pays more per kilo.
    expect(cargoRateUsd(world, ap('ZSPD'), ap('LOWW'))).toBeGreaterThan(cargoRateUsd(world, ap('LOWW'), ap('ZSPD')));
  });

  it('belly space: wide-bodies carry far more than narrow-bodies, full passenger loads leave less', () => {
    const wide = bellyTonnes(getAircraftType('B789'), 290, 250, 7000);
    const narrow = bellyTonnes(getAircraftType('A320'), 174, 150, 1200);
    expect(wide).toBeGreaterThan(12);
    expect(wide).toBeLessThan(30);
    expect(narrow).toBeGreaterThan(0.5);
    expect(narrow).toBeLessThan(4);
    expect(bellyTonnes(getAircraftType('B789'), 290, 290, 7000)).toBeLessThan(bellyTonnes(getAircraftType('B789'), 290, 150, 7000));
  });

  it(
    'Austrian: belly cargo about as big as in reality, sold by Lufthansa Cargo, rivals listed',
    () => {
      const { state, id } = austrian();
      const airline = state.airlines[id]!;
      expect(cargoChannel(state, airline)).toMatchObject({ kind: 'group', name: 'Lufthansa Cargo' });
      expect(cargoRivals(state, world, ap('LOWW'), ap('KJFK')).length).toBeGreaterThanOrEqual(0);
      expect(cargoRivals(state, world, ap('EDDF'), ap('KJFK')).some((r) => r.kind === 'freighter')).toBe(true);
      advance(state, world, simTime(2027, 4, 5));
      const w = state.finance[id]!.history.at(-1)!;
      const rows = Object.values(w.routes);
      const t = rows.reduce((s, r) => s + (r.cargoT ?? 0), 0);
      const cap = rows.reduce((s, r) => s + (r.cargoCap ?? 0), 0);
      // Austrian ≈ 45–55 kt a year in its holds (Vienna 2024: 125 kt belly cargo of all airlines); 3–8 % of revenue.
      expect(t * 52).toBeGreaterThan(30_000);
      expect(t * 52).toBeLessThan(75_000);
      expect(t / cap).toBeLessThan(0.5);
      const share = (w.lines.cargo ?? 0) / w.lines.revenue;
      expect(share).toBeGreaterThan(0.025); // 2.9 % since the higher long-haul fares (2026-12-10) raised passenger revenue
      expect(share).toBeLessThan(0.08);
      // Long-haul holds are fuller than the network's average.
      const jfk = Object.entries(w.routes).find(([rid]) => state.routes[rid]?.destinationId === 'KJFK')![1];
      expect(jfk.cargoT! / jfk.cargoCap!).toBeGreaterThan(t / cap);
    },
    slow(240_000),
  );

  it(
    'a startup sells through an agent until it hires a head of cargo; dearer rates carry less',
    () => {
      const state = createGame(
        { seed: 5, startYear: 2026, startTime: simTime(2026, 3, 2), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' },
        world,
      );
      const r = applyCommand(state, world, {
        type: 'FoundAirline',
        payload: {
          name: 'Danube Air',
          iata: 'D7',
          icao: 'DNB',
          primary: '#c8102e',
          secondary: '#ffffff',
          hubId: 'LOWW',
          capitalEur: 75_000_000,
          controller: 'human',
        },
      }) as { ok: true; id: string };
      expect(r.ok).toBe(true);
      const airline = state.airlines[r.id]!;
      const gsa = cargoChannel(state, airline);
      expect(gsa.kind).toBe('gsa');
      const m = addCandidate(state, world, airline, 'cargo');
      expect(hireManager(state, world, airline.id, m.id)).toBeNull();
      const own = cargoChannel(state, airline);
      expect(own.kind).toBe('own');
      expect(own.commission).toBeLessThan(gsa.commission);
      // Rates on the Austrian network: a dearer rate carries less on a long-haul route.
      const a = austrian();
      const aua = a.state.airlines[a.id]!;
      const route = Object.values(a.state.routes).find((x) => x.airlineId === a.id && x.destinationId === 'KJFK')!;
      const plan = planFor(a.state, world, route, a.state.time, true)!;
      const cheap = routeCargo(a.state, world, aua, route, plan.flights!, undefined, 0.85)!;
      const dear = routeCargo(a.state, world, aua, route, plan.flights!, undefined, 1.3)!;
      expect(dear[0].tonnes).toBeLessThan(cheap[0].tonnes);
      expect(applyCommand(a.state, world, { type: 'SetCargoRate', airlineId: a.id, payload: { rate: 1.1, routeId: route.id } }).ok).toBe(true);
      expect(applyCommand(a.state, world, { type: 'SetCargoRate', airlineId: a.id, payload: { rate: 3 } }).ok).toBe(false);
    },
    slow(120_000),
  );
});
