// Fleet commonality (2026-12-13): each aircraft family beyond the main one costs every year.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import type { Airport, Country } from '../data/types';
import { getAircraftType } from '../data/aircraft';
import { advance } from './advance';
import { economyCabin } from './cabins';
import { applyCommand } from './commands';
import { priceLevelAt } from './era';
import { FAMILY_COST_USD_YEAR, familiesOf, familyShareUsdWeek, fleetComplexityPerDayUsd, newFamilyUsdYear } from './fleetMix';
import { createGame } from './game';
import { simTime } from './time';
import { buildEngineWorld } from './world';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);

function airline(types: string[]) {
  const state = createGame({ seed: 5, startYear: 2026, startTime: simTime(2026, 5, 4), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
  const id = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Mix Air', iata: 'M7', icao: 'MXA', primary: '#123456', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } }) as { id: string }).id;
  types.forEach((typeId, i) => {
    const t = getAircraftType(typeId);
    state.aircraft[`X${i}`] = { id: `X${i}`, typeId, airlineId: id, registration: `OE-LX${i}`, builtYear: 2018, seats: t.seats.typical, cabin: economyCabin(t, t.seats.typical), status: 'active', deliveryAt: state.time, locationId: 'LOWW' } as never;
  });
  return { state, id };
}

describe('fleet commonality', () => {
  it('one family costs nothing extra; each further family its yearly cost, shared by its aircraft', () => {
    const one = airline(['A20N', 'A20N', 'A321']);
    expect(familiesOf(one.state, one.state.airlines[one.id]!)).toHaveLength(1);
    expect(fleetComplexityPerDayUsd(one.state, one.state.airlines[one.id]!)).toBe(0);
    const { state, id } = airline(['A20N', 'A20N', 'A20N', 'B38M', 'AT76']);
    const a = state.airlines[id]!;
    const fams = familiesOf(state, a);
    expect(fams.map((f) => f.family)).toEqual(['A320', 'B737NG', 'ATR']);
    expect(fams[0]!.main).toBe(true);
    const level = priceLevelAt(state.time);
    expect(fleetComplexityPerDayUsd(state, a) * 365).toBeCloseTo((FAMILY_COST_USD_YEAR.narrowbody + FAMILY_COST_USD_YEAR.turboprop) * level, -2);
    expect(familyShareUsdWeek(state, a, 'B38M')).toBeCloseTo((FAMILY_COST_USD_YEAR.narrowbody * level) / 52, -1);
    expect(familyShareUsdWeek(state, a, 'A20N')).toBe(0);
    expect(newFamilyUsdYear(state, a, 'E295')).toBeGreaterThan(0);
    expect(newFamilyUsdYear(state, a, 'A321')).toBe(0);
    // Booked in the overheads every day.
    const before = state.finance[id]!.week.lines.overhead;
    const one2 = one.state.finance[one.id]!.week.lines.overhead;
    advance(state, world, state.time + 2 * 1440);
    advance(one.state, world, one.state.time + 2 * 1440);
    const extra = state.finance[id]!.week.lines.overhead - before - (one.state.finance[one.id]!.week.lines.overhead - one2);
    expect(extra).toBeGreaterThan(0);
  });
});
