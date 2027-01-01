// The Ops screen's overview: what needs the player's attention, and the key numbers of money, today's operation, the
// network and the fleet and people — worked out from the game state so the Ops screen shows the important things of
// every other screen in one place.
import { growthDeals } from '../../engine/airportTalks';
import { DEALS } from '../../data/deals';
import { planOf, seasonCode, seasonDates, seasonsOpen } from '../../engine/seasonPlan';
import { acmiContractOf, isCargoKind } from '../../engine/charter';
import { ON_TIME_MIN } from '../../data/delays';
import { crewShortages } from '../../engine/crews';
import { getAircraftType, isFreighter } from '../../data/aircraft';
import { WEEKLY_AVAILABLE_HOURS } from '../../engine/economics';
import { RAMP_WEEKS, weeksFlown } from '../../engine/weekReview';
import { aircraftHours, pairsOfAircraft, grounded } from '../../engine/schedule';
import { pnlCosts, type Airline, type CharterTender, type GameState, type RouteStats } from '../../engine/state';
import { BUDGET } from '../../data/budget';
import type { Department } from '../../data/managers';
import { farBehind, isWarned, openBudget } from '../../engine/budget';
import { openOutlook } from '../../engine/outlook';
import { bedSeasons } from '../../engine/holidays';
import { charterSeller } from '../../engine/charterSales';
import { adWeight, rivalAdsOn } from '../../engine/rivalAds';
import { behindGoals } from '../../engine/businessPlan';
import { MINUTES_PER_DAY, simTime } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import type { Route as NavRoute } from '../navigation';
import { stationsOf } from '../../engine/bases';
import { headsOf } from '../../engine/managers';
import { forecast } from '../../engine/weather';
import { weekOps } from '../../engine/weekOps';

export interface ActionItem {
  level: 'warning' | 'caution' | 'info';
  /** i18n key under `overview.action`, with its values. */
  key: string;
  params: Record<string, string | number>;
  route: NavRoute;
  query?: Record<string, string>;
}

const DAY = MINUTES_PER_DAY;
export const routeCode = (world: EngineWorld | null, r: { originId: string; destinationId: string }) =>
  `${world?.airportById.get(r.originId)?.iata ?? r.originId}–${world?.airportById.get(r.destinationId)?.iata ?? r.destinationId}`;

/** The last completed week's accounts. */
export const lastWeek = (game: GameState, airline: Airline) => game.finance[airline.id]?.history.at(-1);

/** A head of the department (own or the group's) is on it and acts or proposes; one that only advises leaves it to you. */
const onIt = (game: GameState, airline: Airline, dept: Department) => !!headsOf(game, airline)[dept] && airline.mgmt?.delegation[dept] !== 'advise';
/** A head at work gets this long before an idle aircraft or an ending lease comes to you as well (2026-12-24). */
const IDLE_DAYS = 42;
/** Weeks in a row a route loses money before it counts: with a head of network, without one. */
const LOSING_WEEKS = [4, 2] as const;

/** Everything waiting for the player, most urgent first. What a head of department is already working on stays out until
 * it lasts (2026-12-24): the list is for what needs the player. */
