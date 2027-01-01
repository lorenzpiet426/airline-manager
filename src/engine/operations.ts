// Daily operations and accounting: every day at 00:00 UTC each route earns its ticket revenue and
// pays its costs, crews are paid and lease costs accrue. Monday closes last week's profit-and-loss report.
import { safetyDailyStep } from './safety';
import { directedCosts, directionsDailyStep } from './directions';
import { onboardDepreciationPerDay, onboardFeesPerDayUsd } from './onboard';
import { groundingsDailyStep } from './groundings';
import { cabinLookDailyStep } from './cabinLook';
import { cateringDailyStep } from './catering';
import { crewServiceDailyStep, trainingPerDayUsd } from './crewService';
import { cabinNeeded, cabinYearUsd } from './crews';
import { cabinProgrammesDailyStep } from './cabinProgramme';
import { programmesDailyStep } from './programmes';
import { upgradeDepreciationPerDay, upgradesDailyStep } from './upgrades';
import { addReceived, incentivesDailyStep } from './incentives';
import { addTraffic, airportTalksDailyStep } from './airportTalks';
import { achievementsDailyStep } from './achievements';
import { awardsDailyStep } from './rankings';
import { goalDailyStep } from './scenarios';
import { taxMonthEnd } from './hardcore';
import { noiseDailyStep } from './noise';
import { bookClimate, climateDailyStep, climateOf } from './climate';
import { rightsDailyStep } from './trafficRights';
import { groupDailyStep, groupExtra } from './group';
import { startupDailyStep } from './fleetPlanning';
import { businessDailyStep, modelContext, overheadFactor } from './businessModel';
import { crisisDailyStep, crisisOverhead } from './crisis';
import { ensureSlots, isSeasonStart, recordSlotUse, seasonChange, slotUse } from './slots';
import { airportWorksDailyStep, stakesPerDay } from './airportWorks';
import { facilitiesDailyStep, facilitiesPerDay } from './facilities';
import { gatesDailyStep, gatesSeasonStep, pierDepreciationPerDay } from './gates';
import { ensureHubFacilities, gateRentPerDayUsd, groundContext, loungeRunPerDayUsd } from './hub';
import { baseRunPerDayUsd, stationOf } from './bases';
import { crewDailyStep, crewPayPerDayUsd, ensureCrew } from './crews';
import { ensureLabour, labourDailyStep } from './unions';
import { ensureMgmt, managersDailyStep } from './managers';
import { datesDailyStep, extraCrewUsd } from './dateFlights';
import { seasonPlanDailyStep } from './seasonPlan';
import { opsDailyStep } from './delays';
import { applyBookings, bookingsDailyStep } from './bookings';
import { loyaltyPull, loyaltyWeeklyStep } from './loyalty';
import { marketingDailyStep } from './marketing';
import { holidaysDailyStep } from './holidays';
import { leaseOutDailyStep, leaseOutPerDay } from './leaseOut';
import { trainingDailyStep, trainingPerDay } from './training';
import { cardsDailyStep, cardsWeeklyStep } from './cards';
import { rivalAdsDailyStep } from './rivalAds';
import { debtDailyStep } from './debt';
import { hedgingDailyStep } from './hedging';
import { fundamentalValue, sharesDailyStep } from './shares';
import { investmentsDailyStep } from './investments';
import { alliancesDailyStep } from './alliances';
import { plannedTimetablesDailyStep } from './networkPlanning';
import { boardDailyStep } from './board';
import { legacyPerDayEur } from '../data/jobs';
import { budgetDailyStep } from './budget';
import { businessPlanDailyStep } from './businessPlan';
import { dealsDailyStep } from './deals';
import { auctionsDailyStep } from './auctions';
import { auctionHire } from './commands';
import { quarterDailyStep } from './quarterReport';
import { charterDailyStep } from './charter';
import { addCargo, freighterWeek } from './cargo';
import { conversionDailyStep } from './conversion';
import { winterDailyStep } from './winter';
import { CHARTER } from '../data/charter';
import { routeTransfers } from './transfers';
import { addMix, emptyMix, scaledMix } from './travellerMix';
import { bookClosures } from './closures';
import { conditionsOf, worldDailyStep } from './worldEvents';
import { currencyChangeStep } from './books';
import { moveFromClosedAirports } from './airportMoves';
import { getAircraftType } from '../data/aircraft';
import { aiDailyStep } from './ai';
import { rivalFleetsDailyStep } from './rivalFleets';
import { rivalPunctualityStep } from './rivalLimits';
import { postMessage } from './core';
import { fleetComplexityPerDayUsd } from './fleetMix';
import { crewCostPerDayUsd, overheadPerDayUsd, routeWeek, totalCosts, type ClassResult, type RoutePlan } from './economics';
import { pairsOfRoute, plannedFlights } from './schedule';
import { dayBit } from './timetable';
import { mergePnl, newPeriod, type PnlPeriod } from './finance';
import type { FxRates } from './money';
import { MAX_PNL_WEEKS, pnlCosts, type AirlineFinance, type CabinClass, type GameState, type OpsFlight, type Route, type RouteStats } from './state';
import { addExperience, closeReputationWeek } from './reputation';
import { dailyDepreciation, dailyFleetStep } from './fleet';
import { maintenanceDailyStep } from './maintenance';
import { daysInMonth, MINUTES_PER_DAY, startOfDay, startOfMonth, startOfWeek, toDate, utcOffsetMin, weekdayOf, type SimTime } from './time';
import type { Airport } from '../data/types';
import type { EngineWorld } from './world';

