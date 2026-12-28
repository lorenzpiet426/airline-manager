// Talks with airports (2026-12-27): growth deals (offer, rounds, signing, yearly rebate) and better route offers.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import type { Airport, Country } from '../data/types';
import { DEAL, TALKS } from '../data/incentives';
import { addTraffic, airportTalksDailyStep, alternativeTo, earnedShare, growthDeals, targetPax, yearAt, type Wish } from './airportTalks';
import { applyCommand } from './commands';
import { createGame } from './game';
import { dealFor } from './incentives';
import { ensureMgmt } from './managers';
import { emptyPnl } from './state';
import { MINUTES_PER_DAY, simTime } from './time';
import { buildEngineWorld } from './world';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);
const DAY = MINUTES_PER_DAY;

const bases = new Map<string, ReturnType<typeof found>>();
function found(hubId: string, year: number) {
  const state = createGame({ seed: 4, startYear: 2026, startTime: simTime(year, 6, 1), timeMode: 'weekly', realism: 'realistic', scheduling: 'simple' });
  const id = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Talk Air', iata: 'T7', icao: 'TLK', primary: '#c8102e', secondary: '#ffffff', hubId, capitalEur: 200_000_000, controller: 'human' } }) as { id: string }).id;
  ensureMgmt(state, world);
  return { state, id };
}
/** An airline with a year of accounts on six routes from its hub (`pax` a week and route, both ways). */
function setup(o: { seed?: number; hub?: string; year?: number; pax?: number } = {}) {
  const { seed = 4, hub = 'LOWW', year = 2028, pax = 2000 } = o;
  const key = `${hub}|${year}`;
  if (!bases.has(key)) bases.set(key, found(hub, year));
  const state = structuredClone(bases.get(key)!.state);
  const id = bases.get(key)!.id;
  state.seed = seed;
  const airline = state.airlines[id]!;
  const to = ['EGLL', 'LFPG', 'LEMD', 'EHAM', 'EKCH', 'LEBL'];
  to.forEach((d, i) => (state.routes[`R${i}`] = { id: `R${i}`, airlineId: id, originId: hub, destinationId: d, openedAt: state.time - 400 * DAY, frequency: 14, fareFactor: 1, distanceKm: 1000, aircraftId: '' } as never));
  state.finance[id]!.history = Array.from({ length: 52 }, (_, w) => ({ start: state.time - (52 - w) * 7 * DAY, lines: emptyPnl(), routes: Object.fromEntries(to.map((_, i) => [`R${i}`, { flights: 28, seats: 4000, pax, revenue: 1, directCosts: 1 }])) })) as never;
  const days = (n: number) => {
    for (let i = 0; i < n; i++) {
      state.time += DAY;
      airportTalksDailyStep(state, world);
    }
  };
  const ask = (growth = 0.08, years = 3, airportId = hub) => applyCommand(state, world, { type: 'AskGrowth', airlineId: id, payload: { airportId, growth, years } });
  const talk = (w: Wish) => {
    const d = growthDeals(airline).at(-1)!;
    const r = applyCommand(state, world, { type: 'TalkToAirport', airlineId: id, payload: { id: d.id, ...w } });
    if (r.ok) days(TALKS.answerDays);
    return r;
  };
  return { state, id, airline, days, ask, talk, deal: () => growthDeals(airline).at(-1)! };
}

