import { advanceQuestChallenge, failQuestChallenge } from './questChallenges';
import { advanceMagic, galeDashing, inCombat, isLevitating, spellBalance } from './magicStatus';
import { GALE } from '../content/spells';
import { advanceNpcCombat } from './npcCombat';
import { reconcileCodexDiscoveries } from './codex';
import { SLOW_WALK_FACTOR, TILE_SIZE, WORLD_PX } from '../config/platform';
import type { Facing, GameState } from './state';
import { advanceGroundDropExpiry, advanceResourceRenewal, advanceTuftleWork, expireToolDrops } from './gameplayCommands';
import { expireBlueprintDrops } from './carriedBlueprints';
import { advanceDeathCacheExpiry } from './deathCache';
import { advanceGardenBeds } from './gardenBeds';
import { advanceWoodlotPlanters } from './woodlotPlanters';
import { canSprint, HEALTH_TRICKLE_DELAY_TICKS, movementSpeed, recoverPlayer, sprintResumeStamina, sprintStaminaPerSecond, STAMINA_RECOVERY_DELAY_TICKS } from './characterProgression';
import { describeArea, enterAdjacentArea } from './areas';
import { resolveTownMovement } from './town';
import { advanceFurnaces } from './processing';
import {
  authoredPlatformsAt, boundaryStepBlockedAt, buildVerticalIndex, floorAt, stairStepBlockedAt, surfacesAt,
  BODY_HEIGHT, COYOTE_TICKS, GRAVITY, JUMP_BUFFER_TICKS, JUMP_VELOCITY, MAX_FALL_SPEED, STEP_UP,
  type VerticalIndex,
} from './verticalMovement';
import { buildOccupancy, type Occupancy } from './environmentProgress';
import { advanceSurvivalCycle, type PlayerDefeatResult } from './survivalCycle';
import { advanceArcaneStorm } from './arcaneStorm';
import { advanceRaid, advanceRoamers, type AbsentBaseRaidReport } from './raids';
import { advanceWildCreatures } from './creatureCombat';
import { advancePlayerArrows } from './playerArrows';
import { advanceSpellField } from './spellAreas';
import { advanceSpellTriggers } from './spellTriggers';
import { terrainAllows, terrainAtWithBuildings } from './landscape';
import { canTravelToWorldArea } from '../content/world';
import { discoverNearbyRegionalLandmark } from './regionalProgress';
import { recoverMillBelt } from './windmillRepair';
import { advanceCartDockTransfers } from './cartDocks';
import { advanceLogisticsRouting } from './logistics';
import { advanceExpeditions } from './expeditions';
import { advanceCreatureWorkPassives } from './creatureWorkPassives';
import { advanceOpeningFog } from './openingFog';
import { advanceSiteSearch, discoverNearbySites, siteById, type SiteSearchResult } from './sites';
import { advanceRecall, type RecallAdvance } from './recallFlare';
import { advanceCommissions, recordCommissionSearch } from './commissions';
import { advanceSupplyRun } from './supplyRuns';
import { advanceFlight, advanceFlightStamina, canTakeOff, flightAllowed, flightSpeed, flightStepBlocked, landingHeading, terrainClearance, type FlightState } from './flight';
import { advanceFishing, type FishingEvent } from './fishing';
import {
  advanceTemples, templeFlowPush, templeTileWindWall, templeJumpNeedsRecovery, templeRespawnPoint, templeTileBlocked, templeTileBridged, templeTileDrowns,
  templeTileFlooded, templeTileJumpable, templeTileUnsafeFooting, tryTemplePush,
} from './temples';
import { worldPlatforms, silverfallMissedJump } from './silverfall';
import { SILVERFALL } from '../content/silverfall';
import { bridgeStart, FROSTMERE, isBasin } from '../content/frostmere';
import { platformContains, platformTopAt } from '../content/templeElevation';

/**
 * Transient per-tick movement intention derived from input. Not part of saved
 * GameState — input is re-derived each frame. `x`/`y` select a direction in
 * [-1, 1]. Held (continuous) input walks freely at any angle; magnitude is
 * ignored, so a light stick walks as fast as a full one. A tap (not
 * continuous) moves exactly one tile along its dominant axis.
 */
export interface MoveIntent {
  x: number;
  y: number;
  /** Explicit slow-walk request, independent of magnitude. No key binds it now that Shift toggles sprint. */
  slow: boolean;
  /**
   * A sprint request: the stick pushed past its sprint threshold, or the
   * keyboard's Shift toggle. Optional so the many call sites that never sprint
   * — interiors, tests, scripted movement — keep reading as plain walking.
   */
  sprint?: boolean;
  /** Held controls walk freely; a non-continuous intent is a one-tile d-pad tap. */
  continuous?: boolean;
  /**
   * Whole degrees clockwise from north (-y) the player is looking. When set,
   * `facing` follows this heading's quadrant instead of the travel direction,
   * so first person can strafe without turning the character.
   */
  heading?: number;
}

export const NO_MOVE: MoveIntent = { x: 0, y: 0, slow: false, sprint: false };

type CardinalComponent = -1 | 0 | 1;

/**
 * Transient movement progress. This is deliberately not saved.
 *
 * Overworld: `moving` means a d-pad tap is in flight (`tapRemaining` pixels
 * left along `directionX`/`directionY`); free walking keeps it false. `subX`
 * and `subY` carry the sub-pixel remainder in fixed-point thousandths of a
 * pixel, so the saved position stays whole pixels and a slow walk still
 * accumulates. Interiors keep the tile-move fields (`targetX`/`targetY`).
 */
