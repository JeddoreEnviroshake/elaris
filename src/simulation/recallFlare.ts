import { bagItemLabel } from '../config/balance';
import { RECALL_FLARE_CRAFT_COST } from '../config/balance';
import { TILE_SIZE } from '../config/platform';
import { TICKS_PER_SECOND } from '../config/balance';
import { enterVisitedArea, enterWorldArea } from './areas';
import { canAddResourceAfterCost, tryAddResource, type CommandResult } from './gameplayCommands';
import { reconcileResourceStacks } from './inventoryStacks';
import { addHeat } from './regionHeat';
import { respawnDestinations, type RespawnDestination } from './survivalCycle';
import type { GameState, ResourceId } from './state';

/**
 * The Recall Flare (heat-and-vaults-plan.md): the extraction beat.
 *
 * Lighting one starts a channel and calls every hostile nearby. Hold your
 * ground within a few tiles of it until the channel ends and the scene carries
 * you home; step away and the flare gutters out and is lost.
 */

export type RecallAdvance =
  | { readonly kind: 'cancelled'; readonly message: string }
  | { readonly kind: 'due' };

/** Handcrafted anywhere from salvage, like the Cloth Mask. No blueprint. */
export function craftRecallFlare(state: GameState): CommandResult {
  if (state.pendingRespawn) return { ok: false, message: 'Recover before crafting' };
  for (const [resource, amount] of Object.entries(RECALL_FLARE_CRAFT_COST) as Array<[ResourceId, number]>) {
    if (state.inventory[resource] < amount) return { ok: false, message: `Need ${amount - state.inventory[resource]} more ${bagItemLabel(resource)}` };
  }
  if (!canAddResourceAfterCost(state, 'recall-flare', 1, RECALL_FLARE_CRAFT_COST)) return { ok: false, message: 'Bag is full' };
  for (const [resource, amount] of Object.entries(RECALL_FLARE_CRAFT_COST) as Array<[ResourceId, number]>) {
    state.inventory[resource] -= amount;
    reconcileResourceStacks(state, resource);
  }
  tryAddResource(state, 'recall-flare', 1);
  return { ok: true, message: 'Crafted a Recall Flare' };
}

/** Why a flare cannot be lit right now, or null. */
export function recallBlockedReason(state: GameState): string | null {
  if (state.pendingRespawn) return 'Not now';
  if (state.templeInstance) return 'The temple swallows the light. Leave first.';
  if (state.activeRecall) return 'A flare is already burning';
  if (state.currentArea.key === '0,0') return 'You are already home';
  if (state.inventory['recall-flare'] < 1) return 'Needs a Recall Flare (0/1)';
  return null;
}

export function lightRecallFlare(state: GameState): CommandResult {
  const blocked = recallBlockedReason(state);
  if (blocked) return { ok: false, message: blocked };
  const outlands = state.gameBalance.outlands;
  state.inventory['recall-flare'] -= 1;
  reconcileResourceStacks(state, 'recall-flare');
  const x = Math.round(state.player.x);
  const y = Math.round(state.player.y);
  state.activeRecall = {
    areaKey: state.currentArea.key,
    x,
    y,
    completesAtTick: state.tick + Math.max(1, Math.floor(outlands.recallChannelTicks)),
  };
  addHeat(state, outlands.heatPerRecall);
  // The light carries: every roamer and guard in range comes for it.
  const alertSq = (Math.max(0, outlands.recallAlertTiles) * TILE_SIZE) ** 2;
  let alerted = 0;
  for (const raider of state.raiders) {
    if (!raider.roaming) continue;
    const dx = raider.x - x;
    const dy = raider.y - y;
    if (dx * dx + dy * dy > alertSq) continue;
    if (!raider.chasingPlayer) alerted += 1;
    raider.chasingPlayer = true;
  }
  const seconds = Math.ceil(Math.max(1, Math.floor(outlands.recallChannelTicks)) / TICKS_PER_SECOND);
  const radius = Math.max(1, Math.floor(outlands.recallRadiusTiles));
  return {
    ok: true,
    message: `Flare lit · hold within ${radius} tiles for ${seconds}s${alerted > 0 ? ` · ${alerted} hostile${alerted === 1 ? '' : 's'} saw it` : ''}`,
  };
}

/** 0..1 progress of the burning flare, for the HUD. */
export function recallProgress(state: GameState): number | null {
  const recall = state.activeRecall;
  if (!recall) return null;
  const total = Math.max(1, Math.floor(state.gameBalance.outlands.recallChannelTicks));
  const remaining = Math.max(0, recall.completesAtTick - state.tick);
  return Math.max(0, Math.min(1, (total - remaining) / total));
}

/** Whether the player is still within the flare's reach, for the HUD warning. */
export function withinRecallRadius(state: GameState): boolean {
  const recall = state.activeRecall;
  if (!recall) return false;
  const radius = Math.max(1, Math.floor(state.gameBalance.outlands.recallRadiusTiles)) * TILE_SIZE;
  const dx = state.player.x - recall.x;
  const dy = state.player.y - recall.y;
  return dx * dx + dy * dy <= radius * radius;
}

/**
 * One tick of the flare. Cancels on defeat, on leaving the area or on
 * stepping out of reach; reports `due` once the channel has burned through.
 * The trip itself is `completeRecall`, called by the scene, so the fade cut
 * and area transition stay in one place with respawns and waystones.
 */
export function advanceRecall(state: GameState): RecallAdvance | null {
  const recall = state.activeRecall;
  if (!recall) return null;
  if (state.pendingRespawn || recall.areaKey !== state.currentArea.key) {
    state.activeRecall = null;
    return { kind: 'cancelled', message: 'The Recall Flare went out' };
  }
  if (!withinRecallRadius(state)) {
    state.activeRecall = null;
    return { kind: 'cancelled', message: 'You left the flare · it gutters out and is lost' };
  }
  if (state.tick >= recall.completesAtTick) return { kind: 'due' };
  return null;
}

/** Where a completed flare carries the player: the first bed, else Elaris. */
export function recallDestination(state: GameState): RespawnDestination | null {
  const destinations = respawnDestinations(state);
  return destinations.find((candidate) => candidate.kind === 'bed')
    ?? destinations.find((candidate) => candidate.kind === 'elaris')
    ?? null;
}

export function recallIsDue(state: GameState): boolean {
  return state.activeRecall !== null && state.tick >= state.activeRecall.completesAtTick;
}

export function completeRecall(state: GameState): CommandResult {
  if (!recallIsDue(state)) return { ok: false, message: 'The flare is still burning' };
  const destination = recallDestination(state);
  state.activeRecall = null;
  if (!destination) return { ok: false, message: 'The flare found nowhere to carry you' };
  const entered = destination.kind === 'elaris'
    ? enterWorldArea(state, 0, 0)
    : enterVisitedArea(state, destination.areaKey);
  if (!entered) return { ok: false, message: 'The flare found nowhere to carry you' };
  state.player.x = destination.x;
  state.player.y = destination.y;
  delete state.player.elevation; delete state.player.verticalVelocity; delete state.player.hoverElevation;
  state.player.traversalMode = 'foot';
  state.dangerExposureStartedAtTick = null;
  state.activeSearch = null;
  return { ok: true, message: destination.kind === 'bed' ? `The flare carries you home to ${destination.label}` : 'The flare carries you home to Elaris' };
}
