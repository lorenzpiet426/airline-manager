// Who flies (2026-12-22): business travellers, holidaymakers and connecting passengers, counted per flight and route.
// The market model and the booking system always worked with these three groups; this file adds them up for the screens.
import type { PnlWeek, TravellerKind, TravellerMix } from './state';

export const TRAVELLER_KINDS: readonly TravellerKind[] = ['business', 'leisure', 'transfer'];

export const emptyMix = (): TravellerMix => ({
  pax: { business: 0, leisure: 0, transfer: 0 },
  revenue: { business: 0, leisure: 0, transfer: 0 },
});

/** Adds `src` (revenue × `k`) into `target`. */
export function addMix(target: TravellerMix, src: TravellerMix, k = 1): void {
  for (const t of TRAVELLER_KINDS) {
    target.pax[t] += src.pax[t];
    target.revenue[t] += src.revenue[t] * k;
  }
}

/** A copy with revenue × `k` (e.g. USD → book currency). */
export function scaledMix(m: TravellerMix, k: number): TravellerMix {
  const out = emptyMix();
  addMix(out, m, k);
  return out;
}

export const mixPax = (m: TravellerMix): number => m.pax.business + m.pax.leisure + m.pax.transfer;

/** Shares of passengers (0…1) by kind; null without passengers. */
export function mixShares(m: TravellerMix | undefined): Record<TravellerKind, number> | null {
  const n = m ? mixPax(m) : 0;
  if (!m || n <= 0) return null;
  return { business: m.pax.business / n, leisure: m.pax.leisure / n, transfer: m.pax.transfer / n };
}

/** Average ticket revenue per passenger of each kind (null where there were none). */
export function mixFares(m: TravellerMix): Record<TravellerKind, number | null> {
  const f = (t: TravellerKind) => (m.pax[t] > 0.5 ? m.revenue[t] / m.pax[t] : null);
  return { business: f('business'), leisure: f('leisure'), transfer: f('transfer') };
}

/** Business travellers' share of the local passengers (those not changing planes); null without any. */
export function localBusinessShare(m: TravellerMix | undefined): number | null {
  const local = m ? m.pax.business + m.pax.leisure : 0;
  return m && local > 0 ? m.pax.business / local : null;
}

/** What kind of route the passengers make it, for a one-line hint (null with too few passengers): connecting when
 * half its passengers change planes, else by the business travellers' share of the local passengers. */
export type RouteCharacter = 'business' | 'holiday' | 'connecting' | 'mixed';
export function routeCharacter(m: TravellerMix | undefined): RouteCharacter | null {
  const s = mixShares(m);
  const b = localBusinessShare(m);
  if (!s || b === null || mixPax(m!) < 20) return null;
  if (s.transfer >= 0.5) return 'connecting';
  if (b >= 0.3) return 'business';
  if (b <= 0.12) return 'holiday';
  return 'mixed';
}

/** The mix of all routes of a period (or only some routes). */
export function periodMix(period: PnlWeek | undefined, routeIds?: readonly string[]): TravellerMix | undefined {
  if (!period) return undefined;
  let out: TravellerMix | undefined;
  for (const [id, r] of Object.entries(period.routes)) {
    if (!r.mix || (routeIds && !routeIds.includes(id))) continue;
    addMix((out ??= emptyMix()), r.mix);
  }
  return out;
}
