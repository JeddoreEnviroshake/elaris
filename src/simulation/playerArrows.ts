import { prepareCompanionAttack, finishCompanionAttack } from './companionCombat';
import { TILE_SIZE } from '../config/platform';
import { dungeonBossFor, dungeonPathClear } from '../content/dungeons';
import { gameToolDefinition, PLAYER_ARROW_DROP_AT_RANGE_TILES, type StrikeTarget } from '../config/balance';
import { isOpeningTuftle } from '../content/onboarding';
import { RAIDER_BODY } from '../content/raiders';
import { equippedBow, damageResourceNode, damageStructure, structureHp, structureMaxHp } from './gameplayCommands';
import { buildingCenterPx, effectiveBoundaryEdge, effectiveBuildingDimensions } from './buildingGeometry';
import { buildableById } from '../content/buildingParts';
import { multipliedDamage, payUseCost, useCostShortfall } from './strike';
import { magicDamageBonus, magicStaffPowerBonus } from './characterProgression';
import { counterRaiderHit } from './enemyWindup';
import { damageRaider, nearestRaiderInRange, playerShotDamage, playerShotRangePx } from './raids';
import { nearestHuntableCreature } from './creatureStrike';
import { damageWildCreature } from './tameChance';
import { provokeCreature } from './creatureCombat';
import { awardCreatureDefeat } from './creatureDefeat';
import type { GameState, RaiderState } from './state';
import { stunTempleAdd, templeAimAssist, templeProjectileHit } from './temples';
import { boltBalance, isMagicUnlocked, selectedMagic, spellBalance } from './magicStatus';
import { leavesCreatureCalm, recordSpellUse, siphonMana } from './spellMastery';
import { livingNpcsInRoom, nearestHostileNpc } from './npcPresence';
import { damageNpc } from './npcCombat';

export interface PlayerArrow {
  id: number;
  /** Absent on existing saves and bow arrows. */
  kind?: 'lightning' | 'fireball';
  originX: number;
  originY: number;
  x: number;
  y: number;
  /** Height in tiles in the renderer view; thousandths in saved flight state. */
  height: number;
  /** Launch height for an elevated shot; old/grounded shots retain the 1050 default. */
  originHeight?: number;
  dx: number;
  dy: number;
  slope: number;
  distance: number;
  range: number;
  damage: number;
  /**
   * The locked target this projectile curves toward. Steering is turn-rate
   * limited (HOMING_DEGREES_PER_TILE) and gives up once the target falls
   * outside HOMING_CONE_DEGREES of the flight, so a lock guides, never guarantees.
   */
  homing?: HomingTarget;
}

/** What a projectile can curve toward. Resource locks are for spells. */
export interface HomingTarget { kind: 'raider' | 'creature' | 'npc' | 'resource'; id: string }

/** How hard a locked projectile turns, in degrees per tile flown (yaw and pitch alike). */
export const HOMING_DEGREES_PER_TILE = 10;
/** Past this angle off the flight the projectile has missed and flies straight on. */
export const HOMING_CONE_DEGREES = 75;
/** The body height, in tiles, a locked projectile aims its pitch at. */
const HOMING_AIM_HEIGHT_TILES = .8;

/** A lock a given projectile can follow, or nothing. */
export function homingFor(target: { kind: string; id: string } | null | undefined, projectile: 'arrow' | 'lightning' | 'fireball'): HomingTarget | undefined {
  if (!target) return undefined;
  if (target.kind === 'raider' || target.kind === 'creature' || target.kind === 'npc') return { kind: target.kind, id: target.id };
  if (target.kind === 'resource' && projectile !== 'arrow') return { kind: 'resource', id: target.id };
  return undefined;
}

export interface PlayerArrowHit {
  /** 'temple': a temple part, a temple wall or the temple boss (see simulation/temples.ts). */
  kind: 'raider' | 'creature' | 'resource' | 'structure' | 'temple' | 'npc';
  /** Temple hits carry a short HUD message. */
  message?: string;
  projectileKind?: 'lightning' | 'fireball';
  id: string;
  x: number;
  y: number;
  damage: number;
  killed: boolean;
  /** Landed in a raider's opening after a dodged swing (enemyWindup). */
  countered?: boolean;
}