/** New routes start with 60 % of their passengers and reach 100 % after 8 weeks of flying. */
export const rampUp = (firstFlight: SimTime, now: SimTime): number =>
  Math.min(1, 0.6 + (0.4 * Math.max(0, now - firstFlight)) / (56 * MINUTES_PER_DAY));

export function newFinance(now: SimTime): AirlineFinance {
  return { week: newPeriod(startOfWeek(now)), history: [], month: newPeriod(startOfMonth(now)), months: [] };
}

/** The plan the economics model needs for an existing route: its timetable (aircraft already flying only). */
export function planFor(state: GameState, world: EngineWorld, route: Route, now = state.time, includeDelivering = false): RoutePlan | null {
  const flights = plannedFlights(state, world, route, now, includeDelivering);
  if (!flights.length) return null;
  // A route planned before its aircraft arrives starts its ramp-up with the first flight.
  const firstDelivery = Math.min(...pairsOfRoute(state, route.id).map((p) => state.aircraft[p.aircraftId]?.deliveryAt ?? Infinity));
  return {
    type: flights[0]!.type,
    seats: flights[0]!.seats,
    cabin: flights[0]!.cabin,
    frequency: route.frequency,
    fareFactor: route.fareFactor,
    classFares: route.classFares,
    ageYears: flights[0]!.ageYears,
    rampUp: rampUp(Math.max(route.openedAt, Number.isFinite(firstDelivery) ? firstDelivery : route.openedAt), now),
    flights,
  };
}

const usdTo = (fx: FxRates, currency: string) => (fx[currency] ?? 1) / (fx.USD ?? 1);

/** Copies each flight's passengers, revenue and costs (book currency) to its record of the day. */
function recordFlightEcon(ops: Map<string, OpsFlight[]>, week: ReturnType<typeof routeWeek>, k: number, day: SimTime, ends: [Airport, Airport]): void {
  week.timetable.forEach((f, i) => {
    const r = week.byFlight[i];
    if (!r || !r.flights || !f.key) return;
    // The operation that departed on this day: its UTC departure is the local time minus the airport's offset.
    const from = ends[f.dir];
    const expected = startOfDay(day) + f.dep - utcOffsetMin(from.tz, day);
    const o = (ops.get(f.key) ?? []).find((x) => Math.abs(x.dep - expected) < 6 * 60);
    if (!o) return;
    o.econ = {
      seats: r.seats,
      pax: r.pax,
      transfer: r.transferPax,
      revenue: r.revenue * k,
      classes: Object.fromEntries(Object.entries(r.classes).map(([c, x]) => [c, { seats: x.seats, pax: x.pax, revenue: x.revenue * k }])),
      costs: Object.fromEntries(Object.entries(r.costs).map(([c, x]) => [c, x * k])),
      ...(r.bookings ? { buckets: r.bookings.sold, curve: r.bookings.curve } : {}),
      ...(r.cargo ? { cargo: { tonnes: r.cargo.tonnes, capacity: r.cargo.capacity, revenue: r.cargo.revenue * k } } : {}),
      ...(r.boarding ? { boarding: { ...r.boarding, cost: r.boarding.cost * k } } : {}),
      ...(r.mix ? { mix: scaledMix(r.mix, k) } : {}),
    };
  });
}