export function actionItems(game: GameState, world: EngineWorld | null, airline: Airline): ActionItem[] {
  const items: ActionItem[] = [];
  const add = (level: ActionItem['level'], key: string, params: ActionItem['params'], route: NavRoute, query?: Record<string, string>) =>
    items.push({ level, key, params, route, ...(query ? { query } : {}) });

  // Weather at the hub and bases today or tomorrow (detailed weather, 2026-12-12).
  if (world)
    for (const id of stationsOf(airline)) {
      const a = world.airportById.get(id);
      if (!a) continue;
      for (const ahead of [0, 1]) {
        const bad = forecast(a, game.time, ahead).find((f) => f.chance === 'likely' && f.severity >= 0.4);
        if (bad) {
          add(bad.severity >= 0.75 ? 'caution' : 'info', ahead ? 'weatherTomorrow' : 'weatherToday', { airport: a.iata ?? a.id, kind: bad.kind }, 'ops', { tab: 'today' });
          break;
        }
      }
    }
  // Money.
  const week = lastWeek(game, airline);
  const result = week ? week.lines.revenue - pnlCosts(week.lines) : 0;
  if (airline.cash.amount < 0) add('warning', 'cashNegative', {}, 'finance', { tab: 'loans' });
  else if (result < 0 && airline.cash.amount / -result < 12) add('caution', 'cashRunway', { weeks: Math.max(0, Math.floor(airline.cash.amount / -result)) }, 'finance');
  // Owners and the board.
  if (airline.equity?.bid) add('warning', 'bid', { bidder: airline.equity.bid.bidder }, 'investments');
  if (airline.board?.warnedAt !== undefined) add('warning', 'boardWarning', { confidence: Math.round(airline.board.confidence) }, 'board');
  else if (airline.board && airline.board.confidence < 50) add('caution', 'boardDoubts', { confidence: Math.round(airline.board.confidence) }, 'board');
  // People.
  if (world) {
    const short = [...crewShortages(game, world, airline.id).values()].filter((x) => x > 0).length;
    if (short) add('warning', 'crewShort', { count: short }, 'crews');
  }
  for (const a of Object.values(airline.labour ?? {})) {
    const strike = a.strikes.find((s) => s.until > game.time);
    if (strike) add('warning', 'strike', { group: a.group, country: a.country }, 'crews');
    // Only when it is your turn: not while the union discusses an offer or a mediator works (2026-12-28).
    else if (a.talks && (a.talks.proposal !== undefined || (a.talks.mediationUntil === undefined && a.talks.nextRound <= game.time))) add('caution', 'talks', { group: a.group, country: a.country }, 'crews');
  }
  // Headhunters (2027-01-01).
  if (!airline.parentId) for (const o of game.career?.offers ?? []) if (o.status !== 'interview') add('info', o.status === 'called' ? 'jobCall' : 'jobOffer', { name: world?.realAirlines?.byId.get(o.realId)?.name ?? o.realId, days: Math.max(1, Math.ceil((o.until - game.time) / MINUTES_PER_DAY)) }, 'career');
  // Managers.
  for (const [dept, name] of Object.entries(airline.mgmt?.left ?? {})) add('caution', 'headLeft', { name, dept }, 'management', { dept });
  // Heads who want more pay or have another offer, and heads working their notice (2026-12-24).
  for (const r of airline.mgmt?.requests ?? []) { const m = airline.mgmt!.heads[r.dept]; if (m) add('caution', r.kind === 'raise' ? 'headRaise' : 'headOffer', { dept: r.dept, name: m.name, days: Math.max(1, Math.ceil((r.until - game.time) / MINUTES_PER_DAY)) }, 'management', { dept: r.dept }); }
  for (const [dept, m] of Object.entries(airline.mgmt?.heads ?? {})) if (m?.notice) add('info', 'headLeaving', { dept, name: m.name, days: Math.max(1, Math.ceil((m.notice.at - game.time) / MINUTES_PER_DAY)) }, 'management', { dept });
  // A deputy standing in: confirm them or hire someone (2026-12-24).
  for (const [dept, m] of Object.entries(airline.mgmt?.heads ?? {})) if (m?.acting && !m.notice) add('info', 'actingHead', { dept, name: m.name }, 'management', { dept });
  // Findings of the authority's audit to close, and posts one person can no longer hold (2026-12-24).
  const findings = airline.safety?.findings;
  if (findings) add(findings.due - game.time < 30 * DAY ? 'warning' : 'caution', 'auditFindings', { count: findings.count, days: Math.max(0, Math.ceil((findings.due - game.time) / DAY)) }, 'management', { dept: 'safety' });
  if (airline.mgmt?.postsUntil !== undefined) add('info', 'postsOutgrown', { days: Math.max(0, Math.ceil((airline.mgmt.postsUntil - game.time) / DAY)) }, 'management', { tab: 'departments' });
  // Fewer travellers than normal, no plan yet: the figures are on Management (2026-12-25).
  const crisis = airline.crisis;
  if (crisis && !crisis.plan && !(airline.mgmt?.proposals ?? []).some((p) => p.kind === 'crisisPlan')) add(crisis.cause === 'market' ? 'info' : 'caution', `crisis_${crisis.cause}`, { pct: Math.round((crisis.index.at(-1)?.[1] ?? 1) * 100) }, 'management', { show: 'crisis' });
  // Makers' offers for an aircraft order wait for an answer or a signature (2026-12-27).
  const deal = airline.campaign;
  if (deal?.offers.length && deal.dueAt === undefined) {
    const count = Math.max(0, Math.ceil(((deal.expiresAt ?? game.time) - game.time) / DAY));
    const over = deal.round >= DEALS.rounds || deal.offers.every((o) => o.mood === 'final');
    add(count <= 14 ? 'caution' : 'info', over ? 'dealFinal' : 'dealOffers', { makers: deal.offers.map((o) => o.maker).join(', '), count }, 'acquire', { tab: 'order' });
  }
  // Aircraft auctions the airline follows (2026-12-30): the room is open, or a sale ends soon without a bid.
  for (const l of game.market.auctions ?? []) {
    if (!l.watch || l.own || l.bid || airline.parentId) continue;
    const name = `${l.count > 1 ? `${l.count} × ` : ''}${getAircraftType(l.typeId).name}`;
    const count = Math.ceil((l.closesAt - game.time) / DAY);
    if (l.kind === 'open' && count <= 0) add('caution', 'auctionLive', { name, seller: l.seller }, 'acquire', { tab: 'auction' });
    else if (count <= 14 && (l.kind === 'sealed' || count <= 7)) add('info', 'auctionSoon', { name, seller: l.seller, count }, 'acquire', { tab: 'auction' });
  }
  // An airport's offer for a growth deal waits for an answer or a signature (2026-12-27).
  for (const d of growthDeals(airline))
    if (d.status === 'offered' && d.talk?.dueAt === undefined) {
      const count = Math.max(0, Math.ceil(((d.validUntil ?? game.time) - game.time) / DAY));
      add(count <= 14 ? 'caution' : 'info', 'growthOffer', { airport: world?.airportById.get(d.airportId)?.iata ?? d.airportId, count }, 'rules', { tab: 'incentives' });
    }
  // The business plan (2026-12-27): goals behind at the last monthly check; no plan after the first half year of accounts.
  const behind = behindGoals(airline).length;
  if (behind) add('caution', 'planBehind', { count: behind }, 'plan');
  else if (!airline.strategy?.now && ((game.finance[airline.id]?.history.length ?? 0) >= 26 || readyToGrow(game, airline)) && !crisis?.plan) add('info', airline.strategy?.past.some((p) => !p.ended?.dropped) ? 'planNext' : 'planNone', {}, 'plan');
  // It works: a young airline without a head of fleet learns what comes next (2026-12-28: the game went quiet with
  // three busy aircraft and the money unused).
  if (readyToGrow(game, airline) && !headsOf(game, airline).fleet) add('info', 'grow', { count: fleetSummary(game, airline).active }, 'management', { dept: 'fleet' });
  // A head objected to a direction and waits for your word (2026-12-24).
  for (const [dept, o] of Object.entries(airline.mgmt?.objections ?? {})) if (o) add('info', 'objection', { dept, name: o.answer.name }, 'management', { dept });
  // The year's forecast, or a change finance wants, waits for the CEO (2026-12-24).
  const outlook = openOutlook(airline);
  if (outlook) {
    const count = Math.max(0, Math.ceil(((outlook.change?.dueAt ?? outlook.dueAt) - game.time) / DAY));
    const c = outlook.change;
    add(c && c.low < outlook.low ? 'caution' : 'info', !c ? 'outlookOpen' : c.low < outlook.low ? 'outlookLower' : 'outlookRaise', { year: outlook.year, count }, 'report');
  }
  // Yearly goals (2026-12-23): next year's budget to approve, and heads far behind their goal without a word from you.
  const budget = openBudget(airline);
  if (budget && simTime(budget.year - 1, BUDGET.approved.month + 1, BUDGET.approved.day) - game.time < 31 * DAY) add('info', 'budgetOpen', { year: budget.year, count: Math.max(0, Math.ceil((simTime(budget.year - 1, BUDGET.approved.month + 1, BUDGET.approved.day) - game.time) / DAY)) }, 'management', { show: 'budget' });
  const late = Object.entries(airline.mgmt?.heads ?? {}).filter(([dept, m]) => m && !isWarned(m, game.time) && farBehind(game, airline, dept as Department));
  // Several of them are one line (2026-12-28).
  if (late.length === 1) add('caution', 'headBehind', { name: late[0]![1]!.name, dept: late[0]![0] }, 'management', { dept: late[0]![0] });
  else if (late.length) add('caution', 'headsBehind', { count: late.length, names: late.map(([, m]) => m!.name).join(', ') }, 'management', { tab: 'goals' });
  const waiting = (airline.mgmt?.proposals ?? []).filter((p) => !p.advice && !p.held).length;
  if (waiting) add('info', 'proposals', { count: waiting }, 'management');
  // Partners and other airlines.
  if (airline.allianceMembership?.status === 'invited') add('info', 'allianceInvited', {}, 'alliances');
  if (airline.takeover) add('info', 'takeoverRunning', { stage: airline.takeover.stage }, 'investments');
  // Charter requests deciding within a week without a bid (Phase 11.4).
  const soon = Object.values(game.charter?.tenders ?? {}).filter((x) => x.airlineId === airline.id && !x.bid && x.closesAt - game.time <= 7 * DAY && canServe(game, airline, x));
  const tenders = soon.filter((x) => !isCargoKind(x.kind)).length;
  if (tenders && !onIt(game, airline, 'charter')) add('info', 'charterRequests', { count: tenders }, 'charter');
  // Rivals' sales where many of your passengers fly, as long as nobody has answered them (2026-12-30).
  const sales = onIt(game, airline, 'revenue') ? 0 : rivalAdsOn(game, airline.id).filter((ad) => ad.off && !ad.matched?.[airline.id] && adWeight(game, airline.id, ad) >= 0.05).length;
  if (sales) add('info', 'rivalSales', { count: sales }, 'marketing', { tab: 'rivals' });
  // Airlines that want to lease an aircraft, or have a question about one (2027-01-01).
  for (const ad of airline.leaseAds ?? []) {
    const offers = ad.offers.filter((o) => o.answer !== 'gone');
    if (offers.length && !onIt(game, airline, 'fleet')) add('info', 'leaseOutOffers', { registration: game.aircraft[ad.aircraftId]?.registration ?? '', count: offers.length }, 'fleet', { tab: 'leased' });
  }
  for (const l of airline.leasedOut ?? []) if (l.ask && !onIt(game, airline, 'fleet')) add('caution', l.ask.kind === 'cut' ? 'lesseeCut' : 'lesseeStays', { registration: l.aircraft.registration, lessee: l.name, count: Math.max(1, Math.ceil((l.ask.until - game.time) / DAY)) }, 'fleet', { tab: 'leased' });
  // Banks' offers for the airline's credit card, when nobody brings them to you (2026-12-31).
  const banks = airline.loyalty?.card?.tender;
  if (banks?.offers && !onIt(game, airline, 'revenue')) add('info', 'cardOffers', { count: Math.max(1, Math.ceil((banks.until - game.time) / DAY)) }, 'loyalty', { tab: 'card' });
  const cardDeal = airline.loyalty?.card?.deal;
  if (cardDeal && !banks && !airline.loyalty?.card?.next && !onIt(game, airline, 'revenue') && cardDeal.until - game.time < 180 * DAY) add('caution', 'cardEnds', { count: Math.ceil((cardDeal.until - game.time) / DAY) }, 'loyalty', { tab: 'card' });
  // The holiday company's beds for the next season: the best price ends soon, and nobody else looks after it (2026-12-31).
  if (airline.holidays && !charterSeller(game, airline)) {
    const season = bedSeasons(game.time).find((s) => s.start > game.time && s.until > game.time && s.until - game.time <= 28 * DAY);
    if (season && !airline.holidays.beds.some((b) => b.until === season.end)) add('info', 'holidayBeds', { count: Math.ceil((season.until - game.time) / DAY) }, 'holidays', { tab: 'beds' });
  }
  // Cargo blocks get a bid from whoever sells the space; freighter and crew requests need the player.
  const cargo = soon.filter((x) => x.kind === 'cargoAcmi' || x.kind === 'cmi').length;
  if (cargo && !onIt(game, airline, 'cargo')) add('info', 'cargoRequests', { count: cargo }, 'cargo', { tab: 'contracts' });
  // Fleet.
  const fleet = Object.values(game.aircraft).filter((a) => a.airlineId === airline.id);
  const leaseDays = onIt(game, airline, 'fleet') ? 30 : 90;
  const leases = fleet.filter((a) => a.status === 'active' && a.lease && a.lease.endAt - game.time < leaseDays * DAY && a.lease.endAt > game.time).length;
  if (leases) add('caution', 'leasesEnding', { count: leases }, 'fleet', { show: 'lease' });
  // Fleet groundings and engine inspections (2026-12-13).
  const groundedNow = fleet.filter((a) => a.status === 'active' && a.grounding).length;
  if (groundedNow) add('warning', 'fleetGrounded', { count: groundedNow }, 'fleet', { show: 'out' });
  // Not those with a plan (routes waiting for crews or rights) or away for the winter; with a head of network or fleet
  // on it only after six weeks without work.
  const planned = onIt(game, airline, 'network');
  const since = (id: string) => airline.mgmt?.idleSince[id] ?? game.time;
  const idle = fleet.filter((a) => a.status === 'active' && !pairsOfAircraft(game, a.id).length && !acmiContractOf(game, a.id) && !a.spare && !a.plan && !a.winter && !(planned && onIt(game, airline, 'fleet') && game.time - since(a.id) < IDLE_DAYS * DAY)).length;
  if (idle) add('caution', 'idle', { count: idle }, 'fleet', { show: 'idle' });
  const arriving = fleet.filter((a) => a.status === 'delivering' && a.deliveryAt - game.time < 21 * DAY && !a.plan && !pairsOfAircraft(game, a.id).length).length;
  if (arriving && !planned) add('info', 'arriving', { count: arriving }, 'fleet', { show: 'coming' });
  // The next season (2026-12-23): slot requests are due soon and nothing is planned; airports answered.
  if (game.options.scheduling === 'detailed' && Object.values(game.flights).some((p) => p.airlineId === airline.id)) {
    const start = seasonsOpen(game.time).at(-1)!;
    const plan = planOf(airline, start);
    const { deadline } = seasonDates(start);
    if (!plan && !planned && deadline > game.time && deadline - game.time <= 21 * DAY) add('info', 'seasonDeadline', { season: seasonCode(start), count: Math.ceil((deadline - game.time) / DAY) }, 'timetable', { tab: 'season' });
    if (plan?.answeredAt !== undefined && plan.publishedAt === undefined && plan.answers?.length) add('caution', 'seasonAnswers', { season: seasonCode(start), count: plan.answers.length }, 'timetable', { tab: 'season' });
  }
  // Network: routes that lost money last week.
  if (week) {
    // Charter flights are paid by contract and freighters have their own screen, so the count fits the Routes screen.
    const weeks = LOSING_WEEKS[planned ? 0 : 1];
    const lately = game.finance[airline.id]!.history.slice(-weeks);
    const lost = lately.length < weeks ? [] : Object.entries(week.routes).filter(([id]) => game.routes[id] && !game.routes[id]!.charter && lately.every((w) => w.routes[id] && w.routes[id]!.revenue < w.routes[id]!.directCosts));
    const freight = lost.filter(([id]) => game.routes[id]!.freight).length;
    if (lost.length > freight) add('caution', 'routesLosing', { count: lost.length - freight, weeks }, 'network', { show: 'losing' });
    if (freight) add('caution', 'freightLosing', { count: freight }, 'cargo', { tab: 'freighters' });
  }
  const order = { warning: 0, caution: 1, info: 2 };
  return items.sort((a, b) => order[a.level] - order[b.level]);
}

