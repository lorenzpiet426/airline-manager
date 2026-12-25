// Managers working together (2026-12-08). Every proposal is looked at by the other heads of department, each from their
// own side — network wants growth, revenue the fares and loads, fleet the aircraft and their cost, product the cabin, HR
// the crews, maintenance the checks and reliability, operations the spare aircraft and punctuality — and they say
// whether they support it or have concerns, and why. They may be wrong: a head misjudges more often the lower their
// skill. Once a month the heads meet: each brings the most pressing matter of their department, and the report lists
// what is planned for the coming months and what waits for the CEO.
import { traitsOf } from './careers';
import { isCargoKind } from './charter';
import { cargoChannel } from './cargo';
import { getAircraftType } from '../data/aircraft';
import { JUDGEMENT_NOISE, type Department } from '../data/managers';
import { ratingFamily } from '../data/crews';
import { stationOf } from './bases';
import type { Command } from './commands';
import { crewShortWithin, crewShortages, pilotsForOneMore } from './crews';
import { roundTripHours, WEEKLY_AVAILABLE_HOURS } from './economics';
import { distanceKm } from './geo';
import { dayCount } from './timetable';
import { layoutStatus } from './layouts';
import { dueOf } from './maintenance';
import { headsOf } from './managers';
import { TREASURY } from '../data/managers';
import { cashAfter, cashMonths, monthlyCash } from './treasury';
import { aircraftHours, futureTimetables, pairsOfAircraft } from './schedule';
import { seasonCode } from './seasonPlan';
import type { Airline, GameState, Manager, MeetingItem, MeetingReport, Opinion, PackagePart } from './state';
import { MINUTES_PER_DAY, type SimTime } from './time';
import type { EngineWorld } from './world';

const DAY = MINUTES_PER_DAY;
const MAX_MEETINGS = 6;

