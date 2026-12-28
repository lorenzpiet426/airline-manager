// Phase 8.3: heads of department with delegation.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import { getAircraftType } from '../data/aircraft';
import type { Department } from '../data/managers';
import type { Airport, Country } from '../data/types';
import { advance } from './advance';
import { economyCabin } from './cabins';
import { applyCommand } from './commands';
import { crewShortages, ensureCrew, hiringQuota } from './crews';
import { createGame } from './game';
import { addCandidate, managerWageOffer, propose, protectedRoute, reliabilityFactor, rivalsSettle, setDelegation, tryCommand, modelReview } from './managers';
import { competitorsOn } from './economics';
import { aircraftHours } from './schedule';
import { schedule } from './core';
import { buildRealAirlines } from './realAirlines';
import type { GameState, WageTalks } from './state';
import { waitingRoutes } from './routeStart';
import { simTime } from './time';
import { DAYS_ALL } from './timetable';
import { buildEngineWorld } from './world';
import { grantRights } from '../testing/rights';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const A320 = getAircraftType('A20N');
const DAY = 24 * 60;

function airline() {
  const state = createGame({ seed: 7, startYear: 2026, startTime: simTime(2026, 3, 2), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' });
  const founded = applyCommand(state, world, {
    type: 'FoundAirline',
    payload: { name: 'Test Air', iata: 'T7', icao: 'TST', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' },
  });
  const airlineId = (founded as { id: string }).id;
  for (const id of ['T1', 'T2']) {
    state.aircraft[id] = {
      id, typeId: 'A20N', airlineId, registration: `OE-L${id}`, builtYear: 2020, seats: 180, cabin: economyCabin(A320, 180), status: 'active', deliveryAt: state.time, locationId: 'LOWW',
      lease: { lessor: 'AerCap', monthlyRent: { amount: 380_000, currency: 'USD' }, deposit: { amount: 760_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 3 * 365 * DAY },
    };
  }
  delete state.airlines[airlineId]!.crew;
  for (const [dest, dep] of [['LEMG', 7 * 60], ['EGLL', 15 * 60]] as const) {
    if (dest === 'EGLL') continue;
    expect(applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: dest, aircraftId: '', frequency: 0, fareFactor: 1, flights: [{ aircraftId: 'T1', dep, days: DAYS_ALL, groundMin: 45 }] } }).ok).toBe(true);
  }
  advance(state, world, state.time + DAY);
  return { state, airlineId, a: () => state.airlines[airlineId]! };
}

/** Hires the first candidate of a department, made to have `skill` stars. */
function hire(state: GameState, airlineId: string, dept: Department, skill: number) {
  const mg = state.airlines[airlineId]!.mgmt!;
  const c = mg.candidates.find((x) => x.dept === dept) ?? addCandidate(state, world, state.airlines[airlineId]!, dept);
  c.skill = skill;
  expect(applyCommand(state, world, { type: 'HireManager', airlineId, payload: { candidateId: c.id } }).ok).toBe(true);
  return mg.heads[dept]!;
}

describe('managers (8.3)', () => {
  it('candidates: made-up local names, rare stars, salaries rising with skill; a head costs a salary', () => {
    const { state, airlineId, a } = airline();
    const c = a().mgmt!.candidates;
    expect(c.length).toBeGreaterThan(3);
    expect(c.every((x) => x.until! > state.time)).toBe(true);
    expect(c.every((x) => x.skill >= 1 && x.skill <= 5 && /^\S+ \S+/.test(x.name))).toBe(true);
    const bySkill = [...c].sort((x, y) => x.skill - y.skill);
    if (bySkill[0]!.skill < bySkill.at(-1)!.skill) expect(bySkill[0]!.salaryUsd).toBeLessThan(bySkill.at(-1)!.salaryUsd);
    const overheadBefore = state.finance[airlineId]!.week.lines.overhead;
    hire(state, airlineId, 'maintenance', 4);
    advance(state, world, state.time + 3 * DAY);
    expect(state.finance[airlineId]!.week.lines.overhead - overheadBefore).toBeGreaterThan(0);
    expect(state.messages.some((m) => m.kind === 'managerHired')).toBe(true);
    expect(reliabilityFactor(a(), false)).toBeLessThan(1);
  }, slow(120_000));

  it('a head of revenue proposes fares; approving applies them and keeps forecast and real effect', () => {
    const { state, airlineId, a } = airline();
    advance(state, world, state.time + 5 * 7 * DAY);
    hire(state, airlineId, 'revenue', 5);
    a().mgmt!.delegation.revenue = 'approve';
    // Fares far off (far above Ryanair and Austrian on the route): the head sees it. (A low fare is no longer "far off"
    // since heads expect rivals to follow a raise or cut: next to Ryanair, 60 % is about right.)
    for (const r of Object.values(state.routes)) {
      // A fare the player set long ago (fresh decisions are left alone for 8 weeks).
      r.fareFactor = 1.5;
      delete r.faresAt;
      delete r.decidedAt;
    }
    advance(state, world, state.time + 8 * DAY);
    const p = a().mgmt!.proposals.find((x) => x.kind === 'fares');
    expect(p).toBeDefined();
    expect(Number(p!.params.to)).toBeLessThan(150);
    expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId, payload: { id: p!.id } }).ok).toBe(true);
    const route = Object.values(state.routes)[0]!;
    expect(route.fareFactor).toBeLessThan(1.5);
    const d = a().mgmt!.decisions.at(-1)!;
    expect(d.by).toBe('player');
    expect(d.actualUsd).toBeGreaterThan(0);
  }, slow(180_000));

  it('choices: fares come as options with a decision memo; one is chosen, the others go', () => {
    const { state, airlineId, a } = airline();
    advance(state, world, state.time + 5 * 7 * DAY);
    hire(state, airlineId, 'revenue', 5);
    a().mgmt!.delegation.revenue = 'approve';
    for (const r of Object.values(state.routes)) {
      // A fare the player set long ago (fresh decisions are left alone for 8 weeks).
      r.fareFactor = 1.5;
      delete r.faresAt;
      delete r.decidedAt;
    }
    advance(state, world, state.time + 8 * DAY);
    const p = a().mgmt!.proposals.find((x) => x.kind === 'fares')!;
    // A 5-star head shows up to five options; the fare levels of a route exclude each other.
    expect(p.options!.length).toBeGreaterThanOrEqual(2);
    expect(p.exclusive).toBe(true);
    const [first, second] = p.options!;
    expect(first!.forecastUsd!).toBeGreaterThanOrEqual(second!.forecastUsd!);
    expect(first!.memo.low).toBeLessThan(first!.memo.high);
    expect(first!.memo.facts.fare).toBeDefined();
    // The player takes the second option, not the head's pick.
    expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId, payload: { id: p.id, optionId: second!.id } }).ok).toBe(true);
    const cmd = second!.command as { payload: { fareFactor: number } };
    expect(Object.values(state.routes)[0]!.fareFactor).toBe(cmd.payload.fareFactor);
    expect(a().mgmt!.proposals.some((x) => x.id === p.id)).toBe(false);
    const d = a().mgmt!.decisions.at(-1)!;
    expect(d.alternatives).toBe(p.options!.length - 1);
    expect(d.forecastUsd).toBe(second!.forecastUsd);
  }, slow(180_000));

  it('advice can only be read; a head who decides alone acts and says so', () => {
    const { state, airlineId, a } = airline();
    advance(state, world, state.time + 5 * 7 * DAY);
    hire(state, airlineId, 'revenue', 5);
    expect(applyCommand(state, world, { type: 'SetDelegation', airlineId, payload: { dept: 'revenue', level: 'advise' } }).ok).toBe(true);
    for (const r of Object.values(state.routes)) {
      // A fare the player set long ago (fresh decisions are left alone for 8 weeks).
      r.fareFactor = 1.5;
      delete r.faresAt;
      delete r.decidedAt;
    }
    advance(state, world, state.time + 8 * DAY);
    const p = a().mgmt!.proposals.find((x) => x.kind === 'fares')!;
    expect(p.advice).toBe(true);
    expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId, payload: { id: p.id } })).toMatchObject({ ok: false, error: 'adviceOnly' });
    applyCommand(state, world, { type: 'DeclineProposal', airlineId, payload: { id: p.id } });
    applyCommand(state, world, { type: 'SetDelegation', airlineId, payload: { dept: 'revenue', level: 'auto' } });
    for (const r of Object.values(state.routes)) {
      // A fare the player set long ago (fresh decisions are left alone for 8 weeks).
      r.fareFactor = 1.5;
      delete r.faresAt;
      delete r.decidedAt;
    }
    a().mgmt!.reviewed = {};
    advance(state, world, state.time + 7 * DAY);
    expect(Object.values(state.routes)[0]!.fareFactor).toBeLessThan(1.5);
    expect(a().mgmt!.decisions.some((d) => d.by === 'manager')).toBe(true);
    // Deciding alone: the head took their pick and says how many options they turned down.
    expect(a().mgmt!.decisions.some((d) => d.by === 'manager' && (d.alternatives ?? 0) > 0)).toBe(true);
    expect(state.messages.some((m) => m.kind === 'managerActions')).toBe(true);
  }, slow(180_000));

  it('skill decides how good the judgement is (wage offers close to what the union signs)', () => {
    const t: WageTalks = { opened: 0, round: 0, demand: 0.05, floor: 0.032, inflation: 0.025, nextRound: 0 };
    const spread = (skill: number) => {
      let sum = 0;
      for (let i = 0; i < 300; i++) sum += Math.abs(managerWageOffer({ id: 'x', dept: 'hr', name: 'A B', skill, experience: 10, specialty: null, salaryUsd: 1 }, t, `s${i}`) - t.floor);
      return sum / 300;
    };
    expect(spread(5)).toBeLessThan(spread(1) / 3);
  });

  it('the head of network planning finds work for an idle aircraft (a timetable that fits)', () => {
    const { state, airlineId, a } = airline();
    hire(state, airlineId, 'network', 5);
    // Crews on hand for the idle aircraft (the head only opens routes with people who are there).
    a().crew = { stations: { LOWW: { pilots: { A320: { captains: 40, firstOfficers: 40 } }, cabin: 120, pay: 1, pipeline: [] } }, auto: false, hired: {} };
    advance(state, world, simTime(2026, 4, 4));
    const p = a().mgmt!.proposals.find((x) => x.kind === 'openRoute' && x.target === 'open|T2');
    expect(p).toBeDefined();
    expect(p!.urgent?.reason).toBe('idle');
    expect(p!.params.registration).toBe('OE-LT2');
    // The timetable is chosen by the forecast (days, times, once or twice a day), shown in the proposal.
    const flights = (p!.command as { payload: { flights?: { dep: number; days: number }[] } }).payload.flights!;
    expect(flights.length).toBeGreaterThan(0);
    expect(p!.changes!.length).toBe(flights.length);
    // Not simply one flight a day at the first free time.
    expect(flights.length > 1 || flights[0]!.dep !== 5 * 60 + 30).toBe(true);
    expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId, payload: { id: p!.id } }).ok).toBe(true);
    expect(Object.values(state.routes).length).toBe(2);
  }, slow(180_000));

  it('an idle aircraft at a station where no route pays is moved to one where a route does, in one step', () => {
    const { state, airlineId, a } = airline();
    a().cash.amount = 100_000_000;
    expect(applyCommand(state, world, { type: 'OpenBase', airlineId, payload: { airportId: 'LOWK' } }).ok).toBe(true);
    expect(applyCommand(state, world, { type: 'StationAircraft', airlineId, payload: { aircraftId: 'T2', airportId: 'LOWK' } }).ok).toBe(true);
    const crews = () => ({ pilots: { A320: { captains: 40, firstOfficers: 40 } }, cabin: 120, pay: 1, pipeline: [] });
    a().crew = { stations: { LOWW: crews(), LOWK: crews() }, auto: false, hired: {} };
    hire(state, airlineId, 'network', 5);
    advance(state, world, simTime(2026, 3, 14));
    const p = a().mgmt!.proposals.find((x) => x.target === 'open|T2');
    expect(p?.command.type).toBe('ApplyPlan');
    expect((p!.command as unknown as { payload: { commands: { type: string }[] } }).payload.commands.map((c) => c.type)).toEqual(['StationAircraft', 'OpenRoute']);
    // Until the player agrees, it stays where it is.
    expect(state.aircraft.T2!.baseId).toBe('LOWK');
    expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId, payload: { id: p!.id } }).ok).toBe(true);
    expect(state.aircraft.T2!.baseId).toBeUndefined();
    expect(aircraftHours(state, 'T2')).toBeGreaterThan(0);
  }, slow(180_000));

  it('aircraft the player got without advice: the head of network finds them work every week, one aircraft after another', () => {
    const { state, airlineId, a } = airline();
    hire(state, airlineId, 'network', 4);
    // Crews enough for all three aircraft (waiting for crews is tested below).
    ensureCrew(state, world);
    const st = a().crew!.stations.LOWW!;
    st.pilots.A320 = { captains: 40, firstOfficers: 40 };
    st.cabin = 200;
    const hours = (id: string) => aircraftHours(state, id);
    // An aircraft bought without a plan arrives: the head looks for work for it the same day.
    state.aircraft.T3 = { ...structuredClone(state.aircraft.T2!), id: 'T3', registration: 'OE-LT3', status: 'delivering', deliveryAt: simTime(2026, 3, 4, 10) };
    schedule(state, { at: simTime(2026, 3, 4, 10), kind: 'delivery', aircraftId: 'T3' });
    advance(state, world, simTime(2026, 3, 4, 12));
    expect(a().mgmt!.proposals.some((x) => x.target === 'open|T3')).toBe(true);
    // The weekly look (Thursday) covers every idle aircraft, not one a month.
    advance(state, world, simTime(2026, 3, 6));
    const open = () => a().mgmt!.proposals.filter((x) => x.kind === 'openRoute');
    expect(new Set(open().map((x) => x.target)).size).toBeGreaterThanOrEqual(2);
    // Each aircraft is offered different destinations.
    const dests = open().flatMap((x) => (x.options ?? [x]).map((o) => (o.command as { payload: { destinationId: string } }).payload.destinationId));
    expect(new Set(dests).size).toBe(dests.length);
    // Taking routes until the weeks are full: a few weeks later the aircraft fly most of their hours.
    for (let w = 0; w < 6; w++) {
      for (const p of open()) applyCommand(state, world, { type: 'ApproveProposal', airlineId, payload: { id: p.id } });
      advance(state, world, state.time + 7 * DAY);
    }
    // (Since 12.2 routes carry climate costs, so a little less pays: ≥ 45 % of the hours.)
    for (const id of ['T2', 'T3']) expect(hours(id)).toBeGreaterThan(0.45 * 126);
  }, slow(300_000));

  it('a route planned without crews for it: HR gets them at once and it opens by itself when they are there', () => {
    const { state, airlineId, a } = airline();
    ensureCrew(state, world);
    hire(state, airlineId, 'network', 5);
    // The head plans work for the idle aircraft at once (2026-12-24: before, network waited for crews and HR for a route).
    advance(state, world, simTime(2026, 3, 13));
    const p = a().mgmt!.proposals.find((x) => x.target === 'open|T2')!;
    expect(p.urgent?.reason).toBe('idle');
    const memo = p.options![0]!.memo;
    expect(Number(memo.facts!.crewToHire)).toBeGreaterThan(0);
    expect(memo.startAt).toBeGreaterThan(p.at + 10 * DAY);
    expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId, payload: { id: p.id } }).ok).toBe(true);
    // Decided, not flying yet: people are on their way, nothing is cancelled meanwhile.
    expect(waitingRoutes(state, airlineId).map((r) => r.aircraft.id)).toEqual(['T2']);
    expect(Object.values(state.routes)).toHaveLength(1);
    expect(a().crew!.stations.LOWW!.pipeline.length).toBeGreaterThan(0);
    for (let d = 0; d < 60 && waitingRoutes(state, airlineId).length; d++) advance(state, world, state.time + DAY);
    expect(waitingRoutes(state, airlineId)).toHaveLength(0);
    expect(aircraftHours(state, 'T2')).toBeGreaterThan(0);
    expect(crewShortages(state, world, airlineId).size).toBe(0);
    expect(state.messages.some((m) => m.kind === 'crewCancellations')).toBe(false);
  }, slow(180_000));

  it('an aircraft on its way gets its routes planned before it lands; a planned route can be dropped', () => {
    const { state, airlineId, a } = airline();
    ensureCrew(state, world);
    Object.assign(state.aircraft.T2!, { status: 'delivering', deliveryAt: state.time + 50 * DAY });
    hire(state, airlineId, 'network', 5);
    advance(state, world, simTime(2026, 3, 13));
    const p = a().mgmt!.proposals.find((x) => x.target === 'open|T2');
    expect(p?.command.type).toBe('OpenRoute');
    expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId, payload: { id: p!.id } }).ok).toBe(true);
    const [r] = waitingRoutes(state, airlineId);
    expect(r).toMatchObject({ waits: 'aircraft', at: state.aircraft.T2!.deliveryAt });
    expect(applyCommand(state, world, { type: 'DropPlannedRoute', airlineId, payload: { aircraftId: 'T2', destinationId: r!.destinationId } }).ok).toBe(true);
    expect(waitingRoutes(state, airlineId)).toHaveLength(0);
  }, slow(180_000));

  it('the head of network planning reworks the timetable: a late flight is moved to a better time', () => {
    const { state, airlineId, a } = airline();
    // Vienna–Málaga at 21:30 (back in the middle of the night), flown for two months already.
    const route = Object.values(state.routes)[0]!;
    const pair = Object.values(state.flights).find((p) => p.routeId === route.id)!;
    pair.dep = 21 * 60 + 30;
    route.openedAt -= 60 * DAY;
    hire(state, airlineId, 'network', 5);
    a().mgmt!.delegation.network = 'approve';
    // The review on 28 April: until the summer season starts (29 March) the route's own timetable is left alone.
    advance(state, world, simTime(2026, 4, 29));
    const p = a().mgmt!.proposals.find((x) => x.target === `tt|${route.id}`);
    expect(p).toBeDefined();
    // Not a better timetable and a closure for the same route on one day (2026-12-24).
    expect(a().mgmt!.proposals.some((x) => x.kind === 'closeRoute')).toBe(false);
    // A package with a preview of every flight that changes, and a positive effect.
    expect(p!.changes!.length).toBeGreaterThan(0);
    expect(p!.changes!.some((c) => c.before.startsWith('21:30'))).toBe(true);
    expect(p!.actualUsd!).toBeGreaterThan(0);
    expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId, payload: { id: p!.id } }).ok).toBe(true);
    // Announced to the passengers 15 days ahead (2026-12-23), then flown.
    if (a().plannedTimetables?.length) advance(state, world, state.time + 16 * DAY);
    expect(a().plannedTimetables ?? []).toHaveLength(0);
    const now = Object.values(state.flights).filter((x) => x.routeId === route.id);
    expect(now.some((x) => x.dep === 21 * 60 + 30 && x.days === DAYS_ALL)).toBe(false);
  }, slow(180_000));

  it('a good head of HR finds more recruits; a taken-over airline brings its heads', () => {
    const { state, airlineId, a } = airline();
    const before = hiringQuota(state, world, a(), 'LOWW').cabin;
    hire(state, airlineId, 'hr', 5);
    expect(hiringQuota(state, world, a(), 'LOWW').cabin).toBeGreaterThan(before);
    expect(a().crew!.auto).toBe(true);
    applyCommand(state, world, { type: 'SetDelegation', airlineId, payload: { dept: 'flightops', level: 'approve' } });
    expect(a().crew!.auto).toBe(false);
  });

  it('heads expect rivals to answer a fare: low-cost just below it, network airlines close behind, back up when it rises', () => {
    const { state, a } = airline();
    const vie = world.airportById.get('LOWW')!;
    const agp = world.airportById.get('LEMG')!;
    const settle = rivalsSettle(state, world, a());
    const rivals = competitorsOn(world, vie, agp)!;
    const ryanair = rivals.find((c) => c.airlineId === 'RYR')!;
    const austrian = rivals.find((c) => c.airlineId === 'AUA')!;
    // A cut to 55 %: Ryanair goes just below (not under its floor), Austrian (home rival at Vienna) to a few points above.
    expect(settle(ryanair, 0.55, vie, agp)).toBeCloseTo(0.5335, 3);
    expect(settle(austrian, 0.55, vie, agp)).toBeGreaterThan(0.55);
    expect(settle(austrian, 0.55, vie, agp)).toBeLessThan(0.6);
    // Dearer than them: both stay at (or go back to) their usual level.
    expect(settle(ryanair, 1.2, vie, agp)).toBeCloseTo(0.6, 5);
    expect(settle(austrian, 1.2, vie, agp)).toBeCloseTo(1.05, 5);
    // Partners don't fight.
    a().partners = ['AUA'];
    expect(rivalsSettle(state, world, a())(austrian, 0.55, vie, agp)).toBe(austrian.fareFactor);
  }, slow(120_000));

  it('a proposal that can no longer work goes from the inbox', () => {
    const { state, airlineId, a } = airline();
    const mg = a().mgmt!;
    const open = { type: 'OpenRoute' as const, airlineId, payload: { destinationId: 'LEMG', aircraftId: 'T2', frequency: 7, fareFactor: 1 } };
    // A route idea for a route the airline flies by now (opened by hand): gone the next day.
    mg.proposals.push({ id: 'X1', dept: 'network', kind: 'openRoute', target: 'open|T2', params: {}, command: open, forecastUsd: 1, actualUsd: 1, at: state.time, expiresAt: state.time + 14 * DAY, advice: false });
    // A choice whose only option fails when taken: marked and gone.
    const bad = { type: 'OpenRoute' as const, airlineId, payload: { destinationId: 'XXXX', aircraftId: 'T2', frequency: 7, fareFactor: 1 } };
    mg.proposals.push({ id: 'X2', dept: 'network', kind: 'openRoute', target: 'open|T9', params: {}, command: bad, forecastUsd: 1, actualUsd: 1, at: state.time, expiresAt: state.time + 14 * DAY, options: [{ id: 'a', kind: 'openRoute', params: {}, command: bad, forecastUsd: 1, actualUsd: 1, memo: { low: 0, high: 2, cashNowUsd: 0, startAt: state.time, facts: {} } }] } as never);
    expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId, payload: { id: 'X2' } }).ok).toBe(false);
    expect(mg.proposals.some((p) => p.id === 'X2')).toBe(false);
    advance(state, world, state.time + DAY);
    expect(mg.proposals.some((p) => p.id === 'X1')).toBe(false);
  }, slow(120_000));

  it('an idle wide-body without feeder routes: the head of network says why it stays on the ground', () => {
    const { state, airlineId, a } = airline();
    const t = getAircraftType('B789');
    state.aircraft.W1 = { ...structuredClone(state.aircraft.T2!), id: 'W1', typeId: 'B789', registration: 'OE-LWB', seats: 290, cabin: economyCabin(t, 290) };
    ensureCrew(state, world);
    const st = a().crew!.stations.LOWW!;
    st.pilots.B787 = { captains: 20, firstOfficers: 30 };
    st.pilots.A320 = { captains: 20, firstOfficers: 20 };
    st.cabin = 300;
    hire(state, airlineId, 'network', 4);
    advance(state, world, state.time + 9 * DAY);
    // Either a route that pays is proposed for it, or the head explains (best option and its loss, feeder advice).
    const proposed = a().mgmt!.proposals.some((p) => p.target === 'open|W1');
    const told = state.messages.find((m) => m.kind === 'noProfitableRoute' && m.params.registration === 'OE-LWB');
    expect(proposed || !!told).toBe(true);
    if (told) {
      expect(Number(told.params.loss)).toBeGreaterThan(0);
      expect(told.params.wide).toBe(1);
    }
  }, slow(180_000));

  it('an airline losing money for months: the head proposes another business model when it clearly pays', () => {
    const { state, airlineId, a } = airline();
    // Four aircraft on holiday routes (the network way: bags and food included, travel agents, full head office).
    const dests = ['LEPA', 'LTAI', 'LGIR'];
    grantRights(state, airlineId, [['AT', 'TR']]);
    for (const [i, d] of dests.entries()) {
      const id = i === 0 ? 'T2' : `T${i + 2}`;
      state.aircraft[id] ??= { ...structuredClone(state.aircraft.T2!), id, registration: `OE-L${id}` };
      expect(applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: d, aircraftId: '', frequency: 0, fareFactor: 0.9, flights: [{ aircraftId: id, dep: 7 * 60, days: DAYS_ALL, groundMin: 45 }] } }).ok).toBe(true);
    }
    advance(state, world, simTime(2026, 6, 1));
    // Twelve bad weeks (as a network airline flying holiday routes at low fares).
    for (const w of state.finance[airlineId]!.history.slice(-12)) w.lines.overhead += 400_000;
    hire(state, airlineId, 'network', 5);
    // Not in the airline's first year (every start-up loses money while its routes grow).
    advance(state, world, simTime(2026, 6, 6));
    expect(a().mgmt!.proposals.some((x) => x.target === 'model')).toBe(false);
    a().foundedAt = state.time - 60 * 7 * DAY;
    if (a().board) a().board!.since = a().foundedAt;
    delete a().mgmt!.reviewed.model;
    advance(state, world, simTime(2026, 7, 6));
    const p = a().mgmt!.proposals.find((x) => x.target === 'model' && (x.options ?? []).some((o) => o.kind === 'switchModel'));
    expect(p).toBeDefined();
    const options = (p!.options ?? []).filter((o) => o.kind === 'switchModel');
    expect(options.length).toBeGreaterThan(0);
    expect(options.every((o) => o.params.model !== 'network' && (o.forecastUsd ?? 0) > 0)).toBe(true);
    // A model switch must beat simply charging for bags and seats (offered next to it when that pays too).
    const unbundle = p!.options!.find((o) => o.kind === 'unbundle');
    if (unbundle) expect(options.every((o) => (o.forecastUsd ?? 0) > (unbundle.forecastUsd ?? 0))).toBe(true);
    // A cheaper model: extras sold, a switch that pays back within half a year.
    const o = options[0]!;
    expect(Number(o.memo.facts.extrasUsd)).toBeGreaterThan(0);
    expect(Number(o.memo.facts.paybackWeeks)).toBeLessThanOrEqual(26);
    expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId, payload: { id: p!.id, optionId: o.id } }).ok).toBe(true);
    expect(a().business!.model).toBe(o.params.model);
    // Lower crew pay waits until today's wage agreements end, and the unions take it badly.
    const ag = Object.values(a().labour ?? {});
    const pay = a().business!.pending.find((x) => x.lever === 'crewPay');
    if (pay && ag.length) {
      expect(pay.at).toBeGreaterThanOrEqual(Math.max(...ag.map((g) => g.until)));
      expect(ag.every((g) => g.mood < 1)).toBe(true);
    }
  }, slow(240_000));

  it('a big airline losing money gets a low-cost subsidiary proposed instead of turning its own brand into one', () => {
    const { state, airlineId, a } = airline();
    const dests = ['LEPA', 'LTAI', 'LGIR'];
    grantRights(state, airlineId, [['AT', 'TR']]);
    for (const [i, d] of dests.entries()) {
      const id = i === 0 ? 'T2' : `T${i + 2}`;
      state.aircraft[id] ??= { ...structuredClone(state.aircraft.T2!), id, registration: `OE-L${id}` };
      expect(applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: d, aircraftId: '', frequency: 0, fareFactor: 0.9, flights: [{ aircraftId: id, dep: 7 * 60, days: DAYS_ALL, groundMin: 45 }] } }).ok).toBe(true);
    }
    // A fleet of 15 (the others fly elsewhere in a real airline; here they only count).
    for (let i = 0; i < 12; i++) state.aircraft[`B${i}`] = { ...structuredClone(state.aircraft.T2!), id: `B${i}`, registration: `OE-LB${i}` };
    advance(state, world, simTime(2026, 6, 1));
    // Their crews too (HR doesn't hire for idle aircraft since 2026-12-20): five times the three flying aircraft's.
    const st = a().crew!.stations.LOWW!;
    for (const p of Object.values(st.pilots)) {
      p.captains *= 5;
      p.firstOfficers *= 5;
    }
    st.cabin *= 5;
    for (const w of state.finance[airlineId]!.history.slice(-12)) w.lines.overhead += 1_500_000;
    a().foundedAt = state.time - 60 * 7 * DAY;
    if (a().board) a().board!.since = a().foundedAt;
    hire(state, airlineId, 'network', 5);
    // Owned by a group, it leaves low-cost flying to the group's own brand (2026-12-25).
    const owned = structuredClone(state);
    const o = owned.airlines[airlineId]!;
    o.equity = { ...o.equity!, holders: [{ ...o.equity!.holders[0]!, kind: 'group', shares: o.equity!.shares }] };
    modelReview(owned, world, o, o.mgmt!.heads.network!);
    expect(JSON.stringify(o.mgmt!.proposals).includes('foundSubsidiary')).toBe(false);
    advance(state, world, simTime(2026, 6, 6));
    const p = a().mgmt!.proposals.find((x) => x.target === 'model');
    expect(p).toBeDefined();
    const opts = p!.options ?? [p!];
    expect(opts.some((o) => o.kind === 'switchModel' && ['lowcost', 'ultralowcost', 'leisure', 'regional'].includes(String(o.params.model)))).toBe(false);
    const subOpt = opts.find((o) => o.kind === 'foundSubsidiary');
    expect(subOpt).toBeDefined();
    expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId, payload: { id: p!.id, ...(p!.options ? { optionId: subOpt!.id } : {}) } }).ok).toBe(true);
    const sub = Object.values(state.airlines).find((x) => x.parentId === airlineId)!;
    expect(sub).toBeDefined();
    expect(a().business?.model ?? 'network').toBe('network');
    // On the day its certificate is ready the subsidiary takes over the routes, with their aircraft and crews.
    expect(sub.handover?.routes.length).toBeGreaterThan(0);
    advance(state, world, sub.certificateAt! + 2 * DAY);
    expect(sub.handover).toBeUndefined();
    const subRoutes = Object.values(state.routes).filter((r) => r.airlineId === sub.id);
    expect(subRoutes.length).toBeGreaterThan(0);
    expect(Object.values(state.aircraft).some((x) => x.airlineId === sub.id)).toBe(true);
    expect(Object.values(sub.crew!.stations).some((st) => st.cabin > 0)).toBe(true);
  }, slow(480_000));
});

