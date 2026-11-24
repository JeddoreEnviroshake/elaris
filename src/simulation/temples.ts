import { equipmentBonuses } from './equipment';
import { INTERACTION_RANGE_PX, CLOTH_MASK_PROTECTION_SECONDS, gameToolDefinition } from '../config/balance';
import { TILE_SIZE } from '../config/platform';
import { npcIsDead } from './npcConsequences';
import { npcCanGiveMissions, lyraMissionTarget, nearNpcMissionTarget } from './npcQuestLocations';
import { LYRA_TEMPLE_STEPS } from '../content/lyraTempleChapter';
import {
  PUSH_BLOCK_COOLDOWN_TICKS,
  type TemplePartDefinition, type TemplePartDefinitionOf, type TemplePartState, type TemplePartStateOf,
} from '../content/templeParts';
import {
  AIR_STORM_FIELD, FIRE_SEAL_MIN_DAMAGE, TEMPLE_DISCOVERY_RADIUS_TILES, TEMPLES, templeDefinition,
  templeForInstanceKey, templeForOverworldArea,
  type TempleDefinition, type TempleId, type TempleInstanceState, type TempleLayout, type TempleProgress,
} from '../content/temples';
import { saveCurrentArea, restoreVisitedArea } from './areas';
import { hasElarisFallen } from './elarisFall';
import { equippedTool } from './gameplayCommands';
import { reconcileResourceStacks } from './inventoryStacks';
import { CORNERSTONE_REWARDS } from '../content/civicBuild';
import { grantCornerstone } from './civicBuild';
import { isMagicUnlocked, magicAbility, magicShieldActive, unlockMagic } from './magicStatus';
import { advanceStoneWarden, createStoneWarden, hitStoneWarden, WARDEN, wardenFogActive } from './stoneWarden';
import { beginPlayerDefeat, isRespawnProtected, type PlayerDefeatResult } from './survivalCycle';
import {
  advanceBrambles, advanceConduit, advanceSigil, advanceStormRing, advanceVent, chargeConduit, conditionMet,
  cycleWaterValve, fogCovers, hitSeal, hitSigil, igniteBramble, initialPartState, latchSigil, lightBrazier,
  manaWellGain, openShortcut, openVent, partActive, partTiles, rectContainsTile, resolveDoor, resolveFog,
  resolvePlate, strikeBarrier, templeFogDamage, barrierClear, barrierTool,
} from './templeParts';
import { newWildCreature } from './worldGeneration';
import { creatureDefinition } from '../content/creatures';
import { isCreatureAway } from './expeditions';
import type { GameState } from './state';
import type { TemplePlatform } from '../content/templeElevation';

/**
 * The elemental temples at run time: the interior instance, its per-tick
 * rules, projectile and tool hits, walk-up interactions, Attunement Shrine
 * respawns, the Sanctuary, and the outer gates.
 *
 * The interior is an off-map area (TempleDefinition.instance) that the player
 * teleports into through the door. Its walls are terrain (templeTerrain.ts),
 * so movement, collision and the renderer's terrain pass need no special case;
 * its moving pieces are TempleInstanceState.parts.
 */
export interface TempleResult { ok: boolean; message: string }

/** Shown once on load to saves that had every spell before v105. */
export const MAGIC_FADE_NOTICE = 'The elemental magic has faded. Lyra believes the old temples can restore it.';

const TICKS_PER_SECOND = 60;
/** Stone Warden adds: two or three Bolts, or one sword swing. */
export const PEBBLE_MITE_HP = 4;
/** Lightning stuns a Pebble-mite: it cannot bite for this long. */
export const PEBBLE_MITE_STUN_TICKS = 180;
export function stunTempleAdd(state: GameState, creature: { id: string; nextAttackTick: number }): void {
  if (creature.id.startsWith('temple-add-')) creature.nextAttackTick = Math.max(creature.nextAttackTick, state.tick + PEBBLE_MITE_STUN_TICKS);
}
const px = (tile: number) => (tile + .5) * TILE_SIZE;

// ── Lookups ─────────────────────────────────────────────────────────────────

export function activeTemple(state: GameState): TempleDefinition | null {
  const instance = state.templeInstance;
  if (!instance) return null;
  const temple = templeDefinition(instance.templeId);
  return `${temple.instance.x},${temple.instance.y}` === state.currentArea.key ? temple : null;
}
function activeLayout(state: GameState): { temple: TempleDefinition; layout: TempleLayout; instance: TempleInstanceState } | null {
  const temple = activeTemple(state);
  return temple?.layout && state.templeInstance ? { temple, layout: temple.layout, instance: state.templeInstance } : null;
}
/** Sanctuary: inside a temple the world clock's fog, raids and storms never reach the player. */
export function inTempleSanctuary(state: GameState): boolean {
  return activeTemple(state) !== null || templeForInstanceKey(state.currentArea.key) !== null;
}
export function templeProgress(state: GameState, id: TempleId): TempleProgress {
  return state.elementalTemples.temples[id];
}
function partDef(layout: TempleLayout, id: string): TemplePartDefinition | undefined {
  return layout.parts.find(part => part.id === id);
}
function defsOf<K extends TemplePartDefinition['kind']>(layout: TempleLayout, kind: K): TemplePartDefinitionOf<K>[] {
  return layout.parts.filter((part): part is TemplePartDefinitionOf<K> => part.kind === kind);
}
function stateOf<K extends TemplePartDefinition['kind']>(instance: TempleInstanceState, def: TemplePartDefinitionOf<K>): TemplePartStateOf<K> {
  return instance.parts[def.id] as TemplePartStateOf<K>;
}
function playerTile(state: GameState): { x: number; y: number } {
  return { x: Math.floor(state.player.x / TILE_SIZE), y: Math.floor(state.player.y / TILE_SIZE) };
}
function distanceToRect(x: number, y: number, rect: { x: number; y: number; w: number; h: number }): number {
  const nearestX = Math.max(rect.x * TILE_SIZE, Math.min(x, (rect.x + rect.w) * TILE_SIZE));
  const nearestY = Math.max(rect.y * TILE_SIZE, Math.min(y, (rect.y + rect.h) * TILE_SIZE));
  return Math.hypot(x - nearestX, y - nearestY);
}

// ── Instance lifecycle ──────────────────────────────────────────────────────

export function createTempleInstance(state: GameState, temple: TempleDefinition): TempleInstanceState {
  const layout = temple.layout!;
  const progress = templeProgress(state, temple.id);
  const solved = new Set(progress.solvedChambers);
  const parts: Record<string, TemplePartState> = {};
  for (const def of layout.parts) parts[def.id] = initialPartState(def, solved.has(def.chamber), state.tick);
  for (const def of layout.parts) {
    const part = parts[def.id]!;
    if (part.kind === 'attunement-shrine') part.attuned = progress.lastShrine === def.id;
    if (part.kind === 'reward-altar') part.claimed = progress.rewardClaimed;
  }
  return {
    templeId: temple.id,
    returnAreaKey: temple.areaKey,
    returnX: px(temple.door.tileX),
    returnY: px(temple.door.tileY + 2*(temple.door.outsideDy??1)),
    parts,
    fogExposureTicks: 0,
    fogDamageDealt: 0,
    companionPlateId: null,
    companionHolderId: null,
    boss: layout.boss && !progress.bossDefeated ? createStoneWarden(layout) : null,
    addsSpawned: 0,
  };
}

