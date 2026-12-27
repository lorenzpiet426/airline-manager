// Aircraft makers competing for an order (2026-12-27): offers, rounds, bluffs, signing on the agreed terms.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import type { Airport, Country } from '../data/types';
import { DEALS } from '../data/deals';
import { newPriceUsd } from '../data/factory';
import { getAircraftType } from '../data/aircraft';
import { applyCommand } from './commands';
import { dealsDailyStep, offerCost, requestFromProposal, rivalAhead, rivalTypes, roomGuess, termsOf } from './deals';
import { deliverySlots } from './fleet';
import { goodwill } from './goodwill';
import { createGame } from './game';
import { ensureMgmt } from './managers';
import { MINUTES_PER_DAY, simTime } from './time';
import { buildEngineWorld } from './world';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);

const bases = new Map<number, ReturnType<typeof found>>();
/** Founding takes half a second: once per start year, then copies (the seed decides the makers' luck). */
function setup(seed = 4, startYear = 2026) {
  if (!bases.has(startYear)) bases.set(startYear, found(startYear));
  const base = bases.get(startYear)!;
  const state = structuredClone(base.state);
  state.seed = seed;
  return tools(state, base.id);
}
function found(startYear: number) {
  const state = createGame({ seed: 4, startYear, startTime: simTime(startYear, 6, 1), timeMode: 'weekly', realism: 'realistic', scheduling: 'simple' });
  const id = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Deal Air', iata: 'D7', icao: 'DLA', primary: '#c8102e', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200_000_000, controller: 'human' } }) as { id: string }).id;
  ensureMgmt(state, world);
  return { state, id };
}
function tools(state: ReturnType<typeof found>['state'], id: string) {
  const airline = state.airlines[id]!;
  const start = (types: string[], firm = 10, options = 5) => applyCommand(state, world, { type: 'StartCampaign', airlineId: id, payload: { items: types.map((typeId) => ({ typeId, cabin: 'single' as const })), firm, options } });
  const days = (n: number) => {
    for (let i = 0; i < n; i++) {
      state.time += MINUTES_PER_DAY;
      dealsDailyStep(state);
    }
  };
  const ask = (asks: Record<string, { ask: 'price' | 'earlier' | 'payments' | 'support'; press?: boolean }>) => {
    const r = applyCommand(state, world, { type: 'Negotiate', airlineId: id, payload: { asks } });
    if (r.ok) days(DEALS.answerDays);
    return r;
  };
  return { state, id, airline, start, days, ask, offer: (m: string) => airline.campaign!.offers.find((o) => o.maker === m)! };
}

