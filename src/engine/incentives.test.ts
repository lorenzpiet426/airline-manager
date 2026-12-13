// Airport incentives for new routes (2026-12-13).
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
import { dealFor, eagerness, incentiveAt, paybackUsd, schemeFor } from './incentives';
import { buildRealAirlines } from './realAirlines';
import type { Aircraft, GameState } from './state';
import { MINUTES_PER_DAY, simTime } from './time';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';
import { distanceKm } from './geo';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const DAY = MINUTES_PER_DAY;
const ap = (id: string) => world.airportById.get(id)!;

function startup(time: number) {
  const state = createGame({ seed: 9, startYear: 2026, startTime: time, timeMode: 'weekly', realism: 'realistic', scheduling: 'simple' });
  const r = applyCommand(state, world, {
    type: 'FoundAirline',
    payload: { name: 'Danube Air', iata: 'D8', icao: 'DNF', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' },
  }) as { ok: true; id: string };
  delete state.airlines[r.id]!.crew;
  return { state, airlineId: r.id };
}

function addAircraft(state: GameState, airlineId: string, id: string, typeId: string): Aircraft {
  const ty = getAircraftType(typeId);
  state.aircraft[id] = {
    id, typeId, airlineId, registration: `OE-${id}`, builtYear: 2018, seats: ty.seats.typical, cabin: economyCabin(ty, ty.seats.typical), status: 'active', deliveryAt: state.time, locationId: 'LOWW',
    lease: { lessor: 'AerCap', monthlyRent: { amount: 350_000, currency: 'USD' }, deposit: { amount: 700_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 1e7 },
  };
  return state.aircraft[id]!;
}

/** A keen smaller airport in the EU within A320 range of Vienna that nobody flies to from Vienna. */
function keenAirport(t: number): Airport {
  const vie = ap('LOWW');
  const list = [...world.airportById.values()]
    .filter((d) => d.size !== 'small' && (real.routesAt(d.id).length < 40) && ['DE', 'IT', 'ES', 'FR', 'PL'].includes(d.country) && distanceKm(vie, d) > 500 && distanceKm(vie, d) < 1800 && d.longestRunwayM >= 2200 && !real.on('LOWW', d.id).length)
    .sort((a, b) => eagerness(world, b, t) - eagerness(world, a, t));
  return list[0]!;
}

describe('airport incentives', () => {
  it('big airports publish schemes for new destinations, not for routes others fly', () => {
    const { state } = startup(simTime(2027, 3, 1));
    const d = keenAirport(state.time);
    const s = schemeFor(world, state, ap('LOWW'), d);
    expect(s?.kind).toBe('scheme');
    expect(s?.off[0]).toBe(0.5);
    expect(s?.payback).toBe(false);
    expect(schemeFor(world, state, ap('LOWW'), ap('EGLL'))).toBeNull();
    // Heathrow is full: no scheme there.
    expect(schemeFor(world, state, ap('EGLL'), d)).toBeNull();
    expect(eagerness(world, ap('LOWW'), state.time)).toBe(0);
  });

  it('smaller airports deal within the rules of the time', () => {
    const t27 = startup(simTime(2027, 3, 1)).state;
    const d = keenAirport(t27.time);
    const now = dealFor(world, t27, d, ap('LOWW'));
    expect('refused' in now).toBe(false);
    if (!('refused' in now)) {
      expect(now.years).toBe(3);
      expect(now.off[0]).toBeLessThanOrEqual(0.5);
      expect(now.off[2]!).toBeLessThan(now.off[0]!);
      expect(now.payback).toBe(true);
    }
    const t10 = startup(simTime(2010, 3, 1)).state;
    const then = dealFor(world, t10, d, ap('LOWW'));
    if (!('refused' in then)) expect(then.years).toBe(5);
    const t90 = startup(simTime(1990, 3, 1)).state;
    expect(dealFor(world, t90, d, ap('LOWW'))).toEqual({ refused: 'era' });
  });

  it('ask, get an offer, open the route, save on charges, pay back when leaving early', () => {
    const { state, airlineId } = startup(simTime(2027, 3, 1));
    addAircraft(state, airlineId, 'A1', 'A320');
    const d = keenAirport(state.time);
    expect(applyCommand(state, world, { type: 'AskIncentive', airlineId, payload: { airportId: d.id, otherId: 'LOWW' } }).ok).toBe(true);
    expect(applyCommand(state, world, { type: 'AskIncentive', airlineId, payload: { airportId: d.id, otherId: 'LOWW' } })).toMatchObject({ ok: false, error: 'alreadyAsked' });
    advance(state, world, state.time + 30 * DAY);
    const airline = state.airlines[airlineId]!;
    const offer = airline.incentives!.offers[0]!;
    expect(offer.status).toBe('offered');
    expect(state.messages.some((m) => m.kind === 'incentiveOffer')).toBe(true);
    // Counted before the route flies (forecasts): the offer at the destination, Vienna's scheme at the hub.
    expect(incentiveAt(state, world, airline, d.id, 'LOWW')?.off).toBe(offer.off[0]);
    expect(incentiveAt(state, world, airline, 'LOWW', d.id)?.off).toBe(0.5);
    const opened = applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: d.id, aircraftId: 'A1', frequency: 7, fareFactor: 1 } } as never);
    expect(opened.ok).toBe(true);
    const contracts = airline.incentives!.contracts;
    expect(contracts.map((c) => c.kind).sort()).toEqual(['deal', 'scheme']);
    advance(state, world, state.time + 21 * DAY);
    const deal = contracts.find((c) => c.kind === 'deal')!;
    expect(deal.receivedUsd).toBeGreaterThan(0);
    expect(state.finance[airlineId]!.week.lines.incentives ?? 0).toBeGreaterThan(0);
    const owed = paybackUsd(deal, state.time);
    expect(owed).toBeGreaterThan(0);
    expect(applyCommand(state, world, { type: 'CloseRoute', airlineId, payload: { routeId: (opened as { id: string }).id } }).ok).toBe(true);
    expect(deal.status).toBe('broken');
    expect(state.ledger.some((l) => l.kind === 'incentivePayback')).toBe(true);
    // The scheme ends without payback.
    expect(contracts.find((c) => c.kind === 'scheme')!.paidBackUsd).toBeUndefined();
  }, slow(60_000));
});
