import { townInteriorDefinition, type InteriorDefinition, type InteriorHotspot } from '../content/interiors';
import { npcDefinition, type NpcId } from '../content/npcs';
import { townBuildingsInArea, type TownBuildingDefinition } from '../content/townBuildings';
import { TILE_SIZE } from '../config/platform';
import { hasElarisFallen, isCivicRebuilt, isMaraForgeLit, isTownBuildingStanding, townBuildingHasGhost } from './elarisFall';
import { ghostLine, npcIsDead, npcIsHostile } from './npcConsequences';
import { townBuildingContaining } from './town';
import type { GameState } from './state';

const interiors = new WeakMap<GameState, Map<TownBuildingDefinition, { signature: string; interior: InteriorDefinition | null }>>();

/** One shared roster for rendering, collision, conversation, and combat. */
export function npcTownInterior(state: GameState, building: TownBuildingDefinition): InteriorDefinition | null {
  const base = townInteriorDefinition(building);
  const standing = isTownBuildingStanding(state, building);
  const fallen = hasElarisFallen(state);
  // Lyra leaves Sylvaren once the Elaris magic shop is rebuilt.
  const lyraHome = isCivicRebuilt(state, 'magic-shop');
  const coldForge = building.areaKey === '0,0' && building.id === 'weaponsmith' && !isMaraForgeLit(state);
  const signature = `${standing}:${fallen}:${lyraHome}:${coldForge}:${Object.keys(state.npcConsequences?.deaths ?? {}).sort().join(',')}`;
  let cache = interiors.get(state);
  if (!cache) { cache = new Map(); interiors.set(state, cache); }
  const cached = cache.get(building);
  if (cached?.signature === signature) return cached.interior;
  const haunt = townBuildingHasGhost(state, building);
  const spawns = base.npcSpawns.filter(spawn => npcIsDead(state, spawn.npcId) ? haunt : standing)
    .map(spawn => ({ ...spawn, ghost: npcIsDead(state, spawn.npcId) }));
  const hotspots: InteriorHotspot[] = standing ? base.hotspots.filter(hotspot => hotspot.kind !== 'service' || !npcIsDead(state, hotspot.npcId)) : [];
  for (const spawn of spawns.filter(spawn => spawn.ghost)) {
    const counter = base.hotspots.find(hotspot => hotspot.kind === 'service' && hotspot.npcId === spawn.npcId) ?? spawn;
    hotspots.push({ id: `ghost-${spawn.npcId}`, kind: 'examine', x: counter.x, y: counter.y,
      label: `${npcDefinition(spawn.npcId).name}’s ghost`, text: ghostLine(state, spawn.npcId) });
  }
  // Lyra accompanies Selene after the fall, but remains her own person even if Selene dies.
  if (building.interiorId === 'sylvaren-arcanum' && fallen && !lyraHome && !npcIsDead(state, 'lyra-apprentice')) {
    spawns.push({ npcId: 'lyra-apprentice', activity: 'arcane-study', x: 2, y: 2, facing: 'down', ghost: false });
    hotspots.push({ id: 'lyra-refuge', kind: 'service', npcId: 'lyra-apprentice', service: 'magic-shop', label: 'Talk to Lyra', x: 2, y: 3 });
  }
  const ambience = spawns.some(spawn => spawn.ghost)
    ? { ...base.ambience, soundscape: 'haunted-shop', keyLightColor: 0x9ccdd6, keyLightIntensity: .48, effects: [] }
    : coldForge ? { ...base.ambience, soundscape: 'quiet-forge', keyLightIntensity: 0, effects: [] } : base.ambience;
  const interior: InteriorDefinition | null = standing || spawns.length > 0 ? { ...base,
    props: standing ? base.props : [], patrons: standing && !npcIsDead(state, building.npcId) ? base.patrons : [],
    npcSpawns: spawns, hotspots,
    elementalSigils: building.interiorId === 'elaris-magic-shop' && fallen && lyraHome,
    ambience,
  } : null;
  cache.set(building, { signature, interior });
  return interior;
}

export interface LivingNpcPosition { id: NpcId; x: number; y: number; building: TownBuildingDefinition }
function livingNpcsAtBuilding(state: GameState, building: TownBuildingDefinition): LivingNpcPosition[] {
  return (npcTownInterior(state, building)?.npcSpawns ?? []).filter(spawn => !spawn.ghost)
    .map(spawn => ({ id: spawn.npcId, x: Math.round((building.footprint.tileX + spawn.x) * TILE_SIZE),
      y: Math.round((building.footprint.tileY + spawn.y) * TILE_SIZE), building }));
}
export function livingNpcsInArea(state: GameState): LivingNpcPosition[] {
  return townBuildingsInArea(state.currentArea.key).flatMap(building => livingNpcsAtBuilding(state, building));
}
export function livingNpcsInRoom(state: GameState, x = state.player.x, y = state.player.y): LivingNpcPosition[] {
  const building = townBuildingContaining(state.currentArea.key, x, y);
  return building ? livingNpcsAtBuilding(state, building) : [];
}
export function nearestHostileNpc(state: GameState, range: number): LivingNpcPosition | null {
  let nearest: LivingNpcPosition | null = null;
  for (const npc of livingNpcsInRoom(state)) {
    if (!npcIsHostile(state, npc.id)) continue;
    const distance = Math.hypot(npc.x - state.player.x, npc.y - state.player.y);
    if (distance <= range) { nearest = npc; range = distance; }
  }
  return nearest;
}
