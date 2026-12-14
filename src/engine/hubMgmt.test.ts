// Managers for the hub and the partners (2026-12-13): gates, lounges, slots, loyalty, alliances and codeshares.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import type { Department } from '../data/managers';
import type { Airport, Country } from '../data/types';
import { advance } from './advance';
import { applyCommand } from './commands';
import { createGame } from './game';
import { hubGates } from './hub';
import { gatesReview, loungeReview, loyaltyReview, partnersReview, slotsReview } from './hubMgmt';
import { addCandidate, ensureMgmt } from './managers';
import { buildRealAirlines } from './realAirlines';
import { simTime } from './time';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);

/** Austrian taken over, four weeks played (accounts to look at), heads of the departments hired. */
function austrian(start = simTime(2027, 4, 5)) {
  const state = createGame({ seed: 5, startYear: 2026, startTime: start, timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' }, world);
  const id = (applyCommand(state, world, { type: 'TakeOverAirline', payload: { realId: 'AUA' } }) as { id: string }).id;
  const airline = state.airlines[id]!;
  advance(state, world, state.time + 28 * 1440);
  ensureMgmt(state, world);
  const heads = {} as Record<Department, NonNullable<(typeof airline)['mgmt']>['heads'][Department]>;
  for (const dept of ['operations', 'product', 'network', 'revenue'] as Department[]) {
    const c = addCandidate(state, world, airline, dept);
    c.skill = 5;
    expect(applyCommand(state, world, { type: 'HireManager', airlineId: id, payload: { candidateId: c.id } }).ok).toBe(true);
    airline.mgmt!.delegation[dept] = 'approve';
    heads[dept] = airline.mgmt!.heads[dept];
  }
  return { state, id, airline, heads };
}

const found = (a: { mgmt?: { proposals: { kind: string; options?: { kind: string }[] }[] } }, kind: string) =>
  a.mgmt!.proposals.find((p) => p.kind === kind || p.options?.some((o) => o.kind === kind));

describe('managers for the hub and the partners', () => {
  it('gates no longer needed go back; an own lounge where premium passengers fly; approving builds it', () => {
    const { state, id, airline, heads } = austrian();
    const peak = hubGates(state, world, id).peak;
    airline.gates = { contact: airline.gates!.contact + 12, remote: airline.gates!.remote };
    gatesReview(state, world, airline, heads.operations!);
    const g = found(airline, 'gatesReturn') as { command: { payload: { contact: number; remote: number } }; forecastUsd: number } | undefined;
    expect(g).toBeDefined();
    expect(g!.forecastUsd).toBeGreaterThan(0);
    expect(g!.command.payload.contact + g!.command.payload.remote).toBeGreaterThanOrEqual(peak);

    airline.lounges = [];
    loungeReview(state, world, airline, heads.product!);
    const l = found(airline, 'buildLounge');
    expect(l).toBeDefined();
    const p = l as unknown as { id: string; options?: { id: string; params: { seats: number } }[] };
    const opt = p.options?.[0];
    expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId: id, payload: { id: p.id, ...(opt ? { optionId: opt.id } : {}) } }).ok).toBe(true);
    expect(airline.lounges?.[0]?.airportId).toBe('LOWW');
  }, slow(180_000));

  it('loyalty, alliances and codeshares are valued in the route model', () => {
    const { state, airline, heads } = austrian();
    delete airline.loyalty;
    loyaltyReview(state, world, airline, heads.revenue!);
    const lo = found(airline, 'startLoyalty') as { forecastUsd: number; params: unknown } | undefined;
    // A network airline as big as Austrian: a programme of its own pays (members prefer its flights).
    expect(lo?.forecastUsd).toBeGreaterThan(0);
    partnersReview(state, world, airline, heads.network!);
    const cs = airline.mgmt!.proposals.filter((p) => p.target === 'codeshare|sign');
    expect(cs.length).toBe(1);
    for (const p of cs) for (const o of p.options ?? [p]) expect(o.forecastUsd).toBeGreaterThan(0);
  }, slow(180_000));

  it('asks for slots for full routes before the allocation', () => {
    // About seven weeks before the winter season starts (25 Oct 2027).
    const { state, airline, heads } = austrian(simTime(2027, 8, 6));
    slotsReview(state, world, airline, heads.network!);
    const s = airline.mgmt!.proposals.filter((p) => p.kind === 'requestSlots');
    // The three routes that gain most, at their coordinated airports; one more daily round trip at most.
    expect(s.length).toBeGreaterThan(0);
    expect(new Set(s.map((p) => (p.params as { route: string }).route)).size).toBeLessThanOrEqual(3);
    for (const p of s) expect((p.command.payload as { hours: number[] }).hours.length).toBeLessThanOrEqual(14);
  }, slow(180_000));
});
