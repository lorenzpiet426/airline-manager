// Phase 12.1: traffic rights (agreements, designations, flight caps, freedoms of the air).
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
import { economyCabin } from './cabins';
import { applyCommand } from './commands';
import { createGame } from './game';
import { buildRealAirlines } from './realAirlines';
import type { GameState } from './state';
import { simTime } from './time';
import { DAYS_ALL } from './timetable';
import { agreementBetween, bilateralView, ensureRights, legRights, rightsAllow } from './trafficRights';
import { slow } from '../testing/slow';
import { buildEngineWorld } from './world';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const DAY = 1440;
const ap = (id: string) => world.airportById.get(id)!;

function startup(hubId = 'LOWW', time = simTime(2027, 3, 1)) {
  const state = createGame({ seed: 11, startYear: 2026, startTime: time, timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
  const r = applyCommand(state, world, {
    type: 'FoundAirline',
    payload: { name: 'Danube Air', iata: 'D8', icao: 'DNF', primary: '#c8102e', secondary: '#ffffff', hubId, capitalEur: 200_000_000, controller: 'human' },
  }) as { ok: true; id: string };
  return { state, airlineId: r.id, airline: state.airlines[r.id]! };
}

function addAircraft(state: GameState, airlineId: string, id: string, typeId: string) {
  const type = getAircraftType(typeId);
  const seats = type.payloadT !== undefined ? 0 : type.seats.typical;
  state.aircraft[id] = {
    id, typeId, airlineId, registration: `OE-${id}`, builtYear: 2016, seats, cabin: seats ? economyCabin(type, seats) : [], status: 'active', deliveryAt: state.time, locationId: 'LOWW',
    lease: { lessor: 'AerCap', monthlyRent: { amount: 400_000, currency: 'USD' }, deposit: { amount: 800_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 1e7 },
  };
}

const open = (state: GameState, airlineId: string, dest: string, aircraftId: string, days: number, dep = 600) =>
  applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: dest, aircraftId: '', frequency: 0, fareFactor: 1, flights: [{ aircraftId, dep, days, groundMin: 60 }] } });

