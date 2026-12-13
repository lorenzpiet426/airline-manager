// The head of revenue's fare buckets and seat limits (2026-12-13).
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import type { Airport, Country } from '../data/types';
import { trialSales } from './bookings';
import { advance } from './advance';
import { applyCommand } from './commands';
import { createGame } from './game';
import { addCandidate, ensureMgmt } from './managers';
import { buildRealAirlines } from './realAirlines';
import { bucketPriceReview, limitReview } from './revenueMgmt';
import { simTime } from './time';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);

function austrian() {
  const state = createGame({ seed: 5, startYear: 2026, startTime: simTime(2027, 4, 5), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' }, world);
  const id = (applyCommand(state, world, { type: 'TakeOverAirline', payload: { realId: 'AUA' } }) as { id: string }).id;
  const airline = state.airlines[id]!;
  ensureMgmt(state, world);
  const mg = airline.mgmt!;
  const c = mg.candidates.find((x) => x.dept === 'revenue') ?? addCandidate(state, world, airline, 'revenue');
  c.skill = 5;
  expect(applyCommand(state, world, { type: 'HireManager', airlineId: id, payload: { candidateId: c.id } }).ok).toBe(true);
  mg.delegation.revenue = 'approve';
  return { state, id, airline, head: mg.heads.revenue! };
}

describe('head of revenue: buckets and seat limits', () => {
  it('tries seat limits on a copy and proposes the ones that earn more', () => {
    const { state, id, airline, head } = austrian();
    // Make every route due for a look (they were "opened" at the takeover, 4 weeks are needed).
    for (const r of Object.values(state.routes)) if (r.airlineId === id) r.openedAt -= 60 * 1440;
    const route = Object.values(state.routes).find((r) => r.airlineId === id && world.airportById.get(r.destinationId)?.iata === 'FRA')!;
    const before = JSON.stringify(route.bucketLimits ?? null);
    const open = trialSales(state, world, route, 'Y', { limits: { saver: null, basic: null } });
    const shut = trialSales(state, world, route, 'Y', { limits: { saver: 0, basic: 0 } });
    // Without cheap seats fewer fly but each pays more; the game itself is unchanged.
    expect(shut.pax).toBeLessThan(open.pax);
    expect(shut.revenueUsd / shut.pax).toBeGreaterThan(open.revenueUsd / open.pax);
    expect(JSON.stringify(route.bucketLimits ?? null)).toBe(before);

    for (let i = 0; i < 6; i++) limitReview(state, world, airline, head);
    const props = airline.mgmt!.proposals.filter((p) => p.kind === 'bucketLimits' || p.options?.some((o) => o.kind === 'bucketLimits'));
    expect(props.length).toBeGreaterThan(0);
    const p = props[0]!;
    const opt = p.options?.[0];
    const cmd = (opt?.command ?? p.command) as { payload: { routeId: string; cls: 'Y'; limits: Record<string, number | null> } };
    expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId: id, payload: { id: p.id, ...(opt ? { optionId: opt.id } : {}) } }).ok).toBe(true);
    expect(state.routes[cmd.payload.routeId]!.bucketLimits?.[cmd.payload.cls]).toEqual(cmd.payload.limits);
  }, slow(90_000));

  it('reviews bucket prices once a quarter', () => {
    const { state, airline, head } = austrian();
    // A month into the game: bucket prices need four weeks of accounts. The review runs in quarter months only.
    advance(state, world, simTime(2027, 7, 6));
    expect(state.finance[airline.id]!.history.length).toBeGreaterThanOrEqual(4);
    bucketPriceReview(state, world, airline, head);
    const all = [...airline.mgmt!.proposals, ...airline.mgmt!.decisions.map((d) => d as unknown as { kind: string })];
    expect(all.some((p) => p.kind === 'bucketPrice' || (p as { options?: { kind: string }[] }).options?.some((o) => o.kind === 'bucketPrice'))).toBe(true);
  }, slow(120_000));
});