export interface GridMovementState {
  moving: boolean;
  targetX: number;
  targetY: number;
  directionX: CardinalComponent;
  directionY: CardinalComponent;
  slow: boolean;
  subX: number;
  subY: number;
  tapRemaining: number;
  /**
   * Ticks sprinted since the last stamina charge. Sprinting bills one whole
   * second at a time, so a tap of the toggle between tiles is never charged a
   * partial point the bar cannot represent.
   */
  sprintTicks: number;
  /**
   * Set when a sprint ran the bar dry. The player walks, sprint request or
   * not, until stamina is back to `sprintResumeStamina`.
   */
  winded: boolean;
  /** Ticks a jump press stays remembered (courtyard-style buffer). */
  jumpBuffer: number;
  /** Ticks after walking off an edge in which a jump still counts. */
  coyote: number;
  /** Standing on the ground or a surface at the end of the last tick. */
  grounded: boolean;
  /** Last spot the player stood on safely; a jump that lands in water returns here. */
  lastSafe: { areaKey: string; x: number; y: number; elevation: number } | null;
  /**
   * Recovery bookkeeping, runtime only: the vitals seen at the last recovery
   * check and the ticks stamina was last spent and health last lost. Any drop
   * counts, whatever caused it, so a new cost or hazard needs no wiring here.
   */
  recovery?: { stamina: number; hp: number; staminaSpentTick: number; hurtTick: number };
  /** Set while the flight test is switched on (flight.ts); absent for everyone else. */
  flight?: FlightState;
}

/** Ask for a jump; it fires on the next tick the player is (or was just) on solid footing. */
export function requestJump(movement: GridMovementState): void {
  movement.jumpBuffer = JUMP_BUFFER_TICKS;
}

export function createGridMovementState(): GridMovementState {
  return {
    moving: false, targetX: 0, targetY: 0, directionX: 0, directionY: 0, slow: false,
    subX: 0, subY: 0, tapRemaining: 0, sprintTicks: 0, winded: false,
    jumpBuffer: 0, coyote: 0, grounded: true, lastSafe: null,
  };
}

export function resetGridMovement(movement: GridMovementState): void {
  movement.moving = false;
  movement.directionX = 0;
  movement.directionY = 0;
  movement.slow = false;
  movement.subX = 0;
  movement.subY = 0;
  movement.tapRemaining = 0;
  // sprintTicks deliberately survives: this runs at the end of every tap, and
  // a sprint that spans taps must keep billing whole seconds across them.
}

export function cardinalDirection(intent: MoveIntent): { x: CardinalComponent; y: CardinalComponent; facing: Facing } | null {
  const absX = Math.abs(intent.x);
  const absY = Math.abs(intent.y);
  if (absX === 0 && absY === 0) return null;
  // A tie is resolved horizontally so two simultaneous keys can never create
  // diagonal travel. Analog input naturally follows its dominant axis.
  if (absX >= absY) {
    const x = Math.sign(intent.x) as CardinalComponent;
    return { x, y: 0, facing: x < 0 ? 'left' : 'right' };
  }
  const y = Math.sign(intent.y) as CardinalComponent;
  return { x: 0, y, facing: y < 0 ? 'up' : 'down' };
}

/** Half the player's footprint, used to keep the sprite inside world bounds. */
const PLAYER_HALF = TILE_SIZE / 2;

/**
 * Half the terrain collision box. The box is 10 px wide, smaller than a tile,
 * so one-tile gaps and doorways stay passable without pixel-perfect alignment.
 */
const PLAYER_BOX_HALF = 5;

/** Fixed-point sub-pixel units per pixel carried between ticks. */
export const SUBPIXELS_PER_PIXEL = 1000;

/** Length of a quantised direction vector; diagonals come out slightly under. */
export const DIRECTION_SCALE = 1024;

/**
 * Reduce an analog direction to an integer vector of length DIRECTION_SCALE.
 * This is the one place floating point touches the direction: everything the
 * simulation does with it afterwards is integer arithmetic, so a recorded
 * intent stream replays identically on any engine. `Math.sqrt` is correctly
 * rounded by the spec, unlike `Math.hypot`.
 */
export function quantizeDirection(x: number, y: number): { x: number; y: number } | null {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const length = Math.sqrt(x * x + y * y);
  if (length === 0) return null;
  const qx = Math.round((x / length) * DIRECTION_SCALE);
  const qy = Math.round((y / length) * DIRECTION_SCALE);
  if (qx === 0 && qy === 0) return null;
  return { x: qx, y: qy };
}

/** The four-way facing for a heading in whole degrees clockwise from north. */
export function facingFromHeading(heading: number): Facing {
  const degrees = ((Math.round(heading) % 360) + 360) % 360;
  if (degrees >= 315 || degrees < 45) return 'up';
  if (degrees < 135) return 'right';
  if (degrees < 225) return 'down';
  return 'left';
}

function facingFromVector(x: number, y: number): Facing {
  // A tie is resolved horizontally, matching cardinalDirection.
  if (Math.abs(x) >= Math.abs(y)) return x < 0 ? 'left' : 'right';
  return y < 0 ? 'up' : 'down';
}

/** Simulation ticks in one second, the unit sprint stamina is billed in. */
const TICKS_PER_SECOND = 60;