describe('aircraft deals', () => {
  it('finds comparable types of other makers', () => {
    const { state } = setup();
    expect(rivalTypes(state, 'A20N')[0]!.manufacturer).toBe('Boeing');
    expect(rivalTypes(state, 'A20N').some((t) => t.category === 'widebody' || t.manufacturer === 'Airbus')).toBe(false);
  });

  it('checks the request', () => {
    const s = setup();
    expect(s.start(['A20N'], 1, 0)).toMatchObject({ ok: false, error: 'dealTooSmall' });
    expect(s.start(['A20N', 'A21N'])).toMatchObject({ ok: false, error: 'dealTypes' });
    expect(s.start(['A20N', 'B789'])).toMatchObject({ ok: false, error: 'dealTypes' });
    expect(s.start(['A20N', 'B38M']).ok).toBe(true);
    expect(s.start(['A20N', 'B38M'])).toMatchObject({ ok: false, error: 'dealRunning' });
    expect(applyCommand(s.state, world, { type: 'SignOffer', airlineId: s.id, payload: { maker: 'Airbus' } })).toMatchObject({ ok: false, error: 'dealNotNow' });
  });

  it('a rival at the table and a bigger order bring better offers', () => {
    const total = (types: string[], firm: number) => {
      const s = setup();
      s.start(types, firm, 3);
      s.days(DEALS.firstDays);
      const o = s.offer('Airbus');
      return o.off + o.room;
    };
    expect(total(['A20N', 'B38M'], 10)).toBeGreaterThan(total(['A20N'], 10) + 0.02);
    expect(total(['A20N', 'B38M'], 20)).toBeGreaterThan(total(['A20N', 'B38M'], 3));
  });

  it('negotiates three rounds, then the offers are final; the price stays believable', () => {
    const s = setup();
    s.start(['A20N', 'B38M'], 20, 10);
    s.days(DEALS.firstDays);
    const first = termsOf(s.offer('Airbus')).priceUsd;
    expect(s.ask({ Airbus: { ask: 'price' }, Boeing: { ask: 'price' } }).ok).toBe(true);
    const second = termsOf(s.offer('Airbus')).priceUsd;
    expect(second).toBeLessThan(first);
    s.ask({ Airbus: { ask: 'earlier' } });
    expect(s.offer('Airbus').earlier).toBeGreaterThan(0);
    s.ask({ Airbus: { ask: 'price' } });
    expect(s.airline.campaign!.offers.every((o) => o.mood === 'final')).toBe(true);
    expect(s.ask({ Airbus: { ask: 'price' } })).toMatchObject({ ok: false, error: 'dealRounds' });
    const share = termsOf(s.offer('Airbus')).priceUsd / (getAircraftType('A20N').listPriceUsdM * 1e6);
    expect(share).toBeGreaterThan(0.36);
    expect(share).toBeLessThan(0.5);
  });

  it('a claimed rival offer helps when it is true and usually backfires when it is not', () => {
    let seen = 0;
    let bluffs = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const s = setup(seed);
      s.start(['A20N', 'B38M']);
      s.days(DEALS.firstDays);
      const c = s.airline.campaign!;
      const best = c.offers.find((o) => !rivalAhead(s.state, s.airline, c, o))!;
      const other = c.offers.find((o) => o !== best)!;
      expect(offerCost(s.state, s.airline, c, best).perSeatUsd).toBeLessThanOrEqual(offerCost(s.state, s.airline, c, other).perSeatUsd * 1.01);
      const truly = rivalAhead(s.state, s.airline, c, other);
      s.ask({ [best.maker]: { ask: 'price', press: true }, [other.maker]: { ask: 'price', press: true } });
      bluffs++;
      if (best.log[0]!.reply === 'bluff') {
        seen++;
        expect(best.log[0]!.off).toBe(0);
      }
      if (truly) expect(other.log[0]!.off).toBeGreaterThan(0);
    }
    expect(seen / bluffs).toBeGreaterThan(0.35);
    expect(seen / bluffs).toBeLessThan(0.85);
  });

  it('signs on the agreed terms: price, earlier delivery, smaller payments', () => {
    const s = setup();
    s.start(['AT76'], 3, 2);
    s.days(DEALS.firstDays);
    const usual = deliverySlots(s.state, s.id, 'AT76', 1)[0]!;
    s.ask({ ATR: { ask: 'payments' } });
    s.ask({ ATR: { ask: 'support' } });
    const t = termsOf(s.offer('ATR'));
    expect(applyCommand(s.state, world, { type: 'SignOffer', airlineId: s.id, payload: { maker: 'ATR' } }).ok).toBe(true);
    const got = Object.values(s.state.aircraft).filter((a) => a.airlineId === s.id);
    expect(got).toHaveLength(3);
    const o = got[0]!.order!;
    expect(o.priceUsd).toBe(t.priceUsd);
    expect(t.priceUsd).toBeLessThan(newPriceUsd(getAircraftType('AT76'), 5));
    expect(o.payments.reduce((n, p) => n + p.usd, 0) / t.priceUsd).toBeCloseTo(1, 3);
    expect(o.payments.filter((p) => p.kind === 'predelivery').reduce((n, p) => n + p.usd, 0) / t.priceUsd).toBeCloseTo(t.pdp, 2);
    expect(o.creditUsd ?? 0).toBe(t.creditUsd);
    expect(got[0]!.deliveryAt).toBeLessThanOrEqual(usual + 40 * MINUTES_PER_DAY);
    expect(s.airline.purchaseOptions).toHaveLength(2);
    expect(s.airline.campaign).toBeUndefined();
    expect(goodwill(s.airline, 'ATR', s.state.time)).toBeCloseTo(DEALS.signed);
  });

  it('makers remember offers that ran out, and it heals', () => {
    const s = setup();
    s.start(['A20N', 'B38M']);
    s.days(DEALS.firstDays + DEALS.validDays);
    expect(s.airline.campaign).toBeUndefined();
    expect(s.state.messages.some((m) => m.kind === 'dealExpired')).toBe(true);
    expect(goodwill(s.airline, 'Airbus', s.state.time)).toBeCloseTo(DEALS.walked);
    expect(goodwill(s.airline, 'Airbus', s.state.time + 800 * MINUTES_PER_DAY)).toBeCloseTo(0);
    expect(s.start(['A20N', 'B38M'])).toMatchObject({ ok: false, error: 'dealTooSoon' });
  });

  it('the head of fleet guesses the room and can lead the talks', () => {
    const s = setup();
    const mg = s.airline.mgmt!;
    mg.heads.fleet = { id: 'H1', name: 'A. Head', dept: 'fleet', skill: 5, experience: 10, specialty: 'narrowbody', salaryUsd: 1, since: s.state.time } as never;
    applyCommand(s.state, world, { type: 'StartCampaign', airlineId: s.id, payload: { items: [{ typeId: 'A20N', cabin: 'single' }, { typeId: 'B38M', cabin: 'single' }], firm: 8, options: 4, byHead: true } });
    s.days(DEALS.firstDays);
    const c = s.airline.campaign!;
    const g = roomGuess(s.state, s.airline, c, c.offers[0]!)!;
    expect(g.low).toBeLessThan(c.offers[0]!.room * 1.15);
    expect(g.high).toBeGreaterThan(c.offers[0]!.room * 0.85);
    s.days(DEALS.answerDays * DEALS.rounds + 1);
    expect(c.offers.every((o) => o.mood === 'final' && o.log.length >= 2)).toBe(true);
    expect(s.state.messages.filter((m) => m.kind.startsWith('deal')).map((m) => m.kind)).toEqual(['dealFinal']);
  });

  it('turns the head of fleet’s order proposal into a campaign with another maker', () => {
    const s = setup();
    const p = { id: 'P1', kind: 'fleetOrder', options: [{ command: { type: 'OrderFleet', airlineId: s.id, payload: { typeId: 'A20N', cabin: 'single', firm: 4, options: 2, plans: [{ reason: 'growth' }] } } }] } as never;
    s.airline.mgmt!.proposals.push(p);
    const r = requestFromProposal(s.state, p)!;
    expect(r.items.map((i) => getAircraftType(i.typeId).manufacturer).slice(0, 2)).toContain('Airbus');
    expect(r.items.length).toBeGreaterThan(1);
    expect(applyCommand(s.state, world, { type: 'StartCampaign', airlineId: s.id, payload: r }).ok).toBe(true);
    expect(s.airline.mgmt!.proposals).toHaveLength(0);
    s.days(DEALS.firstDays);
    expect(applyCommand(s.state, world, { type: 'SignOffer', airlineId: s.id, payload: { maker: 'Airbus' } }).ok).toBe(true);
    expect(Object.values(s.state.aircraft).filter((a) => a.plan?.reason === 'growth')).toHaveLength(1);
  });

  it('works in past years', () => {
    const s = setup(4, 1990);
    s.start(['A320', 'B734'], 6, 2);
    s.days(DEALS.firstDays);
    expect(s.airline.campaign?.offers.length).toBe(2);
  });
});
