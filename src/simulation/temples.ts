import { staleQuestStepMessage } from './questStepGuard';
import { advanceKeeper, breakKeeperSeal, inStrike, keeperAtRest, keeperZone, KEEPERS, MINERS } from './earthKeepers';
import { KINGDOM_RECORDS, WARDEN_PILLARS } from '../content/earthTemple';
import { equipmentBonuses, grantEquipment } from './equipment';
import { equipmentDefinition } from '../content/equipment';
import { cancelRaiderWindup, type Telegraphed } from './enemyWindup';
import { INTERACTION_RANGE_PX, CLOTH_MASK_PROTECTION_SECONDS, gameToolDefinition } from '../config/balance';
import { TILE_SIZE } from '../config/platform';
import { dungeonForInstance } from '../content/dungeons';
import { npcIsDead } from './npcConsequences';
import { npcCanGiveMissions, lyraMissionTarget, nearNpcMissionTarget } from './npcQuestLocations';
import { LYRA_SHOP_REBUILD, LYRA_SHOP_RETURN, LYRA_TEMPLE_STEPS } from '../content/lyraTempleChapter';
import {
  BOSS_DEFEATED, BOSS_FOG, BOSS_ISLANDS, BOSS_WHOLE, PUSH_BLOCK_COOLDOWN_TICKS,
  type TemplePartDefinition, type TemplePartDefinitionOf, type TemplePartState, type TemplePartStateOf,
} from '../content/templeParts';
import {
  AIR_STORM_FIELD, FIRE_SEAL_MIN_DAMAGE, TEMPLE_DISCOVERY_RADIUS_TILES, TEMPLES, templeDefinition,
  templeForInstanceKey, templeForOverworldArea, isCinderColossus, isStoneWarden, isStormSovereign, isTideSerpent,
  type TempleBossState, type TempleDefinition, type TempleId, type TempleInstanceState, type TempleLayout, type TempleProgress, type TempleSign,
} from '../content/temples';
import type { TempleWaterFloor } from '../content/templeParts';
import { saveCurrentArea, restoreVisitedArea } from './areas';
import { hasElarisFallen, isCivicRebuilt } from './elarisFall';
import { strikeReachPx } from './strike';
import { equippedTool, repairBrokenToolOnUse } from './gameplayCommands';
import { reconcileResourceStacks } from './inventoryStacks';
import { CORNERSTONE_REWARDS } from '../content/civicBuild';
import { grantCornerstone } from './civicBuild';
import { isMagicUnlocked, magicAbility, magicShieldActive, selectMagic, unlockMagic } from './magicStatus';
import { advanceStoneWarden, createStoneWarden, hitStoneWarden, WARDEN, igniteVein, pillarState } from './stoneWarden';
import { fireRouteTarget } from './fireTempleRoute';
import { advanceCinderColossus, colossusImpsAfterCrack, COLOSSUS, createCinderColossus, hitCinderColossus } from './cinderColossus';
import { advanceTideSerpent, createTideSerpent, hitTideSerpent, SERPENT } from './tideSerpent';
import { advanceStormSovereign, createStormSovereign, hitStormSovereign, SOVEREIGN, strikeSovereignAnchor } from './stormSovereign';
import { beginPlayerDefeat, isRespawnProtected, type PlayerDefeatResult } from './survivalCycle';
import {
  advanceBrambles, advanceConduit, advanceSigil, advanceStormRing, advanceVent, advanceWaterValve, chargeConduit, conditionMet,
  conditionTermMet, cycleWaterValve, flowPush, fogCovers, hitSeal, hitSigil, igniteBramble, initialPartState, latchSigil, lightBrazier,
  manaWellGain, openShortcut, openVent, partActive, partTiles, rectContainsTile, resolveDoor, resolveFog,
  resolvePlate, strikeBarrier, templeFogDamage, barrierClear, barrierTool, touching, waterFloorState,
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
export interface TempleResult {
  ok: boolean;
  message: string;
  barrierHit?: { id: string; material: 'stone' | 'tree' | 'plant'; done: boolean };
  /** A sign the player chose to read: the presentation shows it on a card. */
  sign?: TempleSignRead;
  /** A one-off find (sanctum reward, hidden relic): its message stays until the player dismisses it. */
  treasure?: { readonly name: string; readonly place: string };
}

export interface TempleSignRead { readonly chamber: string; readonly sign: TempleSign }

/** Interaction ids for signs, kept apart from part ids. */
export const TEMPLE_SIGN_PREFIX = 'sign:';
/** A little wider than a part's reach: a sign is read, not touched. */
export const TEMPLE_SIGN_REACH_PX = INTERACTION_RANGE_PX * 1.25;

/** Every sign of the temple the player stands in, with its chamber's name. */
export function activeTempleSigns(state: GameState): TempleSignRead[] {
  const active = activeLayout(state);
  if (!active) return [];
  return active.layout.chambers.flatMap(chamber => (chamber.signs ?? []).map(sign => ({ chamber: chamber.name, sign })));
}

/** The rooms speak for themselves here: no goal panel, and a route beacon instead. */
export function templeIsWordless(layout: TempleLayout): boolean {
  return layout.wordless === true;
}

interface BarrierAim { x: number; y: number; minDot: number }

/** Shown once on load to saves that had every spell before v105. */
export const MAGIC_FADE_NOTICE = 'The elemental magic has faded. Lyra believes the old temples can restore it.';

const TICKS_PER_SECOND = 60;
/** Stone Warden adds: two or three Bolts, or one sword swing. */
export const PEBBLE_MITE_HP = 4;
/** Lightning stuns a Pebble-mite: it cannot bite for this long. */
export const PEBBLE_MITE_STUN_TICKS = 180;
export function stunTempleAdd(state: GameState, creature: Telegraphed & { id: string; nextAttackTick: number }): void {
  if (!creature.id.startsWith('temple-add-')) return;
  cancelRaiderWindup(creature);
  creature.nextAttackTick = Math.max(creature.nextAttackTick, state.tick + PEBBLE_MITE_STUN_TICKS);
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

export function inUndergroundSanctuary(state: GameState): boolean {
  return !!dungeonForInstance(state.currentArea.key) || inTempleSanctuary(state);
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

/** A fresh guardian for this layout: the Stone Warden, the Cinder Colossus or the Tide Serpent. */
function createTempleBoss(layout: TempleLayout): TempleBossState {
  if (layout.boss?.kind === 'cinder-colossus') return createCinderColossus(layout.boss);
  if (layout.boss?.kind === 'tide-serpent') return createTideSerpent(layout.boss);
  if (layout.boss?.kind === 'storm-sovereign') return createStormSovereign(layout.boss);
  return createStoneWarden(layout);
}

/**
 * The boss pseudo terms that hold now (content/templeParts.ts): defeated, and
 * for the Storm Sovereign whether its arena is whole, in islands or in fog.
 */
export function templeBossTerms(instance: TempleInstanceState, bossDefeated: boolean): ReadonlySet<string> {
  const terms = new Set<string>();
  if (bossDefeated) terms.add(BOSS_DEFEATED);
  const boss = instance.boss;
  const phase = isStormSovereign(boss) && boss.awake ? boss.phase : null;
  if (phase === 'islands') terms.add(BOSS_ISLANDS); else terms.add(BOSS_WHOLE);
  if (phase === 'fog') terms.add(BOSS_FOG);
  return terms;
}
function activeBossTerms(state: GameState, active: { temple: TempleDefinition; instance: TempleInstanceState }): ReadonlySet<string> {
  return templeBossTerms(active.instance, templeProgress(state, active.temple.id).bossDefeated);
}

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
    if (part.kind === 'secret-relic') part.claimed = progress.secretClaimed;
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
    boss: layout.boss && !progress.bossDefeated ? createTempleBoss(layout) : null,
    addsSpawned: 0,
  };
}

/** What the outer gate says, without moving the player. */
export function templeGateStatus(state: GameState, temple: TempleDefinition): TempleResult {
  const progress = templeProgress(state, temple.id);
  if (temple.requires && !isMagicUnlocked(state, temple.requires)) {
    const spell = magicAbility(temple.requires).label;
    const source = TEMPLES.find(other => other.reward === temple.requires);
    return { ok: false, message: `The ${temple.name} opens only to ${spell}.${source ? ` You learn ${spell} in the ${source.name}.` : ''}` };
  }
  if (temple.id === 'fire' && !progress.entered && !templeProgress(state, 'earth').rewardClaimed)
    return { ok: false, message: 'Claim the Elemental Heart beyond the Stone Warden first.' };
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
  if (state.homesteadDefense?.active) state.homesteadDefense.active.left = true;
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
  if (id === 'earth') return { ok: true, message: 'You enter the Earth Temple · The Buried Kingdom. The ancient lift hangs silent above the court.' };
  return { ok: true, message: `You enter the ${temple.name}: ${temple.title}. The Whiteout, raids and the Shake cannot reach you here. You carry ${state.inventory['cloth-mask']} cloth masks and ${state.inventory.arrow} arrows; nothing inside will give you more.` };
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

// ── Water floors (the Water temple) ─────────────────────────────────────────

/** The water floor on this tile and what the water has made of it, or null. */
function waterFloorAt(layout: TempleLayout, instance: TempleInstanceState, tileX: number, tileY: number):
  { floor: TempleWaterFloor; now: ReturnType<typeof waterFloorState> } | null {
  for (const floor of layout.waterFloors ?? []) {
    if (!rectContainsTile(floor.rect, tileX, tileY)) continue;
    const valve = instance.parts[floor.valve];
    if (valve?.kind !== 'water-valve') continue;
    return { floor, now: waterFloorState(floor, valve.level) };
  }
  return null;
}
/** An open pool is under water here: deep water for every rule (Levitation crosses, feet do not). */
export function templeTileFlooded(state: GameState, tileX: number, tileY: number): boolean {
  const active = activeLayout(state);
  const water = active && waterFloorAt(active.layout, active.instance, tileX, tileY);
  return !!water && water.floor.kind === 'pool' && water.now === 'flooded';
}
/**
 * Never a safe footing to return to: a lava crust, any tile whose water can
 * rise or whose float can sink, and a gate that closes again on its own.
 */
export function templeTileUnsafeFooting(state: GameState, tileX: number, tileY: number): boolean {
  const active = activeLayout(state);
  if (!active) return false;
  if (templeTileCrusted(state, tileX, tileY)) return true;
  if ((active.layout.waterFloors ?? []).some(floor => rectContainsTile(floor.rect, tileX, tileY))) return true;
  return defsOf(active.layout, 'door').some(def => !def.latch && rectContainsTile(partTiles(def), tileX, tileY));
}
/** Standing here is impossible right now: the water has risen over it, or a door has closed on it. */
export function templeTileDrowns(state: GameState, tileX: number, tileY: number): boolean {
  const active = activeLayout(state);
  if (!active) return false;
  const water = waterFloorAt(active.layout, active.instance, tileX, tileY);
  if (water && water.now === 'flooded') return true;
  return active.layout.parts.some(def => (def.kind === 'door' || def.kind === 'shortcut-door')
    && rectContainsTile(partTiles(def), tileX, tileY) && !partActive(active.instance.parts[def.id], state.tick));
}
/**
 * The pixels the temple's currents move the player this tick (doubled while
 * levitating), summed over every current under the player.
 */
export function templeFlowPush(state: GameState, levitating: boolean): { x: number; y: number } {
  const active = activeLayout(state);
  if (!active) return { x: 0, y: 0 };
  const tile = playerTile(state);
  let x = 0, y = 0;
  for (const def of defsOf(active.layout, 'current')) {
    if (!rectContainsTile(def.rect, tile.x, tile.y)) continue;
    const push = flowPush(def, state.tick, levitating);
    x += push.x; y += push.y;
  }
  let terms: ReadonlySet<string> | null = null;
  for (const def of defsOf(active.layout, 'wind-vent')) {
    if (!rectContainsTile(def.rect, tile.x, tile.y)) continue;
    if (def.activeWhen && !conditionMet(def.activeWhen, active.instance.parts, state.tick, terms ??= activeBossTerms(state, active))) continue;
    const push = flowPush(def, state.tick, levitating);
    x += push.x; y += push.y;
  }
  return { x, y };
}
/** A wind wall stands on this tile: solid to feet and Levitation, open to a Gale dash. */
export function templeTileWindWall(state: GameState, tileX: number, tileY: number): boolean {
  const active = activeLayout(state);
  return !!active && defsOf(active.layout, 'wind-wall').some(def => rectContainsTile(def.rect, tileX, tileY));
}
/** Whether a wind vent blows right now (for the placeholders). */
export function templeVentBlowing(state: GameState, id: string): boolean {
  const active = activeLayout(state);
  const def = active?.layout.parts.find(part => part.id === id);
  if (!active || def?.kind !== 'wind-vent') return false;
  return !def.activeWhen || conditionMet(def.activeWhen, active.instance.parts, state.tick, activeBossTerms(state, active));
}

/** A temple part makes this tile solid right now. */
export function templeTileBlocked(state: GameState, tileX: number, tileY: number): boolean {
  const active = activeLayout(state);
  if (!active) return false;
  if (active.instance.parts['flame'] && ((tileX === 44 && tileY === 91) || (tileX === 60 && tileY === 94))) return true;
  const warden = active.instance.boss;
  if (isStoneWarden(warden) && tileY<=46 && tileY>=31
    && WARDEN_PILLARS.some((p,i)=>p.x===tileX && p.y===tileY && pillarState(warden,i)==='standing')) return true;
  // A flooded passage is water to the ceiling: solid to everyone and everything.
  const water = waterFloorAt(active.layout, active.instance, tileX, tileY);
  if (water?.floor.kind === 'passage' && water.now === 'flooded') return true;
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
  if (waterFloorAt(active.layout, active.instance, tileX, tileY)?.now === 'afloat') return true;
  return defsOf(active.layout, 'bridge').some(def => stateOf(active.instance, def).lowered && rectContainsTile(def.rect, tileX, tileY));
}
/** A cooling crust (a bridge that melts again) covers this tile: walkable, but never a safe footing. */
export function templeTileCrusted(state: GameState, tileX: number, tileY: number): boolean {
  const active = activeLayout(state);
  if (!active) return false;
  return defsOf(active.layout, 'bridge').some(def => def.latch === false && stateOf(active.instance, def).lowered && rectContainsTile(def.rect, tileX, tileY));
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
  return floor && (!chasm || templeTileBridged(state, tileX, tileY)) && !templeTileBlocked(state, tileX, tileY)
    && !templeTileFlooded(state, tileX, tileY);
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
  const terms = templeBossTerms(instance, progress.bossDefeated);

  // Clocks.
  for (const def of layout.parts) {
    const part = parts[def.id]!;
    if (part.kind === 'target-sigil') changed = advanceSigil(part, tick) || changed;
    else if (part.kind === 'conduit-crystal') changed = advanceConduit(part, tick) || changed;
    else if (part.kind === 'water-valve' && def.kind === 'water-valve' && advanceWaterValve(def, part, tick)) {
      changed = true;
      pushTempleEvent(state, `${def.label ?? 'The valve'}: the water flows back to ${part.level}.`);
    }
    else if (part.kind === 'storm-ring' && def.kind === 'storm-ring') {
      const ring = advanceStormRing(def, part, tick);
      changed = ring.changed || changed;
      if (ring.strike && rectContainsTile(def.rect, tile.x, tile.y) && !magicShieldActive(state)) {
        state.player.hp = Math.max(0, state.player.hp - def.damage);
        if (state.player.hp === 0) return { changed: true, defeat: beginPlayerDefeat(state, 'arcane-storm') };
      }
    }
  }
  const burning = defsOf(layout, 'bramble').filter(def => stateOf(instance, def).phase === 'burning');
  changed = advanceBrambles(defsOf(layout, 'bramble'), parts, tick) || changed;
  // Fire spreads: a bramble burning out beside a brazier lights it.
  for (const bramble of burning) {
    if (stateOf(instance, bramble).phase !== 'gone') continue;
    for (const brazier of defsOf(layout, 'brazier')) {
      if (touching(partTiles(bramble), partTiles(brazier))) changed = lightBrazier(stateOf(instance, brazier), 'fireball') || changed;
    }
  }

  // Plates, then everything derived from conditions (twice, for short chains).
  if (instance.companionPlateId && !holdingCompanion(state, instance)) {
    instance.companionPlateId = null; instance.companionHolderId = null; changed = true;
    pushTempleEvent(state, 'Your companion left the plate.');
  }
  const blocks = defsOf(layout, 'push-block').map(def => stateOf(instance, def));
  for (const def of defsOf(layout, 'pressure-plate')) {
    const rect = partTiles(def);
    // A plate at the bottom of a pontoon shaft is pressed only by what the sunk float carries down.
    const shaft = waterFloorAt(layout, instance, def.x, def.y);
    const reachable = !shaft || shaft.floor.kind !== 'pontoon' || shaft.now === 'sunk';
    changed = resolvePlate(stateOf(instance, def), {
      player: reachable && !shaft && (state.player.elevation ?? 0) === 0 && rectContainsTile(rect, tile.x, tile.y),
      companion: reachable && instance.companionPlateId === def.id,
      block: reachable && blocks.some(block => rectContainsTile(rect, block.tileX, block.tileY)),
      weight: reachable && !!def.heldWhen && conditionMet(def.heldWhen, parts, tick, terms),
    }) || changed;
  }
  for (let pass = 0; pass < 2; pass++) {
    for (const def of layout.parts) {
      const part = parts[def.id]!;
      if (def.kind === 'door' && part.kind === 'door') {
        const opened = resolveDoor(def, part, conditionMet(def.when, parts, tick, terms));
        if (opened && part.open && def.latch) {
          // Timed sigils that opened a latch door stay lit with it.
          for (const id of def.when.all) { const sigil = parts[id]; if (sigil?.kind === 'target-sigil') latchSigil(sigil); }
        }
        changed = opened || changed;
      } else if (def.kind === 'bridge' && part.kind === 'bridge') {
        const holds = conditionMet(def.when, parts, tick, terms);
        // A cooling crust (latch: false) holds only while its valve does.
        const lowered = def.latch === false ? holds : part.lowered || holds;
        if (lowered !== part.lowered) { part.lowered = lowered; changed = true; }
      } else if (def.kind === 'purifier-vent' && part.kind === 'purifier-vent') {
        changed = advanceVent(part, !!def.plate && partActive(parts[def.plate], tick), tick) || changed;
      }
    }
  }
  for (const def of defsOf(layout, 'temple-fog')) {
    const released = !def.activeWhen || conditionMet(def.activeWhen, parts, tick, terms);
    const cleared = defsOf(layout, 'purifier-vent').some(vent => vent.fog === def.id && partActive(parts[vent.id], tick));
    changed = resolveFog(stateOf(instance, def), released, cleared) || changed;
  }
  // A push block left on lava when its crust melts sinks; another slides out of its chute.
  for (const def of defsOf(layout, 'push-block')) {
    const block = stateOf(instance, def);
    if (waterFloorAt(layout, instance, block.tileX, block.tileY)?.floor.kind === 'pontoon') continue;
    const sunk = layout.chasms.some(rect => rectContainsTile(rect, block.tileX, block.tileY)) && !templeTileBridged(state, block.tileX, block.tileY);
    if (!sunk || (tile.x === def.x && tile.y === def.y)) continue;
    block.tileX = def.x; block.tileY = def.y; block.lastPushTick = tick; changed = true;
    pushTempleEvent(state, `The ${(def.label ?? 'block').toLowerCase()} sinks into the lava. Another slides out of its chute.`);
  }
  for (const def of defsOf(layout, 'brazier')) {
    const brazier = stateOf(instance, def);
    if (brazier.lit && waterFloorAt(layout, instance, def.x, def.y)?.now === 'flooded') { brazier.lit = false; changed = true; }
  }
  for (const chamber of layout.chambers) {
    if (chamber.solvedBy && !progress.solvedChambers.includes(chamber.id) && partActive(parts[chamber.solvedBy], tick)) {
      progress.solvedChambers.push(chamber.id); changed = true;
    }
  }
  reportPartChanges(state, layout, parts, before, tick);

  // Crushing currents: only a Shield survives them.
  for (const def of defsOf(layout, 'current')) {
    if (!def.crushing || !rectContainsTile(def.rect, tile.x, tile.y) || magicShieldActive(state) || isRespawnProtected(state)) continue;
    const damage = Math.floor((tick + 1) * def.crushing / TICKS_PER_SECOND) - Math.floor(tick * def.crushing / TICKS_PER_SECOND);
    if (damage <= 0) continue;
    state.player.hp = Math.max(0, state.player.hp - damage); changed = true;
    if (state.player.hp === 0) return { changed: true, defeat: beginPlayerDefeat(state, 'exposure') };
  }

  if (temple.id === 'earth' && parts['flame']) {
    const step = advanceKeeper(state);
    changed = changed || step.changed;
    if (step.damage && !magicShieldActive(state) && !isRespawnProtected(state)) {
      state.player.hp = Math.max(0,state.player.hp - Math.max(1,step.damage - equipmentBonuses(state).armour));
      if (!state.player.hp) return {changed:true, defeat:beginPlayerDefeat(state,'creature')};
    }
  }

  // The boss.
  const boss = instance.boss;
  if (isCinderColossus(boss) && layout.boss?.kind === 'cinder-colossus') {
    const colossus = advanceColossusTick(state, layout, instance, boss, progress);
    changed = colossus.changed || changed;
    if (colossus.defeat) return { changed: true, defeat: colossus.defeat };
  } else if (isTideSerpent(boss) && layout.boss?.kind === 'tide-serpent') {
    const serpentBoss = layout.boss;
    const basin = (layout.waterFloors ?? []).find(floor => floor.id === serpentBoss.basin);
    const sluice = parts[serpentBoss.sluice];
    const step = advanceTideSerpent(boss, serpentBoss, {
      tick, playerX: state.player.x, playerY: state.player.y,
      playerInArena: rectContainsTile(serpentBoss.arena, tile.x, tile.y),
      basinDry: !!basin && sluice?.kind === 'water-valve' && waterFloorState(basin, sluice.level) === 'dry',
    });
    changed = step.changed || changed;
    if (step.playerDamage > 0 && !magicShieldActive(state) && !isRespawnProtected(state)) {
      state.player.hp = Math.max(0, state.player.hp - Math.max(1, step.playerDamage - equipmentBonuses(state).armour));
      changed = true;
      if (state.player.hp === 0) return { changed: true, defeat: beginPlayerDefeat(state, 'creature') };
    }
    if (boss.phase === 'defeated' && !progress.bossDefeated) { progress.bossDefeated = true; changed = true; }
  } else if (isStormSovereign(boss) && layout.boss?.kind === 'storm-sovereign') {
    const sovereign = layout.boss;
    const step = advanceStormSovereign(boss, sovereign, {
      tick, playerX: state.player.x, playerY: state.player.y,
      playerInArena: rectContainsTile(sovereign.arena, tile.x, tile.y),
      pylonsCharged: sovereign.pylons.every(id => partActive(parts[id], tick)),
      braziersLit: sovereign.braziers.every(id => partActive(parts[id], tick)),
    });
    changed = step.changed || changed;
    if (step.event === 'grounded') {
      for (const id of sovereign.pylons) { const pylon = parts[id]; if (pylon?.kind === 'conduit-crystal') pylon.chargedUntilTick = null; }
      pushTempleEvent(state, 'The four pylons ground its storm. The arena floor falls away into islands: Bolt the storm anchor on each outer island.');
    } else if (step.event === 'stuck') {
      pushTempleEvent(state, `The fire burns its fog away and the Sovereign is caught in the open for ${SOVEREIGN.stuckTicks / TICKS_PER_SECOND} s. An arrow in its eye!`);
    } else if (step.event === 'unstuck') {
      quenchArenaBraziers(instance, sovereign.braziers);
      pushTempleEvent(state, 'The Sovereign tears free. Its fog rolls back and the braziers die.');
    }
    if (step.playerDamage > 0 && !magicShieldActive(state) && !isRespawnProtected(state)) {
      state.player.hp = Math.max(0, state.player.hp - Math.max(1, step.playerDamage - equipmentBonuses(state).armour));
      changed = true;
      if (state.player.hp === 0) return { changed: true, defeat: beginPlayerDefeat(state, 'arcane-storm') };
    }
    if (boss.phase === 'defeated' && !progress.bossDefeated) { progress.bossDefeated = true; changed = true; }
  } else if (isStoneWarden(boss) && layout.boss?.kind === 'stone-warden') {
    const arena = layout.boss.arena;
    // Old saves could be in the arena before Fireball was a midpoint reward.
    if (boss.fallen===undefined && rectContainsTile(arena,tile.x,tile.y)) {
      state.wildCreatures = state.wildCreatures.filter(creature => !creature.id.startsWith('temple-add-'));
      if (!isMagicUnlocked(state,'fireball')) {
        unlockMagic(state,'fireball');
        selectMagic(state,'fireball');
        state.player.mana=state.player.maxMana;
        pushTempleEvent(state,'The Buried Flame answers. Fireball learned.');
      }
    }
    const step = advanceStoneWarden(boss, {
      tick, playerX: state.player.x, playerY: state.player.y,
      playerInArena: rectContainsTile(arena, tile.x, tile.y),
      // The arena perimeter stops a charge. Its pillars yield to it.
      solidAt: (x,y) => !rectContainsTile(arena,Math.floor(x/TILE_SIZE),Math.floor(y/TILE_SIZE)),
    });
    changed = step.changed || changed;
    if (step.shattered) pushTempleEvent(state,'A pillar falls. Its molten vein stays exposed.');
    if (step.impact) wardenImpacts.add(state);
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
  return false;
}
/** For the HUD: the player is in temple fog right now. */
export function playerInTempleFog(state: GameState): boolean {
  const active = activeLayout(state);
  return !!active && breathingFog(state, active.layout, active.instance);
}

// ── Boss adds and the Cinder Colossus ───────────────────────────────────────

function templeAddsAlive(state: GameState): number {
  return state.wildCreatures.filter(creature => creature.id.startsWith('temple-add-') && creature.hp > 0).length;
}
/** Pebble-mites and ember imps: small adds, always at the starter level so Lightning clears them fast. */
function spawnTempleAdds(state: GameState, instance: TempleInstanceState, x: number, y: number, count: number): void {
  for (let index = 0; index < count; index++) {
    const angle = (instance.addsSpawned * 2.3) % (Math.PI * 2);
    const add = newWildCreature(`temple-add-${++instance.addsSpawned}`, 'craghopper',
      Math.round(x + Math.cos(angle) * TILE_SIZE * 2.5), Math.round(y + Math.sin(angle) * TILE_SIZE * 2.5),
      state.gameBalance.world, '0,0');
    add.aggroUntilTick = state.tick + 60 * 60 * 10;
    add.maxHp = PEBBLE_MITE_HP; add.hp = PEBBLE_MITE_HP;
    state.wildCreatures.push(add);
  }
}
function quenchArenaBraziers(instance: TempleInstanceState, ids: readonly string[]): void {
  for (const id of ids) { const part = instance.parts[id]; if (part?.kind === 'brazier') part.lit = false; }
}
function crustTicks(layout: TempleLayout, bridge: TemplePartDefinitionOf<'bridge'>): number {
  const valve = layout.parts.find(def => bridge.when.all.includes(def.id));
  return valve?.kind === 'target-sigil' ? valve.ticks ?? 360 : 0;
}

function advanceColossusTick(
  state: GameState, layout: TempleLayout, instance: TempleInstanceState,
  colossus: Extract<TempleBossState, { kind: 'cinder-colossus' }>, progress: TempleProgress,
): TempleAdvanceResult {
  const boss = layout.boss as Extract<NonNullable<TempleLayout['boss']>, { kind: 'cinder-colossus' }>;
  const tick = state.tick;
  const tile = playerTile(state);
  const step = advanceCinderColossus(colossus, {
    tick, playerX: state.player.x, playerY: state.player.y,
    playerInArena: rectContainsTile(boss.arena, tile.x, tile.y),
    braziersLit: boss.braziers.every(id => partActive(instance.parts[id], tick)),
    solidAt: (x, y) => {
      const tx = Math.floor(x / TILE_SIZE), ty = Math.floor(y / TILE_SIZE);
      return !rectContainsTile(boss.arena, tx, ty) || templeTileBlocked(state, tx, ty);
    },
    impsAlive: templeAddsAlive(state),
  });
  let changed = step.changed;
  if (step.quench) { quenchArenaBraziers(instance, boss.braziers); pushTempleEvent(state, 'The shell slams shut and the arena braziers die.'); }
  spawnTempleAdds(state, instance, colossus.x, colossus.y, step.impsToSpawn);
  // Ember imps smother any lit arena brazier they reach while the shell is closed.
  if (colossus.awake && colossus.phase === 'armored') {
    for (const imp of state.wildCreatures) {
      if (!imp.id.startsWith('temple-add-') || imp.hp <= 0) continue;
      for (const id of boss.braziers) {
        const def = partDef(layout, id), part = instance.parts[id];
        if (!def || part?.kind !== 'brazier' || !part.lit) continue;
        if (Math.hypot(imp.x - px(def.x), imp.y - px(def.y)) > COLOSSUS.impSmotherPx) continue;
        part.lit = false; changed = true;
        pushTempleEvent(state, `An ember imp smothers the ${(def.label ?? 'brazier').toLowerCase()}.`);
      }
    }
  }
  if (step.playerDamage > 0 && !magicShieldActive(state) && !isRespawnProtected(state)) {
    state.player.hp = Math.max(0, state.player.hp - Math.max(1, step.playerDamage - equipmentBonuses(state).armour));
    changed = true;
    if (state.player.hp === 0) return { changed: true, defeat: beginPlayerDefeat(state, 'creature') };
  }
  if (colossus.phase === 'defeated' && !progress.bossDefeated) {
    progress.bossDefeated = true; changed = true;
    state.wildCreatures = state.wildCreatures.filter(creature => !creature.id.startsWith('temple-add-'));
  }
  return { changed, defeat: null };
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
    if (instance.keeper && keeperZone(state) === instance.keeper.id) {
      const {x,y} = KEEPERS[instance.keeper.id];
      const entry = circle(x,y,TILE_SIZE*.87);
      if (entry !== null) candidates.push({distance:entry, apply:()=>({x,y,message:breakKeeperSeal(state).message})});
    }
    for (const def of layout.parts) {
      const part = instance.parts[def.id]!;
      const cx = (def.x + (def.w ?? 1) / 2) * TILE_SIZE, cy = (def.y + (def.h ?? 1) / 2) * TILE_SIZE;
      if (def.kind === 'target-sigil' && part.kind === 'target-sigil') {
        const entry = circle(cx, cy, TILE_SIZE * .5);
        if (entry !== null && projectile === 'arrow') candidates.push({ distance: entry, apply: () => {
          hitSigil(def, part, tick);
          const chamber = layout.chambers.find(entry => entry.progress?.parts.includes(def.id));
          const count = chamber?.progress ? ` · ${chamber.progress.parts.filter(id => conditionTermMet(id, instance.parts, tick)).length} / ${chamber.progress.parts.length} lit` : '';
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
          if (waterFloorAt(layout, instance, def.x, def.y)?.now === 'flooded')
            return { message: `${def.label ?? 'The brazier'} is under water. Drain it first.`, x: cx, y: cy };
          if (def.sequence && !part.lit) {
            const group = defsOf(layout, 'brazier').filter(other => other.sequence?.group === def.sequence!.group);
            const litBefore = group.filter(other => stateOf(instance, other).lit).length;
            if (litBefore !== def.sequence.index) {
              for (const other of group) stateOf(instance, other).lit = false;
              return { message: `Out of order: ${def.label ?? 'that brazier'} flares and every brazier in the row gutters out. Start again with the first.`, x: cx, y: cy };
            }
          }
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
        if (entry !== null) candidates.push({ distance: entry, apply: () => {
          cycleWaterValve(def, part, tick);
          const refill = part.resetAtTick !== null ? ` · it refills in ${Math.round((part.resetAtTick - tick) / TICKS_PER_SECOND)} s` : '';
          return { message: `${def.label ?? 'Valve'}: water ${part.level}${refill}`, x: cx, y: cy };
        } });
      }
    }
    if (isCinderColossus(instance.boss) && instance.boss.phase !== 'defeated' && instance.boss.awake && layout.boss?.kind === 'cinder-colossus') {
      const colossus = instance.boss, arenaBraziers = layout.boss.braziers;
      const entry = circle(colossus.x, colossus.y, COLOSSUS.radiusPx);
      if (entry !== null) candidates.push({ distance: entry, apply: () => {
        const hit = hitCinderColossus(colossus, projectile, arrow.damage, tick);
        if (hit === 'defeated') { progress.bossDefeated = true; state.wildCreatures = state.wildCreatures.filter(creature => !creature.id.startsWith('temple-add-')); }
        if (hit === 'crack') {
          quenchArenaBraziers(instance, arenaBraziers);
          spawnTempleAdds(state, instance, colossus.x, colossus.y, colossusImpsAfterCrack(templeAddsAlive(state)));
        }
        return { message: {
          crack: `The core cracks · ${colossus.cracks} of ${COLOSSUS.cracks}. The shell slams shut and the braziers die.`,
          defeated: 'The Cinder Colossus splits and goes cold. The sanctum door grinds open.',
          'shell-closed': 'The shell is closed. Light all three arena braziers to overheat it.',
          'too-weak': `The core drinks ${arrow.damage} heat. It needs ${COLOSSUS.coreMinDamage} or more: refill at the well.`,
          'fire-only': 'Only a Fireball can crack the core.',
        }[hit], x: colossus.x, y: colossus.y };
      } });
    } else if (isTideSerpent(instance.boss) && instance.boss.phase !== 'defeated' && instance.boss.awake && layout.boss?.kind === 'tide-serpent') {
      const serpent = instance.boss, sluiceId = layout.boss.sluice;
      const entry = circle(serpent.x, serpent.y, SERPENT.radiusPx);
      if (entry !== null) candidates.push({ distance: entry, apply: () => {
        const hit = hitTideSerpent(serpent, projectile, arrow.damage);
        const sluice = instance.parts[sluiceId];
        if ((hit === 'wound' || hit === 'defeated') && sluice?.kind === 'water-valve') {
          // A wound floods the basin again; the killing blow leaves it drained for good.
          sluice.level = hit === 'defeated' ? 'low' : 'high'; sluice.resetAtTick = null;
        }
        if (hit === 'defeated') progress.bossDefeated = true;
        return { message: {
          submerged: 'It is under the water. Drain the basin with the arena sluice.',
          gill: 'The gill plate splits open. Now a Fireball of 20 or more.',
          'gill-already-open': 'The gill is already open: strike it with a Fireball.',
          'gill-closed': 'Its scales turn the fire aside. Split the gill plate with an arrow first.',
          'too-weak': `The gill drinks ${arrow.damage} heat. It needs ${SERPENT.woundMinDamage} or more.`,
          wound: `A wound · ${serpent.wounds} of ${SERPENT.wounds}. It thrashes, and the sluice bursts: the basin floods.`,
          defeated: 'The Tide Serpent goes still, and the water drains away for good. The sanctum door grinds open.',
          bolt: 'Bolt crackles off its wet scales. Arrow the gill, then Fireball it.',
        }[hit], x: serpent.x, y: serpent.y };
      } });
    } else if (isStormSovereign(instance.boss) && instance.boss.phase !== 'defeated' && instance.boss.awake && layout.boss?.kind === 'storm-sovereign') {
      const sovereign = instance.boss;
      if (sovereign.phase === 'islands' && projectile === 'lightning') {
        layout.boss.anchors.forEach((anchor, index) => {
          const ax = px(anchor.x), ay = px(anchor.y);
          const entry = circle(ax, ay, TILE_SIZE * .6);
          if (entry !== null && !sovereign.anchors[index]) candidates.push({ distance: entry, apply: () => {
            strikeSovereignAnchor(sovereign, index);
            const count = sovereign.anchors.filter(Boolean).length;
            return { message: `Storm anchor struck · ${count} of ${sovereign.anchors.length}`, x: ax, y: ay };
          } });
        });
      }
      const entry = circle(sovereign.x, sovereign.y, SOVEREIGN.radiusPx);
      if (entry !== null) candidates.push({ distance: entry, apply: () => {
        const hit = hitStormSovereign(sovereign, projectile);
        if (hit === 'defeated') progress.bossDefeated = true;
        return { message: {
          charged: 'The storm turns the blow aside. Bolt the four pylons so they all hold a charge at once.',
          anchored: 'It is wrapped in wind. Bolt the storm anchor on each outer island.',
          hidden: 'It hides in its fog. Light the three braziers around it to burn the fog away.',
          'arrows-only': 'Its eye is open: it needs an arrow.',
          defeated: 'The arrow finds its eye. The Storm Sovereign comes apart into still air. The crown door grinds open.',
        }[hit], x: sovereign.x, y: sovereign.y };
      } });
    } else if (isStoneWarden(instance.boss) && instance.boss.phase !== 'defeated' && instance.boss.awake) {
      const boss = instance.boss;
      for (const [index,p] of WARDEN_PILLARS.entries()) {
        if (pillarState(boss,index)!=='vein') continue;
        const x=px(p.x),y=px(p.y);
        const distance=circle(x,y,TILE_SIZE*.84);
        if (distance!==null) candidates.push({distance,apply:()=>{
          if (projectile!=='fireball') return {message:'Only Fireball can ignite the vein.',x,y};
          if (!igniteVein(boss,index,tick)) return {message:null,x,y};
          state.player.mana=state.player.maxMana;
          wardenImpacts.add(state);
          return {x,y,message:boss.seamsBroken===WARDEN.plates
            ? 'The last plate splits. Watch the ceiling!'
            : 'One plate shattered. The vein restores your mana.'};
        }});
      }
      const entry = circle(boss.x, boss.y, WARDEN.radiusPx);
      if (entry !== null) candidates.push({ distance: entry, apply: () => {
        const hit = hitStoneWarden(boss, projectile, tick);
        if (hit === 'defeated') { progress.bossDefeated = true; state.wildCreatures = state.wildCreatures.filter(creature => !creature.id.startsWith('temple-add-')); }
        return { message: {
          defeated: 'The Stone Warden crumbles. The sanctum door grinds open.',
          armoured: 'The plates absorb the hit. Ignite a shattered pillar with Fireball.',
          closed: 'Lure the Warden into a wall to open the core.',
          'wrong-spell': 'Strike the core with Fireball or an arrow.',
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
    if (instance.keeper?.phase === 'exposed' && keeperZone(state) === instance.keeper.id) targets.push(KEEPERS[instance.keeper.id]);
    for (const def of layout.parts) {
      const part = instance.parts[def.id]!;
      const wanted = projectile === 'arrow'
        ? (part.kind === 'target-sigil' && !(def.kind === 'target-sigil' && def.mode === 'latch' && part.lit)) || part.kind === 'purifier-vent' || part.kind === 'water-valve'
        : (part.kind === 'brazier' && !part.lit) || (part.kind === 'conduit-crystal' && projectile === 'lightning')
          || (projectile === 'fireball' && ((part.kind === 'seal-stone' && !part.broken) || (part.kind === 'bramble' && part.phase === 'intact')));
      if (wanted) targets.push({ x: (def.x + (def.w ?? 1) / 2) * TILE_SIZE, y: (def.y + (def.h ?? 1) / 2) * TILE_SIZE });
    }
    const boss = instance.boss;
    if (isCinderColossus(boss)) { if (boss.awake && boss.phase === 'overheated' && projectile === 'fireball') targets.push({ x: boss.x, y: boss.y }); }
    else if (isTideSerpent(boss)) {
      if (boss.awake && boss.phase === 'stranded' && (projectile === 'arrow' ? !boss.gillOpen : projectile === 'fireball' && boss.gillOpen)) targets.push({ x: boss.x, y: boss.y });
    } else if (isStormSovereign(boss)) {
      if (boss.awake && boss.phase === 'stuck' && projectile === 'arrow') targets.push({ x: boss.x, y: boss.y });
      if (boss.awake && boss.phase === 'islands' && projectile === 'lightning' && layout.boss?.kind === 'storm-sovereign')
        layout.boss.anchors.forEach((anchor, index) => { if (!boss.anchors[index]) targets.push({ x: px(anchor.x), y: px(anchor.y) }); });
    } else if (isStoneWarden(boss) && boss.awake) {
      if (projectile==='fireball') WARDEN_PILLARS.forEach((p,i)=>{
        if (pillarState(boss,i)==='vein') targets.push({x:px(p.x),y:px(p.y)});
      });
      if (boss.seamsBroken===WARDEN.plates && boss.phase==='stunned' && projectile!=='lightning')
        targets.push({x:boss.x,y:boss.y});
    }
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
export function nearbyTempleInteraction(state: GameState, aim?: BarrierAim): TempleInteraction | null {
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
    if (aim && barrierTool(def)) {
      if (distance > reach) return;
      // Check each occupied tile so aiming at either end of a wide wall works.
      let aimed = false;
      for (let i = 0; i < rect.w; i++) for (let j = 0; j < rect.h; j++) {
        const dx = px(rect.x + i) - state.player.x;
        const dy = px(rect.y + j) - state.player.y;
        const d = Math.hypot(dx, dy);
        if (d <= reach && dx * aim.x + dy * aim.y >= d * aim.minDot) aimed = true;
      }
      if (!aimed) return;
    }
    if (distance > reach || (best && best.distance <= distance)) return;
    best = { partId: def.id, label, hint, x: (rect.x + rect.w / 2) * TILE_SIZE, y: (rect.y + rect.h / 2) * TILE_SIZE, distance };
  };
  for (const def of layout.parts) {
    const part = instance.parts[def.id]!;
    switch (def.kind) {
      case 'temple-exit': consider(def, def.label ?? 'Leave the temple', 'Return to the door outside · E'); break;
      case 'attunement-shrine':
        if (def.liftTo) {
          if (partActive(instance.parts['lift-bridge'], state.tick)) consider(def, def.label!, 'Ride the lift · checkpoint · E');
          break;
        }
        if (def.teaches && !keeperAtRest(state,'foreman')) break;
        if (def.teaches && !isMagicUnlocked(state, def.teaches)) {
          consider(def, 'Learn Fireball', 'Buried Flame · E');
          break;
        }
        consider(def, part.kind === 'attunement-shrine' && part.attuned ? 'Rest at the shrine' : 'Attune at the shrine', 'Checkpoint · full MP · E'); break;
      case 'cracked-wall': case 'root-barrier': case 'bramble': {
        if (barrierClear(part)) break;
        const tool = barrierTool(def)!;
        const thick = def.kind === 'bramble' && def.thick;
        const required = tool === 'axe' ? 'an axe' : 'a ' + TOOL_NAMES[tool];
        const verb = def.kind === 'cracked-wall' ? 'Break' : def.kind === 'root-barrier' ? 'Chop' : 'Cut';
        const name = def.label ?? (def.kind === 'cracked-wall' ? 'cracked wall' : def.kind === 'root-barrier' ? 'root barrier' : 'bramble');
        consider(def, thick ? `${name} · too thick to cut` : `${verb} the ${name.toLowerCase()}`,
          thick ? 'Only fire will clear this' : toolKind(state) === tool ? `${verb} \u00b7 E` : `Equip ${required}`, strikeReachPx(state));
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
      case 'secret-relic': if (def.kind === 'secret-relic' && part.kind === 'secret-relic' && !part.claimed)
        consider(def, `Take the ${equipmentDefinition(def.equipment).name}`, `${def.label ?? 'A relic'} · E`); break;
      default: break;
    }
  }
  // No reading in the middle of a keeper fight: the seal owns the button.
  const fighting = instance.keeper && keeperZone(state) === instance.keeper.id;
  for (const { sign } of fighting ? [] : activeTempleSigns(state)) {
    const x = px(sign.x), y = px(sign.y);
    const distance = Math.hypot(state.player.x - x, state.player.y - y);
    const current = best as (TempleInteraction & { distance: number }) | null;
    if (distance > TEMPLE_SIGN_REACH_PX || (current && current.distance <= distance)) continue;
    best = { partId: TEMPLE_SIGN_PREFIX + sign.id, label: 'Read sign', hint: 'E', x, y, distance };
  }
  if (!best && temple.id === 'earth') {
    if (instance.keeper?.phase === 'exposed' && keeperZone(state) === instance.keeper.id) {
      const {x,y} = KEEPERS[instance.keeper.id];
      if (Math.hypot(state.player.x-x,state.player.y-y) <= TILE_SIZE*3)
        return {partId:'keeper-seal',label:'Break seal',hint:'Exposed seal · E',x,y};
    }
    for (const miner of MINERS) {
      const x=px(miner.x), y=px(miner.y);
      if (Math.hypot(state.player.x-x,state.player.y-y) <= TILE_SIZE*2.2)
        return {partId:miner.id,label:'Listen',hint:miner.name+' · '+miner.trade+' · E',x,y};
    }
    for (const record of KINGDOM_RECORDS) {
      const x = px(record.x), y = px(record.y);
      if (state.player.y > y && Math.hypot(state.player.x - x, state.player.y - y) <= INTERACTION_RANGE_PX)
        return { partId: record.id, label: record.label, hint: record.hint + ' · E', x, y };
    }
  }
  if (!best) return null;
  const { distance: _distance, ...interaction } = best as TempleInteraction & { distance: number };
  return interaction;
}

export function performTempleInteraction(state: GameState, aim?: BarrierAim): TempleResult {
  const interaction = nearbyTempleInteraction(state, aim);
  if (!interaction) return { ok: false, message: 'Nothing here to use.' };
  if (interaction.partId.startsWith('door:')) return enterTemple(state, interaction.partId.slice(5) as TempleId);
  if (interaction.partId.startsWith(TEMPLE_SIGN_PREFIX)) {
    const id = interaction.partId.slice(TEMPLE_SIGN_PREFIX.length);
    const read = activeTempleSigns(state).find(entry => entry.sign.id === id);
    if (read) return { ok: true, message: '', sign: read };
  }
  const active = activeLayout(state)!;
  const { layout, instance, temple } = active;
  const progress = templeProgress(state, temple.id);
  if (temple.id === 'earth') {
    if (interaction.partId === 'keeper-seal') return breakKeeperSeal(state);
    const miner = MINERS.find(entry=>entry.id===interaction.partId);
    if (miner) return {ok:true,message:miner.name+' · '+(partActive(instance.parts['lift-bridge'],state.tick) ? miner.after : miner.line)};
    const record = KINGDOM_RECORDS.find(entry => entry.id === interaction.partId);
    if (record) return { ok: true, message: 'awake' in record && partActive(instance.parts['lift-bridge'], state.tick) ? record.awake : record.text };
  }
  const def = partDef(layout, interaction.partId)!;
  const part = instance.parts[def.id]!;
  const tile = playerTile(state);
  switch (def.kind) {
    case 'temple-exit': return leaveTemple(state);
    case 'attunement-shrine':
      const destination = def.liftTo ? partDef(layout, def.liftTo)! : def;
      for (const shrine of defsOf(layout, 'attunement-shrine')) stateOf(instance, shrine).attuned = shrine.id === destination.id;
      progress.lastShrine = destination.id;
      state.player.mana = state.player.maxMana;
      if (def.liftTo) {
        state.player.x = px(destination.x);
        state.player.y = px(destination.y + (destination.y < def.y ? -2 : 2));
        state.player.facing = destination.y < def.y ? 'up' : 'down';
        delete state.player.elevation;
        delete state.player.verticalVelocity;
        delete state.player.hoverElevation;
        return { ok: true, message: destination.y < def.y ? 'The lift descends. Checkpoint · Lower Landing' : 'The lift rises. Checkpoint · Crown Court' };
      }
      if (def.teaches && unlockMagic(state, def.teaches)) {
        selectMagic(state, def.teaches);
        return { ok: true, message: 'Fireball learned and selected. The roots in the court shudder in the heat.' };
      }
      return { ok: true, message: `Attuned at the ${def.label ?? 'shrine'}. Your MP is full; you will wake here if you fall.` };
    case 'cracked-wall': case 'root-barrier': case 'bramble': {
      if (state.tick < state.actionCooldownUntilTick) return { ok: false, message: 'Not ready yet' };
      const held = equippedTool(state);
      if (held && toolKind(state) === barrierTool(def) && !(def.kind === 'bramble' && def.thick)) {
        const repair = repairBrokenToolOnUse(state, held);
        if (repair) return repair;
      }
      const strike = strikeBarrier(def, part, toolKind(state));
      if (!strike.ok) return { ok: false, message: strike.reason === 'too-thick' ? 'Too thick for a sickle. This would burn.'
        : strike.reason === 'wrong-tool' ? `Equip ${def.kind === 'root-barrier' ? 'an axe' : 'a ' + TOOL_NAMES[barrierTool(def)!]} to clear this.` : 'Already clear.' };
      const tool = equippedTool(state)!;
      const definition = gameToolDefinition(state, tool.definitionId);
      state.actionCooldownUntilTick = state.tick + definition.actionTicks;
      tool.durability = Math.max(0, tool.durability - Math.max(1, definition.wearPerHit));
      // Keep the tool equipped through its last swing, as gathering does.
      const barrierHit = { id: def.id, done: strike.done,
        material: def.kind === 'cracked-wall' ? 'stone' : def.kind === 'root-barrier' ? 'tree' : 'plant' } as const;
      if (!strike.done) return { ok: true, barrierHit, message: `${strike.hitsLeft} more ${strike.hitsLeft === 1 ? 'swing' : 'swings'}` };
      if (def.kind === 'cracked-wall' && def.floodsFog) return { ok: true, barrierHit, message: 'The pale wall gives way, and fog pours out into the corridor beyond.' };
      return { ok: true, barrierHit, message: def.kind === 'cracked-wall' ? 'The wall crumbles.' : def.kind === 'root-barrier' ? 'The roots fall away.' : 'The bramble is cleared.' };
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
    case 'secret-relic': return claimTempleSecret(state);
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
  const altar = defsOf(layout, 'reward-altar')[0];
  const label = altar?.label ?? temple.rewardLabel;
  const treasure = { name: label.charAt(0).toUpperCase() + label.slice(1), place: temple.name };
  if (temple.id === 'earth') return { ok: true, treasure, message: `Elemental Heart · +10 max MP · Root Sigil · +${CORNERSTONE_REWARDS.templeComplete} Elarium. The eastern passage leads outside.` };
  const after = temple.id === 'fire' ? ' Walk the Long Flue home and levitate across the lava moat into the vestibule.'
    : temple.id === 'water' ? ' The bell door west opens onto a crushing current: raise a Shield before you step into it.'
    : temple.id === 'air' ? ' The crown door east opens onto walls of wind. Aim and cast Gale to dash straight through them.' : '';
  return { ok: true, treasure, message: `You take ${temple.rewardLabel} from ${altar?.label ?? 'the altar'}. Elemental Heart: +10 max MP. ${temple.sigil} earned. +${CORNERSTONE_REWARDS.templeComplete} Elarium.${after}` };
}

/**
 * The backtrack secret: a relic behind a room that needs a later temple's
 * spell. One per temple, once per player; a full bag drops it at your feet.
 */
export function claimTempleSecret(state: GameState): TempleResult {
  const active = activeLayout(state);
  if (!active) return { ok: false, message: 'You are not inside a temple.' };
  const { temple, instance, layout } = active;
  const progress = templeProgress(state, temple.id);
  const relic = defsOf(layout, 'secret-relic')[0];
  if (!relic) return { ok: false, message: 'Nothing is hidden here.' };
  if (progress.secretClaimed) return { ok: false, message: 'You have already taken this relic.' };
  progress.secretClaimed = true;
  stateOf(instance, relic).claimed = true;
  const item = equipmentDefinition(relic.equipment);
  const inBag = grantEquipment(state, item.id, px(relic.x), px(relic.y + 1));
  return { ok: true, treasure: { name: item.name, place: temple.name }, message: `You take the ${item.name}: a temple relic, found nowhere else.${inBag ? ' Wear it from your Bag.' : ' Your Bag is full: it lies at your feet.'}` };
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
  delete instance.keeper;
  instance.fogExposureTicks = 0; instance.fogDamageDealt = 0;
  if (instance.boss && !templeProgress(state, temple.id).bossDefeated) {
    instance.boss = createTempleBoss(layout);
    if (layout.boss?.kind === 'cinder-colossus') quenchArenaBraziers(instance, layout.boss.braziers);
    if (layout.boss?.kind === 'tide-serpent') {
      const sluice = instance.parts[layout.boss.sluice];
      if (sluice?.kind === 'water-valve') { sluice.level = 'high'; sluice.resetAtTick = null; }
    }
    if (layout.boss?.kind === 'storm-sovereign') {
      quenchArenaBraziers(instance, layout.boss.braziers);
      for (const id of layout.boss.pylons) { const pylon = instance.parts[id]; if (pylon?.kind === 'conduit-crystal') pylon.chargedUntilTick = null; }
    }
  }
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
  for (let step = LYRA_TEMPLE_STEPS[temples.lyraStep]; step; step = LYRA_TEMPLE_STEPS[temples.lyraStep]) {
    const done = step.id === LYRA_SHOP_REBUILD
      ? hasElarisFallen(state) && isCivicRebuilt(state, 'magic-shop') : step.completeWhen?.(temples);
    if (!done) break;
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
  if (!current || step !== temples.lyraStep || !current.conversation) {
    // A world step under way counts as "not yet" for a conversation that comes after it.
    const asked = step === temples.lyraStep ? step + 1 : step;
    return { ok: false, message: staleQuestStepMessage(asked, temples.lyraStep, current?.objective ?? null) };
  }
  const homecoming = current.id === LYRA_SHOP_RETURN;
  const ghost = npcIsDead(state, 'lyra-apprentice');
  const target = lyraMissionTarget(state, step);
  if (state.pendingRespawn) return { ok: false, message: 'Recover before speaking to Lyra.' };
  if (homecoming && (!hasElarisFallen(state) || !isCivicRebuilt(state, 'magic-shop')))
    return { ok: false, message: 'Finish rebuilding the Elaris Magic Shop first.' };
  if ((ghost || homecoming) && (!target || !nearNpcMissionTarget(state, target)))
    return { ok: false, message: ghost ? 'Speak to Lyra’s ghost inside the Elaris magic shop.' : 'Speak to Lyra inside the rebuilt Elaris magic shop.' };
  temples.lyraStep += 1;
  reconcileLyraChapter(state);
  if (homecoming) {
    grantCornerstone(state, CORNERSTONE_REWARDS.chapterComplete);
    if (ghost) return { ok: true, message: 'Lyra’s ghost lights the four sigils. The restored shop stands in her memory.' };
  }
  return { ok: true, message: current.conversation.result };
}
/** Lyra studies in Sylvaren while displaced and returns when her shop stands. */
export function lyraLocation(state: GameState): 'elaris' | 'sylvaren' {
  return hasElarisFallen(state) && !isCivicRebuilt(state, 'magic-shop') && !npcIsDead(state, 'lyra-apprentice') ? 'sylvaren' : 'elaris';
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

const wardenImpacts = new WeakSet<GameState>();
export function takeWardenImpact(state:GameState) { return wardenImpacts.delete(state); }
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
    const counted = chamber?.progress ? ` (${chamber.progress.parts.filter(id => conditionTermMet(id, parts, tick)).length} / ${chamber.progress.parts.length} ${chamber.progress.label})` : '';
    if (def.kind === 'door' || def.kind === 'shortcut-door') pushTempleEvent(state, now ? `${label || 'A door'} opens.` : `${label || 'A door'} closes again.`);
    else if (def.kind === 'bridge' && def.when.all.includes(BOSS_WHOLE)) continue; // The boss already announces the arena collapse.
    else if (def.kind === 'bridge' && def.latch === false) pushTempleEvent(state, now ? `The lava crusts over: ${Math.round(crustTicks(layout, def) / TICKS_PER_SECOND)} s to cross.` : 'The crust melts back into lava.');
    else if (def.kind === 'bridge' && now) pushTempleEvent(state, `${label || 'A bridge'} lowers across the chasm.`);
    else if (def.kind === 'brazier' && !now) pushTempleEvent(state, `${label || 'A brazier'} goes dark${counted}.`);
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
    const done = chamber.progress.parts.filter(id => conditionTermMet(id, instance.parts, tick)).length;
    status.push(`${done} / ${chamber.progress.parts.length} ${chamber.progress.label}`);
    const remaining = chamber.progress.parts.map(id => instance.parts[id])
      .filter((part): part is Extract<TemplePartState, { kind: 'target-sigil' }> => part?.kind === 'target-sigil' && part.litUntilTick !== null && part.lit)
      .map(part => Math.ceil((part.litUntilTick! - tick) / TICKS_PER_SECOND));
    if (remaining.length) status.push(`first fades in ${Math.min(...remaining)} s`);
  }
  const boss = instance.boss;
  if (isCinderColossus(boss)) {
    if (chamber.id === 'colossus' && boss.awake && boss.phase !== 'defeated') {
      status.push(`Core ${boss.cracks} / ${COLOSSUS.cracks}`);
      if (boss.phase === 'overheated') status.push(`shell open ${Math.max(0, Math.ceil((boss.phaseUntilTick - tick) / TICKS_PER_SECOND))} s`);
    }
  } else if (isTideSerpent(boss)) {
    if (chamber.id === 'serpent' && boss.awake && boss.phase !== 'defeated') {
      status.push(`Wounds ${boss.wounds} / ${SERPENT.wounds}`);
      if (boss.phase === 'stranded') status.push(boss.gillOpen ? 'gill open: Fireball it' : 'stranded: arrow the gill');
    }
  } else if (isStormSovereign(boss)) {
    if (chamber.id === 'sovereign' && boss.awake && boss.phase !== 'defeated' && layout.boss?.kind === 'storm-sovereign') {
      const sovereign = layout.boss;
      if (boss.phase === 'storm') status.push(`Phase 1 / 3 · ${sovereign.pylons.filter(id => partActive(instance.parts[id], tick)).length} / ${sovereign.pylons.length} pylons charged`);
      else if (boss.phase === 'islands') status.push(`Phase 2 / 3 · ${boss.anchors.filter(Boolean).length} / ${boss.anchors.length} storm anchors`);
      else if (boss.phase === 'fog') status.push(`Phase 3 / 3 · ${sovereign.braziers.filter(id => partActive(instance.parts[id], tick)).length} / ${sovereign.braziers.length} braziers lit`);
      else status.push(`Stuck for ${Math.max(0, Math.ceil((boss.stuckUntilTick - tick) / TICKS_PER_SECOND))} s: shoot its eye with an arrow`);
    }
  }
  // Every valve of this chamber: where its water stands, and when a sluice refills.
  for (const def of defsOf(layout, 'water-valve')) {
    if (def.chamber !== chamber.id) continue;
    const valve = stateOf(instance, def);
    const refill = valve.resetAtTick !== null ? ` (refills in ${Math.max(0, Math.ceil((valve.resetAtTick - tick) / TICKS_PER_SECOND))} s)` : '';
    status.push(`${def.label ?? 'Water'}: ${valve.level}${refill}`);
  }
  // Seal rooms and the colossus are about heat: Fireball deals exactly the MP it spends.
  const sealHere = layout.parts.some(def => def.kind === 'seal-stone' && def.chamber === chamber.id && !partActive(instance.parts[def.id], tick));
  if (sealHere || (chamber.id === 'colossus' && isCinderColossus(boss) && boss.phase !== 'defeated')
    || (chamber.id === 'serpent' && isTideSerpent(boss) && boss.phase !== 'defeated')) status.push(`MP ${state.player.mana} (a Fireball now deals ${state.player.mana})`);
  const holder = holdingCompanion(state, instance);
  const plate = instance.companionPlateId ? partDef(layout, instance.companionPlateId) : undefined;
  if (holder && plate) status.push(`${holder.name} is holding the ${(plate.label ?? 'plate').toLowerCase()}`);
  if (temple.id === 'earth' && instance.parts['lift-bridge']) {
    const flame = isMagicUnlocked(state, 'fireball');
    const restored = partActive(instance.parts['lift-bridge'], tick);
    let goal = chamber.goal;
    if (chamber.id === 'hub') goal = restored ? 'Ride the lift north of the court.' :
      flame ? 'Free the lift from the petrified roots.' : 'Restore the lift · Seek the buried flame west of the court.';
    if (chamber.id === 'street' && partActive(instance.parts['fs-bridge'], tick))
      goal = flame ? 'Return east to the court.' : 'Explore the excavation across the bridge.';
    if (instance.keeper && instance.keeper.id === keeperZone(state)) {
      const fight = instance.keeper, def = KEEPERS[fight.id];
      const action = fight.phase === 'raising' ? (inStrike(state,fight) ? 'In danger · Step clear of the marked ground.' : 'Clear · Stay outside the rings.') :
        fight.phase === 'exposed' ? 'Break the bright seal up close or shoot it.' : 'Watch for the next strike.';
      const seconds = Math.max(0,Math.ceil((fight.until-tick)/TICKS_PER_SECOND));
      const timer = fight.phase === 'raising' ? ' · Impact in '+seconds+' s' : fight.phase === 'exposed' ? ' · Open for '+seconds+' s' : '';
      return {title:def.name,goal:action,status:`Seals ${fight.broken} / ${def.seals}`+timer};
    }
    if (chamber.id === 'dig' && flame) goal = 'Return east to the court.';
    if (chamber.id==='warden') {
      goal='Enter the sanctum to the north.';
      if (isStoneWarden(boss) && !progress.bossDefeated) {
        const armoured=boss.seamsBroken<WARDEN.plates;
        const vein=WARDEN_PILLARS.some((_,i)=>pillarState(boss,i)==='vein');
        const left=boss.phaseUntilTick-tick;
        if (boss.rockfall) {
          goal=Math.hypot(state.player.x-boss.rockfall.x,state.player.y-boss.rockfall.y)<=WARDEN.rockRadius
            ? 'Falling stone · Leave the red circle!' : 'Clear · Stay out of the collapse.';
        } else if (boss.phase==='charge' || (boss.phase==='windup' && left<=WARDEN.lockTicks)) goal='Charge locked · Sidestep!';
        else if (state.player.mana===0 && (vein || !armoured)) goal='Refill at the blue well near the south gate.';
        else if (armoured) goal=vein ? 'Cast Fireball at a glowing pillar stump.' : 'Lead the charge through a brass-banded pillar.';
        else goal=boss.phase==='stunned' ? 'Core open · Fireball or shoot the Warden!' : 'Dodge a charge into the wall.';
        status.push(armoured ? 'Armour · '+(boss.seamsBroken ? '1 plate left' : '2 plates left') : 'Armour gone');
        if (boss.rockfall || (boss.phase==='stunned' && !armoured))
          status.push(Math.ceil(((boss.rockfall?.at??boss.phaseUntilTick)-tick)/TICKS_PER_SECOND)+' s');
      }
    }
    if (progress.rewardClaimed && chamber.id === 'exit') goal = 'Leave through the eastern passage.';
    return { title: chamber.name, goal, status: status.filter(item => item !== 'Solved').join(' · ') };
  }
  status.push(`${state.inventory['cloth-mask']} masks · ${state.inventory.arrow} arrows`);
  return { title: chamber.name, goal: chamber.goal, status: status.join(' · ') };
}

// ── Route and telegraphs (temple-signs-plan.md Phase 2) ─────────────────────

/**
 * The tile the route beacon stands on: what the player needs next, in the
 * temple they stand in. Only wordless temples have a route (Earth and Fire so far).
 * Null when the next step is a fight, a choice, or explained on a sign
 * (luring a charge), so a beacon never points the wrong way. Reads only.
 */
export function templeRouteTarget(state: GameState): { x: number; y: number } | null {
  const active = activeLayout(state);
  if (!active || !templeIsWordless(active.layout) || state.pendingRespawn) return null;
  const { instance, temple } = active;
  const progress = templeProgress(state, temple.id);
  const tile = playerTile(state);
  if (temple.id === 'fire') return fireRouteTarget(state, instance, progress, tile);
  if (temple.id !== 'earth') return null;
  // A keeper fight owns the moment: its marked ground and seal are the cues.
  if (instance.keeper && keeperZone(state) === instance.keeper.id) return null;
  if (progress.bossDefeated) {
    if (!progress.rewardClaimed) return { x: 80, y: 15 };
    return tile.y < 26 ? { x: 85, y: 16 } : null;
  }
  const boss = instance.boss;
  if (isStoneWarden(boss) && boss.awake) {
    const armoured = boss.seamsBroken < WARDEN.plates;
    const vein = WARDEN_PILLARS.findIndex((_, i) => pillarState(boss, i) === 'vein');
    const needsMana = state.player.mana === 0 && (vein >= 0 || !armoured);
    if (needsMana) return { x: 80, y: 47 };
    if (armoured && vein >= 0) return WARDEN_PILLARS[vein]!;
    return null;
  }
  if (partActive(instance.parts['lift-bridge'], state.tick)) {
    // Below the lift: the Warden's arena lies north of the landing.
    if (tile.y < 62) return tile.y >= 53 ? { x: 80, y: 51 } : null;
    return { x: 80, y: 77 };
  }
  if (isMagicUnlocked(state, 'fireball')) return { x: 80, y: 84 };
  if (partActive(instance.parts['fs-bridge'], state.tick)) return { x: 41, y: 91 };
  return { x: 55, y: 91 };
}

/**
 * Boss and keeper telegraphs as two flags the sound layer watches: `danger`
 * (a locked charge, a hammer rising, stone about to fall) and `opening`
 * (a seal shines, a vein glows, the core is open). A false → true edge is the
 * event. Pure reads; the world already shows each of these.
 */
export function templeTelegraphs(state: GameState): { danger: boolean; opening: boolean } {
  const active = activeLayout(state);
  if (!active) return { danger: false, opening: false };
  const { instance } = active;
  const keeper = instance.keeper && keeperZone(state) === instance.keeper.id ? instance.keeper : null;
  if (keeper) return { danger: keeper.phase === 'raising', opening: keeper.phase === 'exposed' };
  const boss = instance.boss;
  // Slag gathering under the player; the shell standing open.
  if (isCinderColossus(boss)) return { danger: boss.awake && boss.slag.length > 0, opening: boss.awake && boss.phase === 'overheated' };
  if (!isStoneWarden(boss) || !boss.awake || boss.phase === 'defeated') return { danger: false, opening: false };
  const tick = state.tick;
  const locked = boss.phase === 'charge' || (boss.phase === 'windup' && boss.phaseUntilTick - tick <= WARDEN.lockTicks);
  const armoured = boss.seamsBroken < WARDEN.plates;
  const vein = WARDEN_PILLARS.some((_, i) => pillarState(boss, i) === 'vein');
  return { danger: locked || !!boss.rockfall, opening: armoured ? vein : boss.phase === 'stunned' };
}
