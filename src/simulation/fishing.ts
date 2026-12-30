/**
 * Rod fishing, Phase 1 of fishing-and-cooking-plan.md.
 *
 * Cast at water in reach, wait for the bite, tap Hook inside the window, then
 * hold Reel to pull the fish in while keeping the line's tension out of the
 * red. Releasing lets tension fall; holding raises it, faster while the fish
 * pulls. The line snaps at full tension, and the fish slips free after too
 * long with no tension at all.
 *
 * Nothing here is a hidden roll. Which species bites, how long it takes and how
 * big it is are pure functions of the world seed, the bobber's tile and the
 * player's cast counter, which only advances once a hooked fish is landed or
 * lost. A missed hook leaves the same fish waiting at the same spot. Every
 * number in state is a whole tick, pixel or basis point.
 */
import { TILE_SIZE, WORLD_TILES } from '../config/platform';
import { gameToolDefinition } from '../config/balance';
import { fishDefinition, fishForWater, type FishPattern } from '../content/fish';
import { coordinateHash } from './biomes';
import { foldedRoll } from './blueprintFinds';
import { addGroundDrop, equippedTool, repairBrokenToolOnUse, tryAddResource, type CommandResult } from './gameplayCommands';
import { terrainAtWithBuildings } from './landscape';
import type { FishId, FishingSession, GameState, ToolInstance } from './state';

const TICKS_PER_SECOND = 60;
/** How far a cast reaches, in tiles from the player's tile. */
export const FISHING_CAST_RANGE_TILES = 4;
/** With no water along the aim, the nearest water this close is used instead. */
export const FISHING_NEARBY_RANGE_TILES = 3;
export const BITE_WAIT_MIN_TICKS = 4 * TICKS_PER_SECOND;
export const BITE_WAIT_MAX_TICKS = 12 * TICKS_PER_SECOND;
export const HOOK_WINDOW_TICKS = TICKS_PER_SECOND;
/** Moving further than this from where you cast reels the line in. */
export const FISHING_MOVE_TOLERANCE_PX = 12;

export const TENSION_MAX_BPS = 10_000;
/** Above this the bar shows red: one more pull can snap the line. */
export const TENSION_DANGER_BPS = 8_500;
export const HOOK_START_TENSION_BPS = 3_000;
/** Holding Reel raises tension by this each tick, before the fish's own pull. */
export const REEL_TENSION_PER_TICK = 45;
/** Released, the line relaxes by this each tick. */
export const RELAX_TENSION_PER_TICK = 120;
/** Progress gained per tick while reeling. 10_000 lands the fish. */
export const REEL_PROGRESS_PER_TICK = 36;
/** Line the fish takes back per tick while it pulls and you are not reeling. */
export const RUN_PROGRESS_LOSS_PER_TICK = 12;
/** Ticks at zero tension before the fish slips the hook. */
export const SLACK_LIMIT_TICKS = 3 * TICKS_PER_SECOND;
/** A surge is announced by a splash this many ticks before it pulls. */
export const SURGE_TELEGRAPH_TICKS = 30;

interface PullPattern {
  /** Constant pull while hooked, added to tension each tick you reel. */
  readonly base: number;
  /** Extra pull during a spike. */
  readonly spike: number;
  readonly period: number;
  readonly spikeTicks: number;
}

const PULL_PATTERNS: Readonly<Record<FishPattern, PullPattern>> = {
  gentle: { base: 10, spike: 0, period: 1, spikeTicks: 0 },
  steady: { base: 25, spike: 0, period: 1, spikeTicks: 0 },
  darting: { base: 15, spike: 160, period: 90, spikeTicks: 18 },
  surging: { base: 20, spike: 120, period: 150, spikeTicks: 50 },
};

export type FishingEvent =
  | { kind: 'bite'; fishId: FishId }
  | { kind: 'landed'; fishId: FishId; sizeMm: number; newSpecies: boolean; newBest: boolean; spilled: boolean; message: string }
  | { kind: 'lost'; reason: 'missed' | 'snapped' | 'slipped' | 'interrupted'; message: string };

/** A usable rod in hand, or null. */
export function equippedRod(state: GameState): ToolInstance | null {
  const tool = equippedTool(state);
  if (!tool) return null;
  return gameToolDefinition(state, tool.definitionId).kind === 'rod' ? tool : null;
}

