import { prepareCompanionAttack, finishCompanionAttack } from './companionCombat';
import { TILE_SIZE } from '../config/platform';
import { createDefaultSpellBalance } from '../content/spells';
import { gameToolDefinition, PLAYER_ARROW_DROP_AT_RANGE_TILES, type StrikeTarget } from '../config/balance';
import { isOpeningTuftle } from '../content/onboarding';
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
import type { GameState } from './state';
import { stunTempleAdd, templeAimAssist, templeProjectileHit } from './temples';
import { isMagicUnlocked, selectedMagic } from './magicStatus';
import { livingNpcsInArea, nearestHostileNpc } from './npcPresence';
import { npcIsHostile } from './npcConsequences';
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
  preferred?: { kind: 'raider' | 'creature'; id: string } | null,
  range = playerShotRangePx(state),
  projectile: 'arrow' | 'lightning' | 'fireball' = 'arrow',
): { direction: { x: number; y: number }; pitchDegrees: number } {
  const selected = preferred?.kind === 'raider'
    ? state.raiders.find((enemy) => enemy.id === preferred.id)
    : preferred?.kind === 'creature'
      ? state.wildCreatures.find((enemy) => enemy.id === preferred.id && !isOpeningTuftle(state, enemy.id))
      : null;
  const inRange = selected && selected.hp > 0
    && Math.hypot(selected.x - state.player.x, selected.y - state.player.y) <= range;
  // Elemental temples: a sigil, valve, brazier, seal or bramble near the aim takes the shot
  // (after a deliberately selected enemy), so camera-relative and phone aim can hit them.
  const templeAim = inRange ? null : templeAimAssist(state, fallback, projectile, range);
  if (templeAim) return { direction: templeAim, pitchDegrees: 0 };
  const target = (inRange ? selected : null)
    ?? nearestRaiderInRange(state, range)
    ?? nearestHostileNpc(state, range)
    ?? nearestHuntableCreature(state, range);
  if (!target) return { direction: fallback, pitchDegrees };
  const x = target.x - state.player.x; const y = target.y - state.player.y;
  const length = Math.hypot(x, y);
  // Overhead/phone targeting must account for the raised launch point too.
  const elevation = state.player.elevation ?? 0;
  const targetPitch = elevation > 0 && length > 0 ? Math.atan2(-elevation / 1000, length / TILE_SIZE) * 180 / Math.PI : 0;
  return { direction: length > 0 ? { x: x / length, y: y / length } : fallback, pitchDegrees: targetPitch };
}

/** Shoot along aim once. No target lookup, steering, or melee fallback. */
export function fireDirectionalArrow(state: GameState, aim: { x: number; y: number }, pitchDegrees = 0): { ok: boolean; message: string } {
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
  });
  payUseCost(state, definition.useCost);
  state.actionCooldownUntilTick = state.tick + state.gameBalance.defense.playerShotCooldownTicks;
  bow.durability = Math.max(0, bow.durability - Math.max(1, definition.wearPerHit));
  if (bow.durability === 0) state.equippedToolId = null;
  return { ok: true, message: bow.durability === 0 ? 'Arrow fired · Bow broke' : 'Arrow fired' };
}

/** A deliberate resource/building lock takes precedence over automatic hostile aim. */
export function autoTargetLightningAim(state: GameState, fallback: { x: number; y: number }, pitchDegrees = 0,
  preferred?: { kind: string; id: string } | null): { direction: { x: number; y: number }; pitchDegrees: number } {
  const range = state.gameBalance.lightning.rangePx;
  const node = preferred?.kind === 'resource' ? state.resourceNodes.find(n => n.id === preferred.id && n.hp > 0) : null;
  const building = preferred && ['building', 'facility', 'garden', 'woodlot', 'structure'].includes(preferred.kind)
    ? state.buildings.find(b => b.id === preferred.id && structureMaxHp(b, state.gameBalance) !== null) : null;
  const point = node ?? (building ? buildingCenterPx(building) : null);
  if (point) {
    const x = point.x - state.player.x, y = point.y - state.player.y;
    const distance = Math.hypot(x, y);
    if (distance > 0 && distance <= range) return { direction: { x: x / distance, y: y / distance }, pitchDegrees: 0 };
  }
  const enemy: { kind: 'raider' | 'creature'; id: string } | null = preferred?.kind === 'raider' || preferred?.kind === 'creature'
    ? { kind: preferred.kind, id: preferred.id } : null;
  return autoTargetArrowAim(state, fallback, pitchDegrees, enemy, range, selectedMagic(state) === 'fireball' ? 'fireball' : 'lightning');
}