/**
 * Advance one fixed simulation step. Held input walks freely at any angle and
 * slides along obstacles; a d-pad tap travels exactly one tile and, once
 * started, finishes even if input is released. Player speed changes travel
 * time, never the distance of a tap. The boolean result signals that durable
 * automation changed.
 */
export function stepMovement(
  state: GameState,
  intent: MoveIntent,
  stepMs: number,
  movement: GridMovementState,
  onPlayerDefeated?: (result: PlayerDefeatResult) => void,
  onAbsentBaseRaids?: (reports: readonly AbsentBaseRaidReport[]) => void,
  onPlayerDamaged?: (damage: number) => void,
  onSiteSearch?: (result: SiteSearchResult) => void,
  onFishing?: (event: FishingEvent) => void,
  onRecall?: (event: RecallAdvance) => void,
): boolean {
  if (state.pendingRespawn) {
    // Being defeated ends a running challenge; it can be retried from its board.
    failQuestChallenge(state, 'defeated');
    state.playerArrowFlight = null;
    resetGridMovement(movement);
    return false;
  }
  state.tick += 1;
  const magicChanged = advanceMagic(state);
  const arrowsChanged = advancePlayerArrows(state);
  const spellsChanged = advanceSpellField(state);
  const triggersChanged = advanceSpellTriggers(state);
  const openingChanged = advanceOpeningFog(state);
  const protectionExpired = state.respawnProtectionUntilTick !== null
    && state.tick >= state.respawnProtectionUntilTick;
  if (protectionExpired) state.respawnProtectionUntilTick = null;
  // The storm resolves before this step's movement is applied, so the player
  // gets every tick of the telegraph to leave, and an impact is judged against
  // where those earlier ticks actually carried them.
  let hpBeforeHostile = state.player.hp;
  const storm = advanceArcaneStorm(state);
  if (state.player.hp < hpBeforeHostile) onPlayerDamaged?.(hpBeforeHostile - state.player.hp);
  hpBeforeHostile = state.player.hp;
  const raid = advanceRaid(state);
  if (state.player.hp < hpBeforeHostile) onPlayerDamaged?.(hpBeforeHostile - state.player.hp);
  // Roamers run on every tick, not just raid nights — that is the whole point
  // of them, so they advance outside advanceRaid's danger-phase gate.
  hpBeforeHostile = state.player.hp;
  const roamers = advanceRoamers(state);
  if (state.player.hp < hpBeforeHostile) onPlayerDamaged?.(hpBeforeHostile - state.player.hp);
  // Wildlife runs on the same every-tick footing as roamers. Most of the roster
  // ignores a player who leaves it alone, so this is quiet until provoked.
  hpBeforeHostile = state.player.hp;
  const creatures = advanceWildCreatures(state);
  if (state.player.hp < hpBeforeHostile) onPlayerDamaged?.(hpBeforeHostile - state.player.hp);
  hpBeforeHostile = state.player.hp;
  const residents = advanceNpcCombat(state);
  if (state.player.hp < hpBeforeHostile) onPlayerDamaged?.(hpBeforeHostile - state.player.hp);
  if (raid.absentReports) onAbsentBaseRaids?.(raid.absentReports);
  // A raider's hit can drop the player, and that respawn is reported through the
  // same callback exposure death uses — the player should not have to care which
  // of the two danger phases killed them.
  // A roamer kills exactly like a raider does, so both defeats route through the
  // same respawn callback; the raid is checked first only because it is the
  // phase the player is more likely to be in when both could fire.
  // An arcane impact kills exactly as a raider does, and reports through the
  // same callback: the player should not have to care which danger phase it was.
  const hostileDefeat = storm.defeat ?? raid.defeat ?? roamers.defeat ?? creatures.defeat ?? residents.defeat;
  if (hostileDefeat) {
    resetGridMovement(movement);
    onPlayerDefeated?.(hostileDefeat);
    return true;
  }
  // After the hostiles move, so a raider that just fell counts this tick.
  const challengeChanged = advanceQuestChallenge(state);
  const raidChanged = challengeChanged || magicChanged || arrowsChanged || spellsChanged || triggersChanged || openingChanged || storm.changed || raid.changed || roamers.changed || creatures.changed || residents.changed;
  const workerChanged = advanceTuftleWork(state);
  // Work passives run after production and after the hostiles have moved, so a
  // Masonmole repairs the wall a raider just hit rather than the one it is
  // about to, and a defender answers this tick's positions.
  const passiveChanged = advanceCreatureWorkPassives(state);
  const logisticsChanged = advanceLogisticsRouting(state).changed;
  const cartDockChanged = advanceCartDockTransfers(state).changed;
  const gardenChanged = advanceGardenBeds(state);
  const woodlotChanged = advanceWoodlotPlanters(state);
  const furnaceChanged = state.tick % 60 === 0 && advanceFurnaces(state, 1_000).progressed;
  // Expeditions run on the same once-a-second budget as the Furnace, and on the
  // identical function the offline settlement calls.
  const expeditionChanged = state.tick % 60 === 0 && advanceExpeditions(state, 1_000).changed;
  const renewalChanged = advanceResourceRenewal(state);
  // Each sweep is called outright rather than chained with `||`: short-circuit
  // would skip the later ones on any tick the first found something, leaving a
  // death cache lying a tick past its deadline for no reason.
  const groundDropsExpired = advanceGroundDropExpiry(state);
  const blueprintDropsExpired = expireBlueprintDrops(state);
  const toolDropsExpired = expireToolDrops(state);
  const deathCacheExpired = advanceDeathCacheExpiry(state);
  const dropsChanged = groundDropsExpired || blueprintDropsExpired || toolDropsExpired || deathCacheExpired;
  // Sprinting is only under way when it is requested, the player is actually
  // travelling, there is stamina left to bill for the second, and a sprint
  // that emptied the bar has recovered enough to resume.
  const wantsSprint = intent.sprint === true
    && (movement.moving || cardinalDirection(intent) !== null);
  if (movement.winded && state.player.stamina >= sprintResumeStamina(state)) movement.winded = false;
  // In the air the bird does the work: it pays for the sprint, not the rider.
  const flight = movement.flight?.flying ? movement.flight : null;
  if (wantsSprint && !flight && !movement.winded && !canSprint(state)) movement.winded = true;
  const sprinting = wantsSprint && !flight && !movement.winded;
  const flightSprint = wantsSprint && flight?.exhausted === false;
  if (movement.flight) advanceFlightStamina(state, movement.flight, flightSprint, movement.grounded);
  const recovery = movement.recovery ??= {
    stamina: state.player.stamina, hp: state.player.hp, staminaSpentTick: -Infinity, hurtTick: -Infinity,
  };
  if (state.player.stamina < recovery.stamina) recovery.staminaSpentTick = state.tick;
  if (state.player.hp < recovery.hp) recovery.hurtTick = state.tick;
  const travelling = movement.moving || cardinalDirection(intent) !== null;
  const recoveryChanged = recoverPlayer(state, {
    stamina: sprinting || state.tick - recovery.staminaSpentTick < STAMINA_RECOVERY_DELAY_TICKS ? 'spending'
      : travelling ? 'moving' : 'still',
    outOfCombat: !inCombat(state) && state.tick - recovery.hurtTick >= HEALTH_TRICKLE_DELAY_TICKS,
  });
  const staminaBeforeSprint = state.player.stamina;
  if (sprinting) {
    movement.sprintTicks += 1;
    if (movement.sprintTicks >= TICKS_PER_SECOND) {
      movement.sprintTicks -= TICKS_PER_SECOND;
      state.player.stamina = Math.max(0, state.player.stamina - sprintStaminaPerSecond(state));
    }
  } else {
    movement.sprintTicks = 0;
  }
  const sprintSpent = state.player.stamina !== staminaBeforeSprint;
  recovery.stamina = state.player.stamina;
  recovery.hp = state.player.hp;

  if (intent.continuous) movement.slow = intent.slow;
  // Mid-Gale the dash carries the player; their own steps and any wind or current wait.
  if (galeDashing(state)) advanceGale(state, movement);
  else {
    if (state.galeDash) delete state.galeDash;
    advanceFreeMovement(state, intent, Math.max(0, stepMs), sprinting || flightSprint, movement);
    if (state.templeInstance) advanceTempleFlow(state);
  }
  advanceVertical(state, movement);
  const exposureStartedAtTick = state.dangerExposureStartedAtTick;
  const hpBeforeExposure = state.player.hp;
  const defeat = advanceSurvivalCycle(state);
  if (state.player.hp < hpBeforeExposure) onPlayerDamaged?.(hpBeforeExposure - state.player.hp);
  // Elemental temples: interior puzzles, temple fog, the boss and the outer gates.
  const hpBeforeTemple = state.player.hp;
  const temple = defeat ? { changed: false, defeat: null } : advanceTemples(state);
  if (state.player.hp < hpBeforeTemple) onPlayerDamaged?.(hpBeforeTemple - state.player.hp);
  if (temple.defeat) {
    resetGridMovement(movement);
    onPlayerDefeated?.(temple.defeat);
  }
  const landmarkDiscovered = discoverNearbyRegionalLandmark(state) !== null;
  const beltFound = state.regionalProgress.windmill === 'searching' && !defeat && !temple.defeat
    && !movement.flight?.flying && recoverMillBelt(state);
  const sitesDiscovered = discoverNearbySites(state);
  // Judged after this tick's hostiles, movement and exposure, so a step or a
  // hit on the same tick a search would finish still interrupts it.
  const hadSearch = state.activeSearch !== null;
  let search = advanceSiteSearch(state);
  if (search?.kind === 'completed') {
    const container = siteById(state.seed, search.siteId)?.containers[search.containerIndex];
    const note = container ? recordCommissionSearch(state, search.siteId, container.strongbox, container.x, container.y) : null;
    if (note) search = { ...search, message: `${search.message} · ${note}` };
  }
  if (search) onSiteSearch?.(search);
  // The Recall Flare is judged at the same point: a step out of reach this tick counts.
  const hadRecall = state.activeRecall !== null;
  const recall = advanceRecall(state);
  if (recall) onRecall?.(recall);
  const recallChanged = recall?.kind === 'cancelled' || hadRecall !== (state.activeRecall !== null);
  const commissionsChanged = advanceCommissions(state);
  const supplyRunChanged = advanceSupplyRun(state);
  const searchChanged = search !== null || hadSearch !== (state.activeSearch !== null);
  // Fishing is judged at the same point as a search, for the same reason.
  const fishing = advanceFishing(state);
  if (fishing) onFishing?.(fishing);
  if (defeat) {
    resetGridMovement(movement);
    onPlayerDefeated?.(defeat);
  }
  const codexChanged = reconcileCodexDiscoveries(state);
  const exposureChanged = exposureStartedAtTick !== state.dangerExposureStartedAtTick;
  const healthChanged = hpBeforeExposure !== state.player.hp;
  return temple.changed || temple.defeat !== null || codexChanged || protectionExpired || raidChanged || expeditionChanged || workerChanged || passiveChanged || logisticsChanged || cartDockChanged || gardenChanged || woodlotChanged || furnaceChanged || renewalChanged || dropsChanged || recoveryChanged || sprintSpent || exposureChanged || healthChanged || defeat !== null || beltFound || landmarkDiscovered || sitesDiscovered || searchChanged || recallChanged || commissionsChanged || supplyRunChanged || fishing !== null;
}

