// Used-aircraft auctions (2026-12-30): secret bids, the room, inspections, failed airlines' aircraft, selling your own.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import type { Airport, Country } from '../data/types';
import { AUCTIONS } from '../data/auctions';
import { getAircraftType } from '../data/aircraft';
import { applyCommand, auctionHire } from './commands';
import { auctionFleet, auctionsDailyStep, conditionOf, inspectionUsd, lotMarketUsd, lotsOf, minBidUsd, stepUsd } from './auctions';
import { balanceSheet } from './debt';
import { createGame } from './game';
import { ensureMgmt } from './managers';
import type { AuctionLot, GameState } from './state';
import { MINUTES_PER_DAY, simTime } from './time';
import { buildEngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);

function found() {
  const state = createGame({ seed: 4, startYear: 2026, startTime: simTime(2027, 2, 1), timeMode: 'weekly', realism: 'realistic', scheduling: 'simple' });
  const id = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Hammer Air', iata: 'H7', icao: 'HMR', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } }) as { id: string }).id;
  ensureMgmt(state, world);
  return { state, id };
}
let base: ReturnType<typeof found> | undefined;
function setup(seed = 4) {
  base ??= found();
  const state = structuredClone(base.state);
  state.seed = seed;
  state.market.auctions = [];
  const id = base.id;
  const airline = state.airlines[id]!;
  const day = () => {
    state.time += DAY;
    auctionsDailyStep(state, world, auctionHire(state, world));
  };
  const until = (time: number) => {
    while (state.time < time) day();
  };
  return { state, id, airline, day, until, run: (type: string, payload: object) => applyCommand(state, world, { type, airlineId: id, payload } as never) };
}
/** One A320 of a closed airline (open), or the same sale as a secret-bid one. */
function lotIn(state: GameState, kind: AuctionLot['kind'], key = 'x'): AuctionLot {
  state.market.auctions = [];
  auctionFleet(state, { id: key, name: 'Gone Air' }, [['A320', 2014, 6]], 'failed');
  const lot = lotsOf(state)[0]!;
  lot.kind = kind;
  lot.floorUsd = Math.round(lot.floorUsd / lot.count);
  lot.count = 1;
  state.market.auctions = [lot];
  return lot;
}

/** What an average head of fleet would recommend without an inspection. */
const adviceFor = (state: GameState, lot: AuctionLot) => lotMarketUsd(state, lot) * (1 - AUCTIONS.repairUsual) * AUCTIONS.advise;