/** Called at 00:00 UTC every day: books the day that just ended, and closes the week on Mondays. */
export function dailyStep(state: GameState, world: EngineWorld): void {
  // Games from before slots and gates existed (Phases 7.2, 7.3): today's timetable keeps its slots and gates.
  ensureSlots(state, world);
  ensureHubFacilities(state, world);
  ensureCrew(state, world);
  ensureLabour(state, world);
  ensureMgmt(state, world);
  bookDay(state, world);
  // Historical games: the euro and re-based currencies arrive, closed airports hand over to their successors.
  currencyChangeStep(state);
  moveFromClosedAirports(state, world);
  // Payments to manufacturers, lease reminders and leases that end.
  dailyFleetStep(state, world);
  // Aircraft going into and coming out of the conversion shop (Phase 11.5b).
  conversionDailyStep(state);
  // Aircraft parked or sub-leased out for the winter: storage, rent, coming back (2026-12-12).
  winterDailyStep(state, world, conditionsOf(state, world).levels.costs);
  // Fleet groundings and engine inspections: aircraft off the line, manufacturers paying back (2026-12-13).
  groundingsDailyStep(state, world);
  programmesDailyStep(state, world);
  upgradesDailyStep(state);
  // Cabin programmes: approvals, first aircraft, one aircraft after the other (2026-12-26).
  cabinProgrammesDailyStep(state);
  // The caterer's contract, and the new look going through the fleet at night (2026-12-26).
  cateringDailyStep(state);
  cabinLookDailyStep(state);
  crewServiceDailyStep(state, (id, extras) => cabinNeeded(state, world, id, extras));
  // Airport incentives: answers to the airline's requests, contracts checked on Mondays (2026-12-13).
  incentivesDailyStep(state, world, startOfWeek(state.time) === state.time);
  // Better terms and growth deals (2026-12-27).
  airportTalksDailyStep(state, world);
  // Flight hours, checks, maintenance reserves, hangars and today's technical failures.
  maintenanceDailyStep(state, world);
  // Flights cancelled yesterday by closures and strikes (care for passengers), then today's fuel price and new events.
  bookClosures(state, world);
  worldDailyStep(state, world);
  // The real airlines review their networks (a share of them each day) and react to the player.
  rivalFleetsDailyStep(state, world);
  aiDailyStep(state, world);
  // Rivals' own campaigns, before the heads look at the week (2026-12-30).
  rivalAdsDailyStep(state, world);
  rivalPunctualityStep(state, world);
  // Crews start or leave, the HR department plans, yesterday's flights without crew are paid for (Phase 8.1).
  crewDailyStep(state, world);
  labourDailyStep(state, world);
  // Heads of department review, propose and decide (Phase 8.3).
  safetyDailyStep(state, world);
  managersDailyStep(state, world);
  // Start-up plans for airlines without aircraft; planned routes waiting for crews (fleet planning).
  startupDailyStep(state, world);
  // Tour operators' tenders, charter and ACMI contracts starting, flying and ending (Phase 11.4).
  charterDailyStep(state, world);
  // Extra flights and resting flights on single dates: still possible? (2026-12-23)
  datesDailyStep(state, world);
  // Yesterday's flights settled (delays, diversions, missed connections), today's played through (Phase 9.1).
  opsDailyStep(state, world);
  // Interest, repayments, insolvency (Phase 10.1).
  debtDailyStep(state);
  // Fuel and currency hedges: settlement, ladder, collateral (Phase 10.2).
  hedgingDailyStep(state, world);
  // Owners, share price, CEO pay (Phase 10.3).
  sharesDailyStep(state, world);
  // Other airlines' shares, takeover offers, subsidiaries, AI takeovers (Phase 10.5).
  investmentsDailyStep(state, world, (a) => fundamentalValue(state, a) / Math.max(1, a.equity?.shares ?? 1));
  // Alliance review, joining, fees, partners (Phase 11.1).
  alliancesDailyStep(state, world);
  // Timetable packages approved for a later day (the next season, network planning).
  // (First the old season's slots are settled: unused ones go back, before the new timetable takes its own.)
  if (isSeasonStart(state.time)) {
    seasonChange(state, world);
    gatesSeasonStep(state, world);
  }
  // Gate contracts that end, instalments and openings of own piers (2026-12-29).
  gatesDailyStep(state, world);
  facilitiesDailyStep(state, world);
  // Own simulators, cadet classes, pilot school (2026-12-31).
  trainingDailyStep(state, world);
  // Aircraft leased out to other airlines (2027-01-01).
  leaseOutDailyStep(state, world);
  // Airports plan, build and open new terminals and runways (2026-12-29).
  airportWorksDailyStep(state, world, (id) => slotUse(world, id, state.time, state));
  plannedTimetablesDailyStep(state, world);
  // The next season: slot deadline, answers, tickets on sale, first day (2026-12-23).
  seasonPlanDailyStep(state, world);
  // Business model lever changes taking effect (Phase 11.2).
  businessDailyStep(state);
  // Own subsidiaries: certificates arriving, the parent's support (Phase 11.3).
  groupDailyStep(state);
  // Traffic rights: governments answer designation applications (Phase 12.1).
  rightsDailyStep(state, world);
  climateDailyStep(state);
  noiseDailyStep(state, world);
  // Marketing campaigns: who has heard of them, what they cost (2026-12-30).
  marketingDailyStep(state, world);
  cardsDailyStep(state, world);
  // The own holiday company: yesterday's customers, hotels, guaranteed beds (2026-12-31).
  holidaysDailyStep(state, world);
  // Flights open for sale and today's bookings (Phase 9.3).
  bookingsDailyStep(state, world);
  if (startOfWeek(state.time) === state.time) {
    closeWeek(state);
    recordSlotUse(state, world);
    // Frequent-flyer programmes: members, points, award seats, costs (Phase 9.4).
    loyaltyWeeklyStep(state);
    // The bank's payment for the airline's credit card (2026-12-31).
    cardsWeeklyStep(state, world);
  }
  // A new IATA season: use it or lose it, and the slots asked for.
  if (startOfMonth(state.time) === state.time) {
    // Hardcore: corporate tax on the year's profit so far, booked into the month that just ended (Phase 12.4).
    taxMonthEnd(state, world);
    closeMonth(state);
  }
  // Quarterly and annual reports, the year's forecast and the market's reaction (2026-12-23, 2026-12-24).
  quarterDailyStep(state, world);
  // A crisis: the heads' early warning, aircraft parked under a plan (2026-12-25).
  crisisDailyStep(state, world);
  // The board: targets, confidence, a review with each report, dismissal (Phase 10.4).
  boardDailyStep(state, world);
  // Yearly goals and budgets of the heads of department (2026-12-23).
  budgetDailyStep(state, world);
  directionsDailyStep(state);
  // The business plan: measured each month, settled at its end (2026-12-27).
  businessPlanDailyStep(state, world);
  // Aircraft makers' offers and answers (2026-12-27).
  dealsDailyStep(state);
  // Used-aircraft auctions (2026-12-30).
  auctionsDailyStep(state, world, auctionHire(state, world));
  // Goal scenarios: medals at the deadline, the sandbox's money (Phase 13.1).
  goalDailyStep(state, world);
  // Industry awards each June (Phase 13.2).
  awardsDailyStep(state, world);
  // Achievements, checked on Mondays (Phase 13.3).
  achievementsDailyStep(state, world);
}

