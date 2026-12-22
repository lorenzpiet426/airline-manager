// Winter work for aircraft (2026-12-12): parking, winter sub-leases, winter wet-leases, summer-only leases, seasonal
// crew contracts and the head of fleet's winter plan.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import winterJson from '../data/generated/routes-eurostat-winter.json';
import { getAircraftType } from '../data/aircraft';
import { SUMMER_LEASE_RENT, WINTER_ACMI_COUNTRIES } from '../data/winter';
import type { Airport, Country } from '../data/types';
import { advance } from './advance';
import { economyCabin } from './cabins';
import { checkBid } from './charter';
import { applyCommand, summerLeaseEnd } from './commands';
import { crewPayPerDayUsd, grantCrewForNeeds } from './crews';
import { createGame } from './game';
import { ensureMaint } from './maintenance';
import { addCandidate, ensureMgmt, hireManager } from './managers';
import { buildRealAirlines } from './realAirlines';
import { grounded } from './schedule';
import { iataSeasonAt } from './seasons';
import type { GameState } from './state';
import { simTime } from './time';
import { DAYS_ALL } from './timetable';
import { nextWinter, winterPlanReview } from './winter';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson, undefined, undefined, winterJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const A320 = getAircraftType('A20N');
const DAY = 1440;

function startup(ids = ['T1']) {
  const state = createGame({ seed: 3, startYear: 2026, startTime: simTime(2027, 8, 2), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
  const id = (applyCommand(state, world, {
    type: 'FoundAirline',
    payload: { name: 'Sun Air', iata: 'S6', icao: 'SUN', primary: '#f5a000', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human', model: 'leisure' },
  }) as { id: string }).id;
  for (const t of ids) {
    state.aircraft[t] = {
      id: t, typeId: 'A20N', airlineId: id, registration: `OE-L${t}`, builtYear: 2019, seats: 180, cabin: economyCabin(A320, 180), status: 'active', deliveryAt: state.time, locationId: 'LOWW',
      lease: { lessor: 'AerCap', monthlyRent: { amount: 380_000, currency: 'USD' }, deposit: { amount: 760_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 1e7 },
    };
    ensureMaint(state, state.aircraft[t]!);
  }
  return { state, id };
}
const open = (state: GameState, id: string, dest: string, aircraftId: string, dep: number, season?: { kind: 'summer' | 'winter' }) =>
  applyCommand(state, world, { type: 'OpenRoute', airlineId: id, payload: { destinationId: dest, aircraftId: '', frequency: 0, fareFactor: 1, ...(season ? { season } : {}), flights: [{ aircraftId, dep, days: DAYS_ALL, groundMin: 45 }] } });

describe('winter work for aircraft', () => {
  it('parks an aircraft with only summer routes: grounded in winter, no winter routes, storage paid, back for the summer', () => {
    const { state, id } = startup(['T1', 'T2']);
    expect(open(state, id, 'LEPA', 'T1', 7 * 60, { kind: 'summer' }).ok).toBe(true);
    expect(open(state, id, 'LGAV', 'T2', 7 * 60).ok).toBe(true);
    // An aircraft flying all year can't be parked.
    expect(applyCommand(state, world, { type: 'WinterAircraft', airlineId: id, payload: { aircraftId: 'T2', action: 'park' } })).toMatchObject({ ok: false, error: 'aircraftWinterFlights' });
    expect(applyCommand(state, world, { type: 'WinterAircraft', airlineId: id, payload: { aircraftId: 'T1', action: 'park' } }).ok).toBe(true);
    // (Checked at once: the message log only keeps the last 200.)
    expect(state.messages.some((m) => m.kind === 'winterParked')).toBe(true);
    const [from, until] = nextWinter(state.time);
    const a = state.aircraft.T1!;
    expect(a.winter).toMatchObject({ kind: 'park', from, until });
    expect(grounded(a, from + 10 * DAY)).toBe(true);
    expect(grounded(a, from - DAY)).toBe(false);
    // Winter routes on it are refused, summer routes still fine.
    expect(open(state, id, 'LOWI', 'T1', 18 * 60, { kind: 'winter' })).toMatchObject({ ok: false, error: 'aircraftAway' });
    expect(open(state, id, 'LIRF', 'T1', 15 * 60, { kind: 'summer' }).ok).toBe(true);
    const cash = state.airlines[id]!.cash.amount;
    advance(state, world, from + 20 * DAY);
    expect(state.ledger.filter((l) => l.airlineId === id && l.kind === 'business' && l.at > from).length).toBeGreaterThan(10);
    expect(state.airlines[id]!.cash.amount).toBeLessThan(cash);
    advance(state, world, until + 2 * DAY);
    expect(state.aircraft.T1!.winter).toBeUndefined();
    expect(state.messages.some((m) => m.kind === 'winterBack')).toBe(true);
  }, slow(120_000));

  it('sub-leases an aircraft for the winter (rent in, handover cost) and leases another only for the summer', () => {
    const { state, id } = startup();
    expect(open(state, id, 'LEPA', 'T1', 7 * 60, { kind: 'summer' }).ok).toBe(true);
    const cash = state.airlines[id]!.cash.amount;
    expect(applyCommand(state, world, { type: 'WinterAircraft', airlineId: id, payload: { aircraftId: 'T1', action: 'sublease' } }).ok).toBe(true);
    const w = state.aircraft.T1!.winter!;
    expect(w.kind).toBe('sublease');
    expect(w.rentUsd).toBeGreaterThan(50_000);
    expect(w.lessee).toBeTruthy();
    expect(state.airlines[id]!.cash.amount).toBeLessThan(cash);
    // Summer-only leases: delivered for the summer, back at its end, dearer.
    const winter = iataSeasonAt(simTime(2028, 1, 10));
    expect(summerLeaseEnd(winter.end - 20 * DAY)).toBe(iataSeasonAt(winter.end).end);
    expect(summerLeaseEnd(winter.start + 10 * DAY)).toBeNull();
    const offer = state.market.offers.find((o) => summerLeaseEnd(state.time + o.deliveryDays * DAY + 540) !== null);
    if (offer) {
      const r = applyCommand(state, world, { type: 'LeaseAircraft', airlineId: id, payload: { offerId: offer.id, summer: true } });
      expect(r.ok).toBe(true);
      const leased = state.aircraft[(r as { id: string }).id]!;
      expect(leased.lease!.summer).toBe(true);
      expect(leased.lease!.monthlyRent.amount).toBe(Math.round(offer.monthlyRent.amount * SUMMER_LEASE_RENT));
      expect(leased.lease!.endAt).toBe(iataSeasonAt(leased.deliveryAt).end);
    }
  });

  it('seasonal crew contracts: in winter crews not needed are not paid', () => {
    const { state, id } = startup(['T1', 'T2']);
    expect(open(state, id, 'LEPA', 'T1', 7 * 60, { kind: 'summer' }).ok).toBe(true);
    expect(open(state, id, 'LGAV', 'T2', 7 * 60).ok).toBe(true);
    grantCrewForNeeds(state, world, id);
    const airline = state.airlines[id]!;
    state.time = nextWinter(state.time)[0] + 5 * DAY;
    expect(applyCommand(state, world, { type: 'SetSeasonalCrew', airlineId: id, payload: { share: 0 } }).ok).toBe(true);
    const none = crewPayPerDayUsd(state, world, airline);
    expect(applyCommand(state, world, { type: 'SetSeasonalCrew', airlineId: id, payload: { share: 0.4 } }).ok).toBe(true);
    const seasonal = crewPayPerDayUsd(state, world, airline);
    expect(seasonal).toBeLessThan(none * 0.8);
    expect(seasonal).toBeGreaterThan(none * 0.5);
    expect(applyCommand(state, world, { type: 'SetSeasonalCrew', airlineId: id, payload: { share: 0.9 } })).toMatchObject({ ok: false, error: 'seasonalInvalid' });
  });

  it('winter wet-lease requests come from the other hemisphere; an aircraft with summer routes can take one; the head of fleet plans the winter', () => {
    const { state, id } = startup(['T1', 'T2']);
    expect(open(state, id, 'LEPA', 'T1', 7 * 60, { kind: 'summer' }).ok).toBe(true);
    expect(open(state, id, 'LGIR', 'T2', 7 * 60, { kind: 'summer' }).ok).toBe(true);
    advance(state, world, state.time + 40 * DAY);
    const [from, until] = nextWinter(state.time);
    const winterTenders = Object.values(state.charter?.tenders ?? {}).filter((t) => t.kind === 'acmi' && t.from >= from - DAY && t.until <= until + DAY);
    expect(winterTenders.length).toBeGreaterThan(0);
    for (const t of winterTenders) expect(WINTER_ACMI_COUNTRIES.has(world.airportById.get(t.originId)!.country)).toBe(true);
    const narrow = winterTenders.find((t) => !t.wide);
    if (narrow) expect(checkBid(state, world, narrow, { airlineId: id, aircraftId: 'T1', priceUsd: narrow.refUsd })).toBeNull();
    // The head of fleet's plan: one option per aircraft idle in winter.
    const airline = state.airlines[id]!;
    ensureMgmt(state, world);
    const c = airline.mgmt!.candidates.find((x) => x.dept === 'fleet') ?? addCandidate(state, world, airline, 'fleet');
    c.skill = 5;
    expect(hireManager(state, world, id, c.id)).toBeNull();
    airline.mgmt!.reviewed = {};
    airline.mgmt!.proposals = airline.mgmt!.proposals.filter((p) => p.kind !== 'winterPlan');
    state.time = simTime(2027, 9, 10);
    winterPlanReview(state, world, airline, airline.mgmt!.heads.fleet!);
    const plan = airline.mgmt!.proposals.find((p) => p.kind === 'winterPlan');
    expect(plan?.options?.length).toBe(2);
    expect(plan!.options!.every((o) => o.kind.startsWith('winter_'))).toBe(true);
    expect(applyCommand(state, world, plan!.command).ok).toBe(true);
  }, slow(120_000));
});
