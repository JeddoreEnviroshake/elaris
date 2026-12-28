import { magicShieldActive } from './magicStatus';
import { silverfallGroundBlocked, silverfallTerrainAt } from '../content/silverfall';
import { wildernessGroundBlocked } from '../content/wildernessLandforms';
import { isWildernessArea } from '../content/worldGeography';
import { terrainAtWithBuildings, terrainCapabilities } from './landscape';
import { leveledCreatureDefinition } from '../config/balance';
import { isOpeningTuftle } from '../content/onboarding';
import { TILE_SIZE, WORLD_PX } from '../config/platform';
import { isWithinTownSafeZoneWorldPosition } from '../content/townDefences';
import type { CreatureDefinition } from '../content/creatures';
import { coordinateHash } from './biomes';
import { defensePower } from './characterProgression';
import { PROVOKED_CHASE_TICKS, blockingBoundary, playerIsHuntable } from './raids';
import { beginRaiderWindup, cancelRaiderWindup, openRaiderAfterMiss, playerOnStrikeMark, raiderOpen, raiderWindingUp } from './enemyWindup';
import { solidBoundaryBetween } from './buildingCollision';
import { beginPlayerDefeat, type PlayerDefeatResult } from './survivalCycle';
import type { GameState, WildCreatureState } from './state';
import { isHeldInPlace } from './tameChance';
import { isSpellStunned, spellMoveStep, spellWeakenedDamage } from './spellStatus';
import { BOSS_CROSS_HALF_WIDTH_PX, BOSS_CROSS_REACH_PX, BOSS_FROST_INNER_PX, BOSS_FROST_OUTER_PX, BOSS_SLAM_RADIUS_PX, dungeonBossFor, dungeonForInstance, dungeonPathClear, inDungeonBossArena, type DungeonBoss } from '../content/dungeons';

/**
 * Wild creatures as real-time inhabitants of the overworld.
 *
 * They used to be scenery that opened a battle screen when touched, which meant
 * the world had exactly one kind of live threat in it — raiders — and only for
 * the one minute per cycle a raid was running. A creature now wanders its patch,
 * notices, chases, flees, and hits on its own cadence, so the decision to start
 * a fight is made by walking up to something rather than by opening a menu.
 *
 * Wandering is what sells the rest of it. A creature that stood on its spawn
 * pixel until provoked read as a prop no matter how good its combat was, and
 * the ambling pace versus the chase pace is how a player reads "it has noticed
 * me" before any health bar appears.
 *
 * The rules follow `advanceRoamers`, deliberately: it already solved aggro,
 * leashing, and walking home in whole pixels, and two hostiles that behave by
 * different rules would read as a bug. What differs is that a creature's
 * behavior comes from its `temperament`, so most of the roster ignores a player
 * who leaves it alone.
 *
 * Determinism rules this module obeys:
 *   - Positions and ticks are whole numbers; canonicalizeGameState rejects
 *     anything else, and a creature's position is part of the hash.
 *   - No RNG. Every decision is a comparison against state, or a pure hash of
 *     the world seed and the tick, so a replayed save makes identical choices
 *     without consuming the shared stream every other system replays against.
 *   - Creatures never touch buildings. They will not step through a wall, and
 *     they will not attack one either — a base is threatened by raids, and
 *     wildlife chipping at it too would turn every trip into a repair bill.
 */

/** How long provocation remains active; refreshed while the player is within escape distance. */
export const CREATURE_AGGRO_MEMORY_TICKS = 600;

/** How long a skittish creature runs after being provoked. */
export const CREATURE_FLEE_TICKS = 300;

/** Ticks between regeneration points once a creature is idle back at home. */
export const CREATURE_REGEN_INTERVAL_TICKS = 30;

/**
 * How long one wander decision holds before the creature picks another. Long
 * enough that a creature commits to a direction — a shorter segment reads as
 * twitching in place rather than as an animal crossing its patch.
 */
export const CREATURE_WANDER_SEGMENT_TICKS = 120;

/** Close enough to home to count as arrived, so nothing jitters on the spot. */
const HOME_TOLERANCE_PX = TILE_SIZE;

/**
 * Eight compass offsets in tenths of a unit, so a wander step is whole-integer
 * arithmetic. Deliberately not `Math.cos`/`Math.sin`: transcendentals are
 * implementation-defined at the last bit, and a creature position feeds the
 * canonical state hash that two clients have to agree on.
 */
