// The head of revenue looks after the credit card with the airline's name (2026-12-31): asks banks for offers when the
// programme is big enough or the deal ends soon, bargains with them, and brings the CEO the offers side by side.
import { askMore, cardForecast, tenderProblem, thirdYearUsd } from './cards';
import { decidesAlone, gauss, noiseOf, propose, proposeChoice, type ChoiceIdea } from './managers';
import type { Airline, GameState, Manager } from './state';
import { MINUTES_PER_DAY } from './time';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;

export function cardReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const p = airline.loyalty;
  if (p?.kind !== 'own') return;
  const tender = p.card?.tender;
  const reviewed = airline.mgmt!.reviewed;
  if (!tender) {
    // New members first: a bank wants to see half a year.
    if (p.weeks.length < 26 || (reviewed.cards !== undefined && state.time - reviewed.cards < 180 * DAY) || tenderProblem(state, world, airline)) return;
    reviewed.cards = state.time;
    const year = thirdYearUsd(state, world, airline);
    propose(state, world, airline, 'revenue', {
      kind: 'cardTender',
      target: 'cards',
      params: { name: p.name, members: p.weeks.at(-1)!.members, usd: Math.round(year), renew: p.card?.deal ? 1 : 0 },
      command: { type: 'AskBanks', airlineId: airline.id, payload: {} },
      forecastUsd: null,
      actualUsd: null,
    });
    return;
  }
  const offers = tender.offers?.filter((o) => o.answer !== 'gone');
  if (!offers?.length || reviewed[`cards|${tender.answerAt}`]) return;
  reviewed[`cards|${tender.answerAt}`] = state.time;
  // Bargaining is the head's work when they may decide day-to-day matters; better heads stop in time.
  if (decidesAlone(state, airline, 'revenue', 'cardTender', null)) for (const o of offers) for (let i = 0; i < 1 + Math.floor(m.skill / 3) && o.answer !== 'gone' && o.answer !== 'no'; i++) askMore(state, airline.id, o.id, i % 2 ? 'signing' : 'cents');
  const ideas: ChoiceIdea[] = offers.flatMap((o) => {
    if ((o.answer as string) === 'gone') return [];
    const f = cardForecast(state, world, airline, o);
    const real = f.yearUsd / 52;
    const noise = noiseOf(m) * 0.5;
    const est = real * (1 + gauss(`card|${o.id}`) * noise);
    if (est <= 0) return [];
    return [{
      kind: 'cardDeal',
      target: 'cards|offers',
      params: { bank: o.bank, years: o.years, cents: o.cents },
      command: { type: 'SignCard', airlineId: airline.id, payload: { offerId: o.id } },
      forecastUsd: Math.round(est),
      actualUsd: Math.round(real),
      memo: { low: Math.round(est * (1 - 1.3 * noise)), high: Math.round(est * (1 + 1.3 * noise)), cashNowUsd: 0, startAt: p.card?.deal?.until ?? state.time, facts: { signingUsd: o.signingUsd, guaranteeUsd: o.guaranteeUsd, holders: Math.round(f.holders[Math.min(2, f.holders.length - 1)]!), thirdYearUsd: Math.round(f.payments[Math.min(2, f.payments.length - 1)]!) } },
    }];
  });
  if (ideas.length) proposeChoice(state, world, airline, 'revenue', m, ideas, true);
}