/** Could one of the airline's aircraft fly this request at all (size and kind)? Others aren't worth a to-do (2026-12-28). */
function canServe(game: GameState, airline: Airline, x: CharterTender): boolean {
  if (x.kind === 'block' || x.kind === 'cargoBlock' || x.kind === 'cmi') return true;
  return Object.values(game.aircraft).some((a) => {
    if (a.airlineId !== airline.id || (a.status !== 'active' && a.deliveryAt > x.from)) return false;
    const type = getAircraftType(a.typeId);
    if ((x.kind === 'cargoAcmi') !== isFreighter(type) || a.seats < x.seats) return false;
    // A wet lease takes the whole aircraft: only one without work.
    if (x.kind === 'acmi' || x.kind === 'cargoAcmi') return !!x.wide === (type.category === 'widebody') && !pairsOfAircraft(game, a.id).length;
    return true;
  });
}

/** Earning money over the last eight weeks of flying, every aircraft busy, and cash for a quarter year of costs. */
export function readyToGrow(game: GameState, airline: Airline): boolean {
  if (airline.crisis?.plan || airline.bankruptAt || weeksFlown(game, airline.id) < RAMP_WEEKS) return false;
  const weeks = game.finance[airline.id]!.history.slice(-RAMP_WEEKS);
  const costs = weeks.reduce((n, w) => n + pnlCosts(w.lines), 0);
  if (weeks.reduce((n, w) => n + w.lines.revenue, 0) <= costs || airline.cash.amount < (costs / weeks.length) * 13) return false;
  const fleet = Object.values(game.aircraft).filter((a) => a.airlineId === airline.id);
  // One on its way is growth already.
  // (An order for years ahead isn't: 2026-12-28.)
  if (!fleet.length || fleet.some((a) => a.status !== 'active' && a.deliveryAt - game.time < 270 * DAY)) return false;
  const flying = fleet.filter((a) => a.status === 'active');
  const used = flying.reduce((n, a) => n + aircraftHours(game, a.id), 0);
  const all = flying.reduce((n, a) => n + WEEKLY_AVAILABLE_HOURS[getAircraftType(a.typeId).category], 0);
  return used >= all * 0.7;
}