function bookDay(state: GameState, world: EngineWorld): void {
  const date = toDate(state.time - 1); // prices of the day that just ended
  const yesterday = conditionsOf(state, world, state.time - 1);
  const levels = yesterday.levels;
  const cashChange: Record<string, number> = {};
  // The day's figures per airline, added to the running week and month at the end.
  const days: Record<string, PnlPeriod> = {};
  const dayOf = (airlineId: string) => (days[airlineId] ??= newPeriod(state.time - MINUTES_PER_DAY));

  // The flights of the weekday that just ended, with that day's demand (Fridays are busier than Tuesdays).
  // Yesterday's flights as they went (Phase 9.1), to attach what each one carried and earned.
  // (Return legs after midnight belong to the day before's list, so both days are searched by departure time.)
  const opsByKey = new Map<string, OpsFlight[]>();
  for (const f of [...(state.ops?.prev ?? []), ...(state.ops?.flights ?? [])]) (opsByKey.get(`${f.pairId}:${f.dir}`) ?? opsByKey.set(`${f.pairId}:${f.dir}`, []).get(`${f.pairId}:${f.dir}`)!).push(f);
  const weekday = dayBit(weekdayOf(state.time - 1));
  for (const route of Object.values(state.routes)) {
    const airline = state.airlines[route.airlineId];
    const from = world.airportById.get(route.originId);
    const to = world.airportById.get(route.destinationId);
    const plan = airline && from && to ? planFor(state, world, route, state.time - 1) : null;
    if (!plan || !from || !to || !airline) continue;
    const rep = state.reputation[airline.id];
    // Charter flights (Phase 11.4): the tour operator fills the aircraft and pays the agreed price per round trip.
    const contract = route.charter ? state.charter?.contracts[route.charter] : undefined;
    if (route.charter) {
      if (!contract) continue;
      const week = routeWeek(world, from, to, plan, date, { days: weekday, checksSeparate: true, conditions: yesterday, charter: { loadFactor: CHARTER.loadFactor, perFlightUsd: contract.priceUsd / 2 } });
      bookRouteDay(state, airline.id, route, week, dayOf, cashChange, opsByKey, [from, to]);
      continue;
    }
    // Freighter routes (Phase 11.5b): the costs of flying, then the freight they carry.
    if (route.freight) {
      const week = freighterWeek(world, route, plan, date, { days: weekday, checksSeparate: true, conditions: yesterday });
      if (!week) continue;
      addCargo(state, world, airline, route, week, plan.flights ?? [], yesterday, state.time - 1);
      bookRouteDay(state, airline.id, route, week, dayOf, cashChange, opsByKey, [from, to]);
      continue;
    }
    const brand = rep ? { reputation: rep.score, awareness: rep.awareness } : undefined;
    const transfer = routeTransfers(world, state, route);
    const ground = groundContext(state, world, airline.id);
    const loyalty = loyaltyPull(state, airline);
    const model = modelContext(state, world, airline);
    const week = routeWeek(world, from, to, plan, date, { ai: state.ai, days: weekday, brand, checksSeparate: true, conditions: yesterday, transfer, ...groupExtra(state, world, airline.id, from.id, to.id), ...(ground ? { ground } : {}), ...(loyalty ? { loyalty } : {}), ...(model ? { model } : {}), ...climateOf(state, airline, world) });
    // The player's flights carried what was really booked (Phase 9.3).
    if (airline.controller === 'human') applyBookings(state, world, route, week, state.time - 1);
    // Freight in the holds of the player's flights (Phase 11.5).
    if (airline.controller === 'human') addCargo(state, world, airline, route, week, plan.flights ?? [], yesterday, state.time - 1);
    if (rep) addExperience(rep, week.experience);
    bookRouteDay(state, airline.id, route, week, dayOf, cashChange, opsByKey, [from, to]);
  }

  // Crews flying extra flights on their days off are paid overtime (2026-12-23).
  for (const [airlineId, usd] of extraCrewUsd(state, world, startOfDay(state.time - 1))) {
    const cost = usd * levels.costs * usdTo(state.fx, state.airlines[airlineId]!.currency);
    dayOf(airlineId).lines.crew += cost;
    cashChange[airlineId] = (cashChange[airlineId] ?? 0) - cost;
  }

  // Owned aircraft are written off day by day (also while being delivered or refitted).
  for (const aircraft of Object.values(state.aircraft)) {
    if (!aircraft.owned || !state.airlines[aircraft.airlineId]) continue;
    dayOf(aircraft.airlineId).lines.depreciation += dailyDepreciation(aircraft.owned, state.time - 1);
  }

  // Aircraft costs that don't depend on flying: crews are paid, the lease rent accrues
  // (the cash for the rent goes out on the 1st of the month, see advance.ts).
  for (const aircraft of Object.values(state.aircraft)) {
    if (aircraft.status !== 'active') continue;
    const airline = state.airlines[aircraft.airlineId];
    // Crews are paid at the wages of the country where the aircraft is stationed (hub or base, Phase 7.4).
    const station = airline && world.airportById.get(stationOf(airline, aircraft));
    if (!airline || !station) continue;
    const k = usdTo(state.fx, airline.currency);
    const day = dayOf(airline.id);
    // Airlines with their own crews (Phase 8.1) pay their staff below; the formula is for the others.
    const crew = airline.crew ? 0 : crewCostPerDayUsd(world, getAircraftType(aircraft.typeId), aircraft.seats, station.country, aircraft.cabin) * k * levels.costs;
    day.lines.crew += crew;
    if (aircraft.lease) day.lines.lease += (aircraft.lease.monthlyRent.amount * k) / daysInMonth(state.time - 1);
    // Refits were paid in cash; the accounts write them off day by day.
    const dep = aircraft.cabinDepreciation;
    if (dep && dep.until >= state.time) day.lines.depreciation += dep.perDay;
    // Onboard product (2026-12-13): Wi-Fi and entertainment fitted, written off; their fees against typical.
    day.lines.depreciation += onboardDepreciationPerDay(aircraft, state.time) + upgradeDepreciationPerDay(aircraft, state.time);
    const fees = aircraft.status === 'active' ? onboardFeesPerDayUsd(state, airline, aircraft) * k : 0;
    day.lines.service += fees;
    cashChange[airline.id] = (cashChange[airline.id] ?? 0) - crew - fees;
  }

  // Overheads: running the airline itself (head office, IT, marketing, insurance), from the day it is founded.
  for (const airline of Object.values(state.airlines)) {
    const hub = world.airportById.get(airline.hubId);
    if (!hub) continue;
    const active = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'active').length;
    // Running the bases (Phase 7.4) is part of the overheads.
    // A lean or minimal head office (business model, Phase 11.2) costs less.
    // Each aircraft family beyond the main one (spares, engineering, training; 2026-12-13).
    const overhead = (overheadPerDayUsd(world, hub.country, active) * levels.costs * overheadFactor(airline) * crisisOverhead(airline) + legacyPerDayEur(airline.realId) * levels.costs * ((state.fx.USD ?? 1) / (state.fx.EUR ?? 1)) + baseRunPerDayUsd(airline, state.time - 1) + fleetComplexityPerDayUsd(state, airline)) * usdTo(state.fx, airline.currency);
    dayOf(airline.id).lines.overhead += overhead;
    // Pilots and cabin crew employed (Phase 8.1), incl. those still in training.
    if (airline.crew) {
      const pay = crewPayPerDayUsd(state, world, airline) * levels.costs * usdTo(state.fx, airline.currency);
      dayOf(airline.id).lines.crew += pay;
      cashChange[airline.id] = (cashChange[airline.id] ?? 0) - pay;
    }
    // Gates rented at the hub and own lounges (Phase 7.3).
    const gates = gateRentPerDayUsd(airline, state.time - 1) * usdTo(state.fx, airline.currency);
    // Service training of the cabin crews against the usual (2026-12-26) goes with them.
    const training = airline.crewTraining ? trainingPerDayUsd(airline, cabinYearUsd(world, airline), state.time - 1) : 0;
    const lounges = (loungeRunPerDayUsd(airline, state.time - 1) + training) * usdTo(state.fx, airline.currency);
    // Own handling, cargo centre …: running them less what other airlines pay (2026-12-29).
    const own = facilitiesPerDay(state, world, airline);
    const work = own.handlingUsd * usdTo(state.fx, airline.currency);
    // The own training centre: its costs less the rent it saves and what others pay (2026-12-31).
    const school = trainingPerDay(state, world, airline);
    const centre = school.usd * usdTo(state.fx, airline.currency);
    dayOf(airline.id).lines.crew += centre;
    // Rent for aircraft leased out, their insurance and inspections, and their loss in value (2027-01-01).
    if (airline.leasedOut?.length) {
      const away = leaseOutPerDay(airline, state.time - 1);
      const k = usdTo(state.fx, airline.currency);
      const l = dayOf(airline.id).lines;
      l.rentals = (l.rentals ?? 0) + away.rentUsd * k;
      l.revenue += away.rentUsd * k;
      l.overhead += away.costUsd * k;
      l.depreciation += away.writeOff;
      cashChange[airline.id] = (cashChange[airline.id] ?? 0) + (away.rentUsd - away.costUsd) * k;
    }
    dayOf(airline.id).lines.handling += work;
    dayOf(airline.id).lines.depreciation += own.writeOff + school.writeOff;
    dayOf(airline.id).lines.airport += gates;
    dayOf(airline.id).lines.depreciation += pierDepreciationPerDay(airline, state.time - 1) + stakesPerDay(state, airline);
    dayOf(airline.id).lines.service += lounges;
    cashChange[airline.id] = (cashChange[airline.id] ?? 0) - overhead - gates - lounges - work - centre;
  }

  for (const [airlineId, day] of Object.entries(days)) {
    const fin = (state.finance[airlineId] ??= newFinance(state.time - MINUTES_PER_DAY));
    mergePnl(fin.week, day);
    mergePnl(fin.month, day);
  }

  for (const [airlineId, change] of Object.entries(cashChange)) {
    const airline = state.airlines[airlineId]!;
    const wasPositive = airline.cash.amount >= 0;
    airline.cash = { amount: airline.cash.amount + Math.round(change), currency: airline.currency };
    if (wasPositive && airline.cash.amount < 0) postMessage(state, { airlineId, kind: 'cashNegative', level: 'warning', params: {} });
  }
}