const WANDER_DIRECTIONS: readonly (readonly [number, number])[] = [
  [10, 0], [7, 7], [0, 10], [-7, 7], [-10, 0], [-7, -7], [0, -10], [7, -7],
];

export interface CreatureAdvanceResult {
  changed: boolean;
  defeat?: PlayerDefeatResult;
}

/**
 * Turn a creature hostile. Exported because being struck is the main way a
 * placid species ever becomes dangerous, and the strike path lives elsewhere.
 * A skittish creature runs instead of retaliating — it is still marked hostile
 * so that cornering it produces a fight rather than a free kill.
 */
export function provokeCreature(state: GameState, creature: WildCreatureState): void {
  const definition = leveledCreatureDefinition(state, creature);
  creature.aggroUntilTick = state.tick + CREATURE_AGGRO_MEMORY_TICKS;
  if (definition.temperament === 'skittish') creature.fleeUntilTick = state.tick + CREATURE_FLEE_TICKS;
  else creature.provokedUntilTick = state.tick + PROVOKED_CHASE_TICKS;
}

/**
 * One fixed step of wild-creature behavior for the current area.
 *
 * Runs on every tick rather than only during a danger phase: wildlife is not a
 * raid, and a world whose creatures freeze for most of the cycle would feel
 * like a stage set.
 */
export function advanceWildCreatures(state: GameState): CreatureAdvanceResult {
  if (state.pendingRespawn) return { changed: false };
  let changed = false;

  // A creature that would be hunting is held off while the player stands in the
  // town safe zone, matching the rule roamers already follow. Town is where the
  // player banks, sells, and reads quests; it cannot also be a place to be bitten.
  const huntable = playerIsHuntable(state)
    && !isWithinTownSafeZoneWorldPosition(state.player.x, state.player.y);

  // Copied so a defeat stops the loop immediately rather than carrying on
  // through stale decisions made against a dead player.
  for (const creature of [...state.wildCreatures]) {
    if (isOpeningTuftle(state, creature.id)) continue;
    const boss = dungeonBossFor(state.currentArea.key, creature.id);
    if (boss && creature.hp > 0) {
      const step = advanceDungeonBoss(state, creature, boss);
      changed ||= step.changed;
      if (step.defeat) return step;
      continue;
    }
    // Staggered or eating: it neither moves nor bites. That stillness is what
    // the tame bonus for both is paying for.
    // Either one, or a stun, also breaks a wind-up: the hit never lands.
    if (isHeldInPlace(state, creature) || isSpellStunned(state, 'creature', creature.id)) {
      if (cancelRaiderWindup(creature)) changed = true;
      continue;
    }
    const definition = leveledCreatureDefinition(state, creature);
    const step = advanceCreature(state, creature, definition, huntable);
    if (step.changed) changed = true;
    if (step.defeat) return { changed: true, defeat: step.defeat };
  }
  return { changed };
}

