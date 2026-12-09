// Standard cabin layouts (2026-12-08). Airlines fly a few standard layouts per aircraft type ("A320 Europe" with a
// movable business-class curtain, "A320 Leisure" all-economy …) so that aircraft can replace each other, crews know the
// cabin and the product is the same on every flight. Aircraft leased or bought used arrive with their previous
// operator's cabin: they are "non-standard" until refitted — free before delivery (part of the transition work), with
// the next C- or D-check (the hangar time is there anyway), or at once at the price of extra days out of service.
import { getAircraftType, isFreighter } from '../data/aircraft';
import { cabinCode, REFIT_DEPRECIATION_YEARS, refitQuote, totalSeats, validateCabin, type CabinError } from './cabins';
import { book, postMessage, schedule } from './core';
import { priceLevelAt } from './era';
import { convert, money } from './money';
import type { Aircraft, Airline, CabinLayout, CabinStandard, GameState } from './state';
import { MINUTES_PER_DAY, startOfDay } from './time';

/** At most this many standard layouts per aircraft type. */
export const MAX_LAYOUTS_PER_TYPE = 3;

export type LayoutError = CabinError | 'layoutUnknown' | 'tooManyLayouts' | 'nameLength' | 'aircraftUnknown' | 'wrongType' | 'airlineUnknown';

const same = (a: CabinLayout, b: CabinLayout) => JSON.stringify(a) === JSON.stringify(b);
const clean = (cabin: CabinLayout): CabinLayout => cabin.map((s) => ({ cls: s.cls, product: s.product, pitch: s.pitch, seats: s.seats }));

export const layoutsOf = (airline: Airline | undefined, typeId?: string): CabinStandard[] =>
  (airline?.layouts ?? []).filter((l) => typeId === undefined || l.typeId === typeId);

/** The standard layout an aircraft is meant to have (null: none chosen). */
export const layoutOf = (airline: Airline | undefined, a: Aircraft): CabinStandard | undefined => (a.layoutId ? airline?.layouts?.find((l) => l.id === a.layoutId) : undefined);

/** Standard (its cabin is its layout's), waiting for a refit (assigned, other cabin), or without a layout. */
export function layoutStatus(airline: Airline | undefined, a: Aircraft): 'standard' | 'refitDue' | 'none' {
  const l = layoutOf(airline, a);
  if (!l) return 'none';
  return same(clean(a.cabin), l.cabin) ? 'standard' : 'refitDue';
}

/** A new layout, or a changed one (aircraft with it then wait for a refit). */
export function setLayout(state: GameState, airlineId: string, p: { id?: string; typeId: string; name: string; cabin: CabinLayout }): { id: string } | { error: LayoutError } {
  const airline = state.airlines[airlineId];
  if (!airline) return { error: 'airlineUnknown' };
  const name = p.name.trim();
  if (name.length < 1 || name.length > 30) return { error: 'nameLength' };
  let type;
  try {
    type = getAircraftType(p.typeId);
  } catch {
    return { error: 'wrongType' };
  }
  const error = validateCabin(type, p.cabin);
  if (error) return { error };
  const list = (airline.layouts ??= []);
  if (p.id) {
    const l = list.find((x) => x.id === p.id);
    if (!l || l.typeId !== p.typeId) return { error: 'layoutUnknown' };
    l.name = name;
    l.cabin = clean(p.cabin);
    return { id: l.id };
  }
  if (list.filter((x) => x.typeId === p.typeId).length >= MAX_LAYOUTS_PER_TYPE) return { error: 'tooManyLayouts' };
  const id = `LY${state.nextId++}`;
  list.push({ id, typeId: p.typeId, name, cabin: clean(p.cabin) });
  // Aircraft of the type without a layout and already in this cabin count as standard at once.
  for (const a of Object.values(state.aircraft)) if (a.airlineId === airlineId && a.typeId === p.typeId && !a.layoutId && same(clean(a.cabin), clean(p.cabin))) a.layoutId = id;
  return { id };
}

export function removeLayout(state: GameState, airlineId: string, id: string): LayoutError | null {
  const airline = state.airlines[airlineId];
  if (!airline?.layouts?.some((l) => l.id === id)) return 'layoutUnknown';
  airline.layouts = airline.layouts.filter((l) => l.id !== id);
  for (const a of Object.values(state.aircraft)) {
    if (a.airlineId === airlineId && a.layoutId === id) {
      delete a.layoutId;
      delete a.refitAtCheck;
    }
  }
  return null;
}

/**
 * Pays a refit (cash, written off over six years or until the lease ends) and puts the new cabin in. Returns the quote
 * (the caller decides the days out of service). Before delivery it is free.
 */