interface StepContext {
  occupancy: Occupancy;
  vertical: VerticalIndex;
  /** Feet height for this tick's horizontal steps, and how high a step may climb. */
  feet: number;
  allowance: number;
  /** Walkability by tile, memoised for the pixels stepped in one tick. */
  tiles: Map<string, boolean>;
  /** A Gale dash: airborne over water and gaps, straight through wind walls. */
  gale?: boolean;
  /** Riding the flight test's creature: terrain and town are judged by height. */
  flying?: boolean;
}

/**
 * Move the player for one tick. The displacement is computed in integer
 * fixed point from the quantised direction, then applied one whole pixel at a
 * time, X before Y, so a blocked axis slides along the obstacle and no speed
 * can tunnel through a wall.
 */
function advanceFreeMovement(
  state: GameState,
  intent: MoveIntent,
  stepMs: number,
  sprinting: boolean,
  movement: GridMovementState,
): void {
  const player = state.player;
  // Saves from the grid era could stop mid-tile on a fraction.
  if (!Number.isInteger(player.x)) player.x = Math.round(player.x);
  if (!Number.isInteger(player.y)) player.y = Math.round(player.y);

  // A look heading (first person) turns the character even while standing
  // still, so wall attacks and the rowboat aim where the player is looking.
  if (intent.heading !== undefined && !movement.moving) player.facing = facingFromHeading(intent.heading);

  const landing = movement.flight ? landingHeading(state, movement.flight) : null;
  if (landing && movement.moving) resetGridMovement(movement);
  if (landing) intent = { ...intent, x: landing.x, y: landing.y, continuous: true };

  let directionX: number;
  let directionY: number;
  if (movement.moving) {
    directionX = movement.directionX * DIRECTION_SCALE;
    directionY = movement.directionY * DIRECTION_SCALE;
  } else if (!intent.continuous) {
    const cardinal = cardinalDirection(intent);
    if (!cardinal) {
      movement.subX = 0;
      movement.subY = 0;
      return;
    }
    player.facing = intent.heading !== undefined ? facingFromHeading(intent.heading) : cardinal.facing;
    movement.moving = true;
    movement.directionX = cardinal.x;
    movement.directionY = cardinal.y;
    movement.tapRemaining = TILE_SIZE;
    movement.slow = intent.slow;
    movement.subX = 0;
    movement.subY = 0;
    directionX = cardinal.x * DIRECTION_SCALE;
    directionY = cardinal.y * DIRECTION_SCALE;
  } else {
    const direction = quantizeDirection(intent.x, intent.y);
    if (!direction) {
      movement.subX = 0;
      movement.subY = 0;
      return;
    }
    player.facing = intent.heading !== undefined
      ? facingFromHeading(intent.heading)
      : facingFromVector(direction.x, direction.y);
    directionX = direction.x;
    directionY = direction.y;
  }

  const flyer = movement.flight?.flying ? movement.flight.species : null, flying = flyer !== null;
  const speed = (flyer ? flightSpeed(state, flyer, sprinting) : movementSpeed(state, sprinting)) * (movement.slow ? SLOW_WALK_FACTOR : 1);
  // px/s × ms is exactly thousandths of a pixel: the whole tick's budget.
  const budget = Math.round(speed * stepMs);
  if (!(budget > 0)) return;
  movement.subX += Math.trunc((budget * directionX) / DIRECTION_SCALE);
  movement.subY += Math.trunc((budget * directionY) / DIRECTION_SCALE);
  let pixelsX = Math.trunc(movement.subX / SUBPIXELS_PER_PIXEL);
  let pixelsY = Math.trunc(movement.subY / SUBPIXELS_PER_PIXEL);
  movement.subX -= pixelsX * SUBPIXELS_PER_PIXEL;
  movement.subY -= pixelsY * SUBPIXELS_PER_PIXEL;
  if (movement.moving) {
    // A tap is axis-aligned; cap it so it lands exactly one tile away.
    pixelsX = Math.sign(pixelsX) * Math.min(Math.abs(pixelsX), movement.tapRemaining);
    pixelsY = Math.sign(pixelsY) * Math.min(Math.abs(pixelsY), movement.tapRemaining);
  }

  const feet = player.elevation ?? 0;
  const context: StepContext = {
    occupancy: buildOccupancy(state.buildings), vertical: buildVerticalIndex(state.buildings, worldPlatforms(state)), tiles: new Map(),
    feet, allowance: movement.grounded && !isLevitating(state) ? STEP_UP : 0,
    flying,
  };
  const areaKey = state.currentArea.key;
  const movedX = stepAxis(state, true, pixelsX, context);
  if (state.currentArea.key !== areaKey) {
    resetGridMovement(movement);
    resetVerticalForTravel(state, movement);
    return;
  }
  const movedY = stepAxis(state, false, pixelsY, context);
  if (state.currentArea.key !== areaKey) {
    resetGridMovement(movement);
    resetVerticalForTravel(state, movement);
    return;
  }
  if (movedX !== pixelsX) movement.subX = 0;
  if (movedY !== pixelsY) movement.subY = 0;
  if (movement.moving) {
    movement.tapRemaining -= Math.abs(movedX) + Math.abs(movedY);
    const blocked = movedX !== pixelsX || movedY !== pixelsY;
    if (blocked || movement.tapRemaining <= 0) resetGridMovement(movement);
  }
}