/** Adds a route's day (revenue, costs, statistics) to its airline's day and cash. */
function bookRouteDay(
  state: GameState,
  airlineId: string,
  route: Route,
  flown: ReturnType<typeof routeWeek>,
  dayOf: (airlineId: string) => PnlPeriod,
  cashChange: Record<string, number>,
  opsByKey: Map<string, OpsFlight[]>,
  ends: [Airport, Airport],
): void {
  // Maintenance and ground handling as those departments were told to run them (directions, 2026-12-24).
  const week = directedCosts(state.airlines[airlineId], flown);
  const k = usdTo(state.fx, state.airlines[airlineId]!.currency); // in book currency
  // Each flight's own result, for the flight pages (Phase 9.2).
  if (opsByKey.size) recordFlightEcon(opsByKey, week, k, state.time - 1, ends);
  const lines = dayOf(airlineId).lines;
  lines.revenue += week.revenue * k;
  if (week.ancillary) lines.ancillary = (lines.ancillary ?? 0) + week.ancillary * k;
  lines.fuel += week.costs.fuel * k;
  lines.maintenance += week.costs.maintenance * k;
  lines.airport += week.costs.airport * k;
  lines.handling += week.costs.handling * k;
  lines.navigation += week.costs.navigation * k;
  lines.distribution += week.costs.distribution * k;
  lines.service += week.costs.service * k;
  if (week.costs.climate) lines.climate = (lines.climate ?? 0) + week.costs.climate * k;
  if (week.climateDetail) bookClimate(state, airlineId, week.climateDetail, k);
  if (week.incentives) {
    const saved = Object.values(week.incentives).reduce((n, v) => n + v, 0);
    lines.incentives = (lines.incentives ?? 0) + saved * k;
    addReceived(state, airlineId, route.id, week.incentives);
  }
  addTraffic(state.airlines[airlineId]!, route, week.pax, week.charges);
  const stats: RouteStats = (dayOf(airlineId).routes[route.id] ??= { flights: 0, seats: 0, pax: 0, revenue: 0, directCosts: 0 });
  stats.flights += week.flights;
  stats.seats += week.seats;
  stats.pax += week.pax;
  stats.ask = (stats.ask ?? 0) + week.seats * route.distanceKm;
  stats.rpk = (stats.rpk ?? 0) + week.pax * route.distanceKm;
  stats.blockHours = (stats.blockHours ?? 0) + week.blockHours;
  stats.transfer = (stats.transfer ?? 0) + week.transferPax;
  stats.revenue += week.revenue * k;
  for (const r of week.byFlight) if (r.mix) addMix((stats.mix ??= emptyMix()), r.mix, k);
  for (const [cls, c] of Object.entries(week.byClass) as [CabinClass, ClassResult][]) {
    const sc = ((stats.classes ??= {})[cls] ??= { seats: 0, pax: 0, revenue: 0 });
    sc.seats += c.seats;
    sc.pax += c.pax;
    sc.revenue += c.revenue * k;
  }
  stats.directCosts += totalCosts(week.costs) * k;
  cashChange[airlineId] = (cashChange[airlineId] ?? 0) + (week.revenue - totalCosts(week.costs)) * k;
  if (week.cargo) {
    lines.cargo = (lines.cargo ?? 0) + week.cargo.revenue * k;
    stats.cargoT = (stats.cargoT ?? 0) + week.cargo.tonnes;
    stats.cargoCap = (stats.cargoCap ?? 0) + week.cargo.capacity;
    stats.cargoRevenue = (stats.cargoRevenue ?? 0) + week.cargo.revenue * k;
  }
  // Denied boarding and volunteers (2026-12-12): vouchers, compensation and care in the compensation line.
  if (week.boarding) {
    const b = week.boarding;
    if (b.cost > 0) {
      lines.disruption += b.cost * k;
      cashChange[airlineId] = (cashChange[airlineId] ?? 0) - b.cost * k;
    }
    stats.noShows = (stats.noShows ?? 0) + b.noShows;
    stats.upgrades = (stats.upgrades ?? 0) + b.upgrades;
    stats.volunteers = (stats.volunteers ?? 0) + b.volunteers;
    stats.denied = (stats.denied ?? 0) + b.denied;
  }
  const charter = route.charter ? week.revenue : (week.charter ?? 0);
  if (charter) lines.charter = (lines.charter ?? 0) + charter * k;
}

