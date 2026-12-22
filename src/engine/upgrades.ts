// Upgrade kits for aircraft already flying (2026-12-22; data: src/data/upgrades.ts): fitted now (days in the shop) or with
// the next heavy check, written off over their life; the head of maintenance proposes the ones that pay.
import { getAircraftType } from '../data/aircraft';
import { INTO_PLANE_USD_PER_GAL, KG_PER_GALLON } from '../data/fuel';
import { CHECK_SHARE } from '../data/maintenance';
import { buildFuelFactor, kitFactors, UPGRADE_YEARS, UPGRADES, upgradeById, type Upgrade } from '../data/upgrades';
import type { Command } from './commands';
import { book, postMessage, schedule } from './core';
import { priceLevelAt } from './era';
import { engineOf } from './groundings';
import { unit } from './hash';
import { gauss, noiseOf, propose } from './managers';
import { convert, money } from './money';
import { pairBlocks, pairsOfAircraft } from './schedule';
import { yearShare } from './seasons';
import type { Aircraft, Airline, GameState, Manager } from './state';
import { addMonths, MINUTES_PER_DAY, simTime, startOfDay, yearOf, type SimTime } from './time';
import { dayCount } from './timetable';
import type { EngineWorld } from './world';
import { conditionsOf, REAL_DATA_END } from './worldEvents';

const DAY = MINUTES_PER_DAY;

/** When a kit goes on sale in this game. */
export function upgradeFrom(seed: number, u: Upgrade): SimTime {
  const [y, m] = u.from.split('-').map(Number);
  const at = simTime(y!, m!, 1);
  return at > REAL_DATA_END && u.slipMonths ? addMonths(at, Math.round(unit(`${seed}|upgrade|${u.id}`) * u.slipMonths)) : at;
}

/** Is it made for this aircraft (type, engine, not already in it from the factory)? */
export function fits(u: Upgrade, a: Pick<Aircraft, 'id' | 'typeId' | 'engine' | 'builtYear'> & { airlineId?: string }): boolean {
  return u.types.includes(a.typeId) && (!u.engine || engineOf(a).startsWith(u.engine)) && (u.factoryFrom === undefined || a.builtYear < u.factoryFrom);
}

const kitsOfType = new Map<string, Upgrade[]>();
for (const u of UPGRADES) for (const t of u.types) kitsOfType.set(t, [...(kitsOfType.get(t) ?? []), u]);

/** Fuel and maintenance against the database figures from kits: fitted later, or in the aircraft from the factory (their
 * fuel saving is part of the yearly improvement of new aircraft). Null = none. */
export function kitsOn(a: Partial<Pick<Aircraft, 'id' | 'engine' | 'airlineId' | 'builtYear' | 'upgrades'>> & Pick<Aircraft, 'typeId'>): { fuel: number; maint: number } | null {
  const kits = kitsOfType.get(a.typeId);
  if (!kits) return null;
  const f = kitFactors(a.upgrades);
  for (const u of kits) {
    if (u.factoryFrom === undefined || !u.maint || (a.builtYear ?? 0) < u.factoryFrom || a.upgrades?.includes(u.id)) continue;
    if (!u.engine || engineOf({ id: a.id ?? '', typeId: a.typeId, ...(a.engine ? { engine: a.engine } : {}), ...(a.airlineId ? { airlineId: a.airlineId } : {}) }).startsWith(u.engine)) f.maint *= 1 - u.maint;
  }
  return f.fuel === 1 && f.maint === 1 ? null : f;
}

export type UpgradeStatus = 'fitted' | 'planned' | 'available' | 'coming';

/** Every kit made for an aircraft and where it stands (announced ones that aren't on sale yet included). */
export function upgradesFor(state: GameState, a: Aircraft): { upgrade: Upgrade; status: UpgradeStatus }[] {
  return UPGRADES.filter((u) => a.upgrades?.includes(u.id) || fits(u, a)).flatMap((upgrade) => {
    const status: UpgradeStatus = a.upgrades?.includes(upgrade.id)
      ? 'fitted'
      : upgradeFrom(state.seed, upgrade) > state.time
        ? 'coming'
        : a.upgradesAtCheck?.includes(upgrade.id)
          ? 'planned'
          : 'available';
    // Kits nobody has announced yet stay a surprise.
    return status === 'coming' && upgrade.modelled ? [] : [{ upgrade, status }];
  });
}

