// Leasing out own aircraft (2027-01-01): offers, rent, failures, the way back, selling with the lease.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import { LEASE_OUT } from '../data/leaseOut';
import type { Airport, Country } from '../data/types';
import { applyCommand } from './commands';
import { balanceSheet } from './debt';
import { aircraftMarketValueUsd, newOwnership } from './fleet';
import { createGame } from './game';
import { leaseOutDailyStep, leaseOutPerDay, leaseYear, lessees, offerChance, saleWithLeaseUsd, usualRentUsd } from './leaseOut';
import type { RealAirlines } from './realAirlines';
import type { Aircraft, GameState } from './state';
import { MINUTES_PER_DAY, simTime } from './time';
import { buildEngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
const plain = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);
const real = (id: string, country: string, n: number, type = 'A320') => ({ id, name: `Air ${id}`, country, model: 'legacy', hubs: ['LOWW'], bases: [], registered: [], fleet: [{ type, inService: n, orders: 0, seats: 180 }] });
const list = [real('a', 'IT', 40), real('b', 'ES', 50), real('c', 'EG', 20), real('d', 'VN', 30), real('e', 'DE', 2), real('f', 'RU', 90), real('g', 'FR', 60, 'B738')];
const world = { ...plain, realAirlines: { byId: new Map(list.map((x) => [x.id, x])), routesOf: () => [] } as unknown as RealAirlines };

function game(built = 2016) {
  const state = createGame({ seed: 3, startYear: 2026, startTime: simTime(2027, 2, 1), timeMode: 'weekly', realism: 'realistic', scheduling: 'simple' });
  const id = (applyCommand(state, plain, { type: 'FoundAirline', payload: { name: 'Rent Air', iata: 'R7', icao: 'RNT', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 75_000_000, controller: 'human' } }) as { id: string }).id;
  const me = state.airlines[id]!;
  const offer = state.market.offers[0]!;
  const a = { id: 'AC1', typeId: 'A320', airlineId: id, registration: 'OE-LXX', builtYear: built, seats: 180, cabin: offer.cabin, status: 'active', deliveryAt: state.time - 400 * DAY, locationId: 'LOWW' } as Aircraft;
  a.owned = newOwnership(state, a, 18e6, me.currency);
  state.aircraft[a.id] = a;
  return { state, id, me, a, run: (type: string, payload: object) => applyCommand(state, world, { type, airlineId: id, payload } as never) as { ok: boolean; error?: string } };
}
const days = (state: GameState, n: number, until: () => boolean = () => false) => {
  for (let i = 0; i < n && !until(); i++) {
    state.time += DAY;
    leaseOutDailyStep(state, world);
  }
};
function signed(built?: number) {
  const g = game(built);
  expect(g.run('OfferLease', { aircraftId: 'AC1', rent: 'usual', years: 5 }).ok).toBe(true);
  days(g.state, 400, () => !!g.me.leaseAds![0]!.offers.length);
  const o = g.me.leaseAds![0]!.offers[0]!;
  const cash = g.me.cash.amount;
  expect(g.run('SignLeaseOut', { aircraftId: 'AC1', offerId: o.id }).ok).toBe(true);
  return { ...g, o, cash, l: g.me.leasedOut![0]! };
}

