// The own holiday company, looked at once a month by the head of charter sales (without one by the head of revenue): is it
// worth founding one, and how many hotel beds to guarantee for the coming season (2026-12-31).
import { closeCost } from './holidays';
import type { Command } from './commands';
import { crisisFreeze } from './crisis';
import { bedsOutlook, bedSeasons, bestBeds, holidayOutlook, holidayPlaces, officeUsdYear, setupUsd } from './holidays';
import { charterSeller } from './charterSales';
import { gauss, noiseOf, propose } from './managers';
import type { Airline, GameState } from './state';
import { looks } from './teams';
import { MINUTES_PER_DAY, toDate } from './time';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
/** As well known as such a company is after about three years. */
const GROWN = 0.6;
const PAYBACK_YEARS = 3;
/** Guaranteed beds for about this part of what the sums say: a bad summer comes sooner or later. */
const PRUDENCE = 0.85;
/** Guaranteed beds worth less than this a week (or this share of the airline's revenue) aren't brought to the CEO (2027-01-01). */
const BEDS_MIN_USD = 1_000;
const BEDS_MIN_SHARE = 0.0001;
/** Weeks of business before the head looks at closing a company that loses money. */
const CLOSE_AFTER_WEEKS = 78;

export function holidayReview(state: GameState, world: EngineWorld, airline: Airline): void {
  const seller = charterSeller(state, airline);
  // A slump alone is no reason: only under a crisis plan nothing new is started (2027-01-01).
  if (!seller || crisisFreeze(airline)) return;
  const { m } = seller;
  const code = (id: string) => world.airportById.get(id)?.iata ?? id;
  const rate = (state.fx[airline.currency] ?? 1) / (state.fx.USD ?? 1);
  const cash = airline.cash.amount / rate;
  const h = airline.holidays;
  if (!h) {
    // Once a year, by an airline that has flown a year and to at least three places people go on holiday.
    if (toDate(state.time).getUTCMonth() % 3 !== 0 || (state.finance[airline.id]?.history.length ?? 0) < 52) return;
    const last = airline.mgmt!.reviewed['holidays'];
    if ((last && state.time - last < 360 * DAY) || holidayPlaces(state, airline).size < 3) return;
    airline.mgmt!.reviewed['holidays'] = state.time;
    const setup = setupUsd(state, world);
    if (cash < 4 * setup) return;
    const places = holidayOutlook(state, world, airline, { trust: GROWN }).filter((p) => p.profitUsd > 0);
    const year = places.reduce((n, p) => n + p.profitUsd + p.ticketsUsd * 0.6, 0) - officeUsdYear(state, world);
    const est = year * (1 + gauss(`holidays|${airline.id}|${state.time}`) * noiseOf(m));
    if (est * PAYBACK_YEARS < setup) return;
    propose(state, world, airline, 'charter', {
      kind: 'foundHolidays',
      target: 'holidays',
      params: { places: places.length, first: places.slice(0, 4).map((p) => code(p.airportId)).join(', '), customers: Math.round(places.reduce((n, p) => n + p.customers, 0)), cost: setup },
      command: { type: 'FoundHolidays', airlineId: airline.id, payload: { name: `${airline.name} Holidays`.slice(0, 40) } },
      forecastUsd: Math.round(est / 52),
      actualUsd: Math.round(year / 52),
    });
    return;
  }
  // One that lost money all year and wouldn't earn any as a known name either: better closed (2027-01-01).
  const lastYear = h.weeks.slice(-52);
  const lost = lastYear.reduce((n, w) => n + w.costs - w.revenue, 0);
  if (toDate(state.time).getUTCMonth() % 6 === 0 && state.time - h.openAt > CLOSE_AFTER_WEEKS * 7 * DAY && lastYear.length >= 26 && lost > 0) {
    const year = holidayOutlook(state, world, airline, { trust: Math.max(GROWN, h.trust) }).filter((p) => p.on).reduce((n, p) => n + p.profitUsd + p.ticketsUsd * 0.6, 0) - officeUsdYear(state, world);
    const est = year + gauss(`closeHolidays|${airline.id}|${state.time}`) * noiseOf(m) * Math.abs(year);
    if (est < 0) {
      propose(state, world, airline, 'charter', {
        kind: 'closeHolidays',
        target: 'holidays',
        params: { name: h.name, lost: Math.round((lost * 52) / lastYear.length), cost: Math.round(closeCost(state, h)) },
        command: { type: 'CloseHolidays', airlineId: airline.id, payload: {} },
        forecastUsd: Math.round(-est / 52),
        actualUsd: Math.round(-year / 52),
      });
      return;
    }
  }
  // The next season's beds, while the best price can still be had.
  const season = bedSeasons(state.time).find((s) => s.start > state.time && s.until - state.time > 0 && s.start - state.time <= 220 * DAY && s.start - state.time > 60 * DAY);
  if (!season || airline.mgmt!.reviewed[`beds|${season.start}`]) return;
  airline.mgmt!.reviewed[`beds|${season.start}`] = state.time;
  for (const k of Object.keys(airline.mgmt!.reviewed)) if (k.startsWith('beds|') && Number(k.slice(5)) < state.time) delete airline.mgmt!.reviewed[k];
  // By then a little better known than today.
  const all = holidayOutlook(state, world, airline).filter((p) => p.on && p.customers > 0);
  const deals = all.flatMap((p) => {
    if (h.beds.some((b) => b.airportId === p.airportId && b.until === season.end)) return [];
    const best = bestBeds(state, world, h, p, season);
    // A weaker head misjudges how many people will come.
    const beds = Math.floor((best.beds * PRUDENCE * Math.max(0.3, 1 + gauss(`beds|${p.airportId}|${season.start}`) * noiseOf(m))) / 10) * 10;
    if (beds < 10) return [];
    const o = bedsOutlook(state, world, h, p, season, beds);
    return [{ p, beds, worth: o.worthUsd, cost: o.costUsd, thinks: best.worthUsd * PRUDENCE }];
  });
  const chosen = deals.sort((x, y) => y.thinks - x.thinks).slice(0, 4 * looks(m, 2));
  const cost = chosen.reduce((n, d) => n + d.cost, 0);
  if (!chosen.length || cost * 0.35 > cash) return;
  const weekly = (state.finance[airline.id]?.history.at(-1)?.lines.revenue ?? 0) / rate;
  if (chosen.reduce((n, d) => n + d.thinks, 0) / 52 < Math.max(BEDS_MIN_USD, weekly * BEDS_MIN_SHARE)) return;
  const commands: Command[] = chosen.map((d) => ({ type: 'SignBeds', airlineId: airline.id, payload: { airportId: d.p.airportId, season: season.start, beds: d.beds } }));
  propose(state, world, airline, 'charter', {
    kind: 'holidayBeds',
    target: 'holidays',
    params: { season: season.kind, year: toDate(season.start).getUTCFullYear(), beds: chosen.reduce((n, d) => n + d.beds, 0), places: chosen.slice(0, 6).map((d) => `${code(d.p.airportId)} ${d.beds}`).join(', ') + (chosen.length > 6 ? ' …' : ''), cost: Math.round(cost), discount: season.discount },
    command: commands.length === 1 ? commands[0]! : { type: 'ApplyPlan', airlineId: airline.id, payload: { commands } },
    forecastUsd: Math.round(chosen.reduce((n, d) => n + d.thinks, 0) / 52),
    actualUsd: Math.round(chosen.reduce((n, d) => n + d.worth, 0) / 52),
  });
}
