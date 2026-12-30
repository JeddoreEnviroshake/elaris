import { PROTECTION_IDS } from '../content/elarisProtections';
import { hasElarisFallen, isElarisProtectionRebuilt } from '../simulation/elarisFall';
import type { GameState } from '../simulation/state';

/**
 * How badly the Pane is cracked (snow-globe-plan.md Phase 4). Derived from
 * level and the civic ledger every frame, never stored.
 *
 * - 0: Elaris has not fallen, so the glass is whole.
 * - 1: a sealed scar. Elaris fell, and every protection is back.
 * - 2, 3, 4: an open crack, with 1, 2 or 3 protections still broken.
 *
 * The crack is the same from every area and on every player's screen that
 * shares the same Elaris, so it reads the town's protections directly instead
 * of `elarisProtectionHolds`, which only answers inside the walls.
 */
export type GlobeCrackStage = 0 | 1 | 2 | 3 | 4;

/** The highest stage: fallen, with no protection restored. */
export const GLOBE_CRACK_WIDEST: GlobeCrackStage = 4;

export function globeCrackStage(state: GameState): GlobeCrackStage {
  if (!hasElarisFallen(state)) return 0;
  let broken = 0;
  for (const id of PROTECTION_IDS) if (!isElarisProtectionRebuilt(state, id)) broken++;
  return (1 + broken) as GlobeCrackStage;
}