export function isFishing(state: GameState): boolean {
  return state.fishing.session !== null;
}

function isWaterAt(state: GameState, tileX: number, tileY: number): boolean {
  if (tileX < 0 || tileY < 0 || tileX >= WORLD_TILES || tileY >= WORLD_TILES) return false;
  const terrain = terrainAtWithBuildings(state.seed, state.currentArea, state.buildings, tileX, tileY);
  return terrain === 'shallow-water' || terrain === 'deep-water';
}

/**
 * The water tile a cast along `aim` lands on: the first water tile out along
 * the aim within reach, else the nearest water close by, else null. The aim is
 * a whole-number direction of any length.
 */
export function castTarget(state: GameState, aimX: number, aimY: number): { tileX: number; tileY: number } | null {
  const playerTileX = Math.floor(state.player.x / TILE_SIZE);
  const playerTileY = Math.floor(state.player.y / TILE_SIZE);
  const length = Math.hypot(aimX, aimY);
  if (length > 0) {
    for (let step = 1; step <= FISHING_CAST_RANGE_TILES; step += 1) {
      const tileX = Math.floor((state.player.x + (aimX / length) * step * TILE_SIZE) / TILE_SIZE);
      const tileY = Math.floor((state.player.y + (aimY / length) * step * TILE_SIZE) / TILE_SIZE);
      if ((tileX !== playerTileX || tileY !== playerTileY) && isWaterAt(state, tileX, tileY)) return { tileX, tileY };
    }
  }
  let best: { tileX: number; tileY: number; distance: number } | null = null;
  for (let dy = -FISHING_NEARBY_RANGE_TILES; dy <= FISHING_NEARBY_RANGE_TILES; dy += 1) {
    for (let dx = -FISHING_NEARBY_RANGE_TILES; dx <= FISHING_NEARBY_RANGE_TILES; dx += 1) {
      if (dx === 0 && dy === 0) continue;
      const distance = dx * dx + dy * dy;
      if (distance > FISHING_NEARBY_RANGE_TILES * FISHING_NEARBY_RANGE_TILES) continue;
      const tileX = playerTileX + dx;
      const tileY = playerTileY + dy;
      // Ties break by row then column, so the pick never depends on map order.
      if (isWaterAt(state, tileX, tileY) && (!best || distance < best.distance)) best = { tileX, tileY, distance };
    }
  }
  return best ? { tileX: best.tileX, tileY: best.tileY } : null;
}

/** Whether a cast would find water from here; drives the Cast button. */
export function canCastFrom(state: GameState, aimX: number, aimY: number): boolean {
  return castTarget(state, aimX, aimY) !== null;
}

/**
 * The bite waiting at a tile for this cast: species, wait and size. Pure: the
 * same seed, tile and cast counter always give the same answer.
 */
export function pickBite(state: GameState, tileX: number, tileY: number): { fishId: FishId; waitTicks: number; sizeMm: number } {
  const globalX = state.currentArea.x * WORLD_TILES + tileX;
  const globalY = state.currentArea.y * WORLD_TILES + tileY;
  const salt = Math.imul(state.fishing.castIndex + 1, 0x9e3779b1);
  const roll = (channel: number) => foldedRoll(coordinateHash((state.seed ^ salt ^ Math.imul(channel, 0x632be5ab)) >>> 0, globalX, globalY));
  const species = fishForWater(state.currentArea.theme, state.currentArea.key);
  // Every water has the minnow, so the list is never empty; the guard keeps a
  // future table edit from crashing a cast.
  const pool = species.length > 0 ? species : [fishDefinition('reed-minnow')];
  const total = pool.reduce((sum, fish) => sum + fish.spawnWeight, 0);
  let point = Math.floor(roll(1) * total);
  let chosen = pool[pool.length - 1]!;
  for (const fish of pool) {
    if (point < fish.spawnWeight) { chosen = fish; break; }
    point -= fish.spawnWeight;
  }
  const waitTicks = BITE_WAIT_MIN_TICKS + Math.floor(roll(2) * (BITE_WAIT_MAX_TICKS - BITE_WAIT_MIN_TICKS + 1));
  const sizeMm = chosen.minMm + Math.floor(roll(3) * (chosen.maxMm - chosen.minMm + 1));
  return { fishId: chosen.id, waitTicks, sizeMm };
}

