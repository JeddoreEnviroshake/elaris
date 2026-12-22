import { RESPAWN_FIRST, staleQuestStepMessage } from './questStepGuard';
import { CORNERSTONE_REWARDS } from '../content/civicBuild';
import { KEEPER_DONE, KEEPER_KEY_STEP, KEEPER_SELENE, KEEPER_STEPS } from '../content/keeperChapter';
import type { ResidentStep } from '../content/residentRestoration';
import { grantCornerstone, layCivicPiece } from './civicBuild';
import { hasElarisFallen, isCivicRebuilt } from './elarisFall';
import { npcIsDead } from './npcConsequences';
import { npcCounterTarget, npcMissionConversationTarget } from './npcQuestLocations';
import { civicProjectUnfinishedMessage, civicWaitObjective, withinRestorationTarget, type RestorationResult } from './restoration';
import type { GameState } from './state';

/**
 * Selene's "Letters on the Pane" (content/keeperChapter.ts). One integer per
 * player: the next step, or KEEPER_DONE. The Globe Key it opens is a shared
 * civic project; the story steps are personal.
 */
export interface KeeperState { step: number }
export interface KeeperAction { keeper: number }

export function keeperChapterOpen(state: GameState): boolean {
  return hasElarisFallen(state);
}

/** Whether this player has opened the Globe Key project. */
export function globeKeyOpen(state: GameState): boolean {
  return keeperChapterOpen(state) && state.keeper.step >= KEEPER_KEY_STEP;
}

export function keeperStep(state: GameState): ResidentStep | null {
  return keeperChapterOpen(state) ? keeperStepAt(state, state.keeper.step) : null;
}

/** A step with Selene's live spot, a ghost's text, and the key's waiting objective resolved. */
export function keeperStepAt(state: GameState, index: number): ResidentStep | null {
  const step = KEEPER_STEPS[index];
  if (!step) return null;
  if ((step.id === 'rebuild' || step.id === 'return') && !isCivicRebuilt(state, 'globe-key'))
    return { ...step, objective: civicWaitObjective(state, 'globe-key', step.objective, step.id === 'return') };
  if (!step.conversation) return step;
  const target = npcMissionConversationTarget(state, 'selene-arcanist', npcCounterTarget('selene-arcanist') ?? KEEPER_SELENE);
  if (!npcIsDead(state, 'selene-arcanist')) return { ...step, target };
  return { ...step, target,
    objective: `Speak to Selene’s ghost about “${step.title}”.`,
    text: `Selene’s ghost still keeps her copies of the letters. ${step.text}` };
}

export function keeperChapterFinished(state: GameState): boolean {
  return state.keeper.step >= KEEPER_DONE;
}

/** The step's spot when the player stands at it (world steps only). */
export function nearbyKeeperStep(state: GameState): ResidentStep | null {
  const step = keeperStep(state);
  return step && !step.conversation && withinRestorationTarget(state, step.target) ? step : null;
}

/** Expected step makes replayed clicks, stale dialogue and repeated requests harmless. */
export function performKeeperAction(state: GameState, action: KeeperAction, fromConversation = false): RestorationResult {
  if (state.pendingRespawn) return { ok: false, message: RESPAWN_FIRST };
  if (!keeperChapterOpen(state)) return { ok: false, message: 'Selene’s letters wait until after the fall of Elaris.' };
  const step = keeperStepAt(state, state.keeper.step);
  if (!step || action.keeper !== state.keeper.step) return { ok: false, message: staleQuestStepMessage(action.keeper, state.keeper.step, step?.objective ?? null) };
  if (!!step.conversation !== fromConversation) return { ok: false, message: step.conversation ? 'Speak to Selene to continue.' : 'Finish this step at its marker.' };
  if (!step.conversation && !withinRestorationTarget(state, step.target))
    return { ok: false, message: `Move closer to ${step.target.label} (region ${step.target.areaKey}, X ${step.target.tileX}, Y ${step.target.tileY}).` };
  if (step.id === 'return' && !isCivicRebuilt(state, 'globe-key')) return { ok: false, message: civicProjectUnfinishedMessage(state, 'globe-key') };
  let laid = '';
  if (step.id === 'rebuild' && !isCivicRebuilt(state, 'globe-key')) {
    const result = layCivicPiece(state, 'globe-key');
    if (!result.ok) return result;
    laid = `${result.message} `;
  }
  state.keeper.step++;
  if (KEEPER_STEPS[state.keeper.step]?.id === 'rebuild') grantCornerstone(state, CORNERSTONE_REWARDS.chapterReport);
  if (state.keeper.step === KEEPER_DONE) grantCornerstone(state, CORNERSTONE_REWARDS.chapterComplete);
  return { ok: true, message: `${laid}${step.result}` };
}
