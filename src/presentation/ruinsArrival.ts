import { RESIDENT_CHAPTERS } from '../content/residentRestoration';
import { NELL_PAGES, RUINS_SURVIVOR } from '../content/ruinsArrival';
import { npcIsDead } from '../simulation/npcConsequences';
import { maraChapterStep, residentChapterStepAt } from '../simulation/restoration';
import type { GameState } from '../simulation/state';

/** What the shared conversation panel shows; the speaker has no resident id. */
export interface RuinsConversationView {
  readonly npcId: string;
  readonly npcName: string;
  readonly npcTitle: string;
  readonly portraitInitials: string;
  readonly portraitPrimary: string;
  readonly portraitAccent: string;
  readonly nodeId: string;
  readonly text: string;
  readonly choices: readonly { readonly id: string; readonly label: string }[];
}

export const NELL_FINISH = 'nell-finish';
export const BOARD_CLOSE = 'board-close';
export const BOARD_PIN_PREFIX = 'pin:';

export function nellView(page: number): RuinsConversationView {
  const last = page >= NELL_PAGES.length - 1;
  return {
    npcId: 'nell-survivor', npcName: RUINS_SURVIVOR.name, npcTitle: RUINS_SURVIVOR.title,
    portraitInitials: RUINS_SURVIVOR.initials, portraitPrimary: RUINS_SURVIVOR.primary, portraitAccent: RUINS_SURVIVOR.accent,
    nodeId: `nell-${page}`, text: NELL_PAGES[Math.min(page, NELL_PAGES.length - 1)]!,
    choices: [last ? { id: NELL_FINISH, label: 'I’ll go and look' } : { id: `nell-page-${page + 1}`, label: 'Go on' }],
  };
}

export interface SurvivorBoardEntry { readonly questId: string; readonly label: string }

/**
 * One line per resident whose chapter is still open, pointing at where their
 * current step happens: their refuge, or their ghost in Elaris.
 */
export function survivorBoardEntries(state: GameState): readonly SurvivorBoardEntry[] {
  const entries: SurvivorBoardEntry[] = [];
  const mara = maraChapterStep(state);
  if (mara) entries.push({ questId: mara.id, label: entryLabel(state, 'Mara', 'mara-smith', mara.destination) });
  for (const chapter of RESIDENT_CHAPTERS) {
    const index = state.restoration.residents[chapter.id].step;
    const step = residentChapterStepAt(state, chapter.id, index);
    const authored = chapter.steps[index];
    if (!step || !authored) continue;
    entries.push({ questId: `${chapter.id}-restoration-${authored.id}`, label: entryLabel(state, chapter.name, chapter.npcId, step.target) });
  }
  return entries;
}

function entryLabel(state: GameState, name: string, npcId: Parameters<typeof npcIsDead>[1], target: { areaKey: string; label: string }): string {
  const where = target.areaKey === '0,0' ? 'Elaris' : `region ${target.areaKey}`;
  return npcIsDead(state, npcId) ? `${name}’s ghost: ${where}` : `${target.label} (${where})`;
}

export function survivorBoardView(state: GameState): RuinsConversationView {
  const entries = survivorBoardEntries(state);
  return {
    npcId: 'elaris-survivor-board', npcName: 'Survivor board', npcTitle: 'Elaris square',
    portraitInitials: '✎', portraitPrimary: '#785435', portraitAccent: '#efdfb4',
    nodeId: 'survivor-board',
    text: entries.length
      ? 'Notes pinned by the people who fled, saying where each of them went. Pick who to find first. Their quest goes on your compass.'
      : 'Every note on the board has been answered.',
    choices: entries.length
      ? entries.map(entry => ({ id: `${BOARD_PIN_PREFIX}${entry.questId}`, label: entry.label }))
      : [{ id: BOARD_CLOSE, label: 'Done' }],
  };
}
