import { RESPAWN_FIRST, staleQuestStepMessage } from './questStepGuard';
import { RESIDENT_CHAPTERS, residentChapter, type ResidentId, type ResidentStep, type RestorationTarget } from '../content/residentRestoration';
import { INTERACTION_RANGE_PX } from '../config/balance';
import { TILE_SIZE } from '../config/platform';
import { MARA_CHAPTER_STEPS, MARA_FITTINGS_ORE, MARA_OLD_FORGE, MARA_REFUGE, MARA_STAGES, type MaraStage } from '../content/restoration';
import { CORNERSTONE_REWARDS, civicBuilding, civicBuildingForChapter, type CharterDistrictId, type CivicBuildingId } from '../content/civicBuild';
import { ELARIS_LAST_SAFE_LEVEL, civicStagesDone, hasElarisFallen, isCivicRebuilt, isElarisCoreRebuilt } from './elarisFall';
import { PROTECTION_CHAPTERS, protectionChapter, type ProtectionId } from '../content/elarisProtections';
import { reconcileResourceStacks } from './inventoryStacks';
import { civicNextAction, grantCornerstone, layCivicPiece, nearbyCharterStones, nearbyCivicBuilding, pledgeCharter } from './civicBuild';
import type { GameState } from './state';
import { npcIsDead } from './npcConsequences';
import { npcHomeInElaris, npcMissionConversationTarget } from './npcQuestLocations';
import { nearbyRuinsArrivalStep, performRuinsArrival, type RuinsArrivalAction } from './ruinsArrival';
import { keeperStep, nearbyKeeperStep, performKeeperAction, type KeeperAction } from './keeperChapter';

export type MaraAction = 'accept' | 'recover-tools' | 'forge-fittings' | 'repair-forge' | 'light-forge';
export interface RestorationResult { ok: boolean; message: string }

export function reconcileRestoration(state: GameState): boolean {
  if (state.restoration.fallenAtTick !== null || state.player.level <= ELARIS_LAST_SAFE_LEVEL) return false;
  state.restoration.fallenAtTick = state.tick;
  return true;
}

export function maraChapterStep(state: GameState) {
  return hasElarisFallen(state) ? maraChapterStepAt(state, state.restoration.maraStage) : null;
}

export function maraChapterStepAt(state: GameState, stage: MaraStage) {
  const step = maraChapterStepBase(state, stage);
  // The forge is a civic building: until every stage stands, say how to lay the next one.
  if (step && (stage === 'rebuild' || stage === 'hearth') && !isCivicRebuilt(state, 'weaponsmith'))
    return { ...step, objective: civicWaitObjective(state, 'weaponsmith', step.objective, stage === 'hearth') };
  return step;
}

/**
 * A chapter step that waits on a civic building. The "rebuild" step keeps its
 * authored objective and adds the next lay; the step after it (the homecoming)
 * leads with the next lay, because nothing else moves it forward.
 */
export function civicWaitObjective(state: GameState, id: CivicBuildingId, objective: string, waiting: boolean): string {
  const next = civicNextAction(state, id);
  return waiting ? `${next} ${objective}` : `${objective} ${next}`;
}

function maraChapterStepBase(state: GameState, stage: MaraStage) {
  const step = MARA_CHAPTER_STEPS.find(step => step.stage === stage);
  // The town rebuilt the forge first: Mara's conversations move home with her.
  if (step && npcHomeInElaris(state, 'mara-smith') && (stage === 'unmet' || stage === 'fittings')) return { ...step,
    destination: npcMissionConversationTarget(state, 'mara-smith', MARA_REFUGE),
    objective: stage === 'unmet' ? 'Speak to Mara at her rebuilt forge in Elaris and offer to help.'
      : 'Bring the recovered tools, scorched Elarium, and 3 iron ore to Mara at her rebuilt forge in Elaris.' };
  if (!step || !npcIsDead(state, 'mara-smith')) return step ?? null;
  const destination = stage === 'unmet' || stage === 'fittings'
    ? npcMissionConversationTarget(state, 'mara-smith', MARA_REFUGE) : step.destination;
  const objective = stage === 'unmet' ? 'Speak to Mara’s ghost inside her old forge in Elaris. Offer to finish her rebuilding story.'
    : stage === 'fittings' ? 'Bring the recovered tools, scorched Elarium, and 3 iron ore to Mara’s ghost in Elaris. Help her forge the replacement fittings.'
      : stage === 'hearth' ? 'At the repaired forge doorway, install the fittings to finish Mara’s story. She remains a ghost; smithing stays closed.' : step.objective;
  return { ...step, destination, objective };
}