export interface PlayerArrowFlightState {
  area: string;
  tick: number;
  nextId: number;
  arrows: PlayerArrow[];
}

// Authoritative flight values use thousandths so saves and canonical hashes
// remain integer-only. Hit notifications are presentation events only.
const hitEvents = new WeakMap<GameState, PlayerArrowHit[]>();
function runtime(state: GameState): PlayerArrowFlightState {
  let flight = state.playerArrowFlight;
  if (!flight || flight.area !== state.currentArea.key || state.tick < flight.tick || state.pendingRespawn) {
    flight = { area: state.currentArea.key, tick: state.tick, nextId: flight?.nextId ?? 0, arrows: [] };
    state.playerArrowFlight = flight;
    hitEvents.delete(state);
  }
  flight.tick = state.tick;
  return flight;
}

export function playerArrows(state: GameState): readonly PlayerArrow[] {
  const flight = state.playerArrowFlight;
  if (!flight || flight.area !== state.currentArea.key || state.tick < flight.tick || state.pendingRespawn) return [];
  return flight.arrows.map((arrow) => ({ ...arrow,
    x: arrow.x / 1000, y: arrow.y / 1000, height: arrow.height / 1000,
    dx: arrow.dx / 1000, dy: arrow.dy / 1000, slope: arrow.slope / 1000,
    distance: arrow.distance / 1000,
  }));
}

/** Prevent the legacy instant-shot visual tracker from inventing a targeted arrow. */
export function usesDirectionalArrows(state: GameState): boolean {
  return state.playerArrowFlight !== null;
}

export function takePlayerArrowHits(state: GameState): PlayerArrowHit[] {
  const hits = hitEvents.get(state) ?? [];
  hitEvents.delete(state);
  return hits;
}

/** Aim at the selected enemy, then nearby threats, within the bow's current range. */
export function autoTargetArrowAim(
  state: GameState,
  fallback: { x: number; y: number },
  pitchDegrees = 0,
  preferred?: { kind: 'raider' | 'creature' | 'npc'; id: string } | null,
  range = playerShotRangePx(state),
  projectile: 'arrow' | 'lightning' | 'fireball' = 'arrow',
): { direction: { x: number; y: number }; pitchDegrees: number; target?: { kind: 'raider' | 'creature' | 'npc'; id: string } } {
  const selected = preferred?.kind === 'raider'
    ? state.raiders.find((enemy) => enemy.id === preferred.id)
    : preferred?.kind === 'creature'
      ? state.wildCreatures.find((enemy) => enemy.id === preferred.id && !isOpeningTuftle(state, enemy.id))
      : preferred?.kind === 'npc'
        ? livingNpcsInRoom(state).find(npc => npc.id === preferred.id)
        : null;
  const inRange = selected && (!('hp' in selected) || selected.hp > 0)
    && Math.hypot(selected.x - state.player.x, selected.y - state.player.y) <= range;
  // Elemental temples: a sigil, valve, brazier, seal or bramble near the aim takes the shot
  // (after a deliberately selected enemy), so camera-relative and phone aim can hit them.
  const templeAim = inRange ? null : templeAimAssist(state, fallback, projectile, range);
  if (templeAim) return { direction: templeAim, pitchDegrees: 0 };
  const raider = inRange ? null : nearestRaiderInRange(state, range);
  const npc = inRange || raider ? null : nearestHostileNpc(state, range);
  const creature = inRange || raider || npc ? null : nearestHuntableCreature(state, range);
  const target = (inRange ? selected : null) ?? raider ?? npc ?? creature;
  if (!target) return { direction: fallback, pitchDegrees };
  const lock = inRange ? preferred! : raider ? { kind: 'raider' as const, id: raider.id }
    : npc ? { kind: 'npc' as const, id: npc.id } : creature ? { kind: 'creature' as const, id: creature.id } : null;
  const x = target.x - state.player.x; const y = target.y - state.player.y;
  const length = Math.hypot(x, y);
  // Overhead/phone targeting must account for the raised launch point too.
  const elevation = state.player.elevation ?? 0;
  const body = 'kindId' in target ? RAIDER_BODY[target.kindId] : undefined;
  const heightOffset = body ? body.chest - 1.05 + (projectile === 'arrow' ? PLAYER_ARROW_DROP_AT_RANGE_TILES * (length / Math.max(1, range)) ** 2 : 0) : 0;
  const targetPitch = length > 0 ? Math.atan2(heightOffset - elevation / 1000, length / TILE_SIZE) * 180 / Math.PI : 0;
  return { direction: length > 0 ? { x: x / length, y: y / length } : fallback, pitchDegrees: targetPitch, ...(lock ? { target: lock } : {}) };
}