/** What the outer gate says, without moving the player. */
export function templeGateStatus(state: GameState, temple: TempleDefinition): TempleResult {
  const progress = templeProgress(state, temple.id);
  if (temple.requires && !isMagicUnlocked(state, temple.requires)) {
    const spell = magicAbility(temple.requires).label;
    return { ok: false, message: `The ${temple.name} answers only to ${spell}. Lyra believes the previous temple holds it.` };
  }
  if (temple.gate === 'fire-seal' && !progress.gateOpen)
    return { ok: false, message: `A Cold-Iron Seal bars the gate. It breaks only under one blow of ${FIRE_SEAL_MIN_DAMAGE} or more.` };
  if (temple.gate === 'air-storm' && !magicShieldActive(state))
    return { ok: false, message: 'The storm tears at the threshold. Raise a Shield to step through.' };
  if (!temple.layout) return { ok: false, message: `Beyond the gate, the ${temple.name}’s inner door is still sealed.` };
  return { ok: true, message: `Enter the ${temple.name}` };
}

export function enterTemple(state: GameState, id: TempleId): TempleResult {
  const temple = templeDefinition(id);
  if (state.pendingRespawn) return { ok: false, message: 'You cannot enter while defeated.' };
  if (state.templeInstance) return { ok: false, message: 'You are already inside a temple.' };
  if (state.currentArea.key !== temple.areaKey
    || Math.hypot(state.player.x - px(temple.door.tileX), state.player.y - px(temple.door.tileY)) > INTERACTION_RANGE_PX * 1.5)
    return { ok: false, message: `Stand at the ${temple.name}’s door.` };
  const gate = templeGateStatus(state, temple);
  if (!gate.ok) return gate;
  const progress = templeProgress(state, id);
  progress.discovered = true; progress.entered = true;
  saveCurrentArea(state);
  state.templeInstance = createTempleInstance(state, temple);
  state.currentArea = {
    key: `${temple.instance.x},${temple.instance.y}`, x: temple.instance.x, y: temple.instance.y,
    name: `${temple.name} · ${temple.title}`, theme: 'mountain', seed: (state.seed ^ 0x7e3c_9a11 ^ temple.instance.x) >>> 0,
  };
  state.resourceNodes = []; state.wildCreatures = []; state.groundDrops = []; state.containers = [];
  state.buildings = []; state.raiders = []; state.playerArrowFlight = null;
  state.player.x = px(temple.layout!.spawn.x); state.player.y = px(temple.layout!.spawn.y);
  state.player.facing = 'up'; state.player.traversalMode = 'foot';
  delete state.player.elevation; delete state.player.verticalVelocity; delete state.player.hoverElevation;
  state.dangerExposureStartedAtTick = null;
  reconcileLyraChapter(state);
  return { ok: true, message: `You enter the ${temple.name}: ${temple.title}. The world’s fog, raids and storms cannot reach you here. You carry ${state.inventory['cloth-mask']} cloth masks and ${state.inventory.arrow} arrows; nothing inside will give you more.` };
}

export function leaveTemple(state: GameState): TempleResult {
  const instance = state.templeInstance;
  if (!instance) return { ok: false, message: 'You are not inside a temple.' };
  const temple = templeDefinition(instance.templeId);
  const templeKey = `${temple.instance.x},${temple.instance.y}`;
  // Boss adds and anything else area-local stay behind with the instance.
  if (!restoreVisitedArea(state, instance.returnAreaKey)) return { ok: false, message: 'The way out could not be restored.' };
  delete state.visitedAreas[templeKey];
  // Old Earth instances saved the south return point before the exterior rotated.
  // Resolve that exit from the current door so those saves do not emerge in a wall.
  state.player.x = temple.id==='earth'?px(temple.door.tileX):instance.returnX;
  state.player.y = temple.id==='earth'?px(temple.door.tileY+2*(temple.door.outsideDy??1)):instance.returnY;
  state.player.facing = temple.door.outsideDy===-1?'up':'down';
  state.templeInstance = null;
  delete state.player.elevation; delete state.player.verticalVelocity; delete state.player.hoverElevation;
  state.playerArrowFlight = null;
  return { ok: true, message: `You step out of the ${temple.name}.` };
}

// ── Dynamic collision (closed doors, barriers, blocks, bridges) ────────────

/** A temple part makes this tile solid right now. */
export function templeTileBlocked(state: GameState, tileX: number, tileY: number): boolean {
  const active = activeLayout(state);
  if (!active) return false;
  for (const def of active.layout.parts) {
    const part = active.instance.parts[def.id]!;
    if (part.kind === 'push-block') { if (part.tileX === tileX && part.tileY === tileY) return true; continue; }
    const solid = (part.kind === 'door' || part.kind === 'shortcut-door') ? !part.open
      : part.kind === 'cracked-wall' || part.kind === 'root-barrier' || part.kind === 'bramble' ? !barrierClear(part) : false;
    if (solid && rectContainsTile(partTiles(def), tileX, tileY)) return true;
  }
  return false;
}
/** A lowered bridge covers this chasm tile. */
export function templeTileBridged(state: GameState, tileX: number, tileY: number): boolean {
  const active = activeLayout(state);
  if (!active) return false;
  return defsOf(active.layout, 'bridge').some(def => stateOf(active.instance, def).lowered && rectContainsTile(def.rect, tileX, tileY));
}
export function templePlatforms(state: GameState): readonly TemplePlatform[] {
  return activeLayout(state)?.layout.platforms ?? [];
}
export function templeTileJumpable(state: GameState, tileX: number, tileY: number): boolean {
  return activeLayout(state)?.layout.jumpGaps?.some(rect => rectContainsTile(rect, tileX, tileY)) ?? false;
}
export function templeJumpNeedsRecovery(state: GameState, elevation: number): boolean {
  const tile = playerTile(state);
  return activeLayout(state)?.layout.jumpGaps?.some(gap => rectContainsTile(gap, tile.x, tile.y) && elevation < gap.recoverBelow) ?? false;
}
function tileWalkableForBlock(state: GameState, layout: TempleLayout, tileX: number, tileY: number): boolean {
  const floor = layout.floors.some(rect => rectContainsTile(rect, tileX, tileY)) && !layout.walls.some(rect => rectContainsTile(rect, tileX, tileY));
  const chasm = layout.chasms.some(rect => rectContainsTile(rect, tileX, tileY));
  return floor && (!chasm || templeTileBridged(state, tileX, tileY)) && !templeTileBlocked(state, tileX, tileY);
}

/**
 * The player's collision box would enter a push block: push it one tile in the
 * step's direction if the far side is clear. Returns true when a block was in
 * the way (the step itself is blocked either way; the player follows next tick).
 */
export function tryTemplePush(state: GameState, fromX: number, fromY: number, toX: number, toY: number): boolean {
  const active = activeLayout(state);
  if (!active) return false;
  const half = 5;
  const left = Math.floor((toX - half) / TILE_SIZE), right = Math.floor((toX + half - 1) / TILE_SIZE);
  const top = Math.floor((toY - half) / TILE_SIZE), bottom = Math.floor((toY + half - 1) / TILE_SIZE);
  for (const def of defsOf(active.layout, 'push-block')) {
    const block = stateOf(active.instance, def);
    if (block.tileX < left || block.tileX > right || block.tileY < top || block.tileY > bottom) continue;
    const dx = Math.sign(toX - fromX), dy = Math.sign(toY - fromY);
    if (dx !== 0 && dy !== 0) return true;
    if (state.tick - block.lastPushTick < PUSH_BLOCK_COOLDOWN_TICKS) return true;
    const targetX = block.tileX + dx, targetY = block.tileY + dy;
    // The block itself is solid in templeTileBlocked; test the target without it.
    const from = { x: block.tileX, y: block.tileY };
    block.tileX = -1; block.tileY = -1;
    const clear = tileWalkableForBlock(state, active.layout, targetX, targetY);
    block.tileX = clear ? targetX : from.x; block.tileY = clear ? targetY : from.y;
    if (clear) block.lastPushTick = state.tick;
    return true;
  }
  return false;
}

