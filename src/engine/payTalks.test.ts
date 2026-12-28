// Pay talks as a package (2026-12-27): what each part is worth and costs, signing it, bonuses and broken promises.
import { describe, expect, it } from 'vitest';
import airportsJson from '../data/generated/airports.json';
import countriesJson from '../data/generated/countries.json';
import { PAY_TALKS } from '../data/unions';
import type { Airport, Country } from '../data/types';
import { applyCommand } from './commands';
import { groupPayYearUsd } from './crews';
import { createGame } from './game';
import { aircraftIn, applyTerms, guaranteeHolds, headPackage, offerCost, offerValue, readOffer, rosterHours, termsMonthly, unionHint, wantsOf } from './payTalks';
import { emptyPnl, type Agreement, type WageTerms } from './state';
import { MINUTES_PER_DAY, simTime } from './time';
import { labourDailyStep, unionDemand } from './unions';
import { buildEngineWorld } from './world';

const world = buildEngineWorld(airportsJson as Airport[], countriesJson as unknown as Record<string, Country>);
const DAY = MINUTES_PER_DAY;
const base = createGame({ seed: 4, startYear: 2026, startTime: simTime(2028, 6, 1), timeMode: 'weekly', realism: 'realistic', scheduling: 'simple' });
const id = (applyCommand(base, world, { type: 'FoundAirline', payload: { name: 'Pay Air', iata: 'P7', icao: 'PAY', primary: '#c8102e', secondary: '#ffffff', hubId: 'EDDF', capitalEur: 200_000_000, controller: 'human' } }) as { id: string }).id;

/** Frankfurt airline with ten A320s, 100 pilots, 200 cabin crew, a year at this margin, talks open. */
function setup(o: { seed?: number; margin?: number } = {}) {
  const state = structuredClone(base);
  state.seed = o.seed ?? 4;
  const airline = state.airlines[id]!;
  for (let i = 0; i < 10; i++) state.aircraft[`X${i}`] = { id: `X${i}`, typeId: 'A20N', airlineId: id, registration: `D-AX${i}`, builtYear: 2020, seats: 180, status: 'active', deliveryAt: 0, locationId: 'EDDF' } as never;
  airline.crew = { stations: { EDDF: { pilots: { A320: { captains: 50, firstOfficers: 50 } }, cabin: 200, pay: 1, pipeline: [] } }, auto: false, hired: {} };
  const margin = o.margin ?? 0.04;
  state.finance[id]!.months = Array.from({ length: 12 }, (_, m) => ({ start: state.time - (12 - m) * 30 * DAY, lines: { ...emptyPnl(), revenue: 100, fuel: 100 * (1 - margin) }, routes: {} })) as never;
  const a: Agreement = { country: 'DE', group: 'pilots', pay: 1, until: state.time + 30 * DAY, mood: 0, strikes: [] };
  airline.labour = { 'DE|pilots': a, 'DE|cabin': { ...a, group: 'cabin', until: state.time + 900 * DAY, strikes: [] } };
  a.talks = { opened: state.time, round: 0, ...unionDemand(state, airline, a), nextRound: state.time };
  const offer = (w: WageTerms) => applyCommand(state, world, { type: 'OfferWage', airlineId: id, payload: { key: 'DE|pilots', ...w } });
  return { state, airline, a, offer };
}