describe('growth deals', () => {
  it('counts today’s network over a full year', () => {
    const s = setup();
    const y = yearAt(s.state, world, s.airline, 'LOWW');
    expect(y.pax).toBe(6 * 2000 * 52);
    expect(y.usd / y.pax).toBeGreaterThan(5);
    expect(y.usd / y.pax).toBeLessThan(25);
    // A route flown for half a year counts as a whole one, whichever half (summer twice as busy).
    for (const [i, w] of s.state.finance[s.id]!.history.entries()) if (i >= 26) for (const r of Object.values(w.routes)) r.pax *= 2;
    for (const w of s.state.finance[s.id]!.history.slice(0, 26)) delete w.routes.R0;
    expect(yearAt(s.state, world, s.airline, 'LOWW').pax).toBe(6 * 2000 * 78);
    // Less than a year of traffic: no deal yet.
    s.state.finance[s.id]!.history = s.state.finance[s.id]!.history.slice(-30);
    expect(s.ask()).toMatchObject({ ok: false, error: 'talkYear' });
  });

  it('refuses small customers, full airports and wrong pledges', () => {
    const s = setup({ pax: 100 });
    expect(s.ask()).toMatchObject({ ok: false, error: 'talkSmall' });
    const big = setup();
    expect(big.ask(0.5)).toMatchObject({ ok: false, error: 'talkPledge' });
    expect(big.ask(0.08, 3, 'EGLL').ok).toBe(true);
    big.days(TALKS.answerDays);
    expect(big.deal()).toMatchObject({ status: 'refused', why: 'full' });
    expect(big.ask(0.08, 3, 'EGLL')).toMatchObject({ ok: false, error: 'talkTooSoon' });
  });

  it('promising more brings more; three rounds raise the rebate to a believable level', () => {
    const run = (growth: number, years: number) => {
      const s = setup();
      s.ask(growth, years);
      s.days(TALKS.answerDays);
      const first = s.deal().off;
      s.talk({ ask: 'off', press: true });
      s.talk({ ask: 'off' });
      s.talk({ ask: 'off' });
      expect(s.deal().off).toBeGreaterThan(first);
      expect(s.talk({ ask: 'off' })).toMatchObject({ ok: false, error: 'talkOver' });
      return s.deal().off;
    };
    const little = run(0.03, 2);
    const much = run(0.15, 5);
    expect(much).toBeGreaterThan(little + 0.02);
    expect(little).toBeGreaterThan(0.01);
    expect(much).toBeLessThan(0.18);
  });

  it('a longer promise opens room, a lower target costs it', () => {
    const a = setup();
    a.ask(0.15, 2);
    a.days(TALKS.answerDays);
    a.talk({ ask: 'off', more: true });
    expect(a.deal().years).toBe(3);
    const b = setup();
    b.ask(0.15, 3);
    b.days(TALKS.answerDays);
    const off = b.deal().off;
    b.talk({ ask: 'easier', press: true });
    b.talk({ ask: 'easier' });
    b.talk({ ask: 'easier' });
    expect(b.deal().growth).toBeLessThan(0.15);
    expect(b.deal().off).toBe(off);
  });

  it('a nearby airport is a real argument, a bluff is often noticed', () => {
    expect(alternativeTo(world, 'LOWW')?.id).toBe('LZIB');
    expect(alternativeTo(world, 'BIKF')).toBeNull();
    let seen = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s = setup({ seed, hub: 'BIKF' });
      s.ask();
      s.days(TALKS.answerDays);
      const off = s.deal().off;
      s.talk({ ask: 'off', press: true });
      if (s.deal().talk!.log[0]!.reply === 'bluff') {
        seen++;
        expect(s.deal().off).toBe(off);
      }
    }
    expect(seen).toBeGreaterThan(6);
    expect(seen).toBeLessThan(18);
  });

  it('pays the rebate for the growth that came, and ends when traffic falls', () => {
    const s = setup();
    s.ask(0.08, 3);
    s.days(TALKS.answerDays);
    expect(applyCommand(s.state, world, { type: 'SignGrowth', airlineId: s.id, payload: { id: s.deal().id } }).ok).toBe(true);
    const d = s.deal();
    expect(targetPax(d)).toBe(Math.round(d.basePax * 1.08));
    expect(earnedShare(d, d.basePax * 1.04)).toBeCloseTo(0.5, 2);
    const route = { originId: 'LOWW', destinationId: 'EGLL' };
    const cash = s.airline.cash.amount;
    addTraffic(s.airline, route, d.basePax * 1.04, { LOWW: 5_000_000, EGLL: 1 });
    addTraffic(s.airline, { originId: 'EGLL', destinationId: 'EDDF' }, 9e9, { EGLL: 9e9 });
    s.days(365);
    expect(d.settled[0]!.share).toBeCloseTo(0.5, 2);
    expect(d.settled[0]!.usd).toBeCloseTo(5_000_000 * d.off * d.settled[0]!.share, -1);
    expect(s.airline.cash.amount).toBeGreaterThan(cash);
    expect(s.state.finance[s.id]!.week.lines.airport).toBeLessThan(0);
    // The second year collapses: no rebate, the airport ends it.
    addTraffic(s.airline, route, d.basePax * 0.5, { LOWW: 1_000_000 });
    s.days(365);
    expect(d.status).toBe('dropped');
    expect(s.state.messages.some((m) => m.kind === 'growthDropped')).toBe(true);
  });

  it('offers run out', () => {
    const s = setup();
    s.ask();
    s.days(TALKS.answerDays + TALKS.validDays);
    expect(s.deal().status).toBe('declined');
    expect(s.state.messages.some((m) => m.kind === 'growthExpired')).toBe(true);
  });

  it('the head of network leads the talks', () => {
    const s = setup();
    s.airline.mgmt!.heads.network = { id: 'H1', name: 'A. Head', dept: 'network', skill: 4, experience: 10, specialty: 'hub', salaryUsd: 1, since: s.state.time } as never;
    applyCommand(s.state, world, { type: 'AskGrowth', airlineId: s.id, payload: { airportId: 'LOWW', growth: 0.08, years: 3, byHead: true } });
    s.days(TALKS.answerDays * 4 + 1);
    expect(s.deal().talk!.mood).toBe('final');
    expect(s.state.messages.filter((m) => m.kind.startsWith('growth')).map((m) => m.kind)).toEqual(['growthFinal']);
  });
});

describe('better terms for a new route', () => {
  function offer(airportId: string, year = 2028) {
    const s = setup({ year });
    const t = dealFor(world, s.state, world.airportById.get(airportId)!, world.airportById.get('LOWW')!);
    if ('refused' in t) throw new Error(t.refused);
    s.airline.incentives = { offers: [{ ...t, id: 'O1', askedAt: s.state.time, answerAt: s.state.time, status: 'offered', validUntil: s.state.time + DEAL.validDays * DAY }], contracts: [] };
    const o = s.airline.incentives.offers[0]!;
    const talk = (w: Wish) => {
      const r = applyCommand(s.state, world, { type: 'TalkToAirport', airlineId: s.id, payload: { id: 'O1', ...w } });
      if (r.ok) s.days(TALKS.answerDays);
      return r;
    };
    return { ...s, o, talk };
  }

  it('EU rules cap the rebate, marketing money still moves', () => {
    const s = offer('EDJA');
    expect(s.o.off[0]).toBe(DEAL.euCap);
    const money = s.o.marketingUsd[0]!;
    s.talk({ ask: 'off' });
    expect(s.o.talk!.log[0]!.reply).toBe('legal');
    s.talk({ ask: 'marketing' });
    expect(s.o.marketingUsd[0]).toBeGreaterThan(money);
    expect(s.o.marketingUsd[0]).toBeLessThanOrEqual(money * 1.41);
    expect(s.talk({ ask: 'marketing' })).toMatchObject({ ok: false, error: 'talkOver' });
  });

  it('promising more flights raises the minimum', () => {
    const s = offer('EDJA');
    const min = s.o.minWeekly;
    s.talk({ ask: 'marketing', more: true });
    expect(s.o.minWeekly).toBe(min + TALKS.moreFlights);
  });
});