// ── Per-tick rules ──────────────────────────────────────────────────────────

export interface TempleAdvanceResult { changed: boolean; defeat: PlayerDefeatResult | null }

export function advanceTemples(state: GameState): TempleAdvanceResult {
  if (state.pendingRespawn) return { changed: false, defeat: null };
  let changed = state.tick % TICKS_PER_SECOND === 0 && reconcileLyraChapter(state);
  // An instance left behind by any other way out (a future teleport) is discarded,
  // so the door outside always works again. Player progress is untouched.
  if (state.templeInstance && !activeTemple(state)) {
    const stale = templeDefinition(state.templeInstance.templeId);
    delete state.visitedAreas[`${stale.instance.x},${stale.instance.y}`];
    state.templeInstance = null; changed = true;
  }
  const active = activeLayout(state);
  if (active) {
    const result = advanceInstance(state, active.temple, active.layout, active.instance);
    return { changed: changed || result.changed, defeat: result.defeat };
  }
  const exterior = templeForOverworldArea(state.currentArea.key);
  if (!exterior) {
    if (state.elementalTemples.airStormRings.length) { state.elementalTemples.airStormRings = []; changed = true; }
    return { changed, defeat: null };
  }
  const progress = templeProgress(state, exterior.id);
  const doorDistance = Math.hypot(state.player.x - px(exterior.door.tileX), state.player.y - px(exterior.door.tileY));
  if (!progress.discovered && doorDistance <= TEMPLE_DISCOVERY_RADIUS_TILES * TILE_SIZE) { progress.discovered = true; changed = true; }
  if (exterior.gate === 'open' || exterior.gate === 'water-lake' || exterior.gate === 'fire-seal') {
    if (exterior.gate !== 'fire-seal' && !progress.gateOpen) { progress.gateOpen = true; changed = true; }
    return { changed, defeat: null };
  }
  const storm = advanceAirStorm(state, doorDistance);
  return { changed: changed || storm.changed, defeat: storm.defeat };
}

/**
 * The Air approach: inside the field a storm ring is telegraphed under the
 * player every half second and lands 0.75 s later. Shield is the only answer.
 */
function advanceAirStorm(state: GameState, doorDistance: number): TempleAdvanceResult {
  const field = state.elementalTemples;
  let changed = false;
  if (doorDistance > AIR_STORM_FIELD.radiusTiles * TILE_SIZE) {
    if (field.airStormRings.length) { field.airStormRings = []; changed = true; }
    return { changed, defeat: null };
  }
  if (state.tick % AIR_STORM_FIELD.periodTicks === 0) {
    field.airStormRings.push({ x: state.player.x, y: state.player.y, impactAtTick: state.tick + AIR_STORM_FIELD.warningTicks });
    changed = true;
  }
  const due = field.airStormRings.filter(ring => ring.impactAtTick <= state.tick);
  if (!due.length) return { changed, defeat: null };
  field.airStormRings = field.airStormRings.filter(ring => ring.impactAtTick > state.tick);
  const radius = AIR_STORM_FIELD.ringRadiusTiles * TILE_SIZE;
  for (const ring of due) {
    if (Math.hypot(ring.x - state.player.x, ring.y - state.player.y) > radius) continue;
    if (magicShieldActive(state) || isRespawnProtected(state)) continue;
    state.player.hp = Math.max(0, state.player.hp - AIR_STORM_FIELD.damage);
    if (state.player.hp === 0) { field.airStormRings = []; return { changed: true, defeat: beginPlayerDefeat(state, 'arcane-storm') }; }
  }
  return { changed: true, defeat: null };
}

