/**
 * What to say when a quest action arrives for a step that isn't the current
 * one (a replayed tap, a stale dialogue choice). docs/dialogue-style.md: say
 * which case it is and what to do now, never "finished or not ready yet".
 *
 * `currentObjective` is the step the player is actually on, or null when the
 * quest is complete.
 */
export function staleQuestStepMessage(askedStep: number, currentStep: number, currentObjective: string | null): string {
  if (currentObjective === null) return 'You’ve finished this quest.';
  if (askedStep < currentStep) return `You’ve already done that. Next: ${currentObjective}`;
  return `Not yet. First: ${currentObjective}`;
}

/** Shown when a quest action arrives while the player is defeated. */
export const RESPAWN_FIRST = 'Respawn first';
