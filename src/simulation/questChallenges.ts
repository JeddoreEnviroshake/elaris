/**
 * Timed quest challenges (content/questChallenges.ts). One can run at a time.
 *
 * Everything here is integer ticks and counts, so the state canonicalises.
 * The rule is checked once a second, never per frame of rendering, and the
 * HUD reads `questChallengeView`, which is plain arithmetic on this state.
 *
 * Win: the step the challenge belongs to completes at once, wherever the
 * player is, so a gather challenge doesn't need a walk back. Fail: whatever
 * the challenge spawned retreats, nothing is lost, and the player may start
 * again from the board; right after a fail, `returnToQuestChallengeStart`
 * puts them back at it if they are still in the region.
 */
import { INTERACTION_RANGE_PX, TICKS_PER_SECOND, leveledRaiderDefinition } from '../config/balance';
import { TILE_SIZE, WORLD_PX } from '../config/platform';
import { killMatchesMeans, questChallenge, type QuestChallengeDefinition } from '../content/questChallenges';
import { spawnLevel } from './enemyLevels';
import { canRaidEmergeAt } from './raids';
import { completeResidentTrialStep } from './restoration';
import type { GameState } from './state';

export type QuestChallengeFailure = 'time' | 'left-area' | 'defeated' | 'collapsed' | 'left-ring' | 'wrong-means';

export interface ActiveQuestChallenge {
  id: string;
  areaKey: string;
  startTick: number;
  endTick: number;
  /** Raiders this challenge spawned; one gone from the world is one defeated. */
  raiderIds: string[];
  /** resourcesCollected for the goal's resource when the timer started. */
  gatheredAtStart: number;
  /** What finished each spawned raider, in order (raids.ts damageRaider). */
  kills?: string[];
}

export interface QuestChallengeResult {
  id: string;
  outcome: 'won' | 'failed';
  /** Set when outcome is 'failed'. */
  failure: QuestChallengeFailure | null;
  /** True once the player read the result card and closed it. */
  seen: boolean;
}

export interface QuestChallengeState {
  active: ActiveQuestChallenge | null;
  /** Challenge ids won, in the order they were won. */
  won: string[];
  lastResult: QuestChallengeResult | null;
}

export function createQuestChallengeState(): QuestChallengeState {
  return { active: null, won: [], lastResult: null };
}

export interface QuestChallengeOutcome { ok: boolean; message: string }

function startCenter(challenge: QuestChallengeDefinition): { x: number; y: number } {
  return { x: (challenge.start.tileX + 0.5) * TILE_SIZE, y: (challenge.start.tileY + 0.5) * TILE_SIZE };
}

export function atQuestChallengeStart(state: GameState, challenge: QuestChallengeDefinition): boolean {
  const center = startCenter(challenge);
  return state.currentArea.key === challenge.start.areaKey
    && Math.hypot(state.player.x - center.x, state.player.y - center.y) <= INTERACTION_RANGE_PX;
}

export function questChallengeWon(state: GameState, id: string): boolean {
  return state.questChallenges.won.includes(id);
}

/** Begin: the timer starts now, and a defeat challenge's raiders rise around the board. */
export function startQuestChallenge(state: GameState, id: string): QuestChallengeOutcome {
  const challenge = questChallenge(id);
  if (!challenge) return { ok: false, message: 'That challenge does not exist.' };
  if (state.pendingRespawn) return { ok: false, message: 'Recover first.' };
  const challenges = state.questChallenges;
  if (challenges.active) return { ok: false, message: 'Finish the challenge you are on first.' };
  if (questChallengeWon(state, id)) return { ok: false, message: 'You already won this challenge.' };
  if (!atQuestChallengeStart(state, challenge)) {
    return { ok: false, message: `Go to ${challenge.start.label} (region ${challenge.start.areaKey}, X ${challenge.start.tileX}, Y ${challenge.start.tileY}) to start.` };
  }
  const goal = challenge.goal;
  const missing = missingMeans(state, challenge);
  if (missing) return { ok: false, message: missing };
  const active: ActiveQuestChallenge = {
    id,
    areaKey: state.currentArea.key,
    startTick: state.tick,
    endTick: state.tick + challenge.seconds * TICKS_PER_SECOND,
    raiderIds: [],
    gatheredAtStart: goal.kind === 'gather' ? state.resourcesCollected[goal.resource] ?? 0 : 0,
    kills: [],
  };
  if (goal.kind === 'defeat') active.raiderIds = spawnChallengeRaiders(state, challenge);
  challenges.active = active;
  challenges.lastResult = null;
  return { ok: true, message: challenge.goalText };
}

