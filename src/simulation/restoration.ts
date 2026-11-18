import { RESIDENT_CHAPTERS, residentChapter, type ResidentId, type RestorationTarget } from '../content/residentRestoration';
import { INTERACTION_RANGE_PX } from '../config/balance';
import { TILE_SIZE } from '../config/platform';
import { MARA_CHAPTER_STEPS, MARA_FITTINGS_ORE, MARA_OLD_FORGE, MARA_REBUILD_STONE, MARA_REBUILD_WOOD, MARA_REFUGE, MARA_STAGES } from '../content/restoration';
import { townBuildingsInArea } from '../content/townBuildings';
import { ELARIS_LAST_SAFE_LEVEL, hasElarisFallen } from './elarisFall';
import { reconcileResourceStacks } from './inventoryStacks';
import { effectiveBuildingDimensions } from './buildingGeometry';
import type { GameState } from './state';

export type MaraAction = 'accept' | 'recover-tools' | 'forge-fittings' | 'repair-forge' | 'light-forge';
export interface RestorationResult { ok: boolean; message: string }

export function reconcileRestoration(state: GameState): boolean {
  if (state.restoration.fallenAtTick !== null || state.player.level <= ELARIS_LAST_SAFE_LEVEL) return false;
  state.restoration.fallenAtTick = state.tick;
  return true;
}

export function maraChapterStep(state: GameState) {
  if (!hasElarisFallen(state)) return null;
  return MARA_CHAPTER_STEPS.find((step) => step.stage === state.restoration.maraStage) ?? null;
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
  if (state.pendingRespawn || !hasElarisFallen(state)) return { ok: false, message: 'Mara’s rebuilding chapter begins after the fall of Elaris.' };
  const stages = { accept: 'unmet', 'recover-tools': 'tools', 'forge-fittings': 'fittings', 'repair-forge': 'rebuild', 'light-forge': 'hearth' } as const;
  if (state.restoration.maraStage !== stages[action]) return { ok: false, message: 'That part of Mara’s chapter is already finished or is not ready yet.' };
  const target = action === 'accept' || action === 'forge-fittings' ? MARA_REFUGE : MARA_OLD_FORGE;
  if (!withinRestorationTarget(state, target)) return { ok: false, message: `Move closer to ${target.label} (X ${target.tileX}, Y ${target.tileY}).` };
  if (action === 'forge-fittings' && state.inventory['iron-ore'] < MARA_FITTINGS_ORE) return { ok: false, message: 'Bring 3 iron ore to Mara. She supplies the furnace and fuel.' };
  if (action === 'repair-forge' && (state.inventory.wood < MARA_REBUILD_WOOD || state.inventory.stone < MARA_REBUILD_STONE)) return { ok: false, message: 'The forge repairs need 12 wood and 8 stone in your bag.' };
  if (action === 'light-forge') {
    const forge = townBuildingsInArea('0,0').find((building) => building.id === 'weaponsmith')!;
    const f = forge.footprint;
    // Normal construction reserves this footprint. Legacy/imported property
    // must still never be overwritten by bringing its furniture back.
    if (state.buildings.some((building) => {
      const definition = effectiveBuildingDimensions(building);
      return building.tileX < f.tileX + f.tilesWide && building.tileX + definition.tilesWide > f.tileX
        && building.tileY < f.tileY + f.tilesHigh && building.tileY + definition.tilesHigh > f.tileY;
    })) return { ok: false, message: 'Your construction overlaps the old forge. Move it clear before Mara returns; your property has been preserved.' };
  }
  reconcileRestoration(state);
  if (action === 'forge-fittings') {
    state.inventory['iron-ore'] -= MARA_FITTINGS_ORE;
    reconcileResourceStacks(state, 'iron-ore');
  }
  if (action === 'repair-forge') {
    state.inventory.wood -= MARA_REBUILD_WOOD; state.inventory.stone -= MARA_REBUILD_STONE;
    reconcileResourceStacks(state, 'wood'); reconcileResourceStacks(state, 'stone');
  }
  state.restoration.maraStage = MARA_STAGES[MARA_STAGES.indexOf(state.restoration.maraStage) + 1]!;
  return { ok: true, message: {
    accept: 'Mara asks you to recover her old tool roll from the forge doorway in Elaris. Rebuild Elaris has the directions.',
    'recover-tools': 'Beneath the ash you find a worn hammer and tool roll. Mara’s initials are stitched inside. Bring them and 3 iron ore to Cinderpost.',
    'forge-fittings': 'Mara unfolds her tools and strikes the first clear note since the fall. Replacement fittings are ready. Take 12 wood and 8 stone to her old forge.',
    'repair-forge': 'The frame is braced and the hearth repaired. Install the saved fittings to welcome Mara home.',
    'light-forge': 'The forge glows again. Mara has returned to Elaris; her smithing services and the public workbench are open. The other districts still need you.',
  }[action] };
}