export const upgradeCostUsd = (state: GameState, u: Upgrade): number => Math.round(u.priceUsd * priceLevelAt(state.time));

/** The day a kit is written off: after its life, or when the lease ends. */
const writeOffEnd = (state: GameState, a: Aircraft): SimTime =>
  Math.max(startOfDay(state.time) + 30 * DAY, Math.min(startOfDay(state.time) + UPGRADE_YEARS * 365 * DAY, a.lease?.endAt ?? Infinity));

function install(state: GameState, a: Aircraft, u: Upgrade): void {
  const paid = -book(state, a.airlineId, 'refit', money(-upgradeCostUsd(state, u), 'USD'), a.id).amount;
  const today = startOfDay(state.time);
  const old = a.upgradeDepreciation;
  const left = old && old.until > today ? (old.perDay * (old.until - today)) / DAY : 0;
  const until = writeOffEnd(state, a);
  a.upgradeDepreciation = { perDay: ((left + paid) * DAY) / (until - today), until };
  (a.upgrades ??= []).push(u.id);
  a.upgradesAtCheck = a.upgradesAtCheck?.filter((x) => x !== u.id);
  if (!a.upgradesAtCheck?.length) delete a.upgradesAtCheck;
}

export type UpgradeError = 'aircraftUnknown' | 'noUpgrade' | 'insufficientCash' | 'aircraftBusy';

/** Fit a kit now, at the next heavy check (no extra days), or take back such a plan. */
export function fitUpgrade(state: GameState, airlineId: string, p: { aircraftId: string; upgradeId: string; when: 'now' | 'atCheck' | 'cancel' }): UpgradeError | null {
  const a = state.aircraft[p.aircraftId];
  const airline = state.airlines[airlineId];
  if (!airline || !a || a.airlineId !== airlineId || a.status !== 'active') return 'aircraftUnknown';
  const found = upgradesFor(state, a).find((x) => x.upgrade.id === p.upgradeId);
  if (p.when === 'cancel') {
    if (found?.status !== 'planned') return 'noUpgrade';
    a.upgradesAtCheck = a.upgradesAtCheck!.filter((x) => x !== p.upgradeId);
    if (!a.upgradesAtCheck.length) delete a.upgradesAtCheck;
    return null;
  }
  if (!found || (found.status !== 'available' && !(found.status === 'planned' && p.when === 'now'))) return 'noUpgrade';
  const u = found.upgrade;
  if (p.when === 'atCheck') {
    (a.upgradesAtCheck ??= []).push(u.id);
    return null;
  }
  if ((a.paintUntil ?? 0) > state.time || (a.refitUntil ?? 0) > state.time || a.maint?.inCheck) return 'aircraftBusy';
  if (airline.cash.amount < convert(money(upgradeCostUsd(state, u), 'USD'), airline.currency, state.fx).amount) return 'insufficientCash';
  install(state, a, u);
  a.refitUntil = state.time + u.days * DAY;
  schedule(state, { at: a.refitUntil, kind: 'shopDone', aircraftId: a.id });
  postMessage(state, { airlineId, kind: 'upgradeFitted', level: 'info', params: { registration: a.registration, upgrade: u.id, until: a.refitUntil } });
  return null;
}

/** A heavy check starts: kits waiting for it go in without extra days. */
export function upgradesWithCheck(state: GameState, a: Aircraft): void {
  for (const id of [...(a.upgradesAtCheck ?? [])]) {
    const u = upgradeById.get(id);
    if (!u || a.upgrades?.includes(id)) continue;
    install(state, a, u);
    postMessage(state, { airlineId: a.airlineId, kind: 'upgradeFitted', level: 'info', params: { registration: a.registration, upgrade: id } });
  }
}

