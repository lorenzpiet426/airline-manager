// Onboard product: Wi-Fi, entertainment, meals and kits (2026-12-13).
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
import { standardCabin, totalSeats } from './cabins';
import { applyCommand } from './commands';
import { createGame } from './game';
import { ensureMgmt, routeOutlook } from './managers';
import { onboardReview, routeServiceReview } from './product';
import { fitQuote, onboardOf, productDelta, targetHardware, typicalHardware } from './onboard';
import { trialSales } from './bookings';
import { PRESETS } from '../data/businessModels';
import { groundReview } from './product';
import { buildRealAirlines } from './realAirlines';
import type { Aircraft, GameState, Manager } from './state';
import { MINUTES_PER_DAY, simTime } from './time';
import { buildEngineWorld } from './world';
import { slow } from '../testing/slow';

const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never, eurostatJson);
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
const DAY = MINUTES_PER_DAY;

function startup(year = 2027) {
  const state = createGame({ seed: 9, startYear: year === 2027 ? 2026 : year, startTime: simTime(year, 3, 1), timeMode: 'weekly', realism: 'realistic', scheduling: 'simple' });
  const r = applyCommand(state, world, {
    type: 'FoundAirline',
    payload: { name: 'Danube Air', iata: 'D8', icao: 'DNF', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' },
  }) as { ok: true; id: string };
  delete state.airlines[r.id]!.crew;
  return { state, airlineId: r.id };
}

function addAircraft(state: GameState, airlineId: string, id: string, typeId: string, style: 'twoShort' | 'twoLong'): Aircraft {
  const ty = getAircraftType(typeId);
  const cabin = standardCabin(ty, style);
  state.aircraft[id] = {
    id, typeId, airlineId, registration: `OE-${id}`, builtYear: 2018, seats: totalSeats(cabin), cabin, status: 'active', deliveryAt: state.time, locationId: 'LOWW',
    lease: { lessor: 'AerCap', monthlyRent: { amount: 350_000, currency: 'USD' }, deposit: { amount: 700_000, currency: 'USD' }, startAt: state.time, endAt: state.time + 1e7 },
  };
  return state.aircraft[id]!;
}

describe('onboard product', () => {
  it('typical products follow the model and the year', () => {
    const a321 = getAircraftType('A21N');
    const b789 = getAircraftType('B789');
    expect(typicalHardware('network', b789, 2026)).toEqual({ wifi: 'paid', tech: 'leo', ife: 'seatback' });
    expect(typicalHardware('lowcost', a321, 2026)).toEqual({ wifi: 'none', ife: 'none' });
    expect(typicalHardware('network', b789, 2008).wifi).toBe('none');
    const { state, airlineId } = startup();
    const ctx = onboardOf(state, state.airlines[airlineId])!.onboard!;
    // The typical product changes nothing.
    const d = productDelta(ctx, { typeId: 'A21N' }, a321, 'Y', 900, 0);
    expect(d).toEqual({ points: 0, costPerPaxUsd: 0, revenuePerPaxUsd: 0 });
    // A network A321neo has paid Wi-Fi as standard: free Wi-Fi is noticed, none is missed and loses the Wi-Fi sales.
    expect(productDelta(ctx, { typeId: 'A21N', onboard: { wifi: 'free', tech: 'leo', ife: 'none' } }, a321, 'Y', 900, 0).points).toBeGreaterThan(1.5);
    const none = productDelta(ctx, { typeId: 'A21N', onboard: { wifi: 'none', ife: 'none' } }, a321, 'Y', 900, 0);
    expect(none.points).toBeLessThan(0);
    expect(none.revenuePerPaxUsd).toBeLessThan(0);
    state.airlines[airlineId]!.service = { meals: { Y: { short: 'meal' } } };
    const meal = productDelta(onboardOf(state, state.airlines[airlineId])!.onboard!, { typeId: 'A21N' }, a321, 'Y', 900, 0);
    expect(meal.costPerPaxUsd).toBeGreaterThan(4);
    expect(meal.points).toBeGreaterThan(1);
  });

  it('fitting costs money and days, waits for a heavy check if asked, and is refused where it is not possible', () => {
    const { state, airlineId } = startup();
    const a = addAircraft(state, airlineId, 'A1', 'A21N', 'twoShort');
    const airline = state.airlines[airlineId]!;
    const cash = airline.cash.amount;
    const q = fitQuote(state, airline, a, targetHardware(state, airline, a, { wifi: 'free', ife: 'stream' }));
    // A network airline's A321neo has paid Wi-Fi already (typical): only the streaming system is fitted.
    expect(q.costUsd).toBeGreaterThan(100_000);
    expect(applyCommand(state, world, { type: 'SetOnboard', airlineId, payload: { aircraftId: 'A1', wifi: 'free', ife: 'stream' } }).ok).toBe(true);
    expect(airline.cash.amount).toBeLessThan(cash);
    expect(a.onboard).toEqual({ wifi: 'free', tech: 'leo', ife: 'stream' });
    expect(a.refitUntil).toBeGreaterThan(state.time);
    expect(a.onboardDepreciation!.perDay).toBeGreaterThan(0);
    // Paid instead of free: nothing to fit.
    expect(fitQuote(state, airline, a, targetHardware(state, airline, a, { wifi: 'paid', ife: 'stream' })).costUsd).toBe(0);
    const b = addAircraft(state, airlineId, 'A2', 'A21N', 'twoShort');
    expect(applyCommand(state, world, { type: 'SetOnboard', airlineId, payload: { aircraftId: 'A2', wifi: 'free', ife: 'stream', when: 'atCheck' } }).ok).toBe(true);
    expect(b.onboard).toBeUndefined();
    expect(b.onboardAtCheck).toEqual({ wifi: 'free', ife: 'stream' });
    addAircraft(state, airlineId, 'T1', 'AT76', 'twoShort');
    expect(applyCommand(state, world, { type: 'SetOnboard', airlineId, payload: { aircraftId: 'T1', wifi: 'paid', ife: 'none' } })).toMatchObject({ ok: false, error: 'notForType' });
    const old = startup(2005);
    addAircraft(old.state, old.airlineId, 'O1', 'A320', 'twoShort');
    expect(applyCommand(old.state, world, { type: 'SetOnboard', airlineId: old.airlineId, payload: { aircraftId: 'O1', wifi: 'paid', ife: 'none' } })).toMatchObject({ ok: false, error: 'notYetAvailable' });
  });

  it('a better product wins travellers and costs more on a long route', () => {
    const { state, airlineId } = startup();
    const a = addAircraft(state, airlineId, 'W1', 'B789', 'twoLong');
    const opened = applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: 'KJFK', aircraftId: 'W1', frequency: 7, fareFactor: 1 } } as never) as { ok: boolean; id: string };
    expect(opened.ok).toBe(true);
    const route = state.routes[opened.id]!;
    state.time += 7 * DAY;
    const base = routeOutlook(state, world, route)!;
    // Lean: no screens, no Wi-Fi, snacks only.
    a.onboard = { wifi: 'none', ife: 'none' };
    state.airlines[airlineId]!.service = { meals: { Y: { long: 'snack' }, J: { long: 'meal' } } };
    const lean = routeOutlook(state, world, route)!;
    expect(lean.revenue).toBeLessThan(base.revenue);
    // Premium: free Wi-Fi, premium meals.
    a.onboard = { wifi: 'free', tech: 'leo', ife: 'seatback' };
    state.airlines[airlineId]!.service = { meals: { Y: { long: 'premium' }, J: { long: 'premium' } }, kits: { J: 'premium' } };
    const rich = routeOutlook(state, world, route)!;
    expect(rich.revenue).toBeGreaterThan(base.revenue);
    // The richer product costs more than it earns at today's fares on this route? Either way the costs rise:
    expect(rich.revenue - rich.result).toBeGreaterThan(base.revenue - base.result);
    // The head of product looks at the type in January and at a class's meals in April.
    a.onboard = { wifi: 'none', ife: 'none' };
    delete state.airlines[airlineId]!.service;
    ensureMgmt(state, world);
    const head: Manager = { id: 'P1', dept: 'product', name: 'Test Head', skill: 5, experience: 10, specialty: null, salaryUsd: 150_000, hiredAt: state.time };
    const airline = state.airlines[airlineId]!;
    airline.mgmt!.heads.product = head;
    airline.mgmt!.delegation.product = 'approve';
    state.time = simTime(2028, 1, 20);
    onboardReview(state, world, airline, head);
    const fit = airline.mgmt!.proposals.find((p) => p.kind === 'onboardFit' || p.kind === 'wifiProgramme');
    expect(fit).toBeDefined();
    expect(applyCommand(state, world, { type: 'ApproveProposal', airlineId, payload: { id: fit!.id, ...(fit!.options ? { optionId: fit!.options[0]!.id } : {}) } } as never).ok).toBe(true);
    // Screens or Wi-Fi new to the type come as a programme (2026-12-26).
    expect(airline.cabinProgrammes?.length ?? 0).toBe(fit!.kind === 'wifiProgramme' || fit!.options?.some((o) => o.command.type === 'StartCabinProgramme') ? 1 : 0);
    // What waits for the next heavy check isn't proposed again (2026-12-24).
    airline.mgmt!.proposals = [];
    delete airline.cabinProgrammes;
    a.onboardAtCheck = { wifi: 'free', ife: 'none' } as never;
    onboardReview(state, world, airline, head);
    expect(airline.mgmt!.proposals.some((p) => p.kind === 'onboardFit' || p.kind === 'wifiProgramme')).toBe(false);
    state.time = simTime(2028, 4, 20);
    onboardReview(state, world, airline, head);
  }, slow(60_000));

  it("a route's own product (2026-12-22) changes that route only; the head of product proposes one on a busy route", () => {
    const { state, airlineId } = startup();
    addAircraft(state, airlineId, 'W1', 'B789', 'twoLong');
    addAircraft(state, airlineId, 'W2', 'B789', 'twoLong');
    const open = (dest: string, ac: string) => (applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: dest, aircraftId: ac, frequency: 7, fareFactor: 1 } } as never) as { ok: boolean; id: string }).id;
    const jfk = state.routes[open('KJFK', 'W1')]!;
    const ord = state.routes[open('KORD', 'W2')]!;
    state.time += 7 * DAY;
    const before = [routeOutlook(state, world, jfk)!, routeOutlook(state, world, ord)!];
    // Premium meals in business on JFK only.
    expect(applyCommand(state, world, { type: 'SetRouteService', airlineId, payload: { routeId: jfk.id, cls: 'J', meal: 'premium' } } as never).ok).toBe(true);
    expect(applyCommand(state, world, { type: 'SetRouteService', airlineId, payload: { routeId: jfk.id, cls: 'Y', meal: 'snack' } } as never).ok).toBe(true);
    expect(jfk.service).toEqual({ meals: { J: 'premium', Y: 'snack' } });
    const after = [routeOutlook(state, world, jfk)!, routeOutlook(state, world, ord)!];
    expect(after[0]!.result).not.toBe(before[0]!.result);
    expect(after[1]!.result).toBe(before[1]!.result);
    // Back to the airline's standard; nonsense refused.
    applyCommand(state, world, { type: 'SetRouteService', airlineId, payload: { routeId: jfk.id, cls: 'J', meal: null } } as never);
    applyCommand(state, world, { type: 'SetRouteService', airlineId, payload: { routeId: jfk.id, cls: 'Y', meal: null } } as never);
    expect(jfk.service).toBeUndefined();
    expect(routeOutlook(state, world, jfk)!.result).toBe(before[0]!.result);
    expect(applyCommand(state, world, { type: 'SetRouteService', airlineId, payload: { routeId: jfk.id, cls: 'J', meal: 'bob' } } as never).ok).toBe(false);
    // The head of product looks at the busiest routes: needs last week's figures.
    state.finance[airlineId] = { ...(state.finance[airlineId] as object), history: [{ routes: { [jfk.id]: { pax: 3000, classes: { J: { pax: 300, seats: 400 }, Y: { pax: 2700, seats: 3000 } } } } } as never] } as never;
    ensureMgmt(state, world);
    const airline = state.airlines[airlineId]!;
    const head: Manager = { id: 'P1', dept: 'product', name: 'Test Head', skill: 5, experience: 10, specialty: null, salaryUsd: 150_000, hiredAt: state.time };
    airline.mgmt!.heads.product = head;
    airline.mgmt!.delegation.product = 'approve';
    // Just decided: left alone for a year (2026-12-27); after that they look again.
    routeServiceReview(state, world, airline, head);
    expect(airline.mgmt!.proposals.filter((x) => x.kind === 'routeService')).toHaveLength(0);
    airline.productSettled![`route|${jfk.id}`] = state.time - 53 * 7 * DAY;
    routeServiceReview(state, world, airline, head);
    // Whatever it proposes is for that route, and trying the options left the route as it was.
    expect(airline.mgmt!.proposals.filter((x) => x.kind === 'routeService').length).toBeGreaterThan(0);
    for (const p of airline.mgmt!.proposals.filter((x) => x.kind === 'routeService')) expect((p.command as { payload: { routeId: string } }).payload.routeId).toBe(jfk.id);
    expect(jfk.service).toBeUndefined();
    expect(airline.mgmt!.reviewed[`rs|${jfk.id}`]).toBe(state.time);
  }, slow(60_000));

  it('ground and travel extras (2026-12-22): typical changes nothing, more earns points and costs, selling earns money', () => {
    const { state, airlineId } = startup();
    const airline = state.airlines[airlineId]!;
    const a321 = getAircraftType('A21N');
    const ctx = () => onboardOf(state, airline).onboard!;
    expect(productDelta(ctx(), { typeId: 'A21N' }, a321, 'J', 900, 0)).toEqual({ points: 0, costPerPaxUsd: 0, revenuePerPaxUsd: 0 });
    // Fast track for economy too: points and a cost; lounge visits sold to economy: money.
    expect(applyCommand(state, world, { type: 'SetGround', airlineId, payload: { extra: 'fastTrack', cls: 'Y', mode: 'included' } } as never).ok).toBe(true);
    const ft = productDelta(ctx(), { typeId: 'A21N' }, a321, 'Y', 900, 0);
    expect(ft.points).toBeGreaterThan(0);
    expect(ft.costPerPaxUsd).toBeGreaterThan(0);
    expect(applyCommand(state, world, { type: 'SetGround', airlineId, payload: { extra: 'lounge', cls: 'Y', mode: 'sold' } } as never).ok).toBe(true);
    expect(productDelta(ctx(), { typeId: 'A21N' }, a321, 'Y', 900, 0).revenuePerPaxUsd).toBeGreaterThan(0);
    // No fast track in business at a network airline: missed more than it is worth when added.
    expect(applyCommand(state, world, { type: 'SetGround', airlineId, payload: { extra: 'fastTrack', cls: 'J', mode: 'none' } } as never).ok).toBe(true);
    expect(productDelta(ctx(), { typeId: 'A21N' }, a321, 'J', 900, 0).points).toBeLessThan(-2);
    // A chauffeur for business on a long flight; nonsense refused.
    expect(applyCommand(state, world, { type: 'SetGround', airlineId, payload: { extra: 'chauffeur', cls: 'J', mode: 'included' } } as never).ok).toBe(true);
    expect(productDelta(ctx(), { typeId: 'B789' }, getAircraftType('B789'), 'J', 9000, 1).costPerPaxUsd).toBeGreaterThan(100);
    expect(applyCommand(state, world, { type: 'SetGround', airlineId, payload: { extra: 'chauffeur', cls: 'Y', mode: 'included' } } as never).ok).toBe(false);
    expect(applyCommand(state, world, { type: 'SetGround', airlineId, payload: { extra: 'lounge', cls: 'J', mode: 'sold' } } as never).ok).toBe(false);
    // Back to typical.
    for (const [extra, cls] of [['fastTrack', 'Y'], ['lounge', 'Y'], ['fastTrack', 'J'], ['chauffeur', 'J']] as const) applyCommand(state, world, { type: 'SetGround', airlineId, payload: { extra, cls, mode: null } } as never);
    expect(productDelta(ctx(), { typeId: 'A21N' }, a321, 'J', 900, 0)).toEqual({ points: 0, costPerPaxUsd: 0, revenuePerPaxUsd: 0 });
  });

  it('paid extras on board (2026-12-22): typical changes nothing; selling earns money and costs a little rating', () => {
    const { state, airlineId } = startup();
    const airline = state.airlines[airlineId]!;
    const a321 = getAircraftType('A21N');
    const ctx = () => onboardOf(state, airline).onboard!;
    const set = (extra: string, cls: string, mode: string | null) => applyCommand(state, world, { type: 'SetExtra', airlineId, payload: { extra, cls, mode } } as never).ok;
    expect(productDelta(ctx(), { typeId: 'A21N' }, a321, 'Y', 900, 0)).toEqual({ points: 0, costPerPaxUsd: 0, revenuePerPaxUsd: 0 });
    // A network airline today sells extra-legroom seats; giving them out free costs money and earns a little rating.
    expect(ctx().extra('Y', 'legroom')).toBe('sold');
    expect(set('legroom', 'Y', 'included')).toBe(true);
    const free = productDelta(ctx(), { typeId: 'A21N' }, a321, 'Y', 900, 0);
    expect(free.points).toBeGreaterThan(0);
    expect(free.revenuePerPaxUsd).toBeLessThan(0);
    set('legroom', 'Y', null);
    // Empty middle seats and meals ordered ahead earn money; meals cost catering.
    expect(set('emptyMiddle', 'Y', 'sold')).toBe(true);
    expect(set('preorder', 'Y', 'sold')).toBe(true);
    const sold = productDelta(ctx(), { typeId: 'A21N' }, a321, 'Y', 900, 0);
    expect(sold.revenuePerPaxUsd).toBeGreaterThan(0.5);
    expect(sold.costPerPaxUsd).toBeGreaterThan(0);
    // No duty-free: less money, a little rating back.
    expect(set('dutyFree', 'Y', 'none')).toBe(true);
    expect(productDelta(ctx(), { typeId: 'A21N' }, a321, 'Y', 900, 0).revenuePerPaxUsd).toBeLessThan(sold.revenuePerPaxUsd);
    // Wi-Fi plans matter only where Wi-Fi is sold.
    expect(set('wifiPlans', 'Y', 'tiers')).toBe(true);
    const none = productDelta(ctx(), { typeId: 'A21N', onboard: { wifi: 'none', ife: 'none' } }, a321, 'Y', 900, 0);
    const paid = productDelta(ctx(), { typeId: 'A21N', onboard: { wifi: 'paid', tech: 'leo', ife: 'none' } }, a321, 'Y', 900, 0);
    set('wifiPlans', 'Y', null);
    const single = productDelta(ctx(), { typeId: 'A21N', onboard: { wifi: 'paid', tech: 'leo', ife: 'none' } }, a321, 'Y', 900, 0);
    expect(paid.points).toBeGreaterThan(single.points);
    expect(paid.revenuePerPaxUsd).toBeGreaterThan(single.revenuePerPaxUsd);
    expect(none.points).toBeLessThan(paid.points);
    // Nonsense refused: an empty middle seat in business, legroom sold at an airline that sells all seats.
    expect(set('emptyMiddle', 'J', 'sold')).toBe(false);
    airline.business = { model: 'lowcost', levers: { ...PRESETS.lowcost }, pending: [] };
    expect(set('legroom', 'Y', 'included')).toBe(false);
  });

  it('bag per fare (2026-12-22): at an airline charging for bags, a fare with the bag included sells more; the head of product looks at the ground extras', () => {
    const { state, airlineId } = startup();
    const airline = state.airlines[airlineId]!;
    airline.business = { model: 'lowcost', levers: { ...PRESETS.lowcost }, pending: [] };
    const a = addAircraft(state, airlineId, 'N1', 'A21N', 'twoShort');
    a.cabin = [{ cls: 'Y', product: 'economy', pitch: 29, seats: 220 }];
    a.seats = 220;
    const opened = applyCommand(state, world, { type: 'OpenRoute', airlineId, payload: { destinationId: 'LEPA', aircraftId: 'N1', frequency: 7, fareFactor: 1 } } as never) as { ok: boolean; id: string };
    expect(opened.ok).toBe(true);
    const route = state.routes[opened.id]!;
    state.time += 7 * DAY;
    const one = (bag?: 'included' | 'paid') => [{ id: 'basic', name: 'Basic', factor: 1, flexible: false, closeDays: 0, share: null, ...(bag ? { bag } : {}) }];
    const plain = trialSales(state, world, route, 'Y', { buckets: one() });
    const withBag = trialSales(state, world, route, 'Y', { buckets: one('included') });
    expect(withBag.pax).toBeGreaterThan(plain.pax);
    // The bucket editor's rule is kept; nonsense refused.
    expect(applyCommand(state, world, { type: 'SetFareBuckets', airlineId, payload: { cls: 'Y', buckets: one('included') } } as never).ok).toBe(true);
    expect(airline.fares?.Y?.[0]?.bag).toBe('included');
    expect(applyCommand(state, world, { type: 'SetFareBuckets', airlineId, payload: { cls: 'Y', buckets: [{ ...one()[0]!, bag: 'maybe' }] } } as never).ok).toBe(false);
    // The head of product: proposals (if any) are ground changes, and trying them left the settings as they were.
    state.finance[airlineId] = { ...(state.finance[airlineId] as object), history: [{ routes: { [route.id]: { pax: 2500, classes: { Y: { pax: 2500, seats: 3080 } } } } } as never] } as never;
    ensureMgmt(state, world);
    const head: Manager = { id: 'P1', dept: 'product', name: 'Test Head', skill: 5, experience: 10, specialty: null, salaryUsd: 150_000, hiredAt: state.time };
    airline.mgmt!.heads.product = head;
    airline.mgmt!.delegation.product = 'approve';
    for (let i = 0; i < 3; i++) groundReview(state, world, airline, head);
    for (const p of airline.mgmt!.proposals.filter((x) => x.dept === 'product')) expect(['groundChange', 'extraChange']).toContain(p.kind);
    expect(airline.service?.ground).toBeUndefined();
    expect(airline.service?.extras).toBeUndefined();
  }, slow(60_000));
});
