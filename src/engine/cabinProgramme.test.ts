// Cabin programmes (2026-12-26): signing, approval, delays, the first aircraft, one after the other, stopping.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import { getAircraftType } from '../data/aircraft';
import { SEAT_MODELS } from '../data/seatModels';
import type { Airport, Country } from '../data/types';
import { cabinProgrammesDailyStep, planProgramme, programmesWithCheck, unapprovedSeats, type ProgrammeDraft } from './cabinProgramme';
import { economyCabin, PRODUCTS, refitQuote, sectionScore, seatScore, standardCabin, validateCabin } from './cabins';
import { applyCommand } from './commands';
import { createGame } from './game';
import { arrivingCabin, layoutStatus } from './layouts';
import { ensureMaint } from './maintenance';
import { betterCabins } from './product';
import type { CabinLayout, GameState } from './state';
import { simTime } from './time';
import { buildEngineWorld } from './world';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);
const DAY = 1440;
const B789 = getAircraftType('B789');
const A20N = getAircraftType('A20N');

function startup(fleet: [string, string, CabinLayout][]) {
  const state = createGame({ seed: 5, startYear: 2026, startTime: simTime(2029, 1, 5), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
  const r = applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Danube Air', iata: 'D7', icao: 'DNB', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } });
  const airlineId = (r as { id: string }).id;
  delete state.airlines[airlineId]!.crew;
  for (const [id, typeId, cabin] of fleet) {
    state.aircraft[id] = {
      id, typeId, airlineId, registration: `OE-${id}`, builtYear: 2016, seats: cabin.reduce((n, s) => n + s.seats, 0), cabin, status: 'active', deliveryAt: state.time - 30 * DAY, locationId: 'LOWW',
      lease: { lessor: 'AerCap', monthlyRent: { amount: 600_000, currency: 'USD' }, deposit: { amount: 0, currency: 'USD' }, startAt: state.time, endAt: simTime(2045, 1, 1) },
    };
    ensureMaint(state, state.aircraft[id]!);
  }
  state.airlines[airlineId]!.cash.amount = 400_000_000;
  return { state, airlineId, airline: state.airlines[airlineId]! };
}
/** Only the programmes' own day (and hangar visits ending). */
function run(state: GameState, days: number, until: () => boolean = () => false) {
  for (let i = 0; i < days && !until(); i++) {
    state.time += DAY;
    for (const a of Object.values(state.aircraft)) if (a.refitUntil !== undefined && a.refitUntil <= state.time) delete a.refitUntil;
    cabinProgrammesDailyStep(state);
  }
}
const old = standardCabin(B789, 'twoLong');
const doors = (): CabinLayout => betterCabinsOf()!;
const betterCabinsOf = () => {
  const { state } = startup([]);
  return betterCabins(state, B789, old, false).map((c) => c.cabin).find((c) => c[0]!.product === 'door');
};

describe('seats by real makers', () => {
  it('every model belongs to a product and stays close to its usual seat', () => {
    expect(new Set(SEAT_MODELS.map((m) => m.id)).size).toBe(SEAT_MODELS.length);
    for (const m of SEAT_MODELS) {
      expect(PRODUCTS[m.product]).toBeDefined();
      expect(m.price).toBeGreaterThan(0.7);
      expect(m.price).toBeLessThan(1.5);
      expect(Math.max(...m.comfort.map(Math.abs))).toBeLessThanOrEqual(3);
    }
  });
  it('a named seat changes rating and price; a seat of another kind is refused; the same kind by another maker is new', () => {
    const flat = { cls: 'J', product: 'flat', pitch: 46, seats: 28 } as const;
    expect(sectionScore(flat, 1)).toBe(seatScore('flat', 46, 1));
    expect(sectionScore({ ...flat, model: 'vantagexl' }, 1)).toBeCloseTo(seatScore('flat', 46, 1) + 3);
    expect(sectionScore({ ...flat, finish: 'own' }, 1)).toBeCloseTo(seatScore('flat', 46, 1) + 3.5);
    expect(validateCabin(B789, [{ ...flat, model: 'cl3710' }])).toBe('productInvalid');
    const named = old.map((s) => (s.cls === 'J' ? { ...s, model: 'cirrus' } : s));
    expect(refitQuote(B789, old, named).newSeats).toBe(old[0]!.seats);
  });
});

describe('cabin programmes', () => {
  it('seats new to the type need one; economy seats and cabins already flown do not', () => {
    const { state, airlineId, airline } = startup([['T1', 'A20N', economyCabin(A20N, 180)], ['T2', 'B789', old]]);
    expect(unapprovedSeats(state, airline, 'A20N', standardCabin(A20N, 'twoShort'))).toEqual([]);
    expect(unapprovedSeats(state, airline, 'B789', doors()).map((s) => s.cls)).toEqual(['J']);
    expect(applyCommand(state, world, { type: 'RefitCabin', airlineId, payload: { aircraftId: 'T2', cabin: doors() } })).toMatchObject({ ok: false, error: 'needsProgramme' });
  });

  it('runs from signing to the last aircraft; the cabin becomes the standard one; money adds up', () => {
    const { state, airlineId, airline } = startup([['T1', 'B789', old], ['T2', 'B789', old], ['T3', 'B789', old], ['T4', 'B789', old]]);
    const draft: ProgrammeDraft = { kind: 'seats', typeId: 'B789', name: 'Suites', cabin: doors(), lines: 2, restSummer: false };
    const plan = planProgramme(state, airline, draft);
    if ('error' in plan) throw new Error(plan.error);
    expect(plan.aircraft).toHaveLength(4);
    // More than a year until the first aircraft flies it, weeks out of service each.
    expect(plan.designMonths + plan.approvalMonths).toBeGreaterThanOrEqual(15);
    expect(plan.days).toBeGreaterThan(10);
    expect(plan.upfrontUsd).toBeLessThan(plan.budgetUsd * 0.5);
    const cash = airline.cash.amount;
    expect(applyCommand(state, world, { type: 'StartCabinProgramme', airlineId, payload: draft }).ok).toBe(true);
    expect(airline.cash.amount).toBeLessThan(cash);
    expect(applyCommand(state, world, { type: 'StartCabinProgramme', airlineId, payload: draft })).toMatchObject({ ok: false, error: 'programmeRunning' });
    const p = airline.cabinProgrammes![0]!;
    run(state, 3000, () => p.stage === 'first');
    expect(p.done).toHaveLength(1);
    expect(state.time).toBeGreaterThanOrEqual(p.expectedFirst);
    // On trial: not for the others yet, and not what new aircraft arrive with.
    expect(unapprovedSeats(state, airline, 'B789', doors())).toHaveLength(1);
    expect(airline.layouts ?? []).toHaveLength(0);
    let most = 0;
    run(state, 3000, () => {
      most = Math.max(most, Object.values(state.aircraft).filter((a) => a.refitUntil !== undefined).length);
      return p.stage === 'done';
    });
    expect(most).toBe(2);
    expect(p.done).toHaveLength(4);
    for (const a of Object.values(state.aircraft)) {
      expect(layoutStatus(airline, a)).toBe('standard');
      expect(a.cabin[0]!.product).toBe('door');
      expect(a.cabinDepreciation!.perDay).toBeGreaterThan(0);
    }
    expect(arrivingCabin(airline, 'B789', old)).toEqual(p.cabin);
    expect(Math.abs(p.spentUsd / p.budgetUsd - 1)).toBeLessThan(0.08);
    expect(Math.abs(p.sharedLeft)).toBeLessThan(1);
    for (const kind of ['cabinProgStart', 'cabinProgFirst', 'cabinProgApproved', 'cabinProgDone']) expect(state.messages.some((m) => m.kind === kind)).toBe(true);
  });

  it('is late about as often as announced', () => {
    let late = 0;
    let chance = 0;
    const cabin = doors();
    const { state, airlineId, airline } = startup([['T1', 'B789', old]]);
    for (let i = 0; i < 60; i++) {
      state.seed = 100 + i;
      airline.cabinProgrammes = [];
      airline.cash.amount = 400_000_000;
      const draft: ProgrammeDraft = { kind: 'seats', typeId: 'B789', cabin };
      const plan = planProgramme(state, airline, draft);
      if ('error' in plan) throw new Error(plan.error);
      chance = plan.delayChance;
      applyCommand(state, world, { type: 'StartCabinProgramme', airlineId, payload: draft });
      if (airline.cabinProgrammes![0]!.delayDays > 0) late++;
    }
    expect(Math.abs(late / 60 - chance)).toBeLessThan(0.17);
  });

  it('rests in the summer peak, waits when paused or short of cash, and goes along with a heavy check', () => {
    const { state, airlineId, airline } = startup([['T1', 'B789', old], ['T2', 'B789', old], ['T3', 'B789', old], ['T4', 'B789', old], ['T5', 'B789', old]]);
    applyCommand(state, world, { type: 'StartCabinProgramme', airlineId, payload: { kind: 'seats', typeId: 'B789', cabin: doors() } });
    const p = airline.cabinProgrammes![0]!;
    run(state, 3000, () => p.stage === 'rollout');
    const done = p.done.length;
    const day = (t: number) => new Date(Date.UTC(1950, 0, 1) + t * 60_000);
    applyCommand(state, world, { type: 'ChangeCabinProgramme', airlineId, payload: { id: p.id, paused: true } });
    run(state, 400, () => day(state.time).getUTCMonth() === 6);
    expect(p.done).toHaveLength(done);
    applyCommand(state, world, { type: 'ChangeCabinProgramme', airlineId, payload: { id: p.id, paused: false } });
    run(state, 30);
    expect(p.done).toHaveLength(done);
    const waiting = state.aircraft[p.queue[0]!]!;
    expect(programmesWithCheck(state, waiting)).toBeGreaterThan(5);
    expect(waiting.cabin[0]!.product).toBe('door');
    run(state, 60, () => day(state.time).getUTCMonth() === 9);
    airline.cash.amount = 1000;
    const n = p.done.length;
    run(state, 60);
    expect(p.done).toHaveLength(n);
    expect(p.short).toBe(true);
    // Stopping: what no aircraft carries yet is lost.
    expect(applyCommand(state, world, { type: 'ChangeCabinProgramme', airlineId, payload: { id: p.id, stop: true } }).ok).toBe(true);
    expect(p.stage).toBe('stopped');
    expect(state.finance[airlineId]!.week.lines.disposals).toBeGreaterThan(0);
  });

  it('Wi-Fi new to a type comes in a programme too; paid instead of free does not', () => {
    const cabin = economyCabin(A20N, 180);
    const { state, airlineId, airline } = startup([['T1', 'A20N', cabin], ['T2', 'A20N', cabin]]);
    for (const a of Object.values(state.aircraft)) a.onboard = { wifi: 'none', ife: 'none' };
    expect(applyCommand(state, world, { type: 'SetOnboard', airlineId, payload: { aircraftId: 'T1', wifi: 'free', ife: 'none' } })).toMatchObject({ ok: false, error: 'needsProgramme' });
    expect(applyCommand(state, world, { type: 'StartCabinProgramme', airlineId, payload: { kind: 'wifi', typeId: 'A20N', wifi: 'free', ife: 'none', supplier: 'viasat', restSummer: false } }).ok).toBe(true);
    const p = airline.cabinProgrammes![0]!;
    run(state, 1500, () => p.stage === 'done');
    expect(p.done).toHaveLength(2);
    expect(state.aircraft.T2!.onboard).toEqual({ wifi: 'free', tech: 'ka', ife: 'none' });
    expect(state.aircraft.T2!.onboardDepreciation!.perDay).toBeGreaterThan(0);
    expect(applyCommand(state, world, { type: 'SetOnboard', airlineId, payload: { aircraftId: 'T1', wifi: 'paid', ife: 'none' } }).ok).toBe(true);
  });
});