/** Base spell damage plus Magic and a usable staff, scaled for the target. */
export function lightningDamage(state: GameState, target: StrikeTarget): number {
  const spell = state.gameBalance.lightning;
  const base = spell.damageByTarget[target];
  return multipliedDamage(base > 0 ? base + magicDamageBonus(state) + magicStaffPowerBonus(state) : 0,
    spell.damageMultiplierBpsByTarget[target]);
}

export function fireLightningBolt(state: GameState, aim: { x: number; y: number }, pitchDegrees = 0): { ok: boolean; message: string } {
  if (!isMagicUnlocked(state, 'lightning')) return { ok: false, message: 'Learn Bolt by talking to Lyra' };
  if (state.pendingRespawn) return { ok: false, message: 'Cannot cast while defeated' };
  if (state.tick < state.actionCooldownUntilTick) return { ok: false, message: 'Not ready yet' };
  const spell = state.gameBalance.lightning;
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
  });
  state.player.mana -= spell.manaCost;
  state.actionCooldownUntilTick = state.tick + spell.cooldownTicks;
  return { ok: true, message: 'Bolt fired' };
}

/** Admin → Global Values → Spells → Fireball, or the shipped numbers on a document that predates them. */
function fireballBalance(state: GameState): GameState['gameBalance']['spells']['fireball'] {
  return state.gameBalance.spells?.fireball ?? createDefaultSpellBalance().fireball;
}

/** Fireball snapshots its damage before spending the player's entire mana pool. */
export function fireFireball(state: GameState, aim: { x: number; y: number }, pitchDegrees = 0): { ok: boolean; message: string } {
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
    distance: 0, range: fireball.rangePx, damage: Math.max(1, Math.floor(state.player.mana * fireball.damagePerManaBps / 10_000)) });
  state.player.mana = 0;
  state.actionCooldownUntilTick = state.tick + fireball.cooldownTicks;
  return { ok: true, message: 'Fireball fired' };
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
    const after = magicProjectile ? Math.min(arrow.range, before + (arrow.kind === 'fireball' ? fireballBalance(state) : state.gameBalance.lightning).speedPxPerSecond / 60) : before + TILE_SIZE * 18 / 60;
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
    for (const npc of livingNpcsInArea(state)) {
      if (!npcIsHostile(state, npc.id)) continue;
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
        const radius = TILE_SIZE * 0.3;
        if (Math.abs(side) > radius) continue;
        const reach = Math.sqrt(radius * radius - side * side);
        const entry = Math.max(before, along - reach);
        if (along + reach < before || entry > after || entry < 0) continue;
        const height = heightAt(arrow, entry);
        if (height < 0.15 || height > 1.6) continue;
        if (!hit || entry < hit.distance) hit = { kind, id: entity.id, distance: entry };
      }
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
      const npc = livingNpcsInArea(state).find(npc => npc.id === hit!.id)!;
      const damage = magicProjectile ? spellDamage('creature') : multipliedDamage(arrow.damage, state.gameBalance.tools.bow.damageMultiplierBpsByTarget.creature);
      const result = damageNpc(state, npc.id, damage, arrow.kind ?? 'arrow');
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
        provokeCreature(state, creature);
        // Elemental temples: Lightning stuns the Stone Warden's Pebble-mites.
        if (arrow.kind === 'lightning') stunTempleAdd(state, creature);
        if (creature.hp === 0) awardCreatureDefeat(state, creature);
      }
      finishCompanionAttack(state, assist, entity.hp === 0);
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