/**
 * One tick of a Gale dash: move toward where the dash should be by now, through
 * the same collision as walking (airborne, and wind walls let it pass). Stone,
 * a closed door or the world edge ends it early.
 */
function advanceGale(state: GameState, movement: GridMovementState): void {
  const dash = state.galeDash!;
  const elapsed = Math.min(GALE.ticks, state.tick - dash.startTick);
  const along = Math.floor(elapsed * GALE.distancePx / GALE.ticks);
  const wantX = dash.originX + Math.round(dash.dx * along / 1000) - state.player.x;
  const wantY = dash.originY + Math.round(dash.dy * along / 1000) - state.player.y;
  const context: StepContext = {
    occupancy: buildOccupancy(state.buildings), vertical: buildVerticalIndex(state.buildings, worldPlatforms(state)), tiles: new Map(),
    feet: state.player.elevation ?? 0, allowance: 0, gale: true,
  };
  resetGridMovement(movement);
  const areaKey = state.currentArea.key;
  const movedX = stepAxis(state, true, wantX, context);
  const movedY = state.currentArea.key === areaKey ? stepAxis(state, false, wantY, context) : 0;
  if (state.currentArea.key !== areaKey || movedX !== wantX || movedY !== wantY) delete state.galeDash;
}

/**
 * Temple currents carry the player after their own step, through the same
 * collision, so a current presses you against a wall rather than through it.
 */
