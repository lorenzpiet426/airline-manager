// Start-up plans and later planning follow the business model (2026-12-09): aircraft, cabin, destinations, fares,
// strategies, and charter series for leisure start-ups.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import { getAircraftType } from '../data/aircraft';
import type { ModelId } from '../data/businessModels';
import { HOLIDAY_AIRPORTS } from '../data/charter';
import { MODEL_PLANS, THIN_ABROAD_KM } from '../data/modelPlans';
import type { Airport, Country } from '../data/types';
import { advance } from './advance';
import { applyCommand, type Command } from './commands';
import { ensureCharter } from './charter';
import { createGame } from './game';
import { distanceKm } from './geo';
import { entryFares } from './managers';
import { modelCabin, modelDestinations } from './modelPlans';
import { buildRealAirlines } from './realAirlines';
import { simTime } from './time';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);

function found(model: ModelId, hubId = 'EDDB') {
  const state = createGame({ seed: 4, startYear: 2026, startTime: simTime(2026, 3, 2), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' }, world);
  const r = applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Test Air', iata: 'T7', icao: 'TST', primary: '#c8102e', secondary: '#ffffff', hubId, capitalEur: 75_000_000, controller: 'human', model } });
  const airlineId = (r as { id: string }).id;
  return { state, airlineId, airline: state.airlines[airlineId]! };
}

type Items = { payload: { items: { offerId: string; how: string; cabin?: { cls: string; pitch: number; seats: number }[]; plan: { destinations: string[] } }[] } };
const offerType = (state: ReturnType<typeof found>['state'], i: Items['payload']['items'][number]) =>
  getAircraftType((state.market.offers.find((o) => o.id === i.offerId) ?? state.market.sales.find((o) => o.id === i.offerId))!.typeId);

describe('business model plans', () => {
  it('a low-cost start-up plans one narrow-body family in a dense all-economy cabin, by strategy, at low entry fares', () => {
    const { state, airlineId } = found('lowcost');
    advance(state, world, state.time + 2 * 1440);
    const p = state.airlines[airlineId]!.mgmt!.proposals.find((x) => x.kind === 'startupPlan')!;
    expect(p).toBeDefined();
    const options = p.options ?? [p];
    for (const o of options) {
      expect(MODEL_PLANS.lowcost.strategies.map((s) => s.id)).toContain(o.params.strategy);
      for (const i of (o.command as unknown as Items).payload.items) {
        expect(offerType(state, i).category).toBe('narrowbody');
        // All economy, tight pitch, at least 150 seats.
        expect(i.cabin!.every((c) => c.cls === 'Y' && c.pitch <= 29)).toBe(true);
        expect(i.cabin!.reduce((n, c) => n + c.seats, 0)).toBeGreaterThanOrEqual(150);
      }
    }
    // Lease and purchase side by side fly the same routes with the same number of aircraft (2026-12-10), and every plan
    // says why it isn't bigger.
    for (let i = 1; i < options.length; i++) {
      const o = options[i]!;
      const prev = options[i - 1]!;
      if (o.params.strategy !== prev.params.strategy) continue;
      expect(o.params.routes).toBe(prev.params.routes);
      expect(o.params.count).toBe(prev.params.count);
      expect(o.params.how).not.toBe(prev.params.how);
    }
    expect(options.every((o) => ['routes', 'cash', 'pilots', 'offers'].includes(String(o.params.stop)))).toBe(true);
    // Newcomers' promotion fares go to −30 %.
    expect(entryFares(state, { country: 'DE' }, { country: 'ES' }, state.airlines[airlineId])).toContain(0.7);
    expect(entryFares(state, { country: 'DE' }, { country: 'ES' })).not.toContain(0.7);
  }, slow(120_000));

  it('a network start-up flies two classes; strategies differ in their destinations', () => {
    const { state, airlineId } = found('network');
    advance(state, world, state.time + 2 * 1440);
    const p = state.airlines[airlineId]!.mgmt!.proposals.find((x) => x.kind === 'startupPlan')!;
    expect(p).toBeDefined();
    const items = (p.options ?? [p]).flatMap((o) => (o.command as unknown as Items).payload.items);
    expect(items.every((i) => i.cabin!.some((c) => c.cls === 'J'))).toBe(true);
    // No two strategies offered with (mostly) the same destinations.
    const byStrategy = new Map<string, Set<string>>();
    for (const o of p.options ?? [p]) {
      const set = byStrategy.get(String(o.params.strategy)) ?? new Set();
      for (const i of (o.command as unknown as Items).payload.items) for (const d of i.plan.destinations) set.add(d);
      byStrategy.set(String(o.params.strategy), set);
    }
    const sets = [...byStrategy.values()];
    for (let a = 0; a < sets.length; a++) for (let b = a + 1; b < sets.length; b++) expect([...sets[b]!].filter((d) => sets[a]!.has(d)).length).toBeLessThan(sets[b]!.size / 2 + 0.01);
  }, slow(120_000));

  it('destinations follow the model: holiday airports for leisure, thin routes at home or nearby for regional', () => {
    const { state, airline } = found('leisure');
    const hub = world.airportById.get('EDDB')!;
    const holiday = modelDestinations(state, world, airline, hub, ['holiday'], 20);
    const all = new Set([...HOLIDAY_AIRPORTS.summer, ...HOLIDAY_AIRPORTS.winter]);
    expect(holiday.length).toBeGreaterThan(5);
    expect(holiday.every((d) => all.has(d.id))).toBe(true);
    const thin = modelDestinations(state, world, airline, hub, ['thin'], 20);
    expect(thin.length).toBeGreaterThan(3);
    expect(thin.every((d) => d.size !== 'large' && (d.country === hub.country || distanceKm(hub, d) <= THIN_ABROAD_KM))).toBe(true);
    // Leisure cabins are dense, a regional airline's single class at normal pitch.
    expect(modelCabin(airline, getAircraftType('A320')).every((c) => c.cls === 'Y' && c.pitch === 28)).toBe(true);
  });

  it("taking a plan fits the model's cabin before delivery (free, a standard layout) and bids for the plan's charter series", () => {
    const { state, airlineId, airline } = found('leisure');
    const offer = state.market.offers.find((o) => getAircraftType(o.typeId).id === 'A320' || getAircraftType(o.typeId).category === 'narrowbody')!;
    const type = getAircraftType(offer.typeId);
    const cabin = modelCabin(airline, type);
    // A tour operator's summer series from Berlin to Palma.
    const ch = ensureCharter(state);
    ch.tenders.T1 = {
      id: 'T1', kind: 'series', client: 'tui-de', airlineId, originId: 'EDDB', destinationId: 'LEPA', days: 0b0100000, from: simTime(2026, 7, 4), until: simTime(2026, 9, 26),
      depWindow: [480, 720], seats: 150, refUsd: 40_000, closesAt: state.time + 20 * 1440,
    };
    // The same lease without a cabin change, in a copy of the game: the plan costs no more (the refit is free).
    const twin = structuredClone(state);
    applyCommand(twin, world, { type: 'LeaseAircraft', airlineId, payload: { offerId: offer.id } });
    const command: Command = {
      type: 'StartupPlan',
      airlineId,
      payload: { items: [{ how: 'lease', offerId: offer.id, cabin, plan: { reason: 'startup', station: 'EDDB', destinations: ['LEPA'], frequencies: [3], fares: [0.8] }, charters: [{ tenderId: 'T1', dep: 600, priceUsd: 38_000 }] }] },
    };
    const r = applyCommand(state, world, command);
    expect(r.ok).toBe(true);
    const a = state.aircraft[(r as { id: string }).id]!;
    expect(a.cabin.reduce((n, c) => n + c.seats, 0)).toBe(cabin.reduce((n, c) => n + c.seats, 0));
    expect(a.layoutId).toBeDefined();
    expect(airline.layouts!.some((l) => l.id === a.layoutId && l.typeId === type.id)).toBe(true);
    // (More seats need more cabin crew: their training is the only extra cost.)
    const spent = (g: typeof state) => g.ledger.filter((x) => x.kind !== 'training').reduce((n, x) => n + x.amount.amount, 0);
    expect(spent(state)).toBeCloseTo(spent(twin), -3);
    expect(state.ledger.some((x) => x.kind === 'refit')).toBe(false);
    expect(ch.tenders.T1!.bid?.aircraftId).toBe(a.id);
  });
});