export function maraChapterTarget(state: GameState) {
  return maraChapterStep(state)?.destination ?? null;
}

export function maraChapterWaypoint(state: GameState) {
  const target = maraChapterTarget(state);
  return target?.areaKey === state.currentArea.key ? target : null;
}

export function withinRestorationTarget(state: GameState, target: RestorationTarget): boolean {
  return state.currentArea.key === target.areaKey
    && Math.hypot(state.player.x - (target.tileX + .5) * TILE_SIZE, state.player.y - (target.tileY + .5) * TILE_SIZE) <= INTERACTION_RANGE_PX;
}

export function nearbyMaraWorksite(state: GameState): boolean {
  return ['tools', 'rebuild', 'hearth'].includes(state.restoration.maraStage)
    && hasElarisFallen(state) && withinRestorationTarget(state, MARA_OLD_FORGE);
}

/** Every command validates its stage and location before spending anything. */
export function performMaraAction(state: GameState, action: MaraAction): RestorationResult {
  if (state.pendingRespawn) return { ok: false, message: RESPAWN_FIRST };
  if (!hasElarisFallen(state)) return { ok: false, message: 'Mara’s rebuilding chapter begins after the fall of Elaris.' };
  const stages = { accept: 'unmet', 'recover-tools': 'tools', 'forge-fittings': 'fittings', 'repair-forge': 'rebuild', 'light-forge': 'hearth' } as const;
  if (state.restoration.maraStage !== stages[action]) {
    const current = MARA_STAGES.indexOf(state.restoration.maraStage);
    const objective = MARA_CHAPTER_STEPS.find(step => step.stage === state.restoration.maraStage)?.objective ?? null;
    return { ok: false, message: staleQuestStepMessage(MARA_STAGES.indexOf(stages[action]), current, objective) };
  }
  const target = action === 'accept' || action === 'forge-fittings' ? npcMissionConversationTarget(state, 'mara-smith', MARA_REFUGE) : MARA_OLD_FORGE;
  if (!withinRestorationTarget(state, target)) return { ok: false, message: `Move closer to ${target.label} (X ${target.tileX}, Y ${target.tileY}).` };
  if (action === 'forge-fittings' && state.inventory['iron-ore'] < MARA_FITTINGS_ORE) return { ok: false, message: 'Bring 3 iron ore to Mara. She supplies the furnace and fuel.' };
  // The forge itself is a civic building: the chapter asks for one lay, and
  // Mara's homecoming waits until every stage stands (shared-elaris-plan.md).
  if (action === 'light-forge' && !isCivicRebuilt(state, 'weaponsmith')) return { ok: false, message: civicUnfinishedMessage(state, 'weaponsmith', 'Mara') };
  let laid = '';
  if (action === 'repair-forge' && !isCivicRebuilt(state, 'weaponsmith')) {
    const result = layCivicPiece(state, 'weaponsmith');
    if (!result.ok) return result;
    laid = `${result.message} `;
  }
  reconcileRestoration(state);
  if (action === 'forge-fittings') {
    state.inventory['iron-ore'] -= MARA_FITTINGS_ORE;
    reconcileResourceStacks(state, 'iron-ore');
    grantCornerstone(state, CORNERSTONE_REWARDS.chapterReport);
  }
  if (action === 'light-forge') grantCornerstone(state, CORNERSTONE_REWARDS.chapterComplete);
  state.restoration.maraStage = MARA_STAGES[MARA_STAGES.indexOf(state.restoration.maraStage) + 1]!;
  if (laid) return { ok: true, message: `${laid}Finish the forge's stages, then install the fittings to welcome Mara home.` };
  if (npcIsDead(state, 'mara-smith')) return { ok: true, message: {
    accept: 'Mara’s ghost remembers her tool roll beneath the old forge doorway. Her story can still be finished. Rebuild Elaris has the directions.',
    'recover-tools': 'You find Mara’s worn hammer and a scorched piece of Elarium folded inside the tool roll. Bring the roll and 3 iron ore to her ghost in the old forge.',
    'forge-fittings': 'Mara’s ghost shows you where magic burned through a groove in the Elarium. A clean groove holds that light safely inside. The replacement fittings are ready, along with a cool piece of Elarium for the new forge.',
    'repair-forge': 'The forge stands again. Install the fittings to finish Mara’s unfinished business.',
    'light-forge': 'The forge is restored and Mara’s story is complete. She remains a ghost, and her smithing services stay closed. The other districts still need you.',
  }[action] };
  return { ok: true, message: {
    accept: 'Mara asks you to recover her old tool roll from the forge doorway in Elaris. Rebuild Elaris has the directions.',
    'recover-tools': 'You find Mara’s worn hammer and a scorched piece of Elarium folded inside the tool roll. Bring the roll and 3 iron ore to Cinderpost.',
    'forge-fittings': 'Mara quenches the last hinge. “There. When the Ward flared, every scrap of Elarium in town sparked at once. These grooves will keep the new piece from doing that.” The fittings are ready, and she hands you a piece of Elarium for the forge.',
    'repair-forge': 'The forge stands again. Install the saved fittings to welcome Mara home.',
    'light-forge': 'The first hammer strike rings out. Mara’s forge is open.',
  }[action] };
}