function advanceInstance(state: GameState, temple: TempleDefinition, layout: TempleLayout, instance: TempleInstanceState): TempleAdvanceResult {
  const tick = state.tick;
  const progress = templeProgress(state, temple.id);
  let changed = false;
  const parts = instance.parts;
  const tile = playerTile(state);
  // What was on at the end of the last tick, so every change below can be said plainly.
  const before = activeSnapshot(layout, parts, tick - 1);

  // Clocks.
  for (const def of layout.parts) {
    const part = parts[def.id]!;
    if (part.kind === 'target-sigil') changed = advanceSigil(part, tick) || changed;
    else if (part.kind === 'conduit-crystal') changed = advanceConduit(part, tick) || changed;
    else if (part.kind === 'storm-ring' && def.kind === 'storm-ring') {
      const ring = advanceStormRing(def, part, tick);
      changed = ring.changed || changed;
      if (ring.strike && rectContainsTile(def.rect, tile.x, tile.y) && !magicShieldActive(state)) {
        state.player.hp = Math.max(0, state.player.hp - def.damage);
        if (state.player.hp === 0) return { changed: true, defeat: beginPlayerDefeat(state, 'arcane-storm') };
      }
    }
  }
  changed = advanceBrambles(defsOf(layout, 'bramble'), parts, tick) || changed;

  // Plates, then everything derived from conditions (twice, for short chains).
  if (instance.companionPlateId && !holdingCompanion(state, instance)) {
    instance.companionPlateId = null; instance.companionHolderId = null; changed = true;
    pushTempleEvent(state, 'Your companion left the plate.');
  }
  const blocks = defsOf(layout, 'push-block').map(def => stateOf(instance, def));
  for (const def of defsOf(layout, 'pressure-plate')) {
    const rect = partTiles(def);
    changed = resolvePlate(stateOf(instance, def), {
      player: (state.player.elevation ?? 0) === 0 && rectContainsTile(rect, tile.x, tile.y),
      companion: instance.companionPlateId === def.id,
      block: blocks.some(block => rectContainsTile(rect, block.tileX, block.tileY)),
      weight: !!def.heldWhen && conditionMet(def.heldWhen, parts, tick, progress.bossDefeated),
    }) || changed;
  }
  for (let pass = 0; pass < 2; pass++) {
    for (const def of layout.parts) {
      const part = parts[def.id]!;
      if (def.kind === 'door' && part.kind === 'door') {
        const opened = resolveDoor(def, part, conditionMet(def.when, parts, tick, progress.bossDefeated));
        if (opened && part.open && def.latch) {
          // Timed sigils that opened a latch door stay lit with it.
          for (const id of def.when.all) { const sigil = parts[id]; if (sigil?.kind === 'target-sigil') latchSigil(sigil); }
        }
        changed = opened || changed;
      } else if (def.kind === 'bridge' && part.kind === 'bridge') {
        const lowered = part.lowered || conditionMet(def.when, parts, tick, progress.bossDefeated);
        if (lowered !== part.lowered) { part.lowered = lowered; changed = true; }
      } else if (def.kind === 'purifier-vent' && part.kind === 'purifier-vent') {
        changed = advanceVent(part, !!def.plate && partActive(parts[def.plate], tick), tick) || changed;
      }
    }
  }
  for (const def of defsOf(layout, 'temple-fog')) {
    const released = !def.activeWhen || conditionMet(def.activeWhen, parts, tick, progress.bossDefeated);
    const cleared = defsOf(layout, 'purifier-vent').some(vent => vent.fog === def.id && partActive(parts[vent.id], tick));
    changed = resolveFog(stateOf(instance, def), released, cleared) || changed;
  }
  for (const chamber of layout.chambers) {
    if (chamber.solvedBy && !progress.solvedChambers.includes(chamber.id) && partActive(parts[chamber.solvedBy], tick)) {
      progress.solvedChambers.push(chamber.id); changed = true;
    }
  }
  reportPartChanges(state, layout, parts, before, tick);

  // The boss.
  const boss = instance.boss;
  if (boss && layout.boss) {
    const arena = layout.boss.arena;
    const adds = state.wildCreatures.filter(creature => creature.id.startsWith('temple-add-') && creature.hp > 0);
    const step = advanceStoneWarden(boss, {
      tick, playerX: state.player.x, playerY: state.player.y,
      playerInArena: rectContainsTile(arena, tile.x, tile.y),
      solidAt: (x, y) => {
        const tx = Math.floor(x / TILE_SIZE), ty = Math.floor(y / TILE_SIZE);
        return !rectContainsTile(arena, tx, ty) || templeTileBlocked(state, tx, ty);
      },
      addsAlive: adds.length,
    });
    changed = step.changed || changed;
    for (let index = 0; index < step.addsToSpawn; index++) {
      const angle = (instance.addsSpawned * 2.3) % (Math.PI * 2);
      const add = newWildCreature(`temple-add-${++instance.addsSpawned}`, 'craghopper',
        Math.round(boss.x + Math.cos(angle) * TILE_SIZE * 2.5), Math.round(boss.y + Math.sin(angle) * TILE_SIZE * 2.5),
        // Pebble-mites are small adds: always spawned at the starter level so Lightning clears them fast.
        state.gameBalance.world, '0,0');
      add.aggroUntilTick = tick + 60 * 60 * 10;
      add.maxHp = PEBBLE_MITE_HP; add.hp = PEBBLE_MITE_HP;
      state.wildCreatures.push(add);
    }
    if (step.playerDamage > 0 && !magicShieldActive(state) && !isRespawnProtected(state)) {
      state.player.hp = Math.max(0, state.player.hp - Math.max(1, step.playerDamage - equipmentBonuses(state).armour));
      if (state.player.hp === 0) return { changed: true, defeat: beginPlayerDefeat(state, 'creature') };
    }
    if (boss.phase === 'defeated' && !progress.bossDefeated) {
      progress.bossDefeated = true; changed = true;
      state.wildCreatures = state.wildCreatures.filter(creature => !creature.id.startsWith('temple-add-'));
    }
  }

  // Breathing: temple fog has no grace period; masks are drawn the moment it would bite.
  if (breathingFog(state, layout, instance)) {
    if (state.clothMaskActiveUntilTick !== null && tick < state.clothMaskActiveUntilTick) {
      instance.fogExposureTicks = 0; instance.fogDamageDealt = 0;
    } else if (state.inventory['cloth-mask'] > 0) {
      state.inventory['cloth-mask'] -= 1; reconcileResourceStacks(state, 'cloth-mask');
      state.clothMaskActiveUntilTick = tick + CLOTH_MASK_PROTECTION_SECONDS * TICKS_PER_SECOND;
      instance.fogExposureTicks = 0; instance.fogDamageDealt = 0; changed = true;
    } else {
      state.clothMaskActiveUntilTick = null;
      instance.fogExposureTicks += 1;
      const damage = templeFogDamage(state.player.maxHp, instance.fogExposureTicks, instance.fogDamageDealt);
      instance.fogDamageDealt += damage;
      if (damage > 0 && !magicShieldActive(state)) {
        state.player.hp = Math.max(0, state.player.hp - damage); changed = true;
        if (state.player.hp === 0) return { changed: true, defeat: beginPlayerDefeat(state, 'exposure') };
      }
    }
  } else if (instance.fogExposureTicks !== 0) {
    instance.fogExposureTicks = 0; instance.fogDamageDealt = 0;
  }

  // Mana wells.
  for (const def of defsOf(layout, 'mana-well')) {
    if (!rectContainsTile(def.rect, tile.x, tile.y) || state.player.mana >= state.player.maxMana) continue;
    const gain = manaWellGain(def, tick);
    if (gain > 0) { state.player.mana = Math.min(state.player.maxMana, state.player.mana + gain); changed = true; }
  }
  return { changed, defeat: null };
}

/** True when the player's tile is in active temple fog (or erupting arena fog outside a clean ring). */
export function breathingFog(state: GameState, layout: TempleLayout, instance: TempleInstanceState): boolean {
  const tile = playerTile(state);
  for (const def of defsOf(layout, 'temple-fog')) {
    if (stateOf(instance, def).active && fogCovers(def, tile.x, tile.y)) return true;
  }
  const boss = layout.boss;
  if (boss && wardenFogActive(instance.boss, state.tick) && rectContainsTile(boss.arena, tile.x, tile.y)) {
    return !boss.cleanRings.some(ring => Math.hypot(state.player.x - px(ring.x), state.player.y - px(ring.y)) <= ring.r * TILE_SIZE);
  }
  return false;
}
/** For the HUD: the player is in temple fog right now. */
export function playerInTempleFog(state: GameState): boolean {
  const active = activeLayout(state);
  return !!active && breathingFog(state, active.layout, active.instance);
}

// ── Projectiles ─────────────────────────────────────────────────────────────

export interface TempleProjectile {
  kind?: 'lightning' | 'fireball';
  originX: number; originY: number;
  /** Direction in thousandths. */
  dx: number; dy: number;
  damage: number;
}
export interface TempleProjectileHit {
  distance: number;
  /** Applies the hit; returns a short message for the HUD (or null for a silent stop). */
  apply: () => { message: string | null; x: number; y: number };
}

/**
 * The first temple thing a projectile reaches between `before` and `after`
 * pixels of flight: a sigil, valve, brazier, crystal, seal, bramble, the boss,
 * or simply a wall. Inside a temple walls stop every projectile.
 */
