// Changing several routes or aircraft at once (2027-01-01): the same commands as one by one, tried in turn on a copy of
// the game first, so the player sees which work, what they cost and what they bring before anything happens.
import { fareFactorOf } from './cabins';
import { applyCommand, fareRange, type Command, type CommandError } from './commands';
import { lightCopy, routeOutlook } from './managers';
import { convert } from './money';
import type { ClassFares, GameState, Route } from './state';
import type { EngineWorld } from './world';

/** One route or aircraft: its command, or none because it is that way already. */
export interface BulkItem {
  id: string;
  command: Command | null;
  /** The same change done at once, to price work that waits for the next heavy check. */
  priced?: Command;
}

export interface BulkPreview {
  /** In the order asked for: done, already so, or why not. */
  items: { id: string; ok: boolean; error?: CommandError; same?: boolean }[];
  /** What the changes cost (book currency): at once, or when the work is done. */
  cost: number;
  /** Monthly lease rent of the aircraft concerned before and after (book currency), when it changes. */
  rent?: [number, number];
  /** Fares: what the routes earn a week more or less once rivals have answered (book currency). */
  effect?: number;
}

const PREMIUM = ['W', 'J', 'F'] as const;
const premiumFares = (of: (c: (typeof PREMIUM)[number]) => number): ClassFares => ({ W: of('W'), J: of('J'), F: of('F') });
const round = (x: number) => Math.round(x * 100) / 100;

/** Fares of a route × `mult` in every cabin, or 'market' for the usual fares again; inside what is allowed there. */
export function fareChange(state: GameState, world: EngineWorld, route: Route, change: number | 'market'): BulkItem {
  const from = world.airportById.get(route.originId);
  const to = world.airportById.get(route.destinationId);
  if (!from || !to) return { id: route.id, command: null };
  const [lo, hi] = fareRange(state, from, to);
  const next = (now: number) => round(Math.min(Math.min(1.5, hi), Math.max(Math.max(0.5, lo), change === 'market' ? 1 : now * change)));
  const fareFactor = next(route.fareFactor);
  const classFares = premiumFares((c) => next(fareFactorOf(c, route.fareFactor, route.classFares)));
  const same = fareFactor === route.fareFactor && PREMIUM.every((c) => classFares[c] === fareFactorOf(c, route.fareFactor, route.classFares));
  return { id: route.id, command: same ? null : { type: 'SetFares', airlineId: route.airlineId, payload: { routeId: route.id, fareFactor, classFares } } };
}

/** The fares as they are now, to put them back. */
export const fareNow = (route: Route): Command => ({
  type: 'SetFares',
  airlineId: route.airlineId,
  payload: { routeId: route.id, fareFactor: route.fareFactor, classFares: premiumFares((c) => fareFactorOf(c, route.fareFactor, route.classFares)) },
});

export function previewBulk(state: GameState, world: EngineWorld, airlineId: string, items: readonly BulkItem[]): BulkPreview {
  const airline = state.airlines[airlineId]!;
  const copy = lightCopy(state);
  const cash = (s: GameState) => s.airlines[airlineId]!.cash.amount;
  const rentOf = (s: GameState, ids: readonly string[]) => ids.reduce((n, id) => n + (s.aircraft[id]?.lease ? convert(s.aircraft[id]!.lease!.monthlyRent, airline.currency, s.fx).amount : 0), 0);
  const out: BulkPreview = { items: [], cost: 0 };
  const before = cash(copy);
  for (const x of items) {
    if (!x.command) {
      out.items.push({ id: x.id, ok: false, same: true });
      continue;
    }
    const r = applyCommand(copy, world, x.command);
    // Aircraft still on their way aren't unknown, just not here yet.
    const error = !r.ok && r.error === 'aircraftUnknown' && state.aircraft[x.id] ? 'notActive' : r.ok ? undefined : r.error;
    out.items.push(error ? { id: x.id, ok: false, error } : { id: x.id, ok: true });
  }
  const done = new Set(out.items.filter((x) => x.ok).map((x) => x.id));
  out.cost = Math.max(0, before - cash(copy));
  // Work that waits for a check is paid then: priced as if done today, with enough money.
  const later = items.filter((x) => done.has(x.id) && x.priced);
  if (later.length) {
    const rich = lightCopy(state);
    rich.airlines[airlineId]!.cash.amount += 1e12;
    const had = cash(rich);
    for (const x of later) applyCommand(rich, world, x.priced!);
    out.cost += had - cash(rich);
  }
  const ids = [...done];
  const rent: [number, number] = [rentOf(state, ids), rentOf(copy, ids)];
  if (Math.round(rent[0]) !== Math.round(rent[1])) out.rent = rent;
  const fares = items.filter((x) => done.has(x.id) && x.command?.type === 'SetFares');
  if (fares.length) {
    let usd = 0;
    for (const x of fares) usd += (routeOutlook(copy, world, copy.routes[x.id]!)?.result ?? 0) - (routeOutlook(state, world, state.routes[x.id]!)?.result ?? 0);
    out.effect = convert({ amount: usd, currency: 'USD' }, airline.currency, state.fx).amount;
  }
  return out;
}