export interface ResidentAction { resident: ResidentId; step: number }
/** Lay one piece into a civic building the player stands beside (shared-elaris-plan.md). */
export interface CivicAction { civic: CivicBuildingId }
/** Pledge one Elarium at a district's charter stone in the Elaris square. */
export interface CharterAction { charter: CharterDistrictId }
/** A step of a reunion quest (elaris-protections-plan.md). */
export interface ProtectionAction { protection: ProtectionId; step: number }
export type RestorationAction = MaraAction | ResidentAction | CivicAction | CharterAction | ProtectionAction | RuinsArrivalAction | KeeperAction;
export function companionVictoryCount(state: GameState): number {
  return Object.values(state.questProgress.companionWins).reduce((sum, wins) => sum + wins, 0);
}
export function residentChapterStep(state: GameState, id: ResidentId) {
  return hasElarisFallen(state) ? residentChapterStepAt(state, id, state.restoration.residents[id].step) : null;
}
export function residentChapterStepAt(state: GameState, id: ResidentId, index: number): ResidentStep | null {
  const step = residentChapterStepBase(state, id, index);
  const civic = civicBuildingForChapter(id);
  if (!step || !civic || (step.id !== 'rebuild' && step.id !== 'return') || isCivicRebuilt(state, civic.id)) return step;
  return { ...step, objective: civicWaitObjective(state, civic.id, step.objective, step.id === 'return') };
}

