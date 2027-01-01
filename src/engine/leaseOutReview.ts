// The head of fleet and aircraft leased out (2027-01-01): instead of selling an idle aircraft they may suggest leasing it out
// (managers.ts `fleetReview`); once airlines have made offers they bargain and bring them side by side; and they say what
// to answer when an airline wants to pay less or to keep the aircraft. Always the CEO's decision.
import { LEASE_OUT as L, type LeaseYears } from '../data/leaseOut';
import { ageOf, aircraftMarketValueUsd, dailyDepreciation } from './fleet';
import { convert, money } from './money';
import { askLessee, handoverUsd, leaseOutProblem, lessees, offerChance, openOffers, usualRentUsd } from './leaseOut';
import { gauss, noiseOf, propose, proposeChoice, type ChoiceIdea } from './managers';
import { finances } from './rivalFailures';
import type { Aircraft, Airline, GameState, Manager } from './state';
import { MINUTES_PER_DAY } from './time';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;

/** What leasing an aircraft out at this rent brings a week against letting it stand (USD): rent less costs and time empty. */
export function leaseWeekUsd(state: GameState, a: Aircraft, rentUsd: number, years: number, emptyWeeks: number): number {
  const weeks = years * 52;
  return (rentUsd * 12 * (1 - L.costShare)) / 52 * (weeks / (weeks + emptyWeeks)) - (handoverUsd(state, a) * (1 + L.returnShare)) / weeks;
}

/** The idea to lease an idle aircraft out (null: nobody would take it soon). */
export function leaseIdea(state: GameState, world: EngineWorld, airline: Airline, a: Aircraft, parkingUsdWeek: number): { years: LeaseYears; week: number; rentUsd: number; weeksToFind: number } | null {
  const years: LeaseYears = ageOf(a, state.time) + 5 <= L.maxAge ? 5 : 3;
  if (leaseOutProblem(state, airline, a, years) || !lessees(state, world, a).length) return null;
  const weeksToFind = Math.round(1 / offerChance(state, world, airline, a, 'usual')) + 5;
  if (weeksToFind > 40) return null;
  const rentUsd = usualRentUsd(state, a);
  return { years, rentUsd, weeksToFind, week: leaseWeekUsd(state, a, rentUsd, years, weeksToFind) + parkingUsdWeek };
}

/** Mondays: offers that came in, and airlines waiting for an answer. */
export function leaseOutReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): number {
  const noise = noiseOf(m, m.specialty === 'leasing') * 0.5;
  let looked = 0;
  for (const ad of airline.leaseAds ?? []) {
    const a = state.aircraft[ad.aircraftId];
    const offers = openOffers(ad);
    // A single offer waits a week or two for others to compare it with.
    if (!a || !offers.length || (offers.length < 2 && offers[0]!.until - state.time > (L.offerDays - 13) * DAY)) continue;
    const target = `leaseOut|${a.id}`;
    const reviewed = airline.mgmt!.reviewed;
    const key = `${target}|${offers.length}|${offers.at(-1)!.id}`;
    if (reviewed[key]) continue;
    for (const k of Object.keys(reviewed)) if (k.startsWith(`${target}|`)) delete reviewed[k];
    reviewed[key] = state.time;
    looked++;
    // Good heads get a little more out of it.
    if (m.skill >= 3) for (const o of offers) if (!o.asked) askLessee(state, airline, { aircraftId: a.id, offerId: o.id, what: 'rent' });
    const ideas: ChoiceIdea[] = openOffers(ad).map((o) => {
      const r = world.realAirlines?.byId.get(o.lessee);
      const health = (r && finances(state, r)) ?? 'solid';
      // The chance that it fails, counted as rent that doesn't come.
      const risk = health === 'danger' ? 0.85 : health === 'strained' ? 0.94 : 0.99;
      const real = leaseWeekUsd(state, a, o.rentUsd, o.years, 0) * risk;
      const est = real * (1 + gauss(`leaseOut|${o.id}`) * noise * 0.3);
      return {
        kind: 'leaseOutDeal',
        target,
        params: { registration: a.registration, lessee: o.name, years: o.years },
        command: { type: 'SignLeaseOut', airlineId: airline.id, payload: { aircraftId: a.id, offerId: o.id } },
        forecastUsd: Math.round(est),
        actualUsd: Math.round(real),
        memo: { low: Math.round(est * 0.85), high: Math.round(est * 1.05), cashNowUsd: Math.max(0, handoverUsd(state, a) - o.rentUsd * o.deposit), startAt: state.time + L.handoverDays * DAY, facts: { rentUsd: o.rentUsd, depositMonths: o.deposit, lesseeHealth: health } },
      };
    });
    if (ideas.length) proposeChoice(state, world, airline, 'fleet', m, ideas, true);
  }
  const perBook = convert(money(1, airline.currency), 'USD', state.fx).amount;
  for (const l of airline.leasedOut ?? []) {
    const ask = l.ask;
    if (!ask) continue;
    const key = `lessee|${l.id}|${ask.until}`;
    if (airline.mgmt!.reviewed[key]) continue;
    airline.mgmt!.reviewed[key] = state.time;
    looked++;
    // Having it back means leasing it out again, about half a year later.
    const a = l.aircraft;
    const again = leaseWeekUsd(state, a, usualRentUsd(state, a), 5, 30);
    const week = (ask.rentUsd * 12 * (1 - L.costShare)) / 52;
    const keep = a.owned ? dailyDepreciation(a.owned, state.time) * 7 * perBook + (aircraftMarketValueUsd(a, state.time) * 0.05) / 52 : 0;
    const yes = week >= again * 0.95 && (ask.kind === 'cut' || week >= keep * 0.9);
    propose(state, world, airline, 'fleet', {
      kind: ask.kind === 'cut' ? (yes ? 'lesseeCut' : 'lesseeCutNo') : yes ? 'lesseeExtend' : 'lesseeExtendNo',
      target: `lessee|${l.id}`,
      params: { registration: a.registration, lessee: l.name, rent: ask.rentUsd, before: l.rentUsd, at: ask.until, end: l.endAt },
      command: { type: 'AnswerLessee', airlineId: airline.id, payload: { id: l.id, yes } },
      forecastUsd: null,
      actualUsd: null,
    });
  }
  return looked;
}