export function chargeRefit(state: GameState, airline: Airline, a: Aircraft, cabin: CabinLayout): { costUsd: number; days: number } {
  const type = getAircraftType(a.typeId);
  const layout = clean(cabin);
  const quote = refitQuote(type, a.cabin, layout, priceLevelAt(state.time));
  if (a.status !== 'delivering' && quote.costUsd > 0) {
    const cost = convert(money(quote.costUsd, 'USD'), airline.currency, state.fx);
    book(state, airline.id, 'refit', money(-quote.costUsd, 'USD'), a.id);
    const today = startOfDay(state.time);
    const left = a.cabinDepreciation && a.cabinDepreciation.until > today ? (a.cabinDepreciation.perDay * (a.cabinDepreciation.until - today)) / MINUTES_PER_DAY : 0;
    const until = Math.min(a.lease?.endAt ?? Infinity, today + REFIT_DEPRECIATION_YEARS * 365 * MINUTES_PER_DAY);
    const days = Math.max(1, (until - today) / MINUTES_PER_DAY);
    a.cabinDepreciation = { perDay: (cost.amount + left) / days, until };
  }
  a.cabin = layout;
  a.seats = totalSeats(layout);
  return { costUsd: a.status === 'delivering' ? 0 : quote.costUsd, days: quote.days };
}

/** A heavy check starts: an aircraft waiting for its standard cabin gets it in the same hangar visit. Returns the
 * days the visit needs for it (the check may take longer if the refit does). */
export function refitWithCheck(state: GameState, a: Aircraft): number {
  const airline = state.airlines[a.airlineId];
  const l = layoutOf(airline, a);
  if (!a.refitAtCheck || !airline || !l) return 0;
  delete a.refitAtCheck;
  if (layoutStatus(airline, a) === 'standard') return 0;
  const r = chargeRefit(state, airline, a, l.cabin);
  postMessage(state, { airlineId: a.airlineId, kind: 'layoutRefit', level: 'info', params: { registration: a.registration, layout: l.name, cabin: cabinCode(l.cabin), amount: Math.round(convert(money(r.costUsd, 'USD'), airline.currency, state.fx).amount), currency: airline.currency } });
  return r.days;
}

/**
 * An aircraft arrives: it gets its standard layout (the one chosen for it, else the type's first) before it flies —
 * free, done with the transition work.
 */
export function layoutOnDelivery(state: GameState, a: Aircraft): void {
  const airline = state.airlines[a.airlineId];
  const l = layoutOf(airline, a) ?? layoutsOf(airline, a.typeId)[0];
  if (!airline || !l) return;
  a.layoutId = l.id;
  // (Called while the aircraft is still being delivered: the refit is free.)
  if (!same(clean(a.cabin), l.cabin)) {
    chargeRefit(state, airline, a, l.cabin);
    postMessage(state, { airlineId: a.airlineId, kind: 'cabinChanged', level: 'info', params: { registration: a.registration, cabin: cabinCode(l.cabin) } });
  }
}

/** Refit an aircraft to a layout now: out of service for the refit's days. */
export function refitNow(state: GameState, a: Aircraft, l: CabinStandard): { days: number; costUsd: number } {
  const airline = state.airlines[a.airlineId]!;
  const r = chargeRefit(state, airline, a, l.cabin);
  if (a.status === 'delivering') return r;
  a.refitUntil = startOfDay(state.time) + (r.days + 1) * MINUTES_PER_DAY;
  schedule(state, { at: a.refitUntil, kind: 'refitDone', aircraftId: a.id });
  return r;
}

/** What the screens show per type: layouts, and how many aircraft are standard, waiting or without one. */
export function layoutSummary(state: GameState, airline: Airline): { typeId: string; layouts: (CabinStandard & { aircraft: number; standard: number })[]; none: number }[] {
  const types = new Map<string, Aircraft[]>();
  for (const a of Object.values(state.aircraft)) if (a.airlineId === airline.id && !isFreighter(getAircraftType(a.typeId))) (types.get(a.typeId) ?? types.set(a.typeId, []).get(a.typeId)!).push(a);
  for (const l of airline.layouts ?? []) if (!types.has(l.typeId)) types.set(l.typeId, []);
  return [...types.entries()].map(([typeId, fleet]) => ({
    typeId,
    layouts: layoutsOf(airline, typeId).map((l) => ({
      ...l,
      aircraft: fleet.filter((a) => a.layoutId === l.id).length,
      standard: fleet.filter((a) => a.layoutId === l.id && layoutStatus(airline, a) === 'standard').length,
    })),
    none: fleet.filter((a) => !a.layoutId).length,
  }));
}
