import { DUNGEONS, GLOWSTONE_CAVE, RIMEGATE_BASTION, SOUTHWATCH_VAULT } from './dungeons';
import { PROTECTION_CHAPTERS, protectionChapter } from './elarisProtections';
import type { QuestDefinition } from './quests';
import { hasElarisFallen, isCivicRebuilt } from '../simulation/elarisFall';
import type { GameState } from '../simulation/state';

const nestId = GLOWSTONE_CAVE.evidence!.questId;
const shaftsId = SOUTHWATCH_VAULT.evidence!.questId;

export function hollowEvidenceAvailable(state: GameState, id: string): boolean {
  if (state.completedQuestIds.includes(id)) return true;
  if (!hasElarisFallen(state)) return false;
  if (id === nestId) return state.restoration.residents.tavi.step >= 2 || state.elementalTemples.temples.earth.rewardClaimed;
  if (id === shaftsId) return state.completedQuestIds.includes(nestId);
  return state.completedQuestIds.includes(shaftsId) || state.restoration.protections.shield.step >= 2;
}

const evidenceQuests: readonly QuestDefinition[] = DUNGEONS.flatMap(dungeon => {
  const evidence = dungeon.evidence;
  if (!evidence) return [];
  const { questId, title, action, clue } = evidence;
  return [{
    id: questId, title, category: 'main' as const, tier: 3,
    mapAreaKey: dungeon.entrance.areaKey, locationLabel: dungeon.name,
    available: state => hollowEvidenceAvailable(state, questId),
    complete: state => state.completedQuestIds.includes(questId),
    objective: state => state.completedQuestIds.includes(questId) ? clue
      : `${action} inside ${dungeon.name}. Its entrance is in region ${dungeon.entrance.areaKey}, X ${dungeon.entrance.x}, Y ${dungeon.entrance.y}.`,
  }];
});

export const hollowEvidenceQuests: readonly QuestDefinition[] = [
  ...evidenceQuests,
  {
    id: 'hollow-waystone-reply', title: 'An Answer Beyond the Roads', category: 'main', tier: 3,
    mapAreaKey: '-3,0', locationLabel: 'Cinderpost Waystone',
    available: state => state.completedQuestIds.includes(RIMEGATE_BASTION.evidence!.questId)
      && state.restoration.protections.shield.step === protectionChapter('shield').steps.length
      && PROTECTION_CHAPTERS.every(chapter => isCivicRebuilt(state, chapter.civicId)),
    complete: state => isCivicRebuilt(state, 'cinderpost-waystone'),
    objective: state => isCivicRebuilt(state, 'cinderpost-waystone')
      ? 'The Cinderpost Waystone answers Elaris, and then a second pulse comes back from somewhere past the charted roads. Lyra is listening for it. Meanwhile, Tavi’s commissions will keep you busy out in the regions.'
      : 'Raise the Cinderpost Waystone (region -3, 0) through Rebuild Elaris. Lyra wants to know what’s at the far end of the keystone’s grounding line.',
  },
];