/** Shoot along aim once. No target lookup, steering, or melee fallback. */
export function fireDirectionalArrow(state: GameState, aim: { x: number; y: number }, pitchDegrees = 0,
  lock?: { kind: string; id: string } | null): { ok: boolean; message: string } {
  if (state.pendingRespawn) return { ok: false, message: 'Cannot shoot while defeated' };
  if (state.tick < state.actionCooldownUntilTick) return { ok: false, message: 'Not ready yet' };
  const bow = equippedBow(state);
  if (!bow) return { ok: false, message: 'Equip a bow to shoot' };
  const definition = gameToolDefinition(state, bow.definitionId);
  const shortfall = useCostShortfall(state, definition.useCost);
  if (shortfall) return { ok: false, message: shortfall };
  const length = Math.hypot(aim.x, aim.y);
  if (!Number.isFinite(length) || length === 0 || !Number.isFinite(pitchDegrees)) return { ok: false, message: 'Choose a direction to shoot' };
  const flight = runtime(state);
  flight.arrows.push({
    id: ++flight.nextId, originX: state.player.x, originY: state.player.y,
    x: state.player.x * 1000, y: state.player.y * 1000, height: 1050 + (state.player.elevation ?? 0),
    ...((state.player.elevation ?? 0) > 0 ? { originHeight: 1050 + state.player.elevation! } : {}),
    dx: Math.round(aim.x / length * 1000), dy: Math.round(aim.y / length * 1000),
    slope: Math.round(Math.tan(Math.max(-60, Math.min(60, pitchDegrees)) * Math.PI / 180) * 1000),
    distance: 0, range: playerShotRangePx(state), damage: playerShotDamage(state, null),
    ...homingField(lock, 'arrow'),
  });
  payUseCost(state, definition.useCost);
  state.actionCooldownUntilTick = state.tick + state.gameBalance.defense.playerShotCooldownTicks;
  bow.durability = Math.max(0, bow.durability - Math.max(1, definition.wearPerHit));
  if (bow.durability === 0) state.equippedToolId = null;
  return { ok: true, message: bow.durability === 0 ? 'Arrow fired · Bow broke' : 'Arrow fired' };
}

/** A deliberate resource/building lock takes precedence over automatic hostile aim. */
export function autoTargetLightningAim(state: GameState, fallback: { x: number; y: number }, pitchDegrees = 0,
  preferred?: { kind: string; id: string } | null): { direction: { x: number; y: number }; pitchDegrees: number; target?: { kind: string; id: string } } {
  const range = boltBalance(state).rangePx;
  const node = preferred?.kind === 'resource' ? state.resourceNodes.find(n => n.id === preferred.id && n.hp > 0) : null;
  const building = preferred && ['building', 'facility', 'garden', 'woodlot', 'structure'].includes(preferred.kind)
    ? state.buildings.find(b => b.id === preferred.id && structureMaxHp(b, state.gameBalance) !== null) : null;
  const point = node ?? (building ? buildingCenterPx(building) : null);
  if (point) {
    const x = point.x - state.player.x, y = point.y - state.player.y;
    const distance = Math.hypot(x, y);
    if (distance > 0 && distance <= range) return { direction: { x: x / distance, y: y / distance }, pitchDegrees: 0, ...(node ? { target: { kind: 'resource', id: node.id } } : {}) };
  }
  const enemy: { kind: 'raider' | 'creature' | 'npc'; id: string } | null = preferred?.kind === 'raider' || preferred?.kind === 'creature' || preferred?.kind === 'npc'
    ? { kind: preferred.kind, id: preferred.id } : null;
  return autoTargetArrowAim(state, fallback, pitchDegrees, enemy, range, selectedMagic(state) === 'fireball' ? 'fireball' : 'lightning');
}

