import {
  createTutorialState, TEST_SKIP_TUTORIAL_KEY, TUTORIAL_BEATS, TUTORIAL_BEAT_COUNT, TUTORIAL_ENABLED, TUTORIAL_REVEAL_BEAT,
  type TutorialBeat, type TutorialCondition, type TutorialEvent, type TutorialGateKey, type TutorialState,
} from '../content/tutorial';
import { gameToolDefinition, TICKS_PER_SECOND } from '../config/balance';
import { grantXp } from './characterProgression';
import { creditCoins } from './coins';
import { isMagicUnlocked, unlockMagic } from './magicStatus';
import type { GameState } from './state';

/**
 * The opening tutorial's engine (tutorial-plan.md Phase 1). The save holds one
 * integer, the current beat; everything else is read off the save or reported
 * by the presentation as an event. Nothing here runs per frame: events arrive
 * on actions and `reconcileTutorial` rides the quest reconcile.
 */

export const TUTORIAL_QUEST_PREFIX = 'tutorial-';

/**
 * A player just made this world with New Game: start the tutorial. Browser
 * test fixtures opt out with TEST_SKIP_TUTORIAL_KEY.
 */
export function beginNewCharacter(state: GameState): GameState {
  let skipForTests = false;
  try { skipForTests = globalThis.localStorage?.getItem(TEST_SKIP_TUTORIAL_KEY) === '1'; } catch { /* storage blocked */ }
  if (TUTORIAL_ENABLED && !skipForTests && state.onboarding.status === 'active') state.onboarding.tutorial = createTutorialState();
  return state;
}

/** A felled tree grows back in 20 seconds while the tutorial runs. */
export const TUTORIAL_TREE_RESPAWN_TICKS = 20 * TICKS_PER_SECOND;

function liveTutorial(state: GameState): TutorialState | null {
  const tutorial = state.onboarding.tutorial;
  return tutorial && tutorial.status === 'active' && tutorial.beat < TUTORIAL_BEAT_COUNT ? tutorial : null;
}

/** The beat the player is on, or null when there is no running tutorial. */
export function activeTutorialBeat(state: GameState): TutorialBeat | null {
  const tutorial = liveTutorial(state);
  return tutorial ? TUTORIAL_BEATS[tutorial.beat]! : null;
}

/** Whether the tutorial is still running: HUD gating and danger holds read this. */
export function tutorialRunning(state: GameState): boolean {
  return liveTutorial(state) !== null;
}

/** Wood a Wooden Axe costs right now (the Admin can retune it). */
export function axeWoodRequired(state: GameState): number {
  return gameToolDefinition(state, 'wooden-axe').craftCost.wood ?? 0;
}

function conditionHolds(state: GameState, condition: TutorialCondition): boolean {
  switch (condition) {
    case 'bolt-learned': return isMagicUnlocked(state, 'lightning');
    case 'axe-wood-carried': return state.inventory.wood >= axeWoodRequired(state);
    case 'axe-crafted': return (state.questProgress.crafted['wooden-axe'] ?? 0) > 0;
    case 'axe-equipped': {
      const held = state.tools.find((tool) => tool.instanceId === state.equippedToolId);
      return held?.definitionId === 'wooden-axe';
    }
  }
}

function advance(state: GameState, tutorial: TutorialState): void {
  tutorial.beat += 1;
  if (tutorial.beat >= TUTORIAL_BEAT_COUNT) {
    tutorial.beat = TUTORIAL_BEAT_COUNT;
    tutorial.status = 'done';
    delete tutorial.replay;
  }
  reconcileTutorial(state);
}

/**
 * Passes every `when` beat whose fact already holds, so a player who made the
 * axe early is not asked to make it again. Event and claim beats always wait.
 */
