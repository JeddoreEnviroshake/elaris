import { SILVERFALL, isSilverfallReserved, silverfallContains, silverfallPlatforms, silverfallTerrainAt, silverfallTrees } from '../content/silverfall';
import { TILE_SIZE } from '../config/platform';
import { effectiveBuildingDimensions } from './buildingGeometry';
import type { GameState } from './state';
import type { TemplePlatform } from '../content/templeElevation';
import { templePlatforms } from './temples';
import { creditCoins } from './coins';
import { buildableById } from '../content/buildingParts';
import { wildernessPlatforms } from '../content/wildernessLandforms';
import { withMillTower } from '../content/verdantMill';
import { basinPlatforms, joinedPlatforms, FROSTMERE, EMPTY_BASIN } from '../content/frostmere';

export interface SilverfallProgress { surveyed: boolean; shortcutOpen: boolean }

export function silverfallGuidance(state: GameState): { title: string; goal: string; status: string } | null {
  if (state.currentArea.key !== SILVERFALL.areaKey || state.pendingRespawn) return null;
  const feet = state.player.elevation ?? 0;
  const goal = state.silverfall?.surveyed && state.silverfall?.shortcutOpen ? 'Explore the lake, or take the old passage back to the south trail.'
    : feet < 2100 ? 'Follow the south trail to the stone stairs at the mountain’s foot.'
    : feet < 4300 ? 'Turn west across the first terrace, then climb its north stairs.'
    : feet < 6500 ? 'Follow the paving east, then climb the last stairs to the upper terrace.'
    : state.player.x / TILE_SIZE < 104 ? 'Cross the broken aqueduct. Jump the narrow gold-edged break.'
    : !state.silverfall?.surveyed ? 'Read the surveyor’s journal at the lake overlook.'
    : 'Unbar the old passage in the north wall of the ruins.';
  return { title: 'Silverfall Heights', goal, status: state.silverfall?.shortcutOpen ? 'Passage open in both directions · South: Elaris'
    : 'Optional adventure · Missed jumps return you safely' };
}

export function worldPlatforms(state: GameState): readonly TemplePlatform[] {
  if (import.meta.env.DEV && state.currentArea.key === FROSTMERE) return state.currentArea.previewBridge ? joinedPlatforms : basinPlatforms;
  if (import.meta.env.DEV && state.currentArea.key === EMPTY_BASIN) return [];
  if (state.currentArea.key === SILVERFALL.areaKey) return silverfallPlatforms(state.currentArea.landClearingTiles);
  const temple = templePlatforms(state);
  if (temple.length) return temple;
  const ground = wildernessPlatforms(state.seed, state.currentArea);
  return state.currentArea.verdantMill ? withMillTower(ground, state.currentArea.verdantMill) : ground;
}
export function silverfallMissedJump(state: GameState, elevation: number): boolean {
  return state.currentArea.key === SILVERFALL.areaKey && elevation < SILVERFALL.gap.recoverBelow
    && silverfallContains(SILVERFALL.gap, state.player.x / TILE_SIZE, state.player.y / TILE_SIZE)
    && !state.currentArea.landClearingTiles?.includes(`${Math.floor(state.player.x / TILE_SIZE)},${Math.floor(state.player.y / TILE_SIZE)}`);
}

type AdventureAction = 'trail-sign' | 'survey' | 'open-passage' | 'return' | 'ascend';
export interface SilverfallInteraction { id: AdventureAction; label: string; hint: string; x: number; y: number }
export function nearbySilverfallInteraction(state: GameState): SilverfallInteraction | null {
  if (state.pendingRespawn || state.currentArea.key !== SILVERFALL.areaKey || state.player.traversalMode === 'boat') return null;
  const feet = state.player.elevation ?? 0;
  const actions: Array<{ id: AdventureAction; label: string; hint: string; x: number; y: number; height: number }> = [
    { id: state.silverfall?.shortcutOpen ? 'ascend' : 'trail-sign', label: state.silverfall?.shortcutOpen ? 'To ruins' : 'Read trail sign',
      hint: state.silverfall?.shortcutOpen ? 'An open route up the mountain · E' : 'Terraces → broken aqueduct → lake overlook · E', ...SILVERFALL.trailhead, height: 0 },
    { id: 'survey', label: 'Read journal',
      hint: 'The old surveyor’s journal · E', ...SILVERFALL.overlook, height: 6600 },
    { id: state.silverfall?.shortcutOpen ? 'return' : 'open-passage', label: state.silverfall?.shortcutOpen ? 'To trailhead' : 'Open passage',
      hint: state.silverfall?.shortcutOpen ? 'A shortcut toward Elaris · E' : 'Open a permanent shortcut home · E', ...SILVERFALL.passage, height: 6600 },
  ];
  const a = actions.filter(a => Math.abs(feet - a.height) <= 350 && Math.hypot(state.player.x / TILE_SIZE - a.x, state.player.y / TILE_SIZE - a.y) <= 2.5)
    .sort((a, b) => Math.hypot(state.player.x / TILE_SIZE - a.x, state.player.y / TILE_SIZE - a.y) - Math.hypot(state.player.x / TILE_SIZE - b.x, state.player.y / TILE_SIZE - b.y))[0];
  return a ? { ...a, x: a.x * TILE_SIZE, y: a.y * TILE_SIZE } : null;
}