describe('traffic rights (12.1)', () => {
  it('knows the agreements between countries and their dates', () => {
    expect(agreementBetween('AT', 'US', '1994-06-01').agreement).toBe('bilateral');
    expect(agreementBetween('AT', 'US', '1996-01-01')).toEqual({ agreement: 'usOpenSkies', since: '1995-06-14' });
    expect(agreementBetween('GB', 'US', '2005-01-01').agreement).toBe('bilateral'); // Bermuda II
    expect(agreementBetween('GB', 'US', '2009-01-01').agreement).toBe('usOpenSkies');
    expect(agreementBetween('DE', 'FR', '1999-01-01').agreement).toBe('singleMarket');
    expect(agreementBetween('DE', 'FR', '1990-01-01').agreement).toBe('bilateral');
    expect(agreementBetween('AT', 'GB', '2022-01-01').agreement).toBe('euUk');
    expect(agreementBetween('AU', 'NZ', '2000-01-01').agreement).toBe('anzSam');
    expect(agreementBetween('SG', 'CL', '2002-01-01').agreement).toBe('maliat');
    expect(agreementBetween('AT', 'TH', '2027-01-01').agreement).toBe('bilateral');
    expect(agreementBetween('HR', 'US', '2014-01-01').agreement).toBe('usOpenSkies');
  });

  it('freedoms of the air: cabotage, fifth freedom, all-cargo seventh freedom, flight bans', () => {
    const { state, airline } = startup();
    const leg = (a: string, b: string, fromStation = false, freight = false) => legRights(state, world, airline, ap(a), ap(b), { fromStation, freight });
    expect(leg('KJFK', 'KLAX')).toEqual({ error: 'cabotage' });
    expect(leg('LEMD', 'LEBL')).toMatchObject({ kind: 'singleMarket', freedom: 8 });
    expect(leg('LOWW', 'KJFK', true)).toMatchObject({ kind: 'openSkies', agreement: 'usOpenSkies' });
    // Fifth freedom only where Austria has open skies with both countries.
    expect(leg('KJFK', 'LSZH')).toMatchObject({ freedom: 5 });
    expect(leg('OMDB', 'VHHH', false, true)).toEqual({ error: 'fifthFreedom' });
    // All-cargo 7th freedom: Luxembourg's freighters between the US and Japan, not Austria's.
    expect(leg('KJFK', 'RJAA', false, true)).toEqual({ error: 'fifthFreedom' });
    const lux = startup('ELLX');
    expect(legRights(lux.state, world, lux.airline, ap('KJFK'), ap('RJAA'), { fromStation: false, freight: true })).toMatchObject({ freedom: 7 });
    // EU–Russia flight ban (since 2022).
    expect(leg('LOWW', 'UUEE', true)).toEqual({ error: 'flightBan' });
  });

  it('a bilateral route needs a designation, granted when a place is free; flights stay within the agreement', () => {
    const { state, airlineId, airline } = startup();
    addAircraft(state, airlineId, 'N1', 'A20N');
    addAircraft(state, airlineId, 'N2', 'A20N');
    expect(open(state, airlineId, 'LUKK', 'N1', DAYS_ALL)).toMatchObject({ ok: false, error: 'noDesignation' });
    expect(rightsAllow(state, world, airline, ap('LOWW'), ap('LUKK'))).toBe(false);
    // Fleet and start-up plans may count it: a designation is still free.
    expect(rightsAllow(state, world, airline, ap('LOWW'), ap('LUKK'), true)).toBe(true);
    // Open skies and the single market need nothing.
    expect(open(state, airlineId, 'LEMD', 'N2', 0b0011111)).toMatchObject({ ok: true });

    expect(applyCommand(state, world, { type: 'ApplyDesignation', airlineId, payload: { side: 'AT', other: 'MD' } })).toMatchObject({ ok: true });
    expect(applyCommand(state, world, { type: 'ApplyDesignation', airlineId, payload: { side: 'AT', other: 'MD' } })).toMatchObject({ ok: false, error: 'designationExists' });
    expect(applyCommand(state, world, { type: 'ApplyDesignation', airlineId, payload: { side: 'AT', other: 'US' } })).toMatchObject({ ok: false, error: 'notBilateral' });
    expect(open(state, airlineId, 'LUKK', 'N1', DAYS_ALL)).toMatchObject({ ok: false, error: 'designationPending' });
    advance(state, world, state.time + 60 * DAY);
    expect(airline.rights!.designations['AT|MD']!.status).toBe('granted');
    expect(state.messages.some((m) => m.kind === 'designationGranted')).toBe(true);

    // Moldova: Austrian Airlines flies 7 a week of the 14 the side may fly.
    const v = bilateralView(state, world, airline, 'AT', 'MD');
    expect(v.holders.map((h) => h.id)).toContain('AUA');
    expect(v.allowed).toBeGreaterThanOrEqual(7);
    expect(v.allowed).toBeLessThan(14);
    expect(open(state, airlineId, 'LUKK', 'N1', DAYS_ALL)).toMatchObject({ ok: true });
    const route = Object.values(state.routes).find((r) => r.destinationId === 'LUKK')!;
    const more = applyCommand(state, world, { type: 'UpdateRoute', airlineId, payload: { routeId: route.id, aircraftId: '', frequency: 0, fareFactor: 1, flights: [{ aircraftId: 'N1', dep: 420, days: DAYS_ALL, groundMin: 60 }, { aircraftId: 'N1', dep: 1020, days: DAYS_ALL, groundMin: 60 }] } });
    expect(more).toMatchObject({ ok: false, error: 'rightsCap', rights: { side: 'AT', other: 'MD', used: 14 } });
    // Fewer flights are always fine.
    expect(applyCommand(state, world, { type: 'UpdateRoute', airlineId, payload: { routeId: route.id, aircraftId: '', frequency: 0, fareFactor: 1, flights: [{ aircraftId: 'N1', dep: 600, days: 0b0010101, groundMin: 60 }] } })).toMatchObject({ ok: true });
  }, slow(20_000));

  it('while fares are regulated, each side names one airline (two on the busiest pairs)', () => {
    // Moldova today: Austrian Airlines flies there, a second Austrian airline may be named.
    const now = startup();
    expect(bilateralView(now.state, world, now.airline, 'AT', 'MD').designations).toBe(2);
    // The same agreement while fares between the two were still fixed (before 1995): Austrian's place is the only one.
    const then = startup('LOWW', simTime(1991, 3, 1));
    const v = bilateralView(then.state, world, then.airline, 'AT', 'MD');
    expect(v.designations).toBe(1);
    expect(v.holders.map((h) => h.id)).toContain('AUA');
    expect(rightsAllow(then.state, world, then.airline, ap('LOWW'), ap('LUKK'), true)).toBe(false);
  });

  it('routes flying when the rules arrive keep their rights at their flights (grandfathered)', () => {
    const { state, airlineId, airline } = startup();
    addAircraft(state, airlineId, 'N1', 'A20N');
    airline.rights = { designations: { 'AT|MD': { status: 'granted', at: state.time } }, checked: true };
    expect(open(state, airlineId, 'LUKK', 'N1', DAYS_ALL)).toMatchObject({ ok: true });
    // An old game: no rights recorded yet.
    delete airline.rights;
    ensureRights(state, world);
    expect(airline.rights!.designations['AT|MD']).toMatchObject({ status: 'granted', historic: 7 });
    expect(bilateralView(state, world, airline, 'AT', 'MD').allowed).toBeGreaterThanOrEqual(7);
  });
});