/** Today's (else yesterday's) flights: how many, how punctual, delayed, cancelled; aircraft on the ground. */
export function operationSummary(game: GameState, airline: Airline) {
  // Turn-based games (2026-12-19): the last seven days, since a week passes between looks.
  if (game.options.timeMode === 'weekly') {
    const w = weekOps(game, airline.id);
    const fleet = Object.values(game.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'active');
    return {
      week: true,
      flights: w?.planned ?? 0,
      delayed: w?.delayed ?? 0,
      cancelled: w?.cancelled ?? 0,
      diverted: w?.diverted ?? 0,
      onTime: w && w.flown ? w.onTime / w.flown : null,
      grounded: fleet.filter((a) => grounded(a, game.time)).length,
    };
  }
  const today = (game.ops?.flights ?? []).filter((f) => f.airlineId === airline.id);
  const prev = (game.ops?.prev ?? []).filter((f) => f.airlineId === airline.id && f.status !== 'cancelled');
  const yesterdayOnTime = prev.length ? prev.filter((f) => f.status === 'ok' && f.arrDelay <= ON_TIME_MIN).length / prev.length : null;
  const fleet = Object.values(game.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'active');
  return {
    flights: today.length,
    delayed: today.filter((f) => f.status !== 'cancelled' && f.depDelay > ON_TIME_MIN).length,
    cancelled: today.filter((f) => f.status === 'cancelled').length,
    diverted: today.filter((f) => f.status === 'diverted').length,
    week: false,
    onTime: yesterdayOnTime,
    grounded: fleet.filter((a) => grounded(a, game.time)).length,
  };
}