export const upgradeDepreciationPerDay = (a: Aircraft, t: SimTime): number => (a.upgradeDepreciation && a.upgradeDepreciation.until >= t ? a.upgradeDepreciation.perDay : 0);

/** What a kit saves on an aircraft's timetable in a year (USD): fuel at today's price and hourly maintenance. */
export function upgradeSavingUsdYear(state: GameState, world: EngineWorld, a: Aircraft, u: Upgrade): number {
  const type = getAircraftType(a.typeId);
  let hours = 0;
  for (const p of pairsOfAircraft(state, a.id)) {
    const route = state.routes[p.routeId];
    if (!route) continue;
    const { out, back } = pairBlocks(world, a.typeId, route);
    hours += ((out + back) / 60) * dayCount(p.days) * 52 * yearShare(route.season);
  }
  const cond = conditionsOf(state, world);
  const kit = kitFactors(a.upgrades);
  const fuelUsdPerKg = (cond.fuelSpot + INTO_PLANE_USD_PER_GAL * cond.levels.prices) / KG_PER_GALLON;
  const fuel = type.fuelKgPerHour * buildFuelFactor(type, a.builtYear) * kit.fuel * fuelUsdPerKg * u.fuel;
  const maint = type.maintUsdPerBlockHour * (1 + 0.01 * Math.max(0, yearOf(state.time) - a.builtYear)) * (1 - CHECK_SHARE) * kit.maint * cond.levels.prices * u.maint;
  return hours * (fuel + maint);
}

/** Every day: airlines with aircraft a kit is made for hear when it goes on sale. */
export function upgradesDailyStep(state: GameState): void {
  const today = startOfDay(state.time);
  for (const u of UPGRADES) {
    if (upgradeFrom(state.seed, u) !== today) continue;
    const count = new Map<string, number>();
    for (const a of Object.values(state.aircraft)) if (a.status === 'active' && fits(u, a)) count.set(a.airlineId, (count.get(a.airlineId) ?? 0) + 1);
    for (const [airlineId, n] of count) postMessage(state, { airlineId, kind: 'upgradeAvailable', level: 'info', params: { upgrade: u.id, maker: u.maker, count: n } });
  }
}

/** Every quarter: the head of maintenance proposes kits that earn their price back, fitted with the next heavy checks. */
export function upgradeReview(state: GameState, world: EngineWorld, airline: Airline, m: Manager): void {
  const mine = Object.values(state.aircraft).filter((a) => a.airlineId === airline.id && a.status === 'active');
  for (const u of UPGRADES) {
    const list: Aircraft[] = [];
    let truth = 0;
    let saves = 0;
    for (const a of mine) {
      if (upgradesFor(state, a).find((x) => x.upgrade.id === u.id)?.status !== 'available') continue;
      // Old aircraft leave before the kit has paid; leases must run long enough too.
      if (yearOf(state.time) - a.builtYear > 25 - UPGRADE_YEARS / 2) continue;
      const years = (writeOffEnd(state, a) - state.time) / (365 * DAY);
      const saving = upgradeSavingUsdYear(state, world, a, u);
      const gain = saving - upgradeCostUsd(state, u) / Math.max(0.1, years);
      if (gain <= 0) continue;
      list.push(a);
      truth += gain / 52;
      saves += saving;
    }
    if (!list.length) continue;
    const est = truth + gauss(`upgrade|${airline.id}|${u.id}|${state.time}`) * noiseOf(m) * 0.2 * (saves / 52);
    if (est <= 0) continue;
    propose(state, world, airline, 'maintenance', {
      kind: 'upgrade',
      target: `upgrade|${u.id}`,
      params: { upgrade: u.id, count: list.length, costUsd: upgradeCostUsd(state, u) * list.length, savesUsd: Math.round(saves) },
      command: {
        type: 'ApplyPlan',
        airlineId: airline.id,
        payload: { commands: list.map((a) => ({ type: 'FitUpgrade', airlineId: airline.id, payload: { aircraftId: a.id, upgradeId: u.id, when: 'atCheck' } }) as Command) },
      },
      forecastUsd: Math.round(est),
      actualUsd: Math.round(truth),
    });
  }
}