/** A stable number in [0, 1) for a head's judgement of a proposal (doesn't touch the game's other random numbers). */
function h01(text: string): number {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** Last weeks' load factor and weekly result (book currency) of a route, null without data. */
function recent(state: GameState, airline: Airline, routeId: string, weeks = 4): { lf: number; result: number; transfer: number } | null {
  const rows = (state.finance[airline.id]?.history.slice(-weeks) ?? []).map((w) => w.routes[routeId]).filter((x): x is NonNullable<typeof x> => !!x);
  if (!rows.length) return null;
  const seats = rows.reduce((n, r) => n + r.seats, 0);
  const pax = rows.reduce((n, r) => n + r.pax, 0);
  // Not flown lately (a seasonal route resting): nothing to judge.
  if (!seats) return null;
  return { lf: seats ? pax / seats : 0, result: rows.reduce((n, r) => n + r.revenue - r.directCosts, 0) / rows.length, transfer: pax ? rows.reduce((n, r) => n + (r.transfer ?? 0), 0) / pax : 0 };
}

type Raw = { stance: Opinion['stance']; reason: string; params?: Record<string, string | number> };

/** What one department thinks of a command (null: nothing to say). */
function view(state: GameState, world: EngineWorld, airline: Airline, dept: Department, c: Command): Raw | null {
  const p = (c as { payload?: Record<string, unknown> }).payload ?? {};
  const aircraftId = (p.aircraftId as string | undefined) || (Array.isArray(p.flights) ? (p.flights[0] as { aircraftId?: string } | undefined)?.aircraftId : undefined);
  const a = aircraftId ? state.aircraft[aircraftId] : undefined;
  const routeId = p.routeId as string | undefined;
  const route = routeId ? state.routes[routeId] : undefined;
  switch (dept) {
    case 'safety': {
      const typeId = (p.typeId as string | undefined) ?? state.market.offers.find((o) => o.id === p.offerId)?.typeId ?? state.market.sales.find((o) => o.id === p.offerId)?.typeId;
      const taking = c.type === 'AcquireAircraft' || c.type === 'LeaseAircraft' || c.type === 'BuyAircraft' || c.type === 'OrderFleet' || c.type === 'OrderAircraft';
      if (taking && typeId && !Object.values(state.aircraft).some((x) => x.airlineId === airline.id && ratingFamily(x.typeId) === ratingFamily(typeId))) return { stance: 'concern', reason: 'safetyNewType' };
      if ((taking || c.type === 'OpenBase') && airline.safety?.findings) return { stance: 'concern', reason: 'safetyFindings', params: { count: airline.safety.findings.count } };
      if (c.type === 'SafetyMeasure' || c.type === 'SetStandby') return { stance: 'support', reason: 'safetyBetter' };
      if (c.type === 'SwitchModel' && ['lowcost', 'ultralowcost'].includes(String(p.model))) return { stance: 'concern', reason: 'safetyHurry' };
      return null;
    }
    case 'hr':
      if (c.type === 'StartCrisisPlan') return p.level === 'drastic' ? { stance: 'concern', reason: 'crisisPeople' } : { stance: 'support', reason: 'crisisJobs' };
      return c.type === 'SwitchModel' ? { stance: 'concern', reason: 'modelPay' } : null;
    case 'flightops': {
      if (c.type === 'OpenRoute' || c.type === 'UpdateTimetable' || c.type === 'UpdateRoute') {
        const short = crewShortWithin(state, world, airline.id, 0);
        if (short > 0) return { stance: 'concern', reason: 'crewsShort', params: { count: short } };
        // The aircraft's family at its base: pilots for the aircraft flying now plus this one (≈ 10 per narrow-body,
        // 16 per wide-body flown every day).
        if (a && airline.crew) {
          const family = ratingFamily(a.typeId);
          const station = stationOf(airline, a);
          const have = Object.entries(airline.crew.stations[station]?.pilots ?? {}).filter(([f]) => f === family).reduce((n, [, x]) => n + x.captains + x.firstOfficers, 0);
          const per = getAircraftType(a.typeId).category === 'widebody' ? 16 : 10;
          const flying = Object.values(state.aircraft).filter((x) => x.airlineId === airline.id && x.id !== a.id && ratingFamily(x.typeId) === family && stationOf(airline, x) === station && pairsOfAircraft(state, x.id).length).length;
          const need = (flying + 1) * per;
          if (have < need) return { stance: 'concern', reason: 'crewsShort', params: { count: need - have } };
        }
        return { stance: 'support', reason: 'crewsReady' };
      }
      if (c.type === 'AcquireAircraft' || c.type === 'LeaseAircraft' || c.type === 'BuyAircraft' || c.type === 'OrderAircraft' || c.type === 'OrderFleet') {
        const typeId = (p.typeId as string | undefined) ?? state.market.offers.find((o) => o.id === p.offerId)?.typeId ?? state.market.sales.find((o) => o.id === p.offerId)?.typeId;
        if (!typeId) return null;
        // The same count as the plan's HR part (2026-12-09): a new family, more pilots of a known one, or enough.
        const plan = p.plan as { station?: string; replaces?: string } | undefined;
        const replaces = plan?.replaces ? state.aircraft[plan.replaces]?.typeId : undefined;
        const { family, have, needed } = pilotsForOneMore(state, airline, typeId, plan?.station ?? airline.hubId, replaces);
        if (!needed) return { stance: 'support', reason: 'sameFamily', params: { family } };
        return have ? { stance: 'concern', reason: 'morePilots', params: { family, count: needed } } : { stance: 'concern', reason: 'newFamily', params: { family } };
      }
      return null;
    }
    case 'finance': {
      // The treasury (2026-12-13): what big spending leaves in the bank, in months of costs.
      const spending = ['AcquireAircraft', 'BuyAircraft', 'OrderAircraft', 'OrderFleet', 'ConvertAircraft', 'OpenBase', 'BuildLounge', 'BuildHangar', 'FoundSubsidiary', 'StartupPlan', 'ApplyPlan', 'ExerciseOption'];
      if (!spending.includes(c.type)) return null;
      const { costs } = monthlyCash(state, airline);
      if (costs <= 0) return null;
      const after = cashAfter(state, world, airline, c);
      if (after === null) return null;
      const months = Math.round((after / costs) * 10) / 10;
      if (months < TREASURY.low / 2) return { stance: 'against', reason: 'cashTooLow', params: { months } };
      if (months < TREASURY.low) return { stance: 'concern', reason: 'cashLow', params: { months } };
      return { stance: 'support', reason: 'cashFine', params: { months } };
    }
    case 'operations': {
      if (a && (c.type === 'OpenRoute' || c.type === 'UpdateTimetable')) {
        // Its hours now plus the new flights (a new route's distance from the airports).
        const type = getAircraftType(a.typeId);
        let extra = 0;
        if (c.type === 'OpenRoute') {
          const from = world.airportById.get((p.originId as string | undefined) || airline.hubId);
          const to = world.airportById.get(p.destinationId as string);
          if (from && to) for (const f of (p.flights as { aircraftId: string; days: number }[] | undefined) ?? []) if (f.aircraftId === a.id) extra += roundTripHours(type, distanceKm(from, to)) * dayCount(f.days);
        }
        const used = (aircraftHours(state, a.id) + extra) / WEEKLY_AVAILABLE_HOURS[type.category];
        if (used > 0.85) return { stance: 'concern', reason: 'tightRotation', params: { registration: a.registration, share: Math.round(used * 100) } };
        return null;
      }
      if (c.type === 'AssignLayout' && p.when === 'now' && a) {
        const spare = Object.values(state.aircraft).some((x) => x.airlineId === airline.id && x.spare && x.typeId === a.typeId && stationOf(airline, x) === stationOf(airline, a));
        return spare ? { stance: 'support', reason: 'spareCovers' } : { stance: 'concern', reason: 'noSpare', params: { registration: a.registration } };
      }
      return null;
    }
    case 'maintenance': {
      if (a && (c.type === 'OpenRoute' || c.type === 'UpdateTimetable' || c.type === 'AssignLayout')) {
        const due = dueOf(state, world, a);
        if (due && due.next.due - state.time < 45 * DAY) {
          return c.type === 'AssignLayout' && p.when === 'atCheck' ? { stance: 'support', reason: 'withCheck' } : { stance: 'concern', reason: 'checkSoon', params: { registration: a.registration, check: due.next.kind } };
        }
        return null;
      }
      if (c.type === 'BuyAircraft') {
        const sale = state.market.sales.find((o) => o.id === p.offerId);
        if (sale && new Date(Date.UTC(1950, 0, 1) + state.time * 60_000).getUTCFullYear() - sale.builtYear > 18) return { stance: 'concern', reason: 'oldAircraft', params: { age: new Date(Date.UTC(1950, 0, 1) + state.time * 60_000).getUTCFullYear() - sale.builtYear } };
        return null;
      }
      return null;
    }
    case 'revenue': {
      if (c.type === 'CloseRoute' && route) {
        const r = recent(state, airline, route.id);
        if (r && r.transfer > 0.2) return { stance: 'against', reason: 'feedsConnections', params: { share: Math.round(r.transfer * 100) } };
        return { stance: 'support', reason: 'cutLoss' };
      }
      if ((c.type === 'UpdateRoute' || c.type === 'UpdateTimetable') && route) {
        const r = recent(state, airline, route.id);
        if (r && r.lf < 0.6) return { stance: 'concern', reason: 'lowLoad', params: { lf: Math.round(r.lf * 100) } };
        if (r && r.lf > 0.85) return { stance: 'support', reason: 'fullFlights', params: { lf: Math.round(r.lf * 100) } };
        return null;
      }
      if (c.type === 'AssignLayout' || c.type === 'SetLayout') return { stance: 'support', reason: 'productSells' };
      return null;
    }
    case 'network': {
      if (c.type === 'StartCrisisPlan') return Number(p.cut) > 0.1 * Object.values(state.routes).filter((x) => x.airlineId === airline.id && !x.charter && !x.freight).reduce((n, x) => n + x.frequency, 0) ? { stance: 'concern', reason: 'crisisConnections' } : null;
      if (c.type === 'SetFares' && route) {
        const r = recent(state, airline, route.id);
        const mult = (p.fareFactor as number | undefined) ?? route.fareFactor;
        if (mult < route.fareFactor - 0.04) return { stance: 'concern', reason: 'priceWar' };
        if (r && r.transfer > 0.25 && mult > route.fareFactor + 0.04) return { stance: 'concern', reason: 'transfersPrice', params: { share: Math.round(r.transfer * 100) } };
        return null;
      }
      if (c.type === 'AcquireAircraft' || c.type === 'OrderFleet') return { stance: 'support', reason: 'growth' };
      if (c.type === 'SwitchModel') return { stance: 'concern', reason: 'modelNetwork' };
      return null;
    }
    case 'fleet': {
      if (a && (c.type === 'OpenRoute' || c.type === 'UpdateTimetable') && a.lease && a.lease.endAt - state.time < 180 * DAY) {
        return { stance: 'concern', reason: 'leaseEnding', params: { registration: a.registration } };
      }
      if (c.type === 'OpenRoute' && a && !pairsOfAircraft(state, a.id).length) return { stance: 'support', reason: 'usesIdle', params: { registration: a.registration } };
      return null;
    }
    case 'product': {
      if (c.type === 'AcquireAircraft' || c.type === 'LeaseAircraft' || c.type === 'BuyAircraft') {
        return { stance: 'concern', reason: 'cabinOnArrival' };
      }
      if (c.type === 'SwitchModel') return { stance: 'concern', reason: 'modelProduct' };
      if (a && c.type === 'OpenRoute' && layoutStatus(airline, a) !== 'standard' && (airline.layouts?.length ?? 0) > 0) return { stance: 'concern', reason: 'nonStandard', params: { registration: a.registration } };
      return null;
    }
  }
  return null;
}

/** The other heads' opinions on a proposal's command (each may misjudge: the worse the head, the more often). */
export function opinionsOn(state: GameState, world: EngineWorld, airline: Airline, from: Department, c: Command, key: string): Opinion[] {
  const heads = headsOf(state, airline);
  const out: Opinion[] = [];
  for (const [dept, m] of Object.entries(heads) as [Department, Manager | undefined][]) {
    if (!m || dept === from) continue;
    // A joint plan: the department's view of its steps (the most critical one counts).
    const steps = c.type === 'ApplyPlan' ? c.payload.commands : [c];
    const rank = { against: 0, concern: 1, support: 2 } as const;
    const raw = steps.map((x) => view(state, world, airline, dept, x)).filter((x): x is Raw => !!x).sort((x, y) => rank[x.stance] - rank[y.stance])[0] ?? null;
    if (!raw) continue;
    // A misjudgement: support where there is reason for concern, or the other way round.
    const wrong = h01(`${m.id}|${key}`) < JUDGEMENT_NOISE[Math.min(5, Math.max(1, m.skill)) - 1]! * (traitsOf(m).style === 'thorough' ? 0.3 : 0.5);
    const stance: Opinion['stance'] = wrong ? (raw.stance === 'support' ? 'concern' : 'support') : raw.stance;
    out.push({ dept, name: m.name, skill: m.skill, stance, reason: raw.reason, ...(raw.params ? { params: raw.params } : {}), ...(wrong ? { misjudged: true } : {}) });
  }
  return out;
}

// ─── The monthly meeting ─────────────────────────────────────────────────────────

/** Each department's most pressing matter (or that nobody leads it). */
function items(state: GameState, world: EngineWorld, airline: Airline): MeetingItem[] {
  const heads = headsOf(state, airline);
  const fleet = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id);
  const routes = Object.values(state.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight);
  const out: MeetingItem[] = [];
  const add = (dept: Department, key: string, level: MeetingItem['level'], params: Record<string, string | number> = {}) => out.push({ dept, key, level, params, ...(heads[dept] ? { name: heads[dept]!.name } : {}) });
  const code = (id: string) => world.airportById.get(id)?.iata ?? id;
  // Network: the route losing most, or idle aircraft.
  const results = routes.map((r) => ({ r, x: recent(state, airline, r.id) })).filter((x) => x.x);
  const worst = results.sort((x, y) => x.x!.result - y.x!.result)[0];
  const idle = fleet.filter((a) => a.status === 'active' && !a.spare && !pairsOfAircraft(state, a.id).length).length;
  if (!heads.network) add('network', 'noHead', 'info');
  else if (idle) add('network', 'idle', 'caution', { count: idle });
  else if (worst && worst.x!.result < 0) add('network', 'losingRoute', 'caution', { route: `${code(worst.r.originId)}–${code(worst.r.destinationId)}`, amount: Math.round(-worst.x!.result), currency: airline.currency });
  else add('network', routes.length ? 'fine' : 'noRoutes', 'normal', { routes: routes.length });
  // Revenue: the emptiest and the fullest route.
  const byLf = results.sort((x, y) => x.x!.lf - y.x!.lf);
  if (!heads.revenue) add('revenue', 'noHead', 'info');
  else if (byLf[0] && byLf[0].x!.lf < 0.6) add('revenue', 'lowLoad', 'caution', { route: `${code(byLf[0].r.originId)}–${code(byLf[0].r.destinationId)}`, lf: Math.round(byLf[0].x!.lf * 100) });
  else if (byLf.at(-1) && byLf.at(-1)!.x!.lf > 0.9) add('revenue', 'fullRoute', 'info', { route: `${code(byLf.at(-1)!.r.originId)}–${code(byLf.at(-1)!.r.destinationId)}`, lf: Math.round(byLf.at(-1)!.x!.lf * 100) });
  else add('revenue', 'fine', 'normal');
  // Fleet: leases ending within half a year, aircraft arriving.
  const ending = fleet.filter((a) => a.lease && a.lease.endAt > state.time && a.lease.endAt - state.time < 182 * DAY).length;
  const arriving = fleet.filter((a) => a.status === 'delivering' && a.deliveryAt - state.time < 90 * DAY).length;
  if (!heads.fleet) add('fleet', 'noHead', 'info');
  else if (ending) add('fleet', 'leasesEnding', 'caution', { count: ending });
  else add('fleet', 'arriving', 'normal', { count: arriving });
  // Product: aircraft not in a standard cabin.
  const nonStandard = fleet.filter((a) => a.status === 'active' && layoutStatus(airline, a) !== 'standard').length;
  if (!heads.product) add('product', 'noHead', 'info');
  else add('product', nonStandard ? 'nonStandard' : 'fine', nonStandard ? 'caution' : 'normal', { count: nonStandard });
  // Maintenance: heavy checks in the next two months.
  const checks = fleet.filter((a) => a.maint?.plan && a.maint.plan.start - state.time < 60 * DAY).length;
  if (!heads.maintenance) add('maintenance', 'noHead', 'info');
  else add('maintenance', 'checks', checks ? 'info' : 'normal', { count: checks });
  const last0 = state.finance[airline.id]?.months.at(-1);
  // Cargo: who sells the space, last month's belly load.
  const cargoT = Object.values(last0?.routes ?? {}).reduce((n, s) => n + (s.cargoT ?? 0), 0);
  const cargoCap = Object.values(last0?.routes ?? {}).reduce((n, s) => n + (s.cargoCap ?? 0), 0);
  const channel = cargoChannel(state, airline);
  if (!heads.cargo) add('cargo', channel.kind === 'group' ? 'noHeadGroup' : 'noHead', 'info', { name: channel.name });
  else if (cargoCap) add('cargo', 'load', cargoT / cargoCap < 0.15 ? 'caution' : 'normal', { share: Math.round((cargoT / cargoCap) * 100), tonnes: Math.round(cargoT) });
  else add('cargo', 'quiet', 'normal');
  // Charter and wet-lease sales (2026-12-13): open requests nobody has bid for, contracts flying or signed.
  const open = Object.values(state.charter?.tenders ?? {}).filter((t) => t.airlineId === airline.id && !t.bid && !isCargoKind(t.kind)).length;
  const contracts = Object.values(state.charter?.contracts ?? {}).filter((c) => c.airlineId === airline.id && !isCargoKind(c.kind) && (c.status === 'upcoming' || c.status === 'live')).length;
  if (!heads.charter) add('charter', 'noHead', 'info');
  else if (open) add('charter', 'open', 'info', { count: open });
  else if (contracts) add('charter', 'contracts', 'normal', { count: contracts });
  else add('charter', 'quiet', 'normal');
  // Operations: last month's punctuality.
  const last = last0;
  const flights = Object.values(last?.routes ?? {}).reduce((n, s) => n + (s.opsFlights ?? 0), 0);
  const onTime = Object.values(last?.routes ?? {}).reduce((n, s) => n + (s.onTime ?? 0), 0);
  if (!heads.operations) add('operations', 'noHead', 'info');
  else if (flights) add('operations', onTime / flights < 0.72 ? 'late' : 'punctual', onTime / flights < 0.72 ? 'caution' : 'normal', { share: Math.round((onTime / flights) * 100) });
  else add('operations', 'quiet', 'normal');
  // HR: crews short today, wage talks or strikes.
  const short = [...crewShortages(state, world, airline.id).values()].reduce((n, x) => n + Math.max(0, x), 0);
  const talks = Object.values(airline.labour ?? {}).filter((x) => x.talks).length;
  if (!airline.mgmt?.heads.flightops && !airline.mgmt?.shared?.flightops) add('flightops', heads.flightops ? 'hrCovers' : 'noHead', short > 0 ? 'warning' : 'info', { count: Math.round(short) });
  else if (short > 0) add('flightops', 'crewsShort', 'warning', { count: Math.round(short) });
  else add('flightops', 'fine', 'normal');
  if (!heads.hr) add('hr', 'noHead', 'info');
  else if (talks) add('hr', 'talks', 'caution', { count: talks });
  else add('hr', 'fine', 'normal');
  // Safety: open findings, else the level and last month's events.
  const sf = airline.safety;
  if (sf?.findings) add('safety', 'findings', sf.findings.due - state.time < 45 * DAY ? 'warning' : 'caution', { count: sf.findings.count });
  else if (!heads.safety) add('safety', 'noHead', 'info');
  else add('safety', 'level', (sf?.level ?? 70) < 60 ? 'caution' : 'normal', { level: Math.round(sf?.level ?? 70), count: (sf?.log ?? []).filter((x) => state.time - x.at < 31 * DAY).length });
  // Finance (2026-12-13): months of costs the cash covers.
  const months = cashMonths(state, airline);
  if (!heads.finance) add('finance', 'noHead', 'info');
  else if (months === null) add('finance', 'quiet', 'normal');
  else {
    const level = months < TREASURY.low / 2 ? 'warning' : months < TREASURY.low ? 'caution' : 'normal';
    add('finance', months < TREASURY.low ? 'cashLow' : 'cash', level, { months: Math.round(months * 10) / 10 });
  }
  return out;
}

