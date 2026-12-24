// Standard cabin layouts and the head of product (2026-12-08).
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
import { economyCabin, standardCabin } from './cabins';
import { applyCommand } from './commands';
import { schedule } from './core';
import { createGame } from './game';
import { layoutStatus } from './layouts';
import { ensureMaint } from './maintenance';
import { addCandidate, hireManager } from './managers';
import { buildRealAirlines } from './realAirlines';
import type { GameState } from './state';
import { addMonths, simTime } from './time';
import { DAYS_ALL } from './timetable';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const DAY = 1440;
const A320 = getAircraftType('A20N');
const EUROPE = standardCabin(A320, 'twoShort');

function startup() {
  const state = createGame({ seed: 9, startYear: 2026, startTime: simTime(2027, 2, 1), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
  const founded = applyCommand(state, world, {
    type: 'FoundAirline',
    payload: { name: 'Danube Air', iata: 'D7', icao: 'DNB', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' },
  });
  const airlineId = (founded as { id: string }).id;
  delete state.airlines[airlineId]!.crew;
  const add = (id: string, cabin = economyCabin(A320, 186), status: 'active' | 'delivering' = 'active') => {
    state.aircraft[id] = {
      id, typeId: 'A20N', airlineId, registration: `OE-L${id}`, builtYear: 2019, seats: 186, cabin, status, deliveryAt: state.time + (status === 'delivering' ? 10 * DAY : 0), locationId: 'LOWW',
      lease: { lessor: 'AerCap', monthlyRent: { amount: 380_000, currency: 'USD' }, deposit: { amount: 760_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 1e7 },
    };
    ensureMaint(state, state.aircraft[id]!);
  };
  return { state, airlineId, add };
}
const layout = (state: GameState, airlineId: string, name: string, cabin = EUROPE) =>
  applyCommand(state, world, { type: 'SetLayout', airlineId, payload: { typeId: 'A20N', name, cabin } });

describe('standard cabin layouts', () => {
  it('up to three per type; aircraft already in the cabin count as standard; others wait for a refit', () => {
    const { state, airlineId, add } = startup();
    add('T1', EUROPE);
    add('T2');
    const r = layout(state, airlineId, 'A320 Europe');
    expect(r.ok).toBe(true);
    const airline = state.airlines[airlineId]!;
    expect(layoutStatus(airline, state.aircraft.T1!)).toBe('standard');
    expect(layoutStatus(airline, state.aircraft.T2!)).toBe('none');
    expect(layout(state, airlineId, 'A320 Leisure', standardCabin(A320, 'dense')).ok).toBe(true);
    expect(layout(state, airlineId, 'A320 Single', standardCabin(A320, 'single')).ok).toBe(true);
    expect(layout(state, airlineId, 'A320 Four')).toMatchObject({ ok: false, error: 'tooManyLayouts' });
    // Now: paid, out of service for the refit's days.
    const cash = airline.cash.amount;
    const id = (r as { id: string }).id;
    expect(applyCommand(state, world, { type: 'AssignLayout', airlineId, payload: { aircraftId: 'T2', layoutId: id, when: 'now' } }).ok).toBe(true);
    expect(airline.cash.amount).toBeLessThan(cash);
    expect(state.aircraft.T2!.refitUntil).toBeGreaterThan(state.time);
    expect(layoutStatus(airline, state.aircraft.T2!)).toBe('standard');
  });

  it('a new aircraft arrives in the type\'s first layout, free', () => {
    const { state, airlineId, add } = startup();
    layout(state, airlineId, 'A320 Europe');
    add('T3', economyCabin(A320, 180), 'delivering');
    schedule(state, { at: state.aircraft.T3!.deliveryAt, kind: 'delivery', aircraftId: 'T3' });
    advance(state, world, state.time + 11 * DAY);
    const a = state.aircraft.T3!;
    expect(a.status).toBe('active');
    expect(JSON.stringify(a.cabin)).toBe(JSON.stringify(EUROPE));
    // Nothing paid for the cabin.
    expect(state.ledger.some((l) => l.kind === 'refit' && l.ref === 'T3')).toBe(false);
  });

  it('with the next heavy check: refitted in the hangar, no extra days unless the refit takes longer', () => {
    const { state, airlineId, add } = startup();
    add('T4');
    const id = (layout(state, airlineId, 'A320 Europe') as { id: string }).id;
    expect(applyCommand(state, world, { type: 'AssignLayout', airlineId, payload: { aircraftId: 'T4', layoutId: id, when: 'atCheck' } }).ok).toBe(true);
    const a = state.aircraft.T4!;
    expect(a.refitAtCheck).toBe(true);
    expect(layoutStatus(state.airlines[airlineId]!, a)).toBe('refitDue');
    // The C-check comes due now.
    a.maint!.c = { at: addMonths(state.time, -36), fh: a.maint!.fh - 2000 };
    advance(state, world, state.time + 3 * DAY);
    expect(a.maint!.inCheck?.kind).toBe('C');
    expect(layoutStatus(state.airlines[airlineId]!, a)).toBe('standard');
    expect(state.ledger.some((l) => l.kind === 'refit' && l.ref === 'T4')).toBe(true);
    expect(state.messages.some((m) => m.kind === 'layoutRefit')).toBe(true);
  });

  it('a cabin refurbishment with the next heavy check: new seats in the same layout, the cabin counts as new', () => {
    const { state, airlineId, add } = startup();
    add('T7');
    const a = state.aircraft.T7!;
    a.builtYear = 2005;
    const cabin = JSON.stringify(a.cabin);
    expect(applyCommand(state, world, { type: 'RefurbishCabin', airlineId, payload: { aircraftId: 'T7', when: 'atCheck' } }).ok).toBe(true);
    expect(a.refurbishAtCheck).toBe(true);
    a.maint!.c = { at: addMonths(state.time, -36), fh: a.maint!.fh - 2000 };
    advance(state, world, state.time + 3 * DAY);
    expect(a.refurbishAtCheck).toBeUndefined();
    expect(a.cabinYear).toBe(2027);
    expect(JSON.stringify(a.cabin)).toBe(cabin);
    expect(state.ledger.some((l) => l.kind === 'refit' && l.ref === 'T7' && l.amount.amount < 0)).toBe(true);
    expect(state.messages.some((m) => m.kind === 'cabinRefurbished')).toBe(true);
  });

  it('the head of product proposes refurbishing tired cabins when the brand is worth more than the work', () => {
    const { state, airlineId, add } = startup();
    for (const [id, dest] of [['T8', 'LGAV'], ['T9', 'EPKK']] as const) {
      add(id);
      state.aircraft[id]!.builtYear = 2004;
      applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: dest, aircraftId: '', frequency: 0, fareFactor: 1, flights: [{ aircraftId: id, dep: 8 * 60, days: DAYS_ALL, groundMin: 45 }] } });
    }
    const airline = state.airlines[airlineId]!;
    const mg = airline.mgmt!;
    const c = mg.candidates.find((x) => x.dept === 'product') ?? addCandidate(state, world, airline, 'product');
    c.skill = 4;
    expect(hireManager(state, world, airlineId, c.id)).toBeNull();
    mg.delegation.product = 'approve';
    advance(state, world, simTime(2027, 2, 25) + 60);
    const p = mg.proposals.find((x) => x.kind === 'refurbish' || (x.options ?? []).some((o) => o.kind === 'refurbish'));
    expect(p).toBeDefined();
    const o = (p!.options ?? [p!])[0]!;
    expect(Number(o.params.count)).toBe(2);
    expect(o.forecastUsd ?? 0).toBeGreaterThan(0);
    expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId, payload: { id: p!.id, ...(p!.options ? { optionId: o.id } : {}) } }).ok).toBe(true);
    expect(state.aircraft.T8!.refurbishAtCheck).toBe(true);
  }, slow(120_000));

  it('the head of product proposes layouts from the routes flown, then refits', () => {
    const { state, airlineId, add } = startup();
    add('T5');
    add('T6', standardCabin(A320, 'dense'));
    for (const [id, dest] of [['T5', 'LGAV'], ['T6', 'EPKK']] as const) {
      applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: dest, aircraftId: '', frequency: 0, fareFactor: 1, flights: [{ aircraftId: id, dep: 8 * 60, days: DAYS_ALL, groundMin: 45 }] } });
    }
    const mg = state.airlines[airlineId]!.mgmt!;
    const c = mg.candidates.find((x) => x.dept === 'product') ?? addCandidate(state, world, state.airlines[airlineId]!, 'product');
    c.skill = 3;
    expect(hireManager(state, world, airlineId, c.id)).toBeNull();
    // To the 25th of the month (the head of product's review before the management meeting).
    advance(state, world, simTime(2027, 2, 25) + 60);
    const p = mg.proposals.find((x) => x.kind === 'createLayout');
    expect(p).toBeDefined();
    expect(p!.options!.length).toBeGreaterThanOrEqual(2);
    expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId, payload: { id: p!.id, optionId: p!.options![0]!.id } }).ok).toBe(true);
    expect(state.airlines[airlineId]!.layouts!.length).toBe(1);
    // A month later: refits for the aircraft not in it.
    advance(state, world, simTime(2027, 3, 25) + 60);
    expect(mg.proposals.some((x) => x.kind === 'refitAtCheck' || x.kind === 'refitNow')).toBe(true);
  }, slow(120_000));
});