export function templeProjectileHit(state: GameState, arrow: TempleProjectile, before: number, after: number): TempleProjectileHit | null {
  const projectile: 'arrow' | 'lightning' | 'fireball' = arrow.kind ?? 'arrow';
  const at = (distance: number) => ({ x: arrow.originX + arrow.dx / 1000 * distance, y: arrow.originY + arrow.dy / 1000 * distance });
  const candidates: TempleProjectileHit[] = [];
  const circle = (x: number, y: number, radius: number): number | null => {
    const ox = x - arrow.originX, oy = y - arrow.originY;
    const along = (ox * arrow.dx + oy * arrow.dy) / 1000;
    const side = (ox * arrow.dy - oy * arrow.dx) / 1000;
    if (Math.abs(side) > radius) return null;
    const entry = Math.max(before, along - Math.sqrt(radius * radius - side * side));
    if (along + radius < before || entry > after || entry < 0) return null;
    return entry;
  };

  const exterior = templeForOverworldArea(state.currentArea.key);
  if (exterior?.gate === 'fire-seal' && !templeProgress(state, exterior.id).gateOpen) {
    const sealX = px(exterior.door.tileX), sealY = px(exterior.door.tileY);
    const entry = circle(sealX, sealY, TILE_SIZE * 1.6);
    if (entry !== null) candidates.push({ distance: entry, apply: () => {
      if (projectile !== 'fireball') return { message: 'The cold iron drinks the blow. Only fire can break this seal.', x: sealX, y: sealY };
      if (arrow.damage < FIRE_SEAL_MIN_DAMAGE) return { message: `The seal glows dull red: ${arrow.damage} of ${FIRE_SEAL_MIN_DAMAGE}. Fill your MP and strike again.`, x: sealX, y: sealY };
      templeProgress(state, exterior.id).gateOpen = true; templeProgress(state, exterior.id).discovered = true;
      return { message: `The Cold-Iron Seal shatters under ${arrow.damage} damage. The Fire Temple’s gate stands open.`, x: sealX, y: sealY };
    } });
  }

  const active = activeLayout(state);
  if (active) {
    const { layout, instance } = active;
    const tick = state.tick;
    const progress = templeProgress(state, active.temple.id);
    for (const def of layout.parts) {
      const part = instance.parts[def.id]!;
      const cx = (def.x + (def.w ?? 1) / 2) * TILE_SIZE, cy = (def.y + (def.h ?? 1) / 2) * TILE_SIZE;
      if (def.kind === 'target-sigil' && part.kind === 'target-sigil') {
        const entry = circle(cx, cy, TILE_SIZE * .5);
        if (entry !== null && projectile === 'arrow') candidates.push({ distance: entry, apply: () => {
          hitSigil(def, part, tick);
          const chamber = layout.chambers.find(entry => entry.progress?.parts.includes(def.id));
          const count = chamber?.progress ? ` · ${chamber.progress.parts.filter(id => partActive(instance.parts[id], tick)).length} / ${chamber.progress.parts.length} lit` : '';
          return { message: def.mode === 'timed' ? `Sigil lit for ${Math.round((def.ticks ?? 360) / 60)} s${count}` : `${def.label ?? 'Sigil'} lit`, x: cx, y: cy };
        } });
      } else if (def.kind === 'purifier-vent' && part.kind === 'purifier-vent') {
        const entry = circle(cx, cy, TILE_SIZE * .5);
        if (entry !== null && projectile === 'arrow') candidates.push({ distance: entry, apply: () => {
          openVent(def, part, tick);
          return { message: `Vent open · the fog clears for ${Math.round(def.ticks / 60)} s`, x: cx, y: cy };
        } });
      } else if (def.kind === 'brazier' && part.kind === 'brazier' && projectile !== 'arrow') {
        const entry = circle(cx, cy, TILE_SIZE * .6);
        if (entry !== null) candidates.push({ distance: entry, apply: () => {
          const lit = lightBrazier(part, projectile);
          return { message: lit ? `${def.label ?? 'Brazier'} lit` : null, x: cx, y: cy };
        } });
      } else if (def.kind === 'conduit-crystal' && part.kind === 'conduit-crystal' && projectile === 'lightning') {
        const entry = circle(cx, cy, TILE_SIZE * .5);
        if (entry !== null) candidates.push({ distance: entry, apply: () => {
          chargeConduit(defsOf(layout, 'conduit-crystal'), instance.parts, def.id, tick);
          return { message: 'The crystal chain carries the bolt', x: cx, y: cy };
        } });
      } else if (def.kind === 'seal-stone' && part.kind === 'seal-stone' && !part.broken) {
        const entry = circle(cx, cy, TILE_SIZE * .7);
        if (entry !== null) candidates.push({ distance: entry, apply: () => {
          const result = hitSeal(def, part, projectile === 'fireball' ? arrow.damage : 0);
          const window = def.maxDamage !== undefined ? `${def.minDamage}–${def.maxDamage}` : `${def.minDamage}`;
          return { message: result === 'broken' ? 'The seal breaks' : result === 'too-strong' ? `Too much heat: ${part.lastDamage} cracks the mechanism. It needs ${window}.`
            : `The seal holds: ${part.lastDamage} of ${window}`, x: cx, y: cy };
        } });
      } else if (def.kind === 'water-valve' && part.kind === 'water-valve' && projectile === 'arrow') {
        const entry = circle(cx, cy, TILE_SIZE * .5);
        if (entry !== null) candidates.push({ distance: entry, apply: () => { cycleWaterValve(part); return { message: `Water level: ${part.level}`, x: cx, y: cy }; } });
      }
    }
    if (instance.boss && instance.boss.phase !== 'defeated' && instance.boss.awake) {
      const boss = instance.boss;
      const entry = circle(boss.x, boss.y, WARDEN.radiusPx);
      if (entry !== null) candidates.push({ distance: entry, apply: () => {
        const hit = hitStoneWarden(boss, projectile, tick);
        if (hit === 'defeated') { progress.bossDefeated = true; state.wildCreatures = state.wildCreatures.filter(creature => !creature.id.startsWith('temple-add-')); }
        return { message: {
          seam: `A seam cracks · ${boss.seamsBroken} of ${WARDEN.seams}`,
          defeated: 'The Stone Warden crumbles. The sanctum door grinds open.',
          armored: 'Stone skin. Wait for it to charge into a wall, then shoot the glowing seams on its back.',
          'seam-already-cracked': 'That seam is already cracked. Wait for the next charge.',
          'arrows-only': 'The seams need an arrow.',
        }[hit], x: boss.x, y: boss.y };
      } });
    }
    // Walls and closed barriers stop everything; fire burns brambles on contact.
    const step = TILE_SIZE / 4;
    for (let distance = Math.max(0, before); distance <= after; distance += step) {
      const point = at(distance);
      const tx = Math.floor(point.x / TILE_SIZE), ty = Math.floor(point.y / TILE_SIZE);
      const bramble = defsOf(layout, 'bramble').find(def => rectContainsTile(partTiles(def), tx, ty) && stateOf(instance, def).phase === 'intact');
      if (bramble && projectile === 'fireball') {
        candidates.push({ distance, apply: () => {
          igniteBramble(stateOf(instance, bramble), tick);
          return { message: 'The bramble catches fire', x: point.x, y: point.y };
        } });
        break;
      }
      const chasm = layout.chasms.some(rect => rectContainsTile(rect, tx, ty));
      const wall = !chasm && !(layout.floors.some(rect => rectContainsTile(rect, tx, ty)) && !layout.walls.some(rect => rectContainsTile(rect, tx, ty)));
      if (wall || templeTileBlocked(state, tx, ty)) {
        candidates.push({ distance, apply: () => ({ message: null, x: point.x, y: point.y }) });
        break;
      }
    }
  }
  candidates.sort((a, b) => a.distance - b.distance);
  return candidates[0] ?? null;
}

// ── Aim assist ──────────────────────────────────────────────────────────────

/** Half-angle of the cone (degrees) within which a shot snaps to a temple target. */
export const TEMPLE_AIM_ASSIST_DEGREES = 30;

/**
 * The direction to the temple target a shot along `aim` most plausibly means,
 * or null. Targets must suit the projectile, be within reach (plus a tile),
 * inside the cone, and have no wall or closed barrier in the way. Keyboard
 * directions are camera-relative in the overhead view and phone sticks are
 * coarse, so without this a 1-tile sigil five tiles away is a lottery.
 */