function advanceTempleFlow(state: GameState): void {
  const push = templeFlowPush(state, isLevitating(state));
  if (!push.x && !push.y) return;
  const context: StepContext = {
    occupancy: buildOccupancy(state.buildings), vertical: buildVerticalIndex(state.buildings, worldPlatforms(state)), tiles: new Map(),
    feet: state.player.elevation ?? 0, allowance: 0,
  };
  stepAxis(state, true, push.x, context);
  stepAxis(state, false, push.y, context);
}

/** Step whole pixels along one axis until done or blocked; returns the signed distance moved. */
function stepAxis(state: GameState, horizontal: boolean, pixels: number, context: StepContext): number {
  const player = state.player;
  const sign = Math.sign(pixels);
  let moved = 0;
  while (moved !== pixels) {
    const fromX = player.x;
    const fromY = player.y;
    const toX = horizontal ? fromX + sign : fromX;
    const toY = horizontal ? fromY : fromY + sign;
    const coordinate = horizontal ? toX : toY;
    if (coordinate < PLAYER_HALF || coordinate > WORLD_PX - PLAYER_HALF) {
      // Pushing outward against the world edge is how the player travels on.
      tryEnterAdjacentArea(state, horizontal ? (sign < 0 ? 'left' : 'right') : (sign < 0 ? 'up' : 'down'), context);
      return moved;
    }
    if (!canStepTo(state, fromX, fromY, toX, toY, context)) return moved;
    player.x = toX;
    player.y = toY;
    moved += sign;
  }
  return moved;
}

function canStepTo(state: GameState, fromX: number, fromY: number, toX: number, toY: number, context: StepContext): boolean {
  // Walking into a temple push block shoves it a tile; the step itself waits.
  if (state.templeInstance && tryTemplePush(state, fromX, fromY, toX, toY)) { context.tiles.clear(); return false; }
  if (boundaryStepBlockedAt(context.vertical, fromX, fromY, toX, toY, context.feet, context.allowance)) return false;
  if (stairStepBlockedAt(context.vertical, fromX, fromY, toX, toY, context.feet, context.allowance)) return false;
  if (context.flying) return !flightStepBlocked(state, fromX, fromY, toX, toY, context.feet);
  const destinationBlocked = blockedBoxCorners(state, toX, toY, context);
  // A box already overlapping bad ground (an old save, an off-centre area
  // entry, or a bridge just demolished) may move anywhere that is no worse, so
  // nobody is ever trapped; a clear box may never step onto bad ground.
  if (destinationBlocked > 0) {
    const startBlocked = blockedBoxCorners(state, fromX, fromY, context);
    if (startBlocked === 0 || destinationBlocked > startBlocked) return false;
  }
  const resolved = resolveTownMovement(state, fromX, fromY, toX, toY);
  return resolved.x === toX && resolved.y === toY;
}

