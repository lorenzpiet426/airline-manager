import { parentAirlineId, playerAirlineId, useActiveAirline, useGame } from '../../game/store';

/** The running game and the player's airline the screens show (both null when no game is running). With an own
 * subsidiary (Phase 11.3) that is the airline chosen in the switcher. */
export function usePlayer() {
  const game = useGame();
  const selected = useActiveAirline();
  const id = game ? playerAirlineId(game, selected) : null;
  return { game, airline: game && id ? (game.airlines[id] ?? null) : null };
}

/** The parent of the player's group: shares, the board, the career and other companies' shares belong to it. */
export function useParentAirline() {
  const game = useGame();
  const id = game ? parentAirlineId(game) : null;
  return { game, airline: game && id ? (game.airlines[id] ?? null) : null };
}