export function templeAimAssist(state: GameState, aim: { x: number; y: number }, projectile: 'arrow' | 'lightning' | 'fireball', range: number): { x: number; y: number } | null {
  const length = Math.hypot(aim.x, aim.y);
  if (!(length > 0)) return null;
  const forward = { x: aim.x / length, y: aim.y / length };
  const targets: Array<{ x: number; y: number }> = [];
  const exterior = templeForOverworldArea(state.currentArea.key);
  if (exterior?.gate === 'fire-seal' && !templeProgress(state, exterior.id).gateOpen && projectile === 'fireball')
    targets.push({ x: px(exterior.door.tileX), y: px(exterior.door.tileY) });
  const active = activeLayout(state);
  if (active) {
    const { layout, instance } = active;
    for (const def of layout.parts) {
      const part = instance.parts[def.id]!;
      const wanted = projectile === 'arrow'
        ? (part.kind === 'target-sigil' && !(def.kind === 'target-sigil' && def.mode === 'latch' && part.lit)) || part.kind === 'purifier-vent' || part.kind === 'water-valve'
        : (part.kind === 'brazier' && !part.lit) || (part.kind === 'conduit-crystal' && projectile === 'lightning')
          || (projectile === 'fireball' && ((part.kind === 'seal-stone' && !part.broken) || (part.kind === 'bramble' && part.phase === 'intact')));
      if (wanted) targets.push({ x: (def.x + (def.w ?? 1) / 2) * TILE_SIZE, y: (def.y + (def.h ?? 1) / 2) * TILE_SIZE });
    }
    const boss = instance.boss;
    if (boss && boss.awake && boss.phase === 'stunned' && projectile === 'arrow') targets.push({ x: boss.x, y: boss.y });
  }
  const cos = Math.cos(TEMPLE_AIM_ASSIST_DEGREES * Math.PI / 180);
  let best: { x: number; y: number; dot: number } | null = null;
  for (const target of targets) {
    const dx = target.x - state.player.x, dy = target.y - state.player.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 1 || distance > range + TILE_SIZE) continue;
    const dot = (dx * forward.x + dy * forward.y) / distance;
    if (dot < cos || (best && best.dot >= dot)) continue;
    if (active && lineBlocked(state, active.layout, target, distance)) continue;
    best = { x: dx / distance, y: dy / distance, dot };
  }
  return best ? { x: best.x, y: best.y } : null;
}
function lineBlocked(state: GameState, layout: TempleLayout, target: { x: number; y: number }, distance: number): boolean {
  const steps = Math.ceil(distance / (TILE_SIZE / 4));
  const targetTile = { x: Math.floor(target.x / TILE_SIZE), y: Math.floor(target.y / TILE_SIZE) };
  for (let index = 1; index < steps; index++) {
    const x = state.player.x + (target.x - state.player.x) * index / steps, y = state.player.y + (target.y - state.player.y) * index / steps;
    const tx = Math.floor(x / TILE_SIZE), ty = Math.floor(y / TILE_SIZE);
    if (tx === targetTile.x && ty === targetTile.y) return false;
    const chasm = layout.chasms.some(rect => rectContainsTile(rect, tx, ty));
    const floor = layout.floors.some(rect => rectContainsTile(rect, tx, ty)) && !layout.walls.some(rect => rectContainsTile(rect, tx, ty));
    if ((!floor && !chasm) || templeTileBlocked(state, tx, ty)) return true;
  }
  return false;
}

// ── Walk-up interactions ────────────────────────────────────────────────────

export interface TempleInteraction {
  partId: string;
  label: string;
  hint: string;
  x: number;
  y: number;
}

function toolKind(state: GameState): string | null {
  const tool = equippedTool(state);
  return tool ? gameToolDefinition(state, tool.definitionId).kind : null;
}
const TOOL_NAMES = { pick: 'pick', axe: 'axe', sickle: 'sickle' } as const;

/** The temple thing the context button acts on, nearest first. */
export function nearbyTempleInteraction(state: GameState): TempleInteraction | null {
  if (state.pendingRespawn) return null;
  const exterior = templeForOverworldArea(state.currentArea.key);
  if (exterior && !state.templeInstance) {
    const x = px(exterior.door.tileX), y = px(exterior.door.tileY);
    if (Math.hypot(state.player.x - x, state.player.y - y) > INTERACTION_RANGE_PX * 1.5) return null;
    const gate = templeGateStatus(state, exterior);
    return { partId: `door:${exterior.id}`, label: `Enter the ${exterior.name}`, hint: gate.ok ? `${exterior.title} · E` : gate.message, x, y };
  }
  const active = activeLayout(state);
  if (!active) return null;
  const { layout, instance, temple } = active;
  const progress = templeProgress(state, temple.id);
  let best: (TempleInteraction & { distance: number }) | null = null;
  const consider = (def: TemplePartDefinition, label: string, hint: string, reach = INTERACTION_RANGE_PX) => {
    const rect = partTiles(def);
    const distance = distanceToRect(state.player.x, state.player.y, rect);
    if (distance > reach || (best && best.distance <= distance)) return;
    best = { partId: def.id, label, hint, x: (rect.x + rect.w / 2) * TILE_SIZE, y: (rect.y + rect.h / 2) * TILE_SIZE, distance };
  };
  for (const def of layout.parts) {
    const part = instance.parts[def.id]!;
    switch (def.kind) {
      case 'temple-exit': consider(def, def.label ?? 'Leave the temple', 'Return to the door outside · E'); break;
      case 'attunement-shrine': consider(def, part.kind === 'attunement-shrine' && part.attuned ? 'Rest at the shrine' : 'Attune at the shrine', 'Checkpoint · full MP · E'); break;
      case 'cracked-wall': case 'root-barrier': case 'bramble': {
        if (barrierClear(part)) break;
        const tool = barrierTool(def)!;
        const thick = def.kind === 'bramble' && def.thick;
        const verb = def.kind === 'cracked-wall' ? 'Break' : def.kind === 'root-barrier' ? 'Chop' : 'Cut';
        const name = def.label ?? (def.kind === 'cracked-wall' ? 'cracked wall' : def.kind === 'root-barrier' ? 'root barrier' : 'bramble');
        consider(def, thick ? `${name} · too thick to cut` : `${verb} the ${name.toLowerCase()}`,
          thick ? 'Only fire will clear this' : `Needs a ${TOOL_NAMES[tool]} · ${toolKind(state) === tool ? 'E' : `equip a ${TOOL_NAMES[tool]}`}`, INTERACTION_RANGE_PX * .8);
        break;
      }
      case 'pressure-plate': {
        const holder = holdingCompanion(state, instance);
        if (instance.companionPlateId === def.id && holder) {
          consider(def, `Call ${holder.name} back`, `${holder.name} is holding the plate · E`, INTERACTION_RANGE_PX * 1.5);
          break;
        }
        const companion = holder ?? templeCompanion(state);
        if (companion) consider(def, `Send ${companion.name} to hold the plate`, `${companion.name} stays on it until you call it back · E`, INTERACTION_RANGE_PX * 1.5);
        break;
      }
      case 'shortcut-door': if (part.kind === 'shortcut-door' && !part.open) consider(def, def.label ?? 'Open the shortcut', 'Opens from this side only · E'); break;
      case 'reward-altar': if (progress.bossDefeated && part.kind === 'reward-altar' && !part.claimed) consider(def, `Take ${temple.rewardLabel}`, `${def.label ?? 'The altar'} · E`); break;
      default: break;
    }
  }
  if (!best) return null;
  const { distance: _distance, ...interaction } = best as TempleInteraction & { distance: number };
  return interaction;
}