/** What is planned for the next three months (aircraft arriving, heavy checks, timetables, charter contracts). */
export function plan(state: GameState, airline: Airline, days = 92): { at: SimTime; key: string; params: Record<string, string | number> }[] {
  const out: { at: SimTime; key: string; params: Record<string, string | number> }[] = [];
  const until = state.time + days * DAY;
  for (const a of Object.values(state.aircraft)) {
    if (a.airlineId !== airline.id) continue;
    if (a.status === 'delivering' && a.deliveryAt < until) out.push({ at: a.deliveryAt, key: 'arrival', params: { registration: a.registration, type: getAircraftType(a.typeId).name } });
    if (a.maint?.plan && a.maint.plan.start < until) out.push({ at: a.maint.plan.start, key: 'check', params: { registration: a.registration, check: a.maint.plan.kind } });
    if (a.lease && a.lease.endAt > state.time && a.lease.endAt < until) out.push({ at: a.lease.endAt, key: 'leaseEnd', params: { registration: a.registration } });
  }
  for (const t of futureTimetables(airline)) if (t.at < until) out.push({ at: t.at, key: 'timetable', params: { label: t.label || seasonCode(t.at), count: t.routes.length } });
  for (const c of Object.values(state.charter?.contracts ?? {})) if (c.airlineId === airline.id && c.status === 'upcoming' && c.from < until) out.push({ at: c.from, key: 'charter', params: { kind: c.kind } });
  return out.sort((x, y) => x.at - y.at).slice(0, 12);
}