/** 1st of the month 00:00: file last month and start a new one. */
function closeMonth(state: GameState): void {
  for (const fin of Object.values(state.finance)) {
    if (fin.month.start >= state.time) continue;
    fin.months.push(fin.month);
    fin.month = newPeriod(state.time);
  }
}

/** Monday 00:00: file last week's report and start a new one. */
function closeWeek(state: GameState): void {
  for (const [airlineId, fin] of Object.entries(state.finance)) {
    if (fin.week.start >= state.time) continue;
    const airline = state.airlines[airlineId];
    fin.history.push(fin.week);
    if (fin.history.length > MAX_PNL_WEEKS) fin.history.splice(0, fin.history.length - MAX_PNL_WEEKS);
    const profit = fin.week.lines.revenue - pnlCosts(fin.week.lines);
    if (airline && (fin.week.lines.revenue > 0 || pnlCosts(fin.week.lines) > 0)) {
      postMessage(state, {
        airlineId,
        kind: 'weekReport',
        level: profit >= 0 ? 'normal' : 'caution',
        params: { profit: Math.round(profit), revenue: Math.round(fin.week.lines.revenue), currency: airline.currency },
      });
    }
    fin.week = newPeriod(state.time);
  }
  for (const rep of Object.values(state.reputation)) closeReputationWeek(rep, state.time - 7 * MINUTES_PER_DAY);
}