function fishingBlockedReason(state: GameState): string | null {
  if (state.pendingRespawn) return 'Not now';
  const rod = equippedRod(state);
  if (!rod) return 'Equip a rod to fish';
  return null;
}

/** Throw the line. Free: only a landed or snapped fish wears the rod. */
export function castLine(state: GameState, aimX: number, aimY: number): CommandResult {
  if (state.fishing.session) return { ok: false, message: 'Your line is already out' };
  const blocked = fishingBlockedReason(state);
  if (blocked) return { ok: false, message: blocked };
  // A broken rod is mended from the bag when it can be, and the cast waits for
  // the next tap; otherwise the answer lists what the repair still needs.
  const rodRepair = repairBrokenToolOnUse(state, equippedRod(state)!);
  if (rodRepair) return rodRepair;
  if (!Number.isFinite(aimX) || !Number.isFinite(aimY)) return { ok: false, message: 'Aim at the water' };
  const target = castTarget(state, Math.round(aimX), Math.round(aimY));
  if (!target) return { ok: false, message: 'Face the water to cast' };
  const bite = pickBite(state, target.tileX, target.tileY);
  state.fishing.session = {
    stage: 'waiting',
    areaKey: state.currentArea.key,
    startX: state.player.x,
    startY: state.player.y,
    hpAtStart: state.player.hp,
    bobberX: target.tileX * TILE_SIZE + TILE_SIZE / 2,
    bobberY: target.tileY * TILE_SIZE + TILE_SIZE / 2,
    fishId: bite.fishId,
    sizeMm: bite.sizeMm,
    biteAtTick: state.tick + bite.waitTicks,
    hookUntilTick: 0,
    tensionBps: 0,
    progressBps: 0,
    slackTicks: 0,
    fightTicks: 0,
    reeling: false,
  };
  return { ok: true, message: 'Cast · wait for a bite' };
}

/** Tap Hook. Inside the bite window it sets the hook; early or late, the fish is gone. */
export function hookFish(state: GameState): CommandResult & { event?: FishingEvent } {
  const session = state.fishing.session;
  if (!session) return { ok: false, message: 'Your line is not out' };
  if (session.stage === 'fight') return { ok: false, message: 'Already hooked · hold Reel' };
  if (session.stage === 'waiting') {
    state.fishing.session = null;
    const event: FishingEvent = { kind: 'lost', reason: 'missed', message: 'Too early · the fish spooked' };
    return { ok: false, message: event.message, event };
  }
  session.stage = 'fight';
  session.tensionBps = HOOK_START_TENSION_BPS;
  session.progressBps = 0;
  session.slackTicks = 0;
  session.fightTicks = 0;
  session.reeling = false;
  return { ok: true, message: `Hooked! Hold Reel · keep the line out of the red` };
}

/** Press or release the Reel button. Only meaningful during a fight. */
export function setReeling(state: GameState, reeling: boolean): void {
  const session = state.fishing.session;
  if (session && session.stage === 'fight') session.reeling = reeling;
}

/** Reel the line in by choice. Never costs anything. */
export function stopFishing(state: GameState): boolean {
  if (!state.fishing.session) return false;
  state.fishing.session = null;
  return true;
}

/** The fish's pull this tick and whether it is mid-spike, from its fixed pattern. */
export function fishPull(session: FishingSession): { pull: number; spiking: boolean; telegraph: boolean } {
  const fish = fishDefinition(session.fishId);
  const pattern = PULL_PATTERNS[fish.pattern];
  // Larger fish pull up to half again as hard, so a record is a real fight.
  const sizeBps = 10_000 + Math.floor(((session.sizeMm - fish.minMm) * 5_000) / Math.max(1, fish.maxMm - fish.minMm));
  const phase = pattern.period > 1 ? session.fightTicks % pattern.period : 0;
  // Spikes sit at the end of each period, so the first one comes after a breath.
  const spikeStart = pattern.period - pattern.spikeTicks;
  const spiking = pattern.spikeTicks > 0 && phase >= spikeStart;
  const telegraph = fish.pattern === 'surging' && !spiking && phase >= spikeStart - SURGE_TELEGRAPH_TICKS;
  const raw = pattern.base + (spiking ? pattern.spike : 0);
  return { pull: Math.floor((raw * sizeBps) / 10_000), spiking, telegraph };
}

function wearRod(state: GameState, amount: number): void {
  const rod = equippedRod(state);
  if (rod) rod.durability = Math.max(0, rod.durability - amount);
}

