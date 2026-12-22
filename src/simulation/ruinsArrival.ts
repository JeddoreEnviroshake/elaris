import { RESPAWN_FIRST, staleQuestStepMessage } from './questStepGuard';
import { RUINS_ARRIVAL_DONE, RUINS_ARRIVAL_STEPS, type RuinsArrivalStep } from '../content/ruinsArrival';
import { hasElarisFallen } from './elarisFall';
import { protectionChapterOpen, withinRestorationTarget } from './restoration';
import type { GameState } from './state';

/**
 * The first return to the Ruins of Elaris (content/ruinsArrival.ts). One
 * integer per player: the next step, or RUINS_ARRIVAL_DONE. The ruins
 * themselves stay derived from level; only this walk-through is recorded.
 */
export interface RuinsArrivalState { step: number }
export interface RuinsArrivalAction { ruins: number }

/** The step under way, or null before the fall and once the walk-through is done. */
export function ruinsArrivalStep(state: GameState): RuinsArrivalStep | null {
  if (!hasElarisFallen(state) || ruinsArrivalComplete(state)) return null;
  return RUINS_ARRIVAL_STEPS[state.ruinsArrival.step] ?? null;
}

/**
 * Done, or overtaken: once every resident is home the reunion quests open on
 * the same gate, purifier and Ward spots, and the walk-through has nothing
 * left to show.
 */
export function ruinsArrivalComplete(state: GameState): boolean {
  return state.ruinsArrival.step >= RUINS_ARRIVAL_DONE || protectionChapterOpen(state);
}

/** Whether a quest's step is behind the player. */
export function ruinsArrivalStepDone(state: GameState, index: number): boolean {
  return state.ruinsArrival.step > index || protectionChapterOpen(state);
}

/** The step's spot when the player stands at it. */
export function nearbyRuinsArrivalStep(state: GameState): RuinsArrivalStep | null {
  const step = ruinsArrivalStep(state);
  return step && withinRestorationTarget(state, step.target) ? step : null;
}

/** Expected step makes a replayed tap or a stale panel harmless. */
export function performRuinsArrival(state: GameState, action: RuinsArrivalAction): { ok: boolean; message: string } {
  const step = ruinsArrivalStep(state);
  if (state.pendingRespawn) return { ok: false, message: RESPAWN_FIRST };
  if (!step || action.ruins !== state.ruinsArrival.step) {
    return { ok: false, message: staleQuestStepMessage(action.ruins, state.ruinsArrival.step, step?.objective ?? null) };
  }
  if (!withinRestorationTarget(state, step.target)) {
    return { ok: false, message: `Move closer to ${step.target.label} (X ${step.target.tileX}, Y ${step.target.tileY}).` };
  }
  state.ruinsArrival.step += 1;
  return { ok: true, message: step.result };
}