describe('pay talks as a package', () => {
  it('a plain raise counts as itself; every extra adds something, flexible rosters and long terms cost', () => {
    const { state, airline, a } = setup();
    const v = (o: Partial<WageTerms>) => offerValue(state, airline, a, { raise: 0.03, ...o });
    expect(v({})).toBe(0.03);
    for (const o of [{ oneOff: 0.03 }, { roster: 1 }, { guarantee: true }, { bonus: true }]) {
      expect(v(o)).toBeGreaterThan(0.031);
      expect(v(o)).toBeLessThan(0.07);
    }
    expect(v({ oneOff: 0.06 })).toBeGreaterThan(v({ oneOff: 0.03 }));
    expect(v({ roster: -1 })).toBeLessThan(0.02);
    expect(v({ years: 4 })).toBeLessThan(0.03);
    // Free days don't make up for pay far behind inflation.
    a.talks!.inflation = 0.03;
    expect(v({ raise: 0, roster: 1 })).toBeLessThan(0.01);
  });

  it('what the members already have counts for less, and taking it away costs', () => {
    const { state, airline, a } = setup();
    const v = (o: Partial<WageTerms>) => offerValue(state, airline, a, { raise: 0.03, ...o });
    const fresh = v({ guarantee: true });
    a.guarantee = 9;
    expect(v({ guarantee: true })).toBeLessThan(fresh);
    expect(v({ guarantee: true })).toBeGreaterThan(0.03);
    expect(v({})).toBeLessThan(0.03);
  });

  it('losses make members want safe jobs, profits a share', () => {
    let poor = 0;
    let rich = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const p = setup({ seed, margin: -0.05 });
      const r = setup({ seed, margin: 0.1 });
      poor += wantsOf(p.state, p.airline, p.a).security;
      rich += wantsOf(r.state, r.airline, r.a).security;
      expect(p.a.talks!.demand).toBeLessThan(r.a.talks!.demand);
    }
    expect(poor).toBeGreaterThan(rich + 5);
  });

  it('signs a package whose parts make up for a smaller raise, and pays the one-off at once', () => {
    const { state, airline, a, offer } = setup();
    a.talks!.floor = 0.04;
    a.talks!.demand = 0.05;
    expect(offer({ raise: 0.03 }).ok).toBe(true);
    expect(a.talks!.offer).toBe(0.03);
    expect(a.talks!.hint).toBeTruthy();
    state.time = a.talks!.nextRound;
    const cash = airline.cash.amount;
    const pay = groupPayYearUsd(state, world, airline, 'DE', 'pilots');
    expect(offer({ raise: 0.02, years: 3, oneOff: 0.06, roster: 1, guarantee: true, bonus: true }).ok).toBe(true);
    expect(a.talks).toBeUndefined();
    expect(a).toMatchObject({ roster: 1, guarantee: 9, bonus: true, step: { left: 1 } });
    expect(a.until).toBeGreaterThan(state.time + 3 * 365 * DAY);
    const paidUsd = (cash - airline.cash.amount) * ((state.fx.USD ?? 1) / (state.fx[airline.currency] ?? 1));
    expect(paidUsd).toBeGreaterThan(pay * 0.06 * 0.9);
    expect(paidUsd).toBeLessThan(pay * 0.06 * 1.3);
    expect(rosterHours(world, airline, 'EDDF', 'pilots')).toBeCloseTo(0.97);
    expect(rosterHours(world, airline, 'EDDF', 'cabin')).toBe(1);
    // Three years: today's raise and two more.
    const first = a.pay;
    for (let y = 1; y <= 3; y++) {
      state.time += 366 * DAY;
      labourDailyStep(state, world);
    }
    expect(a.step).toBeUndefined();
    expect(a.pay / first).toBeCloseTo((first / 1) ** 2, 2);
  });

  it('a serious offer moves the union more than a low one', () => {
    const after = (raise: number) => {
      const { a, offer } = setup();
      a.talks!.floor = 0.04;
      a.talks!.demand = 0.06;
      offer({ raise });
      return a.talks!.demand;
    };
    expect(after(0.035)).toBeLessThan(after(0.005));
    expect(after(0)).toBe(0.06);
  });

  it('refuses nonsense', () => {
    const { offer, a } = setup();
    for (const w of [{ raise: -0.1 }, { raise: 0.03, years: 9 }, { raise: 0.03, oneOff: 0.5 }, { raise: 0.03, roster: 3 }]) expect(offer(w)).toMatchObject({ ok: false, error: 'offerInvalid' });
    a.roster = PAY_TALKS.rosterMax;
    expect(offer({ raise: 0.03, roster: 1 })).toMatchObject({ ok: false, error: 'offerInvalid' });
  });

  it('a broken fleet promise ends the agreement early', () => {
    const { state, airline } = setup();
    const c = airline.labour!['DE|cabin']!;
    applyTerms(state, world, airline, c, { raise: 0, guarantee: true });
    expect(c.guarantee).toBe(9);
    expect(guaranteeHolds(state, world, airline, 'X0')).toBe(false);
    delete state.aircraft.X0;
    expect(guaranteeHolds(state, world, airline, 'X1')).toBe(true);
    termsMonthly(state, world, airline);
    expect(c.guarantee).toBe(9);
    delete state.aircraft.X1;
    expect(aircraftIn(state, world, airline, 'DE')).toBe(8);
    termsMonthly(state, world, airline);
    expect(c.guarantee).toBeUndefined();
    expect(c.mood).toBeCloseTo(-PAY_TALKS.brokenMood);
    expect(c.until).toBeLessThan(state.time + 71 * DAY);
    expect(state.messages.some((m) => m.kind === 'guaranteeBroken')).toBe(true);
  });

  it('pays the profit bonus in February, nothing after a loss', () => {
    for (const margin of [0.04, -0.04]) {
      const { state, airline } = setup({ margin });
      airline.labour!['DE|cabin']!.bonus = true;
      const cash = airline.cash.amount;
      state.time = simTime(2029, 2, 1);
      termsMonthly(state, world, airline);
      expect(airline.cash.amount < cash).toBe(margin > 0);
    }
  });

  it('good heads of HR put together packages that cost less than a plain raise of the same worth', () => {
    let saved = 0;
    let packages = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const { state, airline, a } = setup({ seed });
      const m = { id: 'H', skill: 4, specialty: null } as never;
      const o = headPackage(state, world, airline, a, m, 0.045);
      if (!o.roster && !o.guarantee && !o.bonus) continue;
      packages++;
      expect(o.raise).toBeGreaterThanOrEqual(a.talks!.inflation * PAY_TALKS.keepReal - 0.001);
      expect(offerValue(state, airline, a, o)).toBeGreaterThanOrEqual(0.0449);
      saved += offerCost(state, world, airline, a, { raise: 0.045 }).total - offerCost(state, world, airline, a, o).total;
      expect(readOffer(state, airline, a, { ...a.talks!, floor: 0.04 }, { raise: 0.2 }, 0.2, 'x').verdict).toBe('sign');
      expect(unionHint(state, airline, a, { raise: 0.03 })).toBeTruthy();
    }
    expect(packages).toBeGreaterThan(15);
    expect(saved).toBeGreaterThan(0);
  });
});