export function performTempleInteraction(state: GameState): TempleResult {
  const interaction = nearbyTempleInteraction(state);
  if (!interaction) return { ok: false, message: 'Nothing here to use.' };
  if (interaction.partId.startsWith('door:')) return enterTemple(state, interaction.partId.slice(5) as TempleId);
  const active = activeLayout(state)!;
  const { layout, instance, temple } = active;
  const progress = templeProgress(state, temple.id);
  const def = partDef(layout, interaction.partId)!;
  const part = instance.parts[def.id]!;
  const tile = playerTile(state);
  switch (def.kind) {
    case 'temple-exit': return leaveTemple(state);
    case 'attunement-shrine':
      for (const shrine of defsOf(layout, 'attunement-shrine')) stateOf(instance, shrine).attuned = shrine.id === def.id;
      progress.lastShrine = def.id;
      state.player.mana = state.player.maxMana;
      return { ok: true, message: `Attuned at the ${def.label ?? 'shrine'}. Your MP is full; you will wake here if you fall.` };
    case 'cracked-wall': case 'root-barrier': case 'bramble': {
      if (state.tick < state.actionCooldownUntilTick) return { ok: false, message: 'Not ready yet' };
      const strike = strikeBarrier(def, part, toolKind(state));
      if (!strike.ok) return { ok: false, message: strike.reason === 'too-thick' ? 'Too thick for a sickle. This would burn.'
        : strike.reason === 'wrong-tool' ? `Equip a ${TOOL_NAMES[barrierTool(def)!]} to clear this.` : 'Already clear.' };
      const tool = equippedTool(state)!;
      const definition = gameToolDefinition(state, tool.definitionId);
      state.actionCooldownUntilTick = state.tick + definition.actionTicks;
      tool.durability = Math.max(0, tool.durability - Math.max(1, definition.wearPerHit));
      if (tool.durability === 0) state.equippedToolId = null;
      if (!strike.done) return { ok: true, message: `${strike.hitsLeft} more ${strike.hitsLeft === 1 ? 'swing' : 'swings'}` };
      if (def.kind === 'cracked-wall' && def.floodsFog) return { ok: true, message: 'The pale wall gives way, and fog pours out into the corridor beyond.' };
      return { ok: true, message: def.kind === 'cracked-wall' ? 'The wall crumbles.' : def.kind === 'root-barrier' ? 'The roots fall away.' : 'The bramble is cleared.' };
    }
    case 'pressure-plate': {
      const holder = holdingCompanion(state, instance);
      if (instance.companionPlateId === def.id && holder) {
        instance.companionPlateId = null; instance.companionHolderId = null;
        return { ok: true, message: `${holder.name} leaves the plate and follows you again.` };
      }
      const companion = holder ?? templeCompanion(state);
      if (!companion) return { ok: false, message: 'You need a following companion to hold a plate. A push block or another route works too.' };
      instance.companionPlateId = def.id; instance.companionHolderId = companion.id;
      return { ok: true, message: `${companion.name} stays on the ${(def.label ?? 'plate').toLowerCase()} and holds it down until you call it back.` };
    }
    case 'shortcut-door': {
      if (part.kind !== 'shortcut-door') break;
      const result = openShortcut(def, part, tile.x, tile.y);
      return result === 'opened' ? { ok: true, message: 'The shortcut grinds open.' }
        : result === 'wrong-side' ? { ok: false, message: 'It is barred from the other side.' } : { ok: false, message: 'Already open.' };
    }
    case 'reward-altar': return claimTempleReward(state);
    default: break;
  }
  return { ok: false, message: 'Nothing happens.' };
}

/**
 * The sanctum reward: the spell, an Elemental Heart (+10 max MP) and the
 * temple's sigil. Idempotent per player — co-op will run this per player.
 */
export function claimTempleReward(state: GameState): TempleResult {
  const active = activeLayout(state);
  if (!active) return { ok: false, message: 'You are not inside a temple.' };
  const { temple, instance, layout } = active;
  const progress = templeProgress(state, temple.id);
  if (!progress.bossDefeated) return { ok: false, message: 'The guardian still stands.' };
  if (progress.rewardClaimed) return { ok: false, message: 'You have already taken what this temple keeps.' };
  progress.rewardClaimed = true;
  if (temple.reward) unlockMagic(state, temple.reward);
  state.player.maxMana += 10;
  state.player.mana = state.player.maxMana;
  for (const altar of defsOf(layout, 'reward-altar')) stateOf(instance, altar).claimed = true;
  grantCornerstone(state, CORNERSTONE_REWARDS.templeComplete);
  reconcileLyraChapter(state);
  return { ok: true, message: `You take ${temple.rewardLabel} from the ${partDef(layout, 'molten-heart')?.label ?? 'altar'}. Elemental Heart: +10 max MP. ${temple.sigil} earned. +${CORNERSTONE_REWARDS.templeComplete} Cornerstone.${temple.id === 'earth' ? ' The thick bramble on the shortcut west of the sanctum will burn now.' : ''}` };
}

// ── Defeat inside: wake at the last Attunement Shrine ───────────────────────

/** Where a defeated player wakes inside the temple, or null outside one. */
export function templeRespawnPoint(state: GameState): { x: number; y: number; label: string } | null {
  const active = activeLayout(state);
  if (!active) return null;
  const progress = templeProgress(state, active.temple.id);
  const shrine = progress.lastShrine ? partDef(active.layout, progress.lastShrine) : undefined;
  if (shrine) return { x: px(shrine.x), y: px(shrine.y + 1), label: shrine.label ?? 'Attunement Shrine' };
  return { x: px(active.layout.spawn.x), y: px(active.layout.spawn.y), label: `${active.temple.name} entrance` };
}
/** Solved chambers stay solved; the boss and its adds reset; nothing in the bag is lost. */
export function resetTempleAfterDefeat(state: GameState): void {
  const active = activeLayout(state);
  if (!active) return;
  const { instance, layout, temple } = active;
  instance.fogExposureTicks = 0; instance.fogDamageDealt = 0;
  if (instance.boss && !templeProgress(state, temple.id).bossDefeated) instance.boss = createStoneWarden(layout);
  state.wildCreatures = state.wildCreatures.filter(creature => !creature.id.startsWith('temple-add-'));
  state.player.mana = state.player.maxMana;
  state.playerArrowFlight = null;
}

// ── Lyra's chapter and map markers ──────────────────────────────────────────

/** World steps of Lyra's chapter complete themselves. Returns true on progress. */
export function reconcileLyraChapter(state: GameState): boolean {
  if (!npcCanGiveMissions(state, 'lyra-apprentice')) return false;
  const temples = state.elementalTemples;
  let changed = false;
  for (let step = LYRA_TEMPLE_STEPS[temples.lyraStep]; step && step.completeWhen?.(temples); step = LYRA_TEMPLE_STEPS[temples.lyraStep]) {
    temples.lyraStep += 1; changed = true;
  }
  return changed;
}
export function lyraTempleStep(state: GameState) {
  if (!npcCanGiveMissions(state, 'lyra-apprentice')) return null;
  return LYRA_TEMPLE_STEPS[state.elementalTemples.lyraStep] ?? null;
}
/** Lyra's conversation steps, from her dialogue. Stale or repeated choices are harmless. */
export function performLyraTempleAction(state: GameState, step: number): TempleResult {
  if (!npcCanGiveMissions(state, 'lyra-apprentice')) return { ok: false, message: 'Lyra is gone until Elaris falls. Her ghost will carry on her story in Elaris.' };
  const temples = state.elementalTemples;
  const current = LYRA_TEMPLE_STEPS[temples.lyraStep];
  if (!current || step !== temples.lyraStep || !current.conversation) return { ok: false, message: 'That part of Lyra’s chapter is already finished or is not ready yet.' };
  const target = lyraMissionTarget(state, step);
  if (state.pendingRespawn || npcIsDead(state, 'lyra-apprentice') && target && !nearNpcMissionTarget(state, target))
    return { ok: false, message: 'Speak to Lyra’s ghost inside the old Elaris magic shop.' };
  temples.lyraStep += 1;
  reconcileLyraChapter(state);
  return { ok: true, message: current.conversation.result };
}
/** Where Lyra is: her Elaris shop before the fall, Selene's Arcanum after it. */
export function lyraLocation(state: GameState): 'elaris' | 'sylvaren' {
  return hasElarisFallen(state) && !npcIsDead(state, 'lyra-apprentice') ? 'sylvaren' : 'elaris';
}