describe('leasing out own aircraft', () => {
  it('finds airlines that fly the type: not Russian ones, not tiny ones, old aircraft only in poorer countries', () => {
    const { state, me, a } = game();
    expect(lessees(state, world, a).map((x) => x.airline.id).sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(lessees(state, world, { typeId: 'A320', builtYear: 2008 }).map((x) => x.airline.id).sort()).toEqual(['c', 'd']);
    expect(offerChance(state, world, me, a, 'low')).toBeGreaterThan(offerChance(state, world, me, a, 'high'));
  });

  it('asks for no more rent than an aircraft is worth, and sends freighters only to cargo fleets', () => {
    const { state } = game();
    for (const typeId of ['CRJ2', 'E145', 'B733', 'A320']) {
      const a = { typeId, builtYear: 2005 };
      expect(usualRentUsd(state, a) * 12).toBeLessThan(aircraftMarketValueUsd(a, state.time) * 0.25);
    }
    expect(lessees(state, world, { typeId: 'A320-F', builtYear: 2018 })).toEqual([]);
  });

  it('brings a small profit a year, not a fortune', () => {
    const { state } = game();
    for (const builtYear of [2024, 2018, 2012]) {
      const a = { typeId: 'A320', builtYear };
      const share = leaseYear(state, a, usualRentUsd(state, a), 5).net / aircraftMarketValueUsd(a, state.time);
      expect(share).toBeGreaterThan(-0.05);
      expect(share).toBeLessThan(0.1);
    }
  });

  it('takes the aircraft out of the fleet, pays rent after the handover and keeps it in the balance sheet', () => {
    const g = game();
    const before = balanceSheet(g.state, g.me).equity;
    const { state, me, l, o, cash } = signed();
    expect(state.aircraft.AC1).toBeUndefined();
    const usd = (state.fx[me.currency] ?? 1) / (state.fx.USD ?? 1);
    expect(me.cash.amount - cash).toBeCloseTo((o.rentUsd * o.deposit - 800_000) * usd, -5);
    // Only the handover is gone: the aircraft still counts, the deposit doesn't.
    expect(before - balanceSheet(state, me).equity).toBeLessThan(2.2e6);
    expect(leaseOutPerDay(me, state.time).rentUsd).toBe(0);
    expect(leaseOutPerDay(me, l.startAt + DAY).rentUsd).toBeGreaterThan((o.rentUsd / 31) * 0.99);
    expect(leaseOutPerDay(me, state.time).writeOff).toBeGreaterThan(0);
  });

  it('bargains up to a limit, and refuses what can’t be leased out', () => {
    const { state, me, a, run } = game();
    run('OfferLease', { aircraftId: 'AC1', rent: 'usual', years: 5 });
    days(state, 400, () => !!me.leaseAds![0]!.offers.length);
    const o = me.leaseAds![0]!.offers[0]!;
    const first = o.rentUsd;
    for (let i = 0; i < 6; i++) run('AskLessee', { aircraftId: 'AC1', offerId: o.id, what: 'rent' });
    expect(o.rentUsd).toBeLessThanOrEqual(first * 1.1);
    expect(o.answer).not.toBe('yes');
    me.loans = [{ aircraftId: 'AC1' } as never];
    expect(run('OfferLease', { aircraftId: 'AC1', rent: 'usual', years: 3 }).error).toBe('aircraftPledged');
    delete me.loans;
    a.builtYear = 2004;
    expect(run('OfferLease', { aircraftId: 'AC1', rent: 'usual', years: 3 }).error).toBe('leaseOutOld');
  });

  it('comes back when the airline fails: deposit kept, no rent, then a normal delivery', () => {
    const { state, me, l } = signed();
    days(state, 60);
    state.ai.airlines[l.lessee] = { status: 'bankrupt', health: -1 };
    days(state, 1);
    expect(l.recoverAt).toBeGreaterThan(state.time);
    expect(l.depositUsd).toBe(0);
    expect(leaseOutPerDay(me, state.time).rentUsd).toBe(0);
    days(state, 300, () => !me.leasedOut!.length);
    expect(state.aircraft.AC1!.status).toBe('delivering');
    expect(state.aircraft.AC1!.owned).toBeDefined();
    expect(state.time).toBeLessThanOrEqual(l.recoverAt! + DAY);
  });

  it('asks for less rent in court, and for more years before the end', () => {
    const { state, me, l, run } = signed();
    const rent = l.rentUsd;
    state.ai.airlines[l.lessee] = { status: 'active', health: 0, court: { since: state.time, until: state.time + 400 * DAY } };
    days(state, 1);
    expect(l.ask?.kind).toBe('cut');
    expect(run('SellLeased', { id: l.id }).error).toBe('leaseOutInvalid');
    expect(run('AnswerLessee', { id: l.id, yes: true }).ok).toBe(true);
    expect(l.rentUsd).toBeLessThan(rent * 0.9);
    delete state.ai.airlines[l.lessee]!.court;
    // Near the end it either asks for more years or gives the aircraft back.
    l.endAt = state.time + LEASE_OUT.endAskDays * DAY;
    days(state, 2);
    expect(l.endSeen).toBe(true);
    if (l.ask) {
      const end = l.endAt;
      run('AnswerLessee', { id: l.id, yes: true });
      expect(l.endAt).toBeGreaterThan(end + 1000 * DAY);
    } else {
      days(state, 300, () => !me.leasedOut!.length);
      expect(state.aircraft.AC1!.status).toBe('delivering');
    }
  });

  it('can be sold with its lease for about its market value', () => {
    const { state, me, l, run } = signed();
    const price = saleWithLeaseUsd(state, me, l);
    const value = aircraftMarketValueUsd(l.aircraft, state.time);
    expect(price / value).toBeGreaterThan(0.75);
    expect(price / value).toBeLessThan(1.4);
    expect(run('SellLeased', { id: l.id }).ok).toBe(true);
    expect(me.leasedOut).toEqual([]);
  });
});