function residentChapterStepBase(state: GameState, id: ResidentId, index: number): ResidentStep | null {
  const chapter = residentChapter(id), step = chapter.steps[index];
  // The town rebuilt their building first: conversations move home with them.
  if (step?.conversation && npcHomeInElaris(state, chapter.npcId)) return { ...step,
    target: npcMissionConversationTarget(state, chapter.npcId, step.target),
    objective: `Speak to ${chapter.name} in Elaris about “${step.title}”.` };
  if (!step || !npcIsDead(state, chapter.npcId)) return step ?? null;
  if (step.conversation) return { ...step,
    target: npcMissionConversationTarget(state, chapter.npcId, step.target),
    objective: `Speak to ${chapter.name}’s ghost in their old shop in Elaris about “${step.title}”.`,
    text: `${chapter.name}’s ghost waits in Elaris. Their unfinished business remains. ${step.text}`,
  };
  if (index === chapter.steps.length - 1) return { ...step,
    objective: `At the repaired ${chapter.buildingId} in Elaris, finish ${chapter.name}’s story. They remain a ghost; their services stay closed.`,
    action: `Finish ${chapter.name}’s story`,
    result: `${chapter.name}’s building is restored and their story is complete. They remain a ghost; their services stay closed.`,
  };
  return step;
}
export function residentChapterReturned(state: GameState, id: ResidentId): boolean {
  return state.restoration.residents[id].step === residentChapter(id).steps.length;
}
export function restorationWaypoints(state: GameState): RestorationTarget[] {
  return [maraChapterTarget(state), ...RESIDENT_CHAPTERS.map(chapter => residentChapterStep(state, chapter.id)?.target),
    ...PROTECTION_CHAPTERS.map(chapter => protectionChapterStep(state, chapter.id)?.target), keeperStep(state)?.target]
    .filter((target): target is RestorationTarget => !!target && target.areaKey === state.currentArea.key);
}
export function restorationWaypoint(state: GameState): RestorationTarget | null {
  return restorationWaypoints(state).sort((a, b) =>
    Math.hypot((a.tileX + .5) * TILE_SIZE - state.player.x, (a.tileY + .5) * TILE_SIZE - state.player.y)
    - Math.hypot((b.tileX + .5) * TILE_SIZE - state.player.x, (b.tileY + .5) * TILE_SIZE - state.player.y))[0] ?? null;
}
export function nearbyRestorationWorksite(state: GameState): RestorationTarget | null {
  const arrival = nearbyRuinsArrivalStep(state);
  if (arrival) return arrival.target;
  if (nearbyMaraWorksite(state)) return MARA_OLD_FORGE;
  for (const chapter of RESIDENT_CHAPTERS) {
    const step = residentChapterStep(state, chapter.id);
    if (step && !step.conversation && withinRestorationTarget(state, step.target)) return step.target;
  }
  for (const chapter of PROTECTION_CHAPTERS) {
    const step = protectionChapterStep(state, chapter.id);
    if (step && !step.conversation && withinRestorationTarget(state, step.target)) return step.target;
  }
  return nearbyKeeperStep(state)?.target ?? null;
}
export function performRestorationAction(state: GameState, action: RestorationAction): RestorationResult {
  if (typeof action === 'string') return performMaraAction(state, action);
  if ('charter' in action) {
    if (!nearbyCharterStones(state)) return { ok: false, message: 'Walk to the charter stones in the Elaris square to pledge.' };
    return pledgeCharter(state, action.charter);
  }
  if ('civic' in action) {
    if (nearbyCivicBuilding(state)?.id !== action.civic) return { ok: false, message: `Walk to the ${civicBuilding(action.civic).name} in Elaris to lay a piece.` };
    return layCivicPiece(state, action.civic);
  }
  if ('protection' in action) return performProtectionAction(state, action);
  if ('ruins' in action) return performRuinsArrival(state, action);
  if ('keeper' in action) return performKeeperAction(state, action);
  return performResidentAction(state, action);
}
/** Expected step makes replayed clicks, stale dialogue, and repeated requests harmless. */
export function performResidentAction(state: GameState, action: ResidentAction): RestorationResult {
  const chapter = RESIDENT_CHAPTERS.find(candidate => candidate.id === action.resident);
  if (state.pendingRespawn) return { ok: false, message: RESPAWN_FIRST };
  if (!chapter || !hasElarisFallen(state)) return { ok: false, message: 'Resident rebuilding chapters begin after the fall of Elaris.' };
  const progress = state.restoration.residents[chapter.id];
  const step = residentChapterStepAt(state, chapter.id, progress.step);
  if (!step || action.step !== progress.step) return { ok: false, message: staleQuestStepMessage(action.step, progress.step, step?.objective ?? null) };
  if (!withinRestorationTarget(state, step.target)) return { ok: false, message: `Move closer to ${step.target.label} (region ${step.target.areaKey}, X ${step.target.tileX}, Y ${step.target.tileY}).` };
  if (step.challenge && (progress.challengeWinsAtStart === null || companionVictoryCount(state) <= progress.challengeWinsAtStart))
    return { ok: false, message: 'Earn one new companion battle victory after collecting the trainees’ replies, then return to Kael.' };
  // A timed challenge stands in for the tap; winning it completes the step.
  if (step.trial && !state.questChallenges.won.includes(step.trial)) return { ok: false, message: 'Win the challenge here to finish this step.' };
  return advanceResidentStep(state, chapter.id, step);
}