/** On the 2nd of each month (after the month is filed): the management meeting. */
export function holdMeeting(state: GameState, world: EngineWorld, airline: Airline): MeetingReport | null {
  const mg = airline.mgmt;
  if (!mg) return null;
  const report: MeetingReport = { at: state.time, items: items(state, world, airline), plan: plan(state, airline), waiting: mg.proposals.filter((p) => !p.advice && !p.held).length };
  mg.meetings = [...(mg.meetings ?? []), report].slice(-MAX_MEETINGS);
  return report;
}

// ─── Parts of joint plans for a business-model change and a season (2026-12-09) ──

const partOf = (state: GameState, airline: Airline, dept: Department, key: string, params: Record<string, string | number>): PackagePart => {
  const m = headsOf(state, airline)[dept];
  return { dept, key, params, ...(m ? { name: m.name } : {}) };
};

/** A model change: routes and timetable kept, fares, crews' pay and hours, the cabins to come. */
export function modelParts(state: GameState, airline: Airline, model: string, fareMult: number, payRatio: number, hoursRatio: number): PackagePart[] {
  const routes = Object.values(state.routes).filter((r) => r.airlineId === airline.id && !r.charter && !r.freight).length;
  return [
    partOf(state, airline, 'network', 'modelRoutes', { count: routes }),
    partOf(state, airline, 'revenue', 'modelFares', { share: Math.round(fareMult * 100) }),
    partOf(state, airline, 'hr', 'modelCrew', { pay: Math.round((payRatio - 1) * 100), hours: Math.round((hoursRatio - 1) * 100) }),
    partOf(state, airline, 'product', headsOf(state, airline).product ? 'modelCabinHead' : 'modelCabin', { model }),
  ];
}

/** A season's timetable: flights changed from the season's first day, aircraft coming and going, heavy checks in the
 * season, crews short when it starts. */
export function seasonParts(state: GameState, world: EngineWorld, airline: Airline, station: string, from: SimTime, changed: number): PackagePart[] {
  const until = from + 182 * DAY;
  const fleet = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id);
  const arriving = fleet.filter((a) => a.status === 'delivering' && a.deliveryAt < until).length;
  const leaving = fleet.filter((a) => a.lease && a.lease.endAt > state.time && a.lease.endAt < until).length;
  const checks = fleet.filter((a) => a.maint?.plan && a.maint.plan.start < until).length;
  const short = crewShortWithin(state, world, airline.id, Math.max(0, Math.round((from - state.time) / DAY)));
  return [
    partOf(state, airline, 'network', 'season', { station: world.airportById.get(station)?.iata ?? station, flights: changed }),
    partOf(state, airline, 'fleet', 'seasonFleet', { arriving, leaving }),
    partOf(state, airline, 'maintenance', 'seasonChecks', { count: checks }),
    partOf(state, airline, 'flightops', short > 0 ? 'seasonCrewsShort' : 'seasonCrews', { count: Math.round(short) }),
  ];
}