export function performSilverfallInteraction(state: GameState): { ok: boolean; message: string; moved?: boolean } {
  const action = nearbySilverfallInteraction(state);
  if (!action) return { ok: false, message: 'Move closer to the trail sign, journal, or passage.' };
  if (action.id === 'trail-sign') return { ok: true, message: 'Silverfall Heights: follow the north stairs, turn west across the first terrace, then climb to the broken aqueduct. Jump its narrow break. The ruins overlook the lake; the old passage opens from above.' };
  const progress = state.silverfall ??= { surveyed: false, shortcutOpen: false };
  if (action.id === 'survey') {
    const first = !progress.surveyed;
    if (first) {
      const reward = creditCoins(state, 120, 'Silverfall discovered');
      if (!reward.ok) return reward;
    }
    progress.surveyed = true;
    return { ok: true, message: first ? 'Silverfall Overlook discovered · +120 coins. “We carried stone over the falls, and watched the lamps of Elaris from here.” The barred passage in the north wall leads back to the trailhead.'
      : 'The surveyor’s journal: “We carried stone over the falls, and watched the lamps of Elaris from here.” The north passage returns to the trailhead.' };
  }
  if (action.id === 'open-passage') {
    progress.shortcutOpen = true;
    return { ok: true, message: 'You lift the old crossbar. The surveyor’s passage is permanently open in both directions. Use the arch again to return toward Elaris.' };
  }
  const target = action.id === 'return' ? SILVERFALL.trailhead : SILVERFALL.passage;
  state.player.x = target.x * TILE_SIZE; state.player.y = (target.y + 2) * TILE_SIZE;
  if (action.id === 'ascend') state.player.elevation = 6600; else delete state.player.elevation;
  delete state.player.verticalVelocity; delete state.player.hoverElevation;
  state.levitationPaidUntilTick = 0;
  return { ok: true, moved: true, message: action.id === 'return' ? 'The old passage brings you to the foot of Silverfall. Follow the south trail home to Elaris.' : 'You emerge among the ruins above Silverfall Lake.' };
}

/** Preserve newly built shoreline homes when a bank contour changes. */
export function protectSilverfallProperty(state: GameState): void {
  const protect = (area: GameState['currentArea'], buildings: GameState['buildings']) => {
    const clearings = new Set(area.landClearingTiles ?? []);
    for (const b of buildings) {
      if (buildableById(b.definitionId).landscapeKind) continue;
      const size = effectiveBuildingDimensions(b);
      for (let y = b.tileY - 2; y < b.tileY + size.tilesHigh + 2; y++) for (let x = b.tileX - 2; x < b.tileX + size.tilesWide + 2; x++) clearings.add(`${x},${y}`);
    }
    if (clearings.size) area.landClearingTiles = [...clearings];
    area.name = SILVERFALL.name; area.theme = 'mountain';
  };
  if (state.currentArea.key === SILVERFALL.areaKey) {
    protect(state.currentArea, state.buildings);
    if (state.player.traversalMode !== 'boat' && !(state.player.elevation ?? 0)
      && !state.currentArea.landClearingTiles?.includes(`${Math.floor(state.player.x / 16)},${Math.floor(state.player.y / 16)}`)
      && silverfallTerrainAt(SILVERFALL.areaKey, state.player.x / 16, state.player.y / 16)?.endsWith('water')) {
      state.player.x = SILVERFALL.trailhead.x * 16; state.player.y = (SILVERFALL.trailhead.y + 2) * 16;
      delete state.player.verticalVelocity;
    }
  }
  const saved = state.visitedAreas[SILVERFALL.areaKey];
  if (saved) {
    protect(saved, saved.buildings);
  }
}

/** Applied once by migration, retaining property, storage, drops and creatures.
 * Only generated wild scenery is cleared from the authored adventure. */
export function reconcileSilverfall(state: GameState): void {
  protectSilverfallProperty(state);
  const keep = (e: { x: number; y: number }) => !isSilverfallReserved(SILVERFALL.areaKey, e.x / TILE_SIZE, e.y / TILE_SIZE, 3);
  if (state.currentArea.key === SILVERFALL.areaKey) {
    state.resourceNodes = [...state.resourceNodes.filter(keep), ...silverfallTrees(state.gameBalance.objects, state.currentArea.landClearingTiles)];
    state.wildCreatures = state.wildCreatures.filter(keep); state.containers = state.containers.filter(keep);
  }
  const saved = state.visitedAreas[SILVERFALL.areaKey];
  if (saved) {
    saved.resourceNodes = [...saved.resourceNodes.filter(keep), ...silverfallTrees(state.gameBalance.objects, saved.landClearingTiles)];
    saved.wildCreatures = saved.wildCreatures.filter(keep); saved.containers = saved.containers.filter(keep);
  }
}