describe('used-aircraft auctions', () => {
  it('brings a closed airline’s aircraft to auction on a Monday, and tells the player', () => {
    const { state } = setup();
    expect(auctionFleet(state, { id: 'big', name: 'Big Gone' }, [['A320', 2012, 30], ['B738', 2009, 20]], 'failed')).toBeGreaterThan(1);
    const lots = lotsOf(state);
    expect(lots.length).toBeLessThanOrEqual(AUCTIONS.lotsPerAirline);
    for (const l of lots) {
      expect(new Date(Date.UTC(1950, 0, 1) + l.closesAt * 60_000).getUTCDay()).toBe(1);
      expect(l.floorUsd).toBeLessThan(lotMarketUsd(state, l));
      expect(l.closesAt - state.time).toBeGreaterThan(30 * DAY);
    }
    expect(state.messages.at(-1)).toMatchObject({ kind: 'auctionAnnounced', airlineId: null });
    expect(auctionFleet(state, { id: 'tiny', name: 'Tiny' }, [['A320', 2012, 2]], 'failed')).toBe(0);
  });

  it('an inspection costs money and reports before the sale; too late it is refused', () => {
    const s = setup();
    const lot = lotIn(s.state, 'open');
    const cash = s.airline.cash.amount;
    expect(s.run('InspectLot', { lotId: lot.id }).ok).toBe(true);
    expect(s.airline.cash.amount).toBeLessThan(cash - inspectionUsd(s.state, lot) * 0.7);
    expect(s.run('InspectLot', { lotId: lot.id })).toMatchObject({ ok: false, error: 'auctionInspected' });
    s.until(lot.inspectAt!);
    expect(s.state.messages.some((m) => m.kind === 'inspectionReady')).toBe(true);
    const late = lotIn(s.state, 'open', 'late');
    s.state.time = late.closesAt - 3 * DAY;
    expect(s.run('InspectLot', { lotId: late.id })).toMatchObject({ ok: false, error: 'auctionTooLate' });
  });

  it('secret bids: too low is refused, the deposit comes back when somebody else wins, a high bid wins', () => {
    const low = setup();
    let lot = lotIn(low.state, 'sealed');
    expect(low.run('BidLot', { lotId: lot.id, usd: lot.floorUsd - 1 })).toMatchObject({ ok: false, error: 'auctionBidLow' });
    const cash = low.airline.cash.amount;
    const equity = balanceSheet(low.state, low.airline).equity;
    expect(low.run('BidLot', { lotId: lot.id, usd: minBidUsd(lot) }).ok).toBe(true);
    expect(low.airline.cash.amount).toBeLessThan(cash);
    expect(Math.abs(balanceSheet(low.state, low.airline).equity - equity)).toBeLessThan(2);
    // Taken back: all of it returns.
    low.run('BidLot', { lotId: lot.id, usd: 0 });
    expect(Math.abs(low.airline.cash.amount - cash)).toBeLessThan(2);

    const high = setup();
    lot = lotIn(high.state, 'sealed');
    const usd = Math.round(lotMarketUsd(high.state, lot) * 1.4);
    const before = high.airline.cash.amount;
    high.run('BidLot', { lotId: lot.id, usd });
    high.until(lot.closesAt);
    const won = Object.values(high.state.aircraft).filter((a) => a.airlineId === high.id);
    expect(won).toHaveLength(1);
    expect(won[0]!.owned).toBeDefined();
    const cost = ((usd + conditionOf(high.state, lot).repairUsd) * high.state.fx[high.airline.currency]!) / high.state.fx.USD!;
    expect(before - high.airline.cash.amount).toBeGreaterThanOrEqual(cost - 10);
    expect(Math.abs(won[0]!.owned!.price - cost)).toBeLessThan(10);
    expect(lotsOf(high.state).some((l) => l.id === lot.id)).toBe(false);
    expect(high.state.market.auctionResults!.at(-1)).toMatchObject({ won: true, yourUsd: usd });
  });

  it('without the money on the day the deposit is lost', () => {
    const s = setup();
    const lot = lotIn(s.state, 'sealed');
    s.run('BidLot', { lotId: lot.id, usd: Math.round(lotMarketUsd(s.state, lot) * 1.4) });
    s.airline.cash.amount = 1000;
    s.until(lot.closesAt);
    expect(s.state.messages.at(-1)!.kind).toBe('auctionDefault');
    expect(s.airline.cash.amount).toBe(1000);
    expect(Object.values(s.state.aircraft)).toHaveLength(0);
  });

  it('the room: raises are answered until nobody goes higher; time closes it', () => {
    const s = setup();
    const lot = lotIn(s.state, 'open');
    s.run('WatchLot', { lotId: lot.id, on: true });
    expect(s.run('RoomTurn', { lotId: lot.id, action: 'bid' })).toMatchObject({ ok: false, error: 'auctionNotOpen' });
    s.until(lot.closesAt);
    expect(s.state.messages.at(-1)!.kind).toBe('auctionToday');
    let price = lot.room!.priceUsd;
    expect(price).toBe(lot.floorUsd);
    let turns = 0;
    while (lotsOf(s.state).includes(lot) && turns++ < 60) {
      expect(s.run('RoomTurn', { lotId: lot.id, action: turns % 3 ? 'bid' : 'jump' }).ok).toBe(true);
      expect(lot.room!.priceUsd).toBeGreaterThanOrEqual(price + stepUsd(lot));
      price = lot.room!.priceUsd;
    }
    expect(Object.values(s.state.aircraft)).toHaveLength(1);
    expect(s.state.market.auctionResults!.at(-1)).toMatchObject({ won: true, usd: price });

    const idle = setup();
    const other = lotIn(idle.state, 'open');
    idle.run('WatchLot', { lotId: other.id, on: true });
    idle.until(other.closesAt + 4 * DAY);
    expect(lotsOf(idle.state).some((l) => l.id === other.id)).toBe(false);
    expect(Object.values(idle.state.aircraft)).toHaveLength(0);
  });

  it('a limit is bid for you and never exceeded', () => {
    for (const share of [0.75, 1.3]) {
      const s = setup();
      const lot = lotIn(s.state, 'open');
      const usd = Math.max(minBidUsd(lot), Math.round(lotMarketUsd(s.state, lot) * share));
      expect(s.run('BidLot', { lotId: lot.id, usd }).ok).toBe(true);
      s.until(lot.closesAt);
      const r = s.state.market.auctionResults!.at(-1)!;
      if (r.won) expect(r.usd).toBeLessThanOrEqual(usd);
      else expect(r.usd + stepUsd(lot)).toBeGreaterThan(usd);
      if (share > 1) expect(r.won).toBe(true);
    }
  });

  it('sells your own aircraft to the highest bidder, or to nobody below your minimum', () => {
    const results = { sold: 0, unsold: 0 };
    let shares = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s = setup(seed);
      const offer = s.state.market.sales.find((o) => getAircraftType(o.typeId).category === 'narrowbody' && o.priceUsd < 60e6)!;
      const id = (s.run('BuyAircraft', { offerId: offer.id }) as { id: string }).id;
      const a = s.state.aircraft[id]!;
      a.status = 'active';
      expect(s.run('SellAtAuction', { aircraftId: id, reserveUsd: offer.priceUsd })).toMatchObject({ ok: false, error: 'auctionTooSoon' });
      a.owned!.boughtAt -= 400 * DAY;
      const value = lotMarketUsd(s.state, { typeId: a.typeId, builtYear: a.builtYear, count: 1 });
      expect(s.run('SellAtAuction', { aircraftId: id, reserveUsd: Math.round(value * 0.9) }).ok).toBe(true);
      s.until(lotsOf(s.state).find((l) => l.own)!.closesAt);
      const r = s.state.market.auctionResults!.at(-1)!;
      if (r.winner) {
        results.sold++;
        shares += r.usd / value;
        expect(s.state.aircraft[id]).toBeUndefined();
      } else {
        results.unsold++;
        expect(s.state.aircraft[id]).toBeDefined();
      }
    }
    expect(results.sold).toBeGreaterThan(5);
    expect(results.unsold).toBeGreaterThan(5);
    expect(shares / results.sold).toBeLessThan(1.1);
  });

  it('prices: aircraft sell below the market on average, bargains and bad buys both happen', () => {
    // What it takes to win every sale: the price plus repairs, against the normal market price of a sound aircraft.
    const cost: number[] = [];
    const advised: number[] = [];
    let beaten = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const s = setup(seed);
      const lot = lotIn(s.state, 'open', `p${seed}`);
      const market = lotMarketUsd(s.state, lot);
      s.airline.cash.amount = 1e9;
      const advice = adviceFor(s.state, lot);
      s.run('BidLot', { lotId: lot.id, usd: Math.round(market * 2) });
      s.state.time = lot.closesAt - DAY;
      s.day();
      const r = s.state.market.auctionResults!.at(-1)!;
      expect(r.won).toBe(true);
      cost.push((r.usd + conditionOf(s.state, lot).repairUsd) / market);
      if (r.usd > lot.floorUsd + stepUsd(lot)) beaten++;
      if (r.usd <= advice) advised.push((r.usd + conditionOf(s.state, lot).repairUsd) / market);
    }
    cost.sort((a, b) => a - b);
    const mean = cost.reduce((n, x) => n + x, 0) / cost.length;
    expect(mean).toBeGreaterThan(0.85);
    expect(mean).toBeLessThan(1);
    expect(cost[30]!).toBeLessThan(0.92);
    expect(cost[285]!).toBeGreaterThan(1);
    expect(beaten).toBeGreaterThan(150);
  });
});
