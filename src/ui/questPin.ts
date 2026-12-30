import { openingQuestViews, questViews, type QuestView } from '../simulation/progression';
import type { GameState } from '../simulation/state';

const KEY = 'elaris.pinnedQuest';
/** Presentation preference only; pinning never changes quest progress. */
export function pinnedQuestId(): string | null {
  try { return localStorage.getItem(KEY); } catch { return null; }
}
export function pinQuest(id: string | null): void {
  try { if (id) localStorage.setItem(KEY, id); else localStorage.removeItem(KEY); } catch { /* Storage may be disabled. */ }
}
export function pinnedQuest(state: GameState): QuestView | null {
  const id = pinnedQuestId();
  if (!id) return null;
  return [...openingQuestViews(state), ...questViews(state)].find(quest => quest.id === id && !quest.complete && !quest.failed && !quest.paused) ?? null;
}