function land(state: GameState, session: FishingSession): FishingEvent {
  const fish = fishDefinition(session.fishId);
  state.fishing.session = null;
  state.fishing.castIndex += 1;
  wearRod(state, 1);
  const previous = state.fishing.journal[session.fishId];
  const newSpecies = !previous || previous.caught === 0;
  const newBest = !newSpecies && session.sizeMm > previous!.bestMm;
  state.fishing.journal[session.fishId] = {
    caught: (previous?.caught ?? 0) + 1,
    bestMm: Math.max(previous?.bestMm ?? 0, session.sizeMm),
  };
  const spilled = !tryAddResource(state, session.fishId, 1);
  if (spilled) addGroundDrop(state, session.fishId, 1, state.player.x, state.player.y);
  const size = formatFishSize(session.sizeMm);
  const note = newSpecies ? ' · new species!' : newBest ? ' · new best!' : '';
  return {
    kind: 'landed', fishId: session.fishId, sizeMm: session.sizeMm, newSpecies, newBest, spilled,
    message: `Landed a ${fish.label} · ${size}${note}${spilled ? ' · bag full, it is at your feet' : ''}`,
  };
}

function lose(state: GameState, reason: 'snapped' | 'slipped', message: string): FishingEvent {
  state.fishing.session = null;
  state.fishing.castIndex += 1;
  if (reason === 'snapped') wearRod(state, 2);
  return { kind: 'lost', reason, message };
}

/** Whole centimetres, one decimal: 412 mm reads "41.2 cm". */
export function formatFishSize(sizeMm: number): string {
  return `${Math.floor(sizeMm / 10)}.${sizeMm % 10} cm`;
}

/**
 * One fixed step of fishing. Called from the simulation tick after movement
 * and hostiles, so a step or a hit on this tick interrupts the line.
 */
export function advanceFishing(state: GameState): FishingEvent | null {
  const session = state.fishing.session;
  if (!session) return null;
  const interrupt = (message: string): FishingEvent => {
    state.fishing.session = null;
    return { kind: 'lost', reason: 'interrupted', message };
  };
  if (state.pendingRespawn || session.areaKey !== state.currentArea.key) return interrupt('Line reeled in');
  if (!equippedRod(state)) return interrupt('Line reeled in · rod put away');
  if (Math.hypot(state.player.x - session.startX, state.player.y - session.startY) > FISHING_MOVE_TOLERANCE_PX) {
    return interrupt('Line reeled in · you moved');
  }
  if (state.player.hp < session.hpAtStart) return interrupt('Line reeled in · you were hit');
  // Regeneration raises the bar with it, so a hit after a heal still counts.
  if (state.player.hp > session.hpAtStart) session.hpAtStart = state.player.hp;

  if (session.stage === 'waiting') {
    if (state.tick < session.biteAtTick) return null;
    session.stage = 'bite';
    session.hookUntilTick = state.tick + HOOK_WINDOW_TICKS;
    return { kind: 'bite', fishId: session.fishId };
  }
  if (session.stage === 'bite') {
    if (state.tick <= session.hookUntilTick) return null;
    state.fishing.session = null;
    return { kind: 'lost', reason: 'missed', message: 'Too slow · the fish let go' };
  }

  const { pull, spiking } = fishPull(session);
  session.fightTicks += 1;
  if (session.reeling) {
    session.tensionBps += REEL_TENSION_PER_TICK + pull;
    session.progressBps = Math.min(10_000, session.progressBps + REEL_PROGRESS_PER_TICK);
    session.slackTicks = 0;
  } else {
    session.tensionBps = Math.max(0, session.tensionBps - RELAX_TENSION_PER_TICK);
    if (spiking) session.progressBps = Math.max(0, session.progressBps - RUN_PROGRESS_LOSS_PER_TICK);
    session.slackTicks = session.tensionBps === 0 ? session.slackTicks + 1 : 0;
  }
  if (session.tensionBps >= TENSION_MAX_BPS) {
    return lose(state, 'snapped', `Snap! The ${fishDefinition(session.fishId).label} broke the line`);
  }
  if (session.slackTicks >= SLACK_LIMIT_TICKS) {
    return lose(state, 'slipped', `The ${fishDefinition(session.fishId).label} slipped the hook · too much slack`);
  }
  if (session.progressBps >= 10_000) return land(state, session);
  return null;
}
