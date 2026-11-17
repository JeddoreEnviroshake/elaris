import { TILE_SIZE } from '../config/platform';
import { gameToolDefinition, PLAYER_ARROW_DROP_AT_RANGE_TILES } from '../config/balance';
import { isOpeningTuftle } from '../content/onboarding';
import { equippedBow } from './gameplayCommands';
import { payUseCost, useCostShortfall } from './strike';
import { damageRaider, nearestRaiderInRange, playerShotDamage, playerShotRangePx } from './raids';
import { nearestHuntableCreature } from './creatureStrike';
import { damageWildCreature } from './tameChance';
import { provokeCreature } from './creatureCombat';
import { awardCreatureDefeat } from './creatureDefeat';
import type { GameState } from './state';

export interface PlayerArrow {
  id: number;
  originX: number;
  originY: number;
  x: number;
  y: number;
  /** Height in tiles in the renderer view; thousandths in saved flight state. */
  height: number;
  dx: number;
  dy: number;
  slope: number;
  distance: number;
  range: number;
  damage: number;
}

export interface PlayerArrowHit {
  kind: 'raider' | 'creature';
  id: string;
  x: number;
  y: number;
  damage: number;
  killed: boolean;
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
): { direction: { x: number; y: number }; pitchDegrees: number } {
  const range = playerShotRangePx(state);
  const selected = preferred?.kind === 'raider'
    ? state.raiders.find((enemy) => enemy.id === preferred.id)
    : preferred?.kind === 'creature'
      ? state.wildCreatures.find((enemy) => enemy.id === preferred.id && !isOpeningTuftle(state, enemy.id))
      : null;
  const inRange = selected && selected.hp > 0
    && Math.hypot(selected.x - state.player.x, selected.y - state.player.y) <= range;
  const target = (inRange ? selected : null)
    ?? nearestRaiderInRange(state, range)
    ?? nearestHuntableCreature(state, range);
  if (!target) return { direction: fallback, pitchDegrees };
  const x = target.x - state.player.x; const y = target.y - state.player.y;
  const length = Math.hypot(x, y);
  return { direction: length > 0 ? { x: x / length, y: y / length } : fallback, pitchDegrees: 0 };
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
    x: state.player.x * 1000, y: state.player.y * 1000, height: 1050,
    dx: Math.round(aim.x / length * 1000), dy: Math.round(aim.y / length * 1000),
    slope: Math.round(Math.tan(Math.max(-60, Math.min(60, pitchDegrees)) * Math.PI / 180) * 1000),
    distance: 0, range: playerShotRangePx(state), damage: playerShotDamage(state),
  });
  payUseCost(state, definition.useCost);
  state.actionCooldownUntilTick = state.tick + state.gameBalance.defense.playerShotCooldownTicks;
  bow.durability = Math.max(0, bow.durability - Math.max(1, definition.wearPerHit));
  if (bow.durability === 0) state.equippedToolId = null;
  return { ok: true, message: bow.durability === 0 ? 'Arrow fired · Bow broke' : 'Arrow fired' };
}

function heightAt(arrow: PlayerArrow, distance: number): number {
  // Gravity acts throughout flight. Longer-range bows have a flatter curve,
  // while a level shot remains within the body hitbox at its effective range.
  const progress = distance / Math.max(1, arrow.range);
  return 1.05 + arrow.slope / 1000 * distance / TILE_SIZE - PLAYER_ARROW_DROP_AT_RANGE_TILES * progress * progress;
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
    const after = before + TILE_SIZE * 18 / 60;
    let hit: { kind: 'raider' | 'creature'; id: string; distance: number } | null = null;
    for (const kind of ['raider', 'creature'] as const) {
      const entities = kind === 'raider' ? state.raiders : state.wildCreatures;
      for (const entity of entities) {
        if (entity.hp <= 0) continue;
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
    if (hit) {
      const entity = hit.kind === 'raider'
        ? state.raiders.find((raider) => raider.id === hit.id)!
        : state.wildCreatures.find((creature) => creature.id === hit.id)!;
      if (hit.kind === 'creature' && isOpeningTuftle(state, hit.id)) return false;
      const hp = entity.hp;
      if (hit.kind === 'raider') damageRaider(state, state.raiders.find((raider) => raider.id === hit.id)!, arrow.damage);
      else {
        const creature = state.wildCreatures.find((wild) => wild.id === hit.id)!;
        damageWildCreature(state, creature, arrow.damage);
        provokeCreature(state, creature);
        if (creature.hp === 0) awardCreatureDefeat(state, creature);
      }
      const hits = hitEvents.get(state) ?? [];
      hitEvents.set(state, hits);
      hits.push({ kind: hit.kind, id: hit.id, x: entity.x, y: entity.y, damage: hp - entity.hp, killed: entity.hp === 0 });
      changed = true;
      return false;
    }
    arrow.distance = Math.round(after * 1000);
    arrow.x = Math.round(arrow.originX * 1000 + arrow.dx * after);
    arrow.y = Math.round(arrow.originY * 1000 + arrow.dy * after);
    arrow.height = Math.round(heightAt(arrow, after) * 1000);
    return arrow.height > 0 && after <= arrow.range + TILE_SIZE * 5;
  });
  return changed;
}
