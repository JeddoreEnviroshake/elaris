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

export const STORY_NEXT = 'story-next';
export const STORY_DONE = 'story-done';

/** Who a story page is "from": a clue, a sign, or a person. */
export interface StorySpeaker {
  readonly id: string;
  readonly name: string;
  readonly title: string;
  readonly initials: string;
  readonly primary: string;
  readonly accent: string;
}

export const NELL_SPEAKER: StorySpeaker = {
  id: 'nell-survivor', name: RUINS_SURVIVOR.name, title: RUINS_SURVIVOR.title,
  initials: RUINS_SURVIVOR.initials, primary: RUINS_SURVIVOR.primary, accent: RUINS_SURVIVOR.accent,
};

/** A place or event rather than a person (the fall, a clue in the ruins). */
export function storySpeaker(name: string, title: string): StorySpeaker {
  return { id: 'elaris-story', name, title, initials: '✦', primary: '#5a4632', accent: '#e2b46a' };
}

/** Longer than a glance: show it as pages the player steps through, not a toast. */
export const STORY_TOAST_MAX_CHARS = 90;

/**
 * Splits story text into pages of whole sentences, about two short sentences
 * each, so a long clue reads one beat at a time with Next.
 */
export function storyPages(text: string, maxChars = 170): string[] {
  const sentences = text.match(/[^.!?]+[.!?]+[’”"]?(\s+|$)|[^.!?]+$/g)?.map(s => s.trim()).filter(Boolean) ?? [text];
  const pages: string[] = [];
  for (const sentence of sentences) {
    const last = pages[pages.length - 1];
    if (last !== undefined && last.length + 1 + sentence.length <= maxChars) pages[pages.length - 1] = `${last} ${sentence}`;
    else pages.push(sentence);
  }
  return pages.length ? pages : [text];
}

/** One page of a story; Next until the last page, which closes with Continue. */
export function storyView(speaker: StorySpeaker, pages: readonly string[], page: number): RuinsConversationView {
  const index = Math.max(0, Math.min(page, pages.length - 1));
  const last = index >= pages.length - 1;
  return {
    npcId: speaker.id, npcName: speaker.name, npcTitle: speaker.title,
    portraitInitials: speaker.initials, portraitPrimary: speaker.primary, portraitAccent: speaker.accent,
    nodeId: `story-${index}`, text: pages[index]!,
    choices: [last ? { id: STORY_DONE, label: 'Continue' } : { id: STORY_NEXT, label: 'Next' }],
  };
}
