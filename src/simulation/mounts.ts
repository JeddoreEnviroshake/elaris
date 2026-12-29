import { TILE_SIZE } from '../config/platform';
import { creatureBondLevel } from '../content/companionAbilities';
import { creatureDefinition } from '../content/creatures';
import type { GameState, OwnedCreatureState } from './state';

/**
 * No mount goes faster than this, galloping included: 16 tiles a second. The
 * next area starts building 40 tiles from its border, so the cap leaves it 2.5
 * seconds before a rider arrives and needs the loading cover.
 */
export const MOUNT_TOP_SPEED_PX_PER_S = 16 * TILE_SIZE;

/** A mount's own speed: a set start for its species, plus a step per bond level. */
export function mountSpeed(creature: Pick<OwnedCreatureState, 'speciesId' | 'bondXp'>): number {
  const mount = creatureDefinition(creature.speciesId).mount;
  if (!mount) return 0;
  return Math.min(MOUNT_TOP_SPEED_PX_PER_S,
    mount.startSpeedPxPerSecond + (creatureBondLevel(creature) - 1) * mount.speedPerBondPxPerSecond);
}

/** The creature carrying the player: the fastest following mount, and none in a boat. */
export function activeMount(state: GameState): OwnedCreatureState | null {
  if ((state.player.traversalMode ?? 'foot') === 'boat') return null;
  let fastest: OwnedCreatureState | null = null;
  for (const creature of state.ownedCreatures) {
    if (creature.role !== 'follow' || creatureDefinition(creature.speciesId).followMode !== 'mount') continue;
    if (!fastest || mountSpeed(creature) > mountSpeed(fastest)) fastest = creature;
  }
  return fastest;
}

/** Speeds are read in tiles, the unit every other range in the game uses. */
export function tilesPerSecond(pxPerSecond: number): string {
  return `${Number((pxPerSecond / TILE_SIZE).toFixed(1))} tiles/s`;
}
