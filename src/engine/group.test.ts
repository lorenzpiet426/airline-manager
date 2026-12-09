// Phase 11.3: own subsidiary airlines (a second airline of the player's group).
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
import { applyCommand, type Command } from './commands';
import { balanceSheet } from './debt';
import { createGame } from './game';
import { groupIds, subsidiaryCosts } from './group';
import { addCandidate, headsOf, routeOutlook } from './managers';
import { buildRealAirlines } from './realAirlines';
import { slotHolding, slotNeeds } from './slots';
import { simTime } from './time';
import { DAYS_ALL } from './timetable';
import { playerConnections } from './transfers';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const A320 = getAircraftType('A20N');
const DAY = 24 * 60;

function startup() {
  const state = createGame({ seed: 3, startYear: 2026, startTime: simTime(2026, 3, 2), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
  const founded = applyCommand(state, world, {
    type: 'FoundAirline',
    payload: { name: 'Danube Air', iata: 'D7', icao: 'DNB', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' },
  });
  const parentId = (founded as { id: string }).id;
  for (const id of ['T1', 'T2', 'T3']) {
    state.aircraft[id] = {
      id, typeId: 'A20N', airlineId: parentId, registration: `OE-L${id}`, builtYear: 2020, seats: 180, cabin: economyCabin(A320, 180), status: 'active', deliveryAt: state.time, locationId: 'LOWW',
      lease: { lessor: 'AerCap', monthlyRent: { amount: 380_000, currency: 'USD' }, deposit: { amount: 760_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 1e6 },
    };
  }
  // No crews modelled here (they are tested elsewhere).
  delete state.airlines[parentId]!.crew;
  return { state, parentId };
}

const found = (state: ReturnType<typeof startup>['state'], parentId: string, over: Partial<Extract<Command, { type: 'FoundSubsidiary' }>['payload']> = {}) =>
  applyCommand(state, world, {
    type: 'FoundSubsidiary',
    airlineId: parentId,
    payload: { name: 'Danube Go', iata: 'G7', icao: 'DNG', primary: '#ffcc00', secondary: '#002b5c', hubId: 'LOWW', model: 'lowcost', capital: 40_000_000, ...over },
  });

const open = (state: ReturnType<typeof startup>['state'], airlineId: string, dest: string, aircraftId: string, dep: number) =>
  applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: dest, aircraftId: '', frequency: 0, fareFactor: 1, flights: [{ aircraftId, dep, days: DAYS_ALL, groundMin: 40 }] } });

describe('own subsidiaries (11.3)', () => {
  it('founding: rules, costs, a certificate after six months (nine abroad), no shareholders of its own', () => {
    const { state, parentId } = startup();
    const parent = state.airlines[parentId]!;
    const cash = parent.cash.amount;
    const { setup, minCapital } = subsidiaryCosts(state, parent);
    expect(found(state, parentId, { capital: minCapital - 1 })).toMatchObject({ ok: false, error: 'capitalTooLow' });
    expect(found(state, parentId, { iata: 'D7' })).toMatchObject({ ok: false, error: 'codeTaken' });
    // Only where the parent may open a base: home country or the EU single aviation market.
    expect(found(state, parentId, { hubId: 'KJFK' })).toMatchObject({ ok: false, error: 'baseNotAllowed' });
    const r = found(state, parentId);
    expect(r.ok).toBe(true);
    const sub = state.airlines[(r as { id: string }).id]!;
    expect(sub.parentId).toBe(parentId);
    expect(sub.business?.model).toBe('lowcost');
    expect(parent.cash.amount).toBeCloseTo(cash - 40_000_000 - setup, -1);
    expect(sub.cash.amount).toBe(40_000_000);
    expect((sub.certificateAt! - state.time) / DAY).toBeGreaterThan(180);
    expect((sub.certificateAt! - state.time) / DAY).toBeLessThan(186);
    expect(groupIds(state, sub.id)).toEqual([parentId, sub.id]);
    // The parent's balance sheet carries the subsidiary; shares and the board stay with the parent.
    expect(balanceSheet(state, parent).investments).toBeGreaterThanOrEqual(39_000_000);
    advance(state, world, state.time + DAY);
    expect(sub.equity).toBeUndefined();
    expect(sub.board).toBeUndefined();
    expect(parent.equity).toBeDefined();
    // A subsidiary abroad (EU single market, Palma) takes longer; a subsidiary can't found one itself.
    const abroad = found(state, parentId, { name: 'Danube Sun', iata: 'S7', icao: 'DNS', hubId: 'LEPA' });
    expect(abroad.ok).toBe(true);
    expect((state.airlines[(abroad as { id: string }).id]!.certificateAt! - state.time) / DAY).toBeGreaterThan(270);
    expect(found(state, sub.id, { name: 'X', iata: 'X7', icao: 'XXX' })).toMatchObject({ ok: false });
  });

  it('flies once the certificate is there; aircraft and money move within the group', () => {
    const { state, parentId } = startup();
    const subId = (found(state, parentId) as { id: string }).id;
    // An aircraft of the parent goes over (not one with flights).
    expect(open(state, parentId, 'LEPA', 'T1', 8 * 60).ok).toBe(true);
    expect(applyCommand(state, world, { type: 'TransferAircraft', airlineId: parentId, payload: { aircraftId: 'T1', toId: subId } })).toMatchObject({ ok: false, error: 'aircraftFlying' });
    expect(applyCommand(state, world, { type: 'TransferAircraft', airlineId: parentId, payload: { aircraftId: 'T2', toId: subId } }).ok).toBe(true);
    expect(state.aircraft.T2!.airlineId).toBe(subId);
    expect(open(state, subId, 'LGAV', 'T2', 7 * 60)).toMatchObject({ ok: false, error: 'noCertificate' });
    // Money: capital in, a dividend back only from cash it has.
    const before = state.airlines[subId]!.cash.amount;
    expect(applyCommand(state, world, { type: 'TransferCapital', airlineId: parentId, payload: { toId: subId, amount: 5_000_000 } }).ok).toBe(true);
    expect(state.airlines[subId]!.cash.amount).toBe(before + 5_000_000);
    expect(applyCommand(state, world, { type: 'TransferCapital', airlineId: subId, payload: { toId: parentId, amount: 1e12 } })).toMatchObject({ ok: false, error: 'insufficientCash' });
    advance(state, world, state.airlines[subId]!.certificateAt! + DAY);
    delete state.airlines[subId]!.crew;
    expect(open(state, subId, 'LGAV', 'T2', 7 * 60).ok).toBe(true);
    expect(state.messages.some((m) => m.kind === 'certificateReady' && m.airlineId === subId)).toBe(true);
  }, slow(60_000));

  it('group partners: the two airlines share a route’s travellers, slots and connecting passengers', () => {
    const { state, parentId } = startup();
    const subId = (found(state, parentId) as { id: string }).id;
    state.airlines[subId]!.certificateAt = state.time;
    for (const id of ['T2', 'T3']) applyCommand(state, world, { type: 'TransferAircraft', airlineId: parentId, payload: { aircraftId: id, toId: subId } });
    delete state.airlines[subId]!.crew;
    expect(open(state, parentId, 'LEPA', 'T1', 8 * 60).ok).toBe(true);
    const parentRoute = Object.values(state.routes).find((r) => r.airlineId === parentId)!;
    const alone = routeOutlook(state, world, parentRoute, 1, 1)!;
    // The subsidiary flies the same route an hour later: the parent loses some travellers to it (Palma has ≈ 44 flights
    // a week already, so one more daily flight takes a modest share; without the group rule nothing would change).
    expect(open(state, subId, 'LEPA', 'T2', 9 * 60).ok).toBe(true);
    // (Crews aren't part of this test: without a crew record no flight is cancelled for lack of crews.)
    for (const id of [parentId, subId]) delete state.airlines[id]!.crew;
    const shared = routeOutlook(state, world, parentRoute, 1, 1)!;
    expect(shared.revenue).toBeLessThan(alone.revenue * 0.96);
    // Slots are the group's: the subsidiary's flights count at the parent's slot airports too.
    // (The group holds Heathrow slots, as the parent would after buying them.)
    state.slots = { ...state.slots, EGLL: slotHolding(20) };
    expect(open(state, subId, 'EGLL', 'T3', 10 * 60).ok).toBe(true);
    expect(slotNeeds(state, world, parentId).has('EGLL')).toBe(true);
    // Connecting at the shared hub: the legs of both airlines' routes come from one calculation.
    const legs = playerConnections(world, state, parentId, 'LOWW').legs;
    const subRoutes = Object.values(state.routes).filter((r) => r.airlineId === subId).map((r) => r.id);
    expect(subRoutes.every((id) => legs.has(id))).toBe(true);
    expect(legs.has(parentRoute.id)).toBe(true);
  }, slow(60_000));

  it('its founding team plans the first aircraft from about three months before the certificate', () => {
    const { state, parentId } = startup();
    const subId = (found(state, parentId) as { id: string }).id;
    const cert = state.airlines[subId]!.certificateAt!;
    // No start-up plans while the certificate is far away (no rent for parked aircraft).
    advance(state, world, cert - 100 * DAY);
    expect(state.airlines[subId]!.mgmt?.reviewed.startupCount ?? 0).toBe(0);
    advance(state, world, cert - 80 * DAY);
    expect(state.airlines[subId]!.mgmt!.reviewed.startupCount ?? 0).toBeGreaterThan(0);
  }, slow(120_000));

  it('a subsidiary without money gets it from its parent', () => {
    const { state, parentId } = startup();
    const subId = (found(state, parentId) as { id: string }).id;
    const sub = state.airlines[subId]!;
    sub.cash = { amount: -2_000_000, currency: sub.currency };
    sub.cashNegativeSince = state.time;
    const parentCash = state.airlines[parentId]!.cash.amount;
    advance(state, world, state.time + 16 * DAY);
    expect(sub.cash.amount).toBeGreaterThanOrEqual(0);
    expect(state.airlines[parentId]!.cash.amount).toBeLessThan(parentCash - 2_000_000);
    expect(state.messages.some((m) => m.kind === 'groupSupport')).toBe(true);
  }, slow(60_000));

  it('the parent\'s heads plan for a subsidiary without its own (an idle aircraft gets routes); purchases leave its cash', () => {
    const { state, parentId } = startup();
    expect(found(state, parentId, { model: 'ulcc' as never })).toMatchObject({ ok: false, error: 'modelInvalid' });
    const subId = (found(state, parentId, { model: 'ultralowcost' }) as { id: string }).id;
    const sub = state.airlines[subId]!;
    delete sub.crew;
    // The parent has a head of network; the subsidiary none.
    const mg = state.airlines[parentId]!.mgmt!;
    const c = mg.candidates.find((x) => x.dept === 'network') ?? addCandidate(state, world, state.airlines[parentId]!, 'network');
    expect(applyCommand(state, world, { type: 'HireManager', airlineId: parentId, payload: { candidateId: c.id } }).ok).toBe(true);
    expect(headsOf(state, sub).network?.id).toBe(c.id);
    expect(headsOf(state, sub).hr).toBeUndefined();
    // An aircraft of the subsidiary (bought with its own money), after the certificate.
    const offer = state.market.sales.filter((o) => o.priceUsd < 30_000_000 && o.seats >= 100 && o.seats <= 200).sort((x, y) => x.deliveryDays - y.deliveryDays)[0]!;
    const cash = sub.cash.amount;
    expect(applyCommand(state, world, { type: 'BuyAircraft', airlineId: subId, payload: { offerId: offer.id } }).ok).toBe(true);
    expect(sub.cash.amount).toBeLessThan(cash - 0.5 * offer.priceUsd);
    expect(state.ledger.some((l) => l.airlineId === subId && l.kind === 'purchase')).toBe(true);
    sub.certificateAt = state.time;
    advance(state, world, state.time + (offer.deliveryDays + 21) * DAY);
    const routes = Object.values(state.routes).filter((r) => r.airlineId === subId).length;
    const ideas = sub.mgmt!.proposals.some((p) => p.dept === 'network') || state.messages.some((m) => m.airlineId === subId && m.kind === 'noProfitableRoute');
    expect(routes > 0 || ideas).toBe(true);
  }, slow(120_000));
});
