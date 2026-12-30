import { ruinsArrivalStep } from './ruinsArrival';
import { QUEST_CATEGORY_LABELS, QUEST_DEFINITIONS, type QuestCategory, type QuestDefinition, type QuestGuide, type QuestId } from '../content/quests';
import type { GameState } from './state';
import { creditCoins } from './coins';
import { grantXp } from './characterProgression';
import { activeOpeningMilestone, OPENING_MILESTONES } from '../content/onboarding';
import { reconcileOpeningChapter } from './onboarding';
import { maraChapterStep, reconcileRestoration } from './restoration';
import { npcIsDead } from './npcConsequences';
import { npcCanGiveMissions } from './npcQuestLocations';
import { npcDefinition } from '../content/npcs';
import { reconcileOpeningShelter } from './openingShelter';
import { advanceOpeningFog, openingFogGuidance } from './openingFog';
import { paddockView, reconcileOpeningPaddock } from './openingPaddock';
import { reconcileOpeningSupplyRun } from './openingSupplyRun';
import { activeTutorialBeat, claimTutorialReward, reconcileTutorial, TUTORIAL_QUEST_PREFIX, tutorialObjective } from './tutorial';
import { openingGardenView, openingNextGoal, reconcileOpeningGarden } from './openingGarden';

export interface QuestView {
  failed?: boolean;
  paused?: boolean;
  id: QuestId;
  title: string;
  objective: string;
  complete: boolean;
  rewardClaimed: boolean;
  reward: string | null;
  category: QuestCategory;
  categoryLabel: string;
  tier: number;
  mapAreaKey: string | null;
  locationLabel: string | null;
  /** The destination tile inside `mapAreaKey`, when the quest knows the exact spot. */
  mapTile?: { x: number; y: number } | null;
  /** How the quest leads when it has no fixed place: a compass search or a Go button. */
  guide?: QuestGuide | null;
}

const questById = new Map<QuestId, QuestDefinition>(QUEST_DEFINITIONS.map((quest) => [quest.id, quest]));

/**
 * Records every satisfied predicate, including progress made out of sequence.
 * Rewards are deliberately left unclaimed: the payout is the celebration, and
 * the player collects it by tapping the quest instead of finding coins already
 * in their purse.
 */
export function reconcileQuestProgress(state: GameState): boolean {
  const completed = new Set(state.completedQuestIds);
  let changed = reconcileOpeningChapter(state);
  if (reconcileTutorial(state)) changed = true;
  if (reconcileRestoration(state)) changed = true;
  if (reconcileOpeningShelter(state)) changed = true;
  if (advanceOpeningFog(state)) changed = true;
  if (reconcileOpeningPaddock(state)) changed = true;
  if (reconcileOpeningSupplyRun(state)) changed = true;
  if (reconcileOpeningGarden(state)) changed = true;
  for (const quest of QUEST_DEFINITIONS) {
    if (quest.requiredNpc && npcIsDead(state, quest.requiredNpc) && (!quest.ghostPlayable || !npcCanGiveMissions(state, quest.requiredNpc))) continue;
    if (completed.has(quest.id) || quest.available && !quest.available(state) || !quest.complete(state)) continue;
    state.completedQuestIds.push(quest.id);
    completed.add(quest.id);
    changed = true;
  }
  return changed;
}

export function questViews(state: GameState): readonly QuestView[] {
  const completed = new Set(state.completedQuestIds);
  const claimed = new Set(state.claimedQuestRewardIds);
  return QUEST_DEFINITIONS.filter((quest) => !quest.available || quest.available(state)).map((quest) => questView(
    quest,
    state,
    completed.has(quest.id) || quest.complete(state),
    claimed.has(quest.id),
  ));
}

/**
 * Completed quests still holding an unclaimed reward, in the order they were
 * finished, so the celebration queue pays out oldest first.
 */
export function pendingQuestRewards(state: GameState): readonly QuestView[] {
  const claimed = new Set(state.claimedQuestRewardIds);
  const pending: QuestView[] = [];
  const tutorial = tutorialQuestView(state);
  if (tutorial?.complete) pending.push(tutorial);
  for (const id of state.completedQuestIds) {
    if (claimed.has(id)) continue;
    const definition = questById.get(id);
    if (!definition?.reward) continue;
    pending.push(questView(definition, state, true, false));
  }
  return pending;
}

