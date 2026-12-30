import { TILE_SIZE } from '../config/platform';
import type { BuildingState, GameState } from './state';

/**
 * The public Storage Box in front of the Elaris Market (tutorial-plan.md
 * Phase 4). The tutorial's bag lesson points here: when your Bag fills, store
 * things in this box or sell them to Tavi inside.
 *
 * It looks like one box in the street, but **every player sees only their own
 * items**. The contents live in the player's own save (`state.publicStorage`),
 * never in `state.buildings`, which becomes shared world state online. That
 * keeps it out of everything that scans buildings: the Homestead Rating, worker
 * deliveries, cart docks and raider blueprint heat.
 *
 * It is a Storage Box (small): six spaces, no upgrades, no blueprints (those go
 * to a box of your own, where they draw raiders). It stays usable in the ruins
 * after the fall, so nothing stored here is ever lost.
 *
 * Shaped as a `BuildingState` so the ordinary facility panel and storage
 * commands treat it as a box without learning that Elaris exists, the same
 * trick the public workbench (elarisWorkbench.ts) uses.
 */

export const ELARIS_PUBLIC_STORAGE_ID = 'elaris-public-storage';

/** On the street just west of the Market door (X 81, Y 92), facing the square. */
export const ELARIS_PUBLIC_STORAGE_TILE = { tileX: 79, tileY: 90 } as const;

export function createElarisPublicStorage(): BuildingState {
  return { id: ELARIS_PUBLIC_STORAGE_ID, definitionId: 'field-cache', tileX: ELARIS_PUBLIC_STORAGE_TILE.tileX, tileY: ELARIS_PUBLIC_STORAGE_TILE.tileY };
}

export function isElarisPublicStorageId(id: string): boolean {
  return id === ELARIS_PUBLIC_STORAGE_ID;
}

export function elarisPublicStorageCenterPx(): { x: number; y: number } {
  return { x: (ELARIS_PUBLIC_STORAGE_TILE.tileX + 0.5) * TILE_SIZE, y: (ELARIS_PUBLIC_STORAGE_TILE.tileY + 0.5) * TILE_SIZE };
}

/** The player's own public box, when they are in Elaris to reach it; null elsewhere. */
export function elarisPublicStorage(state: GameState): BuildingState | null {
  return state.currentArea.key === '0,0' ? state.publicStorage : null;
}

/** Whether a world point lands on the box's tile. */
export function elarisPublicStorageContains(worldX: number, worldY: number): boolean {
  return Math.floor(worldX / TILE_SIZE) === ELARIS_PUBLIC_STORAGE_TILE.tileX
    && Math.floor(worldY / TILE_SIZE) === ELARIS_PUBLIC_STORAGE_TILE.tileY;
}