/** Base spell damage plus Magic and a usable staff, scaled for the target. */
export function lightningDamage(state: GameState, target: StrikeTarget): number {
  const spell = boltBalance(state);
  const base = spell.damageByTarget[target];
  return multipliedDamage(base > 0 ? base + magicDamageBonus(state) + magicStaffPowerBonus(state) : 0,
    spell.damageMultiplierBpsByTarget[target]);
}

export function fireLightningBolt(state: GameState, aim: { x: number; y: number }, pitchDegrees = 0,
  lock?: { kind: string; id: string } | null): { ok: boolean; message: string } {
  if (!isMagicUnlocked(state, 'lightning')) return { ok: false, message: 'Learn Bolt by talking to Lyra' };
  if (state.pendingRespawn) return { ok: false, message: 'Cannot cast while defeated' };
  if (state.tick < state.actionCooldownUntilTick) return { ok: false, message: 'Not ready yet' };
  const spell = boltBalance(state);
  if (state.player.mana < spell.manaCost) return { ok: false, message: 'Not enough MP' };
  const length = Math.hypot(aim.x, aim.y);
  if (!Number.isFinite(length) || length === 0 || !Number.isFinite(pitchDegrees)) return { ok: false, message: 'Choose a direction to cast' };
  const flight = runtime(state);
  flight.arrows.push({
    id: ++flight.nextId, kind: 'lightning', originX: state.player.x, originY: state.player.y,
    x: state.player.x * 1000, y: state.player.y * 1000, height: 1050 + (state.player.elevation ?? 0),
    ...((state.player.elevation ?? 0) > 0 ? { originHeight: 1050 + state.player.elevation! } : {}),
    dx: Math.round(aim.x / length * 1000), dy: Math.round(aim.y / length * 1000),
    slope: Math.round(Math.tan(Math.max(-60, Math.min(60, pitchDegrees)) * Math.PI / 180) * 1000),
    distance: 0, range: spell.rangePx, damage: lightningDamage(state, 'creature'),
    ...homingField(lock, 'lightning'),
  });
  state.player.mana -= spell.manaCost;
  state.actionCooldownUntilTick = state.tick + spell.cooldownTicks;
  return { ok: true, message: 'Bolt fired' };
}

/** Admin → Global Values → Spells → Fireball with the player's mastery paths folded in. */
function fireballBalance(state: GameState): GameState['gameBalance']['spells']['fireball'] {
  return spellBalance(state).fireball;
}

/** Fireball snapshots its damage before spending the player's entire mana pool. */
export function fireFireball(state: GameState, aim: { x: number; y: number }, pitchDegrees = 0,
  lock?: { kind: string; id: string } | null): { ok: boolean; message: string } {
  if (state.pendingRespawn) return { ok: false, message: 'Cannot cast while defeated' };
  if (state.tick < state.actionCooldownUntilTick) return { ok: false, message: 'Not ready yet' };
  if (state.player.mana < 1) return { ok: false, message: 'Not enough MP' };
  const length = Math.hypot(aim.x, aim.y);
  if (!Number.isFinite(length) || length === 0 || !Number.isFinite(pitchDegrees)) return { ok: false, message: 'Choose a direction to cast' };
  const fireball = fireballBalance(state);
  const flight = runtime(state);
  flight.arrows.push({ id: ++flight.nextId, kind: 'fireball', originX: state.player.x, originY: state.player.y,
    x: state.player.x * 1000, y: state.player.y * 1000, height: 1050 + (state.player.elevation ?? 0),
    ...((state.player.elevation ?? 0) > 0 ? { originHeight: 1050 + state.player.elevation! } : {}),
    dx: Math.round(aim.x / length * 1000), dy: Math.round(aim.y / length * 1000),
    slope: Math.round(Math.tan(Math.max(-60, Math.min(60, pitchDegrees)) * Math.PI / 180) * 1000),
    distance: 0, range: fireball.rangePx, damage: Math.max(1, Math.floor(state.player.mana * fireball.damagePerManaBps / 10_000)),
    ...homingField(lock, 'fireball') });
  state.player.mana = 0;
  state.actionCooldownUntilTick = state.tick + fireball.cooldownTicks;
  return { ok: true, message: 'Fireball fired' };
}

