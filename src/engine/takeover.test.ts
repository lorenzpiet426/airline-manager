// Phase 6.2: taking over Austrian Airlines today.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import eurostatJson from '../data/generated/routes-eurostat.json';
import historyJson from '../data/generated/airline-history.json';
import fxJson from '../data/generated/fx-history.json';
import airportHistoryJson from '../data/generated/airport-history.json';
import winterJson from '../data/generated/routes-eurostat-winter.json';
import type { Airport, Country } from '../data/types';
import { advance } from './advance';
import { applyCommand } from './commands';
import { aiRouteKey, competitorsOn, routeWeek, type PlannedFlight } from './economics';
import { createGame, migrate } from './game';
import { buildRealAirlines } from './realAirlines';
import { aircraftHours, pairsOfRoute, validateSpecs } from './schedule';
import { freightersFit } from './cargoMgmt';
import { retireReview, surplusOf, swapPackage } from './fleetPlanning';
import { ensureMgmt, routeOutlook } from './managers';
import { applyPackage, seasonSchedule } from './networkPlanning';
import { nextSeasonStart } from './slots';
import { dayCount } from './timetable';
import { simTime } from './time';
import { validateCabin } from './cabins';
import { getAircraftType } from '../data/aircraft';
import { buildEngineWorld, worldCache } from './world';
import type { GameState } from './state';
import { toDate } from './time';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const ap = (id: string) => world.airportById.get(id)!;

/** The same with the measured winter schedules, as in the game. */
const realW = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson, undefined, undefined, winterJson as never);
const worldW = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, realW);

