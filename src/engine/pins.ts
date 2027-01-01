// Pins (2027-01-01): what the player wants one tap away — "route:<id>", "plane:<id>", "airline:<id>" or
// "screen:<address>". In the save, so they are there on every device; they change nothing in the game.
import type { GameState } from './state';

export const MAX_PINS = 20;
const KINDS = ['route', 'plane', 'airline', 'screen'] as const;
export type PinKind = (typeof KINDS)[number];

export function parsePin(pin: string): { kind: PinKind; id: string } | null {
  const at = pin.indexOf(':');
  const kind = KINDS.find((k) => k === pin.slice(0, at));
  return kind && at < pin.length - 1 ? { kind, id: pin.slice(at + 1) } : null;
}

/** The pins that still lead somewhere (routes closed and aircraft sold since drop out). */
export const livePins = (state: GameState): string[] =>
  (state.pins ?? []).filter((p) => {
    const x = parsePin(p);
    return !!x && (x.kind === 'route' ? !!state.routes[x.id] : x.kind === 'plane' ? !!state.aircraft[x.id] : true);
  });

export function setPins(state: GameState, pins: readonly string[]): void {
  state.pins = [...new Set(pins)].filter((p) => p.length < 200 && parsePin(p)).slice(0, MAX_PINS);
  state.pins = livePins(state);
}