function homingField(lock: { kind: string; id: string } | null | undefined, projectile: 'arrow' | 'lightning' | 'fireball'): { homing?: HomingTarget } {
  const homing = homingFor(lock, projectile);
  return homing ? { homing } : {};
}

function homingPoint(state: GameState, homing: HomingTarget): { x: number; y: number; kindId?: RaiderState['kindId'] } | null {
  if (homing.kind === 'raider') return state.raiders.find(raider => raider.id === homing.id && raider.hp > 0) ?? null;
  if (homing.kind === 'creature') return state.wildCreatures.find(creature => creature.id === homing.id && creature.hp > 0) ?? null;
  if (homing.kind === 'npc') return livingNpcsInRoom(state).find(npc => npc.id === homing.id) ?? null;
  return state.resourceNodes.find(node => node.id === homing.id && node.hp > 0) ?? null;
}

const wrapRadians = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

/**
 * Turn a locked projectile toward its target before this step's sweep. The
 * flight stays a straight line from (originX, originY) through `distance`, so
 * after turning, the origin (and the launch height) is re-anchored behind the
 * current position: every swept collision, temple check and the renderer keep
 * working unchanged. A lost target, or one now too far off the flight, ends
 * the homing for good.
 */
function steerTowardLock(state: GameState, arrow: PlayerArrow, before: number, step: number): void {
  if (!arrow.homing) return;
  const target = homingPoint(state, arrow.homing);
  if (!target) { delete arrow.homing; return; }
  const x = arrow.originX + arrow.dx / 1000 * before, y = arrow.originY + arrow.dy / 1000 * before;
  const tx = target.x - x, ty = target.y - y, remaining = Math.hypot(tx, ty);
  if (remaining < 1) return;
  const heading = Math.atan2(arrow.dy, arrow.dx);
  const off = wrapRadians(Math.atan2(ty, tx) - heading);
  if (Math.abs(off) > HOMING_CONE_DEGREES * Math.PI / 180) { delete arrow.homing; return; }
  const budget = HOMING_DEGREES_PER_TILE * Math.PI / 180 * step / TILE_SIZE;
  const yaw = heading + Math.max(-budget, Math.min(budget, off));
  arrow.dx = Math.round(Math.cos(yaw) * 1000);
  arrow.dy = Math.round(Math.sin(yaw) * 1000);
  arrow.originX = Math.round(x - arrow.dx / 1000 * before);
  arrow.originY = Math.round(y - arrow.dy / 1000 * before);
  // Pitch: the slope that brings the flight to body height at the target,
  // counting the bow's remaining gravity drop, approached at the same rate.
  const nowHeight = heightAt(arrow, before);
  const range = Math.max(1, arrow.range);
  const futureDrop = arrow.kind ? 0
    : PLAYER_ARROW_DROP_AT_RANGE_TILES * (((before + remaining) / range) ** 2 - (before / range) ** 2);
  const targetHeight = target.kindId ? RAIDER_BODY[target.kindId].chest : HOMING_AIM_HEIGHT_TILES;
  const wanted = Math.atan((targetHeight - nowHeight + futureDrop) / (remaining / TILE_SIZE));
  const pitch = Math.atan(arrow.slope / 1000);
  const nextPitch = pitch + Math.max(-budget, Math.min(budget, wanted - pitch));
  const slope = Math.max(-1733, Math.min(1733, Math.round(Math.tan(nextPitch) * 1000)));
  // Keep the height continuous: the launch height absorbs the slope change.
  arrow.originHeight = Math.round((arrow.originHeight ?? 1050) + (arrow.slope - slope) * before / TILE_SIZE);
  arrow.slope = slope;
}