/**
 * A won challenge finishes the step it belongs to, wherever the player is
 * standing when the last raider drops or the last fiber comes in.
 */
export function completeResidentTrialStep(state: GameState, challengeId: string): RestorationResult | null {
  if (!hasElarisFallen(state)) return null;
  for (const chapter of RESIDENT_CHAPTERS) {
    const step = residentChapterStepAt(state, chapter.id, state.restoration.residents[chapter.id].step);
    if (step?.trial === challengeId) return advanceResidentStep(state, chapter.id, step);
  }
  return null;
}

function advanceResidentStep(state: GameState, id: ResidentId, step: ResidentStep): RestorationResult {
  const chapter = residentChapter(id);
  const progress = state.restoration.residents[id];
  const cost = Object.entries(step.cost ?? {}) as ['wood' | 'stone' | 'fiber' | 'iron-ore', number][];
  if (cost.some(([resource, amount]) => state.inventory[resource] < amount)) return { ok: false, message: `Bring ${cost.map(([resource, amount]) => `${amount} ${resource}`).join(' and ')} in your bag.` };
  // The building is civic (shared-elaris-plan.md): the rebuild step lays one
  // piece, and the homecoming waits until every stage stands.
  const civic = civicBuildingForChapter(chapter.id);
  if (civic && step.id === 'return' && !isCivicRebuilt(state, civic.id)) return { ok: false, message: civicUnfinishedMessage(state, civic.id, chapter.name) };
  let laid = '';
  if (civic && step.id === 'rebuild' && !isCivicRebuilt(state, civic.id)) {
    const result = layCivicPiece(state, civic.id);
    if (!result.ok) return result;
    laid = `${result.message} `;
  }
  reconcileRestoration(state);
  for (const [resource, amount] of cost) { state.inventory[resource] -= amount; reconcileResourceStacks(state, resource); }
  progress.step++;
  if (chapter.steps[progress.step]?.challenge) progress.challengeWinsAtStart = companionVictoryCount(state);
  // The step before the rebuild hands over the Elarium its lay needs.
  if (chapter.steps[progress.step]?.id === 'rebuild') grantCornerstone(state, CORNERSTONE_REWARDS.chapterReport);
  if (progress.step === chapter.steps.length) grantCornerstone(state, CORNERSTONE_REWARDS.chapterComplete);
  return { ok: true, message: `${laid}${step.result}` };
}

/** What still stands between a resident and home. */
export function civicUnfinishedMessage(state: GameState, id: CivicBuildingId, keeper: string): string {
  const building = civicBuilding(id);
  return `The ${building.name} is ${civicStagesDone(state, id)}/${building.stages.length} rebuilt. Lay its remaining stages before ${keeper} can come home.`;
}

/**
 * The reunion quests (elaris-protections-plan.md). Each opens once every core
 * Elaris shop stands, follows its leader home like a resident chapter, and
 * ends at a civic project whose completion restores one town protection for
 * everyone. The story steps are personal; the project is shared.
 */
export function protectionChapterOpen(state: GameState): boolean {
  return isElarisCoreRebuilt(state);
}

export function protectionChapterStep(state: GameState, id: ProtectionId): ResidentStep | null {
  return protectionChapterOpen(state) ? protectionChapterStepAt(state, id, state.restoration.protections[id].step) : null;
}