function advanceDungeonBoss(state: GameState, creature: WildCreatureState, boss: DungeonBoss): CreatureAdvanceResult {
  const player = state.player;
  if (!inDungeonBossArena(boss, player.y) || !playerIsHuntable(state)) {
    const hadAttack = creature.bossSlam !== undefined || creature.aggroUntilTick !== 0;
    delete creature.bossSlam;
    creature.aggroUntilTick = 0;
    const moved = stepCreature(state, creature, 1, { x: creature.homeX, y: creature.homeY });
    return { changed: moved || hadAttack };
  }

  creature.aggroUntilTick = state.tick + CREATURE_AGGRO_MEMORY_TICKS;
  const cross = boss.attack === 'cross';
  const frost = boss.attack === 'frost';
  const wounded = creature.hp * 2 <= creature.maxHp;
  const slam = creature.bossSlam;
  if (slam) {
    if (state.tick < slam.impactTick) return { changed: true };
    if (frost && wounded && !slam.core) {
      creature.bossSlam = { ...slam, core: true, impactTick: state.tick + 51 };
    } else {
      delete creature.bossSlam;
      creature.nextAttackTick = state.tick + (frost ? 66 : cross ? 72 : 80);
    }
    const dx = Math.abs(player.x - slam.x);
    const dy = Math.abs(player.y - slam.y);
    const distance = Math.hypot(dx, dy);
    let hit: boolean;
    if (frost) hit = (slam.core ? distance < BOSS_FROST_INNER_PX : distance >= BOSS_FROST_INNER_PX && distance <= BOSS_FROST_OUTER_PX)
      && dungeonPathClear(state.currentArea.key, slam.x, slam.y, player.x, player.y);
    else if (cross) hit = Math.min(dx, dy) <= BOSS_CROSS_HALF_WIDTH_PX && Math.max(dx, dy) <= BOSS_CROSS_REACH_PX
      && dungeonPathClear(state.currentArea.key, slam.x, slam.y, player.x, player.y);
    else hit = distance <= BOSS_SLAM_RADIUS_PX;
    if (!hit || magicShieldActive(state)) return { changed: true };
    const attack = leveledCreatureDefinition(state, creature).encounter.attackPower + (frost ? 16 : cross ? 6 : 0);
    player.hp = Math.max(0, player.hp - Math.max(1, attack - defensePower(state)));
    if (player.hp > 0) return { changed: true };
    state.dangerExposureStartedAtTick = null;
    return { changed: true, defeat: beginPlayerDefeat(state, 'creature') };
  }

  const distance = Math.hypot(player.x - creature.x, player.y - creature.y);
  if (distance > (frost ? 6 : cross ? 5 : 3) * TILE_SIZE || (frost && distance >= BOSS_FROST_INNER_PX && state.tick < creature.nextAttackTick)) {
    stepCreature(state, creature, cross || frost ? 2 : 1, { x: Math.round(player.x), y: Math.round(player.y) });
  } else if (state.tick >= creature.nextAttackTick) {
    const warningTicks = frost ? (wounded ? 50 : 61) : cross ? (wounded ? 44 : 56) : (wounded ? 39 : 53);
    const target = frost ? creature : player;
    creature.bossSlam = { x: Math.round(target.x), y: Math.round(target.y), impactTick: state.tick + warningTicks };
  }
  return { changed: true };
}

function advanceCreature(
  state: GameState,
  creature: WildCreatureState,
  definition: CreatureDefinition,
  huntable: boolean,
): CreatureAdvanceResult {
  const profile = definition.encounter;
  const player = state.player;
  const playerDistanceSq = squaredDistance(creature.x, creature.y, player.x, player.y);
  const homeDistanceSq = squaredDistance(creature.x, creature.y, creature.homeX, creature.homeY);
  // A creature the player just hit chases them however far away they stood.
  const provoked = (creature.provokedUntilTick ?? 0) > state.tick;
  // Committed to an attack: it neither steps nor runs until impact, which is
  // what lets stepping off the mark work. A missed one leaves it standing open.
  if (raiderWindingUp(creature)) {
    if (huntable) return resolveWindup(state, creature, definition);
    cancelRaiderWindup(creature);
  }
  if (huntable && raiderOpen(state, creature)) return { changed: false };
  const leashed = !provoked && playerDistanceSq > profile.leashPx * profile.leashPx;

  if (huntable && creature.fleeUntilTick > state.tick) {
    return flee(state, creature, definition);
  }

  // Unprovoked aggression is opt-in per species: `aggroRangePx` is 0 for
  // everything but the aggressive roster, so a Tuftle is only ever dangerous to
  // a player who swung first.
  const noticesPlayer = profile.aggroRangePx > 0
    && playerDistanceSq <= profile.aggroRangePx * profile.aggroRangePx
    && dungeonPathClear(state.currentArea.key, creature.x, creature.y, player.x, player.y);
  if (huntable && !leashed && (noticesPlayer || creature.aggroUntilTick > state.tick)) {
    creature.aggroUntilTick = state.tick + CREATURE_AGGRO_MEMORY_TICKS;
  }

  if (huntable && !leashed && creature.aggroUntilTick > state.tick) {
    return hunt(state, creature, definition, playerDistanceSq);
  }

  // Out of leash, out of memory, or out of danger: drop hostility, then go back
  // to living in the world. Standing still wherever the chase ended would leave
  // the map ringed with stuck creatures far from where it generated them.
  if (creature.aggroUntilTick !== 0) {
    creature.aggroUntilTick = 0;
    creature.fleeUntilTick = 0;
    delete creature.provokedUntilTick;
    return { changed: true };
  }

  // Walk all the way to the wander point, not merely near it: cardinal steps
  // clamp to the remaining delta, so this lands exactly on the target instead
  // of parking a pixel short of it and re-deciding forever.
  const target = wanderTarget(state, creature, definition);
  const moved = stepCreature(state, creature, wanderSpeed(profile.speedPxPerTick), target);
  // Healing covers the whole patch a creature roams rather than the spawn pixel
  // alone, and keeps the looser tolerance on top so one wedged against a wall on
  // the way back still recovers rather than staying wounded indefinitely.
  const healRadius = profile.wanderRadiusPx + HOME_TOLERANCE_PX;
  const healed = homeDistanceSq <= healRadius * healRadius && regenerate(state, creature);
  return { changed: moved || healed };
}