/** Why the player can't take a weapon or spell challenge yet, or null when they can. */
export function missingMeans(state: GameState, challenge: QuestChallengeDefinition): string | null {
  const means = challenge.goal.kind === 'defeat' ? challenge.goal.using : undefined;
  if (!means) return null;
  if (means.kind === 'spell') {
    return state.unlockedMagic.includes(means.spell) ? null : `You need to know ${means.label} for this challenge.`;
  }
  return state.tools.some((tool) => killMatchesMeans(means, `tool:${tool.definitionId}`) && tool.durability > 0)
    ? null : `Carry ${means.label} for this challenge.`;
}

/** Raiders rise on a ring 7–9 tiles around the board, at the first clear spots. */
function spawnChallengeRaiders(state: GameState, challenge: QuestChallengeDefinition): string[] {
  if (challenge.goal.kind !== 'defeat') return [];
  const center = startCenter(challenge);
  const ids: string[] = [];
  const kinds = challenge.goal.raiders;
  for (let index = 0; index < kinds.length; index += 1) {
    const kindId = kinds[index]!;
    let spot: { x: number; y: number } | null = null;
    // 24 candidate bearings per raider, starting at its share of the circle.
    for (let attempt = 0; attempt < 24 && !spot; attempt += 1) {
      const angle = ((index / kinds.length) + attempt / 24) * Math.PI * 2;
      const radius = (7 + (attempt % 3)) * TILE_SIZE;
      const x = Math.round(center.x + Math.cos(angle) * radius);
      const y = Math.round(center.y + Math.sin(angle) * radius);
      if (x < TILE_SIZE || y < TILE_SIZE || x >= WORLD_PX - TILE_SIZE || y >= WORLD_PX - TILE_SIZE) continue;
      if (canRaidEmergeAt(state, x, y, 4)) spot = { x, y };
    }
    // Nowhere clear: stand it at the nominal spot rather than drop it, so the
    // count the player was promised is the count they fight.
    spot ??= {
      x: Math.round(center.x + Math.cos((index / kinds.length) * Math.PI * 2) * 7 * TILE_SIZE),
      y: Math.round(center.y + Math.sin((index / kinds.length) * Math.PI * 2) * 7 * TILE_SIZE),
    };
    const level = spawnLevel(state.currentArea.key, spot.x, spot.y, state.gameBalance.world);
    const definition = leveledRaiderDefinition(state, { kindId, level });
    const id = `challenge-raider-${state.nextEntityId}`;
    state.nextEntityId += 1;
    state.raiders.push({
      id, kindId, x: spot.x, y: spot.y, hp: definition.maxHp, maxHp: definition.maxHp, level,
      targetBuildingId: null, nextAttackTick: state.tick + definition.attackCooldownTicks,
      emergedAtTick: state.tick, roaming: true, chasingPlayer: true, homeX: spot.x, homeY: spot.y,
    });
    ids.push(id);
  }
  return ids;
}

export interface QuestChallengeProgress {
  /** Goal progress, e.g. 2 of 3 raiders. */
  done: number;
  needed: number;
}