/** Terrain is tested at the four corners of the collision box; returns how many are on bad ground. */
function blockedBoxCorners(state: GameState, x: number, y: number, context: StepContext): number {
  const left = Math.floor((x - PLAYER_BOX_HALF) / TILE_SIZE);
  const right = Math.floor((x + PLAYER_BOX_HALF - 1) / TILE_SIZE);
  const top = Math.floor((y - PLAYER_BOX_HALF) / TILE_SIZE);
  const bottom = Math.floor((y + PLAYER_BOX_HALF - 1) / TILE_SIZE);
  return (tileAllows(state, left, top, context) ? 0 : 1)
    + (tileAllows(state, right, top, context) ? 0 : 1)
    + (tileAllows(state, left, bottom, context) ? 0 : 1)
    + (tileAllows(state, right, bottom, context) ? 0 : 1);
}

function tileAllows(state: GameState, tileX: number, tileY: number, context: StepContext): boolean {
  const key = `${tileX},${tileY}`;
  let allowed = context.tiles.get(key);
  if (allowed === undefined) {
    const terrain = terrainAtWithBuildings(state.seed, state.currentArea, state.buildings, tileX, tileY);
    // A flooded temple pool is deep water over its floor.
    const flooded = !!state.templeInstance && templeTileFlooded(state, tileX, tileY);
    const water = terrain === 'shallow-water' || terrain === 'deep-water' || flooded;
    // Off the ground (a jump or Levitation) the player passes over water; temples keep theirs solid.
    allowed = (water && (isLevitating(state) || context.gale || (context.feet > 0 && (!state.templeInstance || templeTileJumpable(state, tileX, tileY)))))
      || (!flooded && terrainAllows(terrain, state.player.traversalMode ?? 'foot'));
    // Temple parts: closed doors, barriers and blocks are solid; a lowered bridge spans the chasm.
    if (state.templeInstance) allowed = !templeTileBlocked(state, tileX, tileY) && (allowed || templeTileBridged(state, tileX, tileY))
      && (!!context.gale || !templeTileWindWall(state, tileX, tileY));
    context.tiles.set(key, allowed);
  }
  return allowed;
}

function tryEnterAdjacentArea(state: GameState, direction: Facing, context: StepContext): boolean {
  if (import.meta.env.DEV && isBasin(state.currentArea.key)) return false;
  const dx = direction === 'left' ? -1 : direction === 'right' ? 1 : 0;
  const dy = direction === 'up' ? -1 : direction === 'down' ? 1 : 0;
  const destinationX = state.currentArea.x + dx;
  const destinationY = state.currentArea.y + dy;
  if (!canTravelToWorldArea(state.currentArea.x, state.currentArea.y, destinationX, destinationY)) return false;
  const destination = describeArea(state.seed, destinationX, destinationY);
  const tileX = direction === 'left' ? WORLD_PX / TILE_SIZE - 1 : direction === 'right' ? 0 : Math.floor(state.player.x / TILE_SIZE);
  const tileY = direction === 'up' ? WORLD_PX / TILE_SIZE - 1 : direction === 'down' ? 0 : Math.floor(state.player.y / TILE_SIZE);
  const destinationBuildings = state.visitedAreas[destination.key]?.buildings ?? [];
  const terrain = terrainAtWithBuildings(state.seed, destination, destinationBuildings, tileX, tileY);
  if (context.flying) {
    return terrainClearance(state.seed, destination, destinationBuildings, tileX, tileY) <= context.feet
      && enterAdjacentArea(state, direction);
  }
  if (!(isLevitating(state) && (terrain === 'shallow-water' || terrain === 'deep-water'))
    && !terrainAllows(terrain, state.player.traversalMode ?? 'foot')) return false;
  return enterAdjacentArea(state, direction);
}

/** Crossing into another area starts on that area's ground (Levitation keeps its height). */
function resetVerticalForTravel(state: GameState, movement: GridMovementState): void {
  movement.lastSafe = null;
  if (isLevitating(state) || movement.flight?.flying) return;
  delete state.player.elevation;
  delete state.player.verticalVelocity;
  movement.grounded = true;
}

function writeVertical(state: GameState, elevation: number, velocity: number): void {
  // Zero is stored as absent so a player who never leaves the ground saves exactly as before.
  if (elevation > 0) state.player.elevation = elevation; else delete state.player.elevation;
  if (velocity !== 0) state.player.verticalVelocity = velocity; else delete state.player.verticalVelocity;
}

/**
 * One tick of courtyard vertical motion: buffered jump with coyote time,
 * gravity or Levitation's hover spring, head bumps, landing on the highest
 * surface underneath, easing down single stair risers, and a safe return to
 * the last footing when a jump comes down in water.
 */