export function protectionChapterStepAt(state: GameState, id: ProtectionId, index: number): ResidentStep | null {
  const chapter = protectionChapter(id), step = chapter.steps[index];
  if (!step) return null;
  if ((step.id === 'rebuild' || step.id === 'return') && !isCivicRebuilt(state, chapter.civicId))
    return { ...step, objective: civicWaitObjective(state, chapter.civicId, step.objective, step.id === 'return') };
  if (!step.conversation) return step;
  // Conversations happen wherever the leader is: their Elaris shop, or as a ghost.
  const target = npcMissionConversationTarget(state, chapter.npcId, step.target);
  if (!npcIsDead(state, chapter.npcId)) return { ...step, target };
  return { ...step, target,
    objective: `Speak to ${chapter.leaderName}’s ghost in Elaris about “${step.title}”.`,
    text: `${chapter.leaderName}’s ghost waits in Elaris. The town still needs what they started. ${step.text}` };
}

export function protectionChapterFinished(state: GameState, id: ProtectionId): boolean {
  return state.restoration.protections[id].step === protectionChapter(id).steps.length;
}

/** Expected step makes replayed clicks, stale dialogue, and repeated requests harmless. */
export function performProtectionAction(state: GameState, action: ProtectionAction, fromConversation = false): RestorationResult {
  const chapter = PROTECTION_CHAPTERS.find(candidate => candidate.id === action.protection);
  if (state.pendingRespawn) return { ok: false, message: RESPAWN_FIRST };
  if (!chapter) return { ok: false, message: 'That quest is not available right now.' };
  if (!protectionChapterOpen(state)) return { ok: false, message: 'This quest opens once every Elaris resident is home.' };
  const progress = state.restoration.protections[chapter.id];
  const step = protectionChapterStepAt(state, chapter.id, progress.step);
  if (!step || action.step !== progress.step) return { ok: false, message: staleQuestStepMessage(action.step, progress.step, step?.objective ?? null) };
  if (!!step.conversation !== fromConversation) return { ok: false, message: step.conversation ? `Speak to ${chapter.leaderName} to continue.` : 'Finish this step at its marker.' };
  // Talking to the leader is the proof of place for a conversation step.
  if (!step.conversation && !withinRestorationTarget(state, step.target)) return { ok: false, message: `Move closer to ${step.target.label} (region ${step.target.areaKey}, X ${step.target.tileX}, Y ${step.target.tileY}).` };
  const cost = Object.entries(step.cost ?? {}) as ['wood' | 'stone' | 'fiber' | 'iron-ore', number][];
  if (cost.some(([resource, amount]) => state.inventory[resource] < amount)) return { ok: false, message: `Bring ${cost.map(([resource, amount]) => `${amount} ${resource}`).join(' and ')} in your bag.` };
  // The project is shared: the ceremony waits until every stage stands.
  if (step.id === 'return' && !isCivicRebuilt(state, chapter.civicId)) return { ok: false, message: civicProjectUnfinishedMessage(state, chapter.civicId) };
  let laid = '';
  if (step.id === 'rebuild' && !isCivicRebuilt(state, chapter.civicId)) {
    const result = layCivicPiece(state, chapter.civicId);
    if (!result.ok) return result;
    laid = `${result.message} `;
  }
  for (const [resource, amount] of cost) { state.inventory[resource] -= amount; reconcileResourceStacks(state, resource); }
  progress.step++;
  if (chapter.steps[progress.step]?.id === 'rebuild') grantCornerstone(state, CORNERSTONE_REWARDS.chapterReport);
  if (progress.step === chapter.steps.length) grantCornerstone(state, CORNERSTONE_REWARDS.chapterComplete);
  return { ok: true, message: `${laid}${step.result}` };
}

export function civicProjectUnfinishedMessage(state: GameState, id: CivicBuildingId): string {
  const building = civicBuilding(id);
  return `The ${building.name} is ${civicStagesDone(state, id)}/${building.stages.length} rebuilt. Lay its remaining stages first.`;
}
