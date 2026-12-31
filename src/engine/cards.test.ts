// The credit card with the airline's name (2026-12-31).
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import { CARDS, cardMarket } from '../data/cards';
import type { Airport, Country } from '../data/types';
import { advanceMax, askBanks, cardForecast, cardsDailyStep, cardsWeeklyStep, owedToBank, tenderProblem } from './cards';
import { applyCommand } from './commands';
import { createGame } from './game';
import { loyaltyPull } from './loyalty';
import type { GameState } from './state';
import { MINUTES_PER_DAY } from './time';
import { buildEngineWorld } from './world';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);
const DAY = MINUTES_PER_DAY;

function game(hubId: string, members = 300_000, startYear = 2026) {
  const state = createGame({ seed: 5, startYear, timeMode: 'turns', realism: 'realistic' } as never, world);
  const id = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Test', iata: 'TT', icao: 'TTT', primary: '#cc0000', secondary: '#ffffff', hubId, capitalEur: 200e6, controller: 'human', model: 'network' } } as never) as { id: string }).id;
  const airline = state.airlines[id]!;
  expect(tenderProblem(state, world, airline)).toBe('cardNoProgramme');
  applyCommand(state, world, { type: 'StartLoyalty', airlineId: id, payload: { name: 'Miles' } });
  if (members) airline.loyalty!.weeks = Array.from({ length: 26 }, () => ({ start: 0, members, memberShare: 0.4, tiers: { silver: 0, gold: 0, platinum: 0 }, earned: 0, redeemed: 0, expired: 0, awards: 0, costEur: 0 }));
  airline.loyalty!.memberShare = 0.4;
  return { state, id, airline, run: (type: string, payload: object = {}) => applyCommand(state, world, { type, airlineId: id, payload } as never) };
}
const weeks = (state: GameState, n: number) => {
  for (let i = 0; i < n * 7; i++) {
    state.time += DAY;
    cardsDailyStep(state, world);
    if (i % 7 === 6) cardsWeeklyStep(state, world);
  }
};

describe('credit card with the airline’s name', () => {
  it('brings much in the USA, little under the EU cap, and needs members and the right year', () => {
    const value = (hub: string) => {
      const { state, airline } = game(hub);
      return cardForecast(state, world, airline, { bank: 'x', style: 'price', cents: cardMarket(world.airportById.get(hub)!.country, 2026).cents, signingUsd: 0, guaranteeUsd: 0, push: 1, years: 5 }).payments[2]!;
    };
    expect(value('KBOS')).toBeGreaterThan(value('LOWW') * 15);
    const small = game('KBOS', 500);
    expect(tenderProblem(small.state, world, small.airline)).toBe('cardSmall');
    const early = game('KBOS', 300_000, 1984);
    expect(tenderProblem(early.state, world, early.airline)).toBe('cardEarly');
  });

  it('banks answer after four weeks, give way while they have room, and never show how much', () => {
    const { state, airline, run } = game('KBOS');
    expect(run('AskBanks').ok).toBe(true);
    expect(run('AskBanks')).toMatchObject({ ok: false, error: 'cardAsked' });
    weeks(state, 5);
    const offers = airline.loyalty!.card!.tender!.offers!;
    expect(offers).toHaveLength(3);
    expect(new Set(offers.map((o) => o.style)).size).toBe(3);
    const o = offers[0]!;
    o.room = CARDS.ask.cents * 1.5;
    const before = o.cents;
    run('AskMore', { offerId: o.id, what: 'cents' });
    expect(o.answer).toBe('yes');
    expect(o.cents).toBeGreaterThan(before);
    for (let i = 0; i < 40; i++) run('AskMore', { offerId: o.id, what: 'signing' });
    expect(o.answer).toBe('gone');
    expect(run('SignCard', { offerId: o.id })).toMatchObject({ ok: false, error: 'cardGone' });
  });

  it('pays every week and at least the guarantee, also when members stay away; points become a debt', () => {
    const { state, id, airline, run } = game('KBOS');
    run('AskBanks');
    weeks(state, 5);
    const o = airline.loyalty!.card!.tender!.offers![1]!;
    const pull = loyaltyPull(state, airline)!.business;
    const cash = airline.cash.amount;
    expect(run('SignCard', { offerId: o.id }).ok).toBe(true);
    expect(airline.cash.amount - cash).toBeCloseTo(o.signingUsd, -3);
    const lines = state.finance[id]!.month.lines;
    const from = lines.cards ?? 0;
    const points = airline.loyalty!.points;
    weeks(state, 54);
    const card = airline.loyalty!.card!;
    expect(card.holders).toBeGreaterThan(5_000);
    expect(airline.loyalty!.points).toBeGreaterThan(points);
    expect(loyaltyPull(state, airline)!.business).toBeGreaterThan(pull);
    const earned = lines.cards! - from;
    expect(earned).toBeGreaterThan(o.guaranteeUsd);
    expect(lines.revenue).toBeGreaterThanOrEqual(lines.cards!);
    // Nobody flies any more: holders and payments go down slowly.
    const at = card.weeks.at(-1)!;
    for (const w of airline.loyalty!.weeks) w.members = 60_000;
    weeks(state, 20);
    expect(card.weeks.at(-1)!.usd).toBeGreaterThan(at.usd * 0.85);
    // Points sold ahead: cash now, nothing until they are delivered.
    const max = advanceMax(state, airline);
    expect(max).toBeGreaterThan(1e6);
    const now = airline.cash.amount;
    expect(run('SellPointsAhead', { usd: max }).ok).toBe(true);
    expect(airline.cash.amount - now).toBeCloseTo(max, -1);
    expect(owedToBank(card, state.time)).toBeGreaterThan(max);
    weeks(state, 4);
    expect(airline.cash.amount).toBeLessThanOrEqual(now + max);
    expect(run('LeaveLoyalty')).toMatchObject({ ok: false, error: 'cardFirst' });
  });

  it('talks about the next contract open in the last year; it starts when the old one ends', () => {
    const { state, airline, run } = game('KBOS');
    run('AskBanks');
    weeks(state, 5);
    run('SignCard', { offerId: airline.loyalty!.card!.tender!.offers![0]!.id });
    const card = airline.loyalty!.card!;
    expect(askBanks(state, world, airline.id)).toBe('cardRunning');
    card.deal!.until = state.time + 100 * DAY;
    expect(askBanks(state, world, airline.id)).toBeNull();
    weeks(state, 5);
    run('SignCard', { offerId: card.tender!.offers![0]!.id });
    const next = card.next!;
    expect(next.startAt).toBe(card.deal!.until);
    weeks(state, 12);
    expect(card.deal).toEqual(next);
    expect(card.next).toBeUndefined();
  });
});