export interface ResidentAction { resident: ResidentId; step: number }
export type RestorationAction = MaraAction | ResidentAction;
export function companionVictoryCount(state: GameState): number {
  return Object.values(state.questProgress.companionWins).reduce((sum, wins) => sum + wins, 0);
}
export function residentChapterStep(state: GameState, id: ResidentId) {
  return hasElarisFallen(state) ? residentChapter(id).steps[state.restoration.residents[id].step] ?? null : null;
}
export function residentChapterReturned(state: GameState, id: ResidentId): boolean {
  return state.restoration.residents[id].step === residentChapter(id).steps.length;
}
export function restorationWaypoints(state: GameState): RestorationTarget[] {
  return [maraChapterTarget(state), ...RESIDENT_CHAPTERS.map(chapter => residentChapterStep(state, chapter.id)?.target)]
    .filter((target): target is RestorationTarget => !!target && target.areaKey === state.currentArea.key);
}
export function restorationWaypoint(state: GameState): RestorationTarget | null {
  return restorationWaypoints(state).sort((a, b) =>
    Math.hypot((a.tileX + .5) * TILE_SIZE - state.player.x, (a.tileY + .5) * TILE_SIZE - state.player.y)
    - Math.hypot((b.tileX + .5) * TILE_SIZE - state.player.x, (b.tileY + .5) * TILE_SIZE - state.player.y))[0] ?? null;
}
export function nearbyRestorationWorksite(state: GameState): RestorationTarget | null {
  if (nearbyMaraWorksite(state)) return MARA_OLD_FORGE;
  for (const chapter of RESIDENT_CHAPTERS) {
    const step = residentChapterStep(state, chapter.id);
    if (step && !step.conversation && withinRestorationTarget(state, step.target)) return step.target;
  }
  return null;
}
export function performRestorationAction(state: GameState, action: RestorationAction): RestorationResult {
  return typeof action === 'string' ? performMaraAction(state, action) : performResidentAction(state, action);
}
/** Expected step makes replayed clicks, stale dialogue, and repeated requests harmless. */
export function performResidentAction(state: GameState, action: ResidentAction): RestorationResult {
  const chapter = RESIDENT_CHAPTERS.find(candidate => candidate.id === action.resident);
  if (!chapter || state.pendingRespawn || !hasElarisFallen(state)) return { ok: false, message: 'Resident rebuilding chapters begin after the fall of Elaris.' };
  const progress = state.restoration.residents[chapter.id];
  const step = chapter.steps[progress.step];
  if (!step || action.step !== progress.step) return { ok: false, message: 'That part of the chapter is already finished or is not ready yet.' };
  if (!withinRestorationTarget(state, step.target)) return { ok: false, message: `Move closer to ${step.target.label} (region ${step.target.areaKey}, X ${step.target.tileX}, Y ${step.target.tileY}).` };
  if (step.challenge && (progress.challengeWinsAtStart === null || companionVictoryCount(state) <= progress.challengeWinsAtStart))
    return { ok: false, message: 'Earn one new companion battle victory after collecting the trainees’ replies, then return to Kael.' };
  const cost = Object.entries(step.cost ?? {}) as ['wood' | 'stone' | 'fiber' | 'iron-ore', number][];
  if (cost.some(([resource, amount]) => state.inventory[resource] < amount)) return { ok: false, message: `Bring ${cost.map(([resource, amount]) => `${amount} ${resource}`).join(' and ')} in your bag.` };
  if (progress.step === chapter.steps.length - 1) {
    const f = townBuildingsInArea('0,0').find(building => building.id === chapter.buildingId)!.footprint;
    if (state.buildings.some(building => {
      const d = effectiveBuildingDimensions(building);
      return building.tileX < f.tileX + f.tilesWide && building.tileX + d.tilesWide > f.tileX
        && building.tileY < f.tileY + f.tilesHigh && building.tileY + d.tilesHigh > f.tileY;
    })) return { ok: false, message: `Your construction overlaps the old ${chapter.buildingId}. Move it clear before ${chapter.name} returns; your property has been preserved.` };
  }
  reconcileRestoration(state);
  for (const [resource, amount] of cost) { state.inventory[resource] -= amount; reconcileResourceStacks(state, resource); }
  progress.step++;
  if (chapter.steps[progress.step]?.challenge) progress.challengeWinsAtStart = companionVictoryCount(state);
  return { ok: true, message: step.result };
}