export function questChallengeProgress(state: GameState, active: ActiveQuestChallenge): QuestChallengeProgress {
  const challenge = questChallenge(active.id);
  if (!challenge) return { done: 0, needed: 1 };
  const goal = challenge.goal;
  if (goal.kind === 'defeat') {
    const alive = active.raiderIds.filter((id) => state.raiders.some((raider) => raider.id === id)).length;
    return { done: active.raiderIds.length - alive, needed: active.raiderIds.length };
  }
  if (goal.kind === 'gather') {
    const gathered = (state.resourcesCollected[goal.resource] ?? 0) - active.gatheredAtStart;
    return { done: Math.max(0, Math.min(goal.amount, gathered)), needed: goal.amount };
  }
  const elapsed = Math.min(state.tick, active.endTick) - active.startTick;
  return { done: Math.floor(elapsed / TICKS_PER_SECOND), needed: challenge.seconds };
}

/** One fixed step. Returns true when the challenge state changed. */
export function advanceQuestChallenge(state: GameState): boolean {
  const active = state.questChallenges.active;
  if (!active) return false;
  const challenge = questChallenge(active.id);
  if (!challenge) {
    state.questChallenges.active = null;
    return true;
  }
  if (state.pendingRespawn) return failQuestChallenge(state, 'defeated');
  if (state.currentArea.key !== active.areaKey) return failQuestChallenge(state, 'left-area');
  const goal = challenge.goal;
  if (goal.kind === 'endure') {
    const center = startCenter(challenge);
    if (Math.hypot(state.player.x - center.x, state.player.y - center.y) > goal.ringTiles * TILE_SIZE) {
      return failQuestChallenge(state, 'left-ring');
    }
    if (state.tick >= active.endTick) return winQuestChallenge(state);
    // The miasma bites once a second, from the first full second.
    if ((state.tick - active.startTick) % TICKS_PER_SECOND === 0 && state.tick > active.startTick) {
      const burn = Math.max(1, Math.floor(state.player.maxHp * goal.drainPercentPerSecond / 100));
      if (state.player.hp - burn <= 1) {
        state.player.hp = 1;
        return failQuestChallenge(state, 'collapsed');
      }
      state.player.hp -= burn;
      return true;
    }
    return false;
  }
  // A weapon or spell challenge ends the moment a raider falls to anything else.
  if (goal.kind === 'defeat' && goal.using && (active.kills ?? []).some((source) => !killMatchesMeans(goal.using!, source))) {
    return failQuestChallenge(state, 'wrong-means');
  }
  const progress = questChallengeProgress(state, active);
  if (progress.done >= progress.needed) return winQuestChallenge(state);
  if (state.tick >= active.endTick) return failQuestChallenge(state, 'time');
  return false;
}

function winQuestChallenge(state: GameState): boolean {
  const active = state.questChallenges.active!;
  state.questChallenges.active = null;
  state.questChallenges.won.push(active.id);
  state.questChallenges.lastResult = { id: active.id, outcome: 'won', failure: null, seen: false };
  completeResidentTrialStep(state, active.id);
  return true;
}

/** Ends the run; the challenge's raiders retreat, here and in any region they were left in. */
export function failQuestChallenge(state: GameState, failure: QuestChallengeFailure): boolean {
  const active = state.questChallenges.active;
  if (!active) return false;
  state.questChallenges.active = null;
  state.questChallenges.lastResult = { id: active.id, outcome: 'failed', failure, seen: false };
  const spawned = new Set(active.raiderIds);
  if (spawned.size > 0) {
    state.raiders = state.raiders.filter((raider) => !spawned.has(raider.id));
    const snapshot = state.visitedAreas[active.areaKey];
    if (snapshot) snapshot.raiders = snapshot.raiders.filter((raider) => !spawned.has(raider.id));
  }
  return true;
}