/**
 * Where an unbothered creature is currently headed.
 *
 * Derived, not stored: the target is a pure function of the creature's spawn
 * point and the current wander segment, so it survives a save round-trip
 * without a new state field and without consuming the shared RNG stream that
 * every other system replays against. Two clients on the same tick compute the
 * same point.
 */
function wanderTarget(
  state: GameState,
  creature: WildCreatureState,
  definition: CreatureDefinition,
): { x: number; y: number } {
  const { wanderRadiusPx, wanderRestBps } = definition.encounter;
  const home = { x: creature.homeX, y: creature.homeY };
  if (wanderRadiusPx <= 0) return home;

  const segment = Math.floor(state.tick / CREATURE_WANDER_SEGMENT_TICKS);
  // A creature that has drifted outside its patch — a chase that ended far from
  // home — always walks back. Resting is only ever a choice made at home, or a
  // leashed creature could roll "stand still" and strand itself out there.
  const outsidePatch = squaredDistance(creature.x, creature.y, home.x, home.y)
    > wanderRadiusPx * wanderRadiusPx;
  if (!outsidePatch && wanderRoll(state, creature, segment, 0x52_4553) * 10_000 < wanderRestBps) {
    return { x: creature.x, y: creature.y };
  }

  const direction = WANDER_DIRECTIONS[
    Math.floor(wanderRoll(state, creature, segment, 0x44_4952) * WANDER_DIRECTIONS.length)
    % WANDER_DIRECTIONS.length
  ]!;
  // At least one tile out, so a segment never resolves to a point the creature
  // is already standing on and wastes itself.
  const reach = TILE_SIZE + Math.floor(
    wanderRoll(state, creature, segment, 0x52_4348) * Math.max(1, wanderRadiusPx - TILE_SIZE),
  );
  return {
    x: clampToWorld(home.x + Math.trunc(direction[0] * reach / 10)),
    y: clampToWorld(home.y + Math.trunc(direction[1] * reach / 10)),
  };
}

/**
 * Seed-stable roll in [0, 1) for one creature's wander segment. `coordinateHash`
 * ends on a signed XOR and can come back negative, so the value is folded before
 * it is used as a probability or an index.
 */
function wanderRoll(
  state: GameState,
  creature: WildCreatureState,
  segment: number,
  salt: number,
): number {
  const raw = coordinateHash(
    (state.seed ^ salt) >>> 0,
    creature.homeX * 31 + segment,
    creature.homeY * 17 + segment,
  );
  return raw - Math.floor(raw);
}

/**
 * Ambling pace: half the hunting speed, never below a pixel a tick. A creature
 * that wandered at chase speed would look like it was permanently fleeing
 * something, and the difference in gait is how the player reads "it has noticed
 * me" without a single UI element.
 */
function wanderSpeed(speedPxPerTick: number): number {
  return Math.max(1, Math.floor(speedPxPerTick / 2));
}

/** Chase and hit, or hold at range and hit, depending on the species behavior. */
function hunt(
  state: GameState,
  creature: WildCreatureState,
  definition: CreatureDefinition,
  playerDistanceSq: number,
): CreatureAdvanceResult {
  const profile = definition.encounter;
  const player = state.player;
  const inReach = playerDistanceSq <= profile.attackRangePx * profile.attackRangePx
    && dungeonPathClear(state.currentArea.key, creature.x, creature.y, player.x, player.y);

  if (!inReach) {
    // Rounded because the player walks on interpolated, fractional pixels while
    // creature positions must stay whole — an unrounded target would hand
    // stepCreature a fractional step and break the canonical state hash.
    stepCreature(state, creature, profile.speedPxPerTick, {
      x: Math.round(player.x),
      y: Math.round(player.y),
    });
    return { changed: true };
  }

  // The attack comes before the step back: Admin can set a reach shorter than
  // the preferred distance, and a kiter that backed out of its own reach and
  // then wound up could never land a hit.
  const attack = contactAttack(state, creature, definition, false);
  if (attack.defeat || raiderWindingUp(creature)) return attack;

  // Between attacks, a kiter that has been closed on backs off toward its
  // preferred distance, which is what makes a Snarlfox a ranged problem rather
  // than a melee one that happens to have a long reach.
  let moved = false;
  if (profile.behavior === 'kite'
    && playerDistanceSq < profile.preferredRangePx * profile.preferredRangePx) {
    moved = stepCreature(state, creature, profile.speedPxPerTick, {
      x: creature.x * 2 - Math.round(player.x),
      y: creature.y * 2 - Math.round(player.y),
    });
  }
  return { changed: attack.changed || moved };
}