export function reconcileTutorial(state: GameState): boolean {
  const tutorial = liveTutorial(state);
  if (!tutorial) return false;
  let changed = false;
  for (let beat = TUTORIAL_BEATS[tutorial.beat]; beat && tutorial.status === 'active'; beat = TUTORIAL_BEATS[tutorial.beat]) {
    const passes = beat.done.kind === 'when' ? conditionHolds(state, beat.done.condition)
      : beat.done.kind === 'claim' && tutorial.replay === true;
    if (!passes) break;
    tutorial.beat += 1;
    changed = true;
  }
  if (tutorial.beat >= TUTORIAL_BEAT_COUNT) { tutorial.beat = TUTORIAL_BEAT_COUNT; tutorial.status = 'done'; delete tutorial.replay; }
  return changed;
}

/**
 * The presentation reports an action. Only the current beat's event counts,
 * so a sprint before the tree lesson does not skip it. Returns true when the
 * beat moved on.
 */
export function recordTutorialEvent(state: GameState, event: TutorialEvent): boolean {
  const tutorial = liveTutorial(state);
  const beat = activeTutorialBeat(state);
  if (!tutorial || !beat || beat.done.kind !== 'event' || beat.done.event !== event) return false;
  advance(state, tutorial);
  return true;
}

/** The current beat's coins, when it is a claim beat. */
export function pendingTutorialCoins(state: GameState): number {
  const beat = activeTutorialBeat(state);
  return beat?.done.kind === 'claim' ? beat.done.coins : 0;
}

/**
 * Collect a claim beat's coins from the reward banner. Coins and XP are paid
 * together, one XP per coin like every quest, and only when the credit lands.
 */
export function claimTutorialReward(state: GameState, questId: string): boolean {
  const tutorial = liveTutorial(state);
  const beat = activeTutorialBeat(state);
  if (!tutorial || !beat || beat.done.kind !== 'claim' || questId !== `${TUTORIAL_QUEST_PREFIX}${beat.id}`) return false;
  if (!creditCoins(state, beat.done.coins, `${beat.title} reward`).ok) return false;
  grantXp(state, beat.done.coins);
  advance(state, tutorial);
  return true;
}

/**
 * Skip for returning players: what the tutorial would have taught is granted
 * (Bolt), its coins are not.
 */
export function skipTutorial(state: GameState): boolean {
  const tutorial = liveTutorial(state);
  if (!tutorial) return false;
  if (unlockMagic(state, 'lightning')) state.selectedMagic = 'lightning';
  tutorial.status = 'skipped';
  delete tutorial.replay;
  return true;
}

/**
 * Settings → Replay tutorial: start again from the first beat. A player who
 * already collected its coins replays without them.
 */
export function replayTutorial(state: GameState): boolean {
  if (tutorialRunning(state)) return false;
  const paid = state.onboarding.tutorial?.status === 'done';
  state.onboarding.tutorial = paid ? { beat: 0, status: 'active', replay: true } : { beat: 0, status: 'active' };
  reconcileTutorial(state);
  return true;
}

/** Controls still hidden at the current beat; none once the tutorial ends. */
export function tutorialHiddenGates(state: GameState): TutorialGateKey[] {
  const tutorial = liveTutorial(state);
  if (!tutorial) return [];
  const hidden: TutorialGateKey[] = [];
  for (const [key, beatId] of Object.entries(TUTORIAL_REVEAL_BEAT) as [TutorialGateKey, TutorialBeat['id'] | null][]) {
    const at = beatId === null ? TUTORIAL_BEAT_COUNT : TUTORIAL_BEATS.findIndex((beat) => beat.id === beatId);
    if (tutorial.beat < at) hidden.push(key);
  }
  return hidden;
}

/** Admin: jump to a beat to test it. Earlier facts are not granted. */
export function setTutorialBeat(state: GameState, beat: number): boolean {
  const tutorial = state.onboarding.tutorial;
  if (!tutorial || !Number.isSafeInteger(beat) || beat < 0 || beat >= TUTORIAL_BEAT_COUNT) return false;
  tutorial.beat = beat;
  tutorial.status = 'active';
  return true;
}

/** The current beat's tracker line, with the live wood counter filled in. */
export function tutorialObjective(state: GameState, beat: TutorialBeat): string {
  return beat.objective.replace('{wood}', `${Math.min(state.inventory.wood, axeWoodRequired(state))}/${axeWoodRequired(state)}`);
}