function questView(quest: QuestDefinition, state: GameState, complete: boolean, rewardClaimed: boolean): QuestView {
  const dead = !!quest.requiredNpc && npcIsDead(state, quest.requiredNpc);
  const failed = !complete && dead && !quest.ghostPlayable;
  const paused = !complete && dead && !!quest.ghostPlayable && !npcCanGiveMissions(state, quest.requiredNpc!);
  const destination = quest.destination?.(state);
  return {
    id: quest.id,
    title: quest.title,
    objective: failed ? `Failed — ${npcDefinition(quest.requiredNpc!).name} is dead. This mission can no longer be completed.`
      : paused ? `${npcDefinition(quest.requiredNpc!).name} is gone until Elaris falls. Continue their story with their ghost afterward.` : quest.objective(state),
    failed,
    paused,
    complete,
    rewardClaimed,
    reward: quest.reward ? formatQuestReward(quest.reward) : null,
    category: quest.category,
    categoryLabel: QUEST_CATEGORY_LABELS[quest.category],
    tier: quest.tier,
    mapAreaKey: failed || paused ? null : destination?.areaKey ?? quest.mapAreaKey ?? null,
    locationLabel: failed || paused ? null : destination?.label ?? quest.locationLabel ?? null,
    mapTile: failed || paused ? null
      // A live destination wins; its tile, when it has one, or else the authored tile
      // as long as the live spot is in the authored region.
      : destination?.tileX !== undefined && destination.tileY !== undefined ? { x: destination.tileX, y: destination.tileY }
      : quest.mapTile && (!destination || destination.areaKey === quest.mapAreaKey) ? { ...quest.mapTile }
      : null,
    guide: complete || failed || paused ? null : quest.guide?.(state) ?? null,
  };
}

/**
 * The opening tutorial's current beat as a quest (tutorial-plan.md). A claim
 * beat reads as a completed quest with its coins waiting, so the ordinary
 * reward banner teaches collecting; the rest lead by compass guide.
 */
export function tutorialQuestView(state: GameState): QuestView | null {
  const beat = activeTutorialBeat(state);
  if (!beat) return null;
  const claim = beat.done.kind === 'claim';
  return {
    id: `${TUTORIAL_QUEST_PREFIX}${beat.id}`, title: beat.title, objective: tutorialObjective(state, beat),
    complete: claim, rewardClaimed: !claim,
    reward: beat.done.kind === 'claim' ? formatQuestReward({ kind: 'coins', amount: beat.done.coins }) : null,
    category: 'main', categoryLabel: 'First Steps', tier: 1,
    mapAreaKey: null, locationLabel: null, guide: beat.guide,
  };
}

export function activeQuest(state: GameState): QuestView | null {
  // The opening tutorial leads everything while it runs.
  const tutorial = tutorialQuestView(state);
  if (tutorial) return tutorial;
  // The first return to the ruins leads, ahead of every resident chapter.
  const arrival = ruinsArrivalStep(state);
  if (arrival) return questViews(state).find((quest) => quest.id === `ruins-arrival-${arrival.id}`) ?? null;
  const chapter = maraChapterStep(state);
  if (chapter) return questViews(state).find((quest) => quest.id === chapter.id) ?? null;
  const opening = activeOpeningMilestone(state);
  let openingObjective = opening?.objective ?? '';
  if (opening?.id === 'gather-together') {
    const companion = state.ownedCreatures.find((creature) => creature.id === state.onboarding.companionId);
    if (!companion) openingObjective = 'Bring a Tuftle along: tame one or order a trained Tuftle, then assign it to Follow.';
    else if (state.expeditions.some((expedition) => expedition.creatureId === companion.id)) openingObjective = `${companion.name} is away on an expedition. Collect its return before gathering together.`;
    else if (companion.role !== 'follow') openingObjective = `Assign ${companion.name} to Follow in Creatures, then harvest fiber plants at the grove outside the west gate.`;
  }
  if (opening?.id === 'weather-fog') openingObjective = `${openingFogGuidance(state)?.title ?? opening.title}. Stay in purified air; open the Shelter guide for help.`;
  if (opening?.id === 'collect-production') openingObjective = `${paddockView(state).status}. Open the Paddock guide to assign Work and collect the first delivery.`;
  if (opening?.id === 'harvest-garden') openingObjective = `${openingGardenView(state).status} Open Garden to collect nearby and review your journey.`;
  if (opening) return {
    id: `opening-${opening.id}`, title: opening.title, objective: openingObjective,
    complete: false, rewardClaimed: true, reward: null, category: 'main', categoryLabel: 'Main Journey',
    tier: 1, mapAreaKey: '0,0', locationLabel: 'Elaris roadside',
  };
  const garden = state.onboarding.garden;
  if (state.onboarding.status === 'complete' && garden && !garden.recapAcknowledged) return {
    id: 'opening-journey-recap', title: 'A home and a companion', objective: 'Your first garden harvest is in. Open Garden to see what you built together and choose your next direction.',
    complete: false, rewardClaimed: true, reward: null, category: 'main', categoryLabel: 'Main Journey', tier: 1, mapAreaKey: '0,0', locationLabel: 'Your home',
  };
  const next = openingNextGoal(state);
  if (next && !next.complete) return {
    id: `opening-next-${next.goal}`, title: next.title, objective: next.objective,
    complete: false, rewardClaimed: true, reward: null, category: 'main', categoryLabel: 'Next Direction', tier: 1, mapAreaKey: null, locationLabel: null,
  };
  return questViews(state).find((quest) => !quest.complete && !quest.failed && !quest.paused) ?? null;
}