/** Last week's best and weakest routes, and the fullest and emptiest. */
export function networkSummary(game: GameState, world: EngineWorld | null, airline: Airline) {
  const week = lastWeek(game, airline);
  const rows = Object.entries(week?.routes ?? {})
    .map(([id, r]: [string, RouteStats]) => ({ id, route: game.routes[id], r }))
    .filter((x) => x.route && x.r.seats > 0);
  const name = (x: (typeof rows)[number]) => routeCode(world, x.route!);
  const byResult = [...rows].sort((a, b) => b.r.revenue - b.r.directCosts - (a.r.revenue - a.r.directCosts));
  const loadOf = (x: (typeof rows)[number]) => Math.min(1, x.r.pax / x.r.seats);
  const byLoad = [...rows].sort((a, b) => loadOf(b) - loadOf(a));
  const pick = (x: (typeof rows)[number] | undefined, value: number) => (x ? { name: name(x), id: x.id, value } : null);
  return {
    routes: Object.values(game.routes).filter((r) => r.airlineId === airline.id).length,
    best: pick(byResult[0], byResult[0] ? byResult[0].r.revenue - byResult[0].r.directCosts : 0),
    worst: pick(byResult.at(-1), byResult.at(-1) ? byResult.at(-1)!.r.revenue - byResult.at(-1)!.r.directCosts : 0),
    fullest: pick(byLoad[0], byLoad[0] ? loadOf(byLoad[0]) : 0),
    emptiest: pick(byLoad.at(-1), byLoad.at(-1) ? loadOf(byLoad.at(-1)!) : 0),
  };
}