function advanceVertical(state: GameState, movement: GridMovementState): void {
  const player = state.player;
  if ((player.traversalMode ?? 'foot') === 'boat') {
    writeVertical(state, 0, 0);
    delete player.hoverElevation;
    movement.grounded = true; movement.jumpBuffer = 0;
    return;
  }
  const levitating = isLevitating(state);
  const flight = movement.flight;
  if (flight) {
    if (!flightAllowed(state) || levitating) flight.flying = false;
    else if (flight.climb > 0 && !flight.flying && !flight.exhausted) flight.flying = canTakeOff(state);
    if (flight.flying) {
      const height = advanceFlight(state, flight, buildVerticalIndex(state.buildings, worldPlatforms(state)));
      movement.grounded = !flight.flying; movement.coyote = 0; movement.jumpBuffer = 0;
      writeVertical(state, height, 0);
      return;
    }
  }
  let feet = player.elevation ?? 0;
  const index = buildVerticalIndex(state.buildings, worldPlatforms(state));
  // Old flat-floor saves resume atop new stairs and enclosed gallery decks.
  if (feet === 0 && movement.grounded && !player.verticalVelocity) {
    const embedded = authoredPlatformsAt(index, player.x, player.y).filter(p => (p.stair || p.recoverToTop)
      && platformContains(p, player.x / TILE_SIZE, player.y / TILE_SIZE))
      .map(p => platformTopAt(p, player.x / TILE_SIZE, player.y / TILE_SIZE)).filter(top => top > STEP_UP);
    if (embedded.length) feet = Math.max(...embedded);
  }
  if (levitating && player.hoverElevation === undefined) player.hoverElevation = feet + spellBalance(state).levitation.liftMilliblocks;
  if (!levitating && player.hoverElevation !== undefined) delete player.hoverElevation;
  let velocity = player.verticalVelocity ?? 0;

  movement.coyote = movement.grounded ? COYOTE_TICKS : Math.max(0, movement.coyote - 1);
  if (movement.jumpBuffer > 0 && movement.coyote > 0 && !levitating) {
    velocity = JUMP_VELOCITY;
    movement.grounded = false; movement.coyote = 0; movement.jumpBuffer = 0;
  } else {
    movement.jumpBuffer = Math.max(0, movement.jumpBuffer - 1);
  }
  if (levitating) {
    const hover = player.hoverElevation ?? feet;
    velocity = Math.max(-50, Math.min(50, Math.trunc((hover - feet) * 8 / 60)));
    if (velocity === 0 && hover !== feet) velocity = Math.sign(hover - feet);
  } else {
    velocity = Math.max(-MAX_FALL_SPEED, velocity - GRAVITY);
  }
  let next = feet + velocity;

  if (velocity > 0) {
    for (const hit of surfacesAt(index, player.x, player.y)) {
      if (hit.bottom > 0 && feet + BODY_HEIGHT <= hit.bottom && next + BODY_HEIGHT > hit.bottom) {
        next = Math.min(next, hit.bottom - BODY_HEIGHT);
        velocity = 0;
        if (levitating) player.hoverElevation = next;
      }
    }
  }

  const wasGrounded = movement.grounded;
  const floor = floorAt(index, player.x, player.y, wasGrounded && !levitating ? feet + STEP_UP : feet).top;
  let grounded = next <= floor && velocity <= 0;
  if (grounded) { next = floor; velocity = 0; }
  else if (wasGrounded && !levitating && velocity <= 0) {
    // Walking down stairs: settle onto the next tread instead of free-falling a riser.
    const below = floorAt(index, player.x, player.y, feet).top;
    if (below < feet && feet - below <= STEP_UP) { next = below; velocity = 0; grounded = true; }
  }
  movement.grounded = grounded;
  writeVertical(state, Math.max(0, next), velocity);

  // Mid-Gale the player is airborne: footing is judged where the dash ends.
  if (galeDashing(state)) return;
  const missedTempleJump = !levitating && (templeJumpNeedsRecovery(state, Math.max(0, next)) || silverfallMissedJump(state, Math.max(0, next)));
  if (!grounded && !missedTempleJump) return;
  const elevation = Math.max(0, next);
  const tileX = Math.floor(player.x / TILE_SIZE), tileY = Math.floor(player.y / TILE_SIZE);
  // Rising temple water (or a gate closing on you) takes the footing away too.
  const drowned = elevation === 0 && !!state.templeInstance && templeTileDrowns(state, tileX, tileY);
  const onFoot = !missedTempleJump && !drowned && (elevation > 0 || templeTileBridged(state, tileX, tileY)
    || terrainAllows(terrainAtWithBuildings(state.seed, state.currentArea, state.buildings, tileX, tileY), 'foot'));
  if (onFoot) {
    // A lava crust melts again, water rises, a float sinks: a fall returns you to the stone you stepped off.
    if (!templeTileUnsafeFooting(state, tileX, tileY)) movement.lastSafe = { areaKey: state.currentArea.key, x: player.x, y: player.y, elevation };
    return;
  }
  // Came down in water: back to the last footing, like a missed courtyard jump.
  const safe = movement.lastSafe;
  if (safe && safe.areaKey === state.currentArea.key) {
    player.x = safe.x; player.y = safe.y;
    writeVertical(state, safe.elevation, 0);
    movement.grounded = true;
    movement.subX = 0; movement.subY = 0;
    resetGridMovement(movement);
  } else {
    // Old saves may start on a newly authored break, with no transient footing.
    const shrine = templeRespawnPoint(state);
    if (shrine) {
      player.x = shrine.x; player.y = shrine.y;
      writeVertical(state, 0, 0);
      movement.grounded = true;
      movement.subX = 0; movement.subY = 0;
      resetGridMovement(movement);
    } else if (import.meta.env.DEV && state.currentArea.key === FROSTMERE) {
      player.x = bridgeStart.x * TILE_SIZE;
      player.y = bridgeStart.y * TILE_SIZE;
      writeVertical(state, bridgeStart.elevation, 0);
      movement.grounded = true;
      resetGridMovement(movement);
    } else if (state.currentArea.key === SILVERFALL.areaKey) {
      // A save reloaded in the aqueduct break has no transient last footing.
      player.x = 86 * TILE_SIZE; player.y = 52 * TILE_SIZE;
      writeVertical(state, SILVERFALL.height, 0);
      movement.grounded = true; movement.subX = 0; movement.subY = 0;
      resetGridMovement(movement);
    }
  }
}
