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

export function withinRestorationTarget(state: GameState, target: typeof MARA_REFUGE | typeof MARA_OLD_FORGE): boolean {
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