/**
 * Skittish flight. The creature runs from the player, but a player who stays on
 * top of it still gets bitten — cornering something frightened is the one way a
 * Glade Stag fights, and without it fleeing would make the species free loot.
 */
function flee(
  state: GameState,
  creature: WildCreatureState,
  definition: CreatureDefinition,
): CreatureAdvanceResult {
  const profile = definition.encounter;
  const player = state.player;
  // Flight ends once the creature has put enough distance between itself
  // and the player, wherever the chase has taken them.
  const atLeash = squaredDistance(creature.x, creature.y, player.x, player.y)
    > profile.leashPx * profile.leashPx;
  if (atLeash) {
    creature.fleeUntilTick = 0;
    return { changed: true };
  }
  const moved = stepCreature(state, creature, profile.speedPxPerTick, {
    x: creature.x * 2 - Math.round(player.x),
    y: creature.y * 2 - Math.round(player.y),
  });

  const cornered = squaredDistance(creature.x, creature.y, player.x, player.y)
    <= profile.attackRangePx * profile.attackRangePx;
  if (!cornered) return { changed: moved };
  return contactAttack(state, creature, definition, moved);
}

/**
 * One attack on the player, if the cadence allows it: a wind-up aimed at where
 * they stand, or a hit at once for a species whose wind-up Admin set to 0.
 * Shared by hunting and being cornered so the two cannot drift apart.
 *
 * A wall between the two refuses the hit outright. Unlike a raider, a creature
 * has no answer to it — it will not attack what the player built — so a fence
 * is genuinely the end of the chase, and shooting back over it is the player's
 * privilege alone.
 */
function contactAttack(
  state: GameState,
  creature: WildCreatureState,
  definition: CreatureDefinition,
  movedThisTick: boolean,
): CreatureAdvanceResult {
  if (state.tick < creature.nextAttackTick) return { changed: movedThisTick };
  if (solidBoundaryBetween(state.buildings, creature.x, creature.y, state.player.x, state.player.y)) {
    return { changed: movedThisTick };
  }
  if (definition.encounter.windupTicks > 0) {
    beginRaiderWindup(state, creature, definition.encounter.windupTicks);
    return { changed: true };
  }
  creature.nextAttackTick = state.tick + definition.encounter.attackIntervalTicks;
  return hitPlayer(state, creature, definition);
}

/**
 * The impact of a wind-up. Reach, walls and shelter are checked here, against
 * where the player is now: off the mark is a miss, and a miss leaves the
 * creature open to a counter.
 */
function resolveWindup(
  state: GameState,
  creature: WildCreatureState,
  definition: CreatureDefinition,
): CreatureAdvanceResult {
  if (state.tick < creature.impactTick!) return { changed: false };
  const profile = definition.encounter;
  const player = state.player;
  const lands = playerOnStrikeMark(state, creature)
    && squaredDistance(creature.x, creature.y, player.x, player.y) <= profile.attackRangePx * profile.attackRangePx
    && dungeonPathClear(state.currentArea.key, creature.x, creature.y, player.x, player.y)
    && !solidBoundaryBetween(state.buildings, creature.x, creature.y, player.x, player.y);
  if (!lands) {
    openRaiderAfterMiss(state, creature, profile.openTicks);
    // The opening, then half an interval more, so a counter is never traded
    // straight back. The same recovery a raider has.
    creature.nextAttackTick = state.tick + profile.openTicks + Math.floor(profile.attackIntervalTicks / 2);
    return { changed: true };
  }
  // Counted from the start of the wind-up, so the warning costs no cadence.
  creature.nextAttackTick = Math.max(state.tick + 1, creature.windupStartTick! + profile.attackIntervalTicks);
  cancelRaiderWindup(creature);
  return hitPlayer(state, creature, definition);
}