function heightAt(arrow: PlayerArrow, distance: number): number {
  const origin = (arrow.originHeight ?? 1050) / 1000;
  if (arrow.kind) return origin + arrow.slope / 1000 * distance / TILE_SIZE;
  // Gravity acts throughout flight. Longer-range bows have a flatter curve,
  // while a level shot remains within the body hitbox at its effective range.
  const progress = distance / Math.max(1, arrow.range);
  return origin + arrow.slope / 1000 * distance / TILE_SIZE - PLAYER_ARROW_DROP_AT_RANGE_TILES * progress * progress;
}

/** Downward tangent in tiles per tile, shared by flight physics and the mesh. */
export function playerArrowDropSlope(distance: number, range: number): number {
  const reach = Math.max(1, range);
  return -2 * PLAYER_ARROW_DROP_AT_RANGE_TILES * distance * TILE_SIZE / (reach * reach);
}

/** Fixed-step swept collisions catch the first body crossed, including neutral wildlife. */
export function advancePlayerArrows(state: GameState): boolean {
  if (!state.playerArrowFlight) return false;
  const flight = runtime(state);
  let changed = false;
  flight.arrows = flight.arrows.filter((arrow) => {
    const before = arrow.distance / 1000;
    const magicProjectile = arrow.kind !== undefined;
    const spellDamage = (target: StrikeTarget) => arrow.kind === 'fireball' ? arrow.damage : lightningDamage(state, target);
    const after = magicProjectile ? Math.min(arrow.range, before + (arrow.kind === 'fireball' ? fireballBalance(state) : boltBalance(state)).speedPxPerSecond / 60) : before + TILE_SIZE * 18 / 60;
    steerTowardLock(state, arrow, before, after - before);
    let hit: { kind: PlayerArrowHit['kind']; id: string; distance: number } | null = null;
    if (magicProjectile) {
      for (const node of state.resourceNodes) {
        if (node.hp <= 0 || spellDamage(node.kind) === 0) continue;
        const entry = circleEntry(arrow, node.x, node.y, TILE_SIZE * .4, before, after);
        if (entry !== null && (!hit || entry < hit.distance)) hit = { kind: 'resource', id: node.id, distance: entry };
      }
      for (const building of state.buildings) {
        if ((structureHp(building, state.gameBalance) ?? 0) <= 0 || spellDamage('structure') === 0) continue;
        const center = buildingCenterPx(building), size = effectiveBuildingDimensions(building);
        let width = size.tilesWide * TILE_SIZE, depth = size.tilesHigh * TILE_SIZE;
        if (buildableById(building.definitionId).layer === 'boundary') {
          const edge = effectiveBoundaryEdge(building);
          if (edge === 'north' || edge === 'south') depth = TILE_SIZE * .15;
          else width = TILE_SIZE * .15;
        }
        const entry = boxEntry(arrow, center.x, center.y, width, depth, before, after);
        if (entry !== null && (!hit || entry < hit.distance)) hit = { kind: 'structure', id: building.id, distance: entry };
      }
    }
    const npcDamage = magicProjectile ? spellDamage('creature')
      : multipliedDamage(arrow.damage, state.gameBalance.tools.bow.damageMultiplierBpsByTarget.creature);
    const residents = npcDamage > 0 ? livingNpcsInRoom(state, arrow.x / 1000, arrow.y / 1000) : [];
    for (const npc of residents) {
      const entry = circleEntry(arrow, npc.x, npc.y, TILE_SIZE * .3, before, after);
      if (entry !== null && (!hit || entry < hit.distance)) hit = { kind: 'npc', id: npc.id, distance: entry };
    }
    for (const kind of ['raider', 'creature'] as const) {
      const entities = kind === 'raider' ? state.raiders : state.wildCreatures;
      for (const entity of entities) {
        if (entity.hp <= 0 || (magicProjectile ? spellDamage(kind) === 0
          : state.gameBalance.tools.bow.damageMultiplierBpsByTarget[kind] === 0)) continue;
        const x = entity.x - arrow.originX; const y = entity.y - arrow.originY;
        const along = (x * arrow.dx + y * arrow.dy) / 1000;
        const side = (x * arrow.dy - y * arrow.dx) / 1000;
        const boss = kind === 'creature' && !!dungeonBossFor(state.currentArea.key, entity.id);
        const body = 'kindId' in entity ? RAIDER_BODY[entity.kindId] : undefined;
        const radius = TILE_SIZE * (body?.radius ?? (boss ? .48 : .3));
        if (Math.abs(side) > radius) continue;
        const reach = Math.sqrt(radius * radius - side * side);
        const entry = Math.max(before, along - reach);
        if (along + reach < before || entry > after || entry < 0) continue;
        const height = heightAt(arrow, entry);
        if (height < 0.15 || height > (body?.top ?? (boss ? 2.05 : 1.6))) continue;
        if (!hit || entry < hit.distance) hit = { kind, id: entity.id, distance: entry };
      }
    }
    const end = hit?.distance ?? after;
    if (!dungeonPathClear(state.currentArea.key,
      arrow.originX + arrow.dx * before / 1000, arrow.originY + arrow.dy * before / 1000,
      arrow.originX + arrow.dx * end / 1000, arrow.originY + arrow.dy * end / 1000)) {
      changed = true;
      return false;
    }
    // Elemental temples: sigils, valves, braziers, seals, brambles, the boss, and walls that stop everything.
    const temple = templeProjectileHit(state, arrow, before, after);
    if (temple && (!hit || temple.distance <= hit.distance)) {
      const outcome = temple.apply();
      const hits = hitEvents.get(state) ?? [];
      hitEvents.set(state, hits);
      hits.push({ kind: 'temple', ...(arrow.kind ? { projectileKind: arrow.kind } : {}), id: 'temple', x: outcome.x, y: outcome.y,
        damage: 0, killed: false, ...(outcome.message ? { message: outcome.message } : {}) });
      changed = true;
      return false;
    }
    if (hit && (hit.kind === 'resource' || hit.kind === 'structure')) {
      const node = hit.kind === 'resource' ? state.resourceNodes.find(n => n.id === hit.id)! : null;
      const building = hit.kind === 'structure' ? state.buildings.find(b => b.id === hit.id)! : null;
      const target: StrikeTarget = node ? node.kind : 'structure';
      const damage = spellDamage(target);
      const hp = node ? node.hp : structureHp(building!, state.gameBalance)!;
      const point = node ?? buildingCenterPx(building!);
      if (node) damageResourceNode(state, node, damage);
      else damageStructure(state, building!.id, damage);
      const remaining = node ? node.hp : building!.hp ?? hp;
      const hits = hitEvents.get(state) ?? [];
      hitEvents.set(state, hits);
      hits.push({ kind: hit.kind, projectileKind: arrow.kind!, id: hit.id, x: point.x, y: point.y,
        damage: hp - remaining, killed: remaining === 0 });
      changed = true;
      return false;
    }
    if (hit?.kind === 'npc') {
      const npc = residents.find(npc => npc.id === hit!.id)!;
      const result = damageNpc(state, npc.id, npcDamage, arrow.kind ?? 'arrow');
      const hits = hitEvents.get(state) ?? []; hitEvents.set(state, hits);
      hits.push({ kind: 'npc', id: npc.id, x: npc.x, y: npc.y, ...result, ...(arrow.kind ? { projectileKind: arrow.kind } : {}) });
      changed = true; return false;
    }
    if (hit) {
      const entity = hit.kind === 'raider'
        ? state.raiders.find((raider) => raider.id === hit.id)!
        : state.wildCreatures.find((creature) => creature.id === hit.id)!;
      if (hit.kind === 'creature' && isOpeningTuftle(state, hit.id)) return false;
      const hp = entity.hp;
      const damage = magicProjectile ? spellDamage(hit.kind as 'raider' | 'creature')
        : multipliedDamage(arrow.damage, state.gameBalance.tools.bow.damageMultiplierBpsByTarget[hit.kind as 'raider' | 'creature']);
      const assist = prepareCompanionAttack(state, entity.hp, damage);
      let countered = false;
      if (hit.kind === 'raider') {
        const raider = state.raiders.find((candidate) => candidate.id === hit.id)!;
        const counter = counterRaiderHit(state, raider, damage);
        countered = counter.countered;
        damageRaider(state, raider, counter.damage + assist.damage);
      } else {
        const creature = state.wildCreatures.find((wild) => wild.id === hit.id)!;
        damageWildCreature(state, creature, damage + assist.damage);
        // Quiet glyph (or Frost's echo): a quiet spell leaves wild creatures calm.
        if (!(magicProjectile && leavesCreatureCalm(state, arrow.kind === 'fireball' ? 'fireball' : 'lightning', creature))) provokeCreature(state, creature);
        // Elemental temples: Lightning stuns the Stone Warden's Pebble-mites.
        if (arrow.kind === 'lightning') stunTempleAdd(state, creature);
        if (creature.hp === 0) awardCreatureDefeat(state, creature);
      }
      finishCompanionAttack(state, assist, entity.hp === 0);
      // Bolt and Fireball master by landing on real enemies.
      if (magicProjectile && hp - entity.hp > 0) recordSpellUse(state, arrow.kind === 'fireball' ? 'fireball' : 'lightning');
      if (magicProjectile && hp > 0 && entity.hp === 0) siphonMana(state, arrow.kind === 'fireball' ? 'fireball' : 'lightning');
      const hits = hitEvents.get(state) ?? [];
      hitEvents.set(state, hits);
      hits.push({ ...(magicProjectile ? { projectileKind: arrow.kind } : {}), kind: hit.kind, id: hit.id, x: entity.x, y: entity.y, damage: hp - entity.hp, killed: entity.hp === 0, ...(countered ? { countered: true } : {}) });
      changed = true;
      return false;
    }
    arrow.distance = Math.round(after * 1000);
    arrow.x = Math.round(arrow.originX * 1000 + arrow.dx * after);
    arrow.y = Math.round(arrow.originY * 1000 + arrow.dy * after);
    arrow.height = Math.round(heightAt(arrow, after) * 1000);
    return arrow.height > 0 && (magicProjectile ? after < arrow.range : after <= arrow.range + TILE_SIZE * 5);
  });
  return changed;
}