function austrian(start = simTime(2026, 10, 29), w = world) {
  const state = createGame({ seed: 3, startYear: 2026, startTime: start, timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' }, w);
  const result = applyCommand(state, w, { type: 'TakeOverAirline', payload: { realId: 'AUA' } });
  expect(result.ok).toBe(true);
  return { state, id: (result as { id: string }).id };
}

describe('taking over Austrian Airlines (6.2)', () => {
  it('brings the real fleet, routes, timetable, cash and partners', () => {
    const { state, id } = austrian();
    const airline = state.airlines[id]!;
    expect(airline.name).toBe('Austrian Airlines');
    expect([airline.iata, airline.icao, airline.hubId, airline.realId]).toEqual(['OS', 'AUA', 'LOWW', 'AUA']);
    expect(airline.cash).toEqual({ amount: 350_000_000, currency: 'EUR' });
    const fleet = Object.values(state.aircraft).filter((a) => a.airlineId === id);
    // The official register's 68 aircraft fly now; 17 group allocations are still to come.
    expect(fleet.filter((a) => a.status === 'active')).toHaveLength(real.byId.get('AUA')!.registered.length);
    expect(fleet.filter((a) => a.status === 'delivering')).toHaveLength(17);
    // One for one: each takes the place of an old aircraft, all Embraers among them (2026-12-25).
    const gone = fleet.flatMap((a) => (a.plan?.replaces ? [state.aircraft[a.plan.replaces]!] : []));
    expect(new Set(gone.map((a) => a.id)).size).toBe(17);
    expect(gone.filter((a) => a.typeId === 'E195').length).toBeGreaterThanOrEqual(11);
    // Each new one really can take over the old one's flights (nine of eleven had failed on a few minutes' overlap).
    for (const a of fleet.filter((x) => x.plan?.replaces)) {
      const sim = structuredClone(state);
      sim.aircraft[a.id]!.status = 'active';
      const pkg = swapPackage(sim, world, a.plan!.replaces!, a.id, getAircraftType(a.typeId));
      expect(applyPackage(sim, world, id, [...pkg].map(([routeId, flights]) => ({ routeId, flights }))).ok, a.registration).toBe(true);
    }
    expect(fleet.some((a) => a.registration === 'OE-LBI')).toBe(true);
    // Freighters are Lufthansa Cargo's business in the group.
    expect(freightersFit(state, airline)).toBe(false);
    // Every cabin fits its aircraft, with about Austrian's real seat counts (Austrian A320: 174 incl. blocked business seats).
    for (const a of fleet) expect(validateCabin(getAircraftType(a.typeId), a.cabin), `${a.registration} ${a.typeId}`).toBeNull();
    // Real A320: 174 seats, of which ~10 middle seats are blocked in business → ~164 to sell.
    expect(fleet.find((a) => a.typeId === 'A320')!.seats).toBeGreaterThan(155);
    // Every active aircraft flies; every route's timetable is valid.
    for (const a of fleet.filter((x) => x.status === 'active')) expect(Object.values(state.flights).some((p) => p.aircraftId === a.id)).toBe(true);
    const routes = Object.values(state.routes);
    expect(routes.length).toBeGreaterThan(100);
    for (const r of routes) {
      const specs = pairsOfRoute(state, r.id);
      expect(validateSpecs(state, world, r, specs)).toBeNull();
    }
    expect(airline.partners).toEqual(expect.arrayContaining(['DLH', 'SWR', 'BEL', 'EWG', 'EDW']));
    // Austrian no longer flies as an AI airline: the player's flights are the supply.
    expect(competitorsOn(world, ap('LOWW'), ap('EGLL'), undefined, state.ai)!.some((c) => c.airlineId === 'AUA')).toBe(false);
  }, slow(60_000));

  it('a winter takeover plans the next summer routes too: summer-only routes fly from the summer season on the same aircraft', () => {
    // With the measured winter schedule, as in the game.
    const state = createGame({ seed: 3, startYear: 2026, startTime: simTime(2026, 10, 29), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' }, worldW);
    const res = applyCommand(state, worldW, { type: 'TakeOverAirline', payload: { realId: 'AUA' } });
    expect(res.ok).toBe(true);
    const id = (res as { id: string }).id;
    const routes = Object.values(state.routes).filter((r) => r.airlineId === id);
    const summer = routes.filter((r) => r.season?.kind === 'summer');
    const winter = routes.filter((r) => r.season?.kind === 'winter');
    expect(summer.length).toBeGreaterThan(5);
    expect(summer.every((r) => pairsOfRoute(state, r.id).length > 0)).toBe(true);
    // The summer flights fit around the flights that fly all year (checked in the summer).
    const july = simTime(2027, 7, 15);
    const t = state.time;
    state.time = july;
    for (const r of summer) expect(validateSpecs(state, worldW, r, pairsOfRoute(state, r.id)), r.destinationId).toBeNull();
    state.time = t;
    expect(winter.length).toBeLessThan(summer.length);
    // Before the summer the head of network brings the real airline's summer frequencies (2026-12-20): more flights.
    const dec = createGame({ seed: 3, startYear: 2026, startTime: simTime(2026, 12, 1), timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' }, worldW);
    const decId = (applyCommand(dec, worldW, { type: 'TakeOverAirline', payload: { realId: 'AUA' } }) as { id: string }).id;
    const o = seasonSchedule(dec, worldW, dec.airlines[decId]!, nextSeasonStart(dec.time));
    expect(o).not.toBeNull();
    let more = 0;
    for (const [routeId, flights] of o!.pkg) {
      const before = pairsOfRoute(dec, routeId).reduce((n, p) => n + dayCount(p.days), 0);
      more += flights.reduce((n, p) => n + dayCount(p.days), 0) - before;
    }
    expect(more).toBeGreaterThan(20);
    const res2 = applyCommand(dec, worldW, { type: 'UpdateTimetable', airlineId: decId, payload: { routes: [...o!.pkg].map(([routeId, flights]) => ({ routeId, flights })), historic: true } });
    expect(res2.ok).toBe(true);
  }, slow(60_000));

  it('repairs cabins that are too long in saves from before the fix', () => {
    const { state } = austrian();
    const a = Object.values(state.aircraft).find((x) => x.typeId === 'A320')!;
    a.cabin = [{ cls: 'J', product: 'euro', pitch: 31, seats: 20 }, { cls: 'Y', product: 'economy', pitch: 30, seats: 154 }];
    const loaded = migrate(JSON.parse(JSON.stringify(state)))!;
    const fixed = loaded.aircraft[a.id]!;
    expect(validateCabin(getAircraftType('A320'), fixed.cabin)).toBeNull();
    expect(fixed.seats).toBe(fixed.cabin.reduce((s, c) => s + c.seats, 0));
  }, slow(60_000));

  it('runs realistically: about break-even in the first winter month', () => {
    const { state, id } = austrian(simTime(2026, 11, 2));
    advance(state, world, simTime(2026, 12, 1));
    const month = state.finance[id]!.months.at(-1)!;
    const costs = Object.entries(month.lines).filter(([k]) => k !== 'revenue').reduce((s, [, v]) => s + v, 0);
    const margin = (month.lines.revenue - costs) / month.lines.revenue;
    expect(margin).toBeGreaterThan(-0.12);
    expect(margin).toBeLessThan(0.12);
    let pax = 0;
    let transfer = 0;
    for (const r of Object.values(month.routes)) {
      pax += r.pax;
      transfer += r.transfer ?? 0;
    }
    expect(pax).toBeGreaterThan(600_000); // real: ≈ 1 m passengers in November
    expect(transfer / pax).toBeGreaterThan(0.25);
  }, slow(60_000));

  it('carries the connecting passengers its real routes are known to have (2026-12-25)', () => {
    const { state, id } = austrian(simTime(2027, 7, 11), worldW);
    let pax = 0;
    let transfer = 0;
    for (const r of Object.values(state.routes)) {
      if (r.airlineId !== id) continue;
      const w = routeOutlook(state, worldW, r, 1, 1)?.week;
      if (!w) continue;
      pax += w.pax;
      transfer += w.transferPax;
      // Long-haul flights live from them: New York was half empty.
      if (r.destinationId === 'KJFK') expect(w.pax / w.seats).toBeGreaterThan(0.7);
    }
    // Vienna Airport 2024: ≈ 46 % of Austrian's passengers change planes; the model was at 28 %.
    expect(transfer / pax).toBeGreaterThan(0.32);
    expect(transfer / pax).toBeLessThan(0.5);
  }, slow(60_000));

  it('travellers whose flight is full take another flight that day (2026-12-25)', () => {
    const flight = (seats: number, dep: number): PlannedFlight => ({ dir: 0, days: 127, dep, type: getAircraftType('A320'), seats, cabin: [{ cls: 'Y', product: 'economy', pitch: 30, seats }], ageYears: 5 } as PlannedFlight);
    const midday = (morning: number, own = false) => {
      const flights = [flight(morning, 7 * 60), flight(180, 11 * 60), { ...flight(180, 18 * 60), dir: 1 as const }];
      const plan = { type: getAircraftType('A320'), seats: 180, cabin: flights[1]!.cabin, frequency: 14, fareFactor: 1, ageYears: 5, rampUp: 1, flights };
      return routeWeek(world, ap('LOWW'), ap('LSZH'), plan, new Date(Date.UTC(2027, 5, 15)), own ? { exclude: 'AUA' } : {}).byFlight[1]!.pax;
    };
    expect(midday(20)).toBeGreaterThan(midday(220) * 1.01);
    // The real airlines' own sums stay as they were fitted.
    expect(midday(20, true)).toBeCloseTo(midday(220, true), 5);
  });

  it('group partners leave the player alone', () => {
    const { state, id } = austrian();
    // A deep price cut to Frankfurt (Lufthansa's hub): Lufthansa doesn't follow it.
    const route = Object.values(state.routes).find((r) => r.destinationId === 'EDDF')!;
    expect(applyCommand(state, world, { type: 'UpdateRoute', airlineId: id, payload: { routeId: route.id, aircraftId: route.aircraftId, frequency: route.frequency, fareFactor: 0.6, flights: pairsOfRoute(state, route.id) } }).ok).toBe(true);
    advance(state, world, simTime(2026, 12, 5));
    expect(state.ai.routes[aiRouteKey('DLH', 'EDDF', 'LOWW')]?.fare ?? 1.05).toBeGreaterThan(1);
    const entries = state.messages.filter((m) => m.kind === 'aiEnter' && ['Lufthansa', 'Swiss International Air Lines', 'Eurowings'].includes(String(m.params.airline)));
    expect(entries).toHaveLength(0);
  }, slow(90_000));
});

// Phase 6.4: Austrian in past years.
const realPast = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson, historyJson as never);
const worldAt = worldCache({ airports: airportsJson as Airport[], countries: countriesJson as unknown as Record<string, Country>, realAirlines: realPast, fxHistory: fxJson as never, airportHistory: airportHistoryJson as never });
const provider = (s: GameState) => worldAt(s.options.startYear, toDate(s.time));

function austrianIn(year: number) {
  const start = simTime(year, 1, 1);
  const state = createGame({ seed: 3, startYear: year, startTime: start, timeMode: 'weekly', realism: 'realistic', scheduling: 'detailed' }, provider({ options: { startYear: year }, time: start } as GameState));
  const result = applyCommand(state, provider(state), { type: 'TakeOverAirline', payload: { realId: 'AUA' } });
  expect(result.ok).toBe(true);
  const id = (result as { id: string }).id;
  const fleet = Object.values(state.aircraft).filter((a) => a.airlineId === id);
  const count = (type: string) => fleet.filter((a) => a.typeId === type).length;
  return { state, id, airline: state.airlines[id]!, fleet, count };
}

describe('taking over Austrian Airlines in past years (6.4)', () => {
  it('1985: the DC-9 and MD-80 fleet, schillings, no partners yet, a valid timetable', () => {
    const { state, airline, fleet, count } = austrianIn(1985);
    expect(count('DC93')).toBe(9);
    expect(count('MD82')).toBe(13);
    expect(count('A320')).toBe(0);
    expect(fleet.every((a) => a.registration.startsWith('OE-L') && a.owned)).toBe(true);
    expect(new Set(fleet.map((a) => a.registration)).size).toBe(fleet.length);
    expect(airline.currency).toBe('ATS');
    expect(airline.partners).toEqual([]);
    const routes = Object.values(state.routes);
    expect(routes.length).toBeGreaterThan(25);
    const w = provider(state);
    for (const r of routes) expect(validateSpecs(state, w, r, pairsOfRoute(state, r.id))).toBeNull();
    // Austrian no longer flies as an AI airline in this game.
    expect(state.ai.airlines.AUA?.status).toBe('player');
  });

  it('partners follow history: Qualiflyer in 1999, Star Alliance and subsidiaries in 2001, the Lufthansa Group later', () => {
    const in1999 = austrianIn(1999).airline.partners!;
    expect(in1999).toEqual(expect.arrayContaining(['Q694098', 'Q660191'])); // Swissair, Tyrolean
    expect(in1999).not.toContain('DLH');
    const in2001 = austrianIn(2001).airline.partners!;
    expect(in2001).toEqual(expect.arrayContaining(['DLH', 'UAL', 'Q660191', 'Q1807298'])); // Star + Tyrolean + Lauda Air
    expect(in2001).not.toContain('Q694098');
    expect(austrianIn(2012).airline.partners).toEqual(expect.arrayContaining(['DLH', 'SWR', 'EWG']));
  }, slow(60_000));

  it('subsidiaries at Vienna fly for Austrian: in 2001 Tyrolean and Lauda Air join with their aircraft and routes', () => {
    const { state, fleet } = austrianIn(2001);
    const joined = state.messages.filter((m) => m.kind === 'subsidiaryJoined').map((m) => m.params.airline);
    expect(joined).toEqual(expect.arrayContaining(['Tyrolean Airways', 'Lauda Air']));
    expect(state.ai.airlines.Q660191?.status).toBe('player');
    expect(state.ai.airlines.Q1807298?.status).toBe('player');
    // Tyrolean's turboprops and regional jets and Lauda Air's Boeings are in the fleet now.
    expect(fleet.some((a) => a.typeId.startsWith('DH8'))).toBe(true);
    expect(fleet.some((a) => a.typeId === 'B763')).toBe(true);
    const w = provider(state);
    for (const r of Object.values(state.routes)) expect(validateSpecs(state, w, r, pairsOfRoute(state, r.id))).toBeNull();
  }, slow(60_000));

  it('1985 runs about like the real Austrian of the time (small profit or loss)', () => {
    const { state, id } = austrianIn(1985);
    advance(state, provider, simTime(1985, 4, 1));
    const month = state.finance[id]!.months.at(-1)!;
    const costs = Object.entries(month.lines).filter(([k]) => k !== 'revenue').reduce((s, [, v]) => s + v, 0);
    const margin = (month.lines.revenue - costs) / month.lines.revenue;
    // Real: a small profit (≈ 3 % over 1985); the model's whole year 1985: ≈ +3 %, March alone a little more.
    expect(margin).toBeGreaterThan(-0.15);
    expect(margin).toBeLessThan(0.2);
  }, slow(120_000));

  it('the summer schedule goes ahead without the flights a newer route has taken the aircraft for', () => {
    const { state, id } = austrian(simTime(2026, 12, 20), worldW);
    const airline = state.airlines[id]!;
    const start = simTime(2027, 3, 28);
    const o = seasonSchedule(state, worldW, airline, start)!;
    const routes = [...o.pkg].map(([routeId, flights]) => ({ routeId, flights }));
    const long = routes.filter((r) => state.routes[r.routeId]!.distanceKm > 5000);
    expect(long.length).toBeGreaterThanOrEqual(3);
    // (A route with several added days, so that some are left.)
    const more = (r: (typeof long)[number]) => r.flights.reduce((n, f) => n + dayCount(f.days & ~(f.id ? state.flights[f.id]?.days ?? 0 : 0)), 0);
    // One of the added flights' times is taken by another route meanwhile, and one of the routes is closed.
    const added = long.filter((r) => more(r) > 1).flatMap((r) => r.flights.map((f) => ({ r, f, was: f.id ? state.flights[f.id]?.days ?? 0 : 0 }))).find((x) => x.f.days & ~x.was)!;
    const free = added.f.days & ~added.was;
    state.slots!.LOWW!.held = state.slots!.LOWW!.held.map((n) => n + 2);
    const taken = [0, 1, 2, 3, 4, 5, 6].filter((d) => free & (1 << d)).flatMap((d) => ['EGPF', 'LFBD', 'EFHK'].map((destinationId) => ({ d, destinationId }))).some(({ d, destinationId }) =>
      applyCommand(state, worldW, { type: 'OpenRoute', airlineId: id, payload: { destinationId, originId: 'LOWW', aircraftId: added.f.aircraftId, frequency: 0, fareFactor: 1, flights: [{ aircraftId: added.f.aircraftId, dep: added.f.dep, days: 1 << d, groundMin: 90 }] } }).ok,
    );
    expect(taken).toBe(true);
    const command = (partial: boolean) => ({ type: 'UpdateTimetable' as const, airlineId: id, payload: { routes, effectiveAt: start, historic: true, ...(partial ? { partial } : {}) } });
    expect(applyCommand(structuredClone(state), worldW, command(false)).ok).toBe(false);
    expect(applyCommand(state, worldW, command(true)).ok).toBe(true);
    const plan = airline.seasonPlans!.find((p) => p.start === start)!;
    expect(Object.keys(plan.routes).length).toBeGreaterThanOrEqual(routes.length - 2);
    // The clashing route keeps the rest of its summer flights.
    const days = (l: { days: number }[]) => l.reduce((n, p) => n + dayCount(p.days), 0);
    expect(days(plan.routes[added.r.routeId]!)).toBeGreaterThan(days(pairsOfRoute(state, added.r.routeId)));
    expect(days(plan.routes[added.r.routeId]!)).toBeLessThan(days(added.r.flights));
  }, slow(120_000));

  it('more aircraft than work: the oldest hands its flights to the others and is sold', () => {
    const { state, id } = austrian(simTime(2026, 12, 1), worldW);
    const airline = state.airlines[id]!;
    const wide = () => Object.values(state.aircraft).filter((a) => a.airlineId === id && a.status === 'active' && getAircraftType(a.typeId).category === 'widebody');
    const flown = () => Object.values(state.flights).reduce<Record<string, number>>((n, p) => ({ ...n, [p.routeId]: (n[p.routeId] ?? 0) + dayCount(p.days) }), {});
    // As if the summer had stayed as thin as the winter.
    expect(surplusOf(state, airline, 'widebody')).toBe(true);
    ensureMgmt(state, worldW);
    airline.mgmt!.delegation.fleet = 'approve';
    retireReview(state, worldW, airline);
    // Not decided in winter, when the summer's work isn't there yet.
    expect(airline.mgmt!.proposals.some((x) => x.kind === 'retireAircraft')).toBe(false);
    state.time = simTime(2027, 6, 2);
    const before = flown();
    const count = wide().length;
    retireReview(state, worldW, airline);
    const p = airline.mgmt!.proposals.find((x) => x.kind === 'retireAircraft')!;
    expect(p).toBeDefined();
    // The oldest ones first: a 767 or 777, not a 787.
    expect(['B763', 'B772']).toContain(wide().find((a) => a.registration === p.params.registration)!.typeId);
    expect(applyCommand(state, worldW, p.command)).toMatchObject({ ok: true });
    expect(wide()).toHaveLength(count - 1);
    // Every route keeps its flights.
    expect(flown()).toEqual(before);
  }, slow(120_000));

  it('a fleet with enough work keeps its size', () => {
    const { state, id } = austrian(simTime(2027, 5, 31));
    const airline = state.airlines[id]!;
    // The least busy long-haul aircraft gone, the rest have work.
    for (let n = 0; n < 12 && surplusOf(state, airline, 'widebody'); n++) {
      const a = Object.values(state.aircraft).filter((x) => x.airlineId === id && x.status === 'active' && getAircraftType(x.typeId).category === 'widebody').sort((x, y) => aircraftHours(state, x.id) - aircraftHours(state, y.id))[0]!;
      a.spare = true;
    }
    expect(surplusOf(state, airline, 'widebody')).toBe(false);
    retireReview(state, world, airline);
    expect(airline.mgmt!.proposals.some((p) => p.kind === 'retireAircraft' && /7[678]7/.test(String(p.params.type)))).toBe(false);
  }, slow(120_000));
});
