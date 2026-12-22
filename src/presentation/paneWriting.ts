import { TICKS_PER_SECOND } from '../config/balance';
import { geographyHash } from '../content/worldGeography';
import { survivalSchedule } from '../simulation/survivalCycle';
import type { GameState } from '../simulation/state';

/**
 * Writing on the Pane (snow-globe-plan.md Phase 6). Every few days, during a
 * calm daytime, one word appears in the frost on the outside of the glass,
 * written backwards from the Far Room, and fades away a few minutes later.
 *
 * Derived only from the world clock (the survival cycle), never stored, so
 * every player on a world sees the same word at the same time. Nobody in the
 * globe knows who writes them: the mystery stays open.
 */

/** The words, as written outside. They are seen mirrored from inside. */
export const PANE_WORDS = ['HELLO', 'WAIT', 'SOON', 'STILL', 'SORRY', 'HOME', 'LOOK', 'WINTER'] as const;
export type PaneWord = typeof PANE_WORDS[number];

/** One day in this many carries a word, on average. */
const WORD_DAY_CHANCE = 1 / 3;
/** When the word appears, in seconds after dawn (the safe phase's start). */
const APPEARS_AFTER_SECONDS = 90;
/** How long it stays, fades included. */
const WORD_SECONDS = 240;
const FADE_SECONDS = 30;
const SALT = 0x51a7e;

export interface PaneWriting {
  readonly word: PaneWord;
  /** 0..1: how clearly the word shows right now (fades in and out). */
  readonly strength: number;
}

/** Whether a day (survival cycle) carries a word, and which. Day 0 never does. */
export function paneWordForDay(cycleIndex: number): PaneWord | null {
  if (cycleIndex < 1 || geographyHash(SALT, cycleIndex, 1) >= WORD_DAY_CHANCE) return null;
  return PANE_WORDS[Math.floor(geographyHash(SALT, cycleIndex, 2) * PANE_WORDS.length)]!;
}

/** The writing on the glass now, or null. Safe phase only; never during fog, raids or the Shake. */
export function paneWritingNow(state: GameState): PaneWriting | null {
  const schedule = survivalSchedule(state);
  if (schedule.phase !== 'safe' || schedule.openingPhase !== null) return null;
  const word = paneWordForDay(schedule.cycleIndex);
  if (!word) return null;
  const safeSeconds = state.gameBalance.raid.safePhaseSeconds;
  const elapsed = safeSeconds - schedule.safeRemainingTicks / TICKS_PER_SECOND - APPEARS_AFTER_SECONDS;
  if (elapsed < 0 || elapsed >= WORD_SECONDS) return null;
  const strength = Math.min(1, elapsed / FADE_SECONDS, (WORD_SECONDS - elapsed) / FADE_SECONDS);
  return { word, strength };
}
