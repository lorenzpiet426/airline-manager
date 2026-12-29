// Own handling, transfer team, baggage system, cargo centre, hangar for others (2026-12-29, step 3 of the own airports).
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import type { Airport, Country } from '../data/types';
import { applyCommand } from './commands';
import { createGame } from './game';
import { buildRealAirlines } from './realAirlines';
import { advance } from './advance';
import { balanceSheet } from './debt';
import { FACILITY_KINDS } from '../data/facilities';
import { facilitiesDailyStep, facilityProblem, facilityQuote, facilityYear, hangarOthers, stationWork } from './facilities';
import { facilityEffect, facilityReview, ownedWorth } from './hubMgmt';
import { ensureMgmt } from './managers';
import { MINUTES_PER_DAY, simTime } from './time';
import { buildEngineWorld } from './world';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);


// One takeover played for two weeks, copied for each test.
const start = createGame({ seed: 5, startYear: 2026, startTime: simTime(2026, 11, 2), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' }, world);
const taken = applyCommand(start, world, { type: 'TakeOverAirline', payload: { realId: 'AUA' } }) as { id: string };
advance(start, world, start.time + 14 * MINUTES_PER_DAY);
const austrian = () => {
  const state = structuredClone(start);
  return { state, id: taken.id, airline: state.airlines[taken.id]! };
};
const VIE = 'LOWW';

describe('what the airline runs itself', () => {
  it('own handling: paid, starts after half a year, cheaper flights, others bring money, can be given up', () => {
    const { state, id, airline } = austrian();
    const q = facilityQuote(state, world, airline, VIE, { kind: 'handling' });
    const cash = airline.cash.amount;
    expect(applyCommand(state, world, { type: 'BuildFacility', airlineId: id, payload: { airportId: VIE, kind: 'handling' } }).ok).toBe(true);
    expect(cash - airline.cash.amount).toBeGreaterThan(5e6);
    expect(facilityProblem(state, world, id, VIE, { kind: 'handling' })).toBe('facilityExists');
    const f = airline.facilities![0]!;
    expect(f.readyAt).toBe(q.readyAt);
    expect(stationWork(airline, state.time).size).toBe(0);
    expect(balanceSheet(state, airline).other).toBeGreaterThan(5e6);
    // Ready: pretend the half year is over.
    f.readyAt = state.time;
    advance(state, world, state.time + 7 * MINUTES_PER_DAY);
    expect(f.open).toBe(true);
    const handling = state.finance[id]!.history.map((w) => w.lines.handling);
    expect(handling.at(-1)).toBeLessThan(handling.at(-2)!);
    expect(applyCommand(state, world, { type: 'ServeOthers', airlineId: id, payload: { id: f.id, on: true } }).ok).toBe(true);
    expect(facilityYear(state, world, airline, f).others).toBe(0);
    expect(facilityYear(state, world, airline, f, 1).others).toBeGreaterThan(1e6);
    expect(applyCommand(state, world, { type: 'CloseFacility', airlineId: id, payload: { id: f.id } }).ok).toBe(true);
    expect(airline.facilities).toHaveLength(0);
  });

  it('a baggage system makes connections possible that were too short, and replaces the team', () => {
    const { state, id, airline } = austrian();
    const connections = () => facilityEffect(state, world, airline, VIE, { kind: 'transferSystem' }).gain;
    const team = facilityEffect(state, world, airline, VIE, { kind: 'transferTeam' }).gain;
    expect(team).toBeGreaterThan(0);
    expect(connections()).toBeGreaterThan(team);
    airline.facilities = (['transferTeam', 'transferSystem'] as const).map((kind) => ({ id: kind, airportId: VIE, kind, startedAt: 0, readyAt: 0, open: kind === 'transferTeam', dueUsd: 0, price: 0 }));
    expect(facilityProblem(state, world, id, VIE, { kind: 'transferTeam' })).toBe('facilityExists');
    facilitiesDailyStep(state, world);
    expect(airline.facilities.map((f) => f.kind)).toEqual(['transferSystem']);
    expect(facilityProblem(state, world, id, 'EGLL', { kind: 'cargo', size: 50 })).toBe('baseUnknown');
  });

  it('what you have is worth what was forecast before', () => {
    const { state, airline } = austrian();
    const before = facilityEffect(state, world, airline, VIE, { kind: 'handling' }, false);
    airline.facilities = [{ id: 'h', airportId: VIE, kind: 'handling', startedAt: 0, readyAt: 0, open: true, dueUsd: 0, price: 0 }];
    const now = ownedWorth(state, world, airline, 'h')!;
    expect(Math.abs(now - (before.gain - before.run))).toBeLessThan(Math.abs(before.gain) * 0.02);
    expect(ownedWorth(state, world, airline, 'none')).toBeNull();
  });

  it('pays for a hub airline, not for a tiny station; the head proposes what pays', () => {
    const { state, airline } = austrian();
    const net = (kind: (typeof FACILITY_KINDS)[number], size?: 50 | 400) => facilityEffect(state, world, airline, VIE, { kind, ...(size ? { size } : {}) }).net;
    expect(net('handling')).toBeGreaterThan(0);
    expect(net('transferSystem')).toBeGreaterThan(0);
    // It takes years to pay back.
    expect(net('transferSystem') * 52 * 2).toBeLessThan(facilityQuote(state, world, airline, VIE, { kind: 'transferSystem' }).usd);
    // A hall far too big for the airline loses money.
    expect(net('cargo', 50)).toBeGreaterThan(0);
    expect(net('cargo', 400)).toBeLessThan(0);
    airline.cash.amount = 4e8;
    ensureMgmt(state, world);
    airline.mgmt!.proposals = [];
    // Half a year of good weeks.
    const h = state.finance[airline.id]!.history;
    for (const w of h) w.lines.revenue *= 1.5;
    while (h.length < 26) h.push(structuredClone(h.at(-1)!));
    facilityReview(state, world, airline, airline.mgmt!.heads.network!);
    const ideas = airline.mgmt!.proposals.filter((p) => p.kind === 'facility');
    expect(ideas.length).toBeGreaterThan(0);
  });

  it('own handling does not pay for a station with three aircraft', () => {
    const { state, airline } = austrian();
    const keep = new Set(Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.typeId === 'A320').slice(0, 3).map((a) => a.id));
    for (const f of Object.values(state.flights)) if (!keep.has(f.aircraftId)) delete state.flights[f.id];
    const e = facilityEffect(state, world, airline, VIE, { kind: 'handling' });
    expect(e.net).toBeLessThan(0);
  });

  it('a hangar fills free bays with other airlines’ aircraft, more in winter', () => {
    const { state, id } = austrian();
    state.hangars.h = { id: 'h', airlineId: id, airportId: VIE, size: 'wide', ready: true, readyAt: 0, price: 5e7 } as never;
    expect(hangarOthers(state, state.hangars.h!).usdDay).toBe(0);
    expect(applyCommand(state, world, { type: 'ServeOthers', airlineId: id, payload: { id: 'h', on: true } }).ok).toBe(true);
    const winter = hangarOthers(state, state.hangars.h!, 1).usdDay;
    expect(winter).toBeGreaterThan(5000);
    state.time += 210 * MINUTES_PER_DAY;
    expect(hangarOthers(state, state.hangars.h!, 1).usdDay).toBeLessThan(winter);
  });
});
