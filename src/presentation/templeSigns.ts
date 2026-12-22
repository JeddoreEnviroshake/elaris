import type { GameState } from '../simulation/state';

/**
 * Temple signs (temple-signs-plan.md): how far the player has read each sign
 * on this visit. Presentation only, never saved: leaving the temple forgets it,
 * so a returning player sees the hints glow again and no save changes.
 *
 * 0 = unread (the sign glows), n = the first n hint lines have been shown.
 */
const levels = new Map<string, number>();
let visit: string | null = null;

/** Call once a frame. Leaving the temple (or entering another) starts a new visit. */
export function syncTempleSignVisit(state: GameState): void {
  const key = state.templeInstance ? `${state.templeInstance.templeId}@${state.currentArea.key}` : null;
  if (key !== visit) { visit = key; levels.clear(); }
}

export function templeSignReadLevel(id: string): number {
  return levels.get(id) ?? 0;
}

/** Reveal the next hint line (up to the sign's count) and return how many show. */
export function readTempleSign(id: string, lineCount: number): number {
  const next = Math.min(lineCount, templeSignReadLevel(id) + 1);
  levels.set(id, next);
  return next;
}

/**
 * Debug: `?templeText=1` brings the old chamber goal panel back in temples
 * that have signs (for testing). Read once per page load.
 */
let debugText: boolean | null = null;
export function templeTextPanelWanted(): boolean {
  if (debugText === null) {
    try { debugText = new URLSearchParams(window.location.search).get('templeText') === '1'; }
    catch { debugText = false; }
  }
  return debugText;
}