/** Aircraft flying, idle, arriving soon; crews employed and in training. */
export function fleetSummary(game: GameState, airline: Airline) {
  const fleet = Object.values(game.aircraft).filter((a) => a.airlineId === airline.id);
  const active = fleet.filter((a) => a.status === 'active');
  const stations = Object.values(airline.crew?.stations ?? {});
  return {
    active: active.length,
    idle: active.filter((a) => !pairsOfAircraft(game, a.id).length && !acmiContractOf(game, a.id) && !a.spare && !a.plan?.destinations?.length).length,
    // Here, with routes that open as soon as their crews are ready (2026-12-28: they were called idle).
    waiting: active.filter((a) => !pairsOfAircraft(game, a.id).length && !!a.plan?.destinations?.length).length,
    arriving: fleet.filter((a) => a.status === 'delivering' && a.deliveryAt - game.time < 30 * DAY).length,
    ordered: fleet.filter((a) => a.status !== 'active' && !(a.status === 'delivering' && a.deliveryAt - game.time < 30 * DAY)).length,
    pilots: stations.reduce((n, s) => n + Object.values(s.pilots).reduce((m, p) => m + p.captains + p.firstOfficers, 0), 0),
    cabin: stations.reduce((n, s) => n + s.cabin, 0),
    training: stations.reduce((n, s) => n + s.pipeline.reduce((m, b) => m + b.count, 0), 0),
  };
}

/** Last week's money: result, margin, change against the week before, load factor. */
export function moneySummary(game: GameState, airline: Airline) {
  const hist = game.finance[airline.id]?.history ?? [];
  const w = hist.at(-1);
  const p = hist.at(-2);
  const res = (x: typeof w) => (x ? x.lines.revenue - pnlCosts(x.lines) : null);
  const routes = Object.values(w?.routes ?? {});
  const seats = routes.reduce((n, r) => n + r.seats, 0);
  const before = Object.values(p?.routes ?? {});
  const seatsBefore = before.reduce((n, r) => n + r.seats, 0);
  return {
    previousLoad: seatsBefore > 0 ? before.reduce((n, r) => n + r.pax, 0) / seatsBefore : null,
    cash: airline.cash,
    result: res(w),
    previous: res(p),
    margin: w && w.lines.revenue > 0 ? res(w)! / w.lines.revenue : null,
    load: seats > 0 ? routes.reduce((n, r) => n + r.pax, 0) / seats : null,
  };
}
