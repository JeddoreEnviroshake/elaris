import { BAG_ITEM_IDS } from '../config/balance';
import { TILE_SIZE } from '../config/platform';
import { CREATURE_DEFINITIONS } from '../content/creatures';
import type { GameState, ResourceId, ResourceNodeKind, WildCreatureState } from './state';

const NODE_RESOURCE: Partial<Record<ResourceNodeKind, ResourceId>> = {
  tree: 'wood', stone: 'stone', metal: 'iron-ore', plant: 'fiber', 'berry-bush': 'berry',
};
/** Food or a snare starts a capture attempt; selecting or fighting alone does not. */
export function hasStartedTaming(wild: WildCreatureState): boolean {
  return wild.captureBonusBps > 0 || (wild.snareMisses ?? 0) > 0 || (wild.eatingUntilTick ?? 0) > 0;
}
/** Called by the fixed simulation step: knowledge persists after spending or leaving. */
export function reconcileCodexDiscoveries(state: GameState): boolean {
  const resources = new Set(state.codex.resources), creatures = new Set(state.codex.creatures);
  const nearby = (point: { x: number; y: number }) => Math.hypot(point.x-state.player.x, point.y-state.player.y) <= TILE_SIZE*8;
  for (const id of BAG_ITEM_IDS) if (state.inventory[id] > 0 || (state.resourcesCollected[id as keyof typeof state.resourcesCollected] ?? 0) > 0) resources.add(id);
  for (const node of state.resourceNodes) {
    const resource = NODE_RESOURCE[node.kind];
    if (resource && !resources.has(resource) && nearby(node)) resources.add(resource);
  }
  for (const drop of state.groundDrops) if (nearby(drop)) resources.add(drop.resource);
  for (const wild of state.wildCreatures) if (!creatures.has(wild.speciesId) && nearby(wild)) creatures.add(wild.speciesId);
  for (const creature of state.ownedCreatures) creatures.add(creature.speciesId);
  for (const id of state.firstTamedSpeciesIds) creatures.add(id);
  for (const def of CREATURE_DEFINITIONS) if (state.questProgress.creatureEncounters[def.speciesId] > 0) creatures.add(def.speciesId);
  if (resources.size === state.codex.resources.length && creatures.size === state.codex.creatures.length) return false;
  state.codex.resources = [...resources].sort(); state.codex.creatures = [...creatures].sort();
  return true;
}