describe('managers work together (2026-12-13)', () => {
  it('a fresh decision is left alone: no re-timing or fare change for 8 weeks (timetable: until the next season), unless the route goes badly wrong (then after 4)', () => {
    const { state, airlineId, a } = airline();
    const route = Object.values(state.routes)[0]!;
    expect(route.decidedAt).toBe(route.faresAt);
    expect(protectedRoute(state, a(), route, 'timetable')).toBe(true);
    expect(protectedRoute(state, a(), route, 'fares')).toBe(true);
    // Nine weeks later the fares are open again; a timetable decided in the summer stays until the IATA winter (25 Oct 2026).
    expect(protectedRoute(state, a(), route, 'fares', state.time + 9 * 7 * DAY)).toBe(false);
    route.decidedAt = simTime(2026, 4, 6);
    expect(protectedRoute(state, a(), route, 'timetable', simTime(2026, 7, 20))).toBe(true);
    expect(protectedRoute(state, a(), route, 'timetable', simTime(2026, 11, 2))).toBe(false);
    route.decidedAt = state.time;
    // A route that loses badly may be changed again once the last change has had four weeks to show its effect.
    const fin = state.finance[airlineId]!;
    for (let i = 0; i < 4; i++) fin.history.push({ ...structuredClone(fin.week), routes: { [route.id]: { revenue: 100_000, directCosts: 140_000, pax: 1000, seats: 2000 } as never } });
    expect(protectedRoute(state, a(), route, 'timetable')).toBe(true);
    expect(protectedRoute(state, a(), route, 'fares', state.time + 3 * 7 * DAY)).toBe(true);
    expect(protectedRoute(state, a(), route, 'timetable', state.time + 4 * 7 * DAY)).toBe(false);
  });

  it('an idea about a route the CEO turned down rests for a while', () => {
    const { state, airlineId, a: airlineNow } = airline();
    const a = airlineNow();
    const route = Object.values(state.routes)[0]!;
    const idea = { kind: 'closeRoute', target: 'route|X', params: { route: 'VIE–XXX' }, forecastUsd: 5000, command: { type: 'CloseRoute', airlineId, payload: { routeId: route.id } } } as never;
    const mine = () => a.mgmt!.proposals.filter((p) => p.target === 'route|X');
    hire(state, airlineId, 'network', 3);
    a.mgmt!.delegation.network = 'advise';
    propose(state, world, a, 'network', idea);
    expect(mine()).toHaveLength(1);
    expect(applyCommand(state, world, { type: 'DeclineProposal', airlineId, payload: { id: mine()[0]!.id } }).ok).toBe(true);
    propose(state, world, a, 'network', idea);
    expect(mine()).toHaveLength(0);
    state.time += 100 * DAY;
    propose(state, world, a, 'network', idea);
    expect(mine()).toHaveLength(1);
  });

  it('proposals that cannot happen are never shown, and leave the inbox once they no longer work', () => {
    const { state, airlineId, a } = airline();
    const m = hire(state, airlineId, 'fleet', 3);
    setDelegation(state, airlineId, 'fleet', 'approve');
    const sell = (id: string) => ({ type: 'ReturnLease', airlineId, payload: { aircraftId: id } }) as never;
    // An aircraft that doesn't exist: not proposed.
    propose(state, world, a(), 'fleet', { kind: 'returnLease', target: 'x|nope', params: {}, command: sell('NOPE'), forecastUsd: 1, actualUsd: 1 });
    expect(a().mgmt!.proposals.some((p) => p.target === 'x|nope')).toBe(false);
    expect(tryCommand(state, world, sell('T2')).ok).toBe(true);
    // Trying doesn't change the game.
    expect(state.aircraft.T2).toBeDefined();
    void m;
  });
});