/** Chapter history shares the quest log without adding synthetic IDs to legacy quest saves. */
export function openingQuestViews(state: GameState): readonly QuestView[] {
  if (state.onboarding.status === 'legacy') return [];
  return OPENING_MILESTONES.map((milestone) => ({
    id: `opening-${milestone.id}`, title: milestone.title, objective: milestone.objective,
    complete: state.onboarding.completedMilestoneIds.includes(milestone.id),
    rewardClaimed: true, reward: null, category: 'main', categoryLabel: 'Main Journey',
    tier: 1, mapAreaKey: '0,0', locationLabel: 'Elaris roadside',
  }));
}

/** One suggested objective per parallel quest line. */
export function activeQuests(state: GameState): readonly QuestView[] {
  const result = new Map<QuestCategory, QuestView>();
  for (const quest of questViews(state)) {
    if (!quest.complete && !quest.failed && !quest.paused && !result.has(quest.category)) result.set(quest.category, quest);
  }
  return [...result.values()];
}

/**
 * Experience paid alongside a quest's coins, one XP per gold. Quest gold is
 * already tiered by how hard the objective is, so it doubles as the difficulty
 * curve for levelling and the two can never drift apart. Resource rewards have
 * no gold value and so pay no XP.
 */
export function questRewardXp(reward: NonNullable<QuestDefinition['reward']>): number {
  return reward.kind === 'coins' ? reward.amount : 0;
}

/** Optional rewards are explicit and idempotent. */
export function claimQuestReward(state: GameState, questId: QuestId): boolean {
  if (questId.startsWith(TUTORIAL_QUEST_PREFIX)) return claimTutorialReward(state, questId);
  const definition: QuestDefinition | undefined = questById.get(questId);
  if (!definition?.reward || !state.completedQuestIds.includes(questId) || state.claimedQuestRewardIds.includes(questId)) return false;
  if (definition.reward.kind === 'coins') {
    const credited = creditCoins(state, definition.reward.amount, `${definition.title} reward`);
    if (!credited.ok) return false;
  } else {
    state.inventory[definition.reward.resource] += definition.reward.amount;
  }
  // Only after the payout is certain: a refused credit leaves the quest
  // unclaimed, and the retry must not have already banked the XP.
  grantXp(state, questRewardXp(definition.reward));
  state.claimedQuestRewardIds.push(questId);
  return true;
}

export function formatQuestReward(reward: NonNullable<QuestDefinition['reward']>): string {
  const base = reward.kind === 'coins'
    ? `${reward.amount} ${reward.amount === 1 ? 'coin' : 'coins'}`
    : `${reward.amount} ${reward.resource}`;
  const xp = questRewardXp(reward);
  return xp > 0 ? `${base} + ${xp} XP` : base;
}

// Compatibility aliases retained for existing callers while the guide becomes a quest log.
export const progressionSteps = questViews;
export const nextProgressionStep = activeQuest;