/** The single place a wild creature deals damage: armour, shield, and defeat. */
function hitPlayer(state: GameState, creature: WildCreatureState, definition: CreatureDefinition): CreatureAdvanceResult {
  // The encounter's contact formula, moved intact: armour shaves the hit, but a
  // connected hit always costs at least a point.
  // A blinded creature (Steam) swings at nothing.
  const dealt = spellWeakenedDamage(state, 'creature', creature.id, definition.encounter.attackPower);
  const damage = dealt > 0 ? Math.max(1, dealt - defensePower(state)) : 0;
  if (!magicShieldActive(state)) state.player.hp = Math.max(0, state.player.hp - damage);
  if (state.player.hp > 0) return { changed: true };
  // Cleared so a stale start tick cannot bill the defeated player for exposure
  // seconds spent on the respawn screen.
  state.dangerExposureStartedAtTick = null;
  return { changed: true, defeat: beginPlayerDefeat(state, 'creature') };
}

/** Heal one point on a fixed cadence, only while idle at home. */
function regenerate(state: GameState, creature: WildCreatureState): boolean {
  if (creature.hp >= creature.maxHp) return false;
  if (state.tick % CREATURE_REGEN_INTERVAL_TICKS !== 0) return false;
  creature.hp = Math.min(creature.maxHp, creature.hp + 1);
  return true;
}

/**
 * One cardinal step toward a target, in whole pixels. Returns whether the
 * creature actually moved. A wall stops it dead rather than being attacked
 * through: creatures have no quarrel with anything the player built.
 */
function stepCreature(
  state: GameState,
  creature: WildCreatureState,
  speedPxPerTick: number,
  target: { x: number; y: number },
): boolean {
  // Root, chill or a shove in progress (spellStatus.ts).
  speedPxPerTick = spellMoveStep(state, 'creature', creature.id, speedPxPerTick);
  if (speedPxPerTick <= 0) return false;
  const dx = target.x - creature.x;
  const dy = target.y - creature.y;
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  const directionX = horizontal ? Math.sign(dx) as -1 | 0 | 1 : 0;
  const directionY = horizontal ? 0 : Math.sign(dy) as -1 | 0 | 1;
  if (directionX === 0 && directionY === 0) return false;
  if (blockingBoundary(state.buildings, creature.x, creature.y, directionX, directionY)) return false;

  const step = Math.min(speedPxPerTick, Math.abs(horizontal ? dx : dy));
  const nextX = clampToWorld(creature.x + directionX * step);
  const nextY = clampToWorld(creature.y + directionY * step);
  if (dungeonForInstance(state.currentArea.key)
    && !dungeonPathClear(state.currentArea.key, creature.x, creature.y, nextX, nextY)) return false;
  if (isWildernessArea(state.currentArea)) {
    const blocked = (x: number, y: number) => wildernessGroundBlocked(state.seed, state.currentArea, x / TILE_SIZE, y / TILE_SIZE)
      || !terrainCapabilities(terrainAtWithBuildings(state.seed, state.currentArea, state.buildings, Math.floor(x / TILE_SIZE), Math.floor(y / TILE_SIZE))).walkable;
    if (blocked(nextX, nextY) && !blocked(creature.x, creature.y)) return false;
  }
  const silverfallBlocked = (x: number, y: number) => silverfallGroundBlocked(state.currentArea.key, state.currentArea.landClearingTiles, x / TILE_SIZE, y / TILE_SIZE)
    || (state.currentArea.key === '0,-1' && !state.currentArea.landClearingTiles?.includes(`${Math.floor(x / TILE_SIZE)},${Math.floor(y / TILE_SIZE)}`)
      && !!silverfallTerrainAt(state.currentArea.key, x / TILE_SIZE, y / TILE_SIZE)?.endsWith('water'));
  if (silverfallBlocked(nextX, nextY) && !silverfallBlocked(creature.x, creature.y)) return false;
  if (nextX === creature.x && nextY === creature.y) return false;
  creature.x = nextX;
  creature.y = nextY;
  return true;
}

function clampToWorld(value: number): number {
  return Math.max(0, Math.min(WORLD_PX, Math.round(value)));
}

function squaredDistance(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}
