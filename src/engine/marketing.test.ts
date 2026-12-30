// Marketing campaigns (2026-12-30).
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import airlinesJson from '../data/generated/airlines.json';
import networksJson from '../data/generated/networks.json';
import detailsJson from '../data/generated/airline-details.json';
import registersJson from '../data/generated/registers.json';
import type { CampaignSpec } from '../data/marketing';
import type { Airport, Country } from '../data/types';
import { routeForecast } from './bookings';
import { applyCommand } from './commands';
import { createGame } from './game';
import { campaignCost, campaignEffect, campaignQuote, earliestStart, marketingDailyStep } from './marketing';
import { answering, drawAnswers, likelyAnswers, seenAnswers } from './rivalAnswers';
import { buildRealAirlines } from './realAirlines';
import type { GameState } from './state';
import { MINUTES_PER_DAY, weekdayOf } from './time';
import { buildEngineWorld } from './world';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);

function game(startYear = 2026) {
  const state = createGame({ seed: 5, startYear, timeMode: 'turns', realism: 'realistic' } as never, world);
  const id = (applyCommand(state, world, { type: 'FoundAirline', payload: { name: 'Test', iata: 'TT', icao: 'TTT', primary: '#cc0000', secondary: '#ffffff', hubId: 'LOWW', capitalEur: 200e6, controller: 'human', model: 'network' } } as never) as { id: string }).id;
  state.aircraft.A1 = { id: 'A1', airlineId: id, status: 'active', builtYear: startYear - 2, typeId: startYear > 2000 ? 'A320' : 'B732', registration: 'A1', cabin: [{ cls: 'Y', product: 'economy', pitch: 30, seats: startYear > 2000 ? 180 : 120 }], seats: startYear > 2000 ? 180 : 120 } as never;
  const route = (rid: string, to: string, km: number, dep: number) => {
    state.routes[rid] = { id: rid, airlineId: id, originId: 'LOWW', destinationId: to, distanceKm: km, fareFactor: 1, openedAt: state.time, status: 'open' } as never;
    state.flights[`P${rid}`] = { id: `P${rid}`, airlineId: id, routeId: rid, aircraftId: 'A1', days: 127, dep, groundMin: 60 } as never;
  };
  route('R1', 'EGLL', 1270, 420);
  route('R2', 'LEPA', 1360, 900);
  const spec = (s: Partial<CampaignSpec>): CampaignSpec => ({ kind: 'launch', size: 'normal', audience: 'all', stationId: 'LOWW', routeIds: ['R1'], weeks: 4, startAt: earliestStart(state.time), ...s });
  const book = (s: CampaignSpec) => applyCommand(state, world, { type: 'BookCampaign', airlineId: id, payload: s });
  return { state, id, airline: state.airlines[id]!, spec, book };
}
const days = (state: GameState, n: number) => {
  for (let i = 0; i < n; i++) {
    state.time += MINUTES_PER_DAY;
    marketingDailyStep(state, world);
  }
};
const travellers = (state: GameState, rid: string) => {
  let n = 0;
  for (const f of routeForecast(state, world, state.routes[rid]!).values()) for (const c of Object.values(f.classes)) n += c!.leisure + c!.business;
  return n;
};

describe('marketing campaigns', () => {
  it('start on a Monday two weeks ahead, move a few percent of the travellers, are paid day by day and are forgotten again', () => {
    const { state, airline, spec, book } = game();
    expect(book(spec({ startAt: state.time }))).toMatchObject({ ok: false, error: 'campaignStart' });
    const s = spec({});
    expect(weekdayOf(s.startAt)).toBe(0);
    expect(book(s).ok).toBe(true);
    const c = airline.adverts![0]!;
    const cash = airline.cash.amount;
    days(state, Math.round((c.startAt - state.time) / MINUTES_PER_DAY) - 1);
    expect(airline.cash.amount).toBe(cash);
    days(state, 27);
    // The same day with and without the campaign.
    const plain = structuredClone(state);
    plain.airlines[airline.id]!.adverts = [];
    const r1 = travellers(state, 'R1') / travellers(plain, 'R1');
    expect(r1).toBeGreaterThan(1.02);
    expect(r1).toBeLessThan(1.15);
    days(state, 120);
    expect(c.done).toBe(true);
    expect(c.paidUsd).toBeCloseTo(c.costUsd, 0);
    expect(cash - airline.cash.amount).toBeGreaterThan(0);
    expect(state.messages.some((m) => m.kind === 'campaignDone')).toBe(true);
    expect(c.pax).toBeGreaterThan(0);
  });

  it('a sale takes fares off only while it runs, works half as well the second time, and is impossible where fares are regulated', () => {
    const { state, airline, spec, book } = game();
    const s = spec({ kind: 'sale', routeIds: ['R2'], off: 0.2, weeks: 2, size: 'small' });
    const first = campaignQuote(state, world, airline, s);
    expect(book(s).ok).toBe(true);
    // Both weeks of the sale count in its result, one Monday each.
    const sim = structuredClone(state);
    const c = sim.airlines[airline.id]!.adverts![0]!;
    days(sim, Math.round((c.startAt - sim.time) / MINUTES_PER_DAY) + 7);
    const one = c.pax;
    days(sim, 7);
    expect(one).toBeGreaterThan(0);
    expect(c.pax).toBeGreaterThan(one * 1.6);
    expect(campaignQuote(state, world, airline, { ...s, startAt: s.startAt + 28 * MINUTES_PER_DAY }).tired).toBe(true);
    expect(first.tired).toBe(false);
    const old = game(1980);
    expect(old.book(old.spec({ kind: 'sale', off: 0.2, weeks: 2 }))).toMatchObject({ ok: false, error: 'campaignRegulated' });
  });

  it('the tourist board pays part for a resort, bigger campaigns cost more, business adverts do little for holidaymakers', () => {
    const { state, airline, spec } = game();
    const place = campaignCost(state, world, spec({ kind: 'place', routeIds: ['R2'] }));
    expect(place.boardUsd / (place.boardUsd + place.costUsd)).toBeGreaterThan(0.4);
    const cost = (size: CampaignSpec['size']) => campaignCost(state, world, spec({ size })).costUsd;
    expect(cost('normal')).toBeGreaterThan(cost('small'));
    expect(cost('big')).toBeGreaterThan(cost('normal') * 1.3);
    const pax = (audience: CampaignSpec['audience']) => campaignQuote(state, world, airline, spec({ kind: 'launch', routeIds: ['R2'], audience })).pax;
    expect(pax('leisure')).toBeGreaterThan(pax('business'));
  });

  it('stopping costs what is already booked', () => {
    const { state, id, airline, spec, book } = game();
    book(spec({}));
    const c = airline.adverts![0]!;
    days(state, Math.round((c.startAt - state.time) / MINUTES_PER_DAY) + 6);
    expect(applyCommand(state, world, { type: 'StopCampaign', airlineId: id, payload: { id: c.id } }).ok).toBe(true);
    expect(c.paidUsd / c.costUsd).toBeCloseTo(1, 5);
    expect(applyCommand(state, world, { type: 'StopCampaign', airlineId: id, payload: { id: c.id } })).toMatchObject({ ok: false, error: 'campaignUnknown' });
  });
});