/** Swept circle and slab intersections share the same flight-height check. */
function circleEntry(arrow: PlayerArrow, x: number, y: number, radius: number, before: number, after: number): number | null {
  const dx = x - arrow.originX, dy = y - arrow.originY;
  const along = (dx * arrow.dx + dy * arrow.dy) / 1000;
  const side = (dx * arrow.dy - dy * arrow.dx) / 1000;
  if (Math.abs(side) > radius) return null;
  const reach = Math.sqrt(radius * radius - side * side);
  const entry = Math.max(before, along - reach);
  if (along + reach < before || entry > after || entry < 0) return null;
  return validObjectHeight(arrow, entry) ? entry : null;
}

function validObjectHeight(arrow: PlayerArrow, distance: number): boolean {
  const height = heightAt(arrow, distance);
  return height >= .15 && height <= 1.6;
}

function boxEntry(arrow: PlayerArrow, x: number, y: number, width: number, depth: number, before: number, after: number): number | null {
  // A cast starts outside its caster's current footprint, so standing in a facility never traps it.
  if (Math.abs(arrow.originX - x) < width / 2 && Math.abs(arrow.originY - y) < depth / 2) return null;
  let entry = before, exit = after;
  for (const [origin, direction, center, size] of [[arrow.originX, arrow.dx / 1000, x, width], [arrow.originY, arrow.dy / 1000, y, depth]] as const) {
    const low = center - size / 2, high = center + size / 2;
    if (direction === 0) { if (origin < low || origin > high) return null; continue; }
    const a = (low - origin) / direction, b = (high - origin) / direction;
    entry = Math.max(entry, Math.min(a, b)); exit = Math.min(exit, Math.max(a, b));
    if (entry > exit) return null;
  }
  return validObjectHeight(arrow, entry) ? entry : null;
}