/** Back to the board after a fail in the same region: the "retry from the start" button. */
export function returnToQuestChallengeStart(state: GameState): QuestChallengeOutcome {
  const result = state.questChallenges.lastResult;
  const challenge = result ? questChallenge(result.id) : null;
  if (!result || result.outcome !== 'failed' || !challenge || state.questChallenges.active) {
    return { ok: false, message: 'There is no challenge to retry.' };
  }
  if (state.pendingRespawn) return { ok: false, message: 'Recover first.' };
  if (state.currentArea.key !== challenge.start.areaKey) {
    return { ok: false, message: `Return to ${challenge.start.label} (region ${challenge.start.areaKey}, X ${challenge.start.tileX}, Y ${challenge.start.tileY}) to try again.` };
  }
  // One tile south of the board: facing it, inside the walk-up range.
  state.player.x = (challenge.start.tileX + 0.5) * TILE_SIZE;
  state.player.y = (challenge.start.tileY + 1.5) * TILE_SIZE;
  result.seen = true;
  return { ok: true, message: `Back at ${challenge.start.label}.` };
}

export function dismissQuestChallengeResult(state: GameState): boolean {
  const result = state.questChallenges.lastResult;
  if (!result || result.seen) return false;
  result.seen = true;
  return true;
}

const FAILURE_TEXT: Readonly<Record<QuestChallengeFailure, string>> = {
  time: 'Time ran out.',
  'left-area': 'You left the region.',
  defeated: 'You were defeated.',
  collapsed: 'The miasma knocked you down.',
  'left-ring': 'You stepped out of the ring.',
  'wrong-means': 'A raider fell to something other than the weapon or spell the challenge asks for.',
};

export function questChallengeFailureText(failure: QuestChallengeFailure | null, challengeId?: string): string {
  const goal = challengeId ? questChallenge(challengeId)?.goal : undefined;
  if (failure === 'wrong-means' && goal?.kind === 'defeat' && goal.using) {
    return `A raider fell to something other than ${goal.using.label}. Every one has to fall to ${goal.using.label}.`;
  }
  return failure ? FAILURE_TEXT[failure] : '';
}

export interface QuestChallengeView {
  readonly id: string;
  readonly title: string;
  readonly goalText: string;
  readonly secondsLeft: number;
  /** "2/3 raiders", "5/8 fiber", "Hold · inside the ring". */
  readonly progressText: string;
  /** Under ten seconds left: the HUD turns the timer red. */
  readonly urgent: boolean;
}

/** What the HUD shows while a challenge runs; null when none does. */
export function questChallengeView(state: GameState): QuestChallengeView | null {
  const active = state.questChallenges.active;
  const challenge = active ? questChallenge(active.id) : null;
  if (!active || !challenge) return null;
  const secondsLeft = Math.max(0, Math.ceil((active.endTick - state.tick) / TICKS_PER_SECOND));
  const goal = challenge.goal;
  const progress = questChallengeProgress(state, active);
  let progressText: string;
  if (goal.kind === 'defeat') progressText = `${progress.done}/${progress.needed} ${goal.using ? `with ${goal.using.label}` : 'raiders'}`;
  else if (goal.kind === 'gather') progressText = `${progress.done}/${progress.needed} ${goal.resource}`;
  else {
    const center = startCenter(challenge);
    const tiles = Math.round(Math.hypot(state.player.x - center.x, state.player.y - center.y) / TILE_SIZE);
    progressText = `${tiles}/${goal.ringTiles} tiles from the centre · stay inside`;
  }
  return { id: active.id, title: challenge.title, goalText: challenge.goalText, secondsLeft, progressText, urgent: secondsLeft <= 10 };
}

/** The ring an `endure` challenge holds you in, in world pixels, while it runs here. */
export function questChallengeRing(state: GameState): { x: number; y: number; radiusPx: number } | null {
  const active = state.questChallenges.active;
  const challenge = active ? questChallenge(active.id) : null;
  if (!active || !challenge || challenge.goal.kind !== 'endure' || state.currentArea.key !== active.areaKey) return null;
  const center = startCenter(challenge);
  return { x: center.x, y: center.y, radiusPx: challenge.goal.ringTiles * TILE_SIZE };
}