export interface TempleMapMarker {
  templeId: TempleId; name: string; areaKey: string; tileX: number; tileY: number;
  /** Marked once Lyra has told the player, or once seen. */
  known: boolean;
  discovered: boolean;
  completed: boolean;
}
/** World-map corner icons and door sockets read this (ChatGPT's map/door art). */
export function templeMapMarkers(state: GameState): TempleMapMarker[] {
  const told = state.elementalTemples.lyraStep >= 1;
  return TEMPLES.map(temple => {
    const progress = templeProgress(state, temple.id);
    return { templeId: temple.id, name: temple.name, areaKey: temple.areaKey, tileX: temple.door.tileX, tileY: temple.door.tileY,
      known: told || progress.discovered, discovered: progress.discovered, completed: progress.rewardClaimed };
  });
}
/** Every door's four sockets: lit for each temple the player has finished. */
export function templeSockets(state: GameState): Record<TempleId, boolean> {
  const temples = state.elementalTemples.temples;
  return { earth: temples.earth.rewardClaimed, fire: temples.fire.rewardClaimed, water: temples.water.rewardClaimed, air: temples.air.rewardClaimed };
}

// ── Companions on plates ────────────────────────────────────────────────────

/**
 * The companion that can hold plates: the chosen battle companion if it is
 * following, otherwise the first creature following the player (never a mount
 * or one away on an expedition).
 */
export function templeCompanion(state: GameState) {
  const following = state.ownedCreatures.filter(creature => creature.role === 'follow'
    && creatureDefinition(creature.speciesId).followMode !== 'mount' && !isCreatureAway(state, creature.id));
  return following.find(creature => creature.id === state.battleCompanionId) ?? following[0] ?? null;
}
function holdingCompanion(state: GameState, instance: TempleInstanceState) {
  if (!instance.companionPlateId) return null;
  const id = instance.companionHolderId ?? state.battleCompanionId;
  const creature = state.ownedCreatures.find(candidate => candidate.id === id);
  return creature && creature.role === 'follow' && !isCreatureAway(state, creature.id) ? creature : null;
}
/** Where the follower presentation should stand a companion that is holding a plate. */
export function templeCompanionHold(state: GameState): { creatureId: string; x: number; y: number } | null {
  const active = activeLayout(state);
  if (!active) return null;
  const holder = holdingCompanion(state, active.instance);
  const plate = active.instance.companionPlateId ? partDef(active.layout, active.instance.companionPlateId) : undefined;
  if (!holder || !plate) return null;
  const rect = partTiles(plate);
  return { creatureId: holder.id, x: (rect.x + rect.w / 2) * TILE_SIZE, y: (rect.y + rect.h / 2) * TILE_SIZE };
}

// ── Cause and effect: what changed this tick, said plainly ──────────────────

const templeEvents = new WeakMap<GameState, string[]>();
function pushTempleEvent(state: GameState, message: string): void {
  const events = templeEvents.get(state) ?? [];
  if (!events.includes(message)) events.push(message);
  templeEvents.set(state, events);
}
/** Presentation events (not saved): doors opening, bridges lowering, sigils fading, vents closing. */
export function takeTempleEvents(state: GameState): string[] {
  const events = templeEvents.get(state) ?? [];
  templeEvents.delete(state);
  return events;
}
function activeSnapshot(layout: TempleLayout, parts: Record<string, TemplePartState>, tick: number): Map<string, boolean> {
  return new Map(layout.parts.map(def => [def.id, partActive(parts[def.id], tick)]));
}
function reportPartChanges(state: GameState, layout: TempleLayout, parts: Record<string, TemplePartState>, before: Map<string, boolean>, tick: number): void {
  for (const def of layout.parts) {
    const now = partActive(parts[def.id], tick);
    if (now === before.get(def.id)) continue;
    const label = def.label ?? '';
    const chamber = layout.chambers.find(entry => entry.progress?.parts.includes(def.id));
    const counted = chamber?.progress ? ` (${chamber.progress.parts.filter(id => partActive(parts[id], tick)).length} / ${chamber.progress.parts.length} ${chamber.progress.label})` : '';
    if (def.kind === 'door' || def.kind === 'shortcut-door') pushTempleEvent(state, now ? `${label || 'A door'} opens.` : `${label || 'A door'} closes again.`);
    else if (def.kind === 'bridge' && now) pushTempleEvent(state, `${label || 'A bridge'} lowers across the chasm.`);
    else if (def.kind === 'target-sigil' && !now) pushTempleEvent(state, `A sigil fades${counted}.`);
    else if (def.kind === 'brazier' && now) pushTempleEvent(state, `${label || 'A brazier'} burns${counted}.`);
    else if (def.kind === 'purifier-vent') pushTempleEvent(state, now ? 'The vent opens: the fog clears.' : 'The vent closes: the fog rolls back in.');
    else if (def.kind === 'pressure-plate' && def.id !== '') {
      const part = parts[def.id];
      const by = part?.kind === 'pressure-plate' ? part.pressedBy : null;
      if (now && by && by !== 'player') pushTempleEvent(state, `${label || 'The plate'} sinks: ${by === 'block' ? 'the block' : by === 'weight' ? 'the counterweight' : 'your companion'} holds it down.`);
      if (!now) pushTempleEvent(state, `${label || 'The plate'} rises.`);
    }
  }
}

// ── Guidance: the chamber's goal and progress, for the HUD ──────────────────

export interface TempleGuidance { title: string; goal: string; status: string }

/** The goal of the chamber the player stands in, with live progress, countdowns and supplies. */
export function templeGuidance(state: GameState): TempleGuidance | null {
  const active = activeLayout(state);
  if (!active) return null;
  const { layout, instance, temple } = active;
  const tile = playerTile(state);
  const chamber = layout.chambers.find(entry => entry.rooms.some(rect => rectContainsTile(rect, tile.x, tile.y)));
  if (!chamber) return null;
  const tick = state.tick;
  const progress = templeProgress(state, temple.id);
  const status: string[] = [];
  if (chamber.solvedBy && progress.solvedChambers.includes(chamber.id)) status.push('Solved');
  else if (chamber.progress) {
    const done = chamber.progress.parts.filter(id => partActive(instance.parts[id], tick)).length;
    status.push(`${done} / ${chamber.progress.parts.length} ${chamber.progress.label}`);
    const remaining = chamber.progress.parts.map(id => instance.parts[id])
      .filter((part): part is Extract<TemplePartState, { kind: 'target-sigil' }> => part?.kind === 'target-sigil' && part.litUntilTick !== null && part.lit)
      .map(part => Math.ceil((part.litUntilTick! - tick) / TICKS_PER_SECOND));
    if (remaining.length) status.push(`first fades in ${Math.min(...remaining)} s`);
  }
  if (instance.boss && chamber.id === 'warden' && instance.boss.awake) status.push(`Seams ${instance.boss.seamsBroken} / ${WARDEN.seams}`);
  const holder = holdingCompanion(state, instance);
  const plate = instance.companionPlateId ? partDef(layout, instance.companionPlateId) : undefined;
  if (holder && plate) status.push(`${holder.name} is holding the ${(plate.label ?? 'plate').toLowerCase()}`);
  status.push(`${state.inventory['cloth-mask']} masks · ${state.inventory.arrow} arrows`);
  return { title: chamber.name, goal: chamber.goal, status: status.join(' · ') };
}