describe('rivals answer campaigns', () => {
  const real = buildRealAirlines(airlinesJson as never, networksJson as never, detailsJson as never, registersJson as never);
  const full = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>, real);
  const route = (state: GameState) => state.routes.R1!;

  it('match a sale on their routes, hardly ever an image campaign, and partners never do', () => {
    const { state, airline, spec } = game();
    const sale = spec({ kind: 'sale', off: 0.2, weeks: 2 });
    const list = likelyAnswers(state, full, airline, sale, [route(state)]);
    const home = list.find((x) => x.airlineId === 'AUA')!;
    expect(home).toMatchObject({ how: 'match' });
    expect(home.off).toBeCloseTo(0.15, 5);
    const brand = likelyAnswers(state, full, airline, spec({ kind: 'brand', routeIds: undefined }), [route(state)]).find((x) => x.airlineId === 'AUA')!;
    expect(brand.how).toBe('ads');
    expect(brand.chance).toBeLessThan(home.chance / 3);
    expect(likelyAnswers(state, full, airline, spec({ kind: 'sponsor', routeIds: undefined, weeks: 52 }), [route(state)])).toEqual([]);
    airline.partners = ['AUA'];
    expect(likelyAnswers(state, full, airline, sale, [route(state)]).some((x) => x.airlineId === 'AUA')).toBe(false);
  });

  it('cost a sale some of its travellers while they last, and are over when the sale is', () => {
    const { state, airline, spec, book } = game();
    expect(book(spec({ kind: 'sale', off: 0.3, weeks: 3 })).ok).toBe(true);
    const c = airline.adverts![0]!;
    state.time = c.startAt;
    marketingDailyStep(state, full);
    const drawn = c.answers!;
    // The same for the same game: loading again changes nothing.
    expect(drawAnswers(state, full, airline, c, [route(state)]).map((a) => a.airlineId)).toEqual(drawn.map((a) => a.airlineId));
    c.answers = [{ airlineId: 'AUA', how: 'match', off: 0.25, shares: { R1: 0.5 }, from: c.startAt + 2 * MINUTES_PER_DAY, until: c.endAt }];
    const before = campaignEffect(state, route(state))!.leisure;
    expect(before).toBeGreaterThanOrEqual(1);
    expect(seenAnswers(c, state.time)).toEqual([]);
    for (let i = 0; i < 4; i++) {
      state.time += MINUTES_PER_DAY;
      marketingDailyStep(state, full);
    }
    expect(campaignEffect(state, route(state))!.leisure).toBeLessThan(before);
    expect(state.messages.filter((m) => m.kind === 'rivalsMatch')).toHaveLength(1);
    const sold = (s: GameState) => {
      let n = 0;
      for (const f of routeForecast(s, full, route(s)).values()) for (const x of Object.values(f.classes)) n += x!.leisure + x!.business;
      return n;
    };
    const quiet = structuredClone(state);
    quiet.airlines[airline.id]!.adverts![0]!.answers = [];
    const plain = structuredClone(state);
    plain.airlines[airline.id]!.adverts = [];
    expect(sold(state)).toBeLessThan(sold(quiet));
    expect(sold(quiet)).toBeGreaterThan(sold(plain));
    // Matched, a sale still sells more than none: cheaper tickets bring people who would have stayed at home.
    expect(sold(state)).toBeGreaterThan(sold(plain));
    expect(answering(c, c.endAt)).toEqual([]);
  });

  it('are counted in the forecast', () => {
    const { state, airline, spec } = game();
    const q = campaignQuote(state, full, airline, spec({ kind: 'sale', off: 0.2, weeks: 2 }), true);
    expect(q.answers[0]!.chance).toBeGreaterThan(0.2);
    expect(q.quietUsd!).toBeGreaterThan(q.usd);
  });
});
